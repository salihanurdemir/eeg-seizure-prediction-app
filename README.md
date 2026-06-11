# EEG Seizure Prediction

An end-to-end system that classifies EEG recordings into three states -
**inter-ictal** (healthy), **pre-ictal** (before a seizure), and **ictal**
(seizure) - using a CNN + Bi-LSTM deep learning model trained on the CHB-MIT
Scalp EEG dataset.

The project has three parts:

| Part | Path | Description |
|------|------|-------------|
| Training | `main.py` | Preprocesses EDF recordings and trains the model (`best_model.keras`). |
| API | `api/` | FastAPI service that runs the model on an uploaded `.edf` file and returns an analysis. |
| Mobile app | `mobile/` | Expo / React Native app that uploads files and visualizes the results. |

## How it works

1. An EEG `.edf` recording is split into overlapping 10 s windows (17 channels,
   256 Hz), band-pass filtered (0.5-40 Hz) and z-scored per channel.
2. The CNN + Bi-LSTM model predicts a class for each window; the CNN extracts
   local waveform features and the bidirectional LSTM models their temporal
   evolution.
3. Window predictions are aggregated into a file-level verdict, detected seizure
   intervals, a pre-ictal risk score, and a probability timeline.
4. When a matching `.edf.seizures` annotation is also provided, the prediction is
   compared against the ground-truth seizure times.

## Screenshots

### Dashboard

<img src="app-images/1.Home_Page.jpeg" width="250" alt="Home screen" />

<sub>Summary cards (total analyses, seizures detected, average pre-ictal risk), the pre-ictal risk trend, the latest analysis donut, and the recent history list.</sub>

### Seizure (ictal) analysis

<table>
  <tr>
    <td><img src="app-images/2.Analysis_Ictal_Page.jpeg" width="240" alt="Verdict and distribution" /></td>
    <td><img src="app-images/3.Analysis_Ictal_Page.jpeg" width="240" alt="Timeline and intervals" /></td>
    <td><img src="app-images/4.Analysis_Ictal_Page.jpeg" width="240" alt="Ground-truth comparison" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Verdict, class distribution, and pre-ictal risk gauge.</sub></td>
    <td align="center"><sub>Probability timeline and detected seizure intervals.</sub></td>
    <td align="center"><sub>Predicted vs. real seizures and recording details.</sub></td>
  </tr>
</table>

### Pre-ictal analysis

<table>
  <tr>
    <td><img src="app-images/5.Analysis_PreIctal_Page.jpeg" width="240" alt="Pre-ictal verdict" /></td>
    <td><img src="app-images/6.Analysis_PreIctal_Page.jpeg" width="240" alt="Timeline and details" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Caution verdict, class distribution, and a medium risk gauge.</sub></td>
    <td align="center"><sub>Timeline, "no seizure detected", and recording details.</sub></td>
  </tr>
</table>

### New prediction

<table>
  <tr>
    <td><img src="app-images/7.Add_New_Prediction_Page.jpeg" width="240" alt="Pick a file" /></td>
    <td><img src="app-images/8.Add_New_Prediction_Page.jpeg" width="240" alt="File selected" /></td>
    <td><img src="app-images/9.Add_New_Prediction_Page.jpeg" width="240" alt="Analyzing" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Pick an EEG (.edf) file; a ground-truth file is optional.</sub></td>
    <td align="center"><sub>A file selected, ready to analyze.</sub></td>
    <td align="center"><sub>Uploading and running the model.</sub></td>
  </tr>
</table>

<img src="app-images/10.Analysis_Of_Added_New_Prediction_Page.jpeg" width="250" alt="New prediction result" />

<sub>The resulting analysis for the newly uploaded recording.</sub>

## Model

- Input: `(2560, 17)` - 2560 time samples (10 s at 256 Hz) by 17 channels.
- Architecture: `Conv1D -> Conv1D -> Bidirectional LSTM -> Dense -> softmax(3)`.
- Output: probabilities for the three classes.

## Quick start

Train the model (optional - a trained `best_model.keras` is included):

```bash
pip install tensorflow mne numpy scikit-learn wfdb
python main.py
```

Run the API (see `api/README.md`):

```bash
cd api
python -m venv .venv
# Windows: .\.venv\Scripts\Activate.ps1   macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Run the mobile app (see `mobile/README.md`):

```bash
cd mobile
npm install
npx expo start
```

Set the API address in `mobile/src/services/config.ts` to your computer's LAN IP
(e.g. `http://192.168.1.100:8000`); the phone and computer must share a network.

## Repository layout

```
main.py            Training pipeline (CHB-MIT)
best_model.keras   Trained CNN + Bi-LSTM model
dataset/           Sample CHB-MIT recordings (.edf and .edf.seizures)
api/               FastAPI prediction service
mobile/            Expo / React Native application
app-images/        App screenshots used in this README
```

## Dataset

CHB-MIT Scalp EEG Database (PhysioNet). For thesis/demo purposes the system runs
on `.edf` files; the architecture can be adapted to a live acquisition stream.
