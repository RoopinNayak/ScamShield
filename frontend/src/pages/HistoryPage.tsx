import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Lock, Search, Trash2 } from 'lucide-react';
import { deleteHistoryRecord, fetchHistory } from '../services/api';
import type { HistoryItemSummary } from '../types/scamshield';
import { VerdictBadge } from '../components/VerdictBadge';
import { ConfirmDialog } from '../components/ConfirmDialog';

const VERDICT_FILTERS = ['ALL', 'SCAM', 'LIKELY SCAM', 'SUSPICIOUS', 'SAFE'];

export function HistoryPage() {
  const [items, setItems] = useState<HistoryItemSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [verdictFilter, setVerdictFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  async function loadHistory(q = search, v = verdictFilter) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchHistory({ search: q, verdict: v, limit: 100 });
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load history.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadHistory('', 'ALL');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    loadHistory(search, verdictFilter);
  }

  function handleFilterClick(verdict: string) {
    setVerdictFilter(verdict);
    loadHistory(search, verdict);
  }

  async function confirmDelete() {
    if (!pendingDeleteId) return;
    const idToRemove = pendingDeleteId;
    setPendingDeleteId(null);
    try {
      await deleteHistoryRecord(idToRemove);
      setItems((prev) => prev.filter((item) => item.id !== idToRemove));
      setTotal((t) => Math.max(0, t - 1));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete record.');
    }
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#191B2D]">Analysis History</h1>
          <p className="text-sm text-slate-600 mt-1">
            Browse, search, inspect, or delete past message analyses stored in local SQLite.
          </p>
        </div>
        <Link
          to="/analyze"
          className="inline-flex items-center justify-center rounded-xl bg-[#191B2D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#23263F] self-start"
        >
          + New Analysis
        </Link>
      </div>

      {/* Privacy Notice */}
      <div className="rounded-xl bg-white border border-slate-200 px-4 py-3 flex items-start gap-2.5 text-xs text-slate-600">
        <Lock className="h-4 w-4 text-[#299E91] shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          <strong>Privacy Notice:</strong> History previews automatically mask 12–16 digit
          Aadhaar/card numbers. API keys and credentials are never stored in the database.
        </span>
      </div>

      {/* Search & Verdict Filters */}
      <section className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-sm space-y-4">
        <search>
          <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1 relative">
              <label htmlFor="history-search" className="visually-hidden">
                Search analyzed messages, categories, or languages
              </label>
              <Search
                className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="history-search"
                type="search"
                name="q"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by message text, category, or language…"
                className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2.5 text-sm text-[#191B2D]"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-[#299E91] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#22857a]"
            >
              Search
            </button>
          </form>
        </search>

        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by verdict">
          {VERDICT_FILTERS.map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={verdictFilter === v}
              onClick={() => handleFilterClick(v)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors ${
                verdictFilter === v
                  ? 'bg-[#191B2D] text-white border-[#191B2D]'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {v === 'ALL' ? `All (${total})` : v}
            </button>
          ))}
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-[#FDF2F4] border border-[#E63950]/30 p-4 text-sm text-[#C81E37]"
        >
          {error}
        </div>
      )}

      {/* Responsive Semantic Data Table */}
      <section className="rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
        {loading ? (
          <p className="p-8 text-center text-sm text-slate-500">Loading history records…</p>
        ) : items.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-base font-bold text-[#191B2D]">No matching analysis records</p>
            <p className="text-sm text-slate-500">
              Try clearing your filters or analyze a new SMS/WhatsApp message.
            </p>
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="history-table-caption"
            className="table-scroll-region"
          >
            <table className="w-full text-left border-collapse min-w-[720px]">
              <caption id="history-table-caption" className="visually-hidden">
                Analyzed message history records
              </caption>
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th scope="col" className="py-3.5 px-4">
                    Message Preview
                  </th>
                  <th scope="col" className="py-3.5 px-4">
                    Verdict
                  </th>
                  <th scope="col" className="py-3.5 px-4">
                    Category
                  </th>
                  <th scope="col" className="py-3.5 px-4">
                    Risk / Conf.
                  </th>
                  <th scope="col" className="py-3.5 px-4">
                    Language
                  </th>
                  <th scope="col" className="py-3.5 px-4">
                    Date
                  </th>
                  <th scope="col" className="py-3.5 px-4 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {items.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4 max-w-xs">
                      <p className="text-slate-800 line-clamp-2 text-xs leading-relaxed">
                        {row.message_preview}
                      </p>
                      <div className="mt-1 flex gap-1.5">
                        {row.is_demo && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            DEMO
                          </span>
                        )}
                        {row.prompt_injection_detected && (
                          <span className="rounded bg-[#191B2D] px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                            Injection Blocked
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <VerdictBadge verdict={row.verdict} size="sm" />
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold text-slate-700">
                      {row.category}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                      <span className="font-bold text-[#191B2D]">{row.risk_score}/100</span>
                      <span className="block text-slate-400">{row.confidence}% conf.</span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-600">
                      {row.language}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-500">
                      {new Date(row.created_at).toLocaleDateString()}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-2">
                        <Link
                          to={`/results/${row.id}`}
                          aria-label={`View analysis ${row.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#191B2D] hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>View</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(row.id)}
                          aria-label={`Delete analysis ${row.id}`}
                          className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:text-[#E63950] hover:border-[#E63950]/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(pendingDeleteId)}
        title="Delete analysis record?"
        description="This permanently removes the selected analysis record from your local SQLite history."
        confirmLabel="Delete Record"
        onCancel={() => setPendingDeleteId(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
