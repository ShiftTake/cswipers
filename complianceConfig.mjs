export function auditComplianceEnvironment(env) {
  const errors = [];
  const needsReview = [];
  for (const [key, value] of Object.entries(env)) {
    if (!value) continue;
    if (/^VITE_.*(?:SECRET|PRIVATE_KEY|SERVICE_ACCOUNT|OPENAI_API_KEY)/i.test(key)) errors.push(`Frontend environment name ${key} may expose a secret. Use server-side secret storage.`);
    if (/^VITE_.*APPCHECK_DEBUG_TOKEN$/i.test(key)) errors.push(`Remove ${key} from production builds.`);
  }
  if (!env.VITE_PRIVACY_CONTACT_EMAIL || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.VITE_PRIVACY_CONTACT_EMAIL)) needsReview.push('Provide and verify VITE_PRIVACY_CONTACT_EMAIL; publish the controller identity/address and rights-request process after counsel review.');
  needsReview.push('Verify deployed Storage rules, IAM/public access, download-token revocation, CORS allowlists, lifecycle/TTL and legal-hold exclusions in the cloud console.');
  needsReview.push('Verify provider retention/DPAs/regions, App Store and RevenueCat offers/cancellation, and any pre-charge reminders before enabling a timed trial.');
  needsReview.push('Have counsel review jurisdiction-specific privacy, cookie, endorsement, children, subscription and AI disclosures. This check is not a legal compliance certification.');
  return { errors, needsReview };
}