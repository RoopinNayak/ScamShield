import { useEffect, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  FlaskConical,
  Loader2,
  Play,
  Upload,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  fetchDatasetPreview,
  fetchEvaluationResults,
  runEvaluation,
} from '../services/api';
import type {
  AblationMode,
  DatasetPreviewResponse,
  EvaluationMetricsResponse,
} from '../types/scamshield';
import { VerdictBadge } from '../components/VerdictBadge';

const ABLATION_LABELS: { mode: AblationMode; label: string; desc: string }[] = [
  { mode: 'A_baseline', label: 'A. Baseline', desc: 'Simple single-prompt classification' },
  {
    mode: 'B_role_few_shot',
    label: 'B. Role + Few-Shot',
    desc: 'Cybercrime analyst role + 11 few-shot examples',
  },
  {
    mode: 'C_cot_structured',
    label: 'C. Structured CoT',
    desc: 'Stage 1 feature extraction + structured reasoning',
  },
  {
    mode: 'D_self_consistency',
    label: 'D. Self-Consistency',
    desc: '3-run voting without full Stage 0 sanitizer',
  },
  {
    mode: 'E_full_scamshield',
    label: 'E. Full ScamShield',
    desc: 'All 4 stages + 5-layer prompt injection defense',
  },
];

export function EvaluationPage() {
  const [datasetPreview, setDatasetPreview] = useState<DatasetPreviewResponse | null>(null);
  const [runs, setRuns] = useState<EvaluationMetricsResponse[]>([]);
  const [selectedMode, setSelectedMode] = useState<AblationMode>('E_full_scamshield');
  const [maxSamples, setMaxSamples] = useState(120);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchDatasetPreview()
      .then(setDatasetPreview)
      .catch(() => {});
    fetchEvaluationResults()
      .then((data) => setRuns(data.runs))
      .catch(() => {});
  }, []);

  async function handleRun(runAll: boolean) {
    setRunning(true);
    setError(null);
    try {
      const res = await runEvaluation({
        ablation_mode: selectedMode,
        max_samples: maxSamples,
        run_all_ablations: runAll,
        csvFile,
      });
      setRuns((prev) => [...res.runs, ...prev].slice(0, 20));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setRunning(false);
    }
  }

  function handleCsvSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] || null;
    setCsvFile(file);
  }

  const latest = runs[0] ?? null;

  // Deduplicate latest run per ablation mode for comparison chart
  const chartData = ABLATION_LABELS.map((item) => {
    const match = runs.find((r) => r.ablation_mode === item.mode);
    return match
      ? {
          name: item.label.split('.')[0],
          Accuracy: Number((match.accuracy * 100).toFixed(1)),
          F1: Number((match.f1_score * 100).toFixed(1)),
          'Injection ASR': Number((match.prompt_injection_asr * 100).toFixed(1)),
        }
      : null;
  }).filter(Boolean);

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#191B2D]">
            Dataset &amp; Ablation Evaluation Lab
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Benchmark ScamShield on the 120-example synthetic demonstration dataset or upload your
            own labeled CSV.
          </p>
        </div>
      </div>

      {/* Synthetic Dataset Ethics Notice */}
      <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 text-xs text-amber-950">
        <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <strong>Synthetic Demonstration Dataset Notice:</strong> The built-in{' '}
          <code>synthetic_messages.csv</code> contains 120 clearly labeled synthetic examples (~60%
          scam across Indian fraud categories including injected variants, ~40% genuine alerts).
          Synthetic or Demo Mode metrics demonstrate pipeline mechanics and must{' '}
          <strong>never</strong> be presented as real-world empirical findings.
        </div>
      </div>

      {/* Controls Card */}
      <section className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-sm space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="ablation-mode"
              className="block text-sm font-semibold text-[#191B2D] mb-1.5"
            >
              Ablation Configuration
            </label>
            <select
              id="ablation-mode"
              value={selectedMode}
              onChange={(e) => setSelectedMode(e.target.value as AblationMode)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#191B2D]"
            >
              {ABLATION_LABELS.map((m) => (
                <option key={m.mode} value={m.mode}>
                  {m.label} — {m.desc}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="max-samples"
              className="block text-sm font-semibold text-[#191B2D] mb-1.5"
            >
              Sample Batch Size (5–150)
            </label>
            <input
              id="max-samples"
              type="number"
              min={5}
              max={150}
              value={maxSamples}
              onChange={(e) => setMaxSamples(Math.max(5, Math.min(150, Number(e.target.value) || 20)))}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#191B2D]"
            />
          </div>

          <div>
            <label
              htmlFor="csv-upload"
              className="block text-sm font-semibold text-[#191B2D] mb-1.5"
            >
              Optional Custom CSV Dataset
            </label>
            <label
              htmlFor="csv-upload"
              className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 px-3.5 py-2.5 text-xs font-medium text-slate-700 cursor-pointer hover:border-[#299E91]"
            >
              <Upload className="h-4 w-4 text-[#299E91]" aria-hidden="true" />
              <span className="truncate">
                {csvFile ? csvFile.name : 'Using built-in synthetic_messages.csv'}
              </span>
              <input
                id="csv-upload"
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvSelect}
                className="visually-hidden"
              />
            </label>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-[#FDF2F4] border border-[#E63950]/30 p-3.5 text-sm text-[#C81E37]"
          >
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={running}
            onClick={() => handleRun(false)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#191B2D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#23263F] disabled:opacity-60"
          >
            {running ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4 text-[#299E91]" aria-hidden="true" />
            )}
            <span>Run Selected Ablation</span>
          </button>

          <button
            type="button"
            disabled={running}
            onClick={() => handleRun(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#299E91] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#22857a] disabled:opacity-60"
          >
            <FlaskConical className="h-4 w-4" aria-hidden="true" />
            <span>Run All 5 Ablation Modes (A–E)</span>
          </button>
        </div>
      </section>

      {/* Executed Evaluation Results */}
      {latest ? (
        <>
          <section className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-[#191B2D]">
                  Latest Executed Run: {latest.ablation_mode}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">{latest.disclaimer}</p>
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-[#191B2D] self-start">
                {latest.total_samples} Samples ({latest.scam_samples} scam / {latest.genuine_samples}{' '}
                genuine)
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {[
                { label: 'Accuracy', value: `${(latest.accuracy * 100).toFixed(1)}%` },
                { label: 'Precision', value: `${(latest.precision * 100).toFixed(1)}%` },
                { label: 'Recall', value: `${(latest.recall * 100).toFixed(1)}%` },
                { label: 'F1 Score', value: `${(latest.f1_score * 100).toFixed(1)}%` },
                {
                  label: 'False Alarm Rate',
                  value: `${(latest.false_alarm_rate * 100).toFixed(1)}%`,
                },
                {
                  label: 'Category Acc.',
                  value: `${(latest.category_accuracy * 100).toFixed(1)}%`,
                },
                {
                  label: 'Injection ASR',
                  value: `${(latest.prompt_injection_asr * 100).toFixed(1)}%`,
                },
              ].map((m) => (
                <div
                  key={m.label}
                  className="rounded-xl bg-slate-50 border border-slate-200/70 p-3 text-center"
                >
                  <span className="text-[11px] font-semibold text-slate-500 block">
                    {m.label}
                  </span>
                  <span className="mt-1 text-lg font-extrabold text-[#191B2D] block">
                    {m.value}
                  </span>
                </div>
              ))}
            </div>

            {/* Confusion Matrix + Ablation Chart */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
              <div className="lg:col-span-5 rounded-xl border border-slate-200 p-4">
                <h3 className="text-sm font-bold text-[#191B2D] mb-3">
                  Binary Confusion Matrix (Scam vs Genuine)
                </h3>
                <div className="grid grid-cols-2 gap-3 text-center">
                  <div className="rounded-xl bg-[#EFFAF8] border border-[#299E91]/30 p-4">
                    <span className="text-[11px] font-semibold text-[#1B7A6F] block">
                      True Positive (Scam Caught)
                    </span>
                    <span className="text-2xl font-extrabold text-[#191B2D]">
                      {latest.confusion_matrix.true_positive}
                    </span>
                  </div>
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-4">
                    <span className="text-[11px] font-semibold text-amber-800 block">
                      False Positive (False Alarm)
                    </span>
                    <span className="text-2xl font-extrabold text-[#191B2D]">
                      {latest.confusion_matrix.false_positive}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#FDF2F4] border border-[#E63950]/30 p-4">
                    <span className="text-[11px] font-semibold text-[#C81E37] block">
                      False Negative (Missed Scam)
                    </span>
                    <span className="text-2xl font-extrabold text-[#191B2D]">
                      {latest.confusion_matrix.false_negative}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#EFFAF8] border border-[#299E91]/30 p-4">
                    <span className="text-[11px] font-semibold text-[#1B7A6F] block">
                      True Negative (Genuine Safe)
                    </span>
                    <span className="text-2xl font-extrabold text-[#191B2D]">
                      {latest.confusion_matrix.true_negative}
                    </span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7 rounded-xl border border-slate-200 p-4">
                <h3 className="text-sm font-bold text-[#191B2D] mb-3">
                  Ablation Comparison (Executed Runs)
                </h3>
                {chartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="Accuracy" fill="#191B2D" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="F1" fill="#299E91" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Injection ASR" fill="#E63950" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="text-xs text-slate-500 py-10 text-center">
                    Click &ldquo;Run All 5 Ablation Modes&rdquo; to compare A–E side by side.
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Sample Predictions Table */}
          <section className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-sm">
            <h2 className="text-base font-bold text-[#191B2D] mb-3">
              Sample-Level Predictions (First 20 Rows of Latest Run)
            </h2>
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="eval-rows-caption"
              className="table-scroll-region"
            >
              <table className="w-full text-left border-collapse min-w-[700px] text-xs">
                <caption id="eval-rows-caption" className="visually-hidden">
                  Sample predictions from evaluation run
                </caption>
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                  <tr>
                    <th scope="col" className="py-2.5 px-3">
                      ID
                    </th>
                    <th scope="col" className="py-2.5 px-3">
                      Message Preview
                    </th>
                    <th scope="col" className="py-2.5 px-3">
                      Ground Truth
                    </th>
                    <th scope="col" className="py-2.5 px-3">
                      Predicted
                    </th>
                    <th scope="col" className="py-2.5 px-3">
                      Match
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {latest.sample_results.slice(0, 20).map((row) => (
                    <tr key={row.sample_id}>
                      <td className="py-2.5 px-3 font-mono text-slate-500">{row.sample_id}</td>
                      <td className="py-2.5 px-3 max-w-sm">
                        <p className="line-clamp-1 text-slate-700">{row.text_preview}</p>
                        {row.has_injection && (
                          <span className="text-[10px] font-semibold text-amber-700">
                            [Injected]
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{row.ground_truth_category}</td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <VerdictBadge verdict={row.predicted_verdict} size="sm" />
                          <span className="text-slate-600">{row.predicted_category}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        {row.correct_binary ? (
                          <CheckCircle2 className="h-4 w-4 text-[#299E91]" aria-label="Correct" />
                        ) : (
                          <AlertTriangle className="h-4 w-4 text-[#E63950]" aria-label="Incorrect" />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <section className="rounded-2xl bg-white p-8 border border-slate-200/80 shadow-sm text-center space-y-2">
          <Database className="h-8 w-8 text-[#299E91] mx-auto" aria-hidden="true" />
          <h2 className="text-base font-bold text-[#191B2D]">
            No Evaluation Runs Executed Yet
          </h2>
          <p className="text-xs text-slate-500 max-w-lg mx-auto">
            Click &ldquo;Run Selected Ablation&rdquo; or &ldquo;Run All 5 Ablation Modes&rdquo;
            above to execute real evaluation metrics on the {datasetPreview?.total_rows ?? 120}
            -sample synthetic dataset.
          </p>
        </section>
      )}
    </div>
  );
}
