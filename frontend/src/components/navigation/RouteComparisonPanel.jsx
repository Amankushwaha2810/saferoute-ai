import { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  ChevronDown,
  ChevronUp,
  Clock,
  Info,
  Lightbulb,
  MapPin,
  Navigation,
  Route,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import SafetyBadge from '../common/SafetyBadge';
import { formatDistance, formatDuration } from '../../lib/geo';

const PREFERENCES = [
  { id: 'Safety First', desc: 'Prioritizes stronger safety indicators' },
  { id: 'Balanced', desc: 'Balances safety, time & distance' },
  { id: 'Time Saving', desc: 'Fastest route with hazard alerts' },
];

export default function RouteComparisonPanel({
  routes = [],
  preference,
  onChangePreference,
  selectedRouteIndex,
  onSelectRoute,
  onStartNavigation,
  osmNote,
}) {
  const [expandedIdx, setExpandedIdx] = useState(null);

  if (!routes.length) return null;

  const selectedRoute = routes.find((r) => r.index === selectedRouteIndex) || routes[0];
  const rc = selectedRoute?.safety?.roadConditions;
  const corridorProblems = selectedRoute?.safety?.corridorReports || [];

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-800 bg-navy-900/90 p-3.5">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Routing Preference
        </p>
        <div className="grid grid-cols-3 gap-1.5">
          {PREFERENCES.map((p) => {
            const active = preference === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onChangePreference(p.id)}
                className={`rounded-xl border px-2.5 py-2 text-left transition ${
                  active
                    ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-800 bg-navy-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <p className="text-xs font-semibold">{p.id}</p>
                <p className="mt-0.5 hidden text-[10px] leading-tight text-slate-400 sm:block">
                  {p.desc}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dynamic Selected Route Road Conditions & Problems Card */}
      {selectedRoute && (
        <div className="rounded-2xl border border-cyan-500/30 bg-navy-900/95 p-3.5 space-y-2.5 transition-all">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-cyan-300">
              Selected Route Conditions: {selectedRoute.primaryLabel}
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              {formatDistance(selectedRoute.distance)} • {formatDuration(selectedRoute.duration)}
            </span>
          </div>

          {rc && (
            <div className="rounded-xl border border-slate-800 bg-navy-950/80 p-2.5 text-xs space-y-1">
              <p className="font-semibold text-white">{rc.conditionLabel}</p>
              {rc.keyStreets?.length > 0 && (
                <p className="text-[11px] text-slate-300">
                  <span className="text-slate-400">Streets:</span> {rc.keyStreets.join(' → ')}
                </p>
              )}
              <p className="text-[11px] text-slate-400">
                {rc.arterialSharePct}% named roads • {rc.intersectionCount} intersections
                {rc.tunnelCount > 0 ? ` • ${rc.tunnelCount} underpass/tunnel(s)` : ''}
              </p>
            </div>
          )}

          <div className="rounded-xl border border-slate-800 bg-navy-950/80 p-2.5 text-xs space-y-1.5">
            <p className="font-semibold text-slate-200">
              Reported Problems Along This Route ({corridorProblems.length})
            </p>
            {corridorProblems.length === 0 ? (
              <p className="text-[11px] text-emerald-300/90">
                No community problems reported within 280m of this corridor.
              </p>
            ) : (
              <div className="max-h-28 space-y-1.5 overflow-y-auto pr-1">
                {corridorProblems.map((prob) => (
                  <div
                    key={prob.id}
                    className="flex items-start justify-between gap-2 rounded-lg border border-slate-800/80 bg-navy-900 px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-amber-300">
                        {prob.category} ({prob.severity})
                      </p>
                      <p className="truncate text-slate-300">{prob.title || prob.description}</p>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-slate-400 flex items-center gap-0.5">
                      <MapPin className="h-2.5 w-2.5" />
                      {prob.distanceFromRouteMeters}m
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {osmNote && (
        <div className="flex items-start gap-2 rounded-xl border border-slate-800 bg-navy-900/60 px-3 py-2 text-xs text-slate-400">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" />
          <span>{osmNote}</span>
        </div>
      )}

      <div className="space-y-3">
        {routes.map((route) => {
          const isSelected = route.index === selectedRouteIndex;
          const isExpanded = expandedIdx === route.index;
          const m = route.safety?.metrics || {};
          const rCond = route.safety?.roadConditions;

          return (
            <div
              key={route.index}
              onClick={() => onSelectRoute(route.index)}
              className={`cursor-pointer rounded-2xl border p-4 transition-all ${
                isSelected
                  ? 'border-cyan-400/80 bg-navy-850 shadow-glow'
                  : 'border-slate-800 bg-navy-900/80 hover:border-slate-700'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-white">{route.primaryLabel}</span>
                    {route.isRecommended && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/20 px-2 py-0.5 text-[11px] font-semibold text-cyan-300">
                        <Sparkles className="h-3 w-3" /> Recommended
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-300">
                    <span className="inline-flex items-center gap-1 font-semibold text-white">
                      <Clock className="h-3.5 w-3.5 text-cyan-400" />
                      {formatDuration(route.duration)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Route className="h-3.5 w-3.5 text-slate-400" />
                      {formatDistance(route.distance)}
                    </span>
                  </div>
                </div>

                <SafetyBadge
                  label={route.safety?.safetyLabel || 'Insufficient data'}
                  score={route.safety?.safetyScore}
                  size="sm"
                />
              </div>

              <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                {route.recommendationReason}
              </p>

              {rCond?.keyStreets?.length > 0 && (
                <p className="mt-1.5 truncate text-[11px] text-cyan-300/90">
                  Via: {rCond.keyStreets.slice(0, 3).join(', ')}
                </p>
              )}

              <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl border border-slate-800/80 bg-navy-950/60 p-2.5 text-[11px]">
                <div className="flex items-center gap-1.5 text-slate-300">
                  <Lightbulb className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span className="truncate">
                    {m.osmAvailable && (m.litYesWays > 0 || m.streetLamps > 0)
                      ? `${m.litYesWays} lit / ${m.streetLamps} lamps`
                      : `${rCond?.lightingIssuesCount || 0} dark spot(s)`}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-slate-300">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-400" />
                  <span className="truncate">
                    {m.verifiedReportsCount || 0} verified ({m.unverifiedReportsCount || 0} pending)
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-slate-300">
                  <Building2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span className="truncate">{m.publicFacilitiesCount || 0} facilities</span>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpandedIdx(isExpanded ? null : route.index);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-cyan-300 hover:text-cyan-200"
                >
                  {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  {isExpanded ? 'Hide safety breakdown' : 'View transparent breakdown'}
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectRoute(route.index);
                    onStartNavigation(route);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 px-3 py-1.5 text-xs font-semibold text-navy-950 transition hover:opacity-95"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  Start Navigation
                </button>
              </div>

              {isExpanded && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="mt-3 space-y-2.5 border-t border-slate-800 pt-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>
                      Confidence: <strong className="text-slate-200">{route.safety.confidence}</strong>
                    </span>
                    <span>
                      Assessed: {new Date(route.safety.assessedAt).toLocaleString()}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {route.safety.breakdown?.map((b) => (
                      <div key={b.key} className="rounded-lg bg-navy-950/70 p-2">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-slate-200">
                            {b.label} ({Math.round(b.weight * 100)}%)
                          </span>
                          <span className="font-mono text-cyan-300">
                            {b.score !== null ? `${b.score}/100` : b.status}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-400">{b.summary}</p>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-navy-950/50 p-2 text-[11px] text-slate-400">
                    <p className="font-semibold text-slate-300">Sources &amp; Data Limitations</p>
                    <p className="mt-0.5">Sources: {route.safety.dataSources?.join(', ')}</p>
                    {route.safety.limitations?.length > 0 && (
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-amber-300/90">
                        {route.safety.limitations.map((lim, idx) => (
                          <li key={idx}>{lim}</li>
                        ))}
                      </ul>
                    )}
                    <p className="mt-1 flex items-center gap-1 text-slate-400">
                      <ShieldCheck className="h-3 w-3 text-cyan-400" />
                      Scores reflect comparative indicators only; no route is guaranteed completely safe.
                    </p>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
