import type { Verdict } from '../types/scamshield';

interface RiskGaugeProps {
  score: number;
  verdict: Verdict;
}

function getGaugeColor(verdict: Verdict): string {
  switch (verdict) {
    case 'SAFE':
      return '#299E91';
    case 'SUSPICIOUS':
      return '#D97706';
    case 'LIKELY SCAM':
      return '#EA580C';
    case 'SCAM':
      return '#E63950';
  }
}

export function RiskGauge({ score, verdict }: RiskGaugeProps) {
  const clamped = Math.max(0, Math.min(100, score));
  const radius = 78;
  const circumference = Math.PI * radius; // semicircle arc length
  const strokeDashoffset = circumference - (clamped / 100) * circumference;
  const color = getGaugeColor(verdict);

  return (
    <div className="flex flex-col items-center">
      <div className="relative w-52 h-32 flex items-end justify-center">
        <svg
          viewBox="0 0 200 115"
          className="w-full h-full overflow-visible"
          role="img"
          aria-label={`AI risk score ${clamped} out of 100, verdict ${verdict}`}
        >
          {/* Background track */}
          <path
            d="M 22 100 A 78 78 0 0 1 178 100"
            fill="none"
            stroke="#E5E7EB"
            strokeWidth="16"
            strokeLinecap="round"
          />
          {/* Progress arc */}
          <path
            d="M 22 100 A 78 78 0 0 1 178 100"
            fill="none"
            stroke={color}
            strokeWidth="16"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className="transition-all duration-700 ease-out"
          />
        </svg>
        <div className="absolute bottom-1 flex flex-col items-center">
          <span className="text-4xl font-extrabold tracking-tight text-[#191B2D]">{clamped}</span>
          <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Risk Score / 100
          </span>
        </div>
      </div>
      <div className="mt-2 flex w-48 justify-between text-[11px] font-medium text-slate-400">
        <span>0 Safe</span>
        <span>50</span>
        <span>100 Scam</span>
      </div>
    </div>
  );
}
