import test from 'node:test';
import assert from 'node:assert/strict';
import { auditComplianceEnvironment } from './complianceConfig.mjs';

test('public Firebase and RevenueCat SDK keys are not confused with server secrets', () => {
  const result = auditComplianceEnvironment({ VITE_BANKROLL_FIREBASE_API_KEY: 'public', VITE_BANKROLL_REVENUECAT_IOS_KEY: 'appl_public' });
  assert.deepEqual(result.errors, []);
  assert.ok(result.needsReview.some((item) => item.includes('counsel')));
});

test('frontend private keys and production App Check debug config fail the check without values', () => {
  const result = auditComplianceEnvironment({ VITE_OPENAI_API_KEY: 'do-not-print', VITE_REVENUECAT_SECRET_KEY: 'do-not-print', VITE_FIREBASE_APPCHECK_DEBUG_TOKEN: 'do-not-print' });
  assert.equal(result.errors.length, 3);
  assert.ok(!JSON.stringify(result).includes('do-not-print'));
});