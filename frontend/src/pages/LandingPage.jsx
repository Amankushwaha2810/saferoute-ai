import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Clock,
  Compass,
  Flag,
  Lightbulb,
  MapPin,
  Navigation,
  Shield,
  ShieldCheck,
  Siren,
  Users,
} from 'lucide-react';
import LocationSearchInput from '../components/map/LocationSearchInput';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function LandingPage() {
  const { isAuthenticated } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [origin, setOrigin] = useState(null);
  const [destination, setDestination] = useState(null);
  const [departureTime, setDepartureTime] = useState(() => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  });
  const [gpsLoading, setGpsLoading] = useState(false);
  const [stats, setStats] = useState(null);

  useEffect(() => {
    apiRequest('/analytics/summary')
      .then((res) => setStats(res))
      .catch(() => {});
  }, []);

  function handleUseGps() {
    if (!navigator.geolocation) {
      addToast('Geolocation is not supported by your browser.', 'error');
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
          // keep coordinate label
        }
        setOrigin({ name, lat, lng });
        setGpsLoading(false);
        addToast('Current GPS location detected.', 'success');
      },
      (err) => {
        setGpsLoading(false);
        addToast(`Location access denied or unavailable: ${err.message}`, 'warning');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function handleRouteSearch(e) {
    e.preventDefault();
    if (!origin || !destination) {
      addToast('Please select both a starting location and a destination.', 'warning');
      return;
    }
    const targetPath = isAuthenticated ? '/dashboard' : '/explore';
    navigate(targetPath, {
      state: { prefillOrigin: origin, prefillDestination: destination, departureTime },
    });
  }

  return (
    <div className="min-h-screen bg-navy-950 text-slate-100">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-800/70">
        <div className="pointer-events-none absolute -top-40 left-1/2 h-[500px] w-[800px] -translate-x-1/2 rounded-full bg-cyan-500/10 blur-[120px]" />
        <div className="pointer-events-none absolute right-0 top-20 h-72 w-72 rounded-full bg-emerald-500/10 blur-[100px]" />

        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-1.5 text-xs font-semibold text-cyan-300">
                <Shield className="h-3.5 w-3.5" />
                <span>SAFEROUTE AI • &ldquo;Your Journey. Your Safety. Your Peace of Mind.&rdquo;</span>
              </div>

              <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl">
                Travel Smarter. <br />
                <span className="bg-gradient-to-r from-cyan-400 to-emerald-400 bg-clip-text text-transparent">
                  Reach Safer.
                </span>
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
                Discover routes that consider lighting, public activity and verified community safety reports.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to={isAuthenticated ? '/dashboard' : '/register'}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 px-6 py-3 text-sm font-bold text-navy-950 shadow-glow transition hover:opacity-95"
                >
                  Get Started <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/explore"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-navy-900 px-5 py-3 text-sm font-semibold text-white transition hover:border-cyan-400/60"
                >
                  <Compass className="h-4 w-4 text-cyan-400" /> Explore Map
                </Link>
                {!isAuthenticated && (
                  <Link
                    to="/login"
                    className="rounded-xl px-4 py-3 text-sm font-semibold text-slate-300 transition hover:text-white"
                  >
                    Sign In
                  </Link>
                )}
              </div>
            </div>

            {/* Interactive Route Search Card */}
            <div className="lg:col-span-6">
              <div className="rounded-3xl border border-slate-800 bg-navy-900/90 p-6 shadow-2xl backdrop-blur-xl sm:p-7">
                <div className="mb-5 flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-white">Plan a Safer Night Route</h2>
                    <p className="text-xs text-slate-400">
                      Live OpenStreetMap geocoding + OSRM multi-route safety comparison
                    </p>
                  </div>
                  <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
                    Live Routing
                  </span>
                </div>

                <form onSubmit={handleRouteSearch} className="space-y-4">
                  <LocationSearchInput
                    label="Starting Location"
                    placeholder="Enter start address or use GPS..."
                    value={origin}
                    onSelect={setOrigin}
                    onUseGps={handleUseGps}
                    gpsLoading={gpsLoading}
                    accent="emerald"
                  />

                  <LocationSearchInput
                    label="Destination"
                    placeholder="Where are you heading?"
                    value={destination}
                    onSelect={setDestination}
                    accent="cyan"
                  />

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Departure Time
                    </label>
                    <div className="flex items-center gap-2 rounded-xl border border-slate-700/80 bg-navy-900/90 px-3 py-2">
                      <Clock className="h-4 w-4 text-cyan-400" />
                      <input
                        type="datetime-local"
                        value={departureTime}
                        onChange={(e) => setDepartureTime(e.target.value)}
                        className="w-full bg-transparent text-sm text-slate-100 focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 py-3 text-sm font-bold text-navy-950 shadow-glow transition hover:opacity-95"
                  >
                    <Navigation className="h-4 w-4" />
                    Compare Safer Routes
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-white sm:text-3xl">How SafeRoute AI Works</h2>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-400">
            Transparent geospatial evaluation built on real OpenStreetMap tags, OSRM routing, and verified community reports.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {[
            {
              step: '01',
              title: 'Generate Alternative Routes',
              desc: 'We query OSRM to discover fastest, shortest, and alternative corridors between your origin and destination.',
              icon: MapPin,
            },
            {
              step: '02',
              title: 'Multi-Factor Safety Audit',
              desc: 'Each corridor is scored across Street Lighting (30%), Community Reports (30%), Public Activity (20%), Road Accessibility (10%), and Public Facilities (10%).',
              icon: Activity,
            },
            {
              step: '03',
              title: 'Live GPS & SOS Readiness',
              desc: 'Navigate turn-by-turn with live GPS deviation alerts, nearby police/hospital lookup, and instant emergency location sharing.',
              icon: Navigation,
            },
          ].map(({ step, title, desc, icon: Icon }) => (
            <div
              key={step}
              className="rounded-2xl border border-slate-800 bg-navy-900/70 p-6 transition hover:border-cyan-500/40"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-cyan-400">STEP {step}</span>
                <Icon className="h-5 w-5 text-emerald-400" />
              </div>
              <h3 className="mt-4 text-lg font-bold text-white">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="border-y border-slate-800/70 bg-navy-900/40 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <h2 className="text-2xl font-bold text-white sm:text-3xl">Core Safety Capabilities</h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: Lightbulb,
                title: 'Street Lighting Transparency',
                desc: 'Reads real OpenStreetMap lit tags and street lamps, explicitly noting when coverage data is unavailable.',
              },
              {
                icon: Flag,
                title: 'Moderated Community Reports',
                desc: 'Separates verified hazards from pending reports, prevents duplicates, and protects reporter privacy.',
              },
              {
                icon: ShieldCheck,
                title: 'Honest Safety Labels',
                desc: 'Never claims a street is 100% safe — uses Higher, Moderate, Lower assessed safety, or Insufficient data.',
              },
              {
                icon: Siren,
                title: 'Emergency SOS & India 112',
                desc: 'Confirmed SOS workflow captures GPS coordinates, prepares share links, and finds nearby police & hospitals.',
              },
              {
                icon: Users,
                title: 'Three Route Preferences',
                desc: 'Switch seamlessly between Safety First, Balanced, and Time Saving with plain-English explanations.',
              },
              {
                icon: Compass,
                title: 'Browser Geolocation & Rerouting',
                desc: 'Real-time position updates, remaining distance/ETA, and off-route recalculation while active.',
              },
            ].map(({ icon: Icon, title, desc }) => (
              <div key={title} className="rounded-2xl border border-slate-800 bg-navy-900/80 p-5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-white">{title}</h3>
                <p className="mt-1.5 text-sm text-slate-400">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Platform Stats (Live DB + Sample Disclosed) */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="rounded-3xl border border-slate-800 bg-navy-900/80 p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-white sm:text-2xl">Platform Activity Snapshot</h2>
              <p className="mt-1 text-xs text-slate-400">
                {stats?.disclaimer || 'Live counts from the SafeRoute AI database (includes clearly labeled sample seed records).'}
              </p>
            </div>
            <Link to="/analytics" className="text-sm font-semibold text-cyan-300 hover:text-cyan-200">
              Open Full Analytics →
            </Link>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
            <div className="rounded-2xl border border-slate-800 bg-navy-950 p-4">
              <p className="text-xs text-slate-400">Total Safety Reports</p>
              <p className="mt-1 font-mono text-2xl font-bold text-white">
                {stats?.totals?.totalReports ?? '—'}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {stats ? `${stats.totals.liveReports} live • ${stats.totals.sampleReports} sample` : 'Loading...'}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-navy-950 p-4">
              <p className="text-xs text-slate-400">Verified Reports</p>
              <p className="mt-1 font-mono text-2xl font-bold text-emerald-400">
                {stats?.totals?.verifiedReports ?? '—'}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">Moderator reviewed</p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-navy-950 p-4">
              <p className="text-xs text-slate-400">Pending Review</p>
              <p className="mt-1 font-mono text-2xl font-bold text-amber-400">
                {stats?.totals?.pendingReports ?? '—'}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">Awaiting verification</p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-navy-950 p-4">
              <p className="text-xs text-slate-400">Route Searches</p>
              <p className="mt-1 font-mono text-2xl font-bold text-cyan-400">
                {stats?.totals?.totalRouteSearches ?? '—'}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">Evaluated corridors</p>
            </div>
          </div>
        </div>
      </section>

      {/* About SafeRoute AI */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <div className="rounded-3xl border border-cyan-500/20 bg-gradient-to-br from-navy-900 to-navy-950 p-6 sm:p-8">
          <h2 className="text-xl font-bold text-white sm:text-2xl">About SafeRoute AI</h2>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-300">
            SafeRoute AI is built on the principle that night-time navigation should surface environmental and community context without overpromising certainty. When street lighting tags or local reports are missing from public datasets, SafeRoute AI clearly informs you rather than fabricating safety scores.
          </p>
        </div>
      </section>

      <footer className="border-t border-slate-800/80 bg-navy-950 py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-xs text-slate-400 sm:flex-row sm:px-6">
          <p>
            © {new Date().getFullYear()} SafeRoute AI — &ldquo;Your Journey. Your Safety. Your Peace of Mind.&rdquo;
          </p>
          <div className="flex items-center gap-4">
            <Link to="/explore" className="hover:text-cyan-300">Explore Map</Link>
            <Link to="/reports" className="hover:text-cyan-300">Community Reports</Link>
            <Link to="/emergency" className="hover:text-red-300">Emergency (112)</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
