# Compliance and Security Audit

Audit date: 2026-12-22. Scope: the source-controlled CardSwipers public landing,
authenticated marketplace, Portfolio/CSBankroll app, Firebase rules/config,
waitlist and Card CS functions. This is a technical source review, not a penetration
test, a review of deployed infrastructure, or legal advice. Existing unrelated
workspace changes were preserved. No cloud rules, IAM, secrets, or billing settings
were deployed or changed remotely.

## Release Priorities

1. **High: forged admin authority.** Firestore and backend admin gates previously
   trusted a client-writable profile `isAdmin` field. Source now requires trusted
   token claims and restricts self-promotion fields. Before deployment, provision
   legitimate admin claims using a trusted backend, inspect existing privileged
   profiles/access logs, and assess whether any records were improperly accessed.
   A source fix cannot establish that no past exposure occurred.
2. **High: sensitive download links.** Verification and dispute evidence still use
   Firebase download-token URLs. Anyone holding a valid bearer URL may retrieve
   the object independently of owner/admin SDK rules. Existing links were not
   revoked. Migrate sensitive downloads to authenticated authorization checks or
   short-lived server-issued links, audit readers, and revoke old tokens with a
   tested migration. Do not confuse Firebase token URLs with expiring signed URLs.
3. **High: no approved retention schedule.** No confirmed automatic TTL, orphan
   sweep, legal-hold exclusions, or complete object purge exists for all upload
   paths. Do not launch sensitive-document collection until the lifecycle and
   deletion process are approved and tested. Do not apply a blanket delete policy
   to disputed orders or legally retained evidence.
4. **Launch gate: legal/provider setup.** The new privacy notice explicitly marks
   missing controller/contact/jurisdiction review. Real Apple/Google/SMS login,
   RevenueCat billing, moderation and AI calls still need configured services,
   sandbox/device tests, valid provider agreements and App Store disclosures.

## Risk-by-Risk Table

Status labels refer only to the described part of the risk. Multiple rows are used
when a risk has both a source fix and an unresolved operational/legal requirement.

| # | Risk | Status | Evidence, changes, and exact paths |
|---|---|---|---|
| 1 | Privacy route, modal and footer | Fixed in Code | `privacy.html`, `privacy-main.jsx`, `ComplianceDisclosures.jsx`, `compliance.css`, `vite.config.js`, `firebase.json`. Both builds include the notice. Hosting aliases `/privacy` and `/privacy-policy` route to `/privacy.html`. Public landing and Portfolio have disclosure footers; existing auth/account Privacy controls use the shared modal. |
| 1 | Jurisdiction-specific policy and rights process | Needs Legal Review | `ComplianceDisclosures.jsx` prominently identifies missing controller identity/address, verified contact, legal bases, retention and jurisdiction review. `VITE_PRIVACY_CONTACT_EMAIL` is configurable. Counsel must approve final text and an operational access/deletion/opt-out process. A route or checkbox is not proof of lawful processing. |
| 2 | Accurate collection/telemetry notice and controls | Fixed in Code | `DATA_COLLECTION_INVENTORY.md`, `ComplianceDisclosures.jsx`, `telemetryPolicy.mjs`, `main.jsx`, `firebase.js`. Optional analytics/diagnostics default off, saved opt-in required, GPC overrides opt-in. Sentry replay/tracing/session tracking disabled; diagnostics are field-allowlisted and user/request/breadcrumb/exception content removed. Firebase Analytics disables default page views and ad-personalization signals. |
| 2 | Waitlist opt-in record | Fixed in Code | `CardSwipersLanding.jsx`, `functions/index.js`, `functions/waitlistConsent.test.js`. Required, separate launch-email checkbox; backend requires boolean consent and stores its wording/version/server timestamp. Old duplicate records are not relabeled as consented. |
| 2 | Deployed tags, cookies, logs, unsubscribe and vendor defaults | Needs Env or Infra Check | `firebase.js`, `main.jsx`, `functions/rateLimiter.js`, `scripts/checkComplianceConfig.mjs`. No additional ad-pixel integration found in audited entry points; deployed CDN/tag-manager/vendor additions are unknown. Verify GA enhanced measurement/retention, server logs, essential security SDK behavior and unsubscribe/suppression. Browser preference withdrawal does not erase existing vendor records/cookies. |
| 3 | AI disclosure near feature and output | Fixed in Code | `BankrollPortfolioDetails.jsx`, `BankrollAccounts.jsx`, `ComplianceDisclosures.jsx`. OpenAI, manual valuations, limitations and consent disclosed at Card CS. Generated summaries, fixed safety replies, and local service notices get different labels. Footer explains AI and third-party use. Marketplace human chat is not mislabeled as AI. |
| 3 | AI legal basis and policy verification | Needs Legal Review | `ComplianceDisclosures.jsx`, `functions/bankrollApi.js`. Review AI disclosure/consent, OpenAI moderation and generation processing, cross-border transfers, retention and non-professional-advice language. `store:false` is not a zero-retention guarantee. |
| 4 | Processor inventory and linked purposes | Fixed in Code | `ComplianceDisclosures.jsx`, `DATA_COLLECTION_INVENTORY.md`. Lists Firebase/Google Cloud, Apple, RevenueCat, OpenAI, Sentry, Stripe, Shippo/carriers, custom local SVG chart rendering, hosted Google Fonts, Pokémon TCG API and Wikidata/Wikimedia. Distinguishes local code, external links, and actual requests. |
| 4 | Contracts, actual operators, regions and subprocessors | Needs Legal Review | `DATA_COLLECTION_INVENTORY.md`. Confirm deployed hosting and service entities, DPA/SCC/UK transfer terms, current downstream subprocessor lists, SMS/identity terms and retention; source imports do not establish contracts or deployment regions. |
| 5 | Honest upload retention and temp-export disclosure | Fixed in Code | `ComplianceDisclosures.jsx`, `bankrollBackup.mjs`, `bankrollBackup.test.mjs`. Retention notice makes no invented expiry promise. Native temporary backup cache cleanup exists on success/failure/cancellation; saved/shared user exports remain outside app control. |
| 5 | Upload TTL, orphans, object purge and legal holds | Needs Env or Infra Check | `CardSwipersLanding.jsx` (`uploadCardImage`, verification, profile, logo and order-evidence uploads), `functions/index.js` (account/card deletion), `storage.rules`. No confirmed end-to-end uploaded-object cleanup. Multi-file failures, overwritten profile/logo URLs and timed-out uploads can orphan objects; deletion of a Firestore document is not deletion of its media. Approve an object ownership manifest and idempotent cleanup process first. |
| 5 | Retention duration and erasure exceptions | Needs Legal Review | `ComplianceDisclosures.jsx`. Set category-specific periods for identity documents, evidence, messages, waitlist, billing, security logs and backups. Determine disputed-order/legal-hold and statutory retention exceptions before enabling destructive lifecycle policies. |
| 6 | Upload authorization and privileged field hardening | Fixed in Code | `storage.rules`, `storagePolicy.test.mjs`, `firestore.rules`, `adminAuthority.test.mjs`, `functions/index.js`. Upload size/MIME allowlists apply to owner/admin writes; deletes use independent auth rules; unmatched paths deny. Sensitive direct SDK reads remain owner/admin. Firestore/backend admin access no longer trusts mutable profiles. Backend auth checks revoked tokens. |
| 6 | Actual bucket access, CORS/IAM and signed-link architecture | Needs Env or Infra Check | `storage.rules`, `firebase.json`, `csbankroll/firestore.rules`. Rules are source-only until deployed and do not override GCS IAM, admin SDK, valid download-token URLs or other projects. Shared signed-in listing/profile/logo reads were intentionally retained. Content type is declared metadata, not content sniffing/AV. Emulator authorization and actual cross-user denial tests are still required. General legacy function CORS remains broad; Card CS uses an explicit allowlist. |
| 7 | Placeholder claims and illustrative artwork | Fixed in Code | `CardSwipersLanding.jsx`, `ComplianceDisclosures.jsx`. Replaced "Live Marketplace Preview" with "Illustrative Marketplace Artwork", removed minutes/better-deal outcome promises, and removed an unverified blanket deletion-compliance claim. No customer testimonials or validated public customer-result metrics were found in the current landing. Footer states examples/results are not guarantees. |
| 7 | Endorsements, ratings and material connections | Needs Legal Review | `CardSwipersLanding.jsx`, `TermsOfService.jsx`, `terms.html`. Audit real user ratings/reviews and any future quoted results, affiliate, employee, gifted or paid endorsements. Disclose material connections adjacent to the endorsement; a footer cannot cure an undisclosed endorsement or unsupported claim. |
| 8 | Straightforward Portfolio cancellation | Fixed in Code | `BankrollAccounts.jsx`, `ComplianceDisclosures.jsx`. Account/footers link directly to Apple subscription management with clear cancel wording. Paywall discloses monthly renewal, charge provider and cutoff; deletion is explicitly not cancellation. Free continuation and restore are separate actions. Store-localized price remains authoritative. |
| 8 | Legacy seller subscription / enabled billing provider behavior | Needs Env or Infra Check | `CardSwipersLanding.jsx` (`ENABLE_PAYMENT_PIPELINE`, seller verification/subscription record), `functions/index.js`, `bankrollBilling.mjs`. Payment pipeline is disabled in this branch; legacy $9.99 seller records do not supply a complete subscription/cancellation service. Do not activate that offer until creation, portal/cancel, webhooks, entitlement and refunds are end-to-end tested. Test StoreKit/RevenueCat purchase/restore/cancel/expire separately. |
| 8 | Subscription disclosure/cancellation law | Needs Legal Review | `BankrollAccounts.jsx`, `ComplianceDisclosures.jsx`. Review local auto-renewal, easy-cancel, cooling-off, refund, tax and price requirements. Operator identity and actual support process must be supplied. |
| 9 | Free usage versus timed trials | Fixed in Code | `bankrollAccess.mjs`, `bankrollAccess.test.mjs`, `bankrollBilling.mjs`, `ComplianceDisclosures.jsx`. One free successful answer is disclosed as usage, not auto-enrollment. Unsupported introductory offer metadata is rejected before purchase. No renewal date or reminder is fabricated. |
| 9 | External offers / billing date / pre-charge reminders | Needs Env or Infra Check | `bankrollBilling.mjs`, `CSBANKROLL.md`. No timed-trial enrollment/reminder scheduler is implemented. Disable external introductory/promotional/win-back offers until eligibility, exact next-charge date/timezone, renewal price, cancellation link and real reminder delivery are surfaced and tested. Check all provider offer types, not only the two metadata keys guarded in code. |
| 10 | AI moderation and crisis escalation | Fixed in Code | `functions/bankrollSafety.js`, `functions/bankrollSafety.test.js`, `functions/bankrollApi.js`, `functions/bankrollPolicy.test.js`, `BankrollPortfolioDetails.jsx`, `ComplianceDisclosures.jsx`. Real OpenAI input/output moderation; fail closed on provider/schema errors; fixed supportive crisis/refusal responses do not consume the free answer. Always-visible crisis links are outside signup/paywall/AI service availability. |
| 10 | Safety operations, UGC reporting and limitations | Needs Env or Infra Check | `CardSwipersLanding.jsx` (direct/club chat), `functions/bankrollApi.js`. Human-to-human chat is not auto-monitored. Provider moderation is imperfect and only runs for requests passing auth/quota/provider gates. UI states no emergency monitoring or dispatched help. Verify report/ban workflows, abuse response ownership, provider access and geographic crisis-resource accuracy. No regex filter or universal detection guarantee was substituted for moderation. |

## Data Collection Inventory

See `DATA_COLLECTION_INVENTORY.md` for form fields, network destinations, storage,
purpose, deletion caveats and code evidence. It includes security processing and
device-only storage, not merely analytics.

## Source Changes / Diff Guide

- **Landing/copy:** `CardSwipersLanding.jsx`: explicit waitlist choice and privacy
  link, illustration labels, reduced outcome claims, shared footer/privacy modal,
  account-deletion caveat, direct/club-chat safety labels/resources.
- **Shared notice/UI:** `ComplianceDisclosures.jsx`, `compliance.css`, `privacy.html`,
  `privacy-main.jsx`: route, processor list, telemetry controls, legal-review flag,
  site-wide informational/non-legal-advice wording and crisis links.
- **Portfolio:** `CSBankroll.jsx`, `BankrollPortfolioDetails.jsx`,
  `BankrollAccounts.jsx`: footer, AI/output labeling, moderation consent, safety
  response type propagation and explicit cancellation link.
- **Consent/diagnostics:** `telemetryPolicy.mjs`, `main.jsx`, `firebase.js`: default-off
  collection, GPC, removal of replay/tracing and diagnostic content minimization.
- **Access/uploads:** `storage.rules`, `firestore.rules`, `functions/index.js`:
  bounded upload types/sizes, independent deletes, no mutable-profile admin trust,
  strict waitlist opt-in evidence and revoked-token checks.
- **AI:** `functions/bankrollApi.js`, `functions/bankrollSafety.js`: actual provider
  moderation before/after generation, fail-closed behavior, non-billed safety replies.
- **Billing/config:** `bankrollAccess.mjs`, `bankrollBilling.mjs`,
  `complianceConfig.mjs`, `scripts/checkComplianceConfig.mjs`, `vite.config.js`,
  `firebase.json`, `scripts/checkCSBankrollBuild.mjs`, `.github/workflows/csbankroll-ios.yml`,
  `package.json`: introductory-offer guard, frontend-secret/debug checks, privacy
  route build aliases, conservative response headers and test commands.

No destructive retention jobs, silent IAM/CORS migrations, guessed legal periods,
automatic cloud deployment or new live provider keys were introduced.

## Validation and Reproduction

```sh
npm run compliance:test
npm run compliance:check
node scripts/checkComplianceConfig.mjs csbankroll
npm run csbankroll:validate
npm test
npm run build
```

`compliance:check` prints **variable names only** for frontend secret/debug blockers
and reports unresolved cloud/legal checks. It is not a legal approval command.
Storage/Firestore structural tests do not emulate Firebase authorization; run an
emulator matrix (anonymous, owner, other user, verified admin, forged admin, oversize,
wrong MIME and deletes) before deploying rules. Moderation tests use mocked provider
responses, not live harmful prompts. Browser smoke tests verify links/modal/consent
and unpaid access to crisis resources; they do not prove cloud retention or vendor
compliance. Existing native copied assets must be rebuilt/synced on macOS before
claiming these changes are in an installed iOS app.

## Manual Verification Checklist

### Cloud and Operations

- Confirm the deployed Firebase projects, hosting target, bucket names/regions,
  admin claim provisioning and production rule versions. Review historical
  `isAdmin` profiles and logs before removing the old privilege path in production.
- Use Rules Emulator and real test users to verify owner/other-user denial.
  Inspect GCS IAM, uniform access/public-access prevention, public principals,
  signed URLs/download tokens, CORS methods/origins and service-account privileges.
- Migrate/revoke sensitive bearer links deliberately; do not break evidence
  access mid-dispute. Inventory existing public/shared objects and orphan files.
- Approve retention by data category, then implement/test lifecycle and orphan
  cleanup with ownership checks, retries, dry runs, legal holds, backup handling
  and deletion observability. Review malware/content scanning separately.
- Review App Check enforcement/debug settings, distributed rate limiting, API
  quotas/budgets, provider timeouts, secrets, access logs and security-log retention.
  The existing waitlist rate limiter is process-local, not a distributed guarantee.
- Verify GA/Sentry collection only after opt-in, GPC behavior, vendor console
  defaults, retention/regions, and cookie removal when withdrawing. Check all CDN
  and tag-manager changes in the deployed network trace. Rebuild copied native assets.
- Verify a monitored privacy/support channel, identity checks and rights-request
  workflow; waitlist unsubscribe/suppression must work before sending campaigns.

### Billing and AI Providers

- Verify the actual Apple product, localized price, monthly duration and RevenueCat
  entitlement; test purchase, cancellation, restore, expiration/downgrade and refund.
- Keep timed trials and other offers off until real charge dates, terms and
  pre-charge reminder delivery exist. Test provider emails/notifications and
  ensure in-app dates agree with billing records; no reminder mechanism is claimed.
- Do not enable the legacy seller subscription until complete Stripe lifecycle
  and cancellation paths exist. Account deletion must not be presented as cancellation.
- Configure/test OpenAI generation and moderation access, outage behavior and
  quota preservation. Confirm provider data-retention options, DPA and AI disclosure;
  `store:false` alone does not establish zero retention. Staff UGC reporting and
  abuse escalation; do not imply round-the-clock human crisis monitoring.

### Counsel / Legal

- Finalize controller legal name/address and verified contact, legal bases,
  jurisdictions, sensitive-data/children policy, cross-border terms, privacy rights,
  cookie/marketing choices, retention and deletion exceptions.
- Review processor contracts/subprocessor lists, financial/AI limitations,
  subscription/cancellation/trial notices and FTC/local endorsement rules.
- Review existing `TermsOfService.jsx` and static `terms.html` together; this audit
  does not approve their arbitration, liability, payment, age, or privacy terms.
  Reconcile the technical notice with an approved final policy before launch.

This site and its disclosures are provided for informational purposes only and do
not constitute legal advice; consult qualified counsel for jurisdiction-specific
compliance.