import { PhoneIncoming, Timer, X } from 'lucide-react';
import {
  CALLER_PRESETS,
  RINGTONE_OPTIONS,
  VOICE_SCRIPTS,
  inferGenderForCaller,
} from './fakeCallConfig';
import { FAKECALL_PHASE, useFakeCall } from './FakeCallContext';

const DELAYS = [
  { label: 'Call now', seconds: 0 },
  { label: 'In 10 s', seconds: 10 },
  { label: 'In 30 s', seconds: 30 },
  { label: 'In 1 min', seconds: 60 },
];

export default function FakeCallTriggerModal() {
  const {
    config,
    updateConfig,
    selectCallerPreset,
    modalOpen,
    setModalOpen,
    phase,
    remainingSec,
    triggerFakeCall,
    cancelScheduled,
  } = useFakeCall();

  if (!modalOpen) return null;

  const activeGender = inferGenderForCaller(config.callerName, config.voiceGender);

  return (
    <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-cyan-500/40 bg-navy-900 p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <PhoneIncoming className="h-5 w-5 text-cyan-400" />
            <h2 className="text-lg font-bold text-white">Fake Call (Hindi AI Voice)</h2>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {phase === FAKECALL_PHASE.SCHEDULED && (
          <div className="flex items-center justify-between rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2.5 text-xs text-cyan-200">
            <span className="inline-flex items-center gap-1.5">
              <Timer className="h-4 w-4 animate-pulse" />
              Call scheduled in <strong className="font-mono">{remainingSec}s</strong>
            </span>
            <button
              type="button"
              onClick={cancelScheduled}
              className="font-semibold text-red-300 hover:text-red-200"
            >
              Cancel
            </button>
          </div>
        )}

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Trigger Incoming Call
          </p>
          <div className="grid grid-cols-2 gap-2">
            {DELAYS.map((d) => (
              <button
                key={d.seconds}
                type="button"
                onClick={() => triggerFakeCall(d.seconds)}
                className={`rounded-xl border py-2.5 text-xs font-bold transition ${
                  d.seconds === 0
                    ? 'border-emerald-500/50 bg-emerald-500 text-navy-950 hover:bg-emerald-400'
                    : 'border-slate-700 bg-navy-950 text-slate-200 hover:border-cyan-400'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3 border-t border-slate-800 pt-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase text-slate-400">
              Caller Preset (Auto-matches Hindi Voice &amp; Gender)
            </label>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {CALLER_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => selectCallerPreset(preset)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                    config.callerName === preset
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                      : 'border-slate-700 bg-navy-950 text-slate-400'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={config.callerName}
              onChange={(e) => updateConfig({ callerName: e.target.value, voiceGender: 'auto' })}
              placeholder="Caller display name"
              className="w-full rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-400">
                AI Voice Gender
              </label>
              <select
                value={activeGender}
                onChange={(e) => updateConfig({ voiceGender: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-navy-950 px-2.5 py-2 text-xs text-white"
              >
                <option value="male">Male (Hindi)</option>
                <option value="female">Female (Hindi)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-400">
                Ringtone
              </label>
              <select
                value={config.ringtone}
                onChange={(e) => updateConfig({ ringtone: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-navy-950 px-2.5 py-2 text-xs text-white"
              >
                {RINGTONE_OPTIONS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-400">
                Hindi Script
              </label>
              <select
                value={config.scriptPreset}
                onChange={(e) => updateConfig({ scriptPreset: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-navy-950 px-2.5 py-2 text-xs text-white"
              >
                {Object.keys(VOICE_SCRIPTS).map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className="text-[11px] text-slate-500">
            Natural Hindi AI voice speaks automatically when you tap <strong>Accept</strong>. Press{' '}
            <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-slate-300">F</kbd> anywhere to trigger immediately.
          </p>
        </div>
      </div>
    </div>
  );
}
