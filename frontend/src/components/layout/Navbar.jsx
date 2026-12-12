import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Compass,
  Flag,
  LogOut,
  Menu,
  Navigation,
  PhoneIncoming,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Siren,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { FAKECALL_PHASE, useFakeCall } from '../../fakecall/FakeCallContext';
import { useGuardian } from '../../guardian/GuardianContext';

export default function Navbar({ onTriggerSOS }) {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const { setModalOpen: openFakeCallModal, phase: fakeCallPhase, remainingSec: fakeCallRem } = useFakeCall();
  const { isGuardianActive } = useGuardian();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    ...(isAuthenticated ? [{ to: '/dashboard', label: 'Dashboard', icon: Navigation }] : []),
    { to: '/explore', label: 'Explore Map', icon: Compass },
    { to: '/reports', label: 'Safety Reports', icon: Flag },
    { to: '/analytics', label: 'Analytics', icon: BarChart3 },
    { to: '/emergency', label: 'Emergency', icon: Siren },
    ...(isAdmin ? [{ to: '/admin', label: 'Admin', icon: ShieldAlert }] : []),
  ];

  async function handleLogout() {
    await logout();
    navigate('/');
    setMobileOpen(false);
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-navy-950/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-emerald-500 text-navy-950 shadow-glow transition-transform group-hover:scale-105">
            <Shield className="h-5 w-5 stroke-[2.4]" />
          </div>
          <div>
            <span className="text-base font-bold tracking-tight text-white">
              SafeRoute <span className="text-cyan-400">AI</span>
            </span>
            <p className="hidden text-[10px] tracking-wide text-slate-400 sm:block">
              Night Travel Safety &amp; Navigation
            </p>
          </div>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-cyan-500/15 text-cyan-300'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          {isGuardianActive && (
            <Link
              to={isAuthenticated ? '/dashboard' : '/explore'}
              className="flex items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Guardian ON
            </Link>
          )}
          <button
            type="button"
            onClick={() => openFakeCallModal(true)}
            className="flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/20"
          >
            <PhoneIncoming className="h-3.5 w-3.5" />
            {fakeCallPhase === FAKECALL_PHASE.SCHEDULED ? `Call (${fakeCallRem}s)` : 'Fake Call'}
          </button>
          {onTriggerSOS && (
            <button
              type="button"
              onClick={onTriggerSOS}
              className="flex items-center gap-1.5 rounded-xl bg-red-600/90 px-3.5 py-2 text-xs font-bold tracking-wide text-white shadow-danger transition hover:bg-red-500"
            >
              <Siren className="h-4 w-4" />
              SOS
            </button>
          )}

          {isAuthenticated ? (
            <div className="flex items-center gap-2">
              <Link
                to="/profile"
                className="flex items-center gap-2 rounded-xl border border-slate-800 bg-navy-900 px-3 py-1.5 text-sm text-slate-200 transition hover:border-cyan-500/40"
              >
                <User className="h-4 w-4 text-cyan-400" />
                <span className="max-w-[120px] truncate">{user?.full_name || user?.email}</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                title="Logout"
                className="rounded-xl border border-slate-800 bg-navy-900 p-2 text-slate-400 transition hover:border-red-500/40 hover:text-red-300"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="rounded-xl px-3.5 py-2 text-sm font-medium text-slate-300 transition hover:bg-slate-800/60 hover:text-white"
              >
                Login
              </Link>
              <Link
                to="/register"
                className="rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 px-4 py-2 text-sm font-semibold text-navy-950 shadow-glow transition hover:opacity-95"
              >
                Register
              </Link>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <button
            type="button"
            onClick={() => openFakeCallModal(true)}
            className="flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2 py-1.5 text-xs font-semibold text-cyan-200"
          >
            <PhoneIncoming className="h-3.5 w-3.5" />
            {fakeCallPhase === FAKECALL_PHASE.SCHEDULED ? `${fakeCallRem}s` : 'Call'}
          </button>
          {onTriggerSOS && (
            <button
              type="button"
              onClick={onTriggerSOS}
              className="flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-bold text-white"
            >
              <Siren className="h-3.5 w-3.5" /> SOS
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            className="rounded-lg border border-slate-800 p-2 text-slate-300"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-slate-800 bg-navy-950 px-4 py-3 md:hidden">
          <div className="flex flex-col gap-1">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium ${
                    isActive ? 'bg-cyan-500/15 text-cyan-300' : 'text-slate-300'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
            <div className="mt-2 border-t border-slate-800 pt-2">
              {isAuthenticated ? (
                <div className="flex flex-col gap-1">
                  <Link
                    to="/profile"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-200"
                  >
                    <User className="h-4 w-4 text-cyan-400" />
                    Profile ({user?.full_name || user?.email})
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-red-300"
                  >
                    <LogOut className="h-4 w-4" />
                    Logout
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 rounded-lg border border-slate-700 py-2 text-center text-sm font-medium text-slate-200"
                  >
                    Login
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 rounded-lg bg-cyan-500 py-2 text-center text-sm font-semibold text-navy-950"
                  >
                    Register
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
