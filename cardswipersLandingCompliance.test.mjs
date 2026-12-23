import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const [html, landing, disclosures, hosting] = await Promise.all([read('./index.html'), read('./CardSwipersLanding.jsx'), read('./ComplianceDisclosures.jsx'), read('./firebase.json')]);

test('index entry provides privacy and non-JavaScript disclosure fallback', () => {
  assert.ok(html.includes('src="/main.jsx"'));
  assert.ok(html.includes('<noscript>'));
  assert.ok(html.includes('href="/privacy.html"'));
  assert.ok(html.includes('name="referrer" content="no-referrer"'));
  assert.ok(html.includes('do not constitute legal advice'));
});

test('homepage exposes privacy controls before scrolling and uses marketplace footer scope', () => {
  assert.ok(landing.includes('Privacy & Disclosures'));
  assert.ok(landing.includes('className="cs-landing-privacy"'));
  assert.ok(landing.includes('<DisclosureFooter marketplace />'));
  assert.ok(landing.includes('<DisclosureFooter compact marketplace />'));
  assert.ok(disclosures.includes('Marketplace messages are between people, not AI.'));
  assert.ok(disclosures.includes('!marketplace &&'));
});

test('Hosting privacy aliases exist before the catch-all route', () => {
  const config = JSON.parse(hosting);
  const rewrites = config.hosting.find((item) => item.target === 'app').rewrites;
  const fallback = rewrites.findIndex((item) => item.source === '**');
  for (const path of ['/privacy', '/privacy-policy']) {
    const index = rewrites.findIndex((item) => item.source === path && item.destination === '/privacy.html');
    assert.ok(index >= 0 && index < fallback);
  }
});