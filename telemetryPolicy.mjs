export const CONSENT_KEY = 'cardswipers.optional-telemetry.v1';
export const CONSENT_EVENT = 'cardswipers:telemetry-consent';

export function optionalTelemetryAllowed(storage = globalThis.localStorage) {
  if (globalThis.navigator?.globalPrivacyControl === true) return false;
  try { return storage?.getItem(CONSENT_KEY) === 'allowed'; } catch { return false; }
}

export function saveTelemetryPreference(allowed, storage = globalThis.localStorage) {
  storage.setItem(CONSENT_KEY, allowed ? 'allowed' : 'denied');
  globalThis.dispatchEvent?.(new Event(CONSENT_EVENT));
}

export function minimizeDiagnosticEvent(event) {
  const clean = {};
  for (const key of ['event_id', 'timestamp', 'level', 'platform', 'release', 'environment']) {
    if (typeof event[key] === 'string' || typeof event[key] === 'number') clean[key] = event[key];
  }
  if (event.exception?.values?.length) clean.exception = { values: event.exception.values.slice(0, 5).map((entry) => ({ type: /^[A-Za-z][A-Za-z0-9.]{0,79}$/.test(entry.type || '') ? entry.type : 'Error', value: 'Application error; details removed for privacy.' })) };
  return clean;
}