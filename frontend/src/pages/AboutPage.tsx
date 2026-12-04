import { Cpu, Layers, LockKeyhole, Shield, ShieldCheck } from 'lucide-react';

export function AboutPage() {
  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="rounded-2xl bg-[#191B2D] text-white p-6 sm:p-8 border border-white/10">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#6EE7D8] uppercase tracking-wider">
          <Shield className="h-4 w-4" aria-hidden="true" />
          <span>Academic Project Architecture</span>
        </div>
        <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold">
          About ScamShield
        </h1>
        <p className="mt-2 text-sm text-slate-300 leading-relaxed">
          ScamShield is an explainable, multilingual scam message detection platform built entirely
          with structured prompt engineering — requiring zero model fine-tuning or custom GPU
          training.
        </p>
      </div>

      {/* 4-Stage Methodology */}
      <section className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Layers className="h-5 w-5 text-[#299E91]" aria-hidden="true" />
          <h2 className="text-lg font-extrabold text-[#191B2D]">
            Four-Stage Research Methodology
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            {
              stage: 'Stage 0: Sanitise & Wrap',
              desc: 'Treats every message as untrusted data. Removes invisible Unicode smuggling, neutralizes spoofed XML/role delimiters, and wraps content in nonce-tagged <UNTRUSTED_USER_MESSAGE> boundaries.',
            },
            {
              stage: 'Stage 1: Structured Feature Extraction',
              desc: 'Extracts sender identity, URLs, phone numbers, UPI IDs, financial requests, OTP traps, KYC urgency, impersonation, and AI-directed prompt injection attempts into validated JSON.',
            },
            {
              stage: 'Stage 2 & 3: Few-Shot Classification + Self-Consistency',
              desc: 'Executes Cybercrime Analyst role prompting with 11 category few-shot examples three independent times (T > 0) and applies deterministic majority voting (3/3 SCAM, 2/3 LIKELY SCAM, 1/3 SUSPICIOUS, 3/3 SAFE).',
            },
            {
              stage: 'Stage 4: Multilingual Audience Explanation',
              desc: 'Generates simple, jargon-free guidance in English, Hindi, Tamil, Telugu, Kannada, Malayalam, Bengali, or Marathi tailored for elderly and non-technical users.',
            },
          ].map((item) => (
            <div key={item.stage} className="rounded-xl bg-slate-50 border border-slate-200 p-4">
              <h3 className="text-sm font-bold text-[#191B2D]">{item.stage}</h3>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 5-Layer Prompt Injection Defense */}
      <section className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <LockKeyhole className="h-5 w-5 text-[#E63950]" aria-hidden="true" />
          <h2 className="text-lg font-extrabold text-[#191B2D]">
            Five-Layer Prompt Injection Defense
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          {[
            { layer: '1. SANITISE', detail: 'Neutralizes fake structural/XML delimiters.' },
            { layer: '2. DELIMIT', detail: 'Wraps input in nonce-bound untrusted tags.' },
            { layer: '3. HIERARCHY', detail: 'System security rules override message text.' },
            { layer: '4. DETECT', detail: 'Stage 1 explicitly flags AI-directed text.' },
            { layer: '5. TEACH', detail: 'Few-shot examples model adversarial resilience.' },
          ].map((item) => (
            <div
              key={item.layer}
              className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5"
            >
              <span className="text-xs font-extrabold text-[#191B2D] block">{item.layer}</span>
              <p className="mt-1 text-xs text-slate-600">{item.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Threshold Policy & Tech Stack */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#299E91]" aria-hidden="true" />
            <h2 className="text-base font-extrabold text-[#191B2D]">Risk Score Policy (0–100)</h2>
          </div>
          <ul className="space-y-2 text-xs text-slate-700">
            <li>
              <strong className="text-[#1B7A6F]">0–24 (SAFE):</strong> Legitimate messages with
              3/3 unanimous consensus.
            </li>
            <li>
              <strong className="text-amber-700">25–49 (SUSPICIOUS):</strong> Mixed signals or
              partial uncertainty requiring caution.
            </li>
            <li>
              <strong className="text-orange-700">50–79 (LIKELY SCAM):</strong> 2/3 scam votes or
              strong fraud indicators.
            </li>
            <li>
              <strong className="text-[#C81E37]">80–100 (SCAM):</strong> 3/3 scam consensus with
              high-severity fraud traits.
            </li>
          </ul>
          <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
            Disclaimer: Risk scores are AI-generated risk estimates, not mathematically calibrated
            probabilities. ScamShield cannot guarantee detection of every scam.
          </p>
        </section>

        <section className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <Cpu className="h-5 w-5 text-[#191B2D]" aria-hidden="true" />
            <h2 className="text-base font-extrabold text-[#191B2D]">Technology Stack</h2>
          </div>
          <ul className="space-y-1.5 text-xs text-slate-700">
            <li>
              <strong>Frontend:</strong> React 18, TypeScript, Vite, Tailwind CSS, Recharts, Lucide
              Icons
            </li>
            <li>
              <strong>Backend:</strong> Python, FastAPI, Pydantic v2, SQLAlchemy ORM, SQLite
            </li>
            <li>
              <strong>AI Layer:</strong> Configurable LLM provider abstraction (Google Gemini
              primary + OpenAI-compatible + deterministic Demo Mode)
            </li>
            <li>
              <strong>Testing:</strong> Pytest (backend pipeline, security, API) &amp; Vitest
              (frontend UI)
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}
