import test from 'node:test';
import assert from 'node:assert/strict';
import { accountStorageKey, assertSupportedBillingOffer, canAskCardCS, canStoreCards, readChatUsage } from './bankrollAccess.mjs';

const book = (count) => ({ cards: Array.from({ length: count }, (_, index) => ({ id: `card-${index}`, soldAt: index % 2 ? '2026-01-01' : undefined })) });

test('unsupported introductory offers cannot silently start a trial or first discounted charge', () => {
  assert.doesNotThrow(() => assertSupportedBillingOffer({ product: { introPrice: null } }));
  assert.throws(() => assertSupportedBillingOffer({ product: { introPrice: { price: 0 } } }), /No purchase was started/);
  assert.throws(() => assertSupportedBillingOffer({ product: { introductoryPrice: { price: 5 } } }), /No purchase was started/);
});

test('free accounts may store at most 20 cards including sold inventory', () => {
  assert.equal(canStoreCards(book(19), book(20)), true);
  assert.equal(canStoreCards(book(20), book(21)), false);
  assert.equal(canStoreCards(book(20), book(21), true), true);
  assert.equal(canStoreCards(book(0), book(21)), false);
});

test('downgraded books retain editing and sales without adding more cards', () => {
  assert.equal(canStoreCards(book(25), book(25)), true);
  const replacement = book(25);
  replacement.cards[0].id = 'new-card';
  assert.equal(canStoreCards(book(25), replacement), false);
  assert.equal(canStoreCards(book(25), book(26)), false);
});

test('one free successful chat is allowed and Premium removes that limit', () => {
  assert.equal(canAskCardCS(0), true);
  assert.equal(canAskCardCS(1), false);
  assert.equal(canAskCardCS(10), false);
  assert.equal(canAskCardCS(10, true), true);
});

test('books and chat usage are isolated by account and malformed usage fails closed', () => {
  assert.notEqual(accountStorageKey('first'), accountStorageKey('second'));
  assert.throws(() => accountStorageKey(''));
  assert.equal(readChatUsage({ getItem: () => null }, 'first'), 0);
  assert.equal(readChatUsage({ getItem: () => '1' }, 'first'), 1);
  assert.equal(readChatUsage({ getItem: () => '-1' }, 'first'), 1);
  assert.equal(readChatUsage({ getItem: () => 'bad' }, 'first'), 1);
});