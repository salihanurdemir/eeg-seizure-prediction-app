"""Optional ground-truth parsing for ``.edf.seizures`` annotations.

CHB-MIT ``.seizures`` files are WFDB binary annotations. When uploaded
alongside the ``.edf``, the true seizure intervals are read and compared with
the model's prediction. Parsing is best-effort: on any failure the prediction
flow is unaffected. User-facing ``note`` strings are Turkish (shown in the UI).
"""
from __future__ import annotations

import os


def parse_seizures(seizures_path: str, sfreq: int = 256) -> dict:
    """Parse a ``.edf.seizures`` annotation file into seizure intervals.

    Args:
        seizures_path: Path to the ``.edf.seizures`` file.
        sfreq: Sampling rate used to convert sample indices to seconds.

    Returns:
        ``{"available": bool, "intervals": [...], "note": str}`` where each
        interval is ``{start_sec, end_sec, duration_sec}``.
    """
    result: dict = {"available": False, "intervals": [], "note": ""}
    if not seizures_path or not os.path.exists(seizures_path):
        result["note"] = "Ground-truth dosyası sağlanmadı."
        return result

    try:
        import wfdb

        # wfdb builds the filename as f"{record_base}.{extension}".
        # "chb24_01.edf.seizures" -> record_base="chb24_01.edf", extension="seizures".
        if seizures_path.endswith(".seizures"):
            record_base = seizures_path[: -len(".seizures")]
            extension = "seizures"
        else:
            record_base, ext = os.path.splitext(seizures_path)
            extension = ext.lstrip(".")

        ann = wfdb.rdann(record_base, extension)
        samples = list(getattr(ann, "sample", []))
        fs = getattr(ann, "fs", None) or sfreq

        # CHB-MIT annotations come as (onset, offset) pairs.
        intervals = []
        for i in range(0, len(samples) - 1, 2):
            start = float(samples[i]) / fs
            end = float(samples[i + 1]) / fs
            if end < start:
                start, end = end, start
            intervals.append(
                {
                    "start_sec": round(start, 1),
                    "end_sec": round(end, 1),
                    "duration_sec": round(end - start, 1),
                }
            )

        # Handle a trailing unpaired annotation as a zero-length marker.
        if len(samples) % 2 == 1:
            start = float(samples[-1]) / fs
            intervals.append(
                {"start_sec": round(start, 1), "end_sec": round(start, 1), "duration_sec": 0.0}
            )

        result["intervals"] = intervals
        result["available"] = len(intervals) > 0
        result["note"] = (
            f"{len(intervals)} gerçek nöbet aralığı okundu."
            if intervals
            else "Annotasyon okundu ancak aralık çıkarılamadı."
        )
    except Exception as exc:  # noqa: BLE001 - best-effort, never break prediction
        result["note"] = f"Ground-truth ayrıştırılamadı: {exc}"

    return result


def _overlap(a: dict, b: dict) -> float:
    """Return the overlap of two intervals in seconds (``>= 0``)."""
    lo = max(a["start_sec"], b["start_sec"])
    hi = min(a["end_sec"], b["end_sec"])
    return max(0.0, hi - lo)


def compare_intervals(detected: list[dict], truth: list[dict]) -> dict:
    """Compare detected seizure intervals against ground-truth intervals.

    Args:
        detected: Intervals predicted by the model.
        truth: Ground-truth intervals from the ``.seizures`` file.

    Returns:
        ``{n_truth, n_caught, caught_ratio, per_truth}`` where ``per_truth``
        lists each true seizure with whether it was caught and the overlap.
    """
    per_truth = []
    n_caught = 0
    for t in truth:
        best = 0.0
        for d in detected:
            best = max(best, _overlap(d, t))
        caught = best > 0.0
        if caught:
            n_caught += 1
        per_truth.append(
            {
                "start_sec": t["start_sec"],
                "end_sec": t["end_sec"],
                "caught": caught,
                "overlap_sec": round(best, 1),
            }
        )
    n_truth = len(truth)
    return {
        "n_truth": n_truth,
        "n_caught": n_caught,
        "caught_ratio": round(n_caught / n_truth, 2) if n_truth else 0.0,
        "per_truth": per_truth,
    }
