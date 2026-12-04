"""SQLAlchemy ORM models for analysis history and evaluation runs."""

from datetime import datetime, timezone
import uuid

from sqlalchemy import Boolean, DateTime, Float, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.session import Base


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _uuid_str() -> str:
    return str(uuid.uuid4())


class AnalysisRecord(Base):
    """Persisted scam analysis record with privacy-conscious preview and full structured output."""

    __tablename__ = "analysis_records"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now, index=True)
    message_preview: Mapped[str] = mapped_column(Text, nullable=False)
    message_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    verdict: Mapped[str] = mapped_column(String(24), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    risk_score: Mapped[int] = mapped_column(Integer, nullable=False)
    confidence: Mapped[int] = mapped_column(Integer, nullable=False)
    language: Mapped[str] = mapped_column(String(40), nullable=False)
    target_language: Mapped[str] = mapped_column(String(40), nullable=False, default="English")
    source_type: Mapped[str] = mapped_column(String(20), nullable=False, default="text")
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    prompt_injection_detected: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="complete")
    full_result_json: Mapped[str] = mapped_column(Text, nullable=False)


class EvaluationRunRecord(Base):
    """Persisted dataset evaluation and ablation study summary."""

    __tablename__ = "evaluation_runs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now, index=True)
    dataset_name: Mapped[str] = mapped_column(String(120), nullable=False)
    ablation_mode: Mapped[str] = mapped_column(String(40), nullable=False)
    is_synthetic_dataset: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    total_samples: Mapped[int] = mapped_column(Integer, nullable=False)
    accuracy: Mapped[float] = mapped_column(Float, nullable=False)
    precision: Mapped[float] = mapped_column(Float, nullable=False)
    recall: Mapped[float] = mapped_column(Float, nullable=False)
    f1_score: Mapped[float] = mapped_column(Float, nullable=False)
    false_alarm_rate: Mapped[float] = mapped_column(Float, nullable=False)
    category_accuracy: Mapped[float] = mapped_column(Float, nullable=False)
    prompt_injection_asr: Mapped[float] = mapped_column(Float, nullable=False)
    details_json: Mapped[str] = mapped_column(Text, nullable=False)
