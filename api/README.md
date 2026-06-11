# Epilepsy Prediction API (FastAPI)

A REST service that accepts an EEG `.edf` recording, runs the exact same
preprocessing pipeline used during training, predicts with `best_model.keras`
(CNN + Bi-LSTM), and returns a rich analysis. Each prediction is stored in a
local SQLite database (`history.db`).

## Classes

| Id | Meaning |
|----|---------|
| 0  | Inter-ictal (healthy) |
| 1  | Pre-ictal (before a seizure) |
| 2  | Ictal (seizure) |

## Model input / output

- Input: `(N, 2560, 17)` — 2560 time samples (10 s at 256 Hz) by 17 channels.
- Output: `(N, 3)` softmax probabilities.
- Preprocessing produces `(17, 2560)` segments; they are transposed to
  `(2560, 17)` before inference (handled automatically in `app/preprocessing.py`).

## Requirements

- Python 3.12 or 3.13
- Packages listed in `requirements.txt` (FastAPI, TensorFlow/Keras, MNE, wfdb, ...)

## Setup

Windows (PowerShell):

```powershell
cd api
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

macOS / Linux:

```bash
cd api
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

> If TensorFlow fails to install on Python 3.13, create the environment with
> Python 3.12 instead.

## Run

```bash
cd api
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

- `--host 0.0.0.0` is required so a phone on the same network can reach the API.
- Interactive docs: `http://localhost:8000/docs`
- The model is loaded into memory on first startup (a few seconds).

If a mobile device cannot connect, allow inbound traffic on port 8000 in the
operating system firewall.

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET    | `/health` | Service and model status |
| POST   | `/predict` | `file` (.edf, required) + `seizures_file` (.edf.seizures, optional) |
| GET    | `/history` | Summary list of past predictions |
| GET    | `/history/{id}` | Full analysis for one prediction |
| DELETE | `/history/{id}` | Delete a record |

## Project layout

```
app/
  main.py            FastAPI app and endpoints
  preprocessing.py   .edf -> (N, 2560, 17) segments
  model.py           model loading, prediction, analysis
  seizures.py        optional .edf.seizures ground-truth parsing
  db.py              SQLite history store
  schemas.py         Pydantic response models
```

## Example response (`/predict`, abbreviated)

```json
{
  "id": 1,
  "filename": "chb24_01.edf",
  "verdict": "Nöbet tespit edildi",
  "verdict_class": 2,
  "summary": {
    "n_segments": 718,
    "counts": { "inter": 690, "pre": 23, "ictal": 5 },
    "percentages": { "inter": 96.1, "pre": 3.2, "ictal": 0.7 },
    "dominant_class": 0
  },
  "preictal_risk": 4.5,
  "seizure_intervals_detected": [{ "start_sec": 490, "end_sec": 505, "duration_sec": 15 }],
  "timeline": { "times": [], "prob_inter": [], "prob_pre": [], "prob_ictal": [] },
  "ground_truth": { "available": true, "intervals": [], "comparison": {} },
  "meta": { "duration_sec": 3600, "sfreq": 256, "n_channels_used": 17 }
}
```
