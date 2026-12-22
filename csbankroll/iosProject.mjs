import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import plist from 'plist';
import xcode from 'xcode';

export function readGoogleServiceConfig(googlePlistPath, expectedProjectId) {
  if (!existsSync(googlePlistPath)) throw new Error('Provide the dedicated CSBankroll Firebase iOS config at csbankroll/ios-resources/GoogleService-Info.plist before preparing iOS.');
  const google = plist.parse(readFileSync(googlePlistPath, 'utf8'));
  for (const key of ['PROJECT_ID', 'GOOGLE_APP_ID', 'API_KEY', 'GCM_SENDER_ID', 'CLIENT_ID', 'REVERSED_CLIENT_ID', 'BUNDLE_ID']) {
    if (typeof google[key] !== 'string' || !google[key].trim()) throw new Error(`GoogleService-Info.plist is missing ${key}. Download the dedicated iOS app configuration from Firebase.`);
  }
  if (google.BUNDLE_ID !== 'com.cardswipers.csbankroll') throw new Error('GoogleService-Info.plist BUNDLE_ID must match com.cardswipers.csbankroll.');
  if (google.PROJECT_ID === 'cardswipers-6aa66') throw new Error('GoogleService-Info.plist must use the dedicated CSBankroll Firebase project, not the marketplace project.');
  if (expectedProjectId && google.PROJECT_ID !== expectedProjectId) throw new Error('GoogleService-Info.plist PROJECT_ID does not match VITE_BANKROLL_FIREBASE_PROJECT_ID.');
  return google;
}

export function configureIOSProject(iosDirectory, privacySource, buildNumber, googlePlistPath) {
  if (buildNumber !== undefined && !/^\d+$/.test(buildNumber)) throw new Error('CSBANKROLL_BUILD_NUMBER must be a positive integer.');
  if (buildNumber !== undefined && Number(buildNumber) < 1) throw new Error('CSBANKROLL_BUILD_NUMBER must be a positive integer.');
  const google = googlePlistPath ? readGoogleServiceConfig(googlePlistPath) : undefined;
  const projectPath = join(iosDirectory, 'App', 'App.xcodeproj', 'project.pbxproj');
  const appPath = join(iosDirectory, 'App', 'App');
  const project = xcode.project(projectPath);
  project.parseSync();
  let group = project.findPBXGroupKey({ name: 'Resources' });
  if (!group) {
    const resources = project.addPbxGroup([], 'Resources');
    group = resources.uuid;
    project.getPBXGroupByKey(project.getFirstProject().firstProject.mainGroup).children.push({ value: group, comment: 'Resources' });
  }
  if (!project.hasFile('App/PrivacyInfo.xcprivacy')) project.addResourceFile('App/PrivacyInfo.xcprivacy', { lastKnownFileType: 'text.xml', target: project.getFirstTarget().uuid }, group);
  if (google && !project.hasFile('App/GoogleService-Info.plist')) project.addResourceFile('App/GoogleService-Info.plist', { lastKnownFileType: 'text.plist.xml', target: project.getFirstTarget().uuid }, group);
  project.updateBuildProperty('IPHONEOS_DEPLOYMENT_TARGET', '16.0');
  project.updateBuildProperty('CODE_SIGN_ENTITLEMENTS', 'App/App.entitlements');
  const attributes = project.getFirstProject().firstProject.attributes;
  attributes.TargetAttributes ||= {};
  const targetAttributes = attributes.TargetAttributes[project.getFirstTarget().uuid] ||= {};
  targetAttributes.SystemCapabilities ||= {};
  targetAttributes.SystemCapabilities['com.apple.SignInWithApple'] = { enabled: 1 };
  targetAttributes.SystemCapabilities['com.apple.Push'] = { enabled: 1 };
  targetAttributes.SystemCapabilities['com.apple.BackgroundModes'] = { enabled: 1 };
  const entitlementsPath = join(appPath, 'App.entitlements');
  const entitlements = existsSync(entitlementsPath) ? plist.parse(readFileSync(entitlementsPath, 'utf8')) : {};
  entitlements['com.apple.developer.applesignin'] = ['Default'];
  entitlements['aps-environment'] ||= 'development';
  const infoPath = join(appPath, 'Info.plist');
  const info = plist.parse(readFileSync(infoPath, 'utf8'));
  info.NSCameraUsageDescription = 'Add a photo of a trading card to your binder.';
  info.NSPhotoLibraryUsageDescription = 'Choose trading card photos for your private card binders.';
  info.ITSAppUsesNonExemptEncryption = false;
  info.FirebaseAppDelegateProxyEnabled = true;
  info.UIBackgroundModes = [...new Set([...(info.UIBackgroundModes || []), 'remote-notification'])];
  if (google) {
    info.CFBundleURLTypes ||= [];
    for (const scheme of [google.REVERSED_CLIENT_ID, `app-${google.GOOGLE_APP_ID.replaceAll(':', '-')}`]) {
      if (!info.CFBundleURLTypes.some((entry) => entry.CFBundleURLSchemes?.includes(scheme))) info.CFBundleURLTypes.push({ CFBundleTypeRole: 'Editor', CFBundleURLSchemes: [scheme] });
    }
    copyFileSync(googlePlistPath, join(appPath, 'GoogleService-Info.plist'));
  }
  if (buildNumber !== undefined) info.CFBundleVersion = buildNumber;
  copyFileSync(privacySource, join(appPath, 'PrivacyInfo.xcprivacy'));
  writeFileSync(entitlementsPath, plist.build(entitlements));
  writeFileSync(infoPath, plist.build(info));
  writeFileSync(projectPath, project.writeSync());
}