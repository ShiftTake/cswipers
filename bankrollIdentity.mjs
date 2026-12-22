import { getApps, initializeApp } from 'firebase/app';
import { browserPopupRedirectResolver, createUserWithEmailAndPassword, deleteUser, EmailAuthProvider, GoogleAuthProvider, initializeAuth, indexedDBLocalPersistence, OAuthProvider, onAuthStateChanged, PhoneAuthProvider, reauthenticateWithCredential, reauthenticateWithPopup, RecaptchaVerifier, sendEmailVerification, sendPasswordResetEmail, signInWithCredential, signInWithEmailAndPassword, signInWithPhoneNumber, signInWithPopup, signOut, updateProfile } from 'firebase/auth';
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { hasRecentPhoneLogin, primaryProvider, signInMethods, validatedSMSCode, validatePhoneNumber } from './bankrollAuthPolicy.mjs';

const config = {
  apiKey: import.meta.env.VITE_BANKROLL_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_BANKROLL_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_BANKROLL_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_BANKROLL_FIREBASE_APP_ID
};
export const identityConfigured = Object.values(config).every(Boolean);
export const serviceURL = import.meta.env.VITE_BANKROLL_API_URL || '';
let auth;
let pendingPhoneLogin;
let phoneSequence = 0;
let nativePhoneBlockedUntil = 0;

function authError(code, message) {
  return Object.assign(new Error(message), { code });
}

function providerFor(provider) {
  if (provider === 'google') return new GoogleAuthProvider();
  if (provider === 'apple') {
    const apple = new OAuthProvider('apple.com');
    apple.addScope('email');
    apple.addScope('name');
    return apple;
  }
  throw authError('auth/invalid-provider-id', 'Choose Apple or Google sign-in.');
}

async function nativeProviderCredential(provider) {
  providerFor(provider);
  const result = provider === 'apple'
    ? await FirebaseAuthentication.signInWithApple({ skipNativeAuth: true, scopes: ['email', 'name'] })
    : await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true });
  const credential = result.credential;
  if (!credential?.idToken || (provider === 'apple' && !credential.nonce)) throw authError('auth/invalid-credential', 'The provider did not return a usable sign-in credential.');
  return {
    credential: provider === 'apple'
      ? new OAuthProvider('apple.com').credential({ idToken: credential.idToken, rawNonce: credential.nonce })
      : GoogleAuthProvider.credential(credential.idToken, credential.accessToken),
    authorizationCode: credential.authorizationCode
  };
}

function identity() {
  if (!identityConfigured) throw new Error('Account services are not configured yet.');
  if (!auth) {
    const app = getApps().find((item) => item.name === 'csbankroll') || initializeApp(config, 'csbankroll');
    auth = initializeAuth(app, { persistence: indexedDBLocalPersistence });
  }
  return auth;
}

export function watchAccount(callback, onError) {
  return onAuthStateChanged(identity(), callback, onError);
}

export async function registerAccount(email, password, name) {
  const result = await createUserWithEmailAndPassword(identity(), email.trim(), password);
  await updateProfile(result.user, { displayName: name.trim() });
  await sendEmailVerification(result.user);
  return result.user;
}

export async function loginAccount(email, password) {
  return signInWithEmailAndPassword(identity(), email.trim(), password);
}

export async function loginWithProvider(provider) {
  const selected = providerFor(provider);
  await cancelPendingPhoneLogin();
  if (!Capacitor.isNativePlatform()) return signInWithPopup(identity(), selected, browserPopupRedirectResolver);
  const result = await nativeProviderCredential(provider);
  return signInWithCredential(identity(), result.credential);
}

export async function cancelPendingPhoneLogin() {
  phoneSequence += 1;
  await pendingPhoneLogin?.cancel();
}

export async function beginPhoneLogin(phoneNumber, recaptchaContainer) {
  const number = validatePhoneNumber(phoneNumber);
  if (Capacitor.isNativePlatform() && Date.now() < nativePhoneBlockedUntil) throw authError('auth/too-many-requests', 'An SMS request is still in progress. Wait up to two minutes before requesting another code.');
  const sequence = ++phoneSequence;
  await pendingPhoneLogin?.cancel();
  if (sequence !== phoneSequence) throw authError('auth/cancelled-popup-request', 'Phone sign-in was cancelled.');
  const accountAuth = identity();
  let verifier;
  let verificationId;
  let active = true;
  let confirming = false;
  let timer;
  let rejectPending;
  const listeners = [];
  const cancelled = () => authError('auth/cancelled-popup-request', 'Phone sign-in was cancelled. Request a new code.');
  const ensureActive = () => {
    if (!active || sequence !== phoneSequence) throw cancelled();
  };
  const cleanup = async () => {
    clearTimeout(timer);
    verifier?.clear();
    verifier = undefined;
    await Promise.allSettled(listeners.splice(0).map((listener) => listener.remove()));
  };
  const challenge = {
    async cancel() {
      active = false;
      rejectPending?.(cancelled());
      if (pendingPhoneLogin === challenge) pendingPhoneLogin = undefined;
      await cleanup();
    },
    async confirm(code) {
      ensureActive();
      if (confirming) throw authError('auth/too-many-requests', 'Code verification is already in progress.');
      confirming = true;
      try {
        const smsCode = validatedSMSCode(code);
        const credential = PhoneAuthProvider.credential(verificationId, smsCode);
        const result = await signInWithCredential(accountAuth, credential);
        ensureActive();
        return result;
      } finally {
        await challenge.cancel();
      }
    }
  };
  pendingPhoneLogin = challenge;
  try {
    if (Capacitor.isNativePlatform()) {
      verificationId = await new Promise((resolve, reject) => {
        rejectPending = reject;
        timer = setTimeout(() => reject(authError('auth/timeout', 'SMS verification timed out. Request a new code.')), 120000);
        const listen = async (event, callback) => {
          const handle = await FirebaseAuthentication.addListener(event, callback);
          if (!active || sequence !== phoneSequence) {
            await handle.remove();
            throw cancelled();
          }
          listeners.push(handle);
        };
        void (async () => {
          await listen('phoneCodeSent', (event) => {
            if (active && sequence === phoneSequence) {
              nativePhoneBlockedUntil = 0;
              if (event.verificationId) resolve(event.verificationId);
              else reject(authError('auth/invalid-verification-id', 'No SMS verification ID was returned.'));
            }
          });
          await listen('phoneVerificationFailed', (event) => {
            if (active && sequence === phoneSequence) {
              nativePhoneBlockedUntil = 0;
              reject(authError(event.code || 'auth/phone-verification-failed', event.message || 'SMS verification failed.'));
            }
          });
          ensureActive();
          nativePhoneBlockedUntil = Date.now() + 120000;
          await FirebaseAuthentication.signInWithPhoneNumber({ phoneNumber: number, skipNativeAuth: true, timeout: 0 });
        })().catch(reject);
      });
      rejectPending = undefined;
      await cleanup();
    } else {
      if (!recaptchaContainer || recaptchaContainer.nodeType !== 1) throw authError('auth/argument-error', 'A reCAPTCHA container is required for phone sign-in.');
      verifier = new RecaptchaVerifier(accountAuth, recaptchaContainer, { size: 'invisible', 'expired-callback': () => { void challenge.cancel(); }, 'error-callback': () => { void challenge.cancel(); } });
      const cancellation = new Promise((resolve, reject) => { rejectPending = reject; });
      const result = await Promise.race([signInWithPhoneNumber(accountAuth, number, verifier), cancellation]);
      rejectPending = undefined;
      verificationId = result.verificationId;
      await cleanup();
    }
    ensureActive();
    return challenge;
  } catch (error) {
    await challenge.cancel();
    throw error;
  }
}

export async function logoutAccount() {
  await cancelPendingPhoneLogin();
  const results = await Promise.allSettled([
    signOut(identity()),
    ...(Capacitor.isNativePlatform() ? [FirebaseAuthentication.signOut()] : [])
  ]);
  const failed = results.find((result) => result.status === 'rejected');
  if (failed) throw failed.reason;
}

export async function resetAccountPassword(email) {
  return sendPasswordResetEmail(identity(), email.trim());
}

export async function verifyAccountEmail() {
  return sendEmailVerification(identity().currentUser);
}

export async function bankrollRequest(user, path, body, method = 'POST') {
  if (!serviceURL || !/^https:\/\//.test(serviceURL)) throw new Error('Portfolio services are not connected yet. Please try again later.');
  const token = await user.getIdToken(true);
  const response = await fetch(`${serviceURL.replace(/\/$/, '')}/${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(60000)
  });
  let result;
  try { result = await response.json(); } catch { throw new Error('Portfolio services are unavailable. Please try again later.'); }
  if (!response.ok) {
    const error = new Error(result.error || 'The request could not be completed.');
    error.status = response.status;
    throw error;
  }
  return result;
}

export async function reauthenticateAccount(user, password) {
  const provider = primaryProvider(user);
  if (provider === 'password') return reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
  if (provider === 'phone') {
    if (!hasRecentPhoneLogin(user)) throw authError('auth/requires-recent-login', 'Sign in again with an SMS code before deleting your account.');
    await user.getIdToken(true);
    return { user };
  }
  if (provider === 'apple.com' || provider === 'google.com') {
    const name = provider === 'apple.com' ? 'apple' : 'google';
    if (!Capacitor.isNativePlatform()) return reauthenticateWithPopup(user, providerFor(name), browserPopupRedirectResolver);
    const result = await nativeProviderCredential(name);
    const reauthenticated = await reauthenticateWithCredential(user, result.credential);
    return { ...reauthenticated, authorizationCode: result.authorizationCode };
  }
  throw authError('auth/requires-recent-login', 'Sign in again before deleting your account.');
}

export async function removeAccount(user, password) {
  const result = await reauthenticateAccount(user, password);
  if (Capacitor.getPlatform() === 'ios' && signInMethods(user).includes('apple.com')) {
    let authorizationCode = result.authorizationCode;
    if (primaryProvider(user) !== 'apple.com') {
      const apple = await nativeProviderCredential('apple');
      await reauthenticateWithCredential(user, apple.credential);
      authorizationCode = apple.authorizationCode;
    }
    if (!authorizationCode) throw authError('auth/missing-authorization-code', 'Apple did not authorize account revocation. Try Apple sign-in again.');
    await FirebaseAuthentication.revokeAccessToken({ token: authorizationCode });
  }
  if (serviceURL) await bankrollRequest(user, 'account', undefined, 'DELETE');
  else await deleteUser(user);
  await logoutAccount();
}

export function accountError(error) {
  const messages = {
    'auth/invalid-credential': 'The email or password is incorrect.',
    'auth/email-already-in-use': 'An account already uses this email. Sign in or reset your password.',
    'auth/weak-password': 'Use a password with at least 8 characters.',
    'auth/too-many-requests': 'Too many attempts. Please try again later.',
    'auth/network-request-failed': 'Check your connection and try again.',
    'auth/requires-recent-login': 'Sign in again before deleting your account.',
    'auth/operation-not-allowed': 'This sign-in method is not enabled yet.',
    'auth/invalid-phone-number': 'Enter your phone number in international format, such as +16505550101.',
    'auth/invalid-verification-code': 'Enter the six-digit SMS code.',
    'auth/code-expired': 'This SMS code expired. Request a new code.',
    'auth/session-expired': 'This SMS code expired. Request a new code.',
    'auth/popup-closed-by-user': 'Sign-in was cancelled.',
    'auth/cancelled-popup-request': 'Sign-in was cancelled.',
    'auth/popup-blocked': 'Allow the sign-in popup and try again.',
    'auth/account-exists-with-different-credential': 'This account uses another sign-in method. Sign in with that method first.'
  };
  return messages[error.code] || (error.code?.startsWith('auth/') ? 'The account request could not be completed.' : error.message);
}