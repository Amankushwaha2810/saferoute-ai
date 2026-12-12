import { useState } from 'react';
import {
  AlertTriangle,
  Copy,
  ExternalLink,
  Loader2,
  MapPin,
  PhoneCall,
  Share2,
  Siren,
  X,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';

export default function SOSModal({ isOpen, onClose, initialPosition }) {
  const { addToast } = useToast();
  const [step, setStep] = useState('confirm'); // 'confirm' | 'ready'
  const [locating, setLocating] = useState(false);
  const [coords, setCoords] = useState(initialPosition || null);
  const [geoError, setGeoError] = useState('');

  if (!isOpen) return null;

  function confirmActivation() {
    setStep('ready');
    setLocating(true);
    setGeoError('');

    if (!navigator.geolocation) {
      setLocating(false);
      setGeoError('Browser Geolocation is unavailable on this device.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        setGeoError(`Could not obtain live GPS lock (${err.message}).`);
      },
      { enableHighAccuracy: true, timeout: 9000 }
    );
  }

  const mapsLink = coords
    ? `https://www.google.com/maps?q=${coords.lat},${coords.lng}`
    : null;
  const osmLink = coords
    ? `https://www.openstreetmap.org/?mlat=${coords.lat}&mlon=${coords.lng}#map=17/${coords.lat}/${coords.lng}`
    : null;

  const emergencyText = coords
    ? `EMERGENCY SOS via SafeRoute AI: I need assistance. My current GPS location (${new Date().toLocaleTimeString()}): ${mapsLink} (OSM: ${osmLink})`
    : `EMERGENCY SOS via SafeRoute AI: I need assistance. Live GPS coordinates could not be captured automatically.`;

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(emergencyText);
      addToast('Emergency location message copied to clipboard.', 'success');
    } catch {
      addToast('Unable to copy automatically. Please copy manually.', 'warning');
    }
  }

  async function shareNative() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'SafeRoute AI Emergency Location',
          text: emergencyText,
          url: mapsLink || undefined,
        });
      } catch {
        // user dismissed share sheet
      }
    } else {
      await copyMessage();
    }
  }

  function handleClose() {
    setStep('confirm');
    onClose();
  }

  return (
    <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-red-500/40 bg-navy-900 p-6 shadow-danger">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2 text-red-400">
            <Siren className="h-5 w-5 animate-pulse" />
            <h2 className="text-lg font-bold text-white">Emergency SOS Assistance</h2>
          </div>
          <button onClick={handleClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        {step === 'confirm' ? (
          <div className="mt-4 space-y-4">
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-sm text-amber-200">
              <p className="font-semibold">Confirm SOS Activation</p>
              <p className="mt-1 text-xs leading-relaxed text-amber-200/90">
                This will request your current GPS location, prepare a shareable emergency link, and display direct emergency calling options.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={handleClose}
                className="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmActivation}
                className="rounded-xl bg-red-600 px-5 py-2 text-sm font-bold text-white shadow-danger hover:bg-red-500"
              >
                Activate SOS Helper
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="rounded-xl border border-slate-800 bg-navy-950 p-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="flex items-center gap-1.5 font-semibold text-cyan-300">
                  <MapPin className="h-3.5 w-3.5" /> Current GPS Coordinates
                </span>
                {locating && (
                  <span className="inline-flex items-center gap-1 text-cyan-300">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Locating...
                  </span>
                )}
              </div>
              {coords ? (
                <p className="mt-1 font-mono text-sm text-white">
                  {coords.lat.toFixed(6)}, {coords.lng.toFixed(6)}
                  {coords.accuracy ? ` (±${Math.round(coords.accuracy)}m)` : ''}
                </p>
              ) : (
                <p className="mt-1 text-xs text-amber-300">{geoError || 'Acquiring GPS position...'}</p>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Emergency Calling (India)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <a
                  href="tel:112"
                  className="flex items-center justify-center gap-2 rounded-xl bg-red-600 px-3 py-2.5 text-sm font-bold text-white hover:bg-red-500"
                >
                  <PhoneCall className="h-4 w-4" /> Call 112 (ERSS)
                </a>
                <a
                  href="tel:100"
                  className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-navy-950 px-3 py-2.5 text-sm font-semibold text-slate-200 hover:border-red-400"
                >
                  <PhoneCall className="h-4 w-4 text-red-400" /> Police (100)
                </a>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Share Prepared Location Message
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={shareNative}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-cyan-500 px-3 py-2 text-xs font-bold text-navy-950 hover:bg-cyan-400"
                >
                  <Share2 className="h-4 w-4" /> Share via Device
                </button>
                <button
                  type="button"
                  onClick={copyMessage}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-400"
                >
                  <Copy className="h-4 w-4 text-cyan-400" /> Copy Message
                </button>
                <a
                  href={`sms:?body=${encodeURIComponent(emergencyText)}`}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-emerald-400"
                >
                  SMS App
                </a>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(emergencyText)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-xs font-semibold text-emerald-300 hover:border-emerald-400"
                >
                  WhatsApp <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              {mapsLink && (
                <a
                  href={mapsLink}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-800 bg-navy-950/70 py-2 text-xs text-cyan-300 hover:text-cyan-200"
                >
                  Open Coordinates in Maps <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>

            <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] text-amber-200/90">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>
                Important: As a web application, SafeRoute AI cannot guarantee message delivery or cellular network reachability, and does not automatically dispatch emergency responders. Always dial 112 directly if you are in danger.
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
