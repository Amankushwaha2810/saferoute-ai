import { PhoneIncoming } from 'lucide-react';
import {
  CALLER_PRESETS,
  RINGTONE_OPTIONS,
  VOICE_SCRIPTS,
  inferGenderForCaller,
} from './fakeCallConfig';
import { useFakeCall } from './FakeCallContext';

export default function FakeCallSettingsCard() {
  const { config, updateConfig, selectCallerPreset, setModalOpen } = useFakeCall();
  const activeGender = inferGenderForCaller(config.callerName, config.voiceGender);

  return (
    <div className="rounded-3xl border border-slate-800 bg-navy-900/90 p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <PhoneIncoming className="h-5 w-5 text-cyan-400" />
          <h2 className="text-base font-bold text-white">Fake Call Customization (Hindi AI Voice)</h2>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/25"
        >
          Trigger / Test Fake Call
        </button>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-semibold uppercase text-slate-400">
          Caller Presets (Auto-selects Gender &amp; Hindi Script)
        </label>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {CALLER_PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => selectCallerPreset(p)}
              className={`rounded-lg border px-3 py-1 text-xs font-medium ${
                config.callerName === p
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                  : 'border-slate-700 bg-navy-950 text-slate-400'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={config.callerName}
          onChange={(e) => updateConfig({ callerName: e.target.value, voiceGender: 'auto' })}
          placeholder="Custom caller name"
          className="w-full rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase text-slate-400">Voice Gender</label>
          <select
            value={activeGender}
            onChange={(e) => updateConfig({ voiceGender: e.target.value })}
            className="w-full rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-xs text-white"
          >
            <option value="male">Male (Hindi)</option>
            <option value="female">Female (Hindi)</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase text-slate-400">Ringtone</label>
          <select
            value={config.ringtone}
            onChange={(e) => updateConfig({ ringtone: e.target.value })}
            className="w-full rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-xs text-white"
          >
            {RINGTONE_OPTIONS.map((r) => (
              <option key={r.id} value={r.id}>{r.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase text-slate-400">Hindi Script Preset</label>
          <select
            value={config.scriptPreset}
            onChange={(e) => updateConfig({ scriptPreset: e.target.value })}
            className="w-full rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-xs text-white"
          >
            {Object.keys(VOICE_SCRIPTS).map((k) => (
              <option key={k} value={k}>{k}</option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold uppercase text-slate-400">
          Spoken Hindi AI Script
        </label>
        <textarea
          rows={3}
          value={config.customScript}
          onChange={(e) => updateConfig({ customScript: e.target.value })}
          className="w-full rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-xs text-white"
        />
      </div>

      <label className="flex items-center gap-2 text-xs text-slate-300">
        <input
          type="checkbox"
          checked={config.autoPlayVoiceOnAccept !== false}
          onChange={(e) => updateConfig({ autoPlayVoiceOnAccept: e.target.checked })}
          className="rounded border-slate-600 bg-navy-950 text-cyan-500"
        />
        Automatically start speaking Hindi AI voice when call is accepted
      </label>
    </div>
  );
}
