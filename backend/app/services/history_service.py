"""Database query and persistence helpers for analysis history and dashboard statistics."""

from collections import Counter
from typing import Optional

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.constants import Verdict
from app.models.analysis import AnalysisRecord
from app.schemas.analysis import (
    AnalysisResponse,
    CategoryCount,
    HistoryItemSummary,
    HistoryListResponse,
    StatisticsResponse,
    VerdictCount,
)


def _to_summary(row: AnalysisRecord) -> HistoryItemSummary:
    return HistoryItemSummary(
        id=row.id,
        created_at=row.created_at,
        message_preview=row.message_preview,
        verdict=Verdict(row.verdict),
        category=row.category,
        risk_score=row.risk_score,
        confidence=row.confidence,
        language=row.language,
        target_language=row.target_language,
        source_type=row.source_type,
        is_demo=row.is_demo,
        prompt_injection_detected=row.prompt_injection_detected,
        status=row.status,
    )


def list_history(
    db: Session,
    search: Optional[str] = None,
    verdict: Optional[str] = None,
    limit: int = 50,
    offset: int = 0,
) -> HistoryListResponse:
    """List analysis records with optional text search and verdict filter."""
    stmt = select(AnalysisRecord).order_by(desc(AnalysisRecord.created_at))

    if verdict and verdict != "ALL":
        stmt = stmt.where(AnalysisRecord.verdict == verdict)
    if search and search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            AnalysisRecord.message_preview.ilike(pattern)
            | AnalysisRecord.category.ilike(pattern)
            | AnalysisRecord.language.ilike(pattern)
        )

    rows = list(db.scalars(stmt).all())
    total = len(rows)
    sliced = rows[offset : offset + limit]
    return HistoryListResponse(total=total, items=[_to_summary(r) for r in sliced])


def get_history_detail(db: Session, record_id: str) -> Optional[AnalysisResponse]:
    """Retrieve full persisted AnalysisResponse by ID."""
    row = db.get(AnalysisRecord, record_id)
    if row is None:
        return None
    return AnalysisResponse.model_validate_json(row.full_result_json)


def delete_history_record(db: Session, record_id: str) -> bool:
    """Delete an analysis record by ID."""
    row = db.get(AnalysisRecord, record_id)
    if row is None:
        return False
    db.delete(row)
    db.commit()
    return True


def get_statistics(db: Session) -> StatisticsResponse:
    """Compute dashboard statistics from persisted analysis records."""
    rows = list(db.scalars(select(AnalysisRecord).order_by(desc(AnalysisRecord.created_at))).all())

    verdict_counter: Counter[str] = Counter()
    category_counter: Counter[str] = Counter()
    injections = 0

    for row in rows:
        verdict_counter[row.verdict] += 1
        category_counter[row.category] += 1
        if row.prompt_injection_detected:
            injections += 1

    scam_count = verdict_counter.get(Verdict.SCAM.value, 0)
    likely_scam_count = verdict_counter.get(Verdict.LIKELY_SCAM.value, 0)
    suspicious_count = verdict_counter.get(Verdict.SUSPICIOUS.value, 0)
    safe_count = verdict_counter.get(Verdict.SAFE.value, 0)

    verdict_order = [
        Verdict.SCAM.value,
        Verdict.LIKELY_SCAM.value,
        Verdict.SUSPICIOUS.value,
        Verdict.SAFE.value,
    ]
    verdict_breakdown = [
        VerdictCount(verdict=v, count=verdict_counter.get(v, 0)) for v in verdict_order
    ]
    category_breakdown = [
        CategoryCount(category=cat, count=cnt)
        for cat, cnt in category_counter.most_common()
    ]

    return StatisticsResponse(
        total_analyzed=len(rows),
        scam_detected=scam_count + likely_scam_count,
        likely_scam_count=likely_scam_count,
        suspicious_count=suspicious_count,
        safe_messages=safe_count,
        prompt_injections_detected=injections,
        verdict_breakdown=verdict_breakdown,
        category_breakdown=category_breakdown,
        recent_analyses=[_to_summary(r) for r in rows[:6]],
    )
