import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, Filter, Flag, Globe2, MapPin, Plus, Route, ShieldAlert, TriangleAlert } from 'lucide-react';
import SafetyMap from '../components/map/SafetyMap';
import LocationSearchInput from '../components/map/LocationSearchInput';
import ReportFormModal from '../components/reports/ReportFormModal';
import LoadingSpinner from '../components/common/LoadingSpinner';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const CATEGORIES = [
  'Poor street lighting',
  'Harassment or threatening behaviour',
  'Isolated road',
  'Road obstruction',
  'Suspicious activity',
  'Road damage',
  'Other safety concern',
];

const STATUS_STYLE = {
  Verified: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  'Under Review': 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300',
  Pending: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  Rejected: 'border-red-500/40 bg-red-500/15 text-red-300',
};

function toLocalDateInput(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function loadDraftLocations() {
  try {
    const raw = sessionStorage.getItem('saferoute_workspace_draft_v1');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export default function ReportsPage() {
  const { isAuthenticated } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const initialDraft = useMemo(() => loadDraftLocations(), []);
  const [origin, setOrigin] = useState(initialDraft.origin || null);
  const [destination, setDestination] = useState(initialDraft.destination || null);
  const [scopeMode, setScopeMode] = useState(
    initialDraft.origin || initialDraft.destination ? 'route' : 'all'
  );
  const [radiusKm, setRadiusKm] = useState(5);
  const [corridorRoutes, setCorridorRoutes] = useState([]);
  const [gpsLoading, setGpsLoading] = useState(false);

  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [pickMode, setPickMode] = useState(null); // 'origin' | 'destination' | 'report' | null
  const [pickedCoords, setPickedCoords] = useState(null);

  // Fetch route polyline when both Starting Point & Destination Point are set
  useEffect(() => {
    if (!origin?.lat || !destination?.lat) {
      setCorridorRoutes([]);
      return;
    }
    let cancelled = false;
    apiRequest('/routes/analyze', {
      method: 'POST',
      body: JSON.stringify({
        origin: { name: origin.name || 'Start', lat: origin.lat, lng: origin.lng },
        destination: { name: destination.name || 'Destination', lat: destination.lat, lng: destination.lng },
        mode: 'driving',
        preference: 'Balanced',
        logSearch: false,
      }),
    })
      .then((res) => {
        if (!cancelled) setCorridorRoutes(res.routes?.slice(0, 1) || []);
      })
      .catch(() => {
        if (!cancelled) setCorridorRoutes([]);
      });
    return () => {
      cancelled = true;
    };
  }, [origin, destination]);

  const fetchReports = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (category) params.set('category', category);
      if (status) params.set('status', status);
      if (fromDate) params.set('fromDate', new Date(`${fromDate}T00:00:00`).toISOString());
      if (toDate) params.set('toDate', new Date(`${toDate}T23:59:59.999`).toISOString());

      if (scopeMode === 'route' && (origin?.lat != null || destination?.lat != null)) {
        if (origin?.lat != null) {
          params.set('originLat', String(origin.lat));
          params.set('originLng', String(origin.lng));
        }
        if (destination?.lat != null) {
          params.set('destLat', String(destination.lat));
          params.set('destLng', String(destination.lng));
        }
        params.set('radiusKm', String(radiusKm));
      }

      const res = await apiRequest(`/reports?${params.toString()}`);
      setReports(res.reports || []);
    } catch (err) {
      addToast(err.message || 'Failed to load reports', 'error');
    } finally {
      setLoading(false);
    }
  }, [category, status, fromDate, toDate, scopeMode, origin, destination, radiusKm, addToast]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  function handleUseGpsOrigin() {
    if (!navigator.geolocation) {
      addToast('Browser Geolocation unavailable.', 'error');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        let name = `Current GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
        try {
          const rev = await apiRequest(`/geocode/reverse?lat=${lat}&lng=${lng}`);
          if (rev?.result?.short_name) name = `${rev.result.short_name} (GPS)`;
        } catch {
          // keep fallback
        }
        setOrigin({ name, lat, lng });
        setScopeMode('route');
        setGpsLoading(false);
      },
      (err) => {
        setGpsLoading(false);
        addToast(`GPS unavailable: ${err.message}`, 'warning');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function handleMapClick(lat, lng, activePick) {
    setPickMode(null);
    let label = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    try {
      const rev = await apiRequest(`/geocode/reverse?lat=${lat}&lng=${lng}`);
      if (rev?.result?.short_name) label = rev.result.short_name;
    } catch {
      // keep coords
    }
    if (activePick === 'origin') {
      setOrigin({ name: label, lat, lng });
      setScopeMode('route');
      addToast(`Starting point set to ${label}`, 'info');
    } else if (activePick === 'destination') {
      setDestination({ name: label, lat, lng });
      setScopeMode('route');
      addToast(`Destination point set to ${label}`, 'info');
    } else {
      setPickedCoords({ lat, lng, name: label });
      setModalOpen(true);
    }
  }

  function applyDatePreset(daysBackStart, daysBackEnd = 0) {
    const end = new Date(Date.now() - daysBackEnd * 86400000);
    const start = new Date(Date.now() - daysBackStart * 86400000);
    setFromDate(toLocalDateInput(start));
    setToDate(toLocalDateInput(end));
  }

  async function handleFlag(reportId) {
    if (!isAuthenticated) {
      addToast('Sign in to flag misleading reports.', 'warning');
      navigate('/login');
      return;
    }
    try {
      await apiRequest(`/reports/${reportId}/flag`, { method: 'POST' });
      addToast('Report flagged for moderator review.', 'info');
      fetchReports();
    } catch (err) {
      addToast(err.message || 'Unable to flag report', 'error');
    }
  }

  function handleOpenSubmit(withPick = false) {
    if (!isAuthenticated) {
      addToast('Please sign in to submit a safety report.', 'warning');
      navigate('/login');
      return;
    }
    if (withPick) {
      setPickMode('report');
      addToast('Click anywhere on the map to pin the report location.', 'info');
    } else {
      setPickedCoords(null);
      setModalOpen(true);
    }
  }

  const concernCounts = useMemo(() => {
    const verified = reports.filter((r) => r.status === 'Verified').length;
    const catMap = {};
    for (const r of reports) {
      catMap[r.category] = (catMap[r.category] || 0) + 1;
    }
    return {
      total: reports.length,
      verified,
      pending: reports.length - verified,
      topCategories: Object.entries(catMap).sort((a, b) => b[1] - a[1]).slice(0, 4),
    };
  }, [reports]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Community Safety Reports</h1>
          <p className="text-xs text-slate-400">
            Browse safety concerns across all regions or filter around both your Starting Point and Destination Point by date range.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleOpenSubmit(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/20"
          >
            <MapPin className="h-4 w-4" /> Pin on Map &amp; Report
          </button>
          <button
            type="button"
            onClick={() => handleOpenSubmit(false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-red-500 px-4 py-2 text-xs font-bold text-white shadow-lg hover:opacity-95"
          >
            <Plus className="h-4 w-4" /> Submit Safety Report
          </button>
        </div>
      </div>

      {/* Starting Point & Destination Point Filter (No Hardcoded Region) */}
      <div className="rounded-2xl border border-slate-800 bg-navy-900/90 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-300">
            <Route className="h-4 w-4" /> Location Scope (Starting Point &amp; Destination Point)
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setScopeMode('all')}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                scopeMode === 'all'
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                  : 'border-slate-700 bg-navy-950 text-slate-400'
              }`}
            >
              <Globe2 className="h-3.5 w-3.5" /> All Regions
            </button>
            <button
              type="button"
              onClick={() => setScopeMode('route')}
              disabled={!origin && !destination}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-40 ${
                scopeMode === 'route'
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                  : 'border-slate-700 bg-navy-950 text-slate-400'
              }`}
            >
              <MapPin className="h-3.5 w-3.5" /> Start, Destination &amp; Corridor
            </button>
            {scopeMode === 'route' && (
              <select
                value={radiusKm}
                onChange={(e) => setRadiusKm(Number(e.target.value))}
                className="rounded-xl border border-slate-700 bg-navy-950 px-2.5 py-1.5 text-xs text-white"
              >
                <option value={2}>Within 2 km</option>
                <option value={5}>Within 5 km</option>
                <option value={10}>Within 10 km</option>
                <option value={25}>Within 25 km</option>
              </select>
            )}
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <LocationSearchInput
            label="Starting Point"
            placeholder="Any city, street, or GPS..."
            value={origin}
            onSelect={(val) => {
              setOrigin(val);
              if (val) setScopeMode('route');
            }}
            onUseGps={handleUseGpsOrigin}
            onPickOnMap={() => setPickMode((p) => (p === 'origin' ? null : 'origin'))}
            isPickingOnMap={pickMode === 'origin'}
            gpsLoading={gpsLoading}
            accent="emerald"
          />
          <LocationSearchInput
            label="Destination Point"
            placeholder="Any city, landmark, or click Map..."
            value={destination}
            onSelect={(val) => {
              setDestination(val);
              if (val) setScopeMode('route');
            }}
            onPickOnMap={() => setPickMode((p) => (p === 'destination' ? null : 'destination'))}
            isPickingOnMap={pickMode === 'destination'}
            accent="cyan"
          />
        </div>
      </div>

      {/* Category, Status & Date Range Filters */}
      <div className="rounded-2xl border border-slate-800 bg-navy-900/90 p-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase text-slate-400">
              <Filter className="h-3 w-3" /> Safety Concern
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-xs text-white"
            >
              <option value="">All Safety Concerns</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-400">Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-xs text-white"
            >
              <option value="">All Active Statuses</option>
              <option value="Verified">Verified</option>
              <option value="Under Review">Under Review</option>
              <option value="Pending">Pending</option>
            </select>
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase text-slate-400">
              <Calendar className="h-3 w-3" /> From Date
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-xs text-white"
            />
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase text-slate-400">
              <Calendar className="h-3 w-3" /> To Date
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => {
                setCategory('');
                setStatus('');
                setFromDate('');
                setToDate('');
              }}
              className="w-full rounded-xl border border-slate-700 bg-navy-950 py-2 text-xs font-medium text-slate-300 hover:border-cyan-400 hover:text-white"
            >
              Reset Date &amp; Category
            </button>
          </div>
        </div>

        {/* Quick Date Range Chips */}
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-2.5 text-[11px]">
          <span className="text-slate-400 font-semibold">Quick Date Ranges:</span>
          <button
            type="button"
            onClick={() => {
              setFromDate('');
              setToDate('');
            }}
            className={`rounded-lg border px-2.5 py-1 ${!fromDate && !toDate ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200' : 'border-slate-700 text-slate-300'}`}
          >
            All Dates
          </button>
          <button
            type="button"
            onClick={() => applyDatePreset(3, 0)}
            className="rounded-lg border border-slate-700 px-2.5 py-1 text-slate-300 hover:border-cyan-400"
          >
            Last 3 Days
          </button>
          <button
            type="button"
            onClick={() => applyDatePreset(7, 0)}
            className="rounded-lg border border-slate-700 px-2.5 py-1 text-slate-300 hover:border-cyan-400"
          >
            Last 7 Days
          </button>
          <button
            type="button"
            onClick={() => applyDatePreset(30, 8)}
            className="rounded-lg border border-slate-700 px-2.5 py-1 text-slate-300 hover:border-cyan-400"
          >
            8 – 30 Days Ago
          </button>
          <button
            type="button"
            onClick={() => applyDatePreset(60, 31)}
            className="rounded-lg border border-slate-700 px-2.5 py-1 text-slate-300 hover:border-cyan-400"
          >
            31 – 60 Days Ago
          </button>
        </div>
      </div>

      {/* Live Safety Concerns Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-navy-900/70 px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-bold text-white">
            {concernCounts.total} Safety Concern(s) Found
          </span>
          <span className="text-emerald-300">{concernCounts.verified} Verified</span>
          <span className="text-amber-300">{concernCounts.pending} Pending / Under Review</span>
          {(fromDate || toDate) && (
            <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-cyan-300">
              {fromDate || '...'} → {toDate || '...'}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {concernCounts.topCategories.map(([cat, count]) => (
            <span key={cat} className="rounded-full border border-slate-700 bg-navy-950 px-2.5 py-0.5 text-[11px] text-slate-300">
              {cat}: <strong>{count}</strong>
            </span>
          ))}
        </div>
      </div>

      {/* Map View */}
      <SafetyMap
        origin={origin}
        destination={destination}
        routes={corridorRoutes}
        selectedRouteIndex={corridorRoutes[0]?.index ?? null}
        reports={reports}
        pickMode={pickMode}
        onMapClick={handleMapClick}
        heightClass="h-[400px]"
      />

      {/* Reports List */}
      {loading ? (
        <LoadingSpinner label="Loading community reports..." />
      ) : reports.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-navy-900/60 p-8 text-center text-sm text-slate-400">
          No safety concerns match this date range, category, or Start/Destination filter.
          {scopeMode === 'route' && (
            <button
              type="button"
              onClick={() => setScopeMode('all')}
              className="ml-2 font-semibold text-cyan-300 underline"
            >
              Show All Regions
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {reports.map((rep) => (
            <div
              key={rep.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-navy-900/80 p-5"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                    <ShieldAlert className="h-4 w-4" />
                    {rep.category}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {rep.matchZone && (
                      <span className="rounded-full border border-cyan-500/40 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-semibold text-cyan-200">
                        {rep.matchZone}
                      </span>
                    )}
                    {rep.is_sample && (
                      <span className="rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                        Sample Data
                      </span>
                    )}
                    <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[rep.status] || STATUS_STYLE.Pending}`}>
                      {rep.status}
                    </span>
                  </div>
                </div>

                <h3 className="mt-2 text-base font-bold text-white">{rep.title || rep.category}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-300">{rep.description}</p>

                {rep.images?.length > 0 && (
                  <img
                    src={rep.images[0].image_url}
                    alt="Reported condition"
                    className="mt-3 max-h-40 w-full rounded-xl object-cover border border-slate-800"
                  />
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3 text-xs text-slate-400">
                <div className="space-y-0.5">
                  <p className="flex items-center gap-1 text-slate-300">
                    <MapPin className="h-3.5 w-3.5 text-cyan-400" />
                    {rep.location_name || `${rep.latitude.toFixed(4)}, ${rep.longitude.toFixed(4)}`}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Severity: <strong className="text-slate-300">{rep.severity}</strong> • {new Date(rep.incident_time).toLocaleString()}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleFlag(rep.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] text-slate-300 hover:border-red-400 hover:text-red-300"
                >
                  <TriangleAlert className="h-3 w-3" />
                  Flag ({rep.flag_count || 0})
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ReportFormModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        initialCoords={pickedCoords}
        onSuccess={() => fetchReports()}
      />
    </div>
  );
}
