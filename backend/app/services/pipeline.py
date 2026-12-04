"""Four-stage ScamShield detection orchestrator (Stage 0 -> Stage 1 -> Stage 2x3 / Stage 3 -> Stage 4)."""

import asyncio
from datetime import datetime, timezone
import logging
import uuid

from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.constants import (
    PRIVACY_NOTICE,
    RISK_SCORE_DISCLAIMER,
    SUPPORTED_LANGUAGES,
)
from app.models.analysis import AnalysisRecord
from app.prompts.stage1_extraction import STAGE1_SYSTEM_PROMPT, build_stage1_user_prompt
from app.prompts.stage2_classification import STAGE2_SYSTEM_PROMPT, build_stage2_user_prompt
from app.prompts.stage4_explanation import STAGE4_SYSTEM_PROMPT, build_stage4_user_prompt
from app.schemas.analysis import (
    AnalysisResponse,
    AnalyzeMessageRequest,
    ExplanationRedFlag,
    Stage1Features,
    Stage2ClassificationRun,
    Stage2LLMOutput,
    Stage4Explanation,
)
from app.services.demo_analyzer import (
    demo_extract_features,
    demo_generate_explanation,
    demo_run_three_classifications,
    detect_script_language,
)
from app.services.llm_provider import LLMProvider, LLMProviderError, build_live_provider
from app.services.sanitizer import compute_message_hash, mask_sensitive_preview, sanitise_and_wrap
from app.services.voting import aggregate_self_consistency

logger = logging.getLogger(__name__)


def _resolve_target_language(request: AnalyzeMessageRequest, detected_language: str) -> str:
    if request.explanation_language and request.explanation_language in SUPPORTED_LANGUAGES:
        return request.explanation_language
    if request.language in SUPPORTED_LANGUAGES:
        return request.language
    if detected_language in SUPPORTED_LANGUAGES:
        return detected_language
    return "English"


async def _run_single_stage2_call(
    run_number: int,
    provider: LLMProvider,
    user_prompt: str,
    temperature: float,
) -> Stage2ClassificationRun:
    try:
        raw = await provider.generate_json(
            system_prompt=STAGE2_SYSTEM_PROMPT,
            user_prompt=user_prompt,
            temperature=temperature,
        )
        parsed = Stage2LLMOutput(**raw)
        return Stage2ClassificationRun(
            run_number=run_number,
            temperature=temperature,
            verdict=parsed.verdict,
            category=parsed.category,
            risk_score=parsed.risk_score,
            red_flags=parsed.red_flags,
            rationale=parsed.rationale,
            recommended_action=parsed.recommended_action,
            status="success",
        )
    except Exception as exc:  # noqa: BLE001 - capture run failure explicitly without fabricating
        logger.warning("Stage 2 run %s failed: %s", run_number, exc)
        return Stage2ClassificationRun(
            run_number=run_number,
            temperature=temperature,
            status="failed",
            error_message=str(exc),
        )


async def analyze_message_pipeline(
    request: AnalyzeMessageRequest,
    settings: Settings,
    db: Session | None = None,
    provider: LLMProvider | None = None,
) -> AnalysisResponse:
    """Execute the complete four-stage ScamShield methodology on an untrusted message."""
    if len(request.message) > settings.max_message_length:
        raise ValueError(
            f"Message exceeds maximum allowed length of {settings.max_message_length} characters."
        )

    is_demo = settings.is_demo_mode and provider is None
    active_provider: LLMProvider | None = None
    provider_label = "demo_deterministic"

    if not is_demo:
        active_provider = provider or build_live_provider(settings)
        provider_label = f"{active_provider.provider_name}:{getattr(active_provider, 'model', 'default')}"

    # STAGE 0: SANITISE AND WRAP (Layers 1 & 2)
    stage0 = sanitise_and_wrap(request.message, max_length=settings.max_message_length)

    # STAGE 1: FEATURE EXTRACTION (Layers 3 & 4)
    if is_demo:
        stage1 = demo_extract_features(stage0, request.language)
    else:
        assert active_provider is not None
        s1_prompt = build_stage1_user_prompt(
            wrapped_message=stage0.wrapped_message,
            requested_language=request.language,
            neutralized_tags=stage0.neutralized_tags,
            heuristic_injection_flags=stage0.heuristic_injection_flags,
        )
        s1_raw = await active_provider.generate_json(
            system_prompt=STAGE1_SYSTEM_PROMPT,
            user_prompt=s1_prompt,
            temperature=0.1,
        )
        stage1 = Stage1Features(**s1_raw)
        # Defense-in-depth: fuse Stage 0 deterministic injection telemetry with Stage 1 detection
        if stage0.neutralized_tags or stage0.heuristic_injection_flags:
            stage1.ai_directed_text_detected = True
            existing_lower = {x.lower() for x in stage1.injection_indicators}
            for flag in stage0.heuristic_injection_flags:
                if flag.lower() not in existing_lower:
                    stage1.injection_indicators.append(flag)
            if not any("injection" in f.lower() or "ai-directed" in f.lower() for f in stage1.red_flags):
                stage1.red_flags.insert(0, "Adversarial AI-directed prompt injection attempt detected")
        if request.language in SUPPORTED_LANGUAGES:
            stage1.detected_language = request.language
        elif stage1.detected_language not in SUPPORTED_LANGUAGES:
            stage1.detected_language = detect_script_language(stage0.sanitized_message, request.language)

    # STAGE 2 (3 independent runs) + STAGE 3: SELF-CONSISTENCY VOTING
    temp = settings.self_consistency_temperature
    if is_demo:
        runs = demo_run_three_classifications(stage0.sanitized_message, stage1, temperature=temp)
    else:
        assert active_provider is not None
        s2_prompt = build_stage2_user_prompt(stage0.wrapped_message, stage1, include_features=True)
        runs = []
        for run_num in (1, 2, 3):
            if run_num > 1:
                await asyncio.sleep(0.3)
            runs.append(await _run_single_stage2_call(run_num, active_provider, s2_prompt, temp))

    failed_runs = [r for r in runs if r.status == "failed"]
    if len(failed_runs) == 3:
        first_err = failed_runs[0].error_message or "Unknown LLM error"
        raise LLMProviderError(f"All 3 classification runs failed. Analysis aborted: {first_err}")

    stage3 = aggregate_self_consistency(runs, stage1)
    analysis_status = "complete" if not failed_runs else "incomplete"
    error_detail = (
        None
        if not failed_runs
        else f"{len(failed_runs)} of 3 classification runs failed; result reflects only {stage3.successful_runs}/3 runs."
    )

    # STAGE 4: AUDIENCE-FRIENDLY MULTILINGUAL EXPLANATION
    target_language = _resolve_target_language(request, stage1.detected_language)
    if is_demo:
        stage4 = demo_generate_explanation(target_language, stage1, stage3)
    else:
        assert active_provider is not None
        s4_prompt = build_stage4_user_prompt(target_language, stage1, stage3)
        try:
            s4_raw = await active_provider.generate_json(
                system_prompt=STAGE4_SYSTEM_PROMPT,
                user_prompt=s4_prompt,
                temperature=0.2,
            )
            raw_flags = s4_raw.get("identified_red_flags", [])
            parsed_flags = [
                ExplanationRedFlag(
                    title=str(item.get("title", "Suspicious Indicator"))[:90],
                    explanation=str(item.get("explanation", "")),
                )
                for item in raw_flags
                if isinstance(item, dict)
            ]
            stage4 = Stage4Explanation(
                headline=str(s4_raw.get("headline", f"{stage3.final_verdict.value}: {stage3.final_category}")),
                final_verdict=stage3.final_verdict,
                scam_category=stage3.final_category,
                risk_score=stage3.mean_risk_score,
                confidence=stage3.confidence,
                language=target_language,
                why_flagged=str(s4_raw.get("why_flagged", "")),
                identified_red_flags=parsed_flags,
                what_to_do=[str(x) for x in s4_raw.get("what_to_do", [])],
                what_to_avoid=[str(x) for x in s4_raw.get("what_to_avoid", [])],
            )
        except Exception as exc:  # noqa: BLE001 - explicitly mark incomplete if Stage 4 fails
            logger.error("Stage 4 explanation generation failed: %s", exc)
            analysis_status = "incomplete"
            error_detail = (
                f"{error_detail} | Stage 4 explanation failed: {exc}"
                if error_detail
                else f"Stage 4 explanation failed: {exc}"
            )
            stage4 = Stage4Explanation(
                headline=f"{stage3.final_verdict.value}: {stage3.final_category}",
                final_verdict=stage3.final_verdict,
                scam_category=stage3.final_category,
                risk_score=stage3.mean_risk_score,
                confidence=stage3.confidence,
                language=target_language,
                why_flagged=(
                    "Explanation generation encountered an error; please review the Stage 1 and Stage 3 evidence above."
                ),
                identified_red_flags=[
                    ExplanationRedFlag(title=flag[:70], explanation=flag) for flag in stage3.merged_red_flags
                ],
                what_to_do=["Verify via official bank or government channels before taking action."],
                what_to_avoid=["Do not share OTPs, UPI PINs, or transfer money."],
            )

    record_id = str(uuid.uuid4())
    created_at = datetime.now(timezone.utc)
    preview = mask_sensitive_preview(stage0.original_message)

    result = AnalysisResponse(
        id=record_id,
        created_at=created_at,
        status=analysis_status,
        error_detail=error_detail,
        is_demo_mode=is_demo,
        provider_name=provider_label,
        source_type=request.source_type,
        requested_language=request.language,
        explanation_language=target_language,
        message_preview=preview,
        risk_score_disclaimer=RISK_SCORE_DISCLAIMER,
        privacy_notice=PRIVACY_NOTICE,
        prompt_injection_detected=stage1.ai_directed_text_detected,
        stage0=stage0,
        stage1=stage1,
        stage3=stage3,
        stage4=stage4,
    )

    if db is not None and request.save_to_history:
        record = AnalysisRecord(
            id=record_id,
            created_at=created_at,
            message_preview=preview,
            message_hash=compute_message_hash(stage0.original_message),
            verdict=stage3.final_verdict.value,
            category=stage3.final_category,
            risk_score=stage3.mean_risk_score,
            confidence=stage3.confidence,
            language=stage1.detected_language,
            target_language=target_language,
            source_type=request.source_type,
            is_demo=is_demo,
            prompt_injection_detected=stage1.ai_directed_text_detected,
            status=analysis_status,
            full_result_json=result.model_dump_json(),
        )
        db.add(record)
        db.commit()

    return result
