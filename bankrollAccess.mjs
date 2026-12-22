export const FREE_CARD_LIMIT = 20;
export const PREMIUM_PRICE = '$20';
export const FREE_CHAT_LIMIT = 1;

export function assertSupportedBillingOffer(monthly) {
  if (monthly?.product?.introPrice || monthly?.product?.introductoryPrice) throw new Error('Introductory offers are not supported in this release. No purchase was started. Please contact support.');
}

export function canStoreCards(current, next, premium = false) {
  if (premium) return true;
  const existing = new Set(current.cards.map((card) => card.id));
  const additions = next.cards.filter((card) => !existing.has(card.id)).length;
  return additions === 0 || next.cards.length <= FREE_CARD_LIMIT;
}

export function canAskCardCS(freeChatsUsed, premium = false) {
  return premium || freeChatsUsed < FREE_CHAT_LIMIT;
}

export function accountStorageKey(userId) {
  if (!userId || typeof userId !== 'string') throw new Error('Sign in before opening a portfolio.');
  return `csbankroll.account.${encodeURIComponent(userId)}.v1`;
}

export function chatUsageKey(userId) {
  return `${accountStorageKey(userId)}.chatUsage`;
}

export function readChatUsage(storage, userId) {
  const value = Number(storage.getItem(chatUsageKey(userId)) || 0);
  return Number.isSafeInteger(value) && value >= 0 ? value : FREE_CHAT_LIMIT;
}