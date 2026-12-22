const providers = ['password', 'apple.com', 'google.com', 'phone'];

function invalid(code, message) {
  return Object.assign(new Error(message), { code });
}

export function signInMethods(user) {
  if (!user || user.isAnonymous) return [];
  const linked = new Set((user.providerData || []).map((entry) => entry.providerId));
  return providers.filter((provider) => linked.has(provider));
}

export function primaryProvider(user) {
  return signInMethods(user)[0] || null;
}

export function validatePhoneNumber(value) {
  const phoneNumber = typeof value === 'string' ? value.trim() : '';
  if (!/^\+[1-9]\d{1,14}$/.test(phoneNumber)) throw invalid('auth/invalid-phone-number', 'Enter a phone number in international format, such as +16505550101.');
  return phoneNumber;
}

export function validatedSMSCode(value) {
  const code = typeof value === 'string' ? value.trim() : '';
  if (!/^\d{6}$/.test(code)) throw invalid('auth/invalid-verification-code', 'Enter the six-digit SMS code.');
  return code;
}

export function hasRecentPhoneLogin(user, now = Date.now()) {
  const signedIn = Date.parse(user?.metadata?.lastSignInTime);
  return signInMethods(user).includes('phone') && Number.isFinite(signedIn) && signedIn <= now && now - signedIn <= 4 * 60 * 1000;
}