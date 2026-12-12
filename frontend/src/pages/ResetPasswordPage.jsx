import { useState } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, Loader2, Lock, Mail } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function ResetPasswordPage() {
  const { resetPassword, authProvider } = useAuth();
  const { addToast } = useToast();

  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [doneMessage, setDoneMessage] = useState('');
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setDoneMessage('');
    setSubmitting(true);
    try {
      const res = await resetPassword({ email, new_password: newPassword });
      setDoneMessage(res.message || 'Password reset completed.');
      addToast('Password reset request processed.', 'success');
    } catch (err) {
      setError(err.message || 'Reset failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-navy-950 px-4 py-12">
      <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-navy-900/90 p-7 shadow-2xl">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">Reset Password</h1>
            <p className="text-xs text-slate-400">
              {authProvider === 'supabase'
                ? 'Receive a password recovery link via email'
                : 'Update your account password in local mode'}
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
            {error}
          </div>
        )}
        {doneMessage && (
          <div className="mt-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
            {doneMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase text-slate-400">Email</label>
            <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-navy-950 px-3 py-2.5">
              <Mail className="h-4 w-4 text-slate-400" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
              />
            </div>
          </div>

          {authProvider !== 'supabase' && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase text-slate-400">New Password</label>
              <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-navy-950 px-3 py-2.5">
                <Lock className="h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 py-3 text-sm font-bold text-navy-950 hover:bg-cyan-400 disabled:opacity-50"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Reset Password
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-400">
          Back to{' '}
          <Link to="/login" className="font-semibold text-cyan-400">
            Login
          </Link>
        </p>
      </div>
    </div>
  );
}
