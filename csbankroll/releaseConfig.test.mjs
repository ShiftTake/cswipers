import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import plist from 'plist';

const config = JSON.parse(await readFile(new URL('./capacitor.config.json', import.meta.url), 'utf8'));
const original = JSON.parse(await readFile(new URL('../capacitor.config.json', import.meta.url), 'utf8'));

test('iOS uses a supported custom WKWebView scheme', () => {
  assert.equal(config.server.iosScheme, 'capacitor');
  assert.ok(!['http', 'https', 'file'].includes(config.server.iosScheme));
});

test('Portfolio has an isolated bundle identity and compiled web directory', () => {
  assert.equal(config.appId, 'com.cardswipers.csbankroll');
  assert.equal(config.appId, original.appId);
  assert.equal(config.appName, original.appName);
  assert.equal(fileURLToPath(new URL(config.webDir + '/', new URL('./', import.meta.url))), fileURLToPath(new URL('../dist-csbankroll/', import.meta.url)));
});

test('release configuration never points at a development server or enables release debugging', () => {
  assert.equal(config.server.url, undefined);
  assert.notEqual(config.server.cleartext, true);
  assert.equal(config.server.allowNavigation, undefined);
  assert.equal(config.ios.webContentsDebuggingEnabled, false);
  assert.equal(config.loggingBehavior, 'debug');
});

test('only required native plugins are included and match the locked root dependency declarations', async () => {
  const native = JSON.parse(await readFile(new URL('./package.json', import.meta.url), 'utf8'));
  const root = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.deepEqual(config.includePlugins, ['@capacitor/filesystem', '@capacitor/share', '@revenuecat/purchases-capacitor', '@capacitor-firebase/authentication']);
  for (const [name, version] of Object.entries(native.dependencies)) assert.equal(root.dependencies[name], version, `${name} version mismatch`);
});

test('privacy manifest declares account, purchase and AI context data without tracking', async () => {
  const privacy = plist.parse(await readFile(new URL('./ios-resources/PrivacyInfo.xcprivacy', import.meta.url), 'utf8'));
  assert.equal(privacy.NSPrivacyTracking, false);
  for (const type of ['NSPrivacyCollectedDataTypeEmailAddress', 'NSPrivacyCollectedDataTypeUserID', 'NSPrivacyCollectedDataTypePurchaseHistory', 'NSPrivacyCollectedDataTypeOtherUserContent']) assert.ok(privacy.NSPrivacyCollectedDataTypes.some((entry) => entry.NSPrivacyCollectedDataType === type));
  assert.ok(privacy.NSPrivacyCollectedDataTypes.every((entry) => entry.NSPrivacyCollectedDataTypeTracking === false));
  assert.deepEqual(privacy.NSPrivacyTrackingDomains, []);
  assert.ok(privacy.NSPrivacyAccessedAPITypes.some((entry) => entry.NSPrivacyAccessedAPIType === 'NSPrivacyAccessedAPICategoryFileTimestamp' && entry.NSPrivacyAccessedAPITypeReasons.includes('C617.1')));
});

test('native authentication bridges credentials to JS auth and includes only the Google SPM trait', () => {
  assert.deepEqual(config.plugins.FirebaseAuthentication, { skipNativeAuth: true, providers: ['apple.com', 'google.com', 'phone'] });
  assert.equal(config.experimental.ios.spm.packageOptions['@capacitor-firebase/authentication'].symlink, true);
  assert.deepEqual(config.experimental.ios.spm.packageTraits['@capacitor-firebase/authentication'], ['Google']);
  assert.equal(config.experimental.ios.spm.swiftToolsVersion, '6.1');
});