import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const rules = readFileSync(new URL('./storage.rules', import.meta.url), 'utf8');
const normalized = rules.replace(/\s+/g, ' ').trim();
const images = "['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']";
const policies = [
  { path: 'cards', shared: true, upload: 'validUpload(12, imageTypes())' },
  { path: 'club-logos', shared: true, upload: "validUpload(5, ['image/jpeg', 'image/png', 'image/webp'])" },
  { path: 'profile-images', shared: true, upload: 'validUpload(10, imageTypes())' },
  { path: 'verification-docs', shared: false, upload: "validUpload(12, ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'])" },
  { path: 'order-evidence', shared: false, upload: "validUpload(25, ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'video/mp4', 'video/quicktime', 'video/webm'])" },
];

test('structural guardrail (not emulator authorization proof): admin claim or verified existing admin email', () => {
  assert.ok(normalized.includes(
    "function isAdmin() { return signedIn() && ( request.auth.token.get('admin', false) == true || (request.auth.token.get('email_verified', false) == true && request.auth.token.get('email', '') == 'nathanjohns309@gmail.com') ); }",
  ));
  assert.ok(normalized.includes('function signedIn() { return request.auth != null; }'));
  assert.ok(normalized.includes(
    'function isOwnerOrAdmin(userId) { return signedIn() && (request.auth.uid == userId || isAdmin()); }',
  ));
});

test('structural guardrail (not emulator authorization proof): uploads check size and exact declared MIME', () => {
  assert.ok(normalized.includes(
    'function validUpload(maxMegabytes, allowedTypes) { return request.resource.size <= maxMegabytes * 1024 * 1024 && request.resource.contentType in allowedTypes; }',
  ));
  assert.ok(normalized.includes(`function imageTypes() { return ${images}; }`));
  assert.doesNotMatch(rules, /image\/svg|image\/gif|image\/\*|video\/\*|\.matches\s*\(/i);
});

for (const { path, shared, upload } of policies) {
  test(`structural guardrail (not emulator authorization proof): ${path} reads, bounded owner/admin uploads, independent deletes`, () => {
    const header = `match /${path}/{userId}/{allPaths=**} {`;
    const start = normalized.indexOf(header);
    assert.notEqual(start, -1, `Missing ${path} match`);
    const end = normalized.indexOf('}', start + header.length);
    const body = normalized.slice(start + header.length, end).trim();
    const read = shared ? 'signedIn()' : 'isOwnerOrAdmin(userId)';
    assert.equal(body, [
      `allow read: if ${read};`,
      `allow create, update: if isOwnerOrAdmin(userId) && ${upload};`,
      'allow delete: if isOwnerOrAdmin(userId);',
    ].join(' '));
    assert.doesNotMatch(body.match(/allow delete:[^;]+;/)?.[0] || '', /request\.resource|validUpload/);
  });
}

test('structural guardrail (not emulator authorization proof): unmatched paths denied, no extra grants', () => {
  assert.ok(normalized.startsWith("rules_version = '2'; service firebase.storage { match /b/{bucket}/o {"));
  assert.ok(normalized.endsWith('match /{allPaths=**} { allow read, write: if false; } } }'));
  assert.equal((rules.match(/\ballow\b/g) || []).length, policies.length * 3 + 1);
  assert.equal((rules.match(/\bmatch\b/g) || []).length, policies.length + 2);
  assert.equal((rules.match(/\bfunction\b/g) || []).length, 5);
});