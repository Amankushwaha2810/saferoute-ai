import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, CopyCheck, Eye, MessageSquare, ShieldAlert, Users, XCircle } from 'lucide-react';
import LoadingSpinner from '../components/common/LoadingSpinner';
import { apiRequest } from '../lib/api';
import { useToast } from '../context/ToastContext';

export default function AdminPage() {
  const { addToast } = useToast();
  const [tab, setTab] = useState('reports'); // 'reports' | 'duplicates' | 'users' | 'feedback'
  const [loading, setLoading] = useState(true);
  const [reports, setReports] = useState([]);
  const [duplicatePairs, setDuplicatePairs] = useState([]);
  const [users, setUsers] = useState([]);
  const [feedback, setFeedback] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [modNotes, setModNotes] = useState({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [repRes, usrRes, fbRes] = await Promise.all([
        apiRequest(`/admin/reports${statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : ''}`),
        apiRequest('/admin/users'),
        apiRequest('/admin/feedback'),
      ]);
      setReports(repRes.reports || []);
      setDuplicatePairs(repRes.duplicatePairs || []);
      setUsers(usrRes.users || []);
      setFeedback(fbRes.feedback || []);
    } catch (err) {
      addToast(err.message || 'Failed to load admin data', 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, addToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function moderate(reportId, status, duplicateOfId = null) {
    try {
      await apiRequest(`/admin/reports/${reportId}/moderate`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          notes: modNotes[reportId] || `Marked ${status} by moderator`,
          duplicate_of_id: duplicateOfId,
        }),
      });
      addToast(`Report updated to ${status}.`, 'success');
      loadAll();
    } catch (err) {
      addToast(err.message || 'Moderation action failed', 'error');
    }
  }

  async function updateFeedback(id, status) {
    try {
      await apiRequest(`/admin/feedback/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      addToast('Feedback status updated.', 'success');
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
            <ShieldAlert className="h-6 w-6 text-cyan-400" />
            Moderator &amp; Admin Dashboard
          </h1>
          <p className="text-xs text-slate-400">
            Verify community safety reports, inspect spatial duplicate clusters, manage users, and monitor feedback.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'reports', label: `Reports (${reports.length})`, icon: ShieldAlert },
            { id: 'duplicates', label: `Duplicates (${duplicatePairs.length})`, icon: CopyCheck },
            { id: 'users', label: `Users (${users.length})`, icon: Users },
            { id: 'feedback', label: `Feedback (${feedback.length})`, icon: MessageSquare },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                tab === id
                  ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-800 bg-navy-900 text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading admin console..." />
      ) : tab === 'reports' ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-700 bg-navy-900 px-3 py-2 text-xs text-white"
            >
              <option value="">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Under Review">Under Review</option>
              <option value="Verified">Verified</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>

          <div className="space-y-3">
            {reports.map((r) => (
              <div key={r.id} className="rounded-2xl border border-slate-800 bg-navy-900/90 p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-amber-300">{r.category}</span>
                      <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                        Severity: {r.severity}
                      </span>
                      <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-semibold text-cyan-300">
                        {r.status}
                      </span>
                      {r.flag_count > 0 && (
                        <span className="rounded-full bg-red-500/20 px-2 py-0.5 text-[10px] font-bold text-red-300">
                          Flagged {r.flag_count}x
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1 text-sm font-bold text-white">{r.title || r.category}</h3>
                    <p className="mt-1 text-xs text-slate-300">{r.description}</p>
                    <p className="mt-1 font-mono text-[11px] text-slate-400">
                      {r.location_name || 'No street name'} ({r.latitude.toFixed(5)}, {r.longitude.toFixed(5)})
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-slate-800 pt-3">
                  <input
                    type="text"
                    placeholder="Moderator note (optional)..."
                    value={modNotes[r.id] || ''}
                    onChange={(e) => setModNotes({ ...modNotes, [r.id]: e.target.value })}
                    className="min-w-[200px] flex-1 rounded-xl border border-slate-700 bg-navy-950 px-3 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => moderate(r.id, 'Under Review')}
                    className="inline-flex items-center gap-1 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-300"
                  >
                    <Eye className="h-3.5 w-3.5" /> Under Review
                  </button>
                  <button
                    type="button"
                    onClick={() => moderate(r.id, 'Verified')}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-navy-950"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Verify
                  </button>
                  <button
                    type="button"
                    onClick={() => moderate(r.id, 'Rejected')}
                    className="inline-flex items-center gap-1 rounded-xl bg-red-600/90 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : tab === 'duplicates' ? (
        <div className="space-y-3">
          {duplicatePairs.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-navy-900/70 p-6 text-sm text-slate-400">
              No spatial duplicate pairs detected within 150m.
            </div>
          ) : (
            duplicatePairs.map((pair, idx) => (
              <div key={idx} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-navy-900 p-4 text-xs">
                <div>
                  <p className="font-bold text-amber-300">
                    Potential Duplicate Cluster • {pair.category} ({pair.distanceMeters}m apart)
                  </p>
                  <p className="mt-1 font-mono text-slate-400">
                    Report A: {pair.reportA} | Report B: {pair.reportB}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => moderate(pair.reportB, 'Rejected', pair.reportA)}
                  className="rounded-xl bg-red-600/90 px-3 py-1.5 font-semibold text-white"
                >
                  Reject B as Duplicate of A
                </button>
              </div>
            ))
          )}
        </div>
      ) : tab === 'users' ? (
        <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-navy-900/90">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-slate-200">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-medium">{u.full_name || '—'}</td>
                  <td className="px-4 py-3">{u.email}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-cyan-500/15 px-2 py-0.5 text-[11px] font-semibold text-cyan-300">
                      {u.role}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-400">{new Date(u.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-3">
          {feedback.map((f) => (
            <div key={f.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-navy-900/90 p-4 text-xs">
              <div>
                <p className="font-semibold text-white">
                  {f.category} • Rating: {f.rating ?? 'N/A'}/5 • By {f.user_name || 'User'}
                </p>
                <p className="mt-1 text-slate-300">{f.message}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-slate-800 px-2.5 py-1 text-cyan-300">{f.status}</span>
                <button
                  type="button"
                  onClick={() => updateFeedback(f.id, 'Reviewed')}
                  className="rounded-lg border border-slate-700 px-2.5 py-1 text-slate-200 hover:border-cyan-400"
                >
                  Mark Reviewed
                </button>
                <button
                  type="button"
                  onClick={() => updateFeedback(f.id, 'Resolved')}
                  className="rounded-lg bg-emerald-500 px-2.5 py-1 font-semibold text-navy-950"
                >
                  Resolve
                </button>
              </div>
            </div>
          ))}
          {feedback.length === 0 && <p className="text-sm text-slate-400">No user feedback submitted yet.</p>}
        </div>
      )}
    </div>
  );
}
