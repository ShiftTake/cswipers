import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { hasRecentPhoneLogin, primaryProvider, signInMethods, validatedSMSCode, validatePhoneNumber } from './bankrollAuthPolicy.mjs';

test('provider selection is deterministic and ignores unknown and anonymous identities', () => {
  assert.equal(primaryProvider(null), null);
  assert.deepEqual(signInMethods({ isAnonymous: true, providerData: [{ providerId: 'phone' }] }), []);
  assert.equal(primaryProvider({ providerData: [{ providerId: 'google.com' }] }), 'google.com');
  assert.equal(primaryProvider({ providerData: [{ providerId: 'apple.com' }] }), 'apple.com');
  assert.equal(primaryProvider({ providerData: [{ providerId: 'phone' }] }), 'phone');
  assert.deepEqual(signInMethods({ providerData: [{ providerId: 'google.com' }, { providerId: 'password' }, { providerId: 'google.com' }, { providerId: 'unknown' }] }), ['password', 'google.com']);
});

test('phone numbers require E.164 and SMS codes preserve leading zeroes', () => {
  assert.equal(validatePhoneNumber(' +16505550101 '), '+16505550101');
  assert.equal(validatePhoneNumber('+123456789012345'), '+123456789012345');
  for (const value of ['', '16505550101', '+06505550101', '+1', '+1234567890123456', '+1 6505550101', null, 16505550101]) assert.throws(() => validatePhoneNumber(value), { code: 'auth/invalid-phone-number' });
  assert.equal(validatedSMSCode(' 001234 '), '001234');
  for (const value of ['', '12345', '1234567', 'abcdef', '123 45', null, 123456]) assert.throws(() => validatedSMSCode(value), { code: 'auth/invalid-verification-code' });
});

test('phone deletion requires a recent non-future sign-in and a linked phone provider', () => {
  const now = Date.parse('2026-12-22T12:00:00Z');
  const user = { providerData: [{ providerId: 'phone' }], metadata: { lastSignInTime: new Date(now - 240000).toISOString() } };
  assert.equal(hasRecentPhoneLogin(user, now), true);
  assert.equal(hasRecentPhoneLogin(user, now + 1), false);
  assert.equal(hasRecentPhoneLogin({ ...user, metadata: { lastSignInTime: new Date(now + 1).toISOString() } }, now), false);
  assert.equal(hasRecentPhoneLogin({ ...user, metadata: {} }, now), false);
  assert.equal(hasRecentPhoneLogin({ ...user, providerData: [] }, now), false);
});

async function checkIdentityContract() {
  const { default: assert } = await import('node:assert/strict');
  const { readFile } = await import('node:fs/promises');
  const { SourceTextModule, SyntheticModule } = await import('node:vm');
  const policy = await import('./bankrollAuthPolicy.mjs');
  const source = await readFile('./bankrollIdentity.mjs', 'utf8');
  async function setup(native) {
    const calls = [];
    const events = new Map();
    const accountAuth = {};
    const credential = { idToken: 'provider-id-token', nonce: 'plugin-nonce', authorizationCode: 'apple-authorization-code' };
    const state = { calls, events, credential, accountAuth, failRevocation: false, holdSMS: false, heldWeb: false };
    const record = (name, value) => calls.push([name, value]);
    class OAuthProvider {
      constructor(providerId) { this.providerId = providerId; }
      addScope() {}
      credential(value) { return { providerId: this.providerId, ...value }; }
    }
    class GoogleAuthProvider {
      static credential(idToken, accessToken) { return { providerId: 'google.com', idToken, accessToken }; }
    }
    class RecaptchaVerifier {
      constructor(auth, container) { record('recaptcha', [auth, container]); }
      clear() { record('clear'); }
    }
    const firebase = {
      browserPopupRedirectResolver: 'popup-resolver', indexedDBLocalPersistence: 'indexed-db',
      GoogleAuthProvider, OAuthProvider, RecaptchaVerifier,
      EmailAuthProvider: { credential: (email, password) => ({ providerId: 'password', email, password }) },
      PhoneAuthProvider: { credential: (verificationId, code) => ({ providerId: 'phone', verificationId, code }) },
      initializeAuth: (app, options) => { record('initialize', [app, options]); return accountAuth; },
      signInWithCredential: async (auth, value) => { record('credential', [auth, value]); return { user: { uid: 'signed-in' } }; },
      signInWithPopup: async (auth, value, resolver) => { record('popup', [auth, value, resolver]); return { user: {} }; },
      signInWithPhoneNumber: async () => state.heldWeb ? new Promise(() => {}) : { verificationId: 'web-verification' },
      reauthenticateWithCredential: async (user, value) => { record('reauthenticate', value); return { user }; },
      reauthenticateWithPopup: async (user) => { record('reauthenticate-popup'); return { user }; },
      signOut: async () => { record('web-signout'); if (state.failSignout) throw new Error('web signout failed'); },
      deleteUser: async () => record('delete'),
      createUserWithEmailAndPassword() {}, onAuthStateChanged() {}, sendEmailVerification() {}, sendPasswordResetEmail() {}, signInWithEmailAndPassword() {}, updateProfile() {}
    };
    const plugin = {
      signInWithApple: async (options) => { record('apple', options); return { credential }; },
      signInWithGoogle: async (options) => { record('google', options); return { credential }; },
      addListener: async (name, callback) => {
        events.set(name, callback);
        return { remove: async () => { events.delete(name); record('remove-listener', name); } };
      },
      signInWithPhoneNumber: async (options) => {
        record('native-sms', options);
        if (!state.holdSMS) queueMicrotask(() => {
          if (state.failSMS) events.get('phoneVerificationFailed')?.({ code: 'auth/invalid-phone-number', message: 'Rejected' });
          else events.get('phoneCodeSent')?.({ verificationId: 'native-verification' });
        });
      },
      signOut: async () => record('native-signout'),
      revokeAccessToken: async (options) => { record('revoke', options); if (state.failRevocation) throw new Error('revocation failed'); }
    };
    const modules = {
      'firebase/app': { getApps: () => [], initializeApp: (config, name) => ({ name }) },
      'firebase/auth': firebase,
      '@capacitor/core': { Capacitor: { isNativePlatform: () => native, getPlatform: () => native ? 'ios' : 'web' } },
      '@capacitor-firebase/authentication': { FirebaseAuthentication: plugin },
      './bankrollAuthPolicy.mjs': policy
    };
    const module = new SourceTextModule(source, { initializeImportMeta(meta) { meta.env = { VITE_BANKROLL_FIREBASE_API_KEY: 'test', VITE_BANKROLL_FIREBASE_AUTH_DOMAIN: 'test', VITE_BANKROLL_FIREBASE_PROJECT_ID: 'test', VITE_BANKROLL_FIREBASE_APP_ID: 'test' }; } });
    await module.link((specifier) => {
      const values = modules[specifier];
      assert.ok(values, `Unexpected import: ${specifier}`);
      return new SyntheticModule(Object.keys(values), function () { for (const [name, value] of Object.entries(values)) this.setExport(name, value); });
    });
    await module.evaluate();
    return { ...state, state, api: module.namespace };
  }
  const native = await setup(true);
  await native.api.loginWithProvider('apple');
  assert.deepEqual(native.calls.find(([name]) => name === 'apple')[1], { skipNativeAuth: true, scopes: ['email', 'name'] });
  assert.equal(native.calls.find(([name]) => name === 'credential')[1][1].rawNonce, 'plugin-nonce');
  await native.api.loginWithProvider('google');
  assert.equal(native.calls.filter(([name]) => name === 'credential').at(-1)[1][1].providerId, 'google.com');
  assert.deepEqual(native.calls.find(([name]) => name === 'initialize')[1], [{ name: 'csbankroll' }, { persistence: 'indexed-db' }]);
  await assert.rejects(native.api.loginWithProvider('unknown'), { code: 'auth/invalid-provider-id' });
  const sms = await native.api.beginPhoneLogin('+16505550101');
  assert.equal(native.events.size, 0);
  await sms.confirm('001234');
  assert.deepEqual(native.calls.filter(([name]) => name === 'credential').at(-1)[1], [native.accountAuth, { providerId: 'phone', verificationId: 'native-verification', code: '001234' }]);
  await assert.rejects(sms.confirm('001234'), { code: 'auth/cancelled-popup-request' });
  const replacement = await native.api.beginPhoneLogin('+16505550101');
  await native.api.beginPhoneLogin('+16505550101');
  await assert.rejects(replacement.confirm('001234'), { code: 'auth/cancelled-popup-request' });
  await native.api.cancelPendingPhoneLogin();
  native.state.failSMS = true;
  await assert.rejects(native.api.beginPhoneLogin('+16505550101'), { code: 'auth/invalid-phone-number' });
  assert.equal(native.events.size, 0);
  native.state.failSMS = false;
  native.state.holdSMS = true;
  const pending = native.api.beginPhoneLogin('+16505550101');
  const cancelled = assert.rejects(pending, { code: 'auth/cancelled-popup-request' });
  await new Promise((resolve) => setImmediate(resolve));
  await native.api.cancelPendingPhoneLogin();
  await cancelled;
  assert.equal(native.events.size, 0);
  await assert.rejects(native.api.beginPhoneLogin('+16505550101'), { code: 'auth/too-many-requests' });
  native.state.failSignout = true;
  await assert.rejects(native.api.logoutAccount(), /web signout failed/);
  assert.ok(native.calls.some(([name]) => name === 'native-signout'));
  const apple = await setup(true);
  const appleUser = { providerData: [{ providerId: 'apple.com' }] };
  apple.state.failRevocation = true;
  await assert.rejects(apple.api.removeAccount(appleUser), /revocation failed/);
  assert.ok(!apple.calls.some(([name]) => name === 'delete'));
  apple.state.failRevocation = false;
  await apple.api.removeAccount(appleUser);
  assert.deepEqual(apple.calls.find(([name]) => name === 'revoke')[1], { token: 'apple-authorization-code' });
  assert.ok(apple.calls.findIndex(([name]) => name === 'revoke') < apple.calls.findIndex(([name]) => name === 'delete'));
  await assert.rejects(apple.api.reauthenticateAccount({ providerData: [{ providerId: 'phone' }], metadata: {} }), { code: 'auth/requires-recent-login' });
  await apple.api.reauthenticateAccount({ providerData: [{ providerId: 'password' }], email: 'test@example.test' }, 'password');
  assert.equal(apple.calls.filter(([name]) => name === 'reauthenticate').at(-1)[1].providerId, 'password');
  const web = await setup(false);
  await web.api.loginWithProvider('google');
  assert.equal(web.calls.find(([name]) => name === 'popup')[1][0], web.accountAuth);
  await web.api.reauthenticateAccount(appleUser);
  assert.ok(web.calls.some(([name]) => name === 'reauthenticate-popup'));
  const container = { nodeType: 1 };
  const webSMS = await web.api.beginPhoneLogin('+16505550101', container);
  assert.deepEqual(web.calls.find(([name]) => name === 'recaptcha')[1], [web.accountAuth, container]);
  assert.equal(web.calls.filter(([name]) => name === 'clear').length, 1);
  await webSMS.confirm('001234');
  web.state.heldWeb = true;
  const webPending = web.api.beginPhoneLogin('+16505550101', container);
  const webCancelled = assert.rejects(webPending, { code: 'auth/cancelled-popup-request' });
  await new Promise((resolve) => setImmediate(resolve));
  await web.api.cancelPendingPhoneLogin();
  await webCancelled;
  assert.equal(web.calls.filter(([name]) => name === 'clear').length, 2);
}

test('identity SDK contracts bridge credentials, clean phone challenges, and enforce reauthentication', () => {
  execFileSync(process.execPath, ['--experimental-vm-modules', '--input-type=module', '-e', `await (${checkIdentityContract.toString()})();`], { cwd: new URL('.', import.meta.url), stdio: 'pipe', timeout: 15000 });
});