/** API response types (mirrors the FastAPI schema). */

export interface Counts {
  inter: number;
  pre: number;
  ictal: number;
}

export interface Percentages {
  inter: number;
  pre: number;
  ictal: number;
}

export interface Summary {
  n_segments: number;
  counts: Counts;
  percentages: Percentages;
  dominant_class: number;
  dominant_label: string;
}

export interface Interval {
  start_sec: number;
  end_sec: number;
  duration_sec: number;
}

export interface Timeline {
  times: number[];
  prob_inter: number[];
  prob_pre: number[];
  prob_ictal: number[];
  pred: number[];
}

export interface GroundTruthComparison {
  n_truth: number;
  n_caught: number;
  caught_ratio: number;
  per_truth: {
    start_sec: number;
    end_sec: number;
    caught: boolean;
    overlap_sec: number;
  }[];
}

export interface GroundTruth {
  available: boolean;
  intervals: Interval[];
  note: string;
  comparison?: GroundTruthComparison;
}

export interface Meta {
  duration_sec: number;
  sfreq: number;
  n_channels_used: number;
  channel_names: string[];
  window_sec: number;
  stride_sec: number;
  model_version: string;
}

export interface PredictionResult {
  id: number;
  created_at: string;
  filename: string;
  verdict: string;
  verdict_detail: string;
  verdict_class: number;
  verdict_label: string;
  summary: Summary;
  preictal_risk: number;
  seizure_intervals_detected: Interval[];
  timeline: Timeline;
  ground_truth: GroundTruth | null;
  meta: Meta;
}

export interface HistoryItem {
  id: number;
  created_at: string;
  filename: string;
  verdict: string;
  verdict_class: number;
  n_segments: number;
  pct_inter: number;
  pct_pre: number;
  pct_ictal: number;
  preictal_risk: number;
  has_ground_truth: number;
}

/** The fields we need from an expo-document-picker asset. */
export interface PickedFile {
  uri: string;
  name: string;
  mimeType?: string | null;
}
