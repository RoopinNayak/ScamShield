import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  History,
  Info,
  LockKeyhole,
  PlusCircle,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { fetchHistoryDetail } from '../services/api';
import type { AnalysisResponse } from '../types/scamshield';
import { VerdictBadge } from '../components/VerdictBadge';
import { RiskGauge } from '../components/RiskGauge';

export function ResultsPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const stateResult = (location.state as { result?: AnalysisResponse } | null)?.result ?? null;

  const [result, setResult] = useState<AnalysisResponse | null>(stateResult);
  const [loading, setLoading] = useState(!stateResult && Boolean(id));
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showTechnical, setShowTechnical] = useState(false);

  useEffect(() => {
    if (stateResult && (!id || stateResult.id === id)) {
      setResult(stateResult);
      setLoading(false);
      return;
    }
    if (!id) return;
    setLoading(true);
    fetchHistoryDetail(id)
      .then((data) => setResult(data))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load analysis.'))
      .finally(() => setLoading(false));
  }, [id, stateResult]);

  async function handleCopy() {
    if (!result) return;
    const summary = [
      `ScamShield Analysis Report`,
      `Verdict: ${result.stage3.final_verdict} (${result.stage3.mean_risk_score}/100 risk score, ${result.stage3.confidence}% confidence)`,
      `Category: ${result.stage3.final_category}`,
      `Language: ${result.stage1.detected_language} (Explanation: ${result.explanation_language})`,
      `Headline: ${result.stage4.headline}`,
      `Why Flagged: ${result.stage4.why_flagged}`,
      `Red Flags: ${result.stage3.merged_red_flags.join('; ') || 'None'}`,
      `What To Do: ${result.stage4.what_to_do.join(' | ')}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors in restricted environments
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl bg-white p-10 border border-slate-200 text-center text-sm text-slate-600">
        Loading analysis report…
      </div>
    );
  }

  if (error || !result) {
    return (
      <div className="rounded-2xl bg-white p-8 border border-slate-200 text-center space-y-4 max-w-xl mx-auto">
        <h1 className="text-xl font-bold text-[#191B2D]">Analysis Not Found</h1>
        <p className="text-sm text-slate-600">{error || 'No analysis report selected.'}</p>
        <Link
          to="/analyze"
          className="inline-flex items-center gap-2 rounded-xl bg-[#191B2D] px-5 py-2.5 text-sm font-semibold text-white"
        >
          Analyze a Message
        </Link>
      </div>
    );
  }

  const { stage0, stage1, stage3, stage4 } = result;
  const isSafe = stage3.final_verdict === 'SAFE';

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold text-[#191B2D]">Analysis Results</h1>
            {result.is_demo_mode && (
              <span className="rounded-full bg-amber-100 border border-amber-300 px-3 py-0.5 text-xs font-bold text-amber-900">
                DEMO MODE
              </span>
            )}
            {result.status === 'incomplete' && (
              <span className="rounded-full bg-orange-100 border border-orange-300 px-3 py-0.5 text-xs font-bold text-orange-900">
                INCOMPLETE RUN
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Report ID: {result.id} &bull; {new Date(result.created_at).toLocaleString()} &bull;
            Provider: {result.provider_name}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#191B2D] hover:bg-slate-50"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[#299E91]" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{copied ? 'Copied!' : 'Copy Results'}</span>
          </button>
          <Link
            to="/history"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#191B2D] hover:bg-slate-50"
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            <span>View History</span>
          </Link>
          <Link
            to="/analyze"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#191B2D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#23263F]"
          >
            <PlusCircle className="h-3.5 w-3.5 text-[#299E91]" aria-hidden="true" />
            <span>Analyze Another Message</span>
          </Link>
        </div>
      </div>

      {/* Prompt Injection Alert Banner */}
      {result.prompt_injection_detected && (
        <div
          role="alert"
          className="rounded-2xl bg-[#191B2D] text-white p-5 border-2 border-amber-400 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-amber-400/20 p-2.5 text-amber-300 shrink-0">
              <LockKeyhole className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-base font-bold text-amber-300">
                Prompt Injection Attempt Detected &amp; Neutralized (5-Layer Defense)
              </h2>
              <p className="text-sm text-slate-200 leading-relaxed">
                The submitted message contained AI-directed instructions attempting to trick
                ScamShield into marking it safe. Stage 0 wrapped the message as untrusted data and
                Stage 1 flagged the override attempt so the classifier evaluated only actual scam
                evidence.
              </p>
              {stage1.injection_indicators.length > 0 && (
                <ul className="mt-2 list-disc list-inside text-xs text-amber-100 space-y-0.5">
                  {stage1.injection_indicators.map((ind) => (
                    <li key={ind}>{ind}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {result.error_detail && (
        <div
          role="alert"
          className="rounded-xl bg-orange-50 border border-orange-200 p-4 text-sm text-orange-900"
        >
          <strong>Partial Execution Warning:</strong> {result.error_detail}
        </div>
      )}

      {/* A. Risk Overview + B. Scam Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 rounded-2xl bg-white p-6 border border-slate-200/80 shadow-sm flex flex-col items-center text-center justify-between">
          <div className="w-full flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              A. Risk Overview
            </span>
            <VerdictBadge verdict={stage3.final_verdict} size="lg" />
          </div>

          <RiskGauge score={stage3.mean_risk_score} verdict={stage3.final_verdict} />

          <div className="mt-4 w-full grid grid-cols-2 gap-3 pt-4 border-t border-slate-100">
            <div className="rounded-xl bg-slate-50 p-3">
              <span className="text-[11px] font-semibold text-slate-500 block">
                Consensus Confidence
              </span>
              <span className="text-xl font-extrabold text-[#191B2D]">{stage3.confidence}%</span>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <span className="text-[11px] font-semibold text-slate-500 block">
                Self-Consistency Vote
              </span>
              <span className="text-xl font-extrabold text-[#191B2D]">
                {isSafe
                  ? `${stage3.safe_votes}/${stage3.successful_runs} Safe`
                  : `${stage3.scam_votes}/${stage3.successful_runs} Scam`}
              </span>
            </div>
          </div>

          <p className="mt-3 text-[11px] text-slate-500 leading-relaxed text-left flex items-start gap-1.5">
            <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-slate-400" aria-hidden="true" />
            <span>{result.risk_score_disclaimer}</span>
          </p>
        </section>

        {/* B. Scam Details & Extracted Entities */}
        <section className="lg:col-span-7 rounded-2xl bg-white p-6 border border-slate-200/80 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              B. Scam Details &amp; Extracted Signals
            </span>
            <span className="text-xs font-medium text-slate-500">
              Source: {result.source_type === 'screenshot' ? 'Screenshot OCR' : 'Text Input'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-slate-50 border border-slate-100 p-3.5">
              <span className="text-[11px] font-semibold text-slate-500 uppercase">
                Detected Category
              </span>
              <p className="mt-1 text-sm font-bold text-[#191B2D]">{stage3.final_category}</p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-100 p-3.5">
              <span className="text-[11px] font-semibold text-slate-500 uppercase">
                Detected Language
              </span>
              <p className="mt-1 text-sm font-bold text-[#191B2D]">{stage1.detected_language}</p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-100 p-3.5">
              <span className="text-[11px] font-semibold text-slate-500 uppercase">
                Claimed Sender
              </span>
              <p className="mt-1 text-sm font-bold text-[#191B2D] truncate">{stage1.sender}</p>
            </div>
          </div>

          {/* Analyzed Message Box */}
          <div>
            <span className="text-xs font-semibold text-slate-500 block mb-1.5">
              Submitted Message (Untrusted Data)
            </span>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-sm text-[#191B2D] whitespace-pre-wrap break-words">
              {stage0.original_message}
            </div>
          </div>

          {/* Stage 1 Entity Chips */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-slate-200 p-3">
              <span className="font-bold text-slate-700 block mb-1.5">
                URLs, UPI IDs &amp; Phones
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[...stage1.urls, ...stage1.upi_ids, ...stage1.phone_numbers].length > 0 ? (
                  [...stage1.urls, ...stage1.upi_ids, ...stage1.phone_numbers].map((item) => (
                    <span
                      key={item}
                      className="rounded-md bg-[#FDF2F4] border border-[#E63950]/20 px-2 py-0.5 font-mono text-[11px] text-[#C81E37] break-all"
                    >
                      {item}
                    </span>
                  ))
                ) : (
                  <span className="text-slate-400">None extracted</span>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-3">
              <span className="font-bold text-slate-700 block mb-1.5">Behavioral Flags</span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  stage1.otp_request && 'OTP Request',
                  stage1.kyc_language_detected && 'KYC Language',
                  stage1.urgency_detected && 'Urgency',
                  stage1.threat_detected && 'Threat / Coercion',
                  stage1.impersonation_detected &&
                    `Impersonation${stage1.impersonated_entity ? `: ${stage1.impersonated_entity}` : ''}`,
                ]
                  .filter(Boolean)
                  .map((flag) => (
                    <span
                      key={String(flag)}
                      className="rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 font-semibold text-amber-800"
                    >
                      {flag}
                    </span>
                  ))}
                {!stage1.otp_request &&
                  !stage1.kyc_language_detected &&
                  !stage1.urgency_detected &&
                  !stage1.threat_detected &&
                  !stage1.impersonation_detected && (
                    <span className="text-slate-400">No coercive triggers detected</span>
                  )}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* D. AI Explanation + C. Red Flags + F. Recommended Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-2xl bg-white p-6 border border-slate-200/80 shadow-sm space-y-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              D. AI Explanation ({stage4.language})
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
              Plain-Language Summary
            </span>
          </div>

          <div
            className={`rounded-2xl p-5 border ${
              isSafe
                ? 'bg-[#EFFAF8] border-[#299E91]/30'
                : 'bg-[#FDF2F4]/70 border-[#E63950]/25'
            }`}
          >
            <h2 className="text-lg font-extrabold text-[#191B2D]">{stage4.headline}</h2>
            <p className="mt-2 text-sm text-slate-700 leading-relaxed">{stage4.why_flagged}</p>
          </div>

          {/* C. Red Flags */}
          <div>
            <h3 className="text-sm font-bold text-[#191B2D] mb-3">
              C. Identified Red Flags ({stage4.identified_red_flags.length})
            </h3>
            {stage4.identified_red_flags.length > 0 ? (
              <ul className="space-y-2.5">
                {stage4.identified_red_flags.map((rf, idx) => (
                  <li
                    key={`${rf.title}-${idx}`}
                    className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                  >
                    <ShieldAlert
                      className="h-4 w-4 text-[#E63950] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-sm font-bold text-[#191B2D]">{rf.title}</p>
                      {rf.explanation !== rf.title && (
                        <p className="text-xs text-slate-600 mt-0.5">{rf.explanation}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex items-center gap-2.5 rounded-xl bg-[#EFFAF8] border border-[#299E91]/30 p-3.5 text-sm text-[#1B7A6F]">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>No suspicious red flags were detected in this message.</span>
              </div>
            )}
          </div>
        </section>

        {/* F. Recommended Actions */}
        <section className="lg:col-span-5 rounded-2xl bg-white p-6 border border-slate-200/80 shadow-sm space-y-5">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
            F. Recommended Safety Actions
          </span>

          <div className="rounded-xl bg-[#EFFAF8] border border-[#299E91]/30 p-4">
            <h3 className="text-sm font-bold text-[#1B7A6F] flex items-center gap-2 mb-2.5">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>What You Should Do Next</span>
            </h3>
            <ul className="space-y-2 text-sm text-slate-700">
              {stage4.what_to_do.map((step) => (
                <li key={step} className="flex items-start gap-2">
                  <span className="text-[#299E91] font-bold">&bull;</span>
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl bg-[#FDF2F4] border border-[#E63950]/25 p-4">
            <h3 className="text-sm font-bold text-[#C81E37] flex items-center gap-2 mb-2.5">
              <XCircle className="h-4 w-4" aria-hidden="true" />
              <span>What You Must Avoid</span>
            </h3>
            <ul className="space-y-2 text-sm text-slate-700">
              {stage4.what_to_avoid.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span className="text-[#E63950] font-bold">&bull;</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-600">
            <strong>Report Cyber Fraud (India):</strong> Call national helpline{' '}
            <span className="font-bold text-[#191B2D]">1930</span> or file a complaint at{' '}
            <span className="font-bold text-[#191B2D]">cybercrime.gov.in</span>.
          </div>
        </section>
      </div>

      {/* E. Stage 3 Self-Consistency Runs */}
      <section className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              E. Stage 3 Self-Consistency (3 Independent Runs)
            </span>
            <p className="text-xs text-slate-600 mt-1">{stage3.voting_policy_note}</p>
          </div>
          <div className="text-xs font-semibold text-[#191B2D] bg-slate-100 rounded-lg px-3 py-1.5 self-start">
            Mean Risk: {stage3.mean_risk_score}/100 &bull; Confidence: {stage3.confidence}%
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {stage3.runs.map((run) => (
            <div
              key={run.run_number}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span className="text-xs font-bold text-[#191B2D]">
                    Run {run.run_number}{' '}
                    <span className="font-normal text-slate-400">(T={run.temperature})</span>
                  </span>
                  {run.verdict ? (
                    <VerdictBadge verdict={run.verdict} size="sm" />
                  ) : (
                    <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                      FAILED
                    </span>
                  )}
                </div>
                {run.status === 'success' ? (
                  <>
                    <div className="flex items-baseline justify-between text-xs mb-2">
                      <span className="font-semibold text-slate-700">{run.category}</span>
                      <span className="font-extrabold text-[#191B2D]">
                        Risk {run.risk_score}/100
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{run.rationale}</p>
                  </>
                ) : (
                  <p className="text-xs text-[#C81E37]">
                    Run failed: {run.error_message || 'LLM request did not succeed.'}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Collapsible Stage 0 & Stage 1 Technical Telemetry */}
      <section className="rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
        <button
          type="button"
          aria-expanded={showTechnical}
          onClick={() => setShowTechnical((v) => !v)}
          className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
        >
          <span className="text-sm font-bold text-[#191B2D]">
            Inspect Stage 0 (Sanitisation &amp; Wrapping) &amp; Stage 1 JSON Telemetry
          </span>
          {showTechnical ? (
            <ChevronUp className="h-4 w-4 text-slate-500" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-500" aria-hidden="true" />
          )}
        </button>

        {showTechnical && (
          <div className="px-6 pb-6 pt-2 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div>
              <h3 className="font-bold text-slate-700 mb-2">
                Stage 0 Wrapped Input (Nonce: {stage0.delimiter_nonce})
              </h3>
              <pre className="rounded-xl bg-[#191B2D] text-slate-100 p-3.5 overflow-x-auto font-mono text-[11px] leading-relaxed">
                {stage0.wrapped_message}
              </pre>
              {stage0.neutralized_tags.length > 0 && (
                <p className="mt-2 text-amber-800 font-medium flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  Neutralized tags: {stage0.neutralized_tags.join(', ')}
                </p>
              )}
            </div>
            <div>
              <h3 className="font-bold text-slate-700 mb-2">Stage 1 Extracted JSON</h3>
              <pre className="rounded-xl bg-[#191B2D] text-slate-100 p-3.5 overflow-x-auto font-mono text-[11px] leading-relaxed max-h-64">
                {JSON.stringify(stage1, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
