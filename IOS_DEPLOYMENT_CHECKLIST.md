# CSBankroll iOS Deployment Checklist

Status legend: `[ ]` not started, `[~]` in progress, `[x]` complete.

## 1. Stabilize and commit the source
- [x] Commit custom chart replacement and documentation updates
- [x] Push the branch to GitHub
- [x] Confirm the working source state is reproducible

## 2. Configure production environment variables — DEFERRED UNTIL END
- [~] Create `.env.csbankroll` from `.env.csbankroll.example` — local `.env.csbankroll.local` prepared
- [ ] Set dedicated Firebase public configuration
- [ ] Set public production API URL
- [ ] Set public RevenueCat iOS SDK key
- [ ] Set public privacy-policy HTTPS URL
- [ ] Run `npm run csbankroll:services:check`

## 3. Provision isolated Firebase services — DEFERRED UNTIL END
- [ ] Create or confirm dedicated CSBankroll Firebase project
- [ ] Configure Firebase Apple, Google, and phone authentication
- [ ] Add Firebase iOS app configuration
- [ ] Configure backend API and account deletion services
- [ ] Deploy and verify only the required Cloud Functions

## 4. Prepare the native iOS project — DEFERRED UNTIL END
- [ ] Add Firebase `GoogleService-Info.plist` through a secure local env value
- [ ] Run `npm run csbankroll:ios:prepare` on macOS with Xcode 26+
- [ ] Confirm bundle ID `com.cardswipers.csbankroll`
- [ ] Verify privacy manifest and native capabilities

## 5. Configure Apple signing and App Store Connect — DEFERRED UNTIL END
- [ ] Create/select Apple development team
- [ ] Configure signing in Xcode
- [ ] Create app record with bundle ID
- [ ] Configure the $20 monthly subscription product
- [ ] Create App Store Connect API key or `.p8` if Fastlane automation is used

## 6. Configure RevenueCat — DEFERRED UNTIL END
- [ ] Create CSBankroll iOS app entry
- [ ] Add App Store shared secret or StoreKit integration
- [ ] Create `$20/month` entitlement and product mapping
- [ ] Configure server secret outside source control
- [ ] Run live purchase and restore tests

## 7. Complete app user flow and design audit — CURRENT
- [x] Guest browsing and sign-in prompts
- [x] Binder/card create, edit, rename, delete, and navigation flows
- [x] Sale and undo flows
- [x] Portfolio chart ranges, touch/hover, keyboard, and timestamp scaling
- [x] Backup export and restore logic; native cache cleanup tests
- [~] Premium/account UI states — live provider testing deferred
- [ ] Live browser visual pass — browser CDP bridge unavailable; resume on a reconnect

## 8. Complete device and account testing
- [ ] Test guest mode and first-launch experience
- [ ] Test Apple, Google, email, and phone sign-in
- [ ] Test card/binder CRUD, sales, backups, and account isolation
- [ ] Test free card limit and free Card CS quota
- [ ] Test Premium purchase, restore, downgrade, and cancellation
- [ ] Test account deletion and logout behavior
- [ ] Test chart ranges, touch, keyboard, and accessibility

## 9. Complete App Store release assets and legal review
- [ ] Prepare App Store name, subtitle, description, keywords, support URL, and age rating
- [ ] Prepare privacy policy and terms URLs
- [ ] Prepare screenshots and app icon/splash
- [ ] Complete Apple privacy nutrition labels
- [ ] Complete AI, subscription, storage, and deletion disclosures

## 10. Archive, TestFlight, and final verification
- [ ] Increment build number and archive in Xcode or Fastlane
- [ ] Upload an internal TestFlight build
- [ ] Complete TestFlight device testing
- [ ] Verify crash-free launch and native feature behavior
- [ ] Submit for App Review
