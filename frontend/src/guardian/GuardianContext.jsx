import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_GUARDIAN_CONFIG,
  GUARDIAN_STAGE,
  arrivedAtDestinationState,
  createInitialGuardianState,
  detectRiskState,
  extendGuardianState,
  markSafeState,
  skipToDemoDeadlineState,
  startGuardianState,
  tickGuardianState,
} from './guardianMachine';
import {
  playGuardianChime,
  sendAlert,
  triggerGuardianNotification,
  vibrateGuardian,
} from './alertAdapter';
import { haversineMeters } from '../lib/geo';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';

const STATE_STORAGE_KEY = 'saferoute_guardian_state_v1';
const CONFIG_STORAGE_KEY = 'saferoute_guardian_config_v1';
const TRAIL_STORAGE_KEY = 'saferoute_guardian_trail_v1';

const GuardianContext = createContext(null);

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function GuardianProvider({ children }) {
  const { user, isAuthenticated } = useAuth();
  const { addToast } = useToast();

  const [config, setConfig] = useState(() => ({
    ...DEFAULT_GUARDIAN_CONFIG,
    ...loadJson(CONFIG_STORAGE_KEY, {}),
  }));
  const [state, setState] = useState(() => ({
    ...createInitialGuardianState(),
    ...loadJson(STATE_STORAGE_KEY, {}),
  }));
  const [trail, setTrail] = useState(() => loadJson(TRAIL_STORAGE_KEY, []));
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [setupOpen, setSetupOpen] = useState(false);
  const [setupContext, setSetupContext] = useState({ estimatedMinutes: null, destination: null });
  const [availableContacts, setAvailableContacts] = useState([]);
  const [lastArrivalReceipt, setLastArrivalReceipt] = useState(null);

  const stateRef = useRef(state);
  const trailRef = useRef(trail);
  const lastMovementRef = useRef({ lat: null, lng: null, movedAtMs: Date.now() });
  stateRef.current = state;
  trailRef.current = trail;

  useEffect(() => {
    try {
      localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
  }, [state]);

  useEffect(() => {
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // ignore
    }
  }, [config]);

  useEffect(() => {
    try {
      localStorage.setItem(TRAIL_STORAGE_KEY, JSON.stringify(trail));
    } catch {
      // ignore
    }
  }, [trail]);

  const loadContacts = useCallback(async () => {
    if (!isAuthenticated) {
      setAvailableContacts([]);
      return;
    }
    try {
      const [trustedRes, emergRes] = await Promise.all([
        apiRequest('/emergency/trusted').catch(() => ({ contacts: [] })),
        apiRequest('/emergency/contacts').catch(() => ({ contacts: [] })),
      ]);
      const combined = [
        ...(trustedRes.contacts || []).map((c) => ({ ...c, source: 'Trusted' })),
        ...(emergRes.contacts || []).map((c) => ({ ...c, source: 'Emergency' })),
      ];
      setAvailableContacts(combined);
    } catch {
      // non-fatal
    }
  }, [isAuthenticated]);

  useEffect(() => {
    loadContacts();
  }, [loadContacts]);

  const handleEffects = useCallback(
    async (effects, currentState) => {
      for (const eff of effects) {
        if (eff === 'TWO_MIN_REMINDER') {
          addToast('Arriving soon — check in when you reach your destination.', 'info', 6000);
          triggerGuardianNotification(
            'SafeRoute Guardian: Arriving Soon',
            '2 minutes remaining until your check-in deadline.'
          );
        } else if (eff === 'TRIGGER_REMINDER') {
          playGuardianChime();
          vibrateGuardian();
          triggerGuardianNotification(
            currentState.riskReason
              ? `Risk Detected: ${currentState.riskReason}`
              : 'Have you arrived safely?',
            'Confirm you are safe or your relative will be alerted automatically.'
          );
        } else if (eff === 'SEND_AUTO_ALERT') {
          const latestTrail = trailRef.current;
          const lastLoc = latestTrail[latestTrail.length - 1] || null;
          const reason = currentState.riskReason
            ? `risk detected: ${currentState.riskReason}`
            : 'missed check-in';
          const result = await sendAlert({
            userName: user?.full_name || user?.email || 'SafeRoute Traveler',
            destination: currentState.destination,
            reason,
            lastLocation: lastLoc,
            trail: latestTrail,
            contacts: currentState.contacts,
            trackingUrl: `${window.location.origin}/explore`,
            type: 'ALERT',
          });
          setState((prev) => ({
            ...prev,
            alertLogs: [...(prev.alertLogs || []), ...result.logs],
          }));
          const names = (currentState.contacts || []).map((c) => `${c.name}${c.phone ? ` (${c.phone})` : ''}`).join(', ');
          addToast(
            `Guardian alert sent to ${names || `${result.dispatchedCount} contact(s)`}.`,
            'error',
            8000
          );
        } else if (eff === 'SEND_ALL_CLEAR') {
          const latestTrail = trailRef.current;
          const lastLoc = latestTrail[latestTrail.length - 1] || null;
          const result = await sendAlert({
            userName: user?.full_name || user?.email || 'SafeRoute Traveler',
            destination: currentState.destination,
            reason: 'all clear',
            lastLocation: lastLoc,
            trail: latestTrail,
            contacts: currentState.contacts,
            trackingUrl: `${window.location.origin}/explore`,
            type: 'ALL_CLEAR',
          });
          setState((prev) => ({
            ...prev,
            alertLogs: [...(prev.alertLogs || []), ...result.logs],
          }));
          addToast('All clear message sent to your relative(s).', 'success');
        } else if (eff === 'SEND_ARRIVED') {
          const latestTrail = trailRef.current;
          const lastLoc = latestTrail[latestTrail.length - 1] || null;
          const result = await sendAlert({
            userName: user?.full_name || user?.email || 'SafeRoute Traveler',
            destination: currentState.destination,
            reason: 'arrived safely at final destination',
            lastLocation: lastLoc,
            trail: latestTrail,
            contacts: currentState.contacts,
            trackingUrl: `${window.location.origin}/explore`,
            type: 'ARRIVED',
          });
          playGuardianChime();
          triggerGuardianNotification(
            'Reached Final Destination',
            'Arrival SMS sent automatically to your preferable contact.'
          );
          setLastArrivalReceipt({
            destination: currentState.destination?.name || 'Final destination',
            logs: result.logs,
            at: new Date().toISOString(),
          });
          const names = (currentState.contacts || [])
            .map((c) => `${c.name}${c.phone ? ` (${c.phone})` : ''}`)
            .join(', ');
          addToast(
            `Reached destination! Arrival SMS sent automatically to ${names || 'your contact'}.`,
            'success',
            8000
          );
        }
      }
    },
    [addToast, user]
  );

  const arriveAtDestination = useCallback(() => {
    const now = Date.now();
    const prev = stateRef.current;
    const { nextState, effects } = arrivedAtDestinationState(prev, now);
    if (nextState !== prev) {
      setState(nextState);
      if (effects.length > 0) handleEffects(effects, prev);
    }
  }, [handleEffects]);

  const detectRisk = useCallback(
    (reason) => {
      const now = Date.now();
      const { nextState, effects } = detectRiskState(stateRef.current, reason, now);
      if (nextState !== stateRef.current) {
        setNowMs(now);
        setState(nextState);
        if (effects.length > 0) handleEffects(effects, nextState);
      }
    },
    [handleEffects]
  );

  const recordLocationPoint = useCallback(
    (coords) => {
      if (!coords || coords.lat == null || coords.lng == null) return;
      const now = Date.now();
      const prevMove = lastMovementRef.current;
      const movedEnough =
        prevMove.lat == null ||
        Math.abs(prevMove.lat - coords.lat) > 0.00018 ||
        Math.abs(prevMove.lng - coords.lng) > 0.00018;

      if (movedEnough) {
        lastMovementRef.current = { lat: coords.lat, lng: coords.lng, movedAtMs: now };
      } else if (
        stateRef.current.stage === GUARDIAN_STAGE.ACTIVE &&
        stateRef.current.destination &&
        now - (stateRef.current.startedAtMs || now) > 60_000 &&
        now - prevMove.movedAtMs > 180_000
      ) {
        // Automatic stationary delay detection (>3 min without moving while trip active)
        detectRisk('No movement detected for 3+ minutes during trip');
      }

      // Automatic final-destination arrival detection (within 80 meters of destination)
      const dest = stateRef.current.destination;
      if (
        stateRef.current.stage !== GUARDIAN_STAGE.IDLE &&
        dest?.lat != null &&
        dest?.lng != null &&
        now - (stateRef.current.startedAtMs || now) > 5000
      ) {
        const distToDest = haversineMeters(coords.lat, coords.lng, dest.lat, dest.lng);
        if (distToDest <= 80) {
          arriveAtDestination();
        }
      }

      setTrail((prev) => {
        const last = prev[prev.length - 1];
        if (last && Math.abs(last.lat - coords.lat) < 0.00005 && Math.abs(last.lng - coords.lng) < 0.00005) {
          return prev;
        }
        const next = [
          ...prev,
          {
            lat: Number(coords.lat.toFixed(6)),
            lng: Number(coords.lng.toFixed(6)),
            timestamp: new Date().toISOString(),
          },
        ];
        return next.slice(-10);
      });
    },
    [detectRisk]
  );

  // GPS trail watcher while Guardian Mode is active (keeps sharing even after auto alert until marked safe)
  useEffect(() => {
    if (state.stage === GUARDIAN_STAGE.IDLE || !navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        recordLocationPoint({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [state.stage, recordLocationPoint]);

  // 1-second timestamp tick (resilient across background tabs & page reloads)
  useEffect(() => {
    if (state.stage === GUARDIAN_STAGE.IDLE) return;
    const id = setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      const { nextState, effects } = tickGuardianState(stateRef.current, t);
      if (nextState !== stateRef.current) {
        setState(nextState);
      }
      if (effects.length > 0) {
        handleEffects(effects, nextState);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [state.stage, handleEffects]);

  // Immediate catch-up check on mount / visibility change
  useEffect(() => {
    function syncNow() {
      if (stateRef.current.stage === GUARDIAN_STAGE.IDLE) return;
      const t = Date.now();
      setNowMs(t);
      const { nextState, effects } = tickGuardianState(stateRef.current, t);
      if (nextState !== stateRef.current) setState(nextState);
      if (effects.length > 0) handleEffects(effects, nextState);
    }
    syncNow();
    document.addEventListener('visibilitychange', syncNow);
    return () => document.removeEventListener('visibilitychange', syncNow);
  }, [handleEffects]);

  const openGuardianSetup = useCallback(
    ({ estimatedMinutes = null, destination = null } = {}) => {
      loadContacts();
      setSetupContext({ estimatedMinutes, destination });
      setSetupOpen(true);
    },
    [loadContacts]
  );

  const startGuardian = useCallback(
    async ({ minutes, durationSeconds, graceSecondsOverride, destination, contacts }) => {
      if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
      const now = Date.now();
      lastMovementRef.current = { lat: null, lng: null, movedAtMs: now };
      setNowMs(now);

      const durationMs =
        durationSeconds != null
          ? Number(durationSeconds) * 1000
          : (Number(minutes) || 20) * 60 * 1000;
      const effectiveGraceSec =
        graceSecondsOverride != null ? Number(graceSecondsOverride) : Number(config.graceSeconds ?? 15);

      const next = startGuardianState(stateRef.current, {
        durationMs,
        gracePeriodMs: effectiveGraceSec * 1000,
        destination,
        contacts,
        nowMs: now,
      });
      setLastArrivalReceipt(null);
      setState(next);
      setSetupOpen(false);
      const label = durationMs < 60_000 ? `${Math.round(durationMs / 1000)} sec` : `${Math.round(durationMs / 60000)} min`;
      addToast(
        effectiveGraceSec === 0
          ? `Guardian Mode ON (${label} • instant auto-SMS on timeout or arrival).`
          : `Guardian Mode ON (${label} • ${effectiveGraceSec}s grace auto-SMS).`,
        'success'
      );
    },
    [config.graceSeconds, addToast]
  );

  const extendGuardian = useCallback(
    (extraMinutes = 10) => {
      const now = Date.now();
      setNowMs(now);
      setState((prev) => extendGuardianState(prev, extraMinutes * 60 * 1000, now));
      addToast(`Check-in timer extended by +${extraMinutes} min.`, 'info');
    },
    [addToast]
  );

  const markSafe = useCallback(() => {
    const now = Date.now();
    const prev = stateRef.current;
    const { nextState, effects } = markSafeState(prev, now);
    setState(nextState);
    if (effects.length > 0) {
      handleEffects(effects, prev);
    } else {
      addToast('Marked safe. Guardian Mode stopped.', 'success');
    }
  }, [addToast, handleEffects]);

  const skipToDemoDeadline = useCallback(() => {
    const now = Date.now();
    setNowMs(now);
    setState((prev) => skipToDemoDeadlineState(prev, now));
    addToast('Demo skip: check-in deadline in 10s (15s grace period).', 'warning');
  }, [addToast]);

  const updateConfig = useCallback((partial) => {
    setConfig((prev) => ({ ...prev, ...partial }));
  }, []);

  return (
    <GuardianContext.Provider
      value={{
        state,
        config,
        trail,
        nowMs,
        setupOpen,
        setSetupOpen,
        setupContext,
        availableContacts,
        isGuardianActive: state.stage !== GUARDIAN_STAGE.IDLE,
        openGuardianSetup,
        startGuardian,
        extendGuardian,
        markSafe,
        arriveAtDestination,
        lastArrivalReceipt,
        clearArrivalReceipt: () => setLastArrivalReceipt(null),
        detectRisk,
        skipToDemoDeadline,
        recordLocationPoint,
        updateConfig,
        loadContacts,
      }}
    >
      {children}
    </GuardianContext.Provider>
  );
}

export function useGuardian() {
  const ctx = useContext(GuardianContext);
  if (!ctx) throw new Error('useGuardian must be used within GuardianProvider');
  return ctx;
}
