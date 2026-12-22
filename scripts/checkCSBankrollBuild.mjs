import assert from 'node:assert/strict';
import { access, readFile, readdir } from 'node:fs/promises';

const directory = new URL('../dist-csbankroll/', import.meta.url);
const html = await readFile(new URL('index.html', directory), 'utf8');
assert.ok(html.includes('<title>CSBankroll</title>'), 'Wrong app entry in the iOS web output.');
assert.ok(!/fonts\.(googleapis|gstatic)\.com|localhost:517\d|127\.0\.0\.1:517\d|@vite\/client/.test(html), 'Release HTML contains a remote font or development-server reference.');
const manifest = JSON.parse(await readFile(new URL('.vite/manifest.json', directory), 'utf8'));
const entries = Object.values(manifest).filter((entry) => entry.isEntry && entry.src !== 'privacy.html');
assert.equal(entries.length, 1, 'CSBankroll must have exactly one app entry.');
for (const entry of Object.values(manifest)) {
  for (const asset of [entry.file, ...(entry.css || []), ...(entry.assets || [])]) {
    assert.ok(!asset.includes('..') && !asset.startsWith('/') && !asset.includes(':'), 'Invalid release asset path.');
    await access(new URL(asset, directory));
  }
  if (entry.file.endsWith('.js')) {
    const javascript = await readFile(new URL(entry.file, directory), 'utf8');
    assert.ok(!/firestore\.googleapis\.com|api\.stripe\.com/.test(javascript), 'Unexpected marketplace/Stripe code in the Portfolio bundle.');
  }
}
const main = await readFile(new URL(entries[0].file, directory), 'utf8');
assert.ok(main.includes('Card Portfolio Value'), 'Portfolio screen missing from production entry.');
assert.ok((await readdir(new URL('assets/', directory))).some((name) => name.endsWith('.woff2')), 'Offline fonts are missing.');
console.log('CSBankroll release assets verified: isolated entry, local fonts, resolvable files, no dev server or marketplace endpoints. Firebase Auth and RevenueCat are allowed.');