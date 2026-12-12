import { AlertCircle, HelpCircle, ShieldAlert, ShieldCheck } from 'lucide-react';

export default function SafetyBadge({ label, score, size = 'md' }) {
  let cls = 'border-slate-600/50 bg-slate-800/70 text-slate-300';
  let Icon = HelpCircle;

  if (label === 'Higher assessed safety') {
    cls = 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';
    Icon = ShieldCheck;
  } else if (label === 'Moderate assessed safety') {
    cls = 'border-amber-500/40 bg-amber-500/15 text-amber-300';
    Icon = AlertCircle;
  } else if (label === 'Lower assessed safety') {
    cls = 'border-red-500/40 bg-red-500/15 text-red-300';
    Icon = ShieldAlert;
  }

  const sizeCls = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-xs font-semibold';

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border ${cls} ${sizeCls}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{label}</span>
      {score !== null && score !== undefined && (
        <span className="ml-0.5 font-mono font-bold">({score}/100)</span>
      )}
    </span>
  );
}
