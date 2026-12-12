import { AlertTriangle, ArrowRight, CornerUpRight, ExternalLink, Info, Navigation, Square } from 'lucide-react';
import { formatDistance, formatDuration } from '../../lib/geo';

export default function LiveNavigationPanel({
  route,
  progress,
  origin,
  destination,
  mode = 'driving',
  onStop,
}) {
  if (!route) return null;

  const currentStep = route.steps?.[progress.stepIndex] || route.steps?.[0];
  const nextStep = route.steps?.[progress.stepIndex + 1];

  const googleMapsUrl =
    origin?.lat != null && destination?.lat != null
      ? `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${destination.lat},${destination.lng}&travelmode=${mode === 'foot' ? 'walking' : 'driving'}`
      : destination?.lat != null
      ? `https://www.google.com/maps/dir/?api=1&destination=${destination.lat},${destination.lng}&travelmode=${mode === 'foot' ? 'walking' : 'driving'}`
      : null;

  return (
    <div className="space-y-3 rounded-2xl border border-cyan-500/40 bg-navy-900/95 p-4 shadow-glow">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-300">
            <Navigation className="h-4 w-4 animate-pulse" />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
              Live Navigation Active
            </p>
            <p className="text-sm font-bold text-white">{route.primaryLabel}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onStop}
          className="inline-flex items-center gap-1.5 rounded-xl bg-red-600/90 px-3 py-2 text-xs font-semibold text-white transition hover:bg-red-500"
        >
          <Square className="h-3.5 w-3.5 fill-current" />
          Stop Navigation
        </button>
      </div>

      {progress.deviated && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/50 bg-amber-500/15 px-3 py-2 text-xs text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
          <span>
            Off-route by ~{Math.round(progress.deviationMeters)}m. Recalculating route from current GPS...
          </span>
        </div>
      )}

      {currentStep && (
        <div className="rounded-xl border border-slate-700 bg-navy-950 p-3.5">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
              <CornerUpRight className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-base font-bold text-white">{currentStep.instruction}</p>
              <p className="mt-0.5 text-xs text-slate-400">
                Segment length: {formatDistance(currentStep.distance)}
              </p>
            </div>
          </div>
          {nextStep && (
            <div className="mt-2.5 flex items-center gap-1.5 border-t border-slate-800 pt-2 text-xs text-slate-400">
              <ArrowRight className="h-3.5 w-3.5 text-cyan-400" />
              <span>Then: {nextStep.instruction}</span>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-navy-950/80 p-2.5">
          <p className="text-[10px] uppercase tracking-wider text-slate-400">Remaining</p>
          <p className="mt-0.5 font-mono text-sm font-bold text-white">
            {formatDistance(progress.remainingMeters)}
          </p>
        </div>
        <div className="rounded-xl bg-navy-950/80 p-2.5">
          <p className="text-[10px] uppercase tracking-wider text-slate-400">Est. Left</p>
          <p className="mt-0.5 font-mono text-sm font-bold text-cyan-300">
            {formatDuration(progress.remainingSeconds)}
          </p>
        </div>
        <div className="rounded-xl bg-navy-950/80 p-2.5">
          <p className="text-[10px] uppercase tracking-wider text-slate-400">Progress</p>
          <p className="mt-0.5 font-mono text-sm font-bold text-emerald-300">
            {progress.percentComplete}%
          </p>
        </div>
      </div>

      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-500"
          style={{ width: `${progress.percentComplete}%` }}
        />
      </div>

      {googleMapsUrl && (
        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-navy-950 py-2 text-xs font-semibold text-cyan-300 transition hover:border-cyan-400"
        >
          Open Route in Google Maps <ExternalLink className="h-3.5 w-3.5" />
        </a>
      )}

      {route.steps?.length > 1 && (
        <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
          {route.steps.map((s, idx) => (
            <div
              key={idx}
              className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                idx === progress.stepIndex
                  ? 'bg-cyan-500/15 font-semibold text-cyan-200'
                  : idx < progress.stepIndex
                  ? 'text-slate-500 line-through'
                  : 'text-slate-300'
              }`}
            >
              <span className="truncate pr-2">{idx + 1}. {s.instruction}</span>
              <span className="shrink-0 font-mono text-[11px] text-slate-400">
                {formatDistance(s.distance)}
              </span>
            </div>
          ))}
        </div>
      )}

      <p className="flex items-start gap-1.5 text-[11px] text-slate-400">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" />
        Live GPS tracking updates while this browser tab is open and active. Browsers do not support continuous background GPS tracking when minimized or locked.
      </p>
    </div>
  );
}
