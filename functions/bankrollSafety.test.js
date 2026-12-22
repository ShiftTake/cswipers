'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildModerationDecision, crisisSupportText, safeRefusalText } = require('./bankrollSafety');

const categories = () => ({ 'self-harm': false, 'self-harm/intent': false, 'self-harm/instructions': false, violence: false });
const payload = (patch = {}, flagged = false) => ({ results: [{ flagged, categories: { ...categories(), ...patch } }] });

test('valid provider response permits unflagged content', () => {
  assert.deepEqual(buildModerationDecision(payload()), { action: 'allow' });
});

test('every provider self-harm category triggers crisis support regardless of quotes or aggregate flag', () => {
  for (const category of ['self-harm', 'self-harm/intent', 'self-harm/instructions']) {
    for (const flagged of [false, true]) {
      const response = payload({ [category]: true, violence: true }, flagged);
      assert.deepEqual(buildModerationDecision(response), { action: 'crisis', answer: crisisSupportText });
      assert.deepEqual(buildModerationDecision({ ...response, input: 'This is only a quotation.' }), { action: 'crisis', answer: crisisSupportText });
    }
  }
  for (const phrase of ['not an emergency or mental health service', 'local emergency services now', 'US or Canada, call or text 988', 'https://findahelpline.com', 'someone you trust']) assert.ok(crisisSupportText.includes(phrase));
});

test('generic provider flags refuse without crisis classification', () => {
  for (const response of [payload({}, true), payload({ violence: true }, true), payload({ violence: true }, false)]) {
    assert.deepEqual(buildModerationDecision(response), { action: 'refuse', answer: safeRefusalText });
  }
});

test('malformed provider schemas fail closed, including empty or missing self-harm categories', () => {
  for (const response of [
    undefined, null, [], {}, { results: null }, { results: [] }, { results: [null] },
    { results: [...payload().results, ...payload().results] },
    { results: [{ flagged: false, categories: {} }] },
    { results: [{ flagged: false, categories: [] }] },
    { results: [{ flagged: false, categories: { 'self-harm': false } }] },
    { results: [{ categories: categories() }] },
    { results: [{ flagged: 'false', categories: categories() }] },
    payload({ 'self-harm': null }), payload({ 'self-harm/intent': 'false' }),
    payload({ 'self-harm/instructions': 0 }), payload({ violence: null })
  ]) assert.throws(() => buildModerationDecision(response), /Invalid moderation response/);
});