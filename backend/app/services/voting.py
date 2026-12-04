"""Stage 3: Self-Consistency Majority Voting and Deterministic Risk Policy."""

from collections import Counter

from app.core.constants import GENUINE_CATEGORY, Verdict
from app.schemas.analysis import (
    Stage1Features,
    Stage2ClassificationRun,
    Stage3VotingSummary,
)


def aggregate_self_consistency(
    runs: list[Stage2ClassificationRun],
    features: Stage1Features,
) -> Stage3VotingSummary:
    """Aggregate 3 independent Stage 2 classification runs using ScamShield's voting policy.

    Deterministic Policy:
    - Each run with verdict SCAM or LIKELY SCAM counts as 1 scam vote.
    - 3/3 scam votes => SCAM.
    - 2/3 scam votes => LIKELY SCAM.
    - 1/3 scam votes => SUSPICIOUS (uncertainty is never silently turned into SAFE).
    - 0/3 scam votes => SAFE ONLY when all 3 runs independently vote SAFE;
      if >= 1 run voted SUSPICIOUS, final verdict is SUSPICIOUS.
    - Confidence = percentage of runs agreeing with the winning side/verdict.
    - Mean risk score = rounded arithmetic mean across successful runs.
    """
    valid_runs = [r for r in runs if r.status == "success" and r.verdict is not None and r.risk_score is not None]
    if not valid_runs:
        raise ValueError("Cannot aggregate Stage 3 voting with zero successful classification runs.")

    total = len(valid_runs)
    scam_runs = [r for r in valid_runs if r.verdict in (Verdict.SCAM, Verdict.LIKELY_SCAM)]
    suspicious_runs = [r for r in valid_runs if r.verdict == Verdict.SUSPICIOUS]
    safe_runs = [r for r in valid_runs if r.verdict == Verdict.SAFE]

    scam_votes = len(scam_runs)
    suspicious_votes = len(suspicious_runs)
    safe_votes = len(safe_runs)

    mean_risk_score = max(0, min(100, round(sum(r.risk_score or 0 for r in valid_runs) / total)))

    if total == 3:
        if scam_votes == 3:
            final_verdict = Verdict.SCAM
            confidence = 100
            policy_note = "3/3 runs voted scam/likely scam => Final verdict SCAM (100% scam consensus)."
        elif scam_votes == 2:
            final_verdict = Verdict.LIKELY_SCAM
            confidence = round((2 / 3) * 100)
            policy_note = (
                "2/3 runs voted scam/likely scam => Final verdict LIKELY SCAM (67% scam consensus)."
            )
        elif scam_votes == 1:
            final_verdict = Verdict.SUSPICIOUS
            support = scam_votes + suspicious_votes
            confidence = round((support / 3) * 100)
            policy_note = (
                "1/3 runs voted scam => Final verdict SUSPICIOUS. Mixed signals are preserved as caution rather than marked SAFE."
            )
        elif safe_votes == 3:
            final_verdict = Verdict.SAFE
            confidence = 100
            policy_note = "0/3 scam votes and 3/3 independent SAFE classifications => Final verdict SAFE (100% consensus)."
        else:
            final_verdict = Verdict.SUSPICIOUS
            confidence = round((suspicious_votes / 3) * 100)
            policy_note = (
                f"0/3 scam votes but {suspicious_votes}/3 suspicious votes => Final verdict SUSPICIOUS "
                "(SAFE requires 3/3 unanimous SAFE agreement)."
            )
    else:
        # Incomplete run count fallback (explicitly marked incomplete by caller)
        if scam_votes == total:
            final_verdict = Verdict.SCAM
            confidence = 100
        elif scam_votes > 0:
            final_verdict = Verdict.LIKELY_SCAM if scam_votes / total >= 0.5 else Verdict.SUSPICIOUS
            confidence = round((scam_votes / total) * 100)
        elif safe_votes == total:
            final_verdict = Verdict.SAFE
            confidence = 100
        else:
            final_verdict = Verdict.SUSPICIOUS
            confidence = round((suspicious_votes / total) * 100)
        policy_note = f"Partial aggregation over {total}/3 successful runs."

    # Winning category selection
    if final_verdict == Verdict.SAFE:
        final_category = GENUINE_CATEGORY
    else:
        candidate_runs = scam_runs or suspicious_runs or valid_runs
        non_genuine_cats = [
            r.category for r in candidate_runs if r.category and r.category != GENUINE_CATEGORY
        ]
        if non_genuine_cats:
            counts = Counter(non_genuine_cats)
            top_count = max(counts.values())
            tied = {cat for cat, cnt in counts.items() if cnt == top_count}
            # Break ties by highest risk score run
            sorted_candidates = sorted(
                [r for r in candidate_runs if r.category in tied],
                key=lambda r: r.risk_score or 0,
                reverse=True,
            )
            final_category = sorted_candidates[0].category or GENUINE_CATEGORY
        else:
            final_category = candidate_runs[0].category or GENUINE_CATEGORY

    # Merge red flags deduplicated case-insensitively
    merged_flags: list[str] = []
    seen_lower: set[str] = set()
    if final_verdict != Verdict.SAFE or features.ai_directed_text_detected:
        for source_flags in [features.red_flags, *(r.red_flags for r in valid_runs)]:
            for flag in source_flags:
                cleaned = flag.strip()
                if cleaned and cleaned.lower() not in seen_lower:
                    seen_lower.add(cleaned.lower())
                    merged_flags.append(cleaned)

    return Stage3VotingSummary(
        final_verdict=final_verdict,
        final_category=final_category,
        mean_risk_score=mean_risk_score,
        confidence=confidence,
        scam_votes=scam_votes,
        suspicious_votes=suspicious_votes,
        safe_votes=safe_votes,
        successful_runs=total,
        voting_policy_note=policy_note,
        merged_red_flags=merged_flags[:12],
        runs=runs,
    )
