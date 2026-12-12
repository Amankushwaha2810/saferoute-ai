export const GUARDIAN_STAGE = {
  IDLE: 'IDLE',
  ACTIVE: 'ACTIVE',
  REMINDER: 'REMINDER',
  GRACE: 'GRACE',
  ALERT_SENT: 'ALERT_SENT',
};

export const DEFAULT_GUARDIAN_CONFIG = {
  emergencyNumber: '112',
  graceSeconds: 0,
  bufferMinutes: 10,
  demoMode: true,
};

export function createInitialGuardianState() {
  return {
    stage: GUARDIAN_STAGE.IDLE,
    startedAtMs: null,
    deadlineMs: null,
    graceDeadlineMs: null,
    gracePeriodMs: DEFAULT_GUARDIAN_CONFIG.graceSeconds * 1000,
    twoMinWarningSent: false,
    riskTriggered: false,
    riskReason: null,
    destination: null,
    contacts: [],
    timeline: [],
    alertLogs: [],
  };
}

function appendTimeline(timeline, event, timestampMs) {
  return [
    ...timeline,
    {
      id: `${timestampMs}-${timeline.length}`,
      event,
      timestamp: new Date(timestampMs).toISOString(),
      timestampMs,
    },
  ];
}

export function startGuardianState(prevState, { durationMs, gracePeriodMs, destination, contacts, nowMs }) {
  const safeDurationMs = Math.max(5000, Number(durationMs) || 20 * 60 * 1000);
  const parsedGrace = Number(gracePeriodMs);
  const safeGraceMs = Number.isFinite(parsedGrace) && parsedGrace >= 0
    ? parsedGrace
    : DEFAULT_GUARDIAN_CONFIG.graceSeconds * 1000;
  const deadlineMs = nowMs + safeDurationMs;

  return {
    ...prevState,
    stage: GUARDIAN_STAGE.ACTIVE,
    startedAtMs: nowMs,
    deadlineMs,
    graceDeadlineMs: null,
    gracePeriodMs: safeGraceMs,
    twoMinWarningSent: safeDurationMs <= 120_000,
    riskTriggered: false,
    riskReason: null,
    destination: destination || null,
    contacts: Array.isArray(contacts) ? contacts : [],
    timeline: appendTimeline(
      [],
      safeDurationMs < 60_000
        ? `Guardian Mode started (${Math.round(safeDurationMs / 1000)}s check-in timer)`
        : `Guardian Mode started (${Math.round(safeDurationMs / 60000)} min check-in timer)`,
      nowMs
    ),
    alertLogs: [],
  };
}

export function extendGuardianState(state, extraMs = 10 * 60 * 1000, nowMs = Date.now()) {
  if (state.stage === GUARDIAN_STAGE.IDLE) return state;

  const base = Math.max(nowMs, state.deadlineMs || nowMs);
  const newDeadlineMs = base + extraMs;
  const remainingMs = newDeadlineMs - nowMs;

  return {
    ...state,
    stage: GUARDIAN_STAGE.ACTIVE,
    deadlineMs: newDeadlineMs,
    graceDeadlineMs: null,
    riskTriggered: false,
    riskReason: null,
    twoMinWarningSent: remainingMs <= 120_000,
    timeline: appendTimeline(
      state.timeline,
      `Timer extended by +${Math.round(extraMs / 60000)} min`,
      nowMs
    ),
  };
}

/**
 * Automatically accelerates escalation when unusual risk is detected
 * (e.g., off-route deviation, stationary delay, or high-risk hazard corridor).
 */
export function detectRiskState(state, reason, nowMs = Date.now()) {
  if (state.stage !== GUARDIAN_STAGE.ACTIVE || state.riskTriggered) {
    return { nextState: state, effects: [] };
  }

  const graceDeadlineMs = nowMs + state.gracePeriodMs;
  if (state.gracePeriodMs === 0) {
    return {
      nextState: {
        ...state,
        stage: GUARDIAN_STAGE.ALERT_SENT,
        deadlineMs: nowMs,
        graceDeadlineMs: nowMs,
        riskTriggered: true,
        riskReason: reason,
        timeline: appendTimeline(
          state.timeline,
          `Risk detected (${reason}) — Auto alert dispatched immediately`,
          nowMs
        ),
      },
      effects: ['TRIGGER_REMINDER', 'SEND_AUTO_ALERT'],
    };
  }

  return {
    nextState: {
      ...state,
      stage: GUARDIAN_STAGE.REMINDER,
      deadlineMs: nowMs,
      graceDeadlineMs,
      riskTriggered: true,
      riskReason: reason,
      timeline: appendTimeline(
        state.timeline,
        `Risk detected automatically: ${reason} — Fast check-in prompted`,
        nowMs
      ),
    },
    effects: ['TRIGGER_REMINDER'],
  };
}

export function skipToDemoDeadlineState(state, nowMs = Date.now()) {
  if (state.stage !== GUARDIAN_STAGE.ACTIVE) return state;
  return {
    ...state,
    deadlineMs: nowMs + 10_000,
    gracePeriodMs: 15_000,
    twoMinWarningSent: true,
    timeline: appendTimeline(
      state.timeline,
      'Demo fast-forward: deadline in 10s (15s grace period)',
      nowMs
    ),
  };
}

export function markSafeState(state, nowMs = Date.now()) {
  if (state.stage === GUARDIAN_STAGE.IDLE) return { nextState: state, effects: [] };
  const wasAlertSent = state.stage === GUARDIAN_STAGE.ALERT_SENT;
  const effects = wasAlertSent ? ['SEND_ALL_CLEAR'] : [];

  const nextState = {
    ...createInitialGuardianState(),
    timeline: appendTimeline(
      state.timeline,
      wasAlertSent ? 'Marked safe — All clear sent to contacts' : 'Marked safe — Guardian Mode stopped',
      nowMs
    ),
    alertLogs: state.alertLogs,
  };

  return { nextState, effects };
}

export function arrivedAtDestinationState(state, nowMs = Date.now()) {
  if (state.stage === GUARDIAN_STAGE.IDLE) return { nextState: state, effects: [] };
  const destName = state.destination?.name || state.destination?.display_name || 'Final destination';

  const nextState = {
    ...createInitialGuardianState(),
    timeline: appendTimeline(
      state.timeline,
      `Reached final destination (${destName}) — Arrival SMS sent automatically`,
      nowMs
    ),
    alertLogs: state.alertLogs,
  };

  return { nextState, effects: ['SEND_ARRIVED'] };
}

/**
 * Pure timestamp-based escalation tick.
 * Guarantees accurate stage transitions even after background tab throttling or page refresh.
 */
export function tickGuardianState(state, nowMs = Date.now()) {
  if (state.stage === GUARDIAN_STAGE.IDLE || state.stage === GUARDIAN_STAGE.ALERT_SENT) {
    return { nextState: state, effects: [] };
  }

  let next = state;
  const effects = [];

  if (next.stage === GUARDIAN_STAGE.ACTIVE && next.deadlineMs != null) {
    const remainingMs = next.deadlineMs - nowMs;

    if (remainingMs > 0 && remainingMs <= 120_000 && !next.twoMinWarningSent) {
      next = {
        ...next,
        twoMinWarningSent: true,
        timeline: appendTimeline(
          next.timeline,
          '2-min reminder: Arriving soon, check in when you reach',
          nowMs
        ),
      };
      effects.push('TWO_MIN_REMINDER');
    }

    if (nowMs >= next.deadlineMs) {
      const graceDeadlineMs = next.deadlineMs + next.gracePeriodMs;
      if (next.gracePeriodMs === 0) {
        next = {
          ...next,
          stage: GUARDIAN_STAGE.ALERT_SENT,
          graceDeadlineMs,
          timeline: appendTimeline(
            next.timeline,
            'Check-in time exceeded — Auto alert dispatched immediately',
            nowMs
          ),
        };
        effects.push('TRIGGER_REMINDER', 'SEND_AUTO_ALERT');
        return { nextState: next, effects };
      }

      next = {
        ...next,
        stage: GUARDIAN_STAGE.REMINDER,
        graceDeadlineMs,
        timeline: appendTimeline(
          next.timeline,
          'Check-in time exceeded — Prompting user',
          nowMs
        ),
      };
      effects.push('TRIGGER_REMINDER');
    }
  }

  if (next.stage === GUARDIAN_STAGE.REMINDER && next.deadlineMs != null && next.graceDeadlineMs != null) {
    const graceEnterOffset = Math.min(3000, Math.floor(next.gracePeriodMs / 3));
    if (nowMs >= next.graceDeadlineMs) {
      next = {
        ...next,
        stage: GUARDIAN_STAGE.ALERT_SENT,
        timeline: appendTimeline(
          next.timeline,
          'Grace period expired — Auto alert dispatched to relative(s)',
          nowMs
        ),
      };
      effects.push('SEND_AUTO_ALERT');
      return { nextState: next, effects };
    }
    if (nowMs >= next.deadlineMs + graceEnterOffset) {
      next = {
        ...next,
        stage: GUARDIAN_STAGE.GRACE,
        timeline: appendTimeline(
          next.timeline,
          `Grace period started (${Math.round(next.gracePeriodMs / 1000)}s countdown)`,
          nowMs
        ),
      };
      effects.push('ENTER_GRACE');
    }
  }

  if (next.stage === GUARDIAN_STAGE.GRACE && next.graceDeadlineMs != null) {
    if (nowMs >= next.graceDeadlineMs) {
      next = {
        ...next,
        stage: GUARDIAN_STAGE.ALERT_SENT,
        timeline: appendTimeline(
          next.timeline,
          'Grace period expired — Auto alert dispatched to relative(s)',
          nowMs
        ),
      };
      effects.push('SEND_AUTO_ALERT');
    }
  }

  return { nextState: next, effects };
}
