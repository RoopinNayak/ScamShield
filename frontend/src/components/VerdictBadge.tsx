import { AlertTriangle, CheckCircle2, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { Verdict } from '../types/scamshield';

interface VerdictBadgeProps {
  verdict: Verdict;
  size?: 'sm' | 'md' | 'lg';
}

const VERDICT_STYLES: Record<
  Verdict,
  { bg: string; text: string; border: string; Icon: typeof ShieldCheck }
> = {
  SAFE: {
    bg: 'bg-[#EFFAF8]',
    text: 'text-[#1B7A6F]',
    border: 'border-[#299E91]/40',
    Icon: ShieldCheck,
  },
  SUSPICIOUS: {
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-300',
    Icon: AlertTriangle,
  },
  'LIKELY SCAM': {
    bg: 'bg-orange-50',
    text: 'text-orange-800',
    border: 'border-orange-300',
    Icon: ShieldAlert,
  },
  SCAM: {
    bg: 'bg-[#FDF2F4]',
    text: 'text-[#C81E37]',
    border: 'border-[#E63950]/40',
    Icon: ShieldAlert,
  },
};

export function VerdictBadge({ verdict, size = 'md' }: VerdictBadgeProps) {
  const style = VERDICT_STYLES[verdict] ?? VERDICT_STYLES.SUSPICIOUS;
  const Icon = verdict === 'SAFE' ? CheckCircle2 : style.Icon;
  const sizeClass =
    size === 'sm'
      ? 'px-2.5 py-0.5 text-xs gap-1'
      : size === 'lg'
        ? 'px-4 py-1.5 text-sm font-bold gap-2'
        : 'px-3 py-1 text-xs font-semibold gap-1.5';

  return (
    <span
      className={`inline-flex items-center rounded-full border font-semibold tracking-wide ${style.bg} ${style.text} ${style.border} ${sizeClass}`}
    >
      <Icon className={size === 'lg' ? 'h-4 w-4' : 'h-3.5 w-3.5'} aria-hidden="true" />
      <span>{verdict}</span>
    </span>
  );
}
