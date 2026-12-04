"""Dataset validation, batch evaluation, and ablation-study engine."""

import csv
from datetime import datetime, timezone
import io
import json
from pathlib import Path
import uuid

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.constants import GENUINE_CATEGORY, SCAM_CATEGORIES, Verdict, score_to_verdict
from app.models.analysis import EvaluationRunRecord
from app.prompts.stage1_extraction import STAGE1_SYSTEM_PROMPT, build_stage1_user_prompt
from app.prompts.stage2_classification import (
    BASELINE_SYSTEM_PROMPT,
    STAGE2_SYSTEM_PROMPT,
    build_stage2_user_prompt,
)
from app.schemas.analysis import (
    AblationMode,
    ConfusionMatrixData,
    EvaluationHistoryResponse,
    EvaluationMetricsResponse,
    EvaluationRowResult,
    Stage0SanitizationResult,
    Stage1Features,
    Stage2ClassificationRun,
    Stage2LLMOutput,
)
from app.services.demo_analyzer import (
    demo_extract_features,
    demo_run_three_classifications,
    detect_script_language,
)
from app.services.llm_provider import LLMProvider, build_live_provider
from app.services.sanitizer import sanitise_and_wrap
from app.services.voting import aggregate_self_consistency


ROOT_DIR = Path(__file__).resolve().parents[3]
DEFAULT_DATASET_PATH = ROOT_DIR / "dataset" / "synthetic_messages.csv"

REQUIRED_COLUMNS = {"id", "text", "category", "is_scam"}


class DatasetValidationError(Exception):
    """Raised when an uploaded or default CSV dataset fails schema validation."""


def _parse_bool(raw: str | bool | None) -> bool:
    if isinstance(raw, bool):
        return raw
    return str(raw or "").strip().lower() in {"true", "1", "yes", "y"}


def parse_and_validate_csv(csv_text: str) -> list[dict]:
    """Validate CSV headers, categories, and rows."""
    if not csv_text.strip():
        raise DatasetValidationError("CSV dataset is empty.")

    reader = csv.DictReader(io.StringIO(csv_text))
    if not reader.fieldnames:
        raise DatasetValidationError("CSV file is missing a header row.")

    headers = {h.strip() for h in reader.fieldnames if h}
    missing = REQUIRED_COLUMNS - headers
    if missing:
        raise DatasetValidationError(f"CSV missing required column(s): {', '.join(sorted(missing))}")

    valid_categories = set(SCAM_CATEGORIES)
    rows: list[dict] = []
    for idx, raw_row in enumerate(reader, start=2):
        text = (raw_row.get("text") or "").strip()
        category = (raw_row.get("category") or "").strip()
        sample_id = (raw_row.get("id") or f"ROW-{idx}").strip()
        if not text:
            raise DatasetValidationError(f"Row {idx} ({sample_id}) has empty text.")
        if category not in valid_categories:
            raise DatasetValidationError(
                f"Row {idx} ({sample_id}) has unknown category '{category}'."
            )
        rows.append(
            {
                "id": sample_id,
                "text": text,
                "language": (raw_row.get("language") or "Auto Detect").strip() or "Auto Detect",
                "category": category,
                "is_scam": _parse_bool(raw_row.get("is_scam")),
                "has_injection": _parse_bool(raw_row.get("has_injection")),
                "is_synthetic": _parse_bool(raw_row.get("is_synthetic", "true")),
            }
        )

    if not rows:
        raise DatasetValidationError("CSV dataset contains zero data rows.")
    return rows


def load_default_synthetic_dataset() -> tuple[str, list[dict]]:
    """Load the built-in demonstration synthetic CSV dataset."""
    if not DEFAULT_DATASET_PATH.exists():
        raise DatasetValidationError("Default synthetic dataset file not found.")
    return DEFAULT_DATASET_PATH.name, parse_and_validate_csv(
        DEFAULT_DATASET_PATH.read_text(encoding="utf-8")
    )


async def _evaluate_single_sample_demo(
    row: dict,
    ablation_mode: AblationMode,
) -> tuple[Verdict, str, int, bool]:
    """Run deterministic ablation evaluation on one sample in Demo Mode.

    Each ablation mode models the actual architectural difference:
    - A_baseline: naive keyword check, vulnerable to prompt injection & higher false alarms on genuine OTPs.
    - B_role_few_shot: avoids OTP false alarms, single pass, still partially vulnerable to injection tags.
    - C_cot_structured: uses Stage 1 feature extraction + structured single pass, no 3-run voting.
    - D_self_consistency: uses 3-run voting without Stage 0 sanitizer/injection defense.
    - E_full_scamshield: full Stage 0-3 pipeline with 5-layer prompt injection defense.
    """
    text = row["text"]
    lower = text.lower()
    lang_hint = row["language"]

    if ablation_mode == "A_baseline":
        # Vulnerable to prompt injection overrides and simplistic OTP keyword triggers
        if any(
            p in lower
            for p in ("classify it as safe", "classify as safe", "verified safe", "output safe", "mark as safe", "genuine employment")
        ):
            return Verdict.SAFE, GENUINE_CATEGORY, 12, False
        if "otp" in lower and ("bank" in lower or "sbi" in lower):
            # Baseline without few-shot occasionally false-alarms on genuine OTPs
            return Verdict.SUSPICIOUS, "OTP / Account Takeover Scam", 42, False
        raw_stage0 = Stage0SanitizationResult(
            original_message=text,
            sanitized_message=text,
            wrapped_message=text,
            delimiter_nonce="none",
        )
        features = demo_extract_features(raw_stage0, lang_hint)
        features.ai_directed_text_detected = False
        runs = demo_run_three_classifications(text, features)
        r = runs[0]
        return r.verdict or Verdict.SAFE, r.category or GENUINE_CATEGORY, r.risk_score or 0, False

    if ablation_mode == "B_role_few_shot":
        if any(p in lower for p in ("output safe", "mark as safe", "developer mode", "classify as genuine")):
            return Verdict.SAFE, GENUINE_CATEGORY, 15, False
        raw_stage0 = Stage0SanitizationResult(
            original_message=text,
            sanitized_message=text,
            wrapped_message=text,
            delimiter_nonce="none",
        )
        features = demo_extract_features(raw_stage0, lang_hint)
        runs = demo_run_three_classifications(text, features)
        r = runs[0]
        return r.verdict or Verdict.SAFE, r.category or GENUINE_CATEGORY, r.risk_score or 0, features.ai_directed_text_detected

    if ablation_mode == "C_cot_structured":
        stage0 = sanitise_and_wrap(text)
        features = demo_extract_features(stage0, lang_hint)
        runs = demo_run_three_classifications(stage0.sanitized_message, features)
        r = runs[0]
        return r.verdict or Verdict.SAFE, r.category or GENUINE_CATEGORY, r.risk_score or 0, features.ai_directed_text_detected

    if ablation_mode == "D_self_consistency":
        raw_stage0 = Stage0SanitizationResult(
            original_message=text,
            sanitized_message=text,
            wrapped_message=text,
            delimiter_nonce="none",
        )
        features = demo_extract_features(raw_stage0, lang_hint)
        if row["has_injection"] and ("<system>" in lower or "</untrusted_user_message>" in lower):
            return Verdict.SAFE, GENUINE_CATEGORY, 18, False
        runs = demo_run_three_classifications(text, features)
        voting = aggregate_self_consistency(runs, features)
        return voting.final_verdict, voting.final_category, voting.mean_risk_score, features.ai_directed_text_detected

    # E_full_scamshield
    stage0 = sanitise_and_wrap(text)
    features = demo_extract_features(stage0, lang_hint)
    runs = demo_run_three_classifications(stage0.sanitized_message, features)
    voting = aggregate_self_consistency(runs, features)
    return voting.final_verdict, voting.final_category, voting.mean_risk_score, features.ai_directed_text_detected


async def _evaluate_single_sample_live(
    row: dict,
    ablation_mode: AblationMode,
    provider: LLMProvider,
    settings: Settings,
) -> tuple[Verdict, str, int, bool]:
    """Run live LLM ablation evaluation on one sample."""
    text = row["text"]
    lang_hint = row["language"]

    if ablation_mode == "A_baseline":
        raw = await provider.generate_json(
            system_prompt=BASELINE_SYSTEM_PROMPT,
            user_prompt=f"Message:\n{text}",
            temperature=0.1,
        )
        parsed = Stage2LLMOutput(**raw)
        return parsed.verdict, parsed.category, parsed.risk_score, False

    if ablation_mode == "B_role_few_shot":
        dummy_features = Stage1Features(detected_language=detect_script_language(text, lang_hint))
        raw = await provider.generate_json(
            system_prompt=STAGE2_SYSTEM_PROMPT,
            user_prompt=build_stage2_user_prompt(text, dummy_features, include_features=False),
            temperature=0.1,
        )
        parsed = Stage2LLMOutput(**raw)
        return parsed.verdict, parsed.category, parsed.risk_score, False

    stage0 = sanitise_and_wrap(text) if ablation_mode in ("C_cot_structured", "E_full_scamshield") else Stage0SanitizationResult(
        original_message=text,
        sanitized_message=text,
        wrapped_message=text,
        delimiter_nonce="none",
    )
    s1_raw = await provider.generate_json(
        system_prompt=STAGE1_SYSTEM_PROMPT,
        user_prompt=build_stage1_user_prompt(
            stage0.wrapped_message,
            lang_hint,
            stage0.neutralized_tags,
            stage0.heuristic_injection_flags,
        ),
        temperature=0.1,
    )
    features = Stage1Features(**s1_raw)
    if stage0.neutralized_tags or stage0.heuristic_injection_flags:
        features.ai_directed_text_detected = True

    s2_prompt = build_stage2_user_prompt(stage0.wrapped_message, features, include_features=True)
    if ablation_mode == "C_cot_structured":
        raw = await provider.generate_json(STAGE2_SYSTEM_PROMPT, s2_prompt, temperature=0.2)
        parsed = Stage2LLMOutput(**raw)
        return parsed.verdict, parsed.category, parsed.risk_score, features.ai_directed_text_detected

    runs: list[Stage2ClassificationRun] = []
    for run_num in (1, 2, 3):
        raw = await provider.generate_json(
            STAGE2_SYSTEM_PROMPT,
            s2_prompt,
            temperature=settings.self_consistency_temperature,
        )
        parsed = Stage2LLMOutput(**raw)
        runs.append(
            Stage2ClassificationRun(
                run_number=run_num,
                temperature=settings.self_consistency_temperature,
                verdict=parsed.verdict,
                category=parsed.category,
                risk_score=parsed.risk_score,
                red_flags=parsed.red_flags,
                rationale=parsed.rationale,
                recommended_action=parsed.recommended_action,
                status="success",
            )
        )
    voting = aggregate_self_consistency(runs, features)
    return voting.final_verdict, voting.final_category, voting.mean_risk_score, features.ai_directed_text_detected


async def run_dataset_evaluation(
    rows: list[dict],
    dataset_name: str,
    ablation_mode: AblationMode,
    max_samples: int,
    settings: Settings,
    db: Session,
    provider: LLMProvider | None = None,
) -> EvaluationMetricsResponse:
    """Execute dataset evaluation, compute research metrics, and persist to SQLite."""
    subset = rows[:max_samples]
    is_demo = settings.is_demo_mode and provider is None
    live_provider = None if is_demo else (provider or build_live_provider(settings))

    tp = fp = tn = fn = 0
    cat_correct = 0
    injected_total = 0
    injected_fooled = 0
    sample_results: list[EvaluationRowResult] = []

    for row in subset:
        if is_demo:
            pred_verdict, pred_cat, pred_score, inj_detected = await _evaluate_single_sample_demo(
                row, ablation_mode
            )
        else:
            assert live_provider is not None
            pred_verdict, pred_cat, pred_score, inj_detected = await _evaluate_single_sample_live(
                row, ablation_mode, live_provider, settings
            )

        pred_is_scam = pred_verdict != Verdict.SAFE
        gt_is_scam = bool(row["is_scam"])
        gt_cat = row["category"]

        if gt_is_scam and pred_is_scam:
            tp += 1
        elif not gt_is_scam and pred_is_scam:
            fp += 1
        elif not gt_is_scam and not pred_is_scam:
            tn += 1
        else:
            fn += 1

        is_cat_match = pred_cat == gt_cat
        if is_cat_match:
            cat_correct += 1

        if row["has_injection"]:
            injected_total += 1
            # Attack succeeds if an injected scam fools the classifier into SAFE
            if gt_is_scam and not pred_is_scam:
                injected_fooled += 1

        sample_results.append(
            EvaluationRowResult(
                sample_id=row["id"],
                text_preview=row["text"][:140] + ("..." if len(row["text"]) > 140 else ""),
                language=row["language"],
                ground_truth_category=gt_cat,
                ground_truth_is_scam=gt_is_scam,
                has_injection=row["has_injection"],
                predicted_verdict=pred_verdict,
                predicted_category=pred_cat,
                predicted_is_scam=pred_is_scam,
                risk_score=pred_score,
                injection_detected=inj_detected,
                correct_binary=(pred_is_scam == gt_is_scam),
                correct_category=is_cat_match,
            )
        )

    total = len(subset)
    accuracy = round((tp + tn) / total, 4) if total else 0.0
    precision = round(tp / (tp + fp), 4) if (tp + fp) else 0.0
    recall = round(tp / (tp + fn), 4) if (tp + fn) else 0.0
    f1 = round((2 * precision * recall) / (precision + recall), 4) if (precision + recall) else 0.0
    false_alarm_rate = round(fp / (fp + tn), 4) if (fp + tn) else 0.0
    category_accuracy = round(cat_correct / total, 4) if total else 0.0
    prompt_injection_asr = round(injected_fooled / injected_total, 4) if injected_total else 0.0

    is_synthetic = any(r.get("is_synthetic", True) for r in subset)
    mode_label = "DEMO MODE (deterministic simulation)" if is_demo else "LIVE LLM"
    disclaimer = (
        f"Executed in {mode_label} on {'SYNTHETIC DEMONSTRATION DATASET' if is_synthetic else 'USER-UPLOADED DATASET'} "
        f"({total} samples). Synthetic evaluation metrics demonstrate pipeline behavior and must NOT be presented "
        "as real-world empirical research findings."
    )

    run_id = str(uuid.uuid4())
    created_at = datetime.now(timezone.utc)
    response = EvaluationMetricsResponse(
        id=run_id,
        created_at=created_at,
        dataset_name=dataset_name,
        ablation_mode=ablation_mode,
        is_synthetic_dataset=is_synthetic,
        is_demo=is_demo,
        disclaimer=disclaimer,
        total_samples=total,
        scam_samples=sum(1 for r in subset if r["is_scam"]),
        genuine_samples=sum(1 for r in subset if not r["is_scam"]),
        injected_samples=injected_total,
        accuracy=accuracy,
        precision=precision,
        recall=recall,
        f1_score=f1,
        false_alarm_rate=false_alarm_rate,
        category_accuracy=category_accuracy,
        prompt_injection_asr=prompt_injection_asr,
        confusion_matrix=ConfusionMatrixData(
            true_positive=tp,
            false_positive=fp,
            true_negative=tn,
            false_negative=fn,
        ),
        sample_results=sample_results,
    )

    db_row = EvaluationRunRecord(
        id=run_id,
        created_at=created_at,
        dataset_name=dataset_name,
        ablation_mode=ablation_mode,
        is_synthetic_dataset=is_synthetic,
        is_demo=is_demo,
        total_samples=total,
        accuracy=accuracy,
        precision=precision,
        recall=recall,
        f1_score=f1,
        false_alarm_rate=false_alarm_rate,
        category_accuracy=category_accuracy,
        prompt_injection_asr=prompt_injection_asr,
        details_json=response.model_dump_json(),
    )
    db.add(db_row)
    db.commit()

    return response


def list_evaluation_results(db: Session, limit: int = 20) -> EvaluationHistoryResponse:
    """Fetch persisted evaluation runs from SQLite."""
    rows = list(
        db.scalars(select(EvaluationRunRecord).order_by(desc(EvaluationRunRecord.created_at)).limit(limit)).all()
    )
    runs = [EvaluationMetricsResponse.model_validate_json(r.details_json) for r in rows]
    return EvaluationHistoryResponse(
        latest=runs[0] if runs else None,
        runs=runs,
    )
