# Code-Based Data Collection Inventory

Reviewed 2026-12-22. This inventories current source paths and conditional features,
not an attestation of live settings. Processing may occur only after a provider is
configured or a user invokes a feature. No cloud data, cookies from an actual
production domain, vendor console, or executed DPA was inspected.

**Public-site boundary:** the production root build is a static Card Portfolio
iPhone-app showcase, FAQ and disclosures page. It has no browser login, Portfolio
web app, waitlist, upload or marketplace chat. The separate iOS app and separately
hosted admin/legacy services have different collection surfaces below; do not
attribute those app/backend flows to the public showcase bundle.

| Surface | Fields / technical data | Purpose / destination | Retention / controls | Exact source paths |
|---|---|---|---|---|
| **Public display website** | No account, waitlist, upload, portfolio entry, or user prompt is submitted by this root build. Hosting receives request IP/headers/URL; Google Fonts receives font requests. | Static showcase and FAQ, with links to privacy and the planned iPhone app | No portfolio or account state is saved by this page. Hosting/font-provider logs and regions remain infrastructure-specific. | `showcase-main.jsx`, `CardSwipersShowcase.jsx`, `index.html`, `showcase.css` |
| Legacy waitlist records | Historic records may contain name, email and collecting interests | Existing Firestore collection; current showcase has no intake form or Hosting rewrite | Current source removes the handler/export. Any previously deployed direct function endpoint must be decommissioned in Firebase Functions. Existing records have no automatic deletion/unsubscribe schedule verified here. | `functions/index.js`, `firestore.rules`, `CARDSWIPERS_LANDING_AUDIT.md` |
| Marketplace email signup/login/reset | Email, password submitted to Firebase Auth, display name/username; verification/provider identifiers | Authentication, account recovery and user profiles | Persistent Firebase session in IndexedDB/local storage; provider auth retention and deletion need console review | `firebase.js`, `CardSwipersLanding.jsx` |
| Portfolio signup | Apple/Google identity credential, provider ID, name/email if supplied, E.164 phone and SMS code, or email/password fallback | Dedicated Firebase project; native Firebase auth plugin, Apple/Google, reCAPTCHA/APNs for phone as configured | IndexedDB session persistence; account-scoped device book; provider revocation/reauth deletion paths. No unauthenticated guest book is saved. | `bankrollIdentity.mjs`, `bankrollAuthPolicy.mjs`, `BankrollSignIn.jsx`, `BankrollAccounts.jsx` |
| Portfolio records | Card names/photos/notes, costs, manual estimated values, acquisition costs, sales, binder IDs, valuation history | Device localStorage; optional user-generated JSON backup and native sharing | No portfolio cloud sync. Exported/shared copies cannot be recalled. Clearing/uninstall can erase device data. | `CSBankroll.jsx`, `bankrollModel.mjs`, `bankrollBackup.mjs` |
| Portfolio purchases and quota | Firebase UID, store transaction/receipt/entitlement metadata, monthly package, successful-free-answer counter and in-flight lease/timestamps | Apple/RevenueCat and `bankrollAccess/{uid}` through Admin SDK | Purchase-provider records separate from account deletion; quotas server-side. No timed trial/reminder scheduler. | `bankrollBilling.mjs`, `BankrollAccounts.jsx`, `functions/bankrollApi.js`, `functions/bankrollPolicy.js` |
| Card CS input | Question, currency, selected date range, manual portfolio values and per-card change context; card names can themselves contain personal text | OpenAI moderation and generation through authenticated backend | No app chat-history persistence/logging added; response held in component memory. OpenAI generation uses store:false, not a zero-retention guarantee. | `BankrollPortfolioDetails.jsx`, `bankrollModel.mjs` (`portfolioInsightContext`), `functions/bankrollApi.js` |
| Card CS output/safety | Generated text, moderation category decisions, fixed crisis/refusal replies | Client response; moderation provider checks input and output | Safety replies do not consume free answer; errors fail closed. No human emergency dispatch or universal detection. | `functions/bankrollSafety.js`, `functions/bankrollApi.js` |
| Card listing/post/scanner | Photos, OCR text, title/set/card number, condition, asking/estimated values, preferences and tags | Firebase Storage/Firestore; native ML Kit; Pokémon TCG API or Wikidata name queries and remote card image URLs | Listing reads intentionally shared signed-in; filename/URL metadata may persist. Deleting a record is not proven to purge its storage object. | `CardSwipersLanding.jsx`, `cardScanner.js`, `CardScannerModal.jsx`, `storage.rules` |
| Profile and clubs | Display/profile image, contact/profile preferences, club descriptions/logos, access roles, members and posts | Firestore/Storage for discovery, membership and moderation | Shared media read scope is signed-in, not strictly per-owner; data deletion and moderator access require review | `CardSwipersLanding.jsx`, `ClubAdminView.jsx`, `ClubMembersView.jsx`, `functions/index.js` |
| Peer/club chat and reporting | Message text, participant IDs, offers, timestamps, unread state, reports/ban/review reasons | Firestore plus authorized parties/moderation workflows | Human-to-human UGC; not continuously monitored for emergencies. No newly claimed AI filter for this channel. | `CardSwipersLanding.jsx`, `NotificationHub.jsx`, `firestore.rules`, `functions/index.js` |
| Seller verification | Legal name, birth date, email, phone, notes, image/document URL, verification state | Firebase Storage/Firestore and authorized admin; Stripe Identity where enabled | Sensitive bearer download URLs persist until revocation/object deletion; no approved automated TTL known | `CardSwipersLanding.jsx`, `Admin.jsx`, `functions/index.js`, `storage.rules` |
| Orders/shipping/disputes | Buyer/seller IDs, address, order amount, tracking, receipts, dispute explanation and photo/video evidence | Firebase, enabled Stripe flows, Shippo/carriers | Payment pipeline false in current branch; code remains present. Statutory/payment/dispute retention requires counsel and provider review. | `CardSwipersLanding.jsx`, `functions/index.js`, `functions/searchService.js`, `storage.rules` |
| Optional Analytics | Device/browser and usage data under provider defaults; default page-view sending/advertising signals disabled in init | Firebase Analytics only after saved optional opt-in and absent GPC | Opt-out disables future collection; existing cookies/events not erased automatically; verify enhanced-measurement/data settings | `firebase.js`, `telemetryPolicy.mjs`, `ComplianceDisclosures.jsx` |
| Optional diagnostics | Only allowlisted event metadata and generic exception type, without original text, payload, URL, user, breadcrumb or stack content | Configured Sentry DSN after opt-in | Replay, automatic tracing/session tracking and default integrations disabled; vendor logs/retention still need review | `main.jsx`, `telemetryPolicy.mjs` |
| Anti-abuse/security | IP/network/browser details, reCAPTCHA/App Check signals, forwarded-IP rate-limit keys, admin actions | Google/Firebase security providers; in-memory limiter and operational logs | Essential/security processing separate from optional analytics. Process-local limiter is not distributed; proxy header trust needs infra review. | `firebase.js`, `bankrollIdentity.mjs`, `functions/rateLimiter.js`, `functions/index.js` |
| Fonts/images/external links | Standard request metadata, possibly a remote image token/query | Hosted Google Fonts in original HTML; remote card/user image hosts; user-invoked Apple/provider/help links | Portfolio fonts local; response Referrer-Policy hardened in Firebase Hosting source. Actual third-party network behavior still needs browser verification. | `index.html`, `CardSwipersLanding.jsx`, `bankroll-main.jsx`, `ComplianceDisclosures.jsx`, `firebase.json` |
| Chart rendering | Portfolio time/value points | TradingView Lightweight Charts runs locally; attribution links go to TradingView if clicked | No remote TradingView portfolio feed or chart data upload is configured | `BankrollPortfolio.jsx` |

## Browser State and Similar Technologies

- `cardswipers.optional-telemetry.v1` records allowed/denied preference in localStorage.
- Firebase Auth persists authentication in IndexedDB or localStorage according to
  the app/platform; Firebase Firestore cache persists marketplace data where configured.
- `csbankroll.account.<uid>.v1` stores a user's device-only portfolio;
  account-scoped `.chatUsage` holds a local display copy, not authoritative quota.
- The older `csbankroll.v1` book is imported only explicitly and is not silently
  assigned to an account. Guests do not write portfolio data.
- Firebase Analytics, if allowed, and security/provider SDKs may use cookies or
  other identifiers. Exact cookies, durations, regions and deployed tag additions
  require a live inventory. No complete cookie-name/expiry list is invented here.
- No Meta Pixel, Hotjar, PostHog, Clarity or similar direct integration was found
  in the audited source entry points. Bundled dependencies are not evidence that
  every feature is enabled. Copied native build assets may be stale until rebuilt.

## Upload Paths and Rule Limits

| Path | Write limit/types in source | Intended direct SDK readers |
|---|---|---|
| `cards/{uid}/...` | 12 MiB, JPEG/PNG/WebP/HEIC/HEIF | Signed-in users |
| `club-logos/{uid}/...` | 5 MiB, JPEG/PNG/WebP | Signed-in users |
| `profile-images/{uid}/...` | 10 MiB, JPEG/PNG/WebP/HEIC/HEIF | Signed-in users |
| `verification-docs/{uid}/...` | 12 MiB, same images or PDF | Owner or trusted admin |
| `order-evidence/{uid}/...` | 25 MiB, same images or MP4/QuickTime/WebM | Owner or trusted admin |

MIME checks use request metadata, not malware/byte validation. Independent owner/admin
delete rules are present. Firebase download tokens, GCS IAM, privileged SDK access,
object lifecycle and CORS are independent of these reader rules. No expiry or public
access guarantee follows merely from this table.

## Unknowns Requiring Verification

Actual processors/entities/DPAs and hosting regions; cloud deployment/rules version;
Storage IAM/CORS/public objects and bearer token inventories; per-category TTLs and
orphan cleanup; security/analytics/AI/billing retention; marketing suppression and
unsubscribe; legal controller/contact and jurisdiction-specific rights; deployed
offer/trial eligibility and pre-charge reminder delivery; provider monitoring and
human moderation response times. See `COMPLIANCE_SECURITY_AUDIT.md` for the manual
checklist and risk statuses.