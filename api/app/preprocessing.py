"""EDF preprocessing for inference.

Mirrors the training preprocessing pipeline exactly, with two differences:
    * New recordings have no seizure labels (that is what we predict), so the
      labelling step is skipped.
    * The model expects ``(2560, 17)`` input, so every segment is transposed
      from ``(channels, time)`` to ``(time, channels)`` before being returned.

The output ``X`` has shape ``(N, 2560, 17)`` and is ready for ``model.predict``.
"""
from __future__ import annotations

import mne
import numpy as np

mne.set_log_level("ERROR")

TARGET_CHANNELS: int = 17
SAMPLE_RATE: int = 256          # CHB-MIT sampling rate; model expects 2560 samples = 10 s @ 256 Hz
WINDOW_SAMPLES: int = SAMPLE_RATE * 10   # 2560 samples (10 seconds)
STRIDE_SAMPLES: int = SAMPLE_RATE * 5    # 1280 samples (5 second hop)

# 17 bipolar montage channels, in the same order used during training.
MONTAGE_CHANNELS: list[str] = [
    "FP1-F7", "F7-T7", "T7-P7", "P7-O1", "FP1-F3",
    "F3-C3", "C3-P3", "P3-O1", "FP2-F4", "F4-C4",
    "C4-P4", "P4-O2", "FP2-F8", "F8-T8", "T8-P8",
    "P8-O2", "FZ-CZ",
]


class EDFReadError(Exception):
    """Raised when an EDF file cannot be read or is invalid."""


def is_invalid_segment(segment: np.ndarray, n_channels: int = TARGET_CHANNELS) -> bool:
    """Return ``True`` if a segment is corrupt and should be discarded.

    A segment is rejected when it contains NaN/Inf values, too many flat
    channels, an implausibly large amplitude, or mostly zeros.

    Args:
        segment: Array shaped ``(channels, samples)``.
        n_channels: Expected channel count, used for the flat-channel ratio.

    Returns:
        ``True`` if the segment is invalid, ``False`` otherwise.
    """
    if np.isnan(segment).any() or np.isinf(segment).any():
        return True
    if (segment.std(axis=1) < 1e-10).sum() > n_channels * 0.3:
        return True
    if np.abs(segment).max() > 500:
        return True
    if (segment == 0).mean() > 0.5:
        return True
    return False


def preprocess_edf(edf_path: str) -> dict:
    """Read an EDF file and produce model-ready segments.

    The same steps as training are applied: pick the 17 montage channels,
    band-pass filter 0.5-40 Hz, resample to 256 Hz, slice into overlapping
    10 s windows, drop corrupt windows, z-score per channel, then transpose
    each window to ``(time, channels)``.

    Args:
        edf_path: Absolute path to the ``.edf`` recording.

    Returns:
        A dict with keys:
            ``X``: ``(N, 2560, 17)`` float32 array, ready for ``model.predict``.
            ``starts``: ``(N,)`` segment start times in seconds.
            ``ends``: ``(N,)`` segment end times in seconds.
            ``info``: recording metadata (sample rate, duration, channels).

    Raises:
        EDFReadError: If the file cannot be read.
    """
    try:
        raw = mne.io.read_raw_edf(edf_path, preload=True, verbose=False)
    except Exception as exc:  # noqa: BLE001 - surface any reader failure uniformly
        raise EDFReadError(f"EDF could not be read: {exc}") from exc

    # Pick the montage channels; fall back to the first channels when the exact
    # names are not present (matches the training pipeline).
    picked = [name for name in MONTAGE_CHANNELS if name in raw.ch_names]
    if len(picked) < TARGET_CHANNELS:
        picked = raw.ch_names[:TARGET_CHANNELS]
    else:
        picked = picked[:TARGET_CHANNELS]

    try:
        raw.pick(picked)
        raw.reorder_channels(picked)  # guarantee a deterministic channel order
    except Exception:  # noqa: BLE001 - channel selection is best-effort
        pass

    used_channels = list(raw.ch_names)

    raw.filter(0.5, 40.0, fir_design="firwin", verbose=False)
    if int(round(raw.info["sfreq"])) != SAMPLE_RATE:
        raw.resample(SAMPLE_RATE, verbose=False)

    data, _ = raw[:]                                      # (channels, samples), volts
    data = np.nan_to_num(data, nan=0.0, posinf=0.0, neginf=0.0)
    duration_sec = data.shape[1] / SAMPLE_RATE
    del raw

    # Force exactly TARGET_CHANNELS rows (pad with zeros / trim as needed).
    if data.shape[0] > TARGET_CHANNELS:
        data = data[:TARGET_CHANNELS, :]
    elif data.shape[0] < TARGET_CHANNELS:
        data = np.vstack([data, np.zeros((TARGET_CHANNELS - data.shape[0], data.shape[1]))])

    segments: list[np.ndarray] = []
    starts: list[float] = []
    ends: list[float] = []

    for start in range(0, data.shape[1] - WINDOW_SAMPLES, STRIDE_SAMPLES):
        end = start + WINDOW_SAMPLES
        segment = data[:, start:end].copy()              # (17, 2560)

        if is_invalid_segment(segment, TARGET_CHANNELS):
            continue

        mean = segment.mean(axis=1, keepdims=True)
        std = segment.std(axis=1, keepdims=True) + 1e-8
        segment = (segment - mean) / std

        segment = segment.T                              # (17, 2560) -> (2560, 17)
        segments.append(segment)
        starts.append(start / SAMPLE_RATE)
        ends.append(end / SAMPLE_RATE)

    if segments:
        X = np.asarray(segments, dtype=np.float32)
    else:
        X = np.empty((0, WINDOW_SAMPLES, TARGET_CHANNELS), dtype=np.float32)

    return {
        "X": X,
        "starts": np.asarray(starts, dtype=np.float32),
        "ends": np.asarray(ends, dtype=np.float32),
        "info": {
            "sfreq": SAMPLE_RATE,
            "duration_sec": round(float(duration_sec), 1),
            "n_channels_used": len(used_channels),
            "channel_names": used_channels,
            "window_sec": 10,
            "stride_sec": 5,
        },
    }
