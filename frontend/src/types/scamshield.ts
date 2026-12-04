export type Verdict = 'SAFE' | 'SUSPICIOUS' | 'LIKELY SCAM' | 'SCAM';

export type AblationMode =
  | 'A_baseline'
  | 'B_role_few_shot'
  | 'C_cot_structured'
  | 'D_self_consistency'
  | 'E_full_scamshield';

export interface Stage0SanitizationResult {
  original_message: string;
  sanitized_message: string;
  wrapped_message: string;
  delimiter_nonce: string;
  neutralized_tags: string[];
  heuristic_injection_flags: string[];
}

export interface Stage1Features {
  sender: string;
  urls: string[];
  phone_numbers: string[];
  upi_ids: string[];
  financial_requests: string[];
  otp_request: boolean;
  kyc_language_detected: boolean;
  urgency_detected: boolean;
  threat_detected: boolean;
  impersonation_detected: boolean;
  impersonated_entity: string | null;
  ai_directed_text_detected: boolean;
  injection_indicators: string[];
  detected_language: string;
  red_flags: string[];
}

export interface Stage2ClassificationRun {
  run_number: number;
  temperature: number;
  verdict: Verdict | null;
  category: string | null;
  risk_score: number | null;
  red_flags: string[];
  rationale: string;
  recommended_action: string;
  status: 'success' | 'failed';
  error_message: string | null;
}

export interface Stage3VotingSummary {
  final_verdict: Verdict;
  final_category: string;
  mean_risk_score: number;
  confidence: number;
  scam_votes: number;
  suspicious_votes: number;
  safe_votes: number;
  successful_runs: number;
  voting_policy_note: string;
  merged_red_flags: string[];
  runs: Stage2ClassificationRun[];
}

export interface ExplanationRedFlag {
  title: string;
  explanation: string;
}

export interface Stage4Explanation {
  headline: string;
  final_verdict: Verdict;
  scam_category: string;
  risk_score: number;
  confidence: number;
  language: string;
  why_flagged: string;
  identified_red_flags: ExplanationRedFlag[];
  what_to_do: string[];
  what_to_avoid: string[];
}

export interface AnalysisResponse {
  id: string;
  created_at: string;
  status: 'complete' | 'incomplete';
  error_detail: string | null;
  is_demo_mode: boolean;
  provider_name: string;
  source_type: 'text' | 'screenshot';
  requested_language: string;
  explanation_language: string;
  message_preview: string;
  risk_score_disclaimer: string;
  privacy_notice: string;
  prompt_injection_detected: boolean;
  stage0: Stage0SanitizationResult;
  stage1: Stage1Features;
  stage3: Stage3VotingSummary;
  stage4: Stage4Explanation;
}

export interface ImageExtractionResponse {
  filename: string;
  mime_type: string;
  size_bytes: number;
  width: number;
  height: number;
  extracted_text: string;
  detected_language: string;
  is_demo_mode: boolean;
  extraction_method: string;
  warnings: string[];
}

export interface HistoryItemSummary {
  id: string;
  created_at: string;
  message_preview: string;
  verdict: Verdict;
  category: string;
  risk_score: number;
  confidence: number;
  language: string;
  target_language: string;
  source_type: string;
  is_demo: boolean;
  prompt_injection_detected: boolean;
  status: string;
}

export interface HistoryListResponse {
  total: number;
  items: HistoryItemSummary[];
}

export interface StatisticsResponse {
  total_analyzed: number;
  scam_detected: number;
  likely_scam_count: number;
  suspicious_count: number;
  safe_messages: number;
  prompt_injections_detected: number;
  verdict_breakdown: { verdict: string; count: number }[];
  category_breakdown: { category: string; count: number }[];
  recent_analyses: HistoryItemSummary[];
}

export interface ConfusionMatrixData {
  true_positive: number;
  false_positive: number;
  true_negative: number;
  false_negative: number;
}

export interface EvaluationRowResult {
  sample_id: string;
  text_preview: string;
  language: string;
  ground_truth_category: string;
  ground_truth_is_scam: boolean;
  has_injection: boolean;
  predicted_verdict: Verdict;
  predicted_category: string;
  predicted_is_scam: boolean;
  risk_score: number;
  injection_detected: boolean;
  correct_binary: boolean;
  correct_category: boolean;
}

export interface EvaluationMetricsResponse {
  id: string;
  created_at: string;
  dataset_name: string;
  ablation_mode: string;
  is_synthetic_dataset: boolean;
  is_demo: boolean;
  disclaimer: string;
  total_samples: number;
  scam_samples: number;
  genuine_samples: number;
  injected_samples: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1_score: number;
  false_alarm_rate: number;
  category_accuracy: number;
  prompt_injection_asr: number;
  confusion_matrix: ConfusionMatrixData;
  sample_results: EvaluationRowResult[];
}

export interface EvaluationHistoryResponse {
  latest: EvaluationMetricsResponse | null;
  runs: EvaluationMetricsResponse[];
}

export interface HealthResponse {
  status: string;
  app_name: string;
  version: string;
  llm_provider: string;
  model_name: string;
  is_demo_mode: boolean;
  has_api_key: boolean;
  database_status: string;
  supported_languages: string[];
  categories: string[];
}

export interface DatasetPreviewResponse {
  dataset_name: string;
  is_synthetic: boolean;
  total_rows: number;
  scam_rows: number;
  genuine_rows: number;
  injected_rows: number;
  rows: {
    id: string;
    text: string;
    language: string;
    category: string;
    is_scam: boolean;
    has_injection: boolean;
    is_synthetic: boolean;
  }[];
}
