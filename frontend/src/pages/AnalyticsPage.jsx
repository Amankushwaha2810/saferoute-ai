import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, BarChart3, CheckCircle2, Clock, Compass, Flag } from 'lucide-react';
import LoadingSpinner from '../components/common/LoadingSpinner';
import { apiRequest } from '../lib/api';

const PIE_COLORS = ['#f59e0b', '#22d3ee', '#10b981', '#ef4444'];

export default function AnalyticsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest('/analytics/summary')
      .then((res) => setData(res))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner label="Loading SafeRoute AI analytics..." />;
  if (!data) return null;

  const t = data.totals;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
          <BarChart3 className="h-6 w-6 text-cyan-400" />
          Safety &amp; Navigation Analytics
        </h1>
        <p className="mt-1 text-xs text-slate-400">{data.disclaimer}</p>
      </div>

      {t.sampleReports > 0 && (
        <div className="flex items-start gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <span>
            <strong>Transparency Notice:</strong> Database currently contains <strong>{t.liveReports}</strong> live user-submitted report(s) and <strong>{t.sampleReports}</strong> clearly marked sample demonstration record(s). Sample records are illustrative only and do not represent real-world crime statistics.
          </span>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-800 bg-navy-900/90 p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total Safety Reports</span>
            <Flag className="h-4 w-4 text-cyan-400" />
          </div>
          <p className="mt-2 font-mono text-3xl font-bold text-white">{t.totalReports}</p>
          <p className="mt-1 text-[11px] text-slate-500">{t.liveReports} live • {t.sampleReports} sample</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-navy-900/90 p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Verified Reports</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 font-mono text-3xl font-bold text-emerald-400">{t.verifiedReports}</p>
          <p className="mt-1 text-[11px] text-slate-500">Approved by moderators</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-navy-900/90 p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Pending / Under Review</span>
            <Clock className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 font-mono text-3xl font-bold text-amber-400">
            {t.pendingReports + t.underReviewReports}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">{t.pendingReports} pending • {t.underReviewReports} reviewing</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-navy-900/90 p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Route Searches Performed</span>
            <Compass className="h-4 w-4 text-cyan-400" />
          </div>
          <p className="mt-2 font-mono text-3xl font-bold text-cyan-400">{t.totalRouteSearches}</p>
          <p className="mt-1 text-[11px] text-slate-500">Live OSRM route analyses</p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-800 bg-navy-900/90 p-5 lg:col-span-7">
          <h2 className="text-sm font-bold text-white">Reports by Category</h2>
          <div className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.byCategory} layout="vertical" margin={{ left: 20, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis type="number" allowDecimals={false} stroke="#94a3b8" fontSize={12} />
                <YAxis type="category" dataKey="category" width={175} stroke="#cbd5e1" fontSize={11} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0d1730', borderColor: '#334155', borderRadius: 12 }}
                />
                <Bar dataKey="count" fill="#22d3ee" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-navy-900/90 p-5 lg:col-span-5">
          <h2 className="text-sm font-bold text-white">Moderation Status Breakdown</h2>
          <div className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.byStatus}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={90}
                  paddingAngle={4}
                  label={({ name, value }) => `${name}: ${value}`}
                >
                  {data.byStatus.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ backgroundColor: '#0d1730', borderColor: '#334155', borderRadius: 12 }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Top Areas & Recent Updates */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-navy-900/90 p-5">
          <h2 className="text-sm font-bold text-white">Most Reported Areas</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.topAreas}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="area" stroke="#94a3b8" fontSize={11} />
                <YAxis allowDecimals={false} stroke="#94a3b8" fontSize={12} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0d1730', borderColor: '#334155', borderRadius: 12 }}
                />
                <Bar dataKey="count" name="Total Reports" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                <Bar dataKey="verified_count" name="Verified" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-navy-900/90 p-5">
          <h2 className="text-sm font-bold text-white">Recently Updated Reports</h2>
          <div className="mt-3 space-y-2.5 max-h-64 overflow-y-auto pr-1">
            {data.recentlyUpdated.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-navy-950 px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-white">
                    {r.title || r.category}
                    {r.is_sample && (
                      <span className="ml-2 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                        Sample
                      </span>
                    )}
                  </p>
                  <p className="truncate text-slate-400">
                    {r.location_name || r.area_name || 'Unspecified'} • {new Date(r.updated_at).toLocaleDateString()}
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-slate-700 px-2 py-0.5 text-[10px] font-semibold text-cyan-300">
                  {r.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
