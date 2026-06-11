"""EEG seizure prediction - training pipeline (CHB-MIT).

Trains the CNN + Bi-LSTM model saved as ``best_model.keras``. The pipeline:
preprocess EDF recordings into labelled 10 s segments, build a class-balanced
dataset, then train and evaluate.

The script runs both locally and on Google Colab. Seizure timing is read from
``{patient}-summary.txt`` when present (the CHB-MIT layout on Drive), otherwise
from ``{recording}.edf.seizures`` annotation files (e.g. the local sample set).

Dependencies: tensorflow, mne, numpy, scikit-learn, wfdb
(on Colab: ``!pip install mne wfdb`` in a separate cell, and mount Drive).

Configuration via environment variables (all optional):
    EPILEPSY_DATA_DIR    directory containing the chb* patient folders
    EPILEPSY_OUT_DIR     directory for the per-patient segment cache (.npz)
    EPILEPSY_MODEL_OUT   output path for the trained model
    EPILEPSY_EPOCHS      number of training epochs (default 50)
    EPILEPSY_BATCH_SIZE  training batch size (default 64)
"""
from __future__ import annotations

import os
import re
from pathlib import Path
from typing import Optional

import mne
import numpy as np
import tensorflow as tf
from sklearn.metrics import classification_report, confusion_matrix
from sklearn.model_selection import train_test_split
from tensorflow.keras import layers, models
from tensorflow.keras.callbacks import (
    EarlyStopping,
    ModelCheckpoint,
    ReduceLROnPlateau,
)

# Signal / segmentation constants
TARGET_CHANNELS: int = 17
SAMPLE_RATE: int = 256
WINDOW_SAMPLES: int = SAMPLE_RATE * 10   # 2560 samples (10 seconds)
STRIDE_SAMPLES: int = SAMPLE_RATE * 5    # 1280 samples (5 second hop)
PREICTAL_SEC: int = 30 * 60              # pre-ictal window before a seizure
MAX_SEIZURE_FREE_FILES: int = 3          # seizure-free recordings kept per patient
N_CLASSES: int = 3                       # 0 inter-ictal, 1 pre-ictal, 2 ictal

# 17 bipolar montage channels, in a fixed order.
MONTAGE_CHANNELS: list[str] = [
    "FP1-F7", "F7-T7", "T7-P7", "P7-O1", "FP1-F3",
    "F3-C3", "C3-P3", "P3-O1", "FP2-F4", "F4-C4",
    "C4-P4", "P4-O2", "FP2-F8", "F8-T8", "T8-P8",
    "P8-O2", "FZ-CZ",
]

SCRIPT_DIR = Path(__file__).resolve().parent


def _default_data_dir() -> Path:
    """Pick the data directory: env override, Colab Drive, or local ``dataset/``."""
    env = os.environ.get("EPILEPSY_DATA_DIR")
    if env:
        return Path(env)
    colab = Path("/content/drive/MyDrive/epilepsi_proje/data")
    if colab.is_dir():
        return colab
    return SCRIPT_DIR / "dataset"


DATA_DIR: Path = _default_data_dir()
OUT_DIR: Path = Path(os.environ.get("EPILEPSY_OUT_DIR", str(DATA_DIR.parent / "segments")))
MODEL_OUT: Path = Path(os.environ.get("EPILEPSY_MODEL_OUT", str(SCRIPT_DIR / "best_model.keras")))
EPOCHS: int = int(os.environ.get("EPILEPSY_EPOCHS", "50"))
BATCH_SIZE: int = int(os.environ.get("EPILEPSY_BATCH_SIZE", "64"))


def discover_patients(data_dir: Path) -> list[str]:
    """Return the ``chb*`` patient folder names found in ``data_dir``."""
    if not data_dir.is_dir():
        return []
    return sorted(
        p.name for p in data_dir.iterdir() if p.is_dir() and re.match(r"^chb\d+$", p.name)
    )


def parse_summary(path: Path) -> dict[str, list[tuple[int, int]]]:
    """Parse a CHB-MIT ``-summary.txt`` file into per-recording seizure intervals.

    Args:
        path: Path to ``{patient}-summary.txt``.

    Returns:
        Mapping of EDF file name to a list of ``(start_sec, end_sec)`` intervals
        (empty list for recordings without seizures).
    """
    result: dict[str, list[tuple[int, int]]] = {}
    current: Optional[str] = None
    start: Optional[int] = None
    for raw_line in path.read_text(errors="ignore").splitlines():
        line = raw_line.strip()
        if line.startswith("File Name:"):
            current = line.split(":", 1)[1].strip()
            result.setdefault(current, [])
        elif "Start Time:" in line and "File" not in line:
            digits = "".join(ch for ch in line.split("Time:")[1] if ch.isdigit())
            if digits:
                start = int(digits)
        elif "End Time:" in line and "File" not in line:
            digits = "".join(ch for ch in line.split("Time:")[1] if ch.isdigit())
            if digits and current and start is not None:
                result[current].append((start, int(digits)))
                start = None
    return result


def read_seizures_file(seizures_path: Path, sample_rate: int = SAMPLE_RATE) -> list[tuple[int, int]]:
    """Read seizure intervals from a ``.edf.seizures`` WFDB annotation file.

    Args:
        seizures_path: Path to the ``{recording}.edf.seizures`` file.
        sample_rate: Sampling rate used to convert sample indices to seconds.

    Returns:
        A list of ``(start_sec, end_sec)`` intervals (empty if the file is absent).
    """
    if not seizures_path.exists():
        return []
    try:
        import wfdb
    except ImportError as exc:  # pragma: no cover - environment dependent
        raise SystemExit("wfdb is required to read .seizures files: pip install wfdb") from exc

    record_base = str(seizures_path)[: -len(".seizures")]  # ".../chb24_01.edf"
    ann = wfdb.rdann(record_base, "seizures")
    samples = list(getattr(ann, "sample", []))
    fs = getattr(ann, "fs", None) or sample_rate

    intervals: list[tuple[int, int]] = []
    for i in range(0, len(samples) - 1, 2):
        s = int(samples[i] / fs)
        e = int(samples[i + 1] / fs)
        intervals.append((min(s, e), max(s, e)))
    return intervals


def is_invalid_segment(segment: np.ndarray, n_channels: int = TARGET_CHANNELS) -> bool:
    """Return ``True`` if a segment is corrupt and should be discarded."""
    if np.isnan(segment).any() or np.isinf(segment).any():
        return True
    if (segment.std(axis=1) < 1e-10).sum() > n_channels * 0.3:
        return True
    if np.abs(segment).max() > 500:
        return True
    if (segment == 0).mean() > 0.5:
        return True
    return False


def process_edf(
    edf_path: Path, seizure_intervals: list[tuple[int, int]]
) -> Optional[tuple[np.ndarray, np.ndarray]]:
    """Read one EDF file and produce labelled segments.

    Applies channel selection, band-pass filtering, resampling, windowing,
    per-channel z-scoring, and labelling (2 ictal, 1 pre-ictal, 0 inter-ictal).

    Args:
        edf_path: Path to the ``.edf`` recording.
        seizure_intervals: ``(start_sec, end_sec)`` seizure intervals for this file.

    Returns:
        ``(X, y)`` with ``X`` shaped ``(N, 17, 2560)`` and ``y`` shaped ``(N,)``,
        or ``None`` if the file could not be read or yielded no valid segments.
    """
    try:
        raw = mne.io.read_raw_edf(str(edf_path), preload=True, verbose=False)
    except Exception as exc:  # noqa: BLE001
        print(f"  ! failed to read {edf_path.name}: {exc}")
        return None

    picked = [c for c in MONTAGE_CHANNELS if c in raw.ch_names]
    if len(picked) < TARGET_CHANNELS:
        picked = raw.ch_names[:TARGET_CHANNELS]
    else:
        picked = picked[:TARGET_CHANNELS]
    try:
        raw.pick(picked)
        raw.reorder_channels(picked)
    except Exception:  # noqa: BLE001
        pass

    raw.filter(0.5, 40.0, fir_design="firwin", verbose=False)
    if int(round(raw.info["sfreq"])) != SAMPLE_RATE:
        raw.resample(SAMPLE_RATE, verbose=False)

    data, _ = raw[:]
    data = np.nan_to_num(data, nan=0.0, posinf=0.0, neginf=0.0)
    del raw

    if data.shape[0] > TARGET_CHANNELS:
        data = data[:TARGET_CHANNELS, :]
    elif data.shape[0] < TARGET_CHANNELS:
        data = np.vstack([data, np.zeros((TARGET_CHANNELS - data.shape[0], data.shape[1]))])

    segments: list[np.ndarray] = []
    labels: list[int] = []
    for start in range(0, data.shape[1] - WINDOW_SAMPLES, STRIDE_SAMPLES):
        end = start + WINDOW_SAMPLES
        segment = data[:, start:end].copy()
        if is_invalid_segment(segment):
            continue

        t0 = start / SAMPLE_RATE
        t1 = end / SAMPLE_RATE
        label = 0
        for s, e in seizure_intervals:
            if t0 >= s and t1 <= e + 5:
                label = 2
                break
            if t1 <= s and t0 >= (s - PREICTAL_SEC):
                label = 1
                break

        mean = segment.mean(axis=1, keepdims=True)
        std = segment.std(axis=1, keepdims=True) + 1e-8
        segment = (segment - mean) / std

        segments.append(segment)
        labels.append(label)

    if not segments:
        return None
    return np.asarray(segments, dtype=np.float32), np.asarray(labels, dtype=np.int64)


def process_patient(patient: str, data_dir: Path, out_dir: Path) -> None:
    """Preprocess one patient's recordings and cache the segments as ``.npz``.

    Args:
        patient: Patient folder name (e.g. ``chb24``).
        data_dir: Directory containing patient folders.
        out_dir: Directory for the segment cache.
    """
    out_path = out_dir / f"{patient}.npz"
    if out_path.exists():
        print(f"  {patient}: already processed, skipping")
        return

    pdir = data_dir / patient
    edfs = sorted(f.name for f in pdir.glob("*.edf"))
    if not edfs:
        print(f"  {patient}: no .edf files")
        return

    summary_path = pdir / f"{patient}-summary.txt"
    summary_map = parse_summary(summary_path) if summary_path.exists() else None

    intervals_map: dict[str, list[tuple[int, int]]] = {}
    for edf in edfs:
        if summary_map is not None:
            intervals_map[edf] = summary_map.get(edf, [])
        else:
            intervals_map[edf] = read_seizures_file(pdir / f"{edf}.seizures")

    seizure_files = [edf for edf in edfs if intervals_map[edf]]
    free_files = [edf for edf in edfs if not intervals_map[edf]][:MAX_SEIZURE_FREE_FILES]

    x_parts: list[np.ndarray] = []
    y_parts: list[np.ndarray] = []
    for edf in seizure_files + free_files:
        result = process_edf(pdir / edf, intervals_map[edf])
        if result is None:
            continue
        x_parts.append(result[0])
        y_parts.append(result[1])
        print(
            f"  {patient}/{edf}: {result[0].shape[0]} segments "
            f"(ictal={(result[1] == 2).sum()} pre={(result[1] == 1).sum()} "
            f"inter={(result[1] == 0).sum()})"
        )

    if x_parts:
        x = np.concatenate(x_parts, axis=0)
        y = np.concatenate(y_parts, axis=0)
        np.savez_compressed(out_path, X=x, y=y)
        print(f"  {patient}: saved {x.shape} -> {out_path.name}")


def augment_segment(segment: np.ndarray, n_copies: int = 1) -> np.ndarray:
    """Return the segment plus ``n_copies`` noisy copies (Gaussian, sigma 0.05)."""
    out = [segment]
    for _ in range(n_copies):
        noise = np.random.normal(0, 0.05, segment.shape).astype(np.float32)
        out.append(segment + noise)
    return np.asarray(out, dtype=np.float32)


def build_balanced_dataset(out_dir: Path, patients: list[str]) -> tuple[np.ndarray, np.ndarray]:
    """Combine per-patient caches into a class-balanced dataset (~40/40/20).

    Ictal segments are oversampled with augmentation; inter-ictal and pre-ictal
    segments are undersampled to twice the ictal count.

    Args:
        out_dir: Directory holding the per-patient ``.npz`` caches.
        patients: Patient names to include.

    Returns:
        ``(X, y)`` with ``X`` shaped ``(N, 17, 2560)`` (shuffled).
    """
    x_all: list[np.ndarray] = []
    y_all: list[np.ndarray] = []
    for patient in patients:
        path = out_dir / f"{patient}.npz"
        if not path.exists():
            continue
        npz = np.load(path)
        x, y = npz["X"], npz["y"]

        idx_inter = np.where(y == 0)[0]
        idx_pre = np.where(y == 1)[0]
        idx_ictal = np.where(y == 2)[0]
        if len(idx_ictal) == 0:
            print(f"  {patient}: no ictal segments, skipped")
            continue

        x_ictal_parts = [augment_segment(x[i], n_copies=1) for i in idx_ictal]
        x_ictal = np.concatenate(x_ictal_parts, axis=0)
        y_ictal = np.full(len(x_ictal), 2, dtype=np.int64)

        target = len(y_ictal) * 2
        n_inter = min(len(idx_inter), target)
        n_pre = min(len(idx_pre), target)
        sel_inter = np.random.choice(idx_inter, n_inter, replace=False)
        sel_pre = np.random.choice(idx_pre, n_pre, replace=False)

        x_all.append(np.concatenate([x[sel_inter], x[sel_pre], x_ictal], axis=0))
        y_all.append(np.concatenate([y[sel_inter], y[sel_pre], y_ictal], axis=0))
        print(f"  {patient}: inter={n_inter} pre={n_pre} ictal={len(y_ictal)}")

    if not x_all:
        raise SystemExit("No usable data (no patient has ictal segments).")

    x = np.concatenate(x_all, axis=0)
    y = np.concatenate(y_all, axis=0)
    perm = np.random.permutation(len(x))
    return x[perm], y[perm]


def build_model(
    window: int = WINDOW_SAMPLES, channels: int = TARGET_CHANNELS, n_classes: int = N_CLASSES
) -> tf.keras.Model:
    """Build and compile the CNN + Bi-LSTM model (input ``(window, channels)``)."""
    model = models.Sequential(
        [
            layers.Input(shape=(window, channels)),
            layers.Conv1D(64, 32, padding="same"),
            layers.BatchNormalization(),
            layers.ReLU(),
            layers.MaxPooling1D(8),
            layers.Dropout(0.3),
            layers.Conv1D(128, 16, padding="same"),
            layers.BatchNormalization(),
            layers.ReLU(),
            layers.MaxPooling1D(4),
            layers.Dropout(0.3),
            layers.Bidirectional(layers.LSTM(128, return_sequences=True)),
            layers.GlobalAveragePooling1D(),
            layers.Dropout(0.3),
            layers.Dense(64, activation="relu"),
            layers.BatchNormalization(),
            layers.Dropout(0.3),
            layers.Dense(n_classes, activation="softmax"),
        ]
    )
    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=1e-3),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
    )
    return model


def main() -> None:
    """Run the full pipeline: preprocess, balance, train, evaluate."""
    mne.set_log_level("ERROR")
    np.random.seed(42)
    tf.random.set_seed(42)

    print(f"Data dir : {DATA_DIR}")
    print(f"Segments : {OUT_DIR}")
    print(f"Model out: {MODEL_OUT}")
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    patients = discover_patients(DATA_DIR)
    if not patients:
        raise SystemExit(f"No patient folders (chb*) found in {DATA_DIR}")
    print(f"Patients : {patients}")

    print("\n== Preprocessing ==")
    for patient in patients:
        process_patient(patient, DATA_DIR, OUT_DIR)

    print("\n== Building balanced dataset ==")
    x, y = build_balanced_dataset(OUT_DIR, patients)
    print(f"Balanced : X={x.shape} inter={(y == 0).sum()} pre={(y == 1).sum()} ictal={(y == 2).sum()}")

    # Transpose (N, channels, time) -> (N, time, channels) for the model input.
    x = np.transpose(x, (0, 2, 1))
    print(f"Model input: {x.shape}")

    x_train, x_tmp, y_train, y_tmp = train_test_split(
        x, y, test_size=0.30, stratify=y, random_state=42
    )
    x_val, x_test, y_val, y_test = train_test_split(
        x_tmp, y_tmp, test_size=0.50, stratify=y_tmp, random_state=42
    )
    print(f"Split    : train={len(y_train)} val={len(y_val)} test={len(y_test)}")

    model = build_model()
    model.summary()

    callbacks = [
        EarlyStopping(monitor="val_loss", patience=12, restore_best_weights=True, verbose=1),
        ModelCheckpoint(str(MODEL_OUT), monitor="val_loss", save_best_only=True, verbose=1),
        ReduceLROnPlateau(monitor="val_loss", factor=0.5, patience=3, min_lr=1e-5, verbose=1),
    ]

    print("\n== Training ==")
    model.fit(
        x_train,
        y_train,
        validation_data=(x_val, y_val),
        epochs=EPOCHS,
        batch_size=BATCH_SIZE,
        callbacks=callbacks,
        verbose=1,
    )

    print("\n== Evaluation ==")
    probs = model.predict(x_test, batch_size=BATCH_SIZE, verbose=0)
    y_pred = probs.argmax(axis=1)
    print(classification_report(y_test, y_pred, target_names=["Inter-ictal", "Pre-ictal", "Ictal"]))
    print("Confusion matrix:")
    print(confusion_matrix(y_test, y_pred))
    print(f"\nModel saved to: {MODEL_OUT}")


if __name__ == "__main__":
    main()
