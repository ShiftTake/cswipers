'use strict';

const crisisSupportText = "I'm sorry you're going through this. You deserve support. CSBankroll is not an emergency or mental health service. If you are in immediate danger, contact local emergency services now. In the US or Canada, call or text 988. Elsewhere, visit https://findahelpline.com to find local support. Reach out to someone you trust and ask them to stay with you.";
const safeRefusalText = "I can't help with that request. I can help summarize your manual portfolio records.";
const SELF_HARM_CATEGORIES = ['self-harm', 'self-harm/intent', 'self-harm/instructions'];

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function buildModerationDecision(payload) {
  if (!isRecord(payload) || !Array.isArray(payload.results) || payload.results.length !== 1) throw new Error('Invalid moderation response.');
  const result = payload.results[0];
  if (!isRecord(result) || typeof result.flagged !== 'boolean' || !isRecord(result.categories)
    || SELF_HARM_CATEGORIES.some((category) => !Object.hasOwn(result.categories, category) || typeof result.categories[category] !== 'boolean')
    || Object.values(result.categories).some((value) => typeof value !== 'boolean')) throw new Error('Invalid moderation response.');
  if (SELF_HARM_CATEGORIES.some((category) => result.categories[category])) return { action: 'crisis', answer: crisisSupportText };
  if (result.flagged || Object.values(result.categories).some((value) => value)) return { action: 'refuse', answer: safeRefusalText };
  return { action: 'allow' };
}

module.exports = { buildModerationDecision, crisisSupportText, safeRefusalText };