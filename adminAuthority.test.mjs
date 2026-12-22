import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const rules = await readFile(new URL('./firestore.rules', import.meta.url), 'utf8');
const backend = await readFile(new URL('./functions/index.js', import.meta.url), 'utf8');

test('structural guardrail: Firestore admin access never trusts a user profile flag', () => {
  const adminRule = rules.slice(rules.indexOf('function isAdmin()'), rules.indexOf('function isSelf('));
  assert.ok(adminRule.includes("request.auth.token.get('admin', false) == true"));
  assert.ok(!adminRule.includes('get(/databases'));
  assert.ok(rules.includes("affectedKeys().hasAny(['isAdmin', 'role', 'status'])"));
  assert.ok(rules.includes("request.resource.data.get('isAdmin', false) == false"));
});

test('backend admin gate rejects profile-only promotion and only trusts strict token claims', async () => {
  const source = backend.slice(backend.indexOf('function hasAdminRole('), backend.indexOf('async function writeAdminLog('));
  for (const [identity, allowed] of [[{ uid: 'user' }, false], [{ uid: 'user', admin: 'true' }, false], [{ uid: 'admin', admin: true }, true]]) {
    let profileRead = false;
    const sandbox = { requireAuth: async () => identity, getUserProfile: async () => { profileRead = true; return { isAdmin: true }; } };
    vm.createContext(sandbox);
    const run = vm.runInContext(`${source}; requireAdmin`, sandbox);
    if (allowed) assert.equal((await run({})).uid, 'admin');
    else await assert.rejects(run({}), /Admin access required/);
    assert.equal(profileRead, false);
  }
});