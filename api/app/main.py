"""Epilepsy prediction API (FastAPI).

Run from the ``api/`` directory:
    uvicorn app.main:app --host 0.0.0.0 --port 8000

Endpoints:
    GET    /health          service and model status
    POST   /predict         upload .edf (+ optional .edf.seizures), returns analysis
    GET    /history         summary list of past predictions
    GET    /history/{id}    full analysis for one prediction
    DELETE /history/{id}    delete a record
"""
from __future__ import annotations

import os
import shutil
import sys
import tempfile
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

# Force UTF-8 stdout/stderr so Turkish log output does not crash on the
# Windows console (cp1254). Harmless on macOS/Linux.
try:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
except Exception:  # noqa: BLE001
    pass

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from . import db
from . import model as model_mod
from .preprocessing import EDFReadError, preprocess_edf
from .schemas import HealthOut, HistoryItem
from .seizures import compare_intervals, parse_seizures

# Model lives at the project root by default; overridable via env for Colab/CI.
MODEL_PATH: str = os.environ.get(
    "EPILEPSY_MODEL_PATH",
    str(Path(__file__).resolve().parents[2] / "best_model.keras"),
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialise the database and load the model once at startup."""
    db.init_db()
    print(f"[startup] Loading model: {MODEL_PATH}")
    model_mod.load_model(MODEL_PATH)
    print(f"[startup] Model ready. input_shape={model_mod.model_input_shape()}")
    yield


app = FastAPI(
    title="Epilepsy Prediction API",
    description="Inter-ictal / pre-ictal / ictal prediction from an EEG (.edf) file.",
    version="1.0.0",
    lifespan=lifespan,
)

# Allow access from the mobile app (development: allow all origins).
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root() -> dict:
    """Basic service info."""
    return {"name": "Epilepsy Prediction API", "docs": "/docs", "health": "/health"}


@app.get("/health", response_model=HealthOut)
def health() -> HealthOut:
    """Return service status, whether the model is loaded, and class labels."""
    return HealthOut(
        status="ok",
        model_loaded=model_mod.is_loaded(),
        model_input_shape=model_mod.model_input_shape(),
        classes={str(k): v for k, v in model_mod.CLASS_LABELS_FULL.items()},
    )


@app.post("/predict")
def predict(
    file: UploadFile = File(..., description=".edf EEG file (required)"),
    seizures_file: Optional[UploadFile] = File(
        None, description=".edf.seizures ground-truth (optional)"
    ),
) -> dict:
    """Predict on an uploaded EEG recording and store the result.

    Accepts a required ``.edf`` file and an optional ``.edf.seizures`` file.
    Returns the full analysis dict and persists a row in the history database.
    """
    if not model_mod.is_loaded():
        raise HTTPException(status_code=503, detail="Model henüz yüklü değil.")

    filename = file.filename or "upload.edf"
    if not filename.lower().endswith(".edf"):
        raise HTTPException(
            status_code=400, detail="Lütfen .edf uzantılı bir EEG dosyası yükleyin."
        )

    stem = Path(filename).name[:-4] or "kayit"
    tmpdir = tempfile.mkdtemp(prefix="epi_")
    try:
        # Write the .edf to a temporary file.
        edf_path = os.path.join(tmpdir, f"{stem}.edf")
        with open(edf_path, "wb") as out:
            shutil.copyfileobj(file.file, out)

        # Optional .edf.seizures, saved with the matching base name so wfdb pairs them.
        seizures_path: Optional[str] = None
        if seizures_file is not None and (seizures_file.filename or ""):
            seizures_path = os.path.join(tmpdir, f"{stem}.edf.seizures")
            with open(seizures_path, "wb") as out:
                shutil.copyfileobj(seizures_file.file, out)

        # Preprocess (same pipeline as training).
        try:
            pre = preprocess_edf(edf_path)
        except EDFReadError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

        # Predict and analyse.
        analysis = model_mod.analyze(pre, filename=filename)

        # Optional ground-truth comparison.
        if seizures_path:
            ground_truth = parse_seizures(seizures_path, sfreq=pre["info"]["sfreq"])
            if ground_truth.get("available"):
                ground_truth["comparison"] = compare_intervals(
                    analysis["seizure_intervals_detected"], ground_truth["intervals"]
                )
            analysis["ground_truth"] = ground_truth

        # Persist and return.
        new_id = db.insert(analysis)
        analysis["id"] = new_id
        return analysis
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)


@app.get("/history", response_model=list[HistoryItem])
def history(limit: int = 100) -> list[dict]:
    """Return recent predictions (summary list)."""
    return db.list_history(limit)


@app.get("/history/{item_id}")
def history_detail(item_id: int) -> dict:
    """Return the full analysis for one prediction id."""
    data = db.get_by_id(item_id)
    if data is None:
        raise HTTPException(status_code=404, detail="Kayıt bulunamadı.")
    return data


@app.delete("/history/{item_id}")
def history_delete(item_id: int) -> dict:
    """Delete one prediction by id."""
    if not db.delete(item_id):
        raise HTTPException(status_code=404, detail="Kayıt bulunamadı.")
    return {"deleted": item_id}
