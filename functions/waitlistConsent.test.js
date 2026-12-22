const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const validBody = {
  name: '  Test Collector  ',
  email: '  Collector@Example.test  ',
  collectingFocus: 'both',
  lookingFor: 'all',
  launchConsent: true
};
const entryPath = `waitlist/${crypto.createHash('sha256').update('collector@example.test').digest('hex')}`;

function createBackend(seed = {}, duplicateCode = 6) {
  const records = new Map(Object.entries(structuredClone(seed)));
  const writes = [];
  const createAttempts = [];
  const errors = [];
  const timestampMarker = Object.freeze({ serverTimestamp: true });
  const unexpectedCall = () => { throw new Error('Unexpected backend dependency call'); };
  const reference = (key) => ({
    doc: (id) => reference(`${key}/${id}`),
    create: async (value) => {
      createAttempts.push({ path: key, value });
      if (records.has(key)) throw Object.assign(new Error('Already exists'), { code: duplicateCode });
      records.set(key, value);
      writes.push({ path: key, value });
    },
    set: unexpectedCall,
    update: unexpectedCall
  });
  const database = { collection: (name) => reference(name) };
  const firestore = Object.assign(() => database, {
    FieldValue: { serverTimestamp: () => timestampMarker },
    Timestamp: { now: unexpectedCall, fromMillis: unexpectedCall }
  });
  const wrap = (...args) => args.at(-1);
  const listeners = {};
  const modules = {
    crypto,
    'firebase-admin': { initializeApp() {}, firestore, auth: unexpectedCall },
    'firebase-admin/firestore': { FieldValue: firestore.FieldValue, Timestamp: firestore.Timestamp, getFirestore: () => database },
    'firebase-functions/v2/https': { onRequest: wrap },
    'firebase-functions/v2/scheduler': { onSchedule: wrap },
    'firebase-functions/v2/firestore': { onDocumentCreated: wrap, onDocumentWritten: wrap },
    'firebase-functions/params': { defineSecret: (name) => name },
    './clubRoles': { validateClubMemberUpdate: unexpectedCall },
    './rateLimiter': { enforceRateLimit() {} },
    './feeAccounting': {
      buildPayoutPlan: unexpectedCall,
      calculateTransactionAmounts: unexpectedCall,
      resolveCheckoutPrice: unexpectedCall,
      resolveListingFeeAttribution: unexpectedCall
    },
    './bankrollApi': { bankrollApi: unexpectedCall }
  };
  const context = vm.createContext({
    exports: listeners,
    console: { error: (...args) => errors.push(args), log() {} },
    process: { env: {} },
    require: (name) => {
      assert.ok(Object.hasOwn(modules, name), `Unexpected dependency during waitlist test: ${name}`);
      return modules[name];
    }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'index.js'), 'utf8'), context, { filename: 'index.js' });
  assert.equal(typeof listeners.joinWaitlist, 'function');

  const invoke = async (body) => {
    const response = {
      set() {},
      status(code) { this.code = code; return this; },
      json(payload) { this.payload = payload; return this; },
      send(payload) { this.payload = payload; return this; }
    };
    await listeners.joinWaitlist({
      method: 'POST',
      body,
      ip: '192.0.2.10',
      headers: { 'x-forwarded-for': '198.51.100.20' }
    }, response);
    return response;
  };
  return { records, writes, createAttempts, errors, timestampMarker, invoke };
}

test('joinWaitlist rejects missing, false, and string consent without writes', async (context) => {
  for (const [label, consent] of [['missing', undefined], ['false', false], ['string true', 'true'], ['string false', 'false']]) {
    await context.test(label, async () => {
      const backend = createBackend();
      const body = { ...validBody };
      if (consent === undefined) delete body.launchConsent;
      else body.launchConsent = consent;
      const response = await backend.invoke(body);
      assert.equal(response.code, 400);
      assert.match(response.payload.error, /consent/i);
      assert.equal(backend.createAttempts.length, 0);
      assert.equal(backend.writes.length, 0);
      assert.equal(backend.records.size, 0);
    });
  }
});

test('joinWaitlist creates normalized data with server-authored consent metadata and no IP', async () => {
  const backend = createBackend();
  const response = await backend.invoke({
    ...validBody,
    consentVersion: 'client-forged-version',
    consentText: 'client-forged-text',
    consentRecordedAt: 'client-forged-time',
    createdAt: 'client-forged-time',
    ip: '203.0.113.30',
    source: 'client-forged-source'
  });
  assert.equal(response.code, 200, JSON.stringify(backend.errors));
  assert.deepEqual({ ...response.payload }, { ok: true });
  assert.equal(backend.createAttempts.length, 1);
  assert.equal(backend.writes.length, 1);
  assert.equal(backend.records.size, 1);
  const stored = backend.records.get(entryPath);
  assert.ok(stored, 'waitlist document ID must be the hash of the normalized email');
  assert.equal(stored.consentRecordedAt, backend.timestampMarker);
  assert.equal(stored.createdAt, backend.timestampMarker);
  assert.deepEqual({ ...stored }, {
    name: 'Test Collector',
    email: 'collector@example.test',
    collectingFocus: 'both',
    lookingFor: 'all',
    source: 'web_landing',
    launchConsent: true,
    consentVersion: 'launch-updates-2026-12-22',
    consentText: 'I want CardSwipers launch and product-update emails.',
    consentRecordedAt: backend.timestampMarker,
    createdAt: backend.timestampMarker
  });
});

test('joinWaitlist honeypot succeeds without writes regardless of consent', async (context) => {
  for (const consent of [undefined, true]) {
    await context.test(consent === true ? 'with consent' : 'without consent', async () => {
      const backend = createBackend();
      const response = await backend.invoke({ ...validBody, website: 'https://spam.example.test', launchConsent: consent });
      assert.equal(response.code, 200);
      assert.deepEqual({ ...response.payload }, { ok: true });
      assert.equal(backend.createAttempts.length, 0);
      assert.equal(backend.writes.length, 0);
      assert.equal(backend.records.size, 0);
    });
  }
});

test('joinWaitlist duplicates preserve old records without fabricating or replacing consent', async (context) => {
  const legacyRecord = { email: 'collector@example.test', name: 'Original Collector', createdAt: 'original-created-at' };
  const consentedRecord = {
    ...legacyRecord,
    launchConsent: true,
    consentVersion: 'original-version',
    consentText: 'Original consent wording',
    consentRecordedAt: 'original-consent-time'
  };
  for (const duplicateCode of [6, 'already-exists']) {
    for (const [label, original] of [['legacy', legacyRecord], ['consented', consentedRecord]]) {
      await context.test(`${duplicateCode}: ${label}`, async () => {
        const backend = createBackend({ [entryPath]: original }, duplicateCode);
        const response = await backend.invoke({ ...validBody });
        assert.equal(response.code, 200, JSON.stringify(backend.errors));
        assert.deepEqual({ ...response.payload }, { ok: true });
        assert.equal(backend.createAttempts.length, 1);
        assert.equal(backend.writes.length, 0);
        assert.equal(backend.records.size, 1);
        assert.deepEqual(backend.records.get(entryPath), original);
      });
    }
  }
});