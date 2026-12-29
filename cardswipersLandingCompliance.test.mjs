import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const [html, showcase, disclosures, hosting, functions] = await Promise.all([read('./index.html'), read('./CardSwipersShowcase.jsx'), read('./ComplianceDisclosures.jsx'), read('./firebase.json'), read('./functions/index.js')]);

test('public entry is a display-only card portfolio showcase with FAQ and iPhone coming soon', async () => {
  const builtHtml = await read('./dist/index.html');
  assert.ok(html.includes('Card Portfolio Tracker | CardSwipers'));
  assert.ok(builtHtml.includes('<title>Card Portfolio Tracker | CardSwipers</title>'));
  const entryPath = builtHtml.match(/<script[^>]+src="([^"]*main-[^"]+\.js)"/)?.[1];
  assert.ok(entryPath?.startsWith('/assets/main-'));
  const entry = await read(`./dist${entryPath}`);
  assert.ok(entry.includes('Frequently asked questions'));
  assert.ok(!entry.includes('signInWithEmailAndPassword'));
  assert.ok(!entry.includes('CardSwipersLanding'));
  assert.ok(!builtHtml.includes('/portfolio/assets/'));
  assert.ok(showcase.includes('Your cards.'));
  assert.ok(showcase.includes('CARDSWIPERS'));
  assert.ok(showcase.includes('aria-label="CardSwipers home"'));
  assert.ok(showcase.includes('Frequently asked questions'));
  assert.ok(showcase.includes('iPhone app coming soon'));
  assert.ok(!showcase.includes('href="/portfolio/"'));
  assert.ok(!showcase.includes('Log In'));
  assert.ok(!showcase.includes('Join the waitlist'));
  assert.ok(!showcase.includes('waitlist'));
  assert.ok(!html.includes('/portfolio/'));
  await assert.rejects(read('./dist/portfolio/index.html'));
});

test('public Hosting redirects the removed Portfolio web app back to the display site', async () => {
  const config = JSON.parse(await read('./firebase.json'));
  const redirects = config.hosting.find((item) => item.target === 'app').redirects;
  const rewrites = config.hosting.find((item) => item.target === 'app').rewrites;
  assert.ok(redirects.some((rule) => rule.source === '/portfolio/**' && rule.destination === '/'));
  assert.ok(!rewrites.some((rule) => rule.source.includes('waitlist')));
  assert.ok(!functions.includes('exports.joinWaitlist'));
});

test('index entry provides privacy and non-JavaScript disclosure fallback', () => {
  assert.ok(html.includes('src="/main.jsx"'));
  assert.ok(html.includes('<noscript>'));
  assert.ok(html.includes('href="/privacy.html"'));
  assert.ok(html.includes('name="referrer" content="no-referrer"'));
  assert.ok(!html.includes('user-scalable=no'));
  assert.ok(html.includes('do not constitute legal advice'));
});

test('homepage exposes privacy controls before scrolling and uses marketplace footer scope', () => {
  assert.ok(showcase.includes('href="/privacy.html"'));
  assert.ok(showcase.includes('id="faq"'));
  assert.ok(showcase.includes('<DisclosureFooter displayOnly />'));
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

test('showcase build opts into document scrolling so the FAQ/footer are reachable', async () => {
  const showcaseHtml = await read('./dist/index.html');
  const showcaseCss = await read('./showcase.css');
  assert.ok(showcaseHtml.includes('class="cs-showcase"'));
  assert.ok(showcaseCss.includes('body.cs-showcase #root { height: auto'));
  assert.ok(showcaseCss.includes('overflow-y: auto'));
  assert.ok(showcaseCss.includes('overflow-y: visible'));
});