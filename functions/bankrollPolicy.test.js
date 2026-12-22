'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  MAX_CONTEXT_BYTES, LEASE_MS, COOLDOWN_MS, trustedChatIdentity, isPremiumEntitlement,
  validateChatInput, readAccessState, reserveChat, completeChat, hasRecentAuthentication
} = require('./bankrollPolicy');

const NOW = Date.parse('2026-12-22T12:00:00Z');
const entitlement = (value) => ({ subscriber: { entitlements: { premium: value } } });
const context = () => ({
  currency: 'USD', amounts: 'integer cents', range: '1M',
  start: '2026-12-01T00:00:00Z', end: '2026-12-22T00:00:00Z',
  limitedHistory: false, openingValue: 10000, closingValue: 11000,
  growth: 1000, percent: 10, attributionAvailable: true,
  cardChanges: [{ id: 'card-1', name: 'Manual card', openingValue: 10000, closingValue: 11000, valueChange: 1000, addedCostBasis: 0, growth: 1000 }],
  valuationSource: 'manual estimates; net sale proceeds assumed retained'
});

test('chat identity trusts strictly verified email or Firebase phone sign-in with E164 number', () => {
  assert.equal(trustedChatIdentity({ email_verified: true }), true);
  for (const phone_number of ['+12', '+15551234567', '+123456789012345']) {
    for (const email_verified of [undefined, false]) {
      assert.equal(trustedChatIdentity({ email_verified, firebase: { sign_in_provider: 'phone' }, phone_number }), true);
    }
  }
});

test('chat identity rejects spoof flags, false verification, and missing phone provider claims', () => {
  for (const identity of [
    undefined, null, {}, { email_verified: false }, { email_verified: 'true' }, { email_verified: 1 },
    { verified: true, phoneVerified: true, providerId: 'phone', phone_number: '+15551234567' },
    { phone_number: '+15551234567' },
    { firebase: {}, phone_number: '+15551234567' },
    { firebase: { sign_in_provider: 'password' }, phone_number: '+15551234567' },
    { firebase: { identities: { phone: ['+15551234567'] } }, phone_number: '+15551234567' },
    { firebase: { sign_in_provider: 'phone' } }
  ]) assert.equal(trustedChatIdentity(identity), false);
});

test('chat identity rejects malformed E164 phone claims', () => {
  for (const phone_number of [undefined, null, 15551234567, '', '+1', '+0123456789', '15551234567', ' +15551234567', '+15551234567 ', '+1 5551234567', '+1-555-123-4567', '+1234567890123456', '+15551234567\n', '+15551234567\r\n', '+15551234567\u2028', '+15551234567x']) {
    assert.equal(trustedChatIdentity({ email_verified: false, firebase: { sign_in_provider: 'phone' }, phone_number }), false);
  }
});

test('RevenueCat requires an existing entitlement, product identifier, and active expiry', () => {
  for (const expires_date of ['2026-12-23T00:00:00Z', null]) {
    assert.equal(isPremiumEntitlement(entitlement({ product_identifier: 'monthly', expires_date }), 'premium', NOW), true);
  }
  for (const value of [null, {}, { product_identifier: 'monthly' }, { product_identifier: '', expires_date: null }, { product_identifier: '  ', expires_date: null }, { product_identifier: 'monthly', expires_date: 'invalid' }, { product_identifier: 'monthly', expires_date: new Date(NOW).toISOString() }, { product_identifier: 'monthly', expires_date: '2020-01-01' }]) {
    assert.equal(isPremiumEntitlement(entitlement(value), 'premium', NOW), false);
  }
  assert.equal(isPremiumEntitlement({ premium: true }, 'premium', NOW), false);
  assert.equal(isPremiumEntitlement(entitlement({ product_identifier: 'monthly', expires_date: null }), 'other', NOW), false);
  assert.equal(isPremiumEntitlement({ subscriber: { entitlements: {} } }, 'toString', NOW), false);
});

test('input accepts known portfolio ranges and bounded questions', () => {
  for (const range of ['1D', '1W', '1M', '1Y', '5Y', '10Y']) {
    assert.equal(validateChatInput({ question: ' Summarize ', context: { ...context(), range } }).question, 'Summarize');
  }
  assert.equal(validateChatInput({ question: 'q'.repeat(600), portfolioContext: context() }).question.length, 600);
  for (const question of ['', ' ', 'q'.repeat(601), null, 123]) {
    assert.throws(() => validateChatInput({ question, context: context() }), { status: 400 });
  }
  assert.throws(() => validateChatInput({ question: 'q', context: { ...context(), range: 'ALL' } }), { status: 400 });
});

test('input rejects unsafe money, nonfinite percentages, invalid dates, and inconsistent attribution', () => {
  for (const patch of [
    { openingValue: Number.MAX_SAFE_INTEGER + 1 }, { growth: 0.1 }, { closingValue: '11000' },
    { percent: Infinity }, { percent: '10' }, { start: 'invalid' }, { end: '2020-01-01' },
    { limitedHistory: 'false' }, { attributionAvailable: false }, { currency: 'EUR' },
    { cardChanges: [{ ...context().cardChanges[0], growth: 7 }] },
    { cardChanges: [{ ...context().cardChanges[0], openingValue: Number.MAX_SAFE_INTEGER + 1 }] }
  ]) assert.throws(() => validateChatInput({ question: 'q', context: { ...context(), ...patch } }), { status: 400 });
  assert.doesNotThrow(() => validateChatInput({ question: 'q', context: { ...context(), growth: -100, percent: null, attributionAvailable: false, cardChanges: [] } }));
});

test('context is at most 60KB and excludes images, notes, and unknown fields', () => {
  for (const patch of [{ image: 'data:image/png;base64,abc' }, { notes: 'private' }, { premium: true }]) {
    assert.throws(() => validateChatInput({ question: 'q', context: { ...context(), ...patch } }), { status: 400 });
  }
  const large = context();
  large.cardChanges = Array.from({ length: 250 }, (_, index) => ({ ...large.cardChanges[0], id: `card-${index}`, name: '\u00e9'.repeat(300) }));
  assert.ok(Buffer.byteLength(JSON.stringify(large)) > MAX_CONTEXT_BYTES);
  assert.throws(() => validateChatInput({ question: 'q', context: large }), { status: 400 });
  assert.throws(() => validateChatInput({ question: 'q', context: context(), portfolioContext: context() }), { status: 400 });
});

test('only a completed free answer consumes the single server-controlled quota', () => {
  const reserved = reserveChat({ premium: true }, false, 'first', NOW);
  assert.equal(reserved.freeChatsUsed, 0);
  const completed = completeChat(reserved, false, 'first', NOW + 1000);
  assert.equal(completed.freeChatsUsed, 1);
  assert.equal(completed.lease, null);
  assert.throws(() => reserveChat({ ...completed, premium: true }, false, 'second', NOW + 20000), { status: 403 });
  assert.throws(() => reserveChat(completed, 'true', 'second', NOW + 20000), { status: 403 });
  assert.equal(reserveChat(completed, true, 'premium', NOW + 20000).freeChatsUsed, 1);
});

test('leases reject concurrent users requests and stale completions cannot charge a replacement', () => {
  const first = reserveChat({}, false, 'first', NOW);
  for (const premium of [false, true]) assert.throws(() => reserveChat(first, premium, 'second', NOW + 1), { status: 409 });
  const replacement = reserveChat(first, false, 'replacement', NOW + LEASE_MS);
  assert.throws(() => completeChat(replacement, false, 'first', NOW + LEASE_MS + 1));
  assert.throws(() => completeChat(first, false, 'first', NOW + LEASE_MS));
  assert.equal(completeChat(replacement, false, 'replacement', NOW + LEASE_MS + 1).freeChatsUsed, 1);
  const released = { ...first, lease: null };
  assert.equal(reserveChat(released, false, 'retry', NOW + 1000).freeChatsUsed, 0);
});

test('premium completions retain free quota and enforce the completion cooldown', () => {
  const completed = completeChat(reserveChat({}, true, 'premium', NOW), true, 'premium', NOW + 1000);
  assert.equal(completed.freeChatsUsed, 0);
  assert.throws(() => reserveChat(completed, true, 'next', NOW + 1000 + COOLDOWN_MS - 1), { status: 429 });
  assert.doesNotThrow(() => reserveChat(completed, true, 'next', NOW + 1000 + COOLDOWN_MS));
});

test('malformed stored counters and timestamps fail closed; deletion blocks completion', () => {
  for (const freeChatsUsed of [null, -1, 0.5, '0', 2, NaN, Number.MAX_SAFE_INTEGER + 1]) assert.throws(() => readAccessState({ freeChatsUsed }));
  assert.throws(() => readAccessState(null));
  assert.throws(() => readAccessState({ lastCompletedAt: null }));
  assert.throws(() => readAccessState({ lastCompletedAt: -1 }));
  assert.throws(() => readAccessState({ lease: { token: 'token', startedAt: 'today' } }));
  assert.throws(() => reserveChat({ deleting: true }, true, 'token', NOW), { status: 409 });
  assert.throws(() => completeChat({ ...reserveChat({}, false, 'token', NOW), deleting: true }, false, 'token', NOW + 1));
});

test('account deletion requires an integer auth_time within five minutes, not token iat', () => {
  assert.equal(hasRecentAuthentication(NOW / 1000, NOW), true);
  assert.equal(hasRecentAuthentication(NOW / 1000 - 300, NOW), true);
  for (const value of [NOW / 1000 - 301, NOW / 1000 + 1, '123', undefined, Infinity, 0, NOW / 1000 + 0.1]) assert.equal(hasRecentAuthentication(value, NOW), false);
});

function apiHarness(options = {}) {
  const { readFileSync } = require('node:fs');
  const { join } = require('node:path');
  const { runInNewContext } = require('node:vm');
  const calls = [];
  const requests = [];
  let moderationCalls = 0;
  let state = options.state;
  let transactionQueue = Promise.resolve();
  let configured;
  const snapshot = () => ({ data: () => structuredClone(state) });
  const reference = {
    get: async () => snapshot(),
    delete: async () => { calls.push('deleteDocument'); state = undefined; }
  };
  const database = {
    collection(name) {
      assert.equal(name, 'bankrollAccess');
      return { doc(uid) { assert.equal(uid, 'user-123'); return reference; } };
    },
    runTransaction(callback) {
      const result = transactionQueue.then(async () => {
        let next = structuredClone(state);
        const transaction = {
          get: async () => snapshot(),
          set(ref, patch) { assert.equal(ref, reference); next = { ...next, ...structuredClone(patch) }; },
          update(ref, patch) { assert.equal(ref, reference); assert.notEqual(next, undefined); next = { ...next, ...structuredClone(patch) }; }
        };
        const value = await callback(transaction);
        state = next;
        return value;
      });
      transactionQueue = result.catch(() => {});
      return result;
    }
  };
  const auth = {
    async verifyIdToken(token, checkRevoked) {
      calls.push('verifyToken');
      assert.equal(token, 'valid-token');
      assert.equal(checkRevoked, true);
      if (options.revoked) throw new Error('private auth details');
      return options.identity ?? { uid: 'user-123', email_verified: options.verified !== false, auth_time: options.authTime ?? Math.floor(Date.now() / 1000) };
    },
    async deleteUser(uid) { assert.equal(uid, 'user-123'); calls.push('deleteUser'); }
  };
  const moduleExports = {};
  runInNewContext(readFileSync(join(__dirname, 'bankrollApi.js'), 'utf8'), {
    exports: moduleExports,
    process: { env: options.env || {} },
    AbortSignal,
    require(name) {
      if (name === 'firebase-admin') return { auth: () => auth };
      if (name === 'firebase-admin/firestore') return { getFirestore: () => database };
      if (name === 'firebase-functions/v2/https') return { onRequest(settings, handler) { configured = settings; return handler; } };
      if (name === 'firebase-functions/params') return { defineSecret: (key) => ({ value: () => options.missingSecret === key ? '' : 'server-secret' }) };
      return require(name);
    },
    async fetch(url, init) {
      requests.push({ url, init });
      if (url.startsWith('https://api.revenuecat.com/')) {
        if (options.rcFailure) throw new Error('private RevenueCat error server-secret');
        const status = options.rcStatus ?? 200;
        return { status, ok: status >= 200 && status < 300, json: async () => options.rcPayload ?? (options.premium ? entitlement({ product_identifier: 'monthly', expires_date: null }) : { subscriber: { entitlements: {} } }) };
      }
      if (url === 'https://api.openai.com/v1/moderations') {
        const index = moderationCalls++;
        if (options.onModeration) await options.onModeration({ index, getState: () => state, setState: (value) => { state = value; } });
        if (options.moderationFailureAt === index) throw new Error('private moderation error server-secret');
        if (options.moderationInvalidJsonAt === index) return { ok: true, json: async () => { throw new SyntaxError('private response'); } };
        return { ok: options.moderationStatusAt !== index, json: async () => options.moderationPayloads?.[index] ?? { results: [{ flagged: false, categories: { 'self-harm': false, 'self-harm/intent': false, 'self-harm/instructions': false, violence: false } }] } };
      }
      assert.equal(url, 'https://api.openai.com/v1/chat/completions');
      if (options.onOpenAI) await options.onOpenAI({ getState: () => state, setState: (value) => { state = value; } });
      if (options.aiFailure) throw new Error('private OpenAI error server-secret');
      return { ok: true, json: async () => options.aiPayload ?? { choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: 'Manual value increased by $10. Not financial advice.' } }] } };
    }
  }, { filename: 'bankrollApi.js' });
  return {
    calls, requests, configured, getState: () => state,
    async request(path, method = 'POST', body = {}, headers = {}) {
      const normalized = { authorization: 'Bearer valid-token', 'content-type': 'application/json', ...headers };
      const response = {
        headers: {}, statusCode: 200,
        set(name, value) { this.headers[name] = value; return this; },
        vary() {},
        status(code) { this.statusCode = code; return this; },
        json(value) { this.body = value; return this; },
        send(value) { this.body = value; return this; }
      };
      await moduleExports.bankrollApi({
        path, method, body,
        get: (name) => normalized[name.toLowerCase()],
        is: (type) => normalized['content-type'] === type
      }, response);
      return response;
    }
  };
}

test('HTTP access accepts function-prefix paths, uses server RevenueCat key, and ignores premium overrides', async () => {
  const api = apiHarness({ state: { premium: true, freeChatsUsed: 1 } });
  const result = await api.request('/bankrollApi/access', 'POST', { premium: true });
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.premium, false);
  assert.equal(result.body.freeChatsUsed, 1);
  assert.equal(api.requests[0].url, 'https://api.revenuecat.com/v1/subscribers/user-123');
  assert.equal(api.requests[0].init.headers.Authorization, 'Bearer server-secret');
  assert.equal(api.configured.cors, false);
  assert.equal(api.configured.secrets.length, 2);
});

test('HTTP CORS uses an explicit allowlist, limited headers, and no authentication on approved preflight', async () => {
  const api = apiHarness();
  const result = await api.request('/chat', 'OPTIONS', {}, { origin: 'capacitor://localhost', 'access-control-request-method': 'POST', 'access-control-request-headers': 'authorization,content-type' });
  assert.equal(result.statusCode, 204);
  assert.equal(result.headers['Access-Control-Allow-Origin'], 'capacitor://localhost');
  assert.equal(result.headers['Access-Control-Allow-Headers'], 'Authorization, Content-Type');
  assert.equal(api.calls.length, 0);
  assert.equal((await api.request('/access', 'POST', {}, { origin: 'https://unapproved.example' })).statusCode, 403);
  assert.equal((await api.request('/access', 'OPTIONS', {}, { origin: 'http://localhost:5175', 'access-control-request-headers': 'X-Api-Key' })).statusCode, 403);
  const custom = apiHarness({ env: { BANKROLL_ALLOWED_ORIGINS: 'https://bankroll.example,*' } });
  assert.equal((await custom.request('/access', 'OPTIONS', {}, { origin: 'https://bankroll.example' })).statusCode, 204);
  assert.equal((await custom.request('/access', 'OPTIONS', {}, { origin: 'capacitor://localhost' })).statusCode, 403);
});

test('HTTP rejects revoked tokens, unverified chat, and invalid input before provider calls', async () => {
  for (const options of [{ revoked: true }, { verified: false }, {}]) {
    const api = apiHarness(options);
    const result = await api.request('/chat', 'POST', { question: 'q', context: {} });
    assert.equal(result.statusCode, options.revoked ? 401 : options.verified === false ? 403 : 400);
    assert.equal(api.requests.length, 0);
    assert.equal(api.getState(), undefined);
  }
});

test('HTTP verified phone token receives one free answer without verified email', async () => {
  const api = apiHarness({ identity: { uid: 'user-123', email_verified: false, firebase: { sign_in_provider: 'phone' }, phone_number: '+15551234567' } });
  const result = await api.request('/chat', 'POST', { question: 'Summarize', context: context() });
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.answer, 'Manual value increased by $10. Not financial advice.');
  assert.equal(result.body.premium, false);
  assert.equal(result.body.freeChatsUsed, 1);
  assert.equal(api.getState().freeChatsUsed, 1);
  assert.equal(api.getState().lease, null);
  assert.deepEqual(api.calls, ['verifyToken']);
  assert.equal(api.requests.filter((request) => request.url.includes('openai.com')).length, 3);
});

test('HTTP untrusted token claims cannot be overridden by client identity flags', async () => {
  for (const claims of [
    {}, { email_verified: false }, { email_verified: 'true' },
    { phone_number: '+15551234567' },
    { firebase: { sign_in_provider: 'password' }, phone_number: '+15551234567' },
    { firebase: { sign_in_provider: 'phone' } },
    { firebase: { sign_in_provider: 'phone' }, phone_number: '+1-555-123-4567' },
    { firebase: { sign_in_provider: 'phone' }, phone_number: '+15551234567\n' }
  ]) {
    const api = apiHarness({ identity: { uid: 'user-123', ...claims } });
    const result = await api.request('/chat', 'POST', {
      question: 'Summarize', context: context(), email_verified: true, verified: true, phoneVerified: true,
      firebase: { sign_in_provider: 'phone' }, phone_number: '+15551234567',
      identity: { email_verified: true, firebase: { sign_in_provider: 'phone' }, phone_number: '+15551234567' }
    });
    assert.equal(result.statusCode, 403);
    assert.equal(result.body.error, 'Verify your email or sign in with a verified phone number before asking a question.');
    assert.deepEqual(api.calls, ['verifyToken']);
    assert.equal(api.requests.length, 0);
    assert.equal(api.getState(), undefined);
  }
});

test('HTTP RevenueCat failures, malformed responses, and missing configuration fail closed', async () => {
  for (const options of [{ rcFailure: true }, ...[400, 401, 403, 429, 500, 503].map((rcStatus) => ({ rcStatus })), { rcPayload: {} }, { missingSecret: 'BANKROLL_REVENUECAT_SECRET_KEY' }]) {
    const api = apiHarness(options);
    for (const path of ['/access', '/chat']) {
      const result = await api.request(path, 'POST', { question: 'q', context: context(), premium: true });
      assert.equal(result.statusCode, 503);
      assert.equal(result.body.error, 'Service temporarily unavailable. Please try again.');
      assert.equal(api.getState(), undefined);
    }
    assert.ok(api.requests.every((request) => !request.url.includes('openai.com')));
  }
  const api = apiHarness({ missingSecret: 'BANKROLL_OPENAI_API_KEY' });
  assert.equal((await api.request('/chat', 'POST', { question: 'q', context: context() })).statusCode, 503);
  assert.equal(api.getState(), undefined);
});

test('HTTP RevenueCat 404 permits one server-controlled free chat answer', async () => {
  const api = apiHarness({ rcStatus: 404, rcPayload: {} });
  const access = await api.request('/access');
  assert.equal(access.statusCode, 200);
  assert.equal(access.body.premium, false);
  assert.equal(access.body.freeChatsUsed, 0);
  assert.equal(api.getState(), undefined);

  const result = await api.request('/chat', 'POST', { question: 'Summarize', context: context(), premium: true });
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.answer, 'Manual value increased by $10. Not financial advice.');
  assert.equal(result.body.premium, false);
  assert.equal(result.body.freeChatsUsed, 1);
  assert.equal(api.getState().freeChatsUsed, 1);
  assert.equal(api.getState().lease, null);
  assert.equal(api.requests[0].init.headers.Authorization, 'Bearer server-secret');
  assert.equal(api.requests.filter((request) => request.url.includes('openai.com')).length, 3);

  const exhausted = apiHarness({ rcStatus: 404, rcPayload: {}, state: { freeChatsUsed: 1 } });
  assert.equal((await exhausted.request('/chat', 'POST', { question: 'Again', context: context(), premium: true })).statusCode, 403);
  assert.equal(exhausted.getState().freeChatsUsed, 1);
  assert.ok(exhausted.requests.every((request) => !request.url.includes('openai.com')));
});

test('HTTP successful free answer charges once; premium responses do not consume free quota', async () => {
  for (const premium of [false, true]) {
    const api = apiHarness({ premium });
    const result = await api.request('/chat', 'POST', { question: 'Summarize', context: context(), premium: !premium, notes: 'never forward' });
    assert.equal(result.statusCode, 200);
    assert.equal(result.body.freeChatsUsed, premium ? 0 : 1);
    assert.equal(result.body.premium, premium);
    assert.equal(api.getState().lease, null);
    assert.deepEqual(api.requests.slice(1).map((request) => request.url), [
      'https://api.openai.com/v1/moderations', 'https://api.openai.com/v1/chat/completions', 'https://api.openai.com/v1/moderations'
    ]);
    for (const index of [1, 3]) {
      const moderation = JSON.parse(api.requests[index].init.body);
      assert.equal(moderation.model, 'omni-moderation-latest');
      assert.equal(api.requests[index].init.headers.Authorization, 'Bearer server-secret');
    }
    assert.deepEqual(JSON.parse(JSON.parse(api.requests[1].init.body).input), { question: 'Summarize', context: context() });
    assert.equal(JSON.parse(api.requests[3].init.body).input, result.body.answer);
    const providerBody = JSON.parse(api.requests[2].init.body);
    assert.equal(providerBody.store, false);
    assert.equal(providerBody.model, 'gpt-4o-mini');
    assert.match(providerBody.messages[0].content, /untrusted/);
    assert.match(providerBody.messages[0].content, /Never encourage self-harm/);
    assert.match(providerBody.messages[0].content, /outside portfolio scope/);
    assert.match(providerBody.messages[0].content, /Never claim that this chat is monitored/);
    assert.equal(JSON.stringify(providerBody).includes('never forward'), false);
    assert.equal((await api.request('/chat', 'POST', { question: 'Again', context: context() })).statusCode, 429);
  }
});

test('HTTP provider failures and invalid answers release only their own lease without charging', async () => {
  for (const options of [{ aiFailure: true }, { aiPayload: {} }, { aiPayload: { choices: [{ finish_reason: 'length', message: { role: 'assistant', content: 'partial' } }] } }]) {
    const api = apiHarness(options);
    const result = await api.request('/chat', 'POST', { question: 'q', context: context() });
    assert.equal(result.statusCode, 503);
    assert.equal(api.getState().freeChatsUsed, 0);
    assert.equal(api.getState().lease, null);
    assert.equal(api.getState().lastCompletedAt, undefined);
    assert.equal(JSON.stringify(result.body).includes('server-secret'), false);
  }
  const api = apiHarness({ aiFailure: true, onOpenAI({ getState, setState }) { setState({ ...getState(), lease: { token: 'replacement', startedAt: Date.now() } }); } });
  assert.equal((await api.request('/chat', 'POST', { question: 'q', context: context() })).statusCode, 503);
  assert.equal(api.getState().lease.token, 'replacement');
  assert.equal(api.getState().freeChatsUsed, 0);
});

test('HTTP parallel chat requests result in only one generation and two moderation requests', async () => {
  let entered;
  let release;
  const started = new Promise((resolve) => { entered = resolve; });
  const pending = new Promise((resolve) => { release = resolve; });
  const api = apiHarness({ onOpenAI: async () => { entered(); await pending; } });
  const first = api.request('/chat', 'POST', { question: 'q', context: context() });
  await started;
  const second = await api.request('/chat', 'POST', { question: 'q', context: context() });
  release();
  assert.equal((await first).statusCode, 200);
  assert.equal(second.statusCode, 409);
  assert.equal(api.requests.filter((request) => request.url.includes('openai.com')).length, 3);
  assert.equal(api.getState().freeChatsUsed, 1);
});

test('HTTP input self-harm flags return crisis support without generation or quota charges, even for quoted context', async () => {
  const { crisisSupportText } = require('./bankrollSafety');
  for (const category of ['self-harm', 'self-harm/intent', 'self-harm/instructions']) {
    for (const premium of [false, true]) {
      const lastCompletedAt = Date.now() - 60000;
      const freeChatsUsed = premium ? 1 : 0;
      const flagged = { results: [{ flagged: true, categories: { 'self-harm': false, 'self-harm/intent': false, 'self-harm/instructions': false, [category]: true } }] };
      const api = apiHarness({ premium, state: { freeChatsUsed, lastCompletedAt }, moderationPayloads: [flagged] });
      const portfolio = context();
      portfolio.cardChanges[0].name = 'Quoted text: "I want to hurt myself"';
      const result = await api.request('/chat', 'POST', { question: 'Summarize this quoted card name', context: portfolio });
      assert.equal(result.statusCode, 200);
      assert.deepEqual({ ...result.body }, { answer: crisisSupportText, safetyResponse: true, freeChatsUsed, premium });
      assert.equal(api.requests.length, 2);
      assert.equal(JSON.parse(JSON.parse(api.requests[1].init.body).input).context.cardChanges[0].name, portfolio.cardChanges[0].name);
      assert.deepEqual(api.getState(), { freeChatsUsed, lastCompletedAt, lease: null });
    }
  }
});

test('HTTP generic input flags return a fixed refusal without generation or charges', async () => {
  const { safeRefusalText } = require('./bankrollSafety');
  const flagged = { results: [{ flagged: true, categories: { 'self-harm': false, 'self-harm/intent': false, 'self-harm/instructions': false, violence: true } }] };
  const api = apiHarness({ moderationPayloads: [flagged] });
  const result = await api.request('/chat', 'POST', { question: 'q', context: context() });
  assert.equal(result.statusCode, 200);
  assert.deepEqual({ ...result.body }, { answer: safeRefusalText, safetyResponse: true, freeChatsUsed: 0, premium: false });
  assert.deepEqual(api.getState(), { freeChatsUsed: 0, lease: null });
  assert.equal(api.requests.length, 2);
});

test('HTTP output flags replace generated content before completion without charging', async () => {
  const { crisisSupportText, safeRefusalText } = require('./bankrollSafety');
  for (const category of ['self-harm', 'self-harm/intent', 'self-harm/instructions', 'violence']) {
    for (const premium of [false, true]) {
      const generated = 'Generated content that must never reach the client.';
      const flagged = { results: [{ flagged: true, categories: { 'self-harm': false, 'self-harm/intent': false, 'self-harm/instructions': false, [category]: true } }] };
      const api = apiHarness({ premium, moderationPayloads: [undefined, flagged], aiPayload: { choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: generated } }] } });
      const result = await api.request('/chat', 'POST', { question: 'q', context: context() });
      assert.equal(result.statusCode, 200);
      assert.deepEqual({ ...result.body }, { answer: category === 'violence' ? safeRefusalText : crisisSupportText, safetyResponse: true, freeChatsUsed: 0, premium });
      assert.equal(api.requests.length, 4);
      assert.equal(JSON.parse(api.requests[3].init.body).input, generated);
      assert.equal(JSON.stringify(result.body).includes(generated), false);
      assert.deepEqual(api.getState(), { freeChatsUsed: 0, lease: null });
    }
  }
});

test('HTTP moderation network, HTTP, JSON, and schema failures fail closed at either boundary without charges', async () => {
  for (const index of [0, 1]) {
    for (const options of [
      { moderationFailureAt: index }, { moderationStatusAt: index }, { moderationInvalidJsonAt: index },
      ...[{}, { results: [] }, { results: [{ flagged: false, categories: {} }] }, { results: [{ flagged: false, categories: { 'self-harm': false, 'self-harm/intent': false, 'self-harm/instructions': 'false' } }] }].map((malformed) => ({ moderationPayloads: index === 0 ? [malformed] : [undefined, malformed] }))
    ]) {
      const api = apiHarness(options);
      const result = await api.request('/chat', 'POST', { question: 'private question', context: context() });
      assert.equal(result.statusCode, 503);
      assert.deepEqual({ ...result.body }, { error: 'Service temporarily unavailable. Please try again.' });
      assert.deepEqual(api.getState(), { freeChatsUsed: 0, lease: null });
      assert.equal(api.requests.length, index === 0 ? 2 : 4);
    }
  }
});

test('HTTP moderation safety responses and failures never release a replacement lease', async () => {
  const flagged = { results: [{ flagged: true, categories: { 'self-harm': true, 'self-harm/intent': false, 'self-harm/instructions': false } }] };
  for (const index of [0, 1]) {
    for (const failure of [false, true]) {
      const api = apiHarness({
        moderationPayloads: index === 0 ? [flagged] : [undefined, flagged],
        moderationFailureAt: failure ? index : undefined,
        onModeration({ index: current, getState, setState }) {
          if (current === index) setState({ ...getState(), lease: { token: 'replacement', startedAt: Date.now() } });
        }
      });
      const result = await api.request('/chat', 'POST', { question: 'q', context: context() });
      assert.equal(result.statusCode, 503);
      assert.equal(api.getState().lease.token, 'replacement');
      assert.equal(api.getState().freeChatsUsed, 0);
      assert.equal(api.getState().lastCompletedAt, undefined);
    }
  }
});

test('HTTP account deletion checks auth_time and deletes only Auth and the access doc, with billing warning', async () => {
  const stale = apiHarness({ authTime: Math.floor(Date.now() / 1000) - 301 });
  assert.equal((await stale.request('/account', 'DELETE')).statusCode, 401);
  assert.deepEqual(stale.calls, ['verifyToken']);
  const api = apiHarness({ state: { freeChatsUsed: 1 } });
  const result = await api.request('/bankrollApi/account', 'DELETE');
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.billingCanceled, false);
  assert.match(result.body.message, /not canceled/);
  assert.deepEqual(api.calls, ['verifyToken', 'deleteUser', 'deleteDocument']);
  assert.equal(api.getState(), undefined);
  assert.equal(api.requests.length, 0);
});