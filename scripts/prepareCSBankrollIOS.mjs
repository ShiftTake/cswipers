import { existsSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { configureIOSProject, readGoogleServiceConfig } from '../csbankroll/iosProject.mjs';
import { loadEnv } from 'vite';

if (process.platform !== 'darwin') {
  console.error('Native iOS preparation requires macOS and Xcode 26+. On this machine, run npm run csbankroll:validate instead.');
  process.exit(1);
}

const root = new URL('../', import.meta.url);
const nativeRoot = fileURLToPath(new URL('csbankroll/', root));
const iosDirectory = fileURLToPath(new URL('csbankroll/ios/', root));
const capacitor = fileURLToPath(new URL('node_modules/@capacitor/cli/bin/capacitor', root));
const assets = fileURLToPath(new URL('node_modules/@capacitor/assets/bin/capacitor-assets', root));

function run(command, args) {
  const result = spawnSync(command, args, { cwd: nativeRoot, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} failed with status ${result.status}.`);
}

try {
  const env = { ...loadEnv('csbankroll', fileURLToPath(root), 'VITE_BANKROLL_'), ...process.env };
  const googlePlistPath = fileURLToPath(new URL('csbankroll/ios-resources/GoogleService-Info.plist', root));
  if (process.env.BANKROLL_GOOGLE_SERVICE_INFO_PLIST) writeFileSync(googlePlistPath, process.env.BANKROLL_GOOGLE_SERVICE_INFO_PLIST, { mode: 0o600 });
  if (!env.VITE_BANKROLL_FIREBASE_PROJECT_ID?.trim()) throw new Error('Set VITE_BANKROLL_FIREBASE_PROJECT_ID before preparing the dedicated iOS auth project.');
  readGoogleServiceConfig(googlePlistPath, env.VITE_BANKROLL_FIREBASE_PROJECT_ID);
  const version = spawnSync('xcodebuild', ['-version'], { encoding: 'utf8' });
  if (version.status !== 0 || Number(version.stdout?.match(/Xcode (\d+)/)?.[1]) < 26 || !/Xcode \d+/.test(version.stdout || '')) throw new Error('Select Xcode 26 or newer with xcode-select before preparing iOS.');
  if (!existsSync(iosDirectory)) run(process.execPath, [capacitor, 'add', 'ios', '--packagemanager', 'SPM']);
  run(process.execPath, [assets, 'generate', '--ios', '--assetPath', '../assets']);
  run(process.execPath, [capacitor, 'sync', 'ios']);
  configureIOSProject(iosDirectory, fileURLToPath(new URL('csbankroll/ios-resources/PrivacyInfo.xcprivacy', root)), process.env.CSBANKROLL_BUILD_NUMBER, googlePlistPath);
  run('plutil', ['-lint', 'ios/App/App/Info.plist', 'ios/App/App/PrivacyInfo.xcprivacy', 'ios/App/App/App.entitlements', 'ios/App/App/GoogleService-Info.plist']);
  console.log('CSBankroll iOS prepared. Open it with npm run csbankroll:ios:open; select your Apple signing team before archiving.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}