'use strict';

const MAX_CONTEXT_BYTES = 60 * 1024;
const LEASE_MS = 120000;
const COOLDOWN_MS = 10000;
const RANGES = new Set(['1D', '1W', '1M', '1Y', '5Y', '10Y']);

class PolicyError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function trustedChatIdentity(identity) {
  return identity?.email_verified === true
    || (identity?.firebase?.sign_in_provider === 'phone'
      && typeof identity.phone_number === 'string'
      && /^\+[1-9][0-9]{1,14}(?![\s\S])/.test(identity.phone_number));
}

function isPremiumEntitlement(payload, name = 'premium', now = Date.now()) {
  const entitlements = payload?.subscriber?.entitlements;
  if (!isRecord(entitlements) || !Object.hasOwn(entitlements, name)) return false;
  const entitlement = entitlements[name];
  if (!isRecord(entitlement) || typeof entitlement.product_identifier !== 'string' || !entitlement.product_identifier.trim()) return false;
  if (entitlement.expires_date === null) return true;
  return typeof entitlement.expires_date === 'string'
    && Number.isFinite(Date.parse(entitlement.expires_date))
    && Date.parse(entitlement.expires_date) > now;
}

function validateChatInput(body) {
  const invalid = () => { throw new PolicyError(400, 'Invalid question or portfolio context.'); };
  if (!isRecord(body) || typeof body.question !== 'string' || !body.question.trim() || body.question.length > 600) invalid();
  if (body.context !== undefined && body.portfolioContext !== undefined) invalid();
  const context = body.context ?? body.portfolioContext;
  if (!isRecord(context)) invalid();
  let serialized;
  try {
    serialized = JSON.stringify(context);
  } catch {
    invalid();
  }
  if (Buffer.byteLength(serialized, 'utf8') > MAX_CONTEXT_BYTES) invalid();
  const fields = new Set(['currency', 'amounts', 'range', 'start', 'end', 'limitedHistory', 'openingValue', 'closingValue', 'growth', 'percent', 'attributionAvailable', 'cardChanges', 'valuationSource']);
  if (Object.keys(context).some((key) => !fields.has(key))) invalid();
  if (context.currency !== 'USD' || context.amounts !== 'integer cents' || !RANGES.has(context.range)) invalid();
  const validDate = (value) => typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value));
  if (!validDate(context.start) || !validDate(context.end) || Date.parse(context.start) > Date.parse(context.end)) invalid();
  if (typeof context.limitedHistory !== 'boolean' || typeof context.attributionAvailable !== 'boolean') invalid();
  if (![context.openingValue, context.closingValue, context.growth].every(Number.isSafeInteger)) invalid();
  if (context.percent !== null && (typeof context.percent !== 'number' || !Number.isFinite(context.percent))) invalid();
  if (context.valuationSource !== 'manual estimates; net sale proceeds assumed retained' || !Array.isArray(context.cardChanges)) invalid();
  if (!context.attributionAvailable && context.cardChanges.length) invalid();
  const cardFields = new Set(['id', 'name', 'openingValue', 'closingValue', 'valueChange', 'addedCostBasis', 'growth']);
  const seen = new Set();
  for (const card of context.cardChanges) {
    if (!isRecord(card) || Object.keys(card).some((key) => !cardFields.has(key))) invalid();
    if (typeof card.id !== 'string' || !card.id.trim() || card.id.length > 200 || seen.has(card.id)) invalid();
    if (typeof card.name !== 'string' || !card.name.trim() || card.name.length > 300) invalid();
    if (![card.openingValue, card.closingValue, card.valueChange, card.addedCostBasis, card.growth].every(Number.isSafeInteger)) invalid();
    if (card.valueChange !== card.closingValue - card.openingValue || card.growth !== card.valueChange - card.addedCostBasis) invalid();
    seen.add(card.id);
  }
  return { question: body.question.trim(), context };
}

function readAccessState(data) {
  const state = data === undefined ? {} : data;
  if (!isRecord(state)) throw new Error('Invalid access state.');
  const freeChatsUsed = state.freeChatsUsed === undefined ? 0 : state.freeChatsUsed;
  if (!Number.isSafeInteger(freeChatsUsed) || freeChatsUsed < 0 || freeChatsUsed > 1) throw new Error('Invalid access state.');
  const lastCompletedAt = state.lastCompletedAt === undefined ? 0 : state.lastCompletedAt;
  if (!Number.isSafeInteger(lastCompletedAt) || lastCompletedAt < 0) throw new Error('Invalid access state.');
  const lease = state.lease ?? null;
  if (lease !== null && (!isRecord(lease) || typeof lease.token !== 'string' || !lease.token || !Number.isSafeInteger(lease.startedAt) || lease.startedAt < 0)) throw new Error('Invalid access state.');
  return { freeChatsUsed, lastCompletedAt, lease, deleting: state.deleting === true };
}

function reserveChat(data, premium, token, now) {
  const state = readAccessState(data);
  if (state.deleting) throw new PolicyError(409, 'Account deletion in progress.');
  if (state.lease && now - state.lease.startedAt < LEASE_MS) throw new PolicyError(409, 'A request is already in progress.');
  if (state.lastCompletedAt && now - state.lastCompletedAt < COOLDOWN_MS) throw new PolicyError(429, 'Please wait before asking again.');
  if (premium !== true && state.freeChatsUsed >= 1) throw new PolicyError(403, 'Premium is required for another answer.');
  return { ...state, lease: { token, startedAt: now } };
}

function completeChat(data, premium, token, now) {
  const state = readAccessState(data);
  if (state.deleting || state.lease?.token !== token || now - state.lease.startedAt >= LEASE_MS) throw new Error('Lease no longer owned.');
  if (premium !== true && state.freeChatsUsed >= 1) throw new Error('Quota already used.');
  return { freeChatsUsed: state.freeChatsUsed + (premium === true ? 0 : 1), lastCompletedAt: now, lease: null };
}

function hasRecentAuthentication(authTime, now = Date.now()) {
  return Number.isSafeInteger(authTime) && authTime > 0 && authTime * 1000 <= now && now - authTime * 1000 <= 300000;
}

module.exports = { MAX_CONTEXT_BYTES, LEASE_MS, COOLDOWN_MS, PolicyError, trustedChatIdentity, isPremiumEntitlement, validateChatInput, readAccessState, reserveChat, completeChat, hasRecentAuthentication };