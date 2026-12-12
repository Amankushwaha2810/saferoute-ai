import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Copy,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  PhoneCall,
  PhoneIncoming,
  Plus,
  Shield,
  ShieldCheck,
  Siren,
  Trash2,
  UserCheck,
} from 'lucide-react';
import SOSModal from '../components/emergency/SOSModal';
import LocationSearchInput from '../components/map/LocationSearchInput';
import { apiRequest } from '../lib/api';
import { formatDistance } from '../lib/geo';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useGuardian } from '../guardian/GuardianContext';
import GuardianWidget from '../guardian/GuardianWidget';
import { useFakeCall } from '../fakecall/FakeCallContext';

function loadDraftRoute() {
  try {
    const raw = sessionStorage.getItem('saferoute_workspace_draft_v1');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export default function EmergencyPage() {
  const { isAuthenticated } = useAuth();
  const { addToast } = useToast();
  const { isGuardianActive, openGuardianSetup } = useGuardian();
  const { setModalOpen: openFakeCallModal } = useFakeCall();

  const draft = useMemo(() => loadDraftRoute(), []);
  const [sosOpen, setSosOpen] = useState(false);
  const [coords, setCoords] = useState(null);
  const [gpsBusy, setGpsBusy] = useState(false);

  const [startLoc, setStartLoc] = useState(draft.origin || null);
  const [destLoc, setDestLoc] = useState(draft.destination || null);
  const [radiusMeters, setRadiusMeters] = useState(4000);
  const [nearby, setNearby] = useState(null);
  const [loadingNearby, setLoadingNearby] = useState(false);

  const [contacts, setContacts] = useState([]);
  const [trusted, setTrusted] = useState([]);

  const [newContact, setNewContact] = useState({ name: '', relationship: '', phone: '' });
  const [newTrusted, setNewTrusted] = useState({ name: '', phone: '', email: '' });

  const fetchNearby = useCallback(
    async ({ originPoint, destPoint, gpsPoint, radius }) => {
      const effectiveStart = originPoint || gpsPoint;
      if (!effectiveStart?.lat && !destPoint?.lat) return;
      setLoadingNearby(true);
      try {
        const params = new URLSearchParams({ radius: String(radius || 4000) });
        if (effectiveStart?.lat != null) {
          params.set('originLat', String(effectiveStart.lat));
          params.set('originLng', String(effectiveStart.lng));
        }
        if (destPoint?.lat != null) {
          params.set('destLat', String(destPoint.lat));
          params.set('destLng', String(destPoint.lng));
        }
        const res = await apiRequest(`/emergency/nearby-services?${params.toString()}`);
        setNearby(res);
      } catch (err) {
        addToast(err.message || 'Unable to query nearby emergency services', 'warning');
      } finally {
        setLoadingNearby(false);
      }
    },
    [addToast]
  );

  const detectLocation = useCallback(
    (setAsStart = false) => {
      if (!navigator.geolocation) {
        addToast('Browser Geolocation unavailable.', 'error');
        return;
      }
      setGpsBusy(true);
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const c = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
          };
          setCoords(c);
          if (setAsStart) {
            let name = `Current GPS (${c.lat.toFixed(4)}, ${c.lng.toFixed(4)})`;
            try {
              const rev = await apiRequest(`/geocode/reverse?lat=${c.lat}&lng=${c.lng}`);
              if (rev?.result?.short_name) name = `${rev.result.short_name} (GPS)`;
            } catch {
              // keep fallback
            }
            setStartLoc({ name, lat: c.lat, lng: c.lng });
          }
          setGpsBusy(false);
        },
        (err) => {
          setGpsBusy(false);
          addToast(`GPS unavailable: ${err.message}`, 'warning');
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    },
    [addToast]
  );

  useEffect(() => {
    detectLocation(false);
  }, []);

  useEffect(() => {
    fetchNearby({
      originPoint: startLoc,
      destPoint: destLoc,
      gpsPoint: coords,
      radius: radiusMeters,
    });
  }, [startLoc, destLoc, coords, radiusMeters, fetchNearby]);

  useEffect(() => {
    if (!isAuthenticated) return;
    apiRequest('/emergency/contacts').then((r) => setContacts(r.contacts || [])).catch(() => {});
    apiRequest('/emergency/trusted').then((r) => setTrusted(r.contacts || [])).catch(() => {});
  }, [isAuthenticated]);

  async function copyLocation() {
    if (!coords) {
      addToast('Detect GPS location first.', 'warning');
      return;
    }
    const text = `My current location: ${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)} — https://maps.google.com/?q=${coords.lat},${coords.lng}`;
    await navigator.clipboard.writeText(text);
    addToast('Location copied to clipboard.', 'success');
  }

  async function addEmergencyContact(e) {
    e.preventDefault();
    try {
      const res = await apiRequest('/emergency/contacts', {
        method: 'POST',
        body: JSON.stringify(newContact),
      });
      setContacts((prev) => [res.contact, ...prev]);
      setNewContact({ name: '', relationship: '', phone: '' });
      addToast('Emergency contact added.', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  }

  async function removeEmergencyContact(id) {
    await apiRequest(`/emergency/contacts/${id}`, { method: 'DELETE' });
    setContacts((prev) => prev.filter((c) => c.id !== id));
  }

  async function addTrustedContact(e) {
    e.preventDefault();
    try {
      const res = await apiRequest('/emergency/trusted', {
        method: 'POST',
        body: JSON.stringify({ ...newTrusted, share_location_enabled: true }),
      });
      setTrusted((prev) => [res.contact, ...prev]);
      setNewTrusted({ name: '', phone: '', email: '' });
      addToast('Trusted contact added.', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  }

  async function toggleTrustedShare(contact) {
    const res = await apiRequest(`/emergency/trusted/${contact.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ share_location_enabled: !contact.share_location_enabled }),
    });
    setTrusted((prev) => prev.map((c) => (c.id === contact.id ? res.contact : c)));
  }

  async function removeTrusted(id) {
    await apiRequest(`/emergency/trusted/${id}`, { method: 'DELETE' });
    setTrusted((prev) => prev.filter((c) => c.id !== id));
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
      {/* Top SOS & India 112 Banner */}
      <GuardianWidget />
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-3xl border border-red-500/40 bg-gradient-to-br from-navy-900 via-navy-900 to-red-950/30 p-6 shadow-danger lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/20 px-3 py-1 text-xs font-bold text-red-300">
                <Siren className="h-3.5 w-3.5" /> EMERGENCY ASSISTANCE
              </span>
              <h1 className="text-2xl font-extrabold text-white">Quick SOS &amp; Location Sharing</h1>
              <p className="max-w-lg text-xs leading-relaxed text-slate-300">
                Activate SOS (with confirmation) to capture GPS coordinates, copy or share an emergency map link, and access direct calling options.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSosOpen(true)}
              className="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-full border-4 border-red-400/60 bg-red-600 text-white shadow-danger transition hover:scale-105 hover:bg-red-500"
            >
              <Siren className="h-7 w-7" />
              <span className="mt-1 text-sm font-black tracking-wider">SOS</span>
            </button>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => detectLocation(false)}
              disabled={gpsBusy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-navy-950 px-3.5 py-2 text-xs font-semibold text-cyan-300 hover:border-cyan-400"
            >
              {gpsBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Navigation className="h-3.5 w-3.5" />}
              Refresh GPS
            </button>
            <button
              type="button"
              onClick={copyLocation}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-navy-950 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-400"
            >
              <Copy className="h-3.5 w-3.5 text-cyan-400" /> Copy Current Location
            </button>
            {!isGuardianActive && (
              <button
                type="button"
                onClick={() => openGuardianSetup()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
              >
                <ShieldCheck className="h-3.5 w-3.5" /> Start Guardian Mode
              </button>
            )}
            <button
              type="button"
              onClick={() => openFakeCallModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/25"
            >
              <PhoneIncoming className="h-3.5 w-3.5" /> Fake Call
            </button>
            {coords && (
              <a
                href={`https://www.google.com/maps?q=${coords.lat},${coords.lng}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-navy-950 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:border-emerald-400"
              >
                Open in Maps <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>

          {coords && (
            <p className="mt-3 font-mono text-xs text-slate-400">
              Current GPS: {coords.lat.toFixed(6)}, {coords.lng.toFixed(6)}
              {coords.accuracy ? ` (±${Math.round(coords.accuracy)}m)` : ''}
            </p>
          )}

          <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>
              Notice: This web application cannot guarantee emergency message delivery and does not dispatch emergency services automatically. Call emergency services directly in urgent situations.
            </span>
          </div>
        </div>

        {/* India Emergency Helplines */}
        <div className="rounded-3xl border border-slate-800 bg-navy-900/90 p-6 lg:col-span-5">
          <h2 className="flex items-center gap-2 text-lg font-bold text-white">
            <PhoneCall className="h-5 w-5 text-red-400" />
            India Emergency Helplines
          </h2>
          <p className="mt-1 text-xs text-slate-400">Direct dial links on supported devices</p>

          <div className="mt-4 space-y-2.5">
            {[
              { code: '112', label: 'National Emergency Response Support System (ERSS)', primary: true },
              { code: '100', label: 'Police Assistance' },
              { code: '108', label: 'Medical / Ambulance Emergency' },
              { code: '1091', label: 'Women Helpline' },
            ].map((item) => (
              <a
                key={item.code}
                href={`tel:${item.code}`}
                className={`flex items-center justify-between rounded-2xl border p-3.5 transition ${
                  item.primary
                    ? 'border-red-500/50 bg-red-500/15 hover:bg-red-500/25'
                    : 'border-slate-800 bg-navy-950 hover:border-cyan-400/50'
                }`}
              >
                <div>
                  <p className="font-mono text-lg font-extrabold text-white">{item.code}</p>
                  <p className="text-xs text-slate-300">{item.label}</p>
                </div>
                <span className="rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold text-white">
                  Call
                </span>
              </a>
            ))}
          </div>
        </div>
      </div>

      {/* Nearby Police & Hospitals (Checked First for Starting Point & Destination Point) */}
      <div className="rounded-3xl border border-slate-800 bg-navy-900/80 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-white">
              <Building2 className="h-5 w-5 text-cyan-400" />
              Nearby Police Stations &amp; Hospitals
            </h2>
            <p className="text-xs text-slate-400">
              Checks within {(radiusMeters / 1000).toFixed(0)} km of your Starting Point first (or GPS), and Destination Point when provided
              {nearby?.source ? ` • Source: ${nearby.source}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={radiusMeters}
              onChange={(e) => setRadiusMeters(Number(e.target.value))}
              className="rounded-xl border border-slate-700 bg-navy-950 px-3 py-1.5 text-xs text-white"
            >
              <option value={2000}>Radius: 2 km</option>
              <option value={4000}>Radius: 4 km</option>
              <option value={6000}>Radius: 6 km</option>
              <option value={8000}>Radius: 8 km</option>
            </select>
            {loadingNearby && <Loader2 className="h-5 w-5 animate-spin text-cyan-400" />}
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <LocationSearchInput
            label="Starting Point (Checked First)"
            placeholder="Search starting city/area or use GPS..."
            value={startLoc}
            onSelect={setStartLoc}
            onUseGps={() => detectLocation(true)}
            gpsLoading={gpsBusy}
            accent="emerald"
          />
          <LocationSearchInput
            label="Destination Point (Optional)"
            placeholder="Search destination city/area..."
            value={destLoc}
            onSelect={setDestLoc}
            accent="cyan"
          />
        </div>

        {!startLoc && !destLoc && !coords ? (
          <p className="text-xs text-amber-300">
            Enter a Starting Point / Destination Point or allow GPS access above to search nearby emergency facilities.
          </p>
        ) : nearby && !nearby.available ? (
          <p className="text-xs text-amber-300">{nearby.reason}</p>
        ) : nearby ? (
          <div className="space-y-6">
            {nearby.startingPoint && (
              <div className="space-y-3 rounded-2xl border border-emerald-500/25 bg-navy-950/50 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                  1. Within {(radiusMeters / 1000).toFixed(0)} km of{' '}
                  {startLoc?.name ? `Starting Point (${startLoc.name})` : 'Current GPS'}
                </p>
                <div className="grid gap-5 md:grid-cols-2">
                  <div>
                    <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-300">
                      <Shield className="h-4 w-4" /> Police Stations ({nearby.startingPoint.policeStations?.length || 0})
                    </h3>
                    <div className="space-y-2">
                      {nearby.startingPoint.policeStations?.length ? (
                        nearby.startingPoint.policeStations.map((p) => (
                          <div key={p.id} className="flex items-center justify-between rounded-xl border border-slate-800 bg-navy-950 p-3 text-xs">
                            <div className="min-w-0 pr-2">
                              <p className="truncate font-semibold text-white">{p.name}</p>
                              <p className="text-slate-400">{formatDistance(p.distanceMeters)} away {p.phone ? `• ${p.phone}` : ''}</p>
                            </div>
                            <a
                              href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`}
                              target="_blank"
                              rel="noreferrer"
                              className="shrink-0 rounded-lg border border-slate-700 px-2.5 py-1 text-cyan-300 hover:border-cyan-400"
                            >
                              Directions
                            </a>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-slate-400">No police stations mapped within {(radiusMeters / 1000).toFixed(0)} km.</p>
                      )}
                    </div>
                  </div>
                  <div>
                    <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
                      <MapPin className="h-4 w-4" /> Hospitals &amp; Clinics ({nearby.startingPoint.hospitals?.length || 0})
                    </h3>
                    <div className="space-y-2">
                      {nearby.startingPoint.hospitals?.length ? (
                        nearby.startingPoint.hospitals.map((h) => (
                          <div key={h.id} className="flex items-center justify-between rounded-xl border border-slate-800 bg-navy-950 p-3 text-xs">
                            <div className="min-w-0 pr-2">
                              <p className="truncate font-semibold text-white">{h.name}</p>
                              <p className="text-slate-400">{formatDistance(h.distanceMeters)} away {h.phone ? `• ${h.phone}` : ''}</p>
                            </div>
                            <a
                              href={`https://www.google.com/maps/dir/?api=1&destination=${h.lat},${h.lng}`}
                              target="_blank"
                              rel="noreferrer"
                              className="shrink-0 rounded-lg border border-slate-700 px-2.5 py-1 text-emerald-300 hover:border-emerald-400"
                            >
                              Directions
                            </a>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-slate-400">No hospitals mapped within {(radiusMeters / 1000).toFixed(0)} km.</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {nearby.destinationPoint && (
              <div className="space-y-3 rounded-2xl border border-cyan-500/25 bg-navy-950/50 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                  2. Within {(radiusMeters / 1000).toFixed(0)} km of Destination Point ({destLoc?.name})
                </p>
                <div className="grid gap-5 md:grid-cols-2">
                  <div>
                    <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-300">
                      <Shield className="h-4 w-4" /> Police Stations ({nearby.destinationPoint.policeStations?.length || 0})
                    </h3>
                    <div className="space-y-2">
                      {nearby.destinationPoint.policeStations?.length ? (
                        nearby.destinationPoint.policeStations.map((p) => (
                          <div key={p.id} className="flex items-center justify-between rounded-xl border border-slate-800 bg-navy-950 p-3 text-xs">
                            <div className="min-w-0 pr-2">
                              <p className="truncate font-semibold text-white">{p.name}</p>
                              <p className="text-slate-400">{formatDistance(p.distanceMeters)} away {p.phone ? `• ${p.phone}` : ''}</p>
                            </div>
                            <a
                              href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`}
                              target="_blank"
                              rel="noreferrer"
                              className="shrink-0 rounded-lg border border-slate-700 px-2.5 py-1 text-cyan-300 hover:border-cyan-400"
                            >
                              Directions
                            </a>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-slate-400">No police stations mapped within {(radiusMeters / 1000).toFixed(0)} km.</p>
                      )}
                    </div>
                  </div>
                  <div>
                    <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
                      <MapPin className="h-4 w-4" /> Hospitals &amp; Clinics ({nearby.destinationPoint.hospitals?.length || 0})
                    </h3>
                    <div className="space-y-2">
                      {nearby.destinationPoint.hospitals?.length ? (
                        nearby.destinationPoint.hospitals.map((h) => (
                          <div key={h.id} className="flex items-center justify-between rounded-xl border border-slate-800 bg-navy-950 p-3 text-xs">
                            <div className="min-w-0 pr-2">
                              <p className="truncate font-semibold text-white">{h.name}</p>
                              <p className="text-slate-400">{formatDistance(h.distanceMeters)} away {h.phone ? `• ${h.phone}` : ''}</p>
                            </div>
                            <a
                              href={`https://www.google.com/maps/dir/?api=1&destination=${h.lat},${h.lng}`}
                              target="_blank"
                              rel="noreferrer"
                              className="shrink-0 rounded-lg border border-slate-700 px-2.5 py-1 text-emerald-300 hover:border-emerald-400"
                            >
                              Directions
                            </a>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-slate-400">No hospitals mapped within {(radiusMeters / 1000).toFixed(0)} km.</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>

      {/* Contacts Configuration (Authenticated) */}
      {isAuthenticated && (
        <div className="grid gap-5 md:grid-cols-2">
          {/* Emergency Contacts */}
          <div className="rounded-3xl border border-slate-800 bg-navy-900/80 p-6 space-y-4">
            <h2 className="text-base font-bold text-white">Emergency Contacts</h2>
            <form onSubmit={addEmergencyContact} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                type="text"
                required
                placeholder="Name"
                value={newContact.name}
                onChange={(e) => setNewContact({ ...newContact, name: e.target.value })}
                className="rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                placeholder="Relation"
                value={newContact.relationship}
                onChange={(e) => setNewContact({ ...newContact, relationship: e.target.value })}
                className="rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-xs text-white"
              />
              <div className="flex gap-1.5">
                <input
                  type="tel"
                  required
                  placeholder="Phone"
                  value={newContact.phone}
                  onChange={(e) => setNewContact({ ...newContact, phone: e.target.value })}
                  className="w-full rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-xs text-white"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-cyan-500 px-3 text-navy-950 font-bold hover:bg-cyan-400"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </form>

            <div className="space-y-2">
              {contacts.map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded-xl border border-slate-800 bg-navy-950 px-3.5 py-2.5 text-xs">
                  <div>
                    <p className="font-semibold text-white">{c.name} {c.relationship ? `(${c.relationship})` : ''}</p>
                    <p className="font-mono text-slate-400">{c.phone}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <a href={`tel:${c.phone}`} className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-emerald-300">
                      Call
                    </a>
                    <button onClick={() => removeEmergencyContact(c.id)} className="text-slate-500 hover:text-red-400">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
              {contacts.length === 0 && <p className="text-xs text-slate-500">No emergency contacts added yet.</p>}
            </div>
          </div>

          {/* Trusted Contacts for Optional Location Sharing */}
          <div className="rounded-3xl border border-slate-800 bg-navy-900/80 p-6 space-y-4">
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <UserCheck className="h-4 w-4 text-emerald-400" /> Trusted Location-Share Contacts
            </h2>
            <form onSubmit={addTrustedContact} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                type="text"
                required
                placeholder="Name"
                value={newTrusted.name}
                onChange={(e) => setNewTrusted({ ...newTrusted, name: e.target.value })}
                className="rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-xs text-white"
              />
              <input
                type="tel"
                placeholder="Phone"
                value={newTrusted.phone}
                onChange={(e) => setNewTrusted({ ...newTrusted, phone: e.target.value })}
                className="rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-xs text-white"
              />
              <div className="flex gap-1.5">
                <input
                  type="email"
                  placeholder="Email"
                  value={newTrusted.email}
                  onChange={(e) => setNewTrusted({ ...newTrusted, email: e.target.value })}
                  className="w-full rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-xs text-white"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-500 px-3 text-navy-950 font-bold hover:bg-emerald-400"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </form>

            <div className="space-y-2">
              {trusted.map((t) => (
                <div key={t.id} className="flex items-center justify-between rounded-xl border border-slate-800 bg-navy-950 px-3.5 py-2.5 text-xs">
                  <div>
                    <p className="font-semibold text-white">{t.name}</p>
                    <p className="text-slate-400">{t.phone || t.email || 'No contact info'}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleTrustedShare(t)}
                      className={`rounded-lg px-2.5 py-1 font-medium ${
                        t.share_location_enabled
                          ? 'bg-cyan-500/20 text-cyan-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {t.share_location_enabled ? 'Sharing On' : 'Sharing Off'}
                    </button>
                    <button onClick={() => removeTrusted(t.id)} className="text-slate-500 hover:text-red-400">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
              {trusted.length === 0 && <p className="text-xs text-slate-500">No trusted contacts configured yet.</p>}
            </div>
          </div>
        </div>
      )}

      <SOSModal isOpen={sosOpen} onClose={() => setSosOpen(false)} initialPosition={coords} />
    </div>
  );
}
