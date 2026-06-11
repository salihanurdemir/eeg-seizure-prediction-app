# EEG Seizure Prediction - Mobile App (Expo / React Native)

A mobile client that uploads an EEG `.edf` recording to the prediction API and
visualizes the model's results with charts. Light, clean, health-oriented UI.
All charts are drawn with `react-native-svg` (no third-party chart library).

## Requirements

- Node.js 18+ and npm
- The Expo Go app on a physical device (or an emulator/simulator)
- The prediction API running and reachable (see `../api/README.md`)

## Setup

```bash
cd mobile
npm install
```

## Configure the API address

When testing on a physical phone with Expo Go, the phone must reach the
computer's LAN IP (localhost does not work from the phone). Edit
`src/services/config.ts`:

```ts
export const API_URL = 'http://<your-computer-ip>:8000'; // e.g. http://192.168.1.100:8000
```

Find the IP with `ipconfig` (Windows) or `ipconfig getifaddr en0` (macOS). The
phone and the computer must be on the same network.

## Run

```bash
cd mobile
npx expo start
```

Open Expo Go on the device and scan the QR code. On a Mac you can also press
`i` for the iOS simulator or `a` for the Android emulator.

## Screens

- Dashboard (`src/app/index.tsx`): summary stat cards, a pre-ictal risk trend
  line, the latest analysis distribution (donut), and the history list.
- Upload (`src/app/upload.tsx`): pick an `.edf` (and optional `.edf.seizures`),
  then run a prediction.
- Result (`src/app/result/[id].tsx`): color-coded verdict, class-distribution
  donut, pre-ictal risk gauge, stacked-area timeline, detected seizure
  intervals, and a ground-truth comparison when a `.seizures` file is provided.

## Project layout

```
src/
  app/                 expo-router screens (_layout, index, upload, result/[id])
  components/          UI and chart components
    charts/            DonutChart, RiskGauge, TimelineChart, Sparkline, IntervalTrack
  services/            api.ts, config.ts, types.ts
  theme/theme.ts       colors, spacing, shadows
  utils/format.ts      date and duration formatting
```

## Type check

```bash
npx tsc --noEmit
```
