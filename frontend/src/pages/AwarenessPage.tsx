import { AlertTriangle, BookOpen, PhoneCall, ShieldAlert, ShieldCheck } from 'lucide-react';
import { SCAM_AWARENESS_GUIDES } from '../data/samplesAndAwareness';

export function AwarenessPage() {
  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="rounded-2xl bg-[#191B2D] text-white p-6 sm:p-8 border border-white/10">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#6EE7D8] uppercase tracking-wider">
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          <span>Citizen Cyber Safety Guide</span>
        </div>
        <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold">
          Scam Awareness &amp; Safety Tips
        </h1>
        <p className="mt-2 text-sm text-slate-300 max-w-3xl leading-relaxed">
          Learn how the 10 major Indian SMS and WhatsApp scam patterns operate, spot red flags early,
          and verify urgent claims before transferring money or sharing credentials.
        </p>
      </div>

      {/* Emergency Helplines */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-[#FDF2F4] border border-[#E63950]/30 p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-[#C81E37]">
            <PhoneCall className="h-4 w-4" aria-hidden="true" />
            <span>National Cyber Crime Helpline</span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#191B2D]">Dial 1930</p>
          <p className="mt-1 text-xs text-slate-600">
            Call immediately within the golden hour if money has been debited fraudulently.
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-[#191B2D]">
            <ShieldAlert className="h-4 w-4 text-[#E63950]" aria-hidden="true" />
            <span>Official Reporting Portal</span>
          </div>
          <p className="mt-2 text-lg font-extrabold text-[#191B2D]">cybercrime.gov.in</p>
          <p className="mt-1 text-xs text-slate-600">
            File online complaints with screenshots, transaction UTR numbers, and sender IDs.
          </p>
        </div>

        <div className="rounded-2xl bg-[#EFFAF8] border border-[#299E91]/30 p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-[#1B7A6F]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>Suspected Fraud Communication</span>
          </div>
          <p className="mt-2 text-lg font-extrabold text-[#191B2D]">Sanchar Saathi (Chakshu)</p>
          <p className="mt-1 text-xs text-slate-600">
            Report spam/phishing SMS, calls, and WhatsApp numbers at sancharsaathi.gov.in.
          </p>
        </div>
      </section>

      {/* 10 Scam Categories Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {SCAM_AWARENESS_GUIDES.map((guide) => (
          <article
            key={guide.category}
            className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-sm flex flex-col justify-between space-y-4"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-[#191B2D]">{guide.category}</h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    guide.severity === 'Critical'
                      ? 'bg-[#FDF2F4] text-[#C81E37]'
                      : guide.severity === 'High'
                        ? 'bg-orange-50 text-orange-800'
                        : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  {guide.severity} Risk
                </span>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">{guide.howItWorks}</p>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  Typical Pattern
                </span>
                <p className="text-xs text-slate-700 italic">&ldquo;{guide.example}&rdquo;</p>
              </div>

              <ul className="space-y-1.5 text-xs text-slate-700">
                {guide.redFlags.map((flag) => (
                  <li key={flag} className="flex items-start gap-2">
                    <AlertTriangle
                      className="h-3.5 w-3.5 text-[#E63950] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>{flag}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl bg-[#EFFAF8] border border-[#299E91]/30 p-3 text-xs text-[#1B7A6F] font-semibold">
              Golden Rule: {guide.goldenRule}
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
