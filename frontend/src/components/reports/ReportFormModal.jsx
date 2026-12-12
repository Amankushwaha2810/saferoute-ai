import { useState } from 'react';
import { Camera, Crosshair, Loader2, MapPin, Navigation, ShieldAlert, X } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';

const CATEGORIES = [
  'Poor street lighting',
  'Harassment or threatening behaviour',
  'Isolated road',
  'Road obstruction',
  'Suspicious activity',
  'Road damage',
  'Other safety concern',
];

const SEVERITIES = ['Low', 'Medium', 'High', 'Critical'];

export default function ReportFormModal({
  isOpen,
  onClose,
  initialCoords,
  onSuccess,
}) {
  const { addToast } = useToast();
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [severity, setSeverity] = useState('Medium');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [locationName, setLocationName] = useState(initialCoords?.name || '');
  const [lat, setLat] = useState(initialCoords?.lat ?? '');
  const [lng, setLng] = useState(initialCoords?.lng ?? '');
  const [incidentTime, setIncidentTime] = useState(() => new Date().toISOString().slice(0, 16));
  const [gpsConsent, setGpsConsent] = useState(false);
  const [imageData, setImageData] = useState(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  function captureGps() {
    if (!gpsConsent) {
      addToast('Please check GPS consent before capturing device coordinates.', 'warning');
      return;
    }
    if (!navigator.geolocation) {
      addToast('Browser geolocation is not supported.', 'error');
      return;
    }
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const curLat = Number(pos.coords.latitude.toFixed(6));
        const curLng = Number(pos.coords.longitude.toFixed(6));
        setLat(curLat);
        setLng(curLng);
        try {
          const rev = await apiRequest(`/geocode/reverse?lat=${curLat}&lng=${curLng}`);
          if (rev?.result?.display_name) setLocationName(rev.result.display_name);
        } catch {
          setLocationName(`${curLat}, ${curLng}`);
        } finally {
          setGpsBusy(false);
        }
      },
      (err) => {
        setGpsBusy(false);
        addToast(`GPS unavailable: ${err.message}`, 'error');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function handleImageUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) {
      addToast('Image must be smaller than 1 MB.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImageData({ url: reader.result, mime: file.type });
    };
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const numLat = Number(lat);
    const numLng = Number(lng);
    if (!Number.isFinite(numLat) || !Number.isFinite(numLng)) {
      addToast('Please capture GPS coordinates or select a location on the map.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest('/reports', {
        method: 'POST',
        body: JSON.stringify({
          category,
          severity,
          title: title.trim() || category,
          description: description.trim(),
          latitude: numLat,
          longitude: numLng,
          location_name: locationName.trim() || `${numLat.toFixed(4)}, ${numLng.toFixed(4)}`,
          area_name: locationName.split(',')[1]?.trim() || locationName.split(',')[0]?.trim() || '',
          incident_time: new Date(incidentTime).toISOString(),
          gps_captured_with_consent: gpsConsent,
          image_url: imageData?.url || null,
          mime_type: imageData?.mime || null,
        }),
      });
      addToast('Safety report submitted for moderation review.', 'success');
      onSuccess?.(res.report);
      onClose();
    } catch (err) {
      addToast(err.message || 'Failed to submit report', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-700 bg-navy-900 p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-amber-400" />
            <h2 className="text-lg font-bold text-white">Submit Community Safety Report</h2>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-400">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-400">Severity</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
              >
                {SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-400">Short Summary</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Unlit alley behind transit station"
              className="w-full rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-400">
              Description (no personal names or offender identities)
            </label>
            <textarea
              rows={3}
              required
              minLength={10}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe lighting, road condition, or safety concern objectively..."
              className="w-full rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-slate-800 bg-navy-950/70 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                <MapPin className="h-3.5 w-3.5 text-cyan-400" /> Location Coordinates
              </span>
              <button
                type="button"
                onClick={captureGps}
                disabled={gpsBusy}
                className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/20 px-2.5 py-1 text-xs font-medium text-cyan-300 hover:bg-cyan-500/30 disabled:opacity-50"
              >
                {gpsBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Navigation className="h-3.5 w-3.5" />}
                Capture GPS
              </button>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-400">
              <input
                type="checkbox"
                checked={gpsConsent}
                onChange={(e) => setGpsConsent(e.target.checked)}
                className="rounded border-slate-600 bg-navy-900 text-cyan-500"
              />
              I consent to attach my current GPS coordinates to this safety report.
            </label>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="any"
                required
                placeholder="Latitude"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                className="rounded-lg border border-slate-700 bg-navy-900 px-2.5 py-1.5 font-mono text-xs text-white"
              />
              <input
                type="number"
                step="any"
                required
                placeholder="Longitude"
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                className="rounded-lg border border-slate-700 bg-navy-900 px-2.5 py-1.5 font-mono text-xs text-white"
              />
            </div>

            <input
              type="text"
              placeholder="Location / street name"
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-navy-900 px-2.5 py-1.5 text-xs text-white placeholder-slate-500"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-400">Date &amp; Time</label>
              <input
                type="datetime-local"
                value={incidentTime}
                onChange={(e) => setIncidentTime(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-400">Optional Photo (&lt;1MB)</label>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-700 bg-navy-950 px-3 py-2 text-xs text-slate-300 hover:border-cyan-400">
                <Camera className="h-4 w-4 text-cyan-400" />
                <span className="truncate">{imageData ? 'Image attached' : 'Upload photo'}</span>
                <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
              </label>
            </div>
          </div>

          <p className="text-[11px] text-slate-400">
            Privacy notice: Reporter identity is never shown publicly. Submissions enter &ldquo;Pending&rdquo; status until verified by an authorized moderator.
          </p>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-red-500 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crosshair className="h-4 w-4" />}
              Submit Report
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
