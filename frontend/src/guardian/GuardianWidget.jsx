import { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  FastForward,
  Flag,
  MessageSquare,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useGuardian } from './GuardianContext';
import { GUARDIAN_STAGE } from './guardianMachine';

function formatCountdown(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function GuardianWidget() {
  const {
    state,
    config,
    nowMs,
    markSafe,
    extendGuardian,
    arriveAtDestination,
    lastArrivalReceipt,
    clearArrivalReceipt,
    skipToDemoDeadline,
  } = useGuardian();
  const [showTimeline, setShowTimeline] = useState(false);

  if (state.stage === GUARDIAN_STAGE.IDLE && lastArrivalReceipt) {
    return (
      <div className="rounded-2xl border border-emerald-500/50 bg-emerald-500/10 p-4 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Arrived at {lastArrivalReceipt.destination} — SMS Sent Automatically</span>
          </div>
          <button
            type="button"
            onClick={clearArrivalReceipt}
            className="rounded p-0.5 text-slate-400 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        {lastArrivalReceipt.logs?.map((l) => {
          const rawDigits = String(l.recipientPhone || '').replace(/\D/g, '');
          const waDigits = rawDigits.length === 10 ? `91${rawDigits}` : rawDigits;
          return (
            <div key={l.id} className="rounded-xl bg-navy-950/80 p-2.5 text-[11px] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <strong className="text-white">
                  {l.recipientName} ({l.recipientPhone})
                </strong>
                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                  {l.status}
                </span>
              </div>
              <p className="text-slate-300">{l.message}</p>
              {rawDigits.length >= 7 && (
                <div className="flex gap-2 pt-0.5">
                  <a
                    href={`sms:${l.recipientPhone}?body=${encodeURIComponent(l.message)}`}
                    className="inline-flex items-center gap-1 text-cyan-300 hover:underline"
                  >
                    <MessageSquare className="h-3 w-3" /> Phone SMS
                  </a>
                  <a
                    href={`https://wa.me/${waDigits}?text=${encodeURIComponent(l.message)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-emerald-300 hover:underline"
                  >
                    WhatsApp <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  if (state.stage === GUARDIAN_STAGE.IDLE) return null;

  const totalMs = Math.max(1000, (state.deadlineMs || nowMs) - (state.startedAtMs || nowMs));
  const remainingMs = Math.max(0, (state.deadlineMs || nowMs) - nowMs);
  const pct = Math.max(0, Math.min(1, remainingMs / totalMs));

  let ringColor = '#10b981';
  let statusTone = 'text-emerald-300';
  if (state.stage === GUARDIAN_STAGE.ALERT_SENT || remainingMs <= 60_000) {
    ringColor = '#ef4444';
    statusTone = 'text-red-300';
  } else if (pct <= 0.35 || remainingMs <= 180_000) {
    ringColor = '#f59e0b';
    statusTone = 'text-amber-300';
  }

  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - pct);

  const contactNames =
    state.contacts?.length > 0
      ? state.contacts.map((c) => `${c.name}${c.phone ? ` (${c.phone})` : ''}`).join(', ')
      : 'Emergency Fallback';

  return (
    <div className="rounded-2xl border border-emerald-500/40 bg-navy-900/95 p-4 shadow-glow space-y-3">
      <div className="flex items-center gap-3.5">
        <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
          <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80">
            <circle cx="40" cy="40" r={radius} stroke="#1e293b" strokeWidth="6" fill="none" />
            <circle
              cx="40"
              cy="40"
              r={radius}
              stroke={ringColor}
              strokeWidth="6"
              fill="none"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-500"
            />
          </svg>
          <span className={`absolute font-mono text-xs font-bold ${statusTone}`}>
            {state.stage === GUARDIAN_STAGE.ALERT_SENT ? 'ALERT' : formatCountdown(remainingMs)}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span className="truncate">Guardian Mode ON</span>
          </div>
          <p className="mt-0.5 truncate text-xs text-slate-300">
            Auto-SMS to <strong className="text-white">{contactNames}</strong>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Stage: <span className="font-semibold text-cyan-300">{state.stage}</span>
            {state.destination?.name ? ` • To: ${state.destination.name}` : ''}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={markSafe}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2.5 text-xs font-bold text-navy-950 transition hover:bg-emerald-400"
        >
          <CheckCircle2 className="h-4 w-4" />
          I&apos;m Safe / I&apos;ve Arrived
        </button>
        <button
          type="button"
          onClick={() => extendGuardian(10)}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-navy-950 px-3 py-2.5 text-xs font-semibold text-cyan-300 transition hover:border-cyan-400"
        >
          <Clock className="h-3.5 w-3.5" />
          Extend time (+10 min)
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2.5">
        <button
          type="button"
          onClick={() => setShowTimeline((s) => !s)}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-cyan-300"
        >
          {showTimeline ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          Timeline ({state.timeline?.length || 0})
        </button>

        {config.demoMode && state.stage === GUARDIAN_STAGE.ACTIVE && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={arriveAtDestination}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
            >
              <Flag className="h-3 w-3" />
              Demo: arrived
            </button>
            <button
              type="button"
              onClick={skipToDemoDeadline}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20"
            >
              <FastForward className="h-3 w-3" />
              Demo: skip
            </button>
          </div>
        )}
      </div>

      {showTimeline && (
        <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-xl bg-navy-950/80 p-2.5 text-[11px]">
          {(state.timeline || []).map((item) => (
            <div key={item.id} className="flex items-start justify-between gap-2 text-slate-300">
              <span>• {item.event}</span>
              <span className="shrink-0 font-mono text-[10px] text-slate-500">
                {new Date(item.timestamp).toLocaleTimeString()}
              </span>
            </div>
          ))}
          {state.alertLogs?.length > 0 && (
            <div className="mt-2 border-t border-slate-800 pt-2">
              <p className="font-semibold text-amber-300">SMS Alert Log:</p>
              {state.alertLogs.map((log) => (
                <p key={log.id} className="mt-1 text-[10px] text-slate-400">
                  [{log.status}] → {log.recipientName} ({log.recipientPhone}): {log.message}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
