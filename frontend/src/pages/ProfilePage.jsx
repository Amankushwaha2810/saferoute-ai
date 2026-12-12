import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bookmark, Clock, Loader2, MessageSquare, Navigation, Save, Trash2, User } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import GuardianSettingsCard from '../guardian/GuardianSettingsCard';
import FakeCallSettingsCard from '../fakecall/FakeCallSettingsCard';

export default function ProfilePage() {
  const { user, updateProfile } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState(user?.phone_number || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url || '');
  const [emergencySummary, setEmergencySummary] = useState(user?.emergency_contact_summary || '');
  const [saving, setSaving] = useState(false);

  const [savedLocations, setSavedLocations] = useState([]);
  const [history, setHistory] = useState([]);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [feedbackRating, setFeedbackRating] = useState(5);

  useEffect(() => {
    apiRequest('/locations').then((r) => setSavedLocations(r.locations || [])).catch(() => {});
    apiRequest('/routes/history').then((r) => setHistory(r.history || [])).catch(() => {});
  }, []);

  async function handleSaveProfile(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({
        full_name: fullName,
        phone_number: phone || null,
        avatar_url: avatarUrl || null,
        emergency_contact_summary: emergencySummary || null,
      });
      addToast('Profile updated successfully.', 'success');
    } catch (err) {
      addToast(err.message || 'Failed to update profile', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function deleteSaved(id) {
    await apiRequest(`/locations/${id}`, { method: 'DELETE' });
    setSavedLocations((prev) => prev.filter((l) => l.id !== id));
    addToast('Saved location removed.', 'info');
  }

  async function submitFeedback(e) {
    e.preventDefault();
    try {
      await apiRequest('/feedback', {
        method: 'POST',
        body: JSON.stringify({
          category: 'Platform Experience',
          rating: Number(feedbackRating),
          message: feedbackMsg,
        }),
      });
      setFeedbackMsg('');
      addToast('Thank you! Your feedback has been submitted.', 'success');
    } catch (err) {
      addToast(err.message || 'Could not submit feedback', 'error');
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 space-y-6">
      <h1 className="text-2xl font-bold text-white">Profile &amp; Saved Places</h1>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Profile Form */}
        <form
          onSubmit={handleSaveProfile}
          className="rounded-3xl border border-slate-800 bg-navy-900/90 p-6 space-y-4 lg:col-span-6"
        >
          <div className="flex items-center gap-3">
            {avatarUrl ? (
              <img src={avatarUrl} alt="Avatar" className="h-12 w-12 rounded-full object-cover border border-cyan-400/40" />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-cyan-500/15 text-cyan-300">
                <User className="h-6 w-6" />
              </div>
            )}
            <div>
              <h2 className="text-base font-bold text-white">Account Information</h2>
              <p className="text-xs text-slate-400">{user?.email} • Role: {user?.role}</p>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-400">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-400">Phone Number (Optional)</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98XXXXXXXX"
              className="w-full rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-400">Profile Picture URL (Optional)</label>
            <input
              type="url"
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-400">Emergency Contact Note (Optional)</label>
            <input
              type="text"
              value={emergencySummary}
              onChange={(e) => setEmergencySummary(e.target.value)}
              placeholder="e.g., Sister (+91-98XXXXXXXX)"
              className="w-full rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 px-5 py-2.5 text-sm font-bold text-navy-950"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Profile
          </button>
        </form>

        {/* Saved Locations & Feedback */}
        <div className="space-y-6 lg:col-span-6">
          <div className="rounded-3xl border border-slate-800 bg-navy-900/90 p-6">
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <Bookmark className="h-4 w-4 text-cyan-400" /> Saved Locations ({savedLocations.length})
            </h2>
            <div className="mt-3 space-y-2 max-h-56 overflow-y-auto">
              {savedLocations.map((loc) => (
                <div key={loc.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-navy-950 px-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">{loc.label}</p>
                    <p className="truncate text-slate-400">{loc.address}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        navigate('/dashboard', {
                          state: {
                            prefillDestination: {
                              name: loc.label,
                              display_name: loc.address,
                              lat: loc.latitude,
                              lng: loc.longitude,
                            },
                          },
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/20 px-2.5 py-1 text-cyan-300"
                    >
                      <Navigation className="h-3 w-3" /> Go
                    </button>
                    <button onClick={() => deleteSaved(loc.id)} className="text-slate-500 hover:text-red-400">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
              {savedLocations.length === 0 && (
                <p className="text-xs text-slate-500">Save destinations from the Dashboard to see them here.</p>
              )}
            </div>
          </div>

          <form onSubmit={submitFeedback} className="rounded-3xl border border-slate-800 bg-navy-900/90 p-6 space-y-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <MessageSquare className="h-4 w-4 text-emerald-400" /> Submit Platform Feedback
            </h2>
            <div className="flex items-center gap-3 text-xs">
              <span className="text-slate-400">Rating:</span>
              <select
                value={feedbackRating}
                onChange={(e) => setFeedbackRating(e.target.value)}
                className="rounded-lg border border-slate-700 bg-navy-950 px-2.5 py-1 text-white"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>{n} Stars</option>
                ))}
              </select>
            </div>
            <textarea
              rows={2}
              required
              minLength={5}
              value={feedbackMsg}
              onChange={(e) => setFeedbackMsg(e.target.value)}
              placeholder="Share route accuracy feedback or feature suggestions..."
              className="w-full rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-xs text-white"
            />
            <button
              type="submit"
              className="rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/25"
            >
              Send Feedback
            </button>
          </form>
        </div>
      </div>

      {/* Guardian Mode & Fake Call Settings */}
      <div className="grid gap-6 lg:grid-cols-2">
        <GuardianSettingsCard />
        <FakeCallSettingsCard />
      </div>

      {/* Route Search History */}
      <div className="rounded-3xl border border-slate-800 bg-navy-900/80 p-6">
        <h2 className="flex items-center gap-2 text-base font-bold text-white">
          <Clock className="h-4 w-4 text-cyan-400" /> Recent Route Searches
        </h2>
        <div className="mt-3 grid gap-2 md:grid-cols-2">
          {history.map((h) => (
            <div key={h.id} className="rounded-xl border border-slate-800 bg-navy-950 px-3.5 py-2.5 text-xs">
              <p className="font-semibold text-white">
                {h.origin_name} → {h.destination_name}
              </p>
              <p className="mt-0.5 text-slate-400">
                Preference: {h.preference} • {h.selected_route_label || 'Analyzed'} • {new Date(h.created_at).toLocaleString()}
              </p>
            </div>
          ))}
          {history.length === 0 && <p className="text-xs text-slate-500">No route searches recorded yet.</p>}
        </div>
      </div>
    </div>
  );
}
