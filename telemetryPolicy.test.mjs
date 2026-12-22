import test from 'node:test';
import assert from 'node:assert/strict';
import { CONSENT_KEY, minimizeDiagnosticEvent, optionalTelemetryAllowed, saveTelemetryPreference } from './telemetryPolicy.mjs';

test('optional telemetry requires explicit saved opt-in and fails closed', () => {
  assert.equal(optionalTelemetryAllowed({ getItem: () => null }), false);
  assert.equal(optionalTelemetryAllowed({ getItem: () => 'allowed' }), true);
  assert.equal(optionalTelemetryAllowed({ getItem: () => 'true' }), false);
  assert.equal(optionalTelemetryAllowed({ getItem: () => { throw new Error('Unavailable'); } }), false);
  let saved;
  saveTelemetryPreference(false, { setItem: (key, value) => { saved = [key, value]; } });
  assert.deepEqual(saved, [CONSENT_KEY, 'denied']);
});

test('diagnostic minimization discards PII, messages, URLs, payloads, and session details', () => {
  const event = minimizeDiagnosticEvent({ level: 'error', release: '1', user: { email: 'private@example.com' }, request: { url: '/?token=secret' }, breadcrumbs: [{ message: 'private' }], extra: { password: 'secret' }, contexts: { replay: 'session' }, message: 'private', exception: { values: [{ type: 'TypeError', value: 'private', stacktrace: { frames: [{ filename: '/?token=secret' }] } }] } });
  assert.deepEqual(event, { level: 'error', release: '1', exception: { values: [{ type: 'TypeError', value: 'Application error; details removed for privacy.' }] } });
  assert.ok(!JSON.stringify(event).includes('secret'));
  assert.ok(!JSON.stringify(event).includes('private'));
});

test('Global Privacy Control overrides a previous optional-telemetry opt-in', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  try {
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { globalPrivacyControl: true } });
    assert.equal(optionalTelemetryAllowed({ getItem: () => 'allowed' }), false);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'navigator', descriptor);
    else delete globalThis.navigator;
  }
});