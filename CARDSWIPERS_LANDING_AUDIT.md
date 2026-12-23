# CardSwipers.com Landing Audit

Scope: **cardswipers.com `index.html` → `main.jsx` → `CardSwipersLanding.jsx`**,
its public waitlist, authentication entry, marketplace uploads/chat, disclosure
route, and shared backend/security configuration. Portfolio is a separate app;
its AI/paywall features are not described as features of this homepage.

Reviewed 2026-12-22. This is a source audit, not a cloud penetration test or a
legal compliance certification. Earlier changes were pushed in `8cdfa53`, but
**only Hosting was deployed**: backend and Storage/Firestore rule changes must
not be described as live until separately deployed and verified. This follow-up
adds homepage-specific disclosure visibility and corrects mixed-app footer copy.

## Risk-by-Risk Findings

| # | Risk | Status | Exact files and findings |
|---|---|---|---|
| 1 | Privacy route/modal/link | Fixed in Code | `index.html`, `CardSwipersLanding.jsx`, `ComplianceDisclosures.jsx`, `privacy.html`, `privacy-main.jsx`, `compliance.css`, `vite.config.js`, `firebase.json`: visible desktop header and mobile first-screen links, footer link/modal, `/privacy` and `/privacy-policy` aliases. JavaScript-disabled homepage includes a minimal disclosure fallback. |
| 1 | Final policy/rights/contact | Needs Legal Review | `ComplianceDisclosures.jsx`, `complianceConfig.mjs`: controller legal identity/address, verified contact, rights workflow, regional legal bases/transfers, sensitive-data/children rules and retention periods are missing or unverified. The technical notice flags this, rather than inventing a final policy. |
| 2 | Data collection/telemetry | Fixed in Code | `DATA_COLLECTION_INVENTORY.md`, `telemetryPolicy.mjs`, `main.jsx`, `firebase.js`, `CardSwipersLanding.jsx`, `functions/index.js`: inventories waitlist, signup/reset, profiles, verification, photos, messages, reports, orders and security metadata. Optional GA/Sentry require saved opt-in, GPC overrides; replay/tracing/default diagnostic integrations disabled. Diagnostics drop PII, URLs, bodies, breadcrumbs and exception text. Waitlist has a separate explicit email-update consent record. |
| 2 | Live pixels/cookies/retention/unsubscribe | Needs Env or Infra Check | `firebase.js`, `functions/rateLimiter.js`, `functions/index.js`, `scripts/checkComplianceConfig.mjs`: deployed tag-manager/CDN changes, GA enhanced measurement/cookies, vendor log retention and marketing suppression must be checked. No direct ad-pixel integration found in audited source, not a guarantee about the live deployment. Waitlist endpoint was missing in the last Hosting deployment. |
| 3 | AI/automation disclosure | Fixed in Code | `index.html`, `CardSwipersLanding.jsx`, `ComplianceDisclosures.jsx`, `cardScanner.js`: footer names illustrative/AI-generated artwork, automated recognition and third-party metadata lookups and limitations. Artwork is not labeled live listings. Peer chat is explicitly human-to-human; the separate Portfolio OpenAI feature is not represented as homepage chat. |
| 3 | AI disclosure obligations | Needs Legal Review | `ComplianceDisclosures.jsx`: confirm artwork provenance/licensing and applicable AI, professional-advice and consumer disclosures. Do not claim a model or human review where none is verified. |
| 4 | Processors and purposes | Fixed in Code | `ComplianceDisclosures.jsx`, `DATA_COLLECTION_INVENTORY.md`: links Google/Firebase/Cloud/Fonts/ML Kit, Sentry, Stripe and Shippo/carriers where enabled, Pokémon TCG API and Wikidata. Apple, RevenueCat, OpenAI and TradingView are separately identified where the other app uses them. |
| 4 | Contracts/regions/subprocessor chains | Needs Legal Review | `DATA_COLLECTION_INVENTORY.md`: verify actual hosting operators, provider contracts, DPAs/transfer mechanisms, locations, vendor retention and downstream subprocessor lists. An SDK import is not an executed contract. |
| 5 | Upload-retention disclosure | Fixed in Code | `ComplianceDisclosures.jsx`, `CardSwipersLanding.jsx`: no invented expiry period or claim that record deletion purges all media. Sensitive verification/evidence retention and orphaned upload risk disclosed. |
| 5 | TTL/orphans/purge | Needs Env or Infra Check | `CardSwipersLanding.jsx` upload functions, `functions/index.js`, `storage.rules`: no proven end-to-end TTL/orphan sweep. Multi-file failures, upload timeouts and overwritten URLs can leave objects. Establish an ownership manifest, dry-run cleanup, retries and audit records; preserve disputes/legal holds. |
| 5 | Retention schedules and exceptions | Needs Legal Review | `ComplianceDisclosures.jsx`: approve identity, evidence, message, waitlist, payment and log periods before destructive lifecycle changes. Erasure rights have exceptions; do not guess durations. |
| 6 | Rules/admin privilege | Fixed in Code | `storage.rules`, `firestore.rules`, `functions/index.js`, `storagePolicy.test.mjs`, `adminAuthority.test.mjs`: owner/admin upload checks with MIME/size bounds; deletes separated; catch-all denial. Mutable profile `isAdmin` no longer grants Firestore/backend admin access. Tokens checked for revocation. These source fixes were **not deployed** in the Hosting-only release. |
| 6 | Bucket/IAM/CORS/token URLs | Needs Env or Infra Check | `firebase.js`, `storage.rules`, `firebase.json`: listing/profile/logo SDK reads intentionally shared with signed-in users. Sensitive download-token URLs remain bearer links with no automatic expiry. Rules do not override privileged SDKs or GCS IAM. Verify public principals, uniform access, signed URLs/token revocation, CORS origins/methods and emulator cross-user tests. Existing legacy HTTP CORS remains broad; not silently narrowed without client verification. |
| 7 | Testimonials/sample claims | Fixed in Code | `CardSwipersLanding.jsx`, `index.html`, `ComplianceDisclosures.jsx`: illustrative artwork label, no "live preview" claim; removed minutes/better-deal promises and blanket legal-compliance claim. No customer testimonial or validated public performance metric found. Samples are not endorsements or guarantees; real outcomes vary. |
| 7 | Material connections/ratings | Needs Legal Review | `CardSwipersLanding.jsx`, `TermsOfService.jsx`, `terms.html`: substantiate actual future quotes/metrics and disclose paid, gifted, employee or affiliate connections beside each endorsement. A footer disclaimer does not cure a misleading claim. |
| 8 | Billing/cancellation disclosure | Fixed in Code | `ComplianceDisclosures.jsx`, `CardSwipersLanding.jsx`: explains branch-disabled marketplace payments and incomplete legacy seller-subscription records. Homepage does not show Portfolio's Apple cancellation as a marketplace purchase control. No fake Stripe cancellation button or active subscription service is asserted. |
| 8 | Real marketplace subscription/cancel | Needs Env or Infra Check | `CardSwipersLanding.jsx`, `functions/index.js`: verify whether any Stripe subscription exists externally; implement/test provider portal/cancel, renewal/refund/webhook state and pricing before enabling legacy seller offers. Deleting an account is not cancellation. |
| 8 | Consumer subscription terms | Needs Legal Review | `TermsOfService.jsx`, `terms.html`, `ComplianceDisclosures.jsx`: review actual renewal, easy cancellation, refund/cooling-off, pricing/tax and jurisdictional requirements. |
| 9 | Free-trial representation | Fixed in Code | `ComplianceDisclosures.jsx`: public waitlist/early access does not imply timed billing enrollment. No trial date/reminder is fabricated. Separate Portfolio free-answer allowance is identified as usage, not a homepage trial. |
| 9 | External trial/reminder mechanics | Needs Env or Infra Check | `functions/index.js`, `CardSwipersLanding.jsx`: no verified marketplace trial scheduler/pre-charge reminders. Check Stripe/provider offers externally; disable trials until dates, renewal price, timezone, cancellation and actual reminder delivery are implemented and tested. |
| 10 | UGC safety/crisis disclosures | Fixed in Code | `CardSwipersLanding.jsx`, `ComplianceDisclosures.jsx`: peer/club chat is not emergency support or continuously monitored. Crisis resources available in public footer/modal without signup or paywall (local emergency services, US/Canada 988, international helpline link). No fake keyword safety filter added to human conversations. |
| 10 | Human moderation/escalation operations | Needs Env or Infra Check | `CardSwipersLanding.jsx`, `functions/index.js`: verify actual report/ban queues, staffing, abuse response and crisis policies; resources are not dispatched help. OpenAI moderation in `functions/bankrollApi.js` belongs to the separate Portfolio feature and is **not** a safety filter for marketplace UGC. |

## Direct Code Changes

- `index.html`: search description, `no-referrer` meta, JavaScript-disabled
  disclosure fallback with privacy link, automation/sample/safety/legal notices.
- `CardSwipersLanding.jsx`: desktop nav plus first-screen mobile privacy controls;
  `DisclosureFooter marketplace` prevents mixed Portfolio billing/AI copy.
- `ComplianceDisclosures.jsx`: marketplace-specific footer and explicit scope of
  the shared technical privacy page. Footer contains requested non-legal-advice text.
- `compliance.css`: unobtrusive first-screen privacy row and existing modal/footer styles.
- `cardswipersLandingCompliance.test.mjs`: regressions for routes, first-screen
  controls, homepage-only copy, notices and no-JavaScript fallback.

Previous audit fixes and full collection inventory are in
`COMPLIANCE_SECURITY_AUDIT.md` and `DATA_COLLECTION_INVENTORY.md`. Their cross-app
findings must be read with the scope distinctions above. No Portfolio account,
payments, backend, or deployment target is changed by this follow-up.

## Verify Manually

**Cloud console:** provision trusted admin claims before deploying fail-closed
rules; inspect historic self-promoted profiles/access; run anonymous/owner/other-user/
admin upload/read/delete emulator tests; inspect bucket IAM/public access, CORS,
bearer tokens, signed-link TTL, ownership/orphans, legal holds and lifecycle rules.
Deploy/verify the real waitlist endpoint and consent/unsubscribe flow. Verify GA,
Sentry, GPC and actual network requests; review logs/retention and external tags.

**Billing provider:** verify whether any marketplace subscriptions/trials are
actually configured; test price, renewal timestamp/timezone, cancellation, refunds,
webhooks and reminders before publishing paid offers. Do not substitute the
separate Portfolio Apple subscription UX for marketplace cancellation.

**Counsel:** finalize controller/contact, jurisdiction-specific privacy/marketing/
cookie/sensitive-data/children rights, processor DPAs/transfers, retention/deletion
exceptions, subscription law, endorsements and AI disclosures. Review existing
static terms and React terms together. Establish an operational rights inbox;
do not represent this technical notice as legally approved.

Validation: `npm run build`, `npm run compliance:test`, `npm run compliance:check`,
and `node --test cardswipersLandingCompliance.test.mjs`. Rules structural tests
and mocked backend tests are not cloud authorization or legal proofs.

### Follow-Up Verification Result

- CardSwipers production build passed.
- 66 existing compliance safeguard tests and 3 homepage-specific tests passed.
- Config checks found no exposed-secret/debug-key blocker in the current local
  environment, but flagged missing verified contact and cloud/legal requirements.
- Changed homepage/disclosure files have no editor-reported errors.
- Fresh visual browser verification could not complete because the integrated
  browser connection timed out. Check desktop/mobile nav, first-screen privacy
  row, modal keyboard dismissal and footer before deployment.
- This follow-up was not committed, pushed or deployed. The earlier Hosting-only
  release does not contain these visibility/scope refinements, and did not deploy
  the backend/rule hardening described above.