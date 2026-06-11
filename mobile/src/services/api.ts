import { API_URL } from './config';
import type { HistoryItem, PickedFile, PredictionResult } from './types';

/** Error carrying an HTTP status and a user-facing (Turkish) message. */
class ApiError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/** Parse a response as JSON, throwing an ApiError on non-2xx responses. */
async function handle<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = `Sunucu hatası (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) detail = body.detail;
    } catch {
      // ignore body parse errors
    }
    throw new ApiError(detail, res.status);
  }
  return (await res.json()) as T;
}

const TIMEOUT_MS = 120_000;

/** fetch wrapper with a timeout and friendly network-error messages. */
async function withTimeout(input: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (e: any) {
    if (e?.name === 'AbortError') {
      throw new ApiError('İstek zaman aşımına uğradı. Sunucu çalışıyor mu?');
    }
    throw new ApiError(
      'Sunucuya ulaşılamadı. API çalışıyor mu ve telefon aynı Wi-Fi ağında mı?',
    );
  } finally {
    clearTimeout(timer);
  }
}

/** Check service and model status. */
export async function getHealth(): Promise<{ status: string; model_loaded: boolean }> {
  const res = await withTimeout(`${API_URL}/health`);
  return handle(res);
}

/** Fetch the summary list of past predictions. */
export async function getHistory(limit = 100): Promise<HistoryItem[]> {
  const res = await withTimeout(`${API_URL}/history?limit=${limit}`);
  return handle(res);
}

/** Fetch the full analysis for one prediction id. */
export async function getResult(id: number): Promise<PredictionResult> {
  const res = await withTimeout(`${API_URL}/history/${id}`);
  return handle(res);
}

/** Delete one prediction by id. */
export async function deleteResult(id: number): Promise<void> {
  const res = await withTimeout(`${API_URL}/history/${id}`, { method: 'DELETE' });
  await handle(res);
}

/**
 * Upload an .edf file (and optional .edf.seizures) and return the analysis.
 *
 * @param file The EEG .edf file to analyse.
 * @param seizuresFile Optional ground-truth .edf.seizures file.
 */
export async function predict(
  file: PickedFile,
  seizuresFile?: PickedFile | null,
): Promise<PredictionResult> {
  const form = new FormData();
  // React Native file part shape: { uri, name, type }.
  form.append('file', {
    uri: file.uri,
    name: file.name,
    type: file.mimeType || 'application/octet-stream',
  } as any);

  if (seizuresFile) {
    form.append('seizures_file', {
      uri: seizuresFile.uri,
      name: seizuresFile.name,
      type: seizuresFile.mimeType || 'application/octet-stream',
    } as any);
  }

  const res = await withTimeout(`${API_URL}/predict`, {
    method: 'POST',
    body: form,
    // Do not set Content-Type manually; fetch adds the multipart boundary.
  });
  return handle(res);
}
