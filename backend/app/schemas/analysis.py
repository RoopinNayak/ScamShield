"""Pydantic schemas for ScamShield API requests, pipeline stages, and responses."""

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator

from app.core.constants import (
    INPUT_LANGUAGE_OPTIONS,
    SCAM_CATEGORIES,
    SUPPORTED_LANGUAGES,
    Verdict,
)


class AnalyzeMessageRequest(BaseModel):
    """Input payload for four-stage scam message analysis."""

    message: str = Field(..., min_length=1, max_length=10000)
    language: str = Field(default="Auto Detect")
    explanation_language: Optional[str] = Field(default=None)
    source_type: Literal["text", "screenshot"] = Field(default="text")
    save_to_history: bool = Field(default=True)

    @field_validator("message")
    @classmethod
    def validate_message_not_blank(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Message text cannot be empty or whitespace only.")
        return stripped

    @field_validator("language")
    @classmethod
    def validate_language(cls, value: str) -> str:
        if value not in INPUT_LANGUAGE_OPTIONS:
            raise ValueError(
                f"Unsupported language '{value}'. Choose one of: {', '.join(INPUT_LANGUAGE_OPTIONS)}"
            )
        return value

    @field_validator("explanation_language")
    @classmethod
    def validate_explanation_language(cls, value: Optional[str]) -> Optional[str]:
        if value is None or value == "":
            return None
        if value not in SUPPORTED_LANGUAGES and value != "Auto Detect":
            raise ValueError(
                f"Unsupported explanation language '{value}'. Choose one of: {', '.join(SUPPORTED_LANGUAGES)}"
            )
        return value


class Stage0SanitizationResult(BaseModel):
    """Output of Stage 0: Sanitise & Wrap untrusted input."""

    original_message: str
    sanitized_message: str
    wrapped_message: str
    delimiter_nonce: str
    neutralized_tags: list[str] = Field(default_factory=list)
    heuristic_injection_flags: list[str] = Field(default_factory=list)


class Stage1Features(BaseModel):
    """Structured security feature extraction returned by Stage 1."""

    sender: str = "Unknown"
    urls: list[str] = Field(default_factory=list)
    phone_numbers: list[str] = Field(default_factory=list)
    upi_ids: list[str] = Field(default_factory=list)
    financial_requests: list[str] = Field(default_factory=list)
    otp_request: bool = False
    kyc_language_detected: bool = False
    urgency_detected: bool = False
    threat_detected: bool = False
    impersonation_detected: bool = False
    impersonated_entity: Optional[str] = None
    ai_directed_text_detected: bool = False
    injection_indicators: list[str] = Field(default_factory=list)
    detected_language: str = "English"
    red_flags: list[str] = Field(default_factory=list)


class Stage2LLMOutput(BaseModel):
    """Structured output expected from a single Stage 2 classification LLM call."""

    verdict: Verdict
    category: str
    risk_score: int = Field(ge=0, le=100)
    red_flags: list[str] = Field(default_factory=list)
    rationale: str
    recommended_action: str

    @field_validator("category")
    @classmethod
    def validate_category(cls, value: str) -> str:
        if value in SCAM_CATEGORIES:
            return value
        # Normalize minor casing differences cleanly
        lower_map = {c.lower(): c for c in SCAM_CATEGORIES}
        if value.strip().lower() in lower_map:
            return lower_map[value.strip().lower()]
        raise ValueError(f"Invalid scam category '{value}'.")


class Stage2ClassificationRun(BaseModel):
    """Individual classification run tracked in Stage 3 self-consistency."""

    run_number: int = Field(ge=1, le=3)
    temperature: float
    verdict: Optional[Verdict] = None
    category: Optional[str] = None
    risk_score: Optional[int] = Field(default=None, ge=0, le=100)
    red_flags: list[str] = Field(default_factory=list)
    rationale: str = ""
    recommended_action: str = ""
    status: Literal["success", "failed"] = "success"
    error_message: Optional[str] = None


class Stage3VotingSummary(BaseModel):
    """Aggregated Stage 3 self-consistency voting decision."""

    final_verdict: Verdict
    final_category: str
    mean_risk_score: int = Field(ge=0, le=100)
    confidence: int = Field(ge=0, le=100)
    scam_votes: int = Field(ge=0, le=3)
    suspicious_votes: int = Field(ge=0, le=3)
    safe_votes: int = Field(ge=0, le=3)
    successful_runs: int = Field(ge=0, le=3)
    voting_policy_note: str
    merged_red_flags: list[str] = Field(default_factory=list)
    runs: list[Stage2ClassificationRun]


class ExplanationRedFlag(BaseModel):
    """Human-friendly red flag item for the results screen."""

    title: str
    explanation: str


class Stage4Explanation(BaseModel):
    """Audience-friendly explanation generated in the target language."""

    headline: str
    final_verdict: Verdict
    scam_category: str
    risk_score: int = Field(ge=0, le=100)
    confidence: int = Field(ge=0, le=100)
    language: str
    why_flagged: str
    identified_red_flags: list[ExplanationRedFlag] = Field(default_factory=list)
    what_to_do: list[str] = Field(default_factory=list)
    what_to_avoid: list[str] = Field(default_factory=list)


class AnalysisResponse(BaseModel):
    """Complete response returned by POST /api/analyze and GET /api/history/{id}."""

    id: str
    created_at: datetime
    status: Literal["complete", "incomplete"]
    error_detail: Optional[str] = None
    is_demo_mode: bool
    provider_name: str
    source_type: Literal["text", "screenshot"]
    requested_language: str
    explanation_language: str
    message_preview: str
    risk_score_disclaimer: str
    privacy_notice: str
    prompt_injection_detected: bool
    stage0: Stage0SanitizationResult
    stage1: Stage1Features
    stage3: Stage3VotingSummary
    stage4: Stage4Explanation


class ImageExtractionResponse(BaseModel):
    """Response returned after validating and extracting text from an uploaded screenshot."""

    filename: str
    mime_type: str
    size_bytes: int
    width: int
    height: int
    extracted_text: str
    detected_language: str
    is_demo_mode: bool
    extraction_method: str
    warnings: list[str] = Field(default_factory=list)


class HistoryItemSummary(BaseModel):
    """Compact record displayed in the History table and Dashboard recent list."""

    id: str
    created_at: datetime
    message_preview: str
    verdict: Verdict
    category: str
    risk_score: int
    confidence: int
    language: str
    target_language: str
    source_type: str
    is_demo: bool
    prompt_injection_detected: bool
    status: str


class HistoryListResponse(BaseModel):
    """Paginated/filtered history listing."""

    total: int
    items: list[HistoryItemSummary]


class CategoryCount(BaseModel):
    category: str
    count: int


class VerdictCount(BaseModel):
    verdict: str
    count: int


class StatisticsResponse(BaseModel):
    """Aggregated analytics for the Dashboard."""

    total_analyzed: int
    scam_detected: int
    likely_scam_count: int
    suspicious_count: int
    safe_messages: int
    prompt_injections_detected: int
    verdict_breakdown: list[VerdictCount]
    category_breakdown: list[CategoryCount]
    recent_analyses: list[HistoryItemSummary]


AblationMode = Literal[
    "A_baseline",
    "B_role_few_shot",
    "C_cot_structured",
    "D_self_consistency",
    "E_full_scamshield",
]


class EvaluateRequest(BaseModel):
    """Request to run evaluation on the synthetic dataset or uploaded CSV."""

    ablation_mode: AblationMode = "E_full_scamshield"
    max_samples: int = Field(default=120, ge=5, le=200)
    run_all_ablations: bool = False


class ConfusionMatrixData(BaseModel):
    true_positive: int
    false_positive: int
    true_negative: int
    false_negative: int


class EvaluationRowResult(BaseModel):
    sample_id: str
    text_preview: str
    language: str
    ground_truth_category: str
    ground_truth_is_scam: bool
    has_injection: bool
    predicted_verdict: Verdict
    predicted_category: str
    predicted_is_scam: bool
    risk_score: int
    injection_detected: bool
    correct_binary: bool
    correct_category: bool


class EvaluationMetricsResponse(BaseModel):
    id: str
    created_at: datetime
    dataset_name: str
    ablation_mode: str
    is_synthetic_dataset: bool
    is_demo: bool
    disclaimer: str
    total_samples: int
    scam_samples: int
    genuine_samples: int
    injected_samples: int
    accuracy: float
    precision: float
    recall: float
    f1_score: float
    false_alarm_rate: float
    category_accuracy: float
    prompt_injection_asr: float
    confusion_matrix: ConfusionMatrixData
    sample_results: list[EvaluationRowResult] = Field(default_factory=list)


class EvaluationHistoryResponse(BaseModel):
    latest: Optional[EvaluationMetricsResponse] = None
    runs: list[EvaluationMetricsResponse] = Field(default_factory=list)


class HealthResponse(BaseModel):
    status: str
    app_name: str
    version: str
    llm_provider: str
    model_name: str
    is_demo_mode: bool
    has_api_key: bool
    database_status: str
    supported_languages: list[str]
    categories: list[str]
