import type {
  AblationMode,
  AnalysisResponse,
  DatasetPreviewResponse,
  EvaluationHistoryResponse,
  HealthResponse,
  HistoryListResponse,
  ImageExtractionResponse,
  StatisticsResponse,
} from '../types/scamshield';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) {
        detail = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail);
      }
    } catch {
      // keep fallback detail
    }
    throw new ApiError(detail, res.status);
  }
  return res.json() as Promise<T>;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch(`${API_BASE}/health`);
  return handleResponse<HealthResponse>(res);
}

export async function analyzeMessage(payload: {
  message: string;
  language: string;
  explanation_language?: string;
  source_type?: 'text' | 'screenshot';
}): Promise<AnalysisResponse> {
  const res = await fetch(`${API_BASE}/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleResponse<AnalysisResponse>(res);
}

export async function extractScreenshotText(file: File): Promise<ImageExtractionResponse> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(`${API_BASE}/analyze/image`, {
    method: 'POST',
    body: form,
  });
  return handleResponse<ImageExtractionResponse>(res);
}

export async function fetchStatistics(): Promise<StatisticsResponse> {
  const res = await fetch(`${API_BASE}/statistics`);
  return handleResponse<StatisticsResponse>(res);
}

export async function fetchHistory(params?: {
  search?: string;
  verdict?: string;
  limit?: number;
}): Promise<HistoryListResponse> {
  const query = new URLSearchParams();
  if (params?.search) query.set('search', params.search);
  if (params?.verdict && params.verdict !== 'ALL') query.set('verdict', params.verdict);
  if (params?.limit) query.set('limit', String(params.limit));
  const qs = query.toString();
  const res = await fetch(`${API_BASE}/history${qs ? `?${qs}` : ''}`);
  return handleResponse<HistoryListResponse>(res);
}

export async function fetchHistoryDetail(id: string): Promise<AnalysisResponse> {
  const res = await fetch(`${API_BASE}/history/${encodeURIComponent(id)}`);
  return handleResponse<AnalysisResponse>(res);
}

export async function deleteHistoryRecord(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/history/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  await handleResponse<{ status: string }>(res);
}

export async function fetchDatasetPreview(): Promise<DatasetPreviewResponse> {
  const res = await fetch(`${API_BASE}/samples/dataset?limit=25`);
  return handleResponse<DatasetPreviewResponse>(res);
}

export async function fetchEvaluationResults(): Promise<EvaluationHistoryResponse> {
  const res = await fetch(`${API_BASE}/evaluate/results`);
  return handleResponse<EvaluationHistoryResponse>(res);
}

export async function runEvaluation(options: {
  ablation_mode: AblationMode;
  max_samples: number;
  run_all_ablations: boolean;
  csvFile?: File | null;
}): Promise<EvaluationHistoryResponse> {
  if (options.csvFile) {
    const form = new FormData();
    form.append('file', options.csvFile);
    form.append('ablation_mode', options.ablation_mode);
    form.append('max_samples', String(options.max_samples));
    form.append('run_all_ablations', String(options.run_all_ablations));
    const res = await fetch(`${API_BASE}/evaluate`, {
      method: 'POST',
      body: form,
    });
    return handleResponse<EvaluationHistoryResponse>(res);
  }

  const res = await fetch(`${API_BASE}/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ablation_mode: options.ablation_mode,
      max_samples: options.max_samples,
      run_all_ablations: options.run_all_ablations,
    }),
  });
  return handleResponse<EvaluationHistoryResponse>(res);
}

export async function fetchSampleScreenshotFile(key: 'kyc' | 'injection' | 'otp'): Promise<File> {
  const res = await fetch(`${API_BASE}/samples/screenshot/${key}`);
  if (!res.ok) {
    throw new ApiError('Unable to load sample screenshot', res.status);
  }
  const blob = await res.blob();
  return new File([blob], `sample_${key}.png`, { type: 'image/png' });
}
