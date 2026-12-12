import { useEffect, useState } from 'react';
import { Check, Clock, Plus, ShieldCheck, UserPlus, X } from 'lucide-react';
import { useGuardian } from './GuardianContext';
import { useToast } from '../context/ToastContext';

const QUICK_CHIPS = [
  { label: '30 sec', seconds: 30 },
  { label: '1 min', seconds: 60 },
  { label: '5 min', seconds: 300 },
  { label: '10 min', seconds: 600 },
  { label: '20 min', seconds: 1200 },
  { label: '30 min', seconds: 1800 },
];

export default function GuardianSetupModal() {
  const {
    setupOpen,
    setSetupOpen,
    setupContext,
    config,
    availableContacts,
    startGuardian,
  } = useGuardian();
  const { addToast } = useToast();

  const [durationSeconds, setDurationSeconds] = useState(1200);
  const [customMinutes, setCustomMinutes] = useState('20');
  const [graceSec, setGraceSec] = useState(Number(config.graceSeconds ?? 0));
  const [selectedIds, setSelectedIds] = useState([]);
  const [localContacts, setLocalContacts] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('saferoute_guardian_local_contacts') || '[]');
    } catch {
      return [];
    }
  });
  const [quickName, setQuickName] = useState('');
  const [quickPhone, setQuickPhone] = useState('');

  const allContacts = [...availableContacts, ...localContacts];

  useEffect(() => {
    if (!setupOpen) return;
    setGraceSec(Number(config.graceSeconds ?? 0));
    if (setupContext?.estimatedMinutes) {
      const mins = Math.max(5, Math.round(setupContext.estimatedMinutes + Number(config.bufferMinutes || 10)));
      setDurationSeconds(mins * 60);
      setCustomMinutes(String(mins));
    } else {
      setDurationSeconds(1200);
      setCustomMinutes('20');
    }
  }, [setupOpen, setupContext, config.bufferMinutes, config.graceSeconds]);

  useEffect(() => {
    if (!setupOpen) return;
    setSelectedIds(allContacts.map((c) => c.id));
  }, [setupOpen, availableContacts.length, localContacts.length]);

  if (!setupOpen) return null;

  function toggleContact(id) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function persistQuickContact(name, phone) {
    const added = {
      id: `local-${Date.now()}`,
      name: name.trim(),
      phone: phone.trim(),
      source: 'Relative',
    };
    const next = [added, ...localContacts];
    setLocalContacts(next);
    localStorage.setItem('saferoute_guardian_local_contacts', JSON.stringify(next));
    return added;
  }

  function handleAddQuickContact() {
    if (!quickName.trim() || !quickPhone.trim()) {
      addToast('Enter both relative name and mobile number.', 'warning');
      return;
    }
    const added = persistQuickContact(quickName, quickPhone);
    setSelectedIds((prev) => [...prev, added.id]);
    setQuickName('');
    setQuickPhone('');
  }

  function handleStart(e) {
    e.preventDefault();
    let chosen = allContacts.filter((c) => selectedIds.includes(c.id));

    // Automatically include any relative filled in the inputs even if "+" wasn't clicked
    if (quickPhone.trim()) {
      const added = persistQuickContact(quickName.trim() || 'Relative', quickPhone.trim());
      chosen = [added, ...chosen];
      setQuickName('');
      setQuickPhone('');
    }

    if (chosen.length === 0) {
      addToast('Please enter at least one relative mobile number to notify.', 'warning');
      return;
    }

    startGuardian({
      durationSeconds: Math.max(10, Number(durationSeconds) || 1200),
      graceSecondsOverride: graceSec,
      destination: setupContext?.destination || null,
      contacts: chosen,
    });
  }

  const arrivalPreview = new Date(Date.now() + (Number(durationSeconds) || 1200) * 1000).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: durationSeconds < 120 ? '2-digit' : undefined,
  });

  return (
    <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-cyan-500/40 bg-navy-900 p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <h2 className="text-lg font-bold text-white">Turn on Guardian Mode?</h2>
          </div>
          <button
            type="button"
            onClick={() => setSetupOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleStart} className="mt-4 space-y-4">
          {setupContext?.destination?.name && (
            <div className="rounded-xl border border-slate-800 bg-navy-950 px-3 py-2 text-xs text-slate-300">
              Destination: <strong className="text-white">{setupContext.destination.name}</strong>
              {setupContext.estimatedMinutes
                ? ` • ETA ~${Math.round(setupContext.estimatedMinutes)} min + ${config.bufferMinutes} min buffer`
                : ''}
            </div>
          )}

          {/* Relative Phone Number First — Immediately Ready */}
          <div className="space-y-2 rounded-2xl border border-emerald-500/30 bg-navy-950/70 p-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
              Preferable Relative / Contact to Notify ({selectedIds.length + (quickPhone.trim() ? 1 : 0)})
            </p>
            <div className="flex gap-1.5">
              <input
                type="text"
                placeholder="Relative name (e.g. Papa)"
                value={quickName}
                onChange={(e) => setQuickName(e.target.value)}
                className="w-1/2 rounded-xl border border-slate-700 bg-navy-900 px-2.5 py-2 text-xs text-white placeholder-slate-500"
              />
              <input
                type="tel"
                placeholder="Mobile (+91...)"
                value={quickPhone}
                onChange={(e) => setQuickPhone(e.target.value)}
                className="w-1/2 rounded-xl border border-slate-700 bg-navy-900 px-2.5 py-2 text-xs text-white placeholder-slate-500"
              />
              <button
                type="button"
                onClick={handleAddQuickContact}
                title="Save another relative"
                className="rounded-xl border border-slate-700 bg-navy-900 px-2.5 text-cyan-300 hover:border-cyan-400"
              >
                <UserPlus className="h-4 w-4" />
              </button>
            </div>

            {allContacts.length > 0 && (
              <div className="max-h-28 space-y-1.5 overflow-y-auto pt-1">
                {allContacts.map((c) => {
                  const active = selectedIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleContact(c.id)}
                      className={`flex w-full items-center justify-between rounded-xl border px-3 py-1.5 text-left text-xs transition ${
                        active
                          ? 'border-emerald-500/50 bg-emerald-500/10 text-white'
                          : 'border-slate-800 bg-navy-900 text-slate-400'
                      }`}
                    >
                      <span>
                        <strong>{c.name}</strong> {c.phone ? `(${c.phone})` : ''}
                      </span>
                      {active && <Check className="h-3.5 w-3.5 text-emerald-400" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Expected Arrival Timer */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Clock className="h-3.5 w-3.5 text-cyan-400" /> Expected Arrival Timer
              </label>
              <span className="font-mono text-xs text-emerald-300">Check-in by {arrivalPreview}</span>
            </div>

            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
              {QUICK_CHIPS.map((c) => (
                <button
                  key={c.seconds}
                  type="button"
                  onClick={() => {
                    setDurationSeconds(c.seconds);
                    setCustomMinutes(String(c.seconds / 60));
                  }}
                  className={`rounded-xl border py-2 text-xs font-semibold transition ${
                    Number(durationSeconds) === c.seconds
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                      : 'border-slate-700 bg-navy-950 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="mt-2.5 flex items-center gap-2">
              <input
                type="number"
                step="0.5"
                min={0.5}
                max={480}
                value={customMinutes}
                onChange={(e) => {
                  setCustomMinutes(e.target.value);
                  const val = parseFloat(e.target.value);
                  if (Number.isFinite(val) && val > 0) {
                    setDurationSeconds(Math.round(val * 60));
                  }
                }}
                className="w-24 rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 font-mono text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
              <span className="text-xs text-slate-400">minutes (custom)</span>
            </div>
          </div>

          {/* Auto-escalation grace speed */}
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Auto-Alert Speed After Timeout / Risk
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {[
                { label: 'Instant (0s)', val: 0 },
                { label: '15 sec', val: 15 },
                { label: '30 sec', val: 30 },
                { label: '2 min', val: 120 },
              ].map((g) => (
                <button
                  key={g.val}
                  type="button"
                  onClick={() => setGraceSec(g.val)}
                  className={`rounded-xl border py-1.5 text-[11px] font-semibold transition ${
                    graceSec === g.val
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-slate-700 bg-navy-950 text-slate-400'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            If the timer is exceeded, an SMS alert is sent automatically to your contact&apos;s phone number{graceSec === 0 ? ' immediately' : ` after ${graceSec}s`}. If you reach your final destination, an arrival SMS is sent automatically.
          </p>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setSetupOpen(false)}
              className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Not Now
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-5 py-2 text-xs font-bold text-navy-950 shadow-glow hover:opacity-95"
            >
              <Plus className="h-4 w-4" /> Start Guardian Mode
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
