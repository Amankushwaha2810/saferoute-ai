import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GUARDIAN_STAGE,
  arrivedAtDestinationState,
  createInitialGuardianState,
  detectRiskState,
  extendGuardianState,
  markSafeState,
  skipToDemoDeadlineState,
  startGuardianState,
  tickGuardianState,
} from './guardianMachine.js';

const CONTACTS = [{ id: '1', name: 'Meera Nair', phone: '+91-9800000099' }];

test('Guardian lifecycle: ACTIVE -> 2-min reminder -> REMINDER -> GRACE -> ALERT_SENT', () => {
  const t0 = 1_700_000_000_000;
  let state = startGuardianState(createInitialGuardianState(), {
    durationMs: 10 * 60 * 1000,
    gracePeriodMs: 15 * 1000,
    destination: { name: 'India Gate', lat: 28.6129, lng: 77.2295 },
    contacts: CONTACTS,
    nowMs: t0,
  });

  assert.equal(state.stage, GUARDIAN_STAGE.ACTIVE);
  assert.equal(state.twoMinWarningSent, false);

  // At 8m30s elapsed (1m30s remaining) -> triggers 2-min reminder
  let tick = tickGuardianState(state, t0 + 8.5 * 60 * 1000);
  state = tick.nextState;
  assert.equal(state.stage, GUARDIAN_STAGE.ACTIVE);
  assert.equal(state.twoMinWarningSent, true);
  assert.deepEqual(tick.effects, ['TWO_MIN_REMINDER']);

  // At deadline (10m) -> enters REMINDER
  tick = tickGuardianState(state, t0 + 10 * 60 * 1000);
  state = tick.nextState;
  assert.equal(state.stage, GUARDIAN_STAGE.REMINDER);
  assert.ok(tick.effects.includes('TRIGGER_REMINDER'));

  // 4s past deadline -> enters GRACE
  tick = tickGuardianState(state, t0 + 10 * 60 * 1000 + 4000);
  state = tick.nextState;
  assert.equal(state.stage, GUARDIAN_STAGE.GRACE);
  assert.ok(tick.effects.includes('ENTER_GRACE'));

  // 15s past deadline -> enters ALERT_SENT automatically
  tick = tickGuardianState(state, t0 + 10 * 60 * 1000 + 15000);
  state = tick.nextState;
  assert.equal(state.stage, GUARDIAN_STAGE.ALERT_SENT);
  assert.deepEqual(tick.effects, ['SEND_AUTO_ALERT']);
});

test('Instant timeout (0s grace) dispatches alert immediately when deadline exceeded', () => {
  const t0 = 1_700_000_000_000;
  const state = startGuardianState(createInitialGuardianState(), {
    durationMs: 60 * 1000,
    gracePeriodMs: 0,
    contacts: CONTACTS,
    nowMs: t0,
  });

  const tick = tickGuardianState(state, t0 + 60 * 1000);
  assert.equal(tick.nextState.stage, GUARDIAN_STAGE.ALERT_SENT);
  assert.deepEqual(tick.effects, ['TRIGGER_REMINDER', 'SEND_AUTO_ALERT']);
});

test('Automatic risk detection escalates ACTIVE state immediately', () => {
  const t0 = 1_700_000_000_000;
  const state = startGuardianState(createInitialGuardianState(), {
    durationMs: 20 * 60 * 1000,
    gracePeriodMs: 15 * 1000,
    contacts: CONTACTS,
    nowMs: t0,
  });

  const { nextState, effects } = detectRiskState(state, 'Off-route by 200m', t0 + 30_000);
  assert.equal(nextState.stage, GUARDIAN_STAGE.REMINDER);
  assert.equal(nextState.riskTriggered, true);
  assert.equal(nextState.riskReason, 'Off-route by 200m');
  assert.deepEqual(effects, ['TRIGGER_REMINDER']);
});

test('Background catch-up: jumping directly past deadline + grace dispatches auto alert', () => {
  const t0 = 1_700_000_000_000;
  const state = startGuardianState(createInitialGuardianState(), {
    durationMs: 5 * 60 * 1000,
    gracePeriodMs: 15 * 1000,
    contacts: CONTACTS,
    nowMs: t0,
  });

  const tick = tickGuardianState(state, t0 + 6 * 60 * 1000);
  assert.equal(tick.nextState.stage, GUARDIAN_STAGE.ALERT_SENT);
  assert.ok(tick.effects.includes('SEND_AUTO_ALERT'));
});

test('Extend time resets escalation and riskTriggered back to ACTIVE', () => {
  const t0 = 1_700_000_000_000;
  let state = startGuardianState(createInitialGuardianState(), {
    durationMs: 5 * 60 * 1000,
    gracePeriodMs: 15 * 1000,
    contacts: CONTACTS,
    nowMs: t0,
  });

  state = tickGuardianState(state, t0 + 5 * 60 * 1000 + 4000).nextState;
  assert.equal(state.stage, GUARDIAN_STAGE.GRACE);

  const extended = extendGuardianState(state, 10 * 60 * 1000, t0 + 5 * 60 * 1000 + 5000);
  assert.equal(extended.stage, GUARDIAN_STAGE.ACTIVE);
  assert.equal(extended.graceDeadlineMs, null);
  assert.equal(extended.riskTriggered, false);
  assert.ok(extended.deadlineMs > t0 + 15 * 60 * 1000);
});

test('Mark Safe stops timer and emits SEND_ALL_CLEAR only after ALERT_SENT', () => {
  const t0 = 1_700_000_000_000;
  const state = startGuardianState(createInitialGuardianState(), {
    durationMs: 5 * 60 * 1000,
    gracePeriodMs: 15 * 1000,
    contacts: CONTACTS,
    nowMs: t0,
  });

  const earlySafe = markSafeState(state, t0 + 1000);
  assert.equal(earlySafe.nextState.stage, GUARDIAN_STAGE.IDLE);
  assert.deepEqual(earlySafe.effects, []);

  const alerted = tickGuardianState(state, t0 + 6 * 60 * 1000).nextState;
  assert.equal(alerted.stage, GUARDIAN_STAGE.ALERT_SENT);

  const lateSafe = markSafeState(alerted, t0 + 6.5 * 60 * 1000);
  assert.equal(lateSafe.nextState.stage, GUARDIAN_STAGE.IDLE);
  assert.deepEqual(lateSafe.effects, ['SEND_ALL_CLEAR']);
});

test('Demo skip fast-forwards deadline to +10s and grace to 15s', () => {
  const t0 = 1_700_000_000_000;
  const state = startGuardianState(createInitialGuardianState(), {
    durationMs: 30 * 60 * 1000,
    gracePeriodMs: 60 * 1000,
    contacts: CONTACTS,
    nowMs: t0,
  });

  const skipped = skipToDemoDeadlineState(state, t0 + 5000);
  assert.equal(skipped.deadlineMs, t0 + 15000);
  assert.equal(skipped.gracePeriodMs, 15000);
});

test('Reaching final destination stops Guardian Mode and emits SEND_ARRIVED', () => {
  const t0 = 1_700_000_000_000;
  const state = startGuardianState(createInitialGuardianState(), {
    durationMs: 20 * 60 * 1000,
    gracePeriodMs: 0,
    destination: { name: 'India Gate', lat: 28.6129, lng: 77.2295 },
    contacts: CONTACTS,
    nowMs: t0,
  });

  const res = arrivedAtDestinationState(state, t0 + 10 * 60 * 1000);
  assert.equal(res.nextState.stage, GUARDIAN_STAGE.IDLE);
  assert.deepEqual(res.effects, ['SEND_ARRIVED']);
  assert.ok(res.nextState.timeline.some((e) => e.event.includes('Reached final destination')));
});
