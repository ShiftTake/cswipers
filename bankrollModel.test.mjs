import test from 'node:test';
import assert from 'node:assert/strict';
import { cents, newBook, readBook, recordSale, renameBinder, removeBinder, removeCard, undoSale, saleTotals, summarize, portfolioTotals, snapshotPortfolio, portfolioRange, portfolioInsightContext, PORTFOLIO_RANGES } from './bankrollModel.mjs';

const card = { id: 'card', binderId: 'binder', name: 'Charizard', cost: 10000, expenses: 1500, estimated: 18000, image: '' };
const book = () => ({ ...newBook(), binders: [{ id: 'binder', name: 'Pokemon' }], cards: [{ ...card }] });

test('money is stored in integer cents and rejects invalid input', () => {
  assert.equal(cents('12.34'), 1234);
  assert.equal(cents('0'), 0);
  for (const value of ['', '-2', '1.234', 'NaN', 'Infinity', '1e8']) assert.throws(() => cents(value));
});

test('profit includes acquisition costs and additional selling expenses', () => {
  assert.deepEqual(saleTotals(card, '150', '10'), { proceeds: 15000, additionalExpenses: 1000, basis: 11500, profit: 2500 });
  assert.equal(saleTotals(card, '100', '5').profit, -2000);
  assert.equal(saleTotals(card, '115').profit, 0);
});

test('sale intent never overrides the actual result and a sale cannot be duplicated', () => {
  const sold = recordSale(book(), 'card', '100', '5', 'profit');
  assert.equal(sold.transactions[0].profit, -2000);
  assert.equal(summarize(sold).count, 0);
  assert.equal(summarize(sold).realized, -2000);
  assert.throws(() => recordSale(sold, 'card', '200', '0', 'profit'));
  assert.equal(book().cards[0].soldAt, undefined);
});

test('binder totals keep estimated value separate from realized profit', () => {
  assert.deepEqual(summarize(book(), 'binder'), { count: 1, invested: 11500, estimated: 18000, realized: 0 });
  assert.equal(summarize(book(), 'other').count, 0);
});

test('backup round trips and rejects invalid or inconsistent accounting', () => {
  const sold = recordSale(book(), 'card', '150', '10', 'profit');
  assert.deepEqual(readBook(JSON.stringify(sold)), sold);
  assert.throws(() => readBook('{}'));
  assert.throws(() => readBook(JSON.stringify({ ...book(), cards: [{ ...card, cost: -1 }] })));
  assert.throws(() => readBook(JSON.stringify({ ...sold, transactions: [{ ...sold.transactions[0], profit: 999 }] })));
  assert.throws(() => readBook(JSON.stringify({ ...sold, transactions: [] })));
});

test('portfolio includes active estimates and net sale proceeds without double counting', () => {
  assert.deepEqual(portfolioTotals(book()), { value: 18000, capital: 11500, holdings: 18000, proceeds: 0 });
  const sold = recordSale(book(), 'card', '150', '10', 'profit');
  assert.deepEqual(portfolioTotals(sold), { value: 14000, capital: 11500, holdings: 0, proceeds: 14000 });
});

test('growth excludes new cost basis and tracks estimate changes', () => {
  const baseline = snapshotPortfolio(book(), '2026-12-01T12:00:00.000Z');
  const added = { ...baseline, cards: [...baseline.cards, { ...card, id: 'second', cost: 20000, expenses: 0, estimated: 20000 }] };
  const addedHistory = snapshotPortfolio(added, '2026-12-10T12:00:00.000Z');
  assert.equal(portfolioRange(addedHistory, '1M', '2026-12-21T12:00:00.000Z').growth, 0);
  const increased = { ...addedHistory, cards: addedHistory.cards.map((entry) => entry.id === 'card' ? { ...entry, estimated: 20000 } : entry) };
  const result = portfolioRange(increased, '1M', '2026-12-21T12:00:00.000Z');
  assert.equal(result.growth, 2000);
  assert.equal(result.percent, 2000 / 18000 * 100);
});

test('all ranges use an available baseline and never invent earlier history', () => {
  const tracked = snapshotPortfolio(book(), '2026-12-01T12:00:00.000Z');
  for (const range of PORTFOLIO_RANGES) {
    const result = portfolioRange(tracked, range, '2026-12-21T12:00:00.000Z');
    assert.equal(result.growth, 0);
    assert.equal(result.limited, !['1D', '1W'].includes(range));
    assert.ok(Date.parse(result.start) >= Date.parse('2026-12-01T12:00:00.000Z'));
  }
  assert.equal(portfolioRange(newBook(), '10Y', '2026-12-21').percent, null);
});

test('calendar ranges clamp month-end and leap-year dates', () => {
  const tracked = snapshotPortfolio(book(), '2010-01-01T00:00:00.000Z');
  assert.equal(portfolioRange(tracked, '1M', '2024-03-31T12:00:00.000Z').start, '2024-02-29T12:00:00.000Z');
  assert.equal(portfolioRange(tracked, '1Y', '2024-02-29T12:00:00.000Z').start, '2023-02-28T12:00:00.000Z');
});

test('history survives backup restore and rejects malformed or unordered points', () => {
  const tracked = snapshotPortfolio(book(), '2026-12-01T12:00:00.000Z');
  assert.deepEqual(readBook(JSON.stringify(tracked)), tracked);
  assert.throws(() => readBook(JSON.stringify({ ...tracked, portfolioHistory: [{ ...tracked.portfolioHistory[0], value: 0 }] })));
  assert.throws(() => readBook(JSON.stringify({ ...tracked, portfolioHistory: [...tracked.portfolioHistory, ...tracked.portfolioHistory] })));
  assert.throws(() => snapshotPortfolio(tracked, '2026-01-01T00:00:00.000Z'));
  assert.equal(snapshotPortfolio(tracked, '2026-12-01T12:00:00.000Z').portfolioHistory.length, 1);
});

test('range growth uses the last known value at the boundary, not the earliest snapshot', () => {
  const original = snapshotPortfolio(book(), '2026-10-01T12:00:00.000Z');
  const changed = { ...original, cards: [{ ...card, estimated: 20000 }] };
  const tracked = snapshotPortfolio(changed, '2026-12-19T12:00:00.000Z');
  const current = { ...tracked, cards: [{ ...card, estimated: 22000 }] };
  assert.equal(portfolioRange(current, '1D', '2026-12-21T12:00:00.000Z').growth, 2000);
  assert.equal(portfolioRange(current, '1M', '2026-12-21T12:00:00.000Z').growth, 4000);
  assert.equal(portfolioRange(current, '1D', '2026-12-21T12:00:00.000Z').limited, false);
});

test('sales retain proceeds and record the actual value change after selling expenses', () => {
  const tracked = snapshotPortfolio(book(), '2026-12-01T12:00:00.000Z');
  const sold = recordSale(tracked, 'card', '150', '10', 'profit', '2026-12-20T12:00:00.000Z');
  const result = portfolioRange(sold, '1M', '2026-12-21T12:00:00.000Z');
  assert.equal(result.growth, -4000);
  assert.equal(result.points.at(-1).value, 14000);
  assert.equal(result.points[0].value, 18000);
  assert.equal(result.points.at(-1).capital, result.points[0].capital);
});

test('insight context attributes value growth to cards without sending photos or notes', () => {
  const tracked = snapshotPortfolio(book(), '2026-12-01T12:00:00.000Z');
  const updated = { ...tracked, cards: [{ ...card, estimated: 20000, notes: 'Private note' }] };
  const context = portfolioInsightContext(updated, '1M', '2026-12-21T12:00:00.000Z');
  assert.equal(context.attributionAvailable, true);
  assert.equal(context.cardChanges[0].name, 'Charizard');
  assert.equal(context.cardChanges[0].growth, 2000);
  assert.equal(context.cardChanges.reduce((sum, item) => sum + item.growth, 0), context.growth);
  assert.ok(!JSON.stringify(context).includes('Private note'));
  assert.ok(!JSON.stringify(context).includes('image'));
});

test('insight context reports unavailable attribution for older aggregate-only history', () => {
  const tracked = snapshotPortfolio(book(), '2026-12-01T12:00:00.000Z');
  delete tracked.portfolioHistory[0].cards;
  const restored = readBook(JSON.stringify(tracked));
  const context = portfolioInsightContext(restored, '1M', '2026-12-21T12:00:00.000Z');
  assert.equal(context.attributionAvailable, false);
  assert.deepEqual(context.cardChanges, []);
});

test('insight card changes reconcile new purchases and sales with portfolio growth', () => {
  const tracked = snapshotPortfolio(book(), '2026-12-01T12:00:00.000Z');
  const added = { ...tracked, cards: [...tracked.cards, { ...card, id: 'second', cost: 20000, expenses: 0, estimated: 21000 }] };
  const sold = recordSale(added, 'card', '150', '10', 'profit', '2026-12-20T12:00:00.000Z');
  const context = portfolioInsightContext(sold, '1M', '2026-12-21T12:00:00.000Z');
  assert.equal(context.cardChanges.find((item) => item.id === 'second').growth, 1000);
  assert.equal(context.cardChanges.find((item) => item.id === 'card').growth, -4000);
  assert.equal(context.cardChanges.reduce((sum, item) => sum + item.growth, 0), context.growth);
});

test('card-level history rejects invalid or inconsistent valuations', () => {
  const tracked = snapshotPortfolio(book(), '2026-12-01T12:00:00.000Z');
  tracked.portfolioHistory[0].cards[0].value += 1;
  assert.throws(() => readBook(JSON.stringify(tracked)), /card valuation history/);
});

test('binder can be renamed and only empty binders can be removed', () => {
  const initial = book();
  const renamed = renameBinder(initial, 'binder', 'JoJo');
  assert.equal(renamed.binders[0].name, 'JoJo');
  assert.throws(() => removeBinder(renamed, 'binder'), /delete the cards/);
  const empty = renameBinder({ ...initial, cards: [] }, 'binder', 'JoJo');
  const removed = removeBinder(empty, 'binder');
  assert.equal(removed.binders.length, 0);
});

test('card can be removed with its sale history', () => {
  const initial = book();
  const removed = removeCard(initial, 'card');
  assert.equal(removed.cards.length, 0);
  assert.equal(removed.binders.length, 1);
  const sold = recordSale(initial, 'card', '150', '10', 'profit');
  const removedSold = removeCard(sold, 'card');
  assert.equal(removedSold.transactions.length, 0);
});

test('undo sale restores inventory and reverses realized profit', () => {
  const initial = book();
  const sold = recordSale(initial, 'card', '150', '10', 'profit');
  const undone = undoSale(sold, sold.transactions[0].id);
  assert.equal(undone.cards[0].soldAt, undefined);
  assert.equal(undone.transactions.length, 0);
  assert.equal(summarize(undone).count, 1);
  assert.equal(summarize(undone).realized, 0);
  assert.equal(portfolioTotals(undone).value, 18000);
  assert.throws(() => undoSale(undone, 'missing'), /Sale not found/);
});