import { loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const env = { ...loadEnv('csbankroll', root, 'VITE_BANKROLL_'), ...process.env };
const required = ['VITE_BANKROLL_FIREBASE_API_KEY', 'VITE_BANKROLL_FIREBASE_AUTH_DOMAIN', 'VITE_BANKROLL_FIREBASE_PROJECT_ID', 'VITE_BANKROLL_FIREBASE_APP_ID', 'VITE_BANKROLL_API_URL', 'VITE_BANKROLL_REVENUECAT_IOS_KEY', 'VITE_BANKROLL_PRIVACY_URL'];
const missing = required.filter((name) => !env[name]?.trim());
if (missing.length) {
  console.error(`iOS release is blocked. Configure these public app settings: ${missing.join(', ')}. See CSBANKROLL.md. No values were printed.`);
  process.exitCode = 1;
} else {
  const https = (value) => { try { const url = new URL(value); return url.protocol === 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname); } catch { return false; } };
  if (!https(env.VITE_BANKROLL_API_URL) || !https(env.VITE_BANKROLL_PRIVACY_URL)) throw new Error('Production API and privacy-policy URLs must use public HTTPS URLs.');
  if (!env.VITE_BANKROLL_REVENUECAT_IOS_KEY.startsWith('appl_')) throw new Error('Use the public RevenueCat iOS SDK key, never a secret API key or a test-store key.');
  if (env.VITE_BANKROLL_FIREBASE_PROJECT_ID === 'cardswipers-6aa66') throw new Error('Use a dedicated Portfolio Auth project. Account deletion must not affect marketplace users.');
  console.log('Public account, iOS billing, API and privacy-policy settings are present. Live provider and App Store verification is still required.');
}