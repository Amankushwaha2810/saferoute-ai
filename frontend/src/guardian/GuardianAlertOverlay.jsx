import { AlertTriangle, CheckCircle2, Clock, ExternalLink, MessageSquare, PhoneCall, ShieldAlert, Siren } from 'lucide-react';
import { useGuardian } from './GuardianContext';
import { GUARDIAN_STAGE } from './guardianMachine';

export default function GuardianAlertOverlay() {
  const { state, config, nowMs, extendGuardian, markSafe } = useGuardian();

  const isReminderOrGrace =
    state.stage === GUARDIAN_STAGE.REMINDER || state.stage === GUARDIAN_STAGE.GRACE;
  const isAlertSent = state.stage === GUARDIAN_STAGE.ALERT_SENT;

  if (!isReminderOrGrace && !isAlertSent) return null;

  const graceRemainingSec = state.graceDeadlineMs
    ? Math.max(0, Math.ceil((state.graceDeadlineMs - nowMs) / 1000))
    : 0;

  const latestAlertLogs = (state.alertLogs || []).filter((l) => l.type === 'ALERT');

  return (
    <div className="fixed inset-0 z-[1500] flex items-center justify-center bg-navy-950/95 p-4 backdrop-blur-md">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-red-500/50 bg-navy-900 p-6 shadow-danger sm:p-8">
        {isReminderOrGrace ? (
          <div className="space-y-5 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-500/20 text-amber-400">
              <AlertTriangle className="h-8 w-8 animate-bounce" />
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-amber-300">
                {state.riskReason
                  ? `Automatic Risk Detected: ${state.riskReason}`
                  : state.stage === GUARDIAN_STAGE.GRACE
                  ? 'Auto-Alert Countdown'
                  : 'Guardian Time Exceeded'}
              </p>
              <h2 className="mt-1 text-2xl font-extrabold text-white">Have you arrived safely?</h2>
              <p className="mt-2 text-sm text-slate-300">
                Automatically sending alert to{' '}
                <strong className="text-white">
                  {state.contacts?.map((c) => `${c.name}${c.phone ? ` (${c.phone})` : ''}`).join(', ') || 'your relative'}
                </strong>{' '}
                in:
              </p>
              <p className="mt-2 font-mono text-4xl font-black text-red-400">
                {Math.floor(graceRemainingSec / 60)}:{String(graceRemainingSec % 60).padStart(2, '0')}
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={markSafe}
                className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-bold text-navy-950 hover:bg-emerald-400"
              >
                <CheckCircle2 className="h-5 w-5" />
                I&apos;m Safe
              </button>
              <button
                type="button"
                onClick={() => extendGuardian(10)}
                className="flex items-center justify-center gap-2 rounded-2xl border border-cyan-500/50 bg-cyan-500/15 py-3.5 text-sm font-bold text-cyan-200 hover:bg-cyan-500/25"
              >
                <Clock className="h-5 w-5" />
                +10 min
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-red-500/20 text-red-400">
                <Siren className="h-6 w-6 animate-pulse" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-red-400">
                  Guardian Escalation Triggered
                </p>
                <h2 className="text-xl font-extrabold text-white">
                  Alert sent to {state.contacts?.length || 1} contact(s)
                </h2>
              </div>
            </div>

            <p className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
              Location sharing remains active until you confirm you are safe.
            </p>

            {/* Dispatched Relative Receipts & 1-Tap Device SMS / WhatsApp */}
            {latestAlertLogs.length > 0 && (
              <div className="space-y-2">
                {latestAlertLogs.map((l) => {
                  const rawDigits = String(l.recipientPhone || '').replace(/\D/g, '');
                  const waDigits = rawDigits.length === 10 ? `91${rawDigits}` : rawDigits;
                  return (
                    <div
                      key={l.id}
                      className="rounded-2xl border border-slate-800 bg-navy-950 p-3 text-xs space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-white">
                          {l.recipientName} ({l.recipientPhone})
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            l.status === 'SMS_SENT'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {l.status} • {l.provider}
                        </span>
                      </div>
                      <p className="text-[11px] leading-relaxed text-slate-300">{l.message}</p>
                      {l.status !== 'SMS_SENT' && (
                        <p className="text-[10px] text-amber-300/90">
                          Note: No live SMS gateway key (Fast2SMS / Twilio) is configured in backend/.env, so this alert was logged locally instead of sent over a mobile carrier. Use Phone SMS or WhatsApp below to send immediately:
                        </p>
                      )}
                      {rawDigits.length >= 7 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          <a
                            href={`sms:${l.recipientPhone}?body=${encodeURIComponent(l.message)}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold text-cyan-200"
                          >
                            <MessageSquare className="h-3 w-3" /> Send via Phone SMS
                          </a>
                          <a
                            href={`https://wa.me/${waDigits}?text=${encodeURIComponent(l.message)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200"
                          >
                            WhatsApp Relative <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <a
                href={`tel:${config.emergencyNumber || '112'}`}
                className="flex items-center justify-center gap-2 rounded-2xl bg-red-600 py-3 text-sm font-bold text-white hover:bg-red-500"
              >
                <PhoneCall className="h-4 w-4" />
                Call Emergency ({config.emergencyNumber || '112'})
              </a>
              <button
                type="button"
                onClick={markSafe}
                className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3 text-sm font-bold text-navy-950 hover:bg-emerald-400"
              >
                <CheckCircle2 className="h-4 w-4" />
                I&apos;m safe now
              </button>
            </div>

            {/* Timeline */}
            <div className="space-y-2 rounded-2xl border border-slate-800 bg-navy-950 p-3.5 text-xs">
              <p className="flex items-center gap-1.5 font-bold text-slate-200">
                <ShieldAlert className="h-4 w-4 text-cyan-400" /> Escalation Timeline
              </p>
              <div className="max-h-32 space-y-1 overflow-y-auto text-[11px] text-slate-400">
                {(state.timeline || []).map((t) => (
                  <p key={t.id}>
                    {new Date(t.timestamp).toLocaleTimeString()} — {t.event}
                  </p>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
