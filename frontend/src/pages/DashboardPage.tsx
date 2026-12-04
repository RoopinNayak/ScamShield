import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  LockKeyhole,
  Send,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { analyzeMessage, fetchStatistics } from '../services/api';
import { INPUT_LANGUAGES } from '../data/samplesAndAwareness';
import type { StatisticsResponse } from '../types/scamshield';
import { VerdictBadge } from '../components/VerdictBadge';

const VERDICT_COLORS: Record<string, string> = {
  SCAM: '#E63950',
  'LIKELY SCAM': '#EA580C',
  SUSPICIOUS: '#D97706',
  SAFE: '#299E91',
};

export function DashboardPage() {
  const navigate = useNavigate();
  const [stats, setStats] = useState<StatisticsResponse | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);
  const [quickMessage, setQuickMessage] = useState('');
  const [quickLanguage, setQuickLanguage] = useState('Auto Detect');
  const [submitting, setSubmitting] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchStatistics()
      .then((data) => {
        if (active) setStats(data);
      })
      .catch(() => {
        // non-fatal on initial load
      })
      .finally(() => {
        if (active) setLoadingStats(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleQuickAnalyze(e: FormEvent) {
    e.preventDefault();
    if (!quickMessage.trim()) {
      setQuickError('Please paste an SMS or WhatsApp message to analyze.');
      return;
    }
    setQuickError(null);
    setSubmitting(true);
    try {
      const result = await analyzeMessage({
        message: quickMessage,
        language: quickLanguage,
        source_type: 'text',
      });
      navigate(`/results/${result.id}`, { state: { result } });
    } catch (err) {
      setQuickError(err instanceof Error ? err.message : 'Analysis failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="rounded-2xl bg-[#191B2D] text-white p-6 sm:p-8 shadow-sm border border-white/10">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#299E91]/20 border border-[#299E91]/40 px-3 py-1 text-xs font-semibold text-[#6EE7D8]">
              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
              <span>ScamShield Security Platform</span>
            </div>
            <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              Explainable Multilingual Scam Detection Using Prompt Engineering
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-slate-300 leading-relaxed">
              Analyze suspicious Indian SMS and WhatsApp messages across English and 7 regional
              languages. Powered by a 4-stage pipeline, 3-run self-consistency voting, and a 5-layer
              prompt injection defense.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              to="/analyze"
              className="inline-flex items-center gap-2 rounded-xl bg-[#299E91] px-5 py-3 text-sm font-semibold text-white hover:bg-[#22857a] transition-colors shadow-sm"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Analyze Message / Screenshot</span>
            </Link>
            <Link
              to="/evaluation"
              className="inline-flex items-center gap-2 rounded-xl bg-white/10 border border-white/20 px-4 py-3 text-sm font-semibold text-white hover:bg-white/15 transition-colors"
            >
              <span>Evaluation Lab</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* KPI Cards */}
      <section aria-label="Analysis metrics">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total Analyzed
              </span>
              <div className="rounded-lg bg-slate-100 p-2 text-[#191B2D]">
                <Activity className="h-4 w-4" aria-hidden="true" />
              </div>
            </div>
            <p className="mt-3 text-3xl font-extrabold text-[#191B2D]">
              {loadingStats ? '—' : stats?.total_analyzed ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">Messages inspected via 4-stage pipeline</p>
          </div>

          <div className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Scam Messages Detected
              </span>
              <div className="rounded-lg bg-[#FDF2F4] p-2 text-[#E63950]">
                <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              </div>
            </div>
            <p className="mt-3 text-3xl font-extrabold text-[#E63950]">
              {loadingStats ? '—' : stats?.scam_detected ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Includes SCAM &amp; LIKELY SCAM verdicts
            </p>
          </div>

          <div className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Safe Messages
              </span>
              <div className="rounded-lg bg-[#EFFAF8] p-2 text-[#299E91]">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </div>
            </div>
            <p className="mt-3 text-3xl font-extrabold text-[#299E91]">
              {loadingStats ? '—' : stats?.safe_messages ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">3/3 unanimous SAFE consensus</p>
          </div>

          <div className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Injections Neutralized
              </span>
              <div className="rounded-lg bg-amber-50 p-2 text-amber-700">
                <LockKeyhole className="h-4 w-4" aria-hidden="true" />
              </div>
            </div>
            <p className="mt-3 text-3xl font-extrabold text-[#191B2D]">
              {loadingStats ? '—' : stats?.prompt_injections_detected ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">Adversarial AI override attempts blocked</p>
          </div>
        </div>
      </section>

      {/* Quick Message Analysis + Analytics Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Quick Analysis */}
        <section className="lg:col-span-7 rounded-2xl bg-white p-6 border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-lg font-bold text-[#191B2D]">Quick Message Analysis</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Paste an SMS or WhatsApp message for immediate 4-stage inspection.
              </p>
            </div>
            <Link
              to="/analyze"
              className="text-xs font-semibold text-[#299E91] hover:underline shrink-0"
            >
              Upload screenshot &rarr;
            </Link>
          </div>

          <form onSubmit={handleQuickAnalyze} className="space-y-4">
            <div>
              <label
                htmlFor="quick-message-input"
                className="block text-sm font-semibold text-[#191B2D] mb-1.5"
              >
                Suspicious SMS or WhatsApp message
              </label>
              <textarea
                id="quick-message-input"
                name="message"
                rows={4}
                value={quickMessage}
                onChange={(e) => {
                  setQuickMessage(e.target.value);
                  if (quickError) setQuickError(null);
                }}
                placeholder="Example: Dear SBI customer, your YONO account will be blocked today..."
                aria-describedby="quick-message-hint"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#191B2D] placeholder:text-slate-400 focus:border-[#299E91] focus:ring-2 focus:ring-[#299E91]/20"
              />
              <p id="quick-message-hint" className="mt-1 text-xs text-slate-500">
                All submitted messages are wrapped as untrusted data before analysis.
              </p>
            </div>

            {quickError && (
              <div
                role="alert"
                className="rounded-xl bg-[#FDF2F4] border border-[#E63950]/30 px-3.5 py-2.5 text-xs font-medium text-[#C81E37]"
              >
                {quickError}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="sm:w-56">
                <label
                  htmlFor="quick-language"
                  className="block text-xs font-semibold text-slate-600 mb-1"
                >
                  Message &amp; Explanation Language
                </label>
                <select
                  id="quick-language"
                  name="language"
                  value={quickLanguage}
                  onChange={(e) => setQuickLanguage(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-[#191B2D]"
                >
                  {INPUT_LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#191B2D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#23263F] disabled:opacity-60 transition-colors"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>{submitting ? 'Running 4 Stages…' : 'Analyze Message'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Verdict Distribution Chart */}
        <section className="lg:col-span-5 rounded-2xl bg-white p-6 border border-slate-200/80 shadow-sm flex flex-col">
          <h2 className="text-lg font-bold text-[#191B2D]">Verdict Breakdown</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Distribution of analyzed messages across the 4 risk tiers.
          </p>
          <div className="flex-1 min-h-[210px]">
            {stats && stats.total_analyzed > 0 ? (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart
                  data={stats.verdict_breakdown}
                  margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="verdict" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip />
                  <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                    {stats.verdict_breakdown.map((entry) => (
                      <Cell
                        key={entry.verdict}
                        fill={VERDICT_COLORS[entry.verdict] || '#191B2D'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center rounded-xl bg-slate-50 border border-dashed border-slate-200 p-6">
                <p className="text-sm font-semibold text-slate-700">No messages analyzed yet</p>
                <p className="text-xs text-slate-500 mt-1">
                  Submit a quick message on the left or try our 6 evaluator samples.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Recent Analyses */}
      <section className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-[#191B2D]">Recent Analyses</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Latest messages saved in local SQLite history (privacy-masked previews).
            </p>
          </div>
          <Link to="/history" className="text-xs font-semibold text-[#299E91] hover:underline">
            View all history &rarr;
          </Link>
        </div>

        {stats && stats.recent_analyses.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {stats.recent_analyses.map((item) => (
              <div
                key={item.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <VerdictBadge verdict={item.verdict} size="sm" />
                    <span className="text-xs font-semibold text-slate-700">{item.category}</span>
                    <span className="text-xs text-slate-400">&bull; {item.language}</span>
                    {item.prompt_injection_detected && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        Injection Blocked
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-600 truncate">{item.message_preview}</p>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right">
                    <span className="text-sm font-bold text-[#191B2D]">{item.risk_score}/100</span>
                    <span className="block text-[11px] text-slate-400">
                      {item.confidence}% conf.
                    </span>
                  </div>
                  <Link
                    to={`/results/${item.id}`}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#191B2D] hover:bg-slate-50"
                  >
                    Inspect
                  </Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500 py-4">
            No history records yet. Run an analysis to see results appear here.
          </p>
        )}
      </section>
    </div>
  );
}
