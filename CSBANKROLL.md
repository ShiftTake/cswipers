# CSBankroll

An isolated portfolio iOS app variant. It shares the existing CardSwipers logo,
icon/splash source assets, charcoal surfaces, rose actions, and gold value accents.
It does not load the marketplace, clubs, Firestore web SDK, or Stripe. It uses
dedicated Firebase Apple/Google/phone/email authentication and RevenueCat/StoreKit subscriptions.
The original CardSwipers entry, build output, and native project are unchanged.
The in-app CSBankroll mark reuses the red-lettering-on-black `image (3).png` asset.
The shared native icon/splash source assets remain unchanged.

## Run and test

```sh
npm run csbankroll:dev
npm run csbankroll:test
npm run csbankroll:build
npm run csbankroll:validate
npm run csbankroll:services:check
```

Preview: http://127.0.0.1:5175. Output: `dist-csbankroll`.

Create named Card Binders; add card photos, purchase costs, acquisition expenses,
estimated values, and notes. Select a card from the booklet to edit it or record a
sale. Swipe right to start booking a profit, left to start booking a loss, or up
to open the whole booklet. Equivalent buttons support mouse and keyboard users.
Enter the sale price, then any additional expenses. The calculated net result,
not the swipe direction, determines whether the transaction is a profit or loss.
Sold cards leave active inventory; the ledger retains their sales. Undo restores
inventory. Estimated values never count toward realized profit. All amounts are USD.

## Portfolio performance

The Portfolio bottom tab opens **Card Portfolio Value**, with the chart, recorded
portfolio history, and **Ask Card CS**. Binder creation and card management live
under the separate Binders tab; card details remain part of that navigation area.

The Bankroll screen includes a custom local SVG line chart with 1D, 1W, 1M, 1Y, 5Y, and 10Y ranges. Touch or hover shows the recorded value at that point; a keyboard-accessible history slider is also available. The chart has no external chart-data or chart-library request. The portfolio total always covers all binders, independently of the binder filter.

Portfolio value = active-card estimates + sale proceeds - selling expenses.
Proceeds are assumed retained; this version has no cash withdrawal ledger.
Period growth subtracts changes in total card cost basis so newly added purchase
costs are not counted as gains. The percentage is this adjusted change divided
by the opening portfolio value, not an annualized or time-weighted return. With
a zero opening value, only dollar growth is shown.

Snapshots are saved on opening the app and on every saved change, including
estimate edits, sales, and undo. History starts when tracking is first enabled;
past estimates are not reconstructed from current card prices. Ranges without
a full history show "Since tracking began". The chart carries the last recorded
value between observations, with no background market-price feed. Backups include
history, and older backups without history remain supported.

## Free and Premium

One **$20 USD/month** auto-renewing subscription includes Ask Card CS, unlimited
card-value tracking, and unlimited stored cards/transactions. The App Store product
must be configured at that price; the purchase sheet displays the store's actual
localized price. Free allows **20 total stored cards**, including sold cards, and
**one successful Card CS question/answer per account**. There is no separate
transaction-count cap. Failed/unconfigured AI requests never consume the free
answer. Premium removes the AI answer quota, subject to a 10-second server
cooldown and one in-flight request per account.

Adding cards and restoring/importing backups enforce the free card limit at the
save boundary. Existing over-limit books are never truncated on downgrade, and
existing-card edits/sales/export remain available. No new IDs can be added while
over the limit. Unlimited means no plan-imposed card count, not unlimited device
disk space; photos and snapshots still consume the WebView storage quota.

RevenueCat's verified entitlement supplies Premium, with purchase, restore, and
Apple subscription-management controls. No local "Premium" toggle exists. The
free-chat quota is server-controlled; Firebase verifies identity and RevenueCat
is queried server-side before each answer. The offline card cap is a client-side
product restriction, not tamper-proof DRM: local storage can be altered on a
modified client. A future cloud-card service must enforce counts server-side too.

## Accounts and Configuration

First launch opens an empty **$0 Card Portfolio Value** screen with no mandatory
signup screen. Guests can browse Portfolio, chart ranges, Binders, and Ledger.
Creating binders/cards, using Card CS, upgrading, opening Account, and exporting
prompt a dismissible signup sheet. Guest books are always empty, are not saved,
and never read a prior account's local book. There is no unauthenticated write or
paid-entitlement bypass.

Signup offers **Continue with Apple**, **Continue with Google**, **Continue with
text**, and email as a fallback. SMS uses international E.164 numbers and six-digit
verification codes; web uses Firebase reCAPTCHA, iOS uses native Firebase phone
verification. Apple/Google credentials bridge into the same dedicated Firebase
JS identity used by the API and RevenueCat. The plugin/SDK manages Apple nonces.

Firebase IndexedDB persistence restores a signed-in account on later launches
without another login prompt. Session restoration happens behind the guest view;
mutating actions wait for it in the signup sheet. Explicit logout, revoked/expired
credentials, cleared device storage, or reinstall can require authentication again.

The Account tab supports name/email/phone display, email verification, password reset,
logout, restore purchases, subscription management, and password-confirmed account
deletion. Password reset is shown only for password accounts. Registration by email
uses an 8-character minimum. Apple/Google deletion requests provider reauthentication;
phone deletion requires a recent SMS sign-in. Native Apple deletion revokes Apple
authorization before deleting the Firebase identity. Logout
unmounts the book; local portfolios and usage counters use account-specific keys.
The older shared device book is not silently assigned: its explicit import action
is in Account > Portfolio data and respects the card cap.

Use a **dedicated Firebase project** for Portfolio. Do not configure this client
against the marketplace Auth project: deleting an Auth user deletes that identity
project-wide. Firebase App Check, anti-abuse limits, and production auth settings
must be reviewed before public launch. No analytics SDK is initialized here.

Set public frontend values from `.env.csbankroll.example` in
`.env.csbankroll.local`, or the matching GitHub repository variables for iOS CI.
Never put RevenueCat secret keys or OpenAI keys in any `VITE_` variable. Without
account config, the $0 guest portfolio still opens and signup reports services as
unconfigured. There is no local-preview account bypass. It never grants Premium
and never makes a fake purchase.
`csbankroll:ios:prepare` now stops if required service/public-policy settings are
missing. `csbankroll:validate` still supports a local unconfigured web preview;
passing it alone does not mean billing or authentication has been deployed.

1. Enable Firebase Apple, Google, Phone, and Email/Password providers. Configure
	authorized web domains, SMS regions/quotas and abuse protection, verification
	templates, password reset, and email-enumeration protection. For Apple web
	sign-in configure its Services ID, return URL, team and private key in Firebase;
	keep the private key out of the frontend. For Google configure OAuth consent.
2. Deploy the isolated deny-all Firestore client rules with
	`firebase deploy --config csbankroll/firebase.json --only firestore:rules --project YOUR_PORTFOLIO_PROJECT`.
	Only the Admin SDK may access `bankrollAccess`; clients must not write quota.
3. Configure `BANKROLL_REVENUECAT_SECRET_KEY` and `BANKROLL_OPENAI_API_KEY` using
	Firebase Secret Manager in that project. Configure nonsecret function env
	`BANKROLL_PREMIUM_ENTITLEMENT=premium`, `BANKROLL_AI_MODEL=gpt-4o-mini`, and
	`BANKROLL_ALLOWED_ORIGINS` (comma-separated, including `capacitor://localhost`
	and your production HTTPS web origin). Never use wildcard CORS.
4. Deploy only `functions:bankrollApi` from the root configuration to the dedicated
	project. Do not deploy the marketplace functions as part of this setup. Set
	`VITE_BANKROLL_API_URL` to that function's HTTPS URL ending in `/bankrollApi`.
5. In App Store Connect create a monthly auto-renewable subscription priced at
	$20 USD. In RevenueCat attach it to the `premium` entitlement and current
	offering's monthly package. Disable purchase-transfer/alias behavior that could
	let multiple application accounts share one subscription unexpectedly. Review
	RevenueCat restore behavior deliberately, including account deletion/recreation.
6. Supply the public iOS RevenueCat SDK key, privacy-policy URL, and the same
	`premium` entitlement ID. Configure RevenueCat's App Store server credentials.
	Live purchase/restore and renew/expire scenarios require Sandbox/TestFlight.

Account deletion requires recent provider reauthentication, deletes the Firebase Auth
identity and free-chat access record server-side, then removes that account's
device-local book. It does not erase copies on other devices or user exports,
cancel an Apple subscription, or delete provider-retained billing records.
Publish provider retention/deletion processes in your privacy policy. Cloud
portfolio synchronization is **not** implemented.

## Card CS API

`functions/bankrollApi.js` exposes authenticated POST `/access`, POST `/chat`, and
DELETE `/account`. Chat requires a verified email, an available RevenueCat service,
or a verified Firebase SMS identity, and explicit UI consent to share the question, portfolio totals and card changes
with OpenAI. Photos and notes are excluded. Responses summarize manually entered
records only; this is not live market data or financial advice. The UI remains
honest when services are unavailable, and disabled purchase controls take no money.

`portfolioInsightContext` prepares integer-cent totals, the selected chart range,
and per-card value changes adjusted for added cost basis. It omits photos, notes,
and the complete book. New snapshots retain the card-level values needed for
attribution. Older aggregate-only snapshots explicitly report attribution as
unavailable, rather than guessing which cards caused a historic change.

## Storage

This initial version is local-only, stored in the app's WebView localStorage.
Accounts are authenticated, but cloud portfolio synchronization is not provided.
Export JSON backups regularly:
uninstalling the app, clearing site data, or losing the device can lose the book.
Restore replaces the current book after confirmation and validates its accounting.
Photos are resized before saving; storage capacity depends on the device.
Sales track external transactions only; no money moves through this app.
On iOS, export writes a temporary JSON file and opens the native share sheet so
the backup can be saved to Files. The temporary file is cleaned after sharing or
cancellation. Web previews still download JSON. Restore uses the system file picker.
Fonts are bundled locally, so the portfolio does not need Google Fonts or a network
connection to open. Once installed, the native app loads its compiled local bundle.

## Separate iOS pipeline

The `CSBankroll iOS` GitHub Actions workflow runs the release tests and production
asset checks, generates a separate Capacitor iOS project with bundle ID
`com.cardswipers.csbankroll`, and compiles both simulator Debug and unsigned device
Release builds. It checks the built app's privacy manifest and publishes a zipped
**simulator** app plus the web bundle. It does not sign, export an IPA, or upload
to TestFlight. The GitHub workflow itself must pass on macOS before claiming a
successful native build; the Windows checks do not compile Swift.

Requirements: **macOS, Xcode 26+, Node 22+, and an iOS 16+ device**.
On the Mac:

```sh
npm ci
npm run csbankroll:ios:prepare
npm run csbankroll:ios:open
```

Preparation is idempotent. It runs release validation, creates the native project
if missing, regenerates icons/splash, syncs Filesystem, Share, RevenueCat and native Firebase Auth plugins, and
applies the app privacy manifest, photo/camera usage descriptions, iOS 16 minimum,
and export-compliance flag. Existing signing settings are preserved. `ios:add`
and `ios:sync` are aliases for the same preparation command. Do not use a raw
`cap add` as a substitute: the preparation step must run before archiving.

The generated `csbankroll/ios` directory is ignored by git and recreated in CI.
Place the **dedicated Portfolio iOS app's** `GoogleService-Info.plist` in
`csbankroll/ios-resources/GoogleService-Info.plist` (ignored by git). The bundle ID
must be `com.cardswipers.csbankroll`, and PROJECT_ID must match the web auth config.
For CI, supply its XML as the `BANKROLL_GOOGLE_SERVICE_INFO_PLIST` repository secret.
Preparation adds the plist resource, Google callback schemes, Sign in with Apple,
Push Notifications and remote-notification background capability. Phone silent
verification requires a valid APNs key uploaded to Firebase and appropriate device
provisioning. Verify Firebase's fallback reCAPTCHA callback on a real device too.
The native Firebase Google trait uses Swift 6.1 tooling in Xcode 26; review Apple
entitlements/provisioning for Release as well as Debug. No actual provider login
or SMS delivery can be verified without the real console configuration.
The source of the privacy manifest is `csbankroll/ios-resources/PrivacyInfo.xcprivacy`.
It declares no tracking, account/purchase/AI data categories, and the Filesystem
timestamp-access reason C617.1. Review the merged RevenueCat SDK privacy manifest
and actual deployed service behavior before completing App Store privacy answers.
The export-compliance flag assumes the current
app uses only standard OS/browser encryption, with no custom encryption features.

### Device and TestFlight Gate

1. Register `com.cardswipers.csbankroll` in the Apple Developer portal and create
	its App Store Connect app record. These cannot be verified from this workspace.
2. Select your Apple team under Signing & Capabilities in the generated App target.
	Ensure Xcode is signed into your Apple Developer account.
3. Use a new build number for each upload. Before preparing, set the
	`CSBANKROLL_BUILD_NUMBER` environment variable to a positive integer; CI uses
	the GitHub run number. Set the marketing version in Xcode as appropriate.
4. On a real iPhone, test cold launch and relaunch in airplane mode, card photo
	selection, multiple binders, chart scrubbing, profit/loss sales, undo, backup
	to Files, cancellation, and restore. Check safe areas and keyboard visibility.
5. In Xcode choose a physical/generic iOS destination, then **Product > Archive**.
	In Organizer, validate and distribute to App Store Connect/TestFlight. An
	unsigned simulator artifact cannot be installed on a real phone or uploaded.
6. Supply the privacy-policy URL, support URL, screenshots, age rating, and App
	Privacy answers in App Store Connect. Explain local-only storage and manual
	estimates in release metadata. No Apple approval is implied by a local build.
7. Test guest-first $0 view, each signup action gate, Apple/Google/SMS signup and
	returning-session restore, verification, reset, logout, account switching/deletion, the 20/21
	card boundary, free AI success versus failure, second-answer paywall, purchase,
	restore, expiry and downgrade. Configure a real privacy-policy URL before IAP
	submission. Unconfigured native account services are a release blocker.

Windows can run `npm run csbankroll:validate` and browser smoke tests only. Native
preparation intentionally stops before generating Swift project paths on Windows.
The existing CardSwipers iOS project and signing identity are not modified.