"""Model loading, prediction, and file-level analysis.

The model is loaded once (at FastAPI startup) and kept in memory. ``analyze``
takes preprocessed segments and returns a rich analysis dict consumed by the
mobile app's charts. User-facing strings (verdict, class labels) are Turkish
because the mobile UI is Turkish.
"""
from __future__ import annotations

import threading
from datetime import datetime, timezone
from typing import Any, Optional

import numpy as np

# Class labels (Turkish, shown in the mobile UI).
CLASS_LABELS: dict[int, str] = {0: "İnter-iktal", 1: "Pre-iktal", 2: "İktal"}
CLASS_LABELS_FULL: dict[int, str] = {
    0: "İnter-iktal (Sağlıklı)",
    1: "Pre-iktal (Nöbet Öncesi)",
    2: "İktal (Nöbet Anı)",
}
MODEL_VERSION: str = "best_model.keras · CNN + Bi-LSTM"

_model: Any = None
_lock = threading.Lock()


def load_model(path: str) -> Any:
    """Load the Keras model once in a thread-safe manner.

    Args:
        path: Path to the ``.keras`` model file.

    Returns:
        The loaded Keras model.
    """
    global _model
    with _lock:
        if _model is None:
            import keras  # heavy import, done lazily at startup
            _model = keras.models.load_model(path)
    return _model


def get_model() -> Any:
    """Return the loaded model (or ``None`` if not yet loaded)."""
    return _model


def is_loaded() -> bool:
    """Return whether the model has been loaded."""
    return _model is not None


def model_input_shape() -> Optional[list]:
    """Return the model input shape, or ``None`` if not loaded."""
    return list(_model.input_shape) if _model is not None else None


def _merge_ictal_intervals(
    starts: np.ndarray, ends: np.ndarray, preds: np.ndarray, target_class: int = 2
) -> list[dict]:
    """Merge adjacent/overlapping ictal segments into continuous intervals.

    Args:
        starts: Segment start times in seconds.
        ends: Segment end times in seconds.
        preds: Predicted class per segment.
        target_class: Class id treated as ictal (default ``2``).

    Returns:
        A list of ``{start_sec, end_sec, duration_sec}`` intervals.
    """
    idx = [i for i in range(len(preds)) if preds[i] == target_class]
    if not idx:
        return []
    spans = sorted([(float(starts[i]), float(ends[i])) for i in idx])
    merged = [list(spans[0])]
    for s, e in spans[1:]:
        if s <= merged[-1][1]:                  # overlapping or adjacent
            merged[-1][1] = max(merged[-1][1], e)
        else:
            merged.append([s, e])
    return [
        {"start_sec": round(s, 1), "end_sec": round(e, 1), "duration_sec": round(e - s, 1)}
        for s, e in merged
    ]


def _downsample(values: Any, max_points: int = 180) -> list[float]:
    """Downsample a sequence to at most ``max_points`` points (by striding)."""
    n = len(values)
    if n <= max_points:
        return [round(float(v), 4) for v in values]
    step = int(np.ceil(n / max_points))
    return [round(float(v), 4) for v in values[::step]]


def empty_analysis(filename: str, info: dict, reason: str) -> dict:
    """Build an analysis dict for a recording with no usable segments.

    Args:
        filename: Original uploaded file name.
        info: Recording metadata from :func:`preprocessing.preprocess_edf`.
        reason: Human-readable explanation (Turkish, shown in the UI).

    Returns:
        An analysis dict with a ``verdict_class`` of ``-1``.
    """
    return {
        "id": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "filename": filename,
        "verdict": "Analiz edilemedi",
        "verdict_detail": reason,
        "verdict_class": -1,
        "verdict_label": "Belirsiz",
        "summary": {
            "n_segments": 0,
            "counts": {"inter": 0, "pre": 0, "ictal": 0},
            "percentages": {"inter": 0.0, "pre": 0.0, "ictal": 0.0},
            "dominant_class": -1,
            "dominant_label": "Belirsiz",
        },
        "preictal_risk": 0.0,
        "seizure_intervals_detected": [],
        "timeline": {"times": [], "prob_inter": [], "prob_pre": [], "prob_ictal": [], "pred": []},
        "ground_truth": None,
        "meta": {**info, "model_version": MODEL_VERSION},
    }


def analyze(pre: dict, filename: str) -> dict:
    """Run the model and build the full analysis for one recording.

    Args:
        pre: Output of :func:`preprocessing.preprocess_edf` (``X``, ``starts``,
            ``ends``, ``info``).
        filename: Original uploaded file name.

    Returns:
        The rich analysis dict consumed by the mobile app (verdict, summary,
        detected seizure intervals, pre-ictal risk, timeline, metadata).
    """
    X = pre["X"]
    starts = pre["starts"]
    ends = pre["ends"]
    info = pre["info"]

    if X.shape[0] == 0:
        return empty_analysis(
            filename, info,
            "Dosyada geçerli (gürültüsüz) 10 saniyelik EEG segmenti bulunamadı.",
        )

    model = get_model()
    probs = model.predict(X, batch_size=64, verbose=0)          # (N, 3)
    probs = np.asarray(probs, dtype=np.float64)
    preds = probs.argmax(axis=1).astype(int)

    n = int(len(preds))
    c_inter = int((preds == 0).sum())
    c_pre = int((preds == 1).sum())
    c_ictal = int((preds == 2).sum())

    def pct(count: int) -> float:
        return round(100.0 * count / n, 1)

    counts = {"inter": c_inter, "pre": c_pre, "ictal": c_ictal}
    percentages = {"inter": pct(c_inter), "pre": pct(c_pre), "ictal": pct(c_ictal)}
    dominant_class = int(np.argmax([c_inter, c_pre, c_ictal]))

    # Detected seizure (ictal) intervals.
    seizure_intervals = _merge_ictal_intervals(starts, ends, preds)
    max_ictal_dur = max([iv["duration_sec"] for iv in seizure_intervals], default=0.0)

    # Pre-ictal risk score (0-100): blend of pre-ictal fraction and mean probability.
    pre_frac = c_pre / n
    mean_pre_prob = float(probs[:, 1].mean())
    preictal_risk = round(100.0 * (0.6 * pre_frac + 0.4 * mean_pre_prob), 1)

    # Verdict: ictal takes priority, then pre-ictal risk, then healthy.
    seizure_detected = (max_ictal_dur >= 15.0) or (c_ictal >= 3)
    if seizure_detected:
        verdict_class = 2
        verdict = "Nöbet tespit edildi"
        verdict_detail = (
            f"Kayıtta iktal (nöbet) aktivitesi saptandı. "
            f"{len(seizure_intervals)} nöbet aralığı, toplam iktal segment: {c_ictal}."
        )
    elif pre_frac >= 0.30 or preictal_risk >= 50:
        verdict_class = 1
        verdict = "Nöbet öncesi (pre-iktal) aktivite riski"
        verdict_detail = (
            f"Belirgin nöbet yok ancak pre-iktal örüntü baskın "
            f"(segmentlerin %{percentages['pre']}'i). Yakın takip önerilir."
        )
    else:
        verdict_class = 0
        verdict = "Sağlıklı — belirgin nöbet bulgusu yok"
        verdict_detail = (
            f"Kayıt büyük oranda inter-iktal (normal) görünüyor "
            f"(segmentlerin %{percentages['inter']}'i)."
        )

    # Timeline arrays for charting (downsampled).
    mids = (np.asarray(starts) + np.asarray(ends)) / 2.0
    timeline = {
        "times": _downsample(mids),
        "prob_inter": _downsample(probs[:, 0]),
        "prob_pre": _downsample(probs[:, 1]),
        "prob_ictal": _downsample(probs[:, 2]),
        "pred": [int(p) for p in (_downsample(preds.astype(float)) if n > 180 else preds.tolist())],
    }

    return {
        "id": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "filename": filename,
        "verdict": verdict,
        "verdict_detail": verdict_detail,
        "verdict_class": verdict_class,
        "verdict_label": CLASS_LABELS_FULL[verdict_class],
        "summary": {
            "n_segments": n,
            "counts": counts,
            "percentages": percentages,
            "dominant_class": dominant_class,
            "dominant_label": CLASS_LABELS_FULL[dominant_class],
        },
        "preictal_risk": preictal_risk,
        "seizure_intervals_detected": seizure_intervals,
        "timeline": timeline,
        "ground_truth": None,            # filled optionally by main.py (the API entrypoint)
        "meta": {**info, "model_version": MODEL_VERSION},
    }
