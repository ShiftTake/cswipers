export const STORAGE_KEY = 'csbankroll.v1';

export function cents(value) {
  const text = String(value).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) throw new Error('Enter a non-negative amount with up to two decimals.');
  const amount = Math.round(Number(text) * 100);
  if (!Number.isSafeInteger(amount) || amount > 100000000000) throw new Error('Amount is too large.');
  return amount;
}

export function newBook() {
  return { version: 1, binders: [], cards: [], transactions: [] };
}

export function saleTotals(card, price, expenses = '0') {
  const proceeds = cents(price);
  const additionalExpenses = cents(expenses);
  const basis = card.cost + card.expenses;
  return { proceeds, additionalExpenses, basis, profit: proceeds - basis - additionalExpenses };
}

export function recordSale(book, cardId, price, expenses, intent, date = new Date().toISOString()) {
  const card = book.cards.find((item) => item.id === cardId);
  if (!card || card.soldAt) throw new Error('This card is no longer available to sell.');
  const totals = saleTotals(card, price, expenses);
  const transaction = { id: crypto.randomUUID(), cardId, binderId: card.binderId, name: card.name, image: card.image, ...totals, intent, date };
  return {
    ...book,
    cards: book.cards.map((item) => item.id === cardId ? { ...item, soldAt: date } : item),
    transactions: [transaction, ...book.transactions]
  };
}

export function undoSale(book, transactionId) {
  const transaction = book.transactions.find((item) => item.id === transactionId);
  if (!transaction) throw new Error('Sale not found.');
  const card = book.cards.find((item) => item.id === transaction.cardId);
  if (!card?.soldAt) throw new Error('This card is not currently sold.');
  const activeCard = { ...card };
  delete activeCard.soldAt;
  return {
    ...book,
    cards: book.cards.map((item) => item.id === card.id ? activeCard : item),
    transactions: book.transactions.filter((item) => item.id !== transactionId)
  };
}

export function summarize(book, binderId) {
  const cards = book.cards.filter((card) => !card.soldAt && (!binderId || card.binderId === binderId));
  const transactions = book.transactions.filter((item) => !binderId || item.binderId === binderId);
  return {
    count: cards.length,
    invested: cards.reduce((total, card) => total + card.cost + card.expenses, 0),
    estimated: cards.reduce((total, card) => total + card.estimated, 0),
    realized: transactions.reduce((total, item) => total + item.profit, 0)
  };
}

export function renameBinder(book, binderId, name) {
  const clean = String(name).trim();
  if (!clean) throw new Error('Enter a binder name.');
  if (!book.binders.some((binder) => binder.id === binderId)) throw new Error('Binder not found.');
  return { ...book, binders: book.binders.map((binder) => binder.id === binderId ? { ...binder, name: clean } : binder) };
}

export function removeBinder(book, binderId) {
  if (book.cards.some((card) => card.binderId === binderId)) throw new Error('Move or delete the cards in this binder before deleting it.');
  if (book.transactions.some((transaction) => transaction.binderId === binderId)) throw new Error('This binder has sale history. Undo the sales before deleting it.');
  if (!book.binders.some((binder) => binder.id === binderId)) throw new Error('Binder not found.');
  return { ...book, binders: book.binders.filter((binder) => binder.id !== binderId) };
}

export function removeCard(book, cardId) {
  if (!book.cards.some((card) => card.id === cardId)) throw new Error('Card not found.');
  return {
    ...book,
    cards: book.cards.filter((card) => card.id !== cardId),
    transactions: book.transactions.filter((transaction) => transaction.cardId !== cardId)
  };
}

export const PORTFOLIO_RANGES = ['1D', '1W', '1M', '1Y', '5Y', '10Y'];

export function portfolioTotals(book) {
  const holdings = summarize(book).estimated;
  const proceeds = book.transactions.reduce((total, item) => total + item.proceeds - item.additionalExpenses, 0);
  const capital = book.cards.reduce((total, item) => total + item.cost + item.expenses, 0);
  return { value: holdings + proceeds, capital, holdings, proceeds };
}

export function snapshotPortfolio(book, date = new Date().toISOString()) {
  const sales = new Map(book.transactions.map((transaction) => [transaction.cardId, transaction]));
  const cards = book.cards.map((card) => {
    const sale = sales.get(card.id);
    return { id: card.id, name: card.name, value: card.soldAt ? sale.proceeds - sale.additionalExpenses : card.estimated, capital: card.cost + card.expenses };
  });
  const point = { date, ...portfolioTotals(book), cards };
  const history = book.portfolioHistory || [];
  const previous = history.at(-1);
  if (previous && Date.parse(date) < Date.parse(previous.date)) throw new Error('Portfolio history cannot move backwards.');
  if (previous?.date === date) return { ...book, portfolioHistory: [...history.slice(0, -1), point] };
  return { ...book, portfolioHistory: [...history, point] };
}

export function portfolioRange(book, range, now = new Date()) {
  if (!PORTFOLIO_RANGES.includes(range)) throw new Error('Invalid portfolio range.');
  const end = new Date(now);
  const start = new Date(end);
  if (range === '1D' || range === '1W') start.setTime(end.getTime() - (range === '1D' ? 1 : 7) * 86400000);
  else {
    const day = start.getUTCDate();
    start.setUTCDate(1);
    if (range === '1M') start.setUTCMonth(start.getUTCMonth() - 1);
    else start.setUTCFullYear(start.getUTCFullYear() - Number.parseInt(range, 10));
    const lastDay = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
    start.setUTCDate(Math.min(day, lastDay));
  }
  const history = (book.portfolioHistory || []).filter((point) => Date.parse(point.date) <= end.getTime());
  const baseline = history.filter((point) => Date.parse(point.date) <= start.getTime()).at(-1);
  const points = history.filter((point) => Date.parse(point.date) > start.getTime());
  if (baseline) points.unshift({ ...baseline, date: start.toISOString() });
  const current = { date: end.toISOString(), ...portfolioTotals(book) };
  if (!points.length) points.push(current);
  else if (points.at(-1).date !== current.date) points.push(current);
  else points[points.length - 1] = current;
  const first = points[0];
  const growth = current.value - first.value - (current.capital - first.capital);
  return { points, growth, percent: first.value > 0 ? growth / first.value * 100 : null, limited: !baseline, start: first.date, end: current.date };
}

export function portfolioInsightContext(book, range, now = new Date()) {
  const period = portfolioRange(book, range, now);
  const opening = period.points[0];
  const closing = snapshotPortfolio({ ...book, portfolioHistory: [] }, period.end).portfolioHistory[0];
  const attributionAvailable = Array.isArray(opening.cards);
  const openingCards = new Map((opening.cards || []).map((card) => [card.id, card]));
  const closingCards = new Map(closing.cards.map((card) => [card.id, card]));
  const cardChanges = attributionAvailable ? [...new Set([...openingCards.keys(), ...closingCards.keys()])].map((id) => {
    const before = openingCards.get(id);
    const after = closingCards.get(id);
    const valueChange = (after?.value || 0) - (before?.value || 0);
    const addedCostBasis = (after?.capital || 0) - (before?.capital || 0);
    return { id, name: after?.name || before.name, openingValue: before?.value || 0, closingValue: after?.value || 0, valueChange, addedCostBasis, growth: valueChange - addedCostBasis };
  }).filter((card) => card.valueChange || card.addedCostBasis).sort((first, second) => Math.abs(second.growth) - Math.abs(first.growth)) : [];
  return { currency: 'USD', amounts: 'integer cents', range, start: period.start, end: period.end, limitedHistory: period.limited, openingValue: opening.value, closingValue: closing.value, growth: period.growth, percent: period.percent, attributionAvailable, cardChanges, valuationSource: 'manual estimates; net sale proceeds assumed retained' };
}

export function readBook(serialized) {
  const book = JSON.parse(serialized);
  const validMoney = (value) => Number.isSafeInteger(value) && value >= 0 && value <= 100000000000;
  const validText = (value) => typeof value === 'string' && value.length > 0;
  if (book?.version !== 1 || !Array.isArray(book.binders) || !Array.isArray(book.cards) || !Array.isArray(book.transactions)) throw new Error('Invalid CSBankroll backup.');
  if (book.binders.some((binder) => !validText(binder.id) || !validText(binder.name))) throw new Error('Invalid binder.');
  if (new Set(book.binders.map((binder) => binder.id)).size !== book.binders.length) throw new Error('Duplicate binder.');
  if (book.cards.some((card) => !validText(card.id) || !validText(card.name) || !book.binders.some((binder) => binder.id === card.binderId) || ![card.cost, card.expenses, card.estimated].every(validMoney) || (card.image && !/^data:image\/(jpeg|png|webp);base64,/.test(card.image)) || (card.soldAt && !Number.isFinite(Date.parse(card.soldAt))))) throw new Error('Invalid card.');
  if (new Set(book.cards.map((card) => card.id)).size !== book.cards.length) throw new Error('Duplicate card.');
  if (book.transactions.some((item) => {
    const card = book.cards.find((entry) => entry.id === item.cardId);
    return !validText(item.id) || !validText(item.name) || !card?.soldAt || card.binderId !== item.binderId || ![item.proceeds, item.additionalExpenses, item.basis].every(validMoney) || item.basis !== card.cost + card.expenses || item.profit !== item.proceeds - item.basis - item.additionalExpenses || item.date !== card.soldAt;
  })) throw new Error('Invalid transaction.');
  if (new Set(book.transactions.map((item) => item.cardId)).size !== book.transactions.length || book.cards.some((card) => card.soldAt && !book.transactions.some((item) => item.cardId === card.id))) throw new Error('Invalid sale history.');
  if (book.portfolioHistory !== undefined) {
    if (!Array.isArray(book.portfolioHistory) || book.portfolioHistory.some((point, index, history) => !point || !Number.isFinite(Date.parse(point.date)) || Date.parse(point.date) > Date.now() + 60000 || ![point.value, point.capital, point.holdings, point.proceeds].every(Number.isSafeInteger) || point.capital < 0 || point.holdings < 0 || point.value !== point.holdings + point.proceeds || (index > 0 && Date.parse(point.date) <= Date.parse(history[index - 1].date)))) throw new Error('Invalid portfolio history.');
    for (const point of book.portfolioHistory) {
      if (point.cards === undefined) continue;
      if (!Array.isArray(point.cards) || point.cards.some((card) => !card || !validText(card.id) || !validText(card.name) || !Number.isSafeInteger(card.value) || !Number.isSafeInteger(card.capital) || card.capital < 0) || new Set(point.cards.map((card) => card.id)).size !== point.cards.length || point.cards.reduce((total, card) => total + card.value, 0) !== point.value || point.cards.reduce((total, card) => total + card.capital, 0) !== point.capital) throw new Error('Invalid card valuation history.');
    }
  }
  return book;
}