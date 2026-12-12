import { ShieldCheck } from 'lucide-react';
import { useGuardian } from './GuardianContext';

export default function GuardianSettingsCard() {
  const { config, updateConfig } = useGuardian();

  return (
    <div className="rounded-3xl border border-slate-800 bg-navy-900/90 p-6 space-y-4">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-emerald-400" />
        <h2 className="text-base font-bold text-white">Guardian Mode Settings</h2>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase text-slate-400">
            Emergency Number
          </label>
          <input
            type="text"
            value={config.emergencyNumber}
            onChange={(e) => updateConfig({ emergencyNumber: e.target.value })}
            className="w-full rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 font-mono text-xs text-white"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase text-slate-400">
            Grace Period (sec)
          </label>
          <input
            type="number"
            min={0}
            max={300}
            value={config.graceSeconds ?? 0}
            onChange={(e) => updateConfig({ graceSeconds: Math.max(0, Number(e.target.value) || 0) })}
            className="w-full rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 font-mono text-xs text-white"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase text-slate-400">
            ETA Buffer (min)
          </label>
          <input
            type="number"
            min={0}
            max={60}
            value={config.bufferMinutes}
            onChange={(e) => updateConfig({ bufferMinutes: Math.max(0, Number(e.target.value) || 10) })}
            className="w-full rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 font-mono text-xs text-white"
          />
        </div>
      </div>

      <label className="flex items-center gap-2 text-xs text-slate-300">
        <input
          type="checkbox"
          checked={Boolean(config.demoMode)}
          onChange={(e) => updateConfig({ demoMode: e.target.checked })}
          className="rounded border-slate-600 bg-navy-950 text-cyan-500"
        />
        Show &ldquo;Demo: skip to deadline&rdquo; quick-test control while Guardian Mode is active
      </label>
    </div>
  );
}
