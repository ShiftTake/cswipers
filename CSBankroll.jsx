import React, { useEffect, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowLeft, ArrowUp, ArrowUpRight, BookOpen, Check, ChevronLeft, ChevronRight, Crown, Download, ImagePlus, LayoutGrid, Pencil, Plus, ReceiptText, RotateCcw, Trash2, Upload, UserRound, Wallet, X } from 'lucide-react';
import { cents, newBook, readBook, recordSale, removeBinder, removeCard, renameBinder, saleTotals, snapshotPortfolio, STORAGE_KEY, summarize, undoSale } from './bankrollModel.mjs';
import BankrollPortfolio from './BankrollPortfolio.jsx';
import { Capacitor } from '@capacitor/core';
import { shareNativeBackup } from './bankrollBackup.mjs';
import { accountStorageKey, canAskCardCS, canStoreCards, FREE_CARD_LIMIT } from './bankrollAccess.mjs';
import { AccountPage, PremiumPanel } from './BankrollAccounts.jsx';
import logo from './image (3).png';
import './bankroll.css';
import { DisclosureFooter } from './ComplianceDisclosures.jsx';

const money = (value) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value / 100);
const decimal = (value) => (value / 100).toFixed(2);

function Modal({ title, children, onClose }) {
  const dialog = useRef(null);
  useEffect(() => {
    dialog.current.showModal();
    return () => dialog.current?.close();
  }, []);
  return <dialog ref={dialog} className="br-dialog" onCancel={onClose} onClick={(event) => { if (event.target === dialog.current) onClose(); }} aria-label={title}>
    <header><h2>{title}</h2><button className="br-icon" onClick={onClose} title="Close" aria-label="Close"><X size={20} /></button></header>
    {children}
  </dialog>;
}

function CardArt({ card }) {
  return card.image ? <img className="br-card-image" src={card.image} alt={card.name} draggable="false" /> : <div className="br-card-placeholder"><img src={logo} alt="" draggable="false" /><span>{card.name}</span></div>;
}

async function photoData(file) {
  if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Choose a JPG, PNG, or WebP photo.');
  if (file.size > 20000000) throw new Error('Choose a photo smaller than 20 MB.');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.75);
}

export default function CSBankroll({ account, premium = false, freeChatsUsed = 0, monthly, requestSummary, accountPending, accountError, onPurchase, onRestore, onLogout, onDelete, onRequireAccount }) {
  const guest = Boolean(account.guest);
  const storageKey = accountStorageKey(account.uid);
  const [initial] = useState(() => {
    try {
      const saved = guest ? null : localStorage.getItem(storageKey);
      if (saved) return { book: snapshotPortfolio(readBook(saved)) };
      if (account.demo) {
        const demoBook = {
          ...newBook(),
          binders: [{ id: 'demo-binder', name: 'Starter Binder' }, { id: 'demo-binder-2', name: 'Sports Binder' }],
          cards: [
            { id: 'demo-card-1', binderId: 'demo-binder', name: '2018 Shohei Ohtani Rookie', cost: 8500, expenses: 500, estimated: 12500, image: '', notes: 'Local demo card', acquiredAt: '2026-11-10T12:00:00.000Z' },
            { id: 'demo-card-2', binderId: 'demo-binder', name: '2023 Topps Chrome RC', cost: 4200, expenses: 300, estimated: 6800, image: '', notes: 'Local demo card', acquiredAt: '2026-12-01T12:00:00.000Z' },
            { id: 'demo-card-3', binderId: 'demo-binder-2', name: '1999 Upper Deck Graded Card', cost: 12000, expenses: 800, estimated: 18000, image: '', notes: 'Local demo card', acquiredAt: '2026-10-15T12:00:00.000Z' }
          ]
        };
        const withSale = recordSale(demoBook, 'demo-card-3', '60', '5', 'profit', '2026-12-28T12:00:00.000Z');
        return { book: snapshotPortfolio(withSale, '2026-12-29T12:00:00.000Z') };
      }
      return { book: snapshotPortfolio(newBook()) };
    }
    catch { return { book: newBook(), error: 'Your saved book could not be opened. Restore a backup to continue. Existing data has not been overwritten.' }; }
  });
  const [book, setBook] = useState(initial.book);
  const [error, setError] = useState(initial.error || '');
  const [blocked, setBlocked] = useState(Boolean(initial.error));
  const [tab, setTab] = useState('portfolio');
  const [binderId, setBinderId] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [modal, setModal] = useState(null);
  const [paywall, setPaywall] = useState(false);
  const [hasLegacyBook, setHasLegacyBook] = useState(() => Boolean(localStorage.getItem(STORAGE_KEY)));
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');
  const [exporting, setExporting] = useState(false);
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const pointer = useRef(null);
  const mainContent = useRef(null);
  const importInput = useRef(null);
  const cards = book.cards.filter((card) => !card.soldAt && (!binderId || card.binderId === binderId) && card.name.toLowerCase().includes(search.toLowerCase()));
  const selected = cards.find((card) => card.id === selectedId) || cards[0];
  const totals = summarize(book, binderId);
  const binder = book.binders.find((item) => item.id === binderId);
  const close = () => setModal(null);

  useEffect(() => { mainContent.current?.scrollTo(0, 0); }, [tab]);
  useEffect(() => { if (premium) setPaywall(false); }, [premium]);

  useEffect(() => {
    if (initial.error || guest) return;
    try { localStorage.setItem(storageKey, JSON.stringify(initial.book)); }
    catch { setError('Portfolio history could not be saved. Export a backup and check device storage.'); }
  }, [initial, storageKey, guest]);

  function requireAccount() {
    if (!guest) return false;
    onRequireAccount?.();
    return true;
  }

  function openPremium() {
    if (!requireAccount()) setPaywall(true);
  }

  function createBinder() {
    if (!requireAccount()) setModal({ type: 'binder', name: '' });
  }

  function commit(next, message) {
    if (requireAccount()) return false;
    if (blocked && modal?.type !== 'restore') { setError('Restore a backup before making changes.'); return false; }
    if (!canStoreCards(book, next, premium)) { setPaywall(true); return false; }
    try {
      const validated = readBook(JSON.stringify(snapshotPortfolio(next)));
      localStorage.setItem(storageKey, JSON.stringify(validated));
      setBook(validated); setBlocked(false); setError(''); setNotice(message); return true;
    } catch (failure) { setError(failure.name === 'QuotaExceededError' ? 'Device storage is full. Export a backup and use smaller card photos. Your last saved book is unchanged.' : failure.message); return false; }
  }

  function openSale(intent) {
    if (requireAccount()) return;
    if (selected) setModal({ type: 'sale', card: selected, intent, stage: 1, price: '', expenses: '0' });
  }

  function openNewCard() {
    if (requireAccount()) return;
    if (!premium && book.cards.length >= FREE_CARD_LIMIT) { setPaywall(true); return; }
    setModal({ type: 'card', binderId: binderId || book.binders[0]?.id, name: '', cost: '', expenses: '0', estimated: '', image: '', notes: '' });
  }

  function endSwipe(event) {
    if (!pointer.current || pointer.current.id !== event.pointerId) return;
    const delta = { x: event.clientX - pointer.current.x, y: event.clientY - pointer.current.y };
    pointer.current = null; setDrag({ x: 0, y: 0 });
    if (Math.abs(delta.x) > 65 && Math.abs(delta.x) > Math.abs(delta.y)) openSale(delta.x > 0 ? 'profit' : 'loss');
    else if (delta.y < -65 && Math.abs(delta.y) > Math.abs(delta.x)) setTab('binders');
  }

  async function exportBook() {
    if (requireAccount()) return;
    if (blocked || exporting) return;
    setExporting(true);
    try {
      const data = JSON.stringify(book, null, 2);
      const filename = `csbankroll-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
      if (Capacitor.isNativePlatform()) {
        await shareNativeBackup(data, filename);
      } else {
        const blob = new Blob([data], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url; anchor.download = filename; anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (failure) {
      if (/cancel/i.test(failure.message || '')) setNotice('Backup export canceled.');
      else setError('Backup export failed. Your saved portfolio is unchanged. Please try again.');
    } finally { setExporting(false); }
  }

  let sale;
  if (modal?.type === 'sale') {
    try { sale = saleTotals(modal.card, modal.price, modal.expenses); } catch { sale = null; }
  }

  return <div className="br-app">
    <header className="br-topbar"><a className="br-brand" href="#" onClick={(event) => { event.preventDefault(); setTab('portfolio'); }}><span className="br-brand-mark"><img src={logo} alt="CS logo" /></span><span>PORTFOLIO</span></a><div className="br-top-actions"><button className={`br-plan-button ${premium ? 'is-premium' : ''}`} onClick={openPremium}><Crown size={15} />{premium ? 'Premium' : 'Upgrade'}</button><button className="br-icon" title={guest ? 'Sign in or create account' : 'Account'} aria-label={guest ? 'Sign in or create account' : 'Account'} onClick={() => { if (!requireAccount()) setTab('account'); }}><UserRound size={20} /></button></div></header>
    <input ref={importInput} type="file" accept="application/json,.json" hidden onChange={async (event) => {
      const file = event.target.files[0]; event.target.value = '';
      if (!file) return;
      try { if (file.size > 25000000) throw new Error('Backup must be smaller than 25 MB.'); const restored = readBook(await file.text()); setModal({ type: 'restore', book: restored }); }
      catch (failure) { setError(failure.message); }
    }} />
    <main className="br-main" ref={mainContent}>
      <div className="br-heading"><div><h1>{tab === 'portfolio' ? 'Card Portfolio Value' : tab === 'account' ? 'Your account' : tab === 'ledger' ? 'Transactions' : tab === 'binders' ? 'Card binders' : 'Card details'}</h1></div>{tab === 'binders' && <button className="br-primary" disabled={blocked} onClick={createBinder}><Plus size={18} /><span>Create a Card Binder</span></button>}</div>
      {error && <div role="alert" className="br-alert">{error}<button className="br-icon" aria-label="Dismiss error" onClick={() => setError('')}><X size={16} /></button></div>}
      {notice && <div role="status" className="br-notice"><Check size={16} />{notice}<button className="br-icon" aria-label="Dismiss notification" onClick={() => setNotice('')}><X size={16} /></button></div>}
      {tab === 'portfolio' && !blocked && (book.binders.length === 0 ? <section className="br-first-run"><div className="br-empty-art"><img src={logo} alt="" /></div><p className="br-eyebrow">START YOUR PORTFOLIO</p><h2>Create your first card binder</h2><p>Organize cards, track purchase costs and estimates, and record sales in one place.</p><button className="br-primary" onClick={createBinder}><Plus size={18} />Create a Card Binder</button>{guest && <button className="br-text-action" onClick={requireAccount}>Sign in to save this portfolio</button>}</section> : <BankrollPortfolio book={book} guest={guest} onRequireAccount={onRequireAccount} premium={premium} canChat={canAskCardCS(freeChatsUsed, premium)} requestSummary={requestSummary} onUpgrade={openPremium} />)}
      {tab === 'account' && <><AccountPage account={account} premium={premium} freeChatsUsed={freeChatsUsed} cardCount={book.cards.length} onUpgrade={() => setPaywall(true)} onLogout={onLogout} onDelete={onDelete} onRestore={onRestore} error={accountError} pending={accountPending} /><section className="br-account-tools"><h2>Portfolio data</h2><button className="br-account-action" onClick={exportBook} disabled={blocked || exporting}><Download size={18} />Export backup</button><button className="br-account-action" onClick={() => importInput.current.click()}><Upload size={18} />Restore backup</button>{hasLegacyBook && <button className="br-account-action" onClick={() => { try { setModal({ type: 'restore', book: readBook(localStorage.getItem(STORAGE_KEY)), legacy: true }); } catch { setError('The older device book could not be opened.'); } }}><BookOpen size={18} />Import older device portfolio</button>}</section></>}
      {['binders', 'cards', 'ledger'].includes(tab) && <><section className="br-totals" aria-label="Collection totals"><div><span>Estimated value</span><strong>{money(totals.estimated)}</strong><small>{totals.count} active {totals.count === 1 ? 'card' : 'cards'}</small></div><div><span>Cost basis</span><strong>{money(totals.invested)}</strong><small>Purchase + expenses</small></div><div><span>Realized P/L</span><strong className={totals.realized < 0 ? 'br-red' : 'br-green'}>{money(totals.realized)}</strong><small>Completed sales only</small></div></section>
      <div className="br-toolbar"><label className="br-binder-select"><BookOpen size={18} /><select aria-label="Select card binder" value={binderId} onChange={(event) => { setBinderId(event.target.value); setSelectedId(''); }}><option value="">All binders</option>{book.binders.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>{tab !== 'ledger' && <button className="br-secondary" disabled={!book.binders.length || blocked} onClick={openNewCard}><Plus size={17} />Add card</button>}</div></>}
      {tab === 'binders' && !premium && <div className="br-card-allowance"><span>{book.cards.length} / {FREE_CARD_LIMIT} cards stored</span><button onClick={openPremium}>Go unlimited<ArrowUpRight size={14} /></button></div>}
      {tab === 'cards' && <section className="br-workspace">
        {selected ? <><div className="br-swipe-area"><div className="br-section-title"><span>{binder?.name || 'Collection'}</span><span>{cards.indexOf(selected) + 1} / {cards.length}</span></div><div className="br-swipe-card" style={{ transform: `translate(${drag.x * 0.4}px, ${drag.y * 0.3}px) rotate(${drag.x * 0.035}deg)` }} onPointerDown={(event) => { if (event.button !== 0) return; pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY }; event.currentTarget.setPointerCapture(event.pointerId); }} onPointerMove={(event) => { if (pointer.current?.id === event.pointerId) setDrag({ x: event.clientX - pointer.current.x, y: event.clientY - pointer.current.y }); }} onPointerUp={endSwipe} onPointerCancel={() => { pointer.current = null; setDrag({ x: 0, y: 0 }); }}><CardArt card={selected} />{Math.abs(drag.x) > 40 && <span className={`br-swipe-label ${drag.x < 0 ? 'br-red' : 'br-green'}`}>{drag.x > 0 ? 'BOOK PROFIT' : 'BOOK LOSS'}</span>}</div><div className="br-card-pagination"><button className="br-icon" aria-label="Previous card" disabled={cards.indexOf(selected) === 0} onClick={() => setSelectedId(cards[cards.indexOf(selected) - 1].id)}><ChevronLeft size={20} /></button><span>{selected.name}</span><button className="br-icon" aria-label="Next card" disabled={cards.indexOf(selected) === cards.length - 1} onClick={() => setSelectedId(cards[cards.indexOf(selected) + 1].id)}><ChevronRight size={20} /></button></div><div className="br-swipe-actions"><button title="Book loss" onClick={() => openSale('loss')}><ArrowDownLeft size={23} /><span>Book loss</span></button><button title="View whole booklet" onClick={() => setTab('binders')}><ArrowUp size={23} /><span>View booklet</span></button><button title="Book profit" onClick={() => openSale('profit')}><ArrowUpRight size={23} /><span>Book profit</span></button></div></div><aside className="br-card-details"><p className="br-eyebrow">CARD DETAILS</p><h2>{selected.name}</h2><p className="br-muted">{book.binders.find((item) => item.id === selected.binderId)?.name}</p><dl><div><dt>Purchase price</dt><dd>{money(selected.cost)}</dd></div><div><dt>Acquisition expenses</dt><dd>{money(selected.expenses)}</dd></div><div><dt>Total cost basis</dt><dd>{money(selected.cost + selected.expenses)}</dd></div><div><dt>Estimated value</dt><dd className="br-gold">{money(selected.estimated)}</dd></div><div><dt>Unrealized P/L</dt><dd className={selected.estimated - selected.cost - selected.expenses < 0 ? 'br-red' : 'br-green'}>{money(selected.estimated - selected.cost - selected.expenses)}</dd></div></dl>{selected.notes && <p className="br-notes">{selected.notes}</p>}<button className="br-secondary" onClick={() => setModal({ ...selected, type: 'card', cost: decimal(selected.cost), expenses: decimal(selected.expenses), estimated: decimal(selected.estimated) })}><Pencil size={16} />Edit card</button><button className="br-danger-action" onClick={() => setModal({ type: 'delete-card', card: selected })}><Trash2 size={16} />Delete card</button></aside></> : <div className="br-empty"><div className="br-empty-art"><img src={logo} alt="CardSwipers" /></div><p className="br-eyebrow">A FRESH PAGE</p><h2>{book.binders.length ? 'Your next card starts here.' : 'Build your first card binder.'}</h2><p className="br-muted">{book.binders.length ? 'No active cards in this view.' : 'Every collection has a beginning.'}</p><button className="br-primary" disabled={blocked} onClick={() => setModal(book.binders.length ? { type: 'card', binderId: binderId || book.binders[0].id, name: '', cost: '', expenses: '0', estimated: '', image: '', notes: '' } : { type: 'binder', name: '' })}><Plus size={18} />{book.binders.length ? 'Add card' : 'Create a Card Binder'}</button></div>}
      </section>}
      {tab === 'binders' && <section>{binder && <div className="br-binder-actions"><button className="br-secondary" onClick={() => setModal({ type: 'rename-binder', binder, name: binder.name })}><Pencil size={16} />Rename binder</button><button className="br-danger-action" onClick={() => setModal({ type: 'delete-binder', binder })}><Trash2 size={16} />Delete binder</button></div>}<div className="br-binder-list">{book.binders.map((item) => { const summary = summarize(book, item.id); return <button key={item.id} className="br-binder-tile" aria-pressed={binderId === item.id} onClick={() => setBinderId(binderId === item.id ? '' : item.id)}><BookOpen size={24} /><strong>{item.name}</strong><span>{summary.count} cards</span><b>{money(summary.estimated)}</b></button>; })}</div><div className="br-section-title"><h2>{binder?.name || 'Whole collection'}</h2><span>{cards.length} cards</span></div><input className="br-search" type="search" aria-label="Search cards" placeholder="Search cards" value={search} onChange={(event) => setSearch(event.target.value)} /><div className="br-card-grid">{cards.map((card) => <button key={card.id} className="br-grid-card" onClick={() => { setSelectedId(card.id); setTab('cards'); }}><CardArt card={card} /><strong>{card.name}</strong><span>{money(card.estimated)}</span></button>)}</div>{!cards.length && <p className="br-muted br-no-results">{search ? 'No matching cards.' : 'No active cards in this binder.'}</p>}</section>}
      {tab === 'ledger' && <section className="br-ledger">{book.transactions.filter((item) => !binderId || item.binderId === binderId).map((item) => <article key={item.id}><div className={`br-transaction-icon ${item.profit < 0 ? 'br-red' : 'br-green'}`}>{item.profit < 0 ? <ArrowDownLeft /> : <ArrowUpRight />}</div><div className="br-transaction-body"><h2>{item.name}</h2><p>{new Date(item.date).toLocaleDateString()} <span>Sold {money(item.proceeds)}</span></p><p>Basis {money(item.basis)} · Sale expenses {money(item.additionalExpenses)}</p></div><div className="br-transaction-profit"><strong className={item.profit < 0 ? 'br-red' : 'br-green'}>{money(item.profit)}</strong><span>{item.profit < 0 ? 'Net loss' : item.profit > 0 ? 'Net profit' : 'Break even'}</span></div><button className="br-icon" aria-label={`Undo sale of ${item.name}`} title="Undo sale" onClick={() => setModal({ type: 'undo', transaction: item })}><RotateCcw size={17} /></button></article>)}{!book.transactions.some((item) => !binderId || item.binderId === binderId) && <div className="br-empty"><ReceiptText size={42} /><h2>No sales booked yet.</h2><p className="br-muted">Completed sales will appear here.</p></div>}</section>}
      <p className="br-storage-note">{guest ? 'USD' : <>Saved on this device · USD · <button onClick={exportBook} disabled={blocked}>Export backup</button></>}</p>
      <DisclosureFooter compact />
    </main>
    <nav className="br-nav" aria-label="Main navigation">{[['portfolio', Wallet, 'Portfolio'], ['binders', LayoutGrid, 'Binders'], ['ledger', ReceiptText, 'Ledger'], ['account', UserRound, 'Account']].map(([value, Icon, label]) => <button key={value} aria-current={tab === value || (value === 'binders' && tab === 'cards') ? 'page' : undefined} onClick={() => { if (value === 'account' && requireAccount()) return; setTab(value); setSearch(''); }}><Icon size={21} /><span>{label}</span></button>)}</nav>
    {paywall && <Modal title="Portfolio Premium" onClose={() => setPaywall(false)}><PremiumPanel premium={premium} monthly={monthly} pending={accountPending} error={accountError} onPurchase={onPurchase} onRestore={onRestore} onClose={() => setPaywall(false)} /></Modal>}
    {modal && !paywall && <Modal title={modal.type === 'rename-binder' ? 'Rename Card Binder' : modal.type === 'delete-binder' ? 'Delete Card Binder' : modal.type === 'delete-card' ? 'Delete Card' : modal.type === 'binder' ? 'Create a Card Binder' : modal.type === 'card' ? modal.id ? 'Edit card' : 'Add card' : modal.type === 'sale' ? modal.stage === 1 ? `Book ${modal.intent}` : 'Any additional expenses?' : modal.type === 'undo' ? 'Undo this sale?' : 'Restore this backup?'} onClose={close}>
      <form onSubmit={async (event) => {
        event.preventDefault();
        try {
          if (modal.type === 'binder') {
            const name = modal.name.trim(); if (!name) throw new Error('Enter a binder name.');
            const id = crypto.randomUUID();
            if (commit({ ...book, binders: [...book.binders, { id, name }] }, 'Card binder created.')) { setBinderId(id); setTab('binders'); close(); }
          } else if (modal.type === 'rename-binder') {
            if (commit(renameBinder(book, modal.binder.id, modal.name ?? modal.binder.name), 'Card binder renamed.')) close();
          } else if (modal.type === 'delete-binder') {
            if (commit(removeBinder(book, modal.binder.id), 'Card binder deleted.')) { setBinderId(''); close(); }
          } else if (modal.type === 'card') {
            if (!modal.name.trim()) throw new Error('Enter a card name.');
            const card = { id: modal.id || crypto.randomUUID(), binderId: modal.binderId, name: modal.name.trim(), cost: cents(modal.cost), expenses: cents(modal.expenses), estimated: cents(modal.estimated), image: modal.image, notes: modal.notes.trim(), acquiredAt: modal.acquiredAt || new Date().toISOString() };
            if (commit({ ...book, cards: modal.id ? book.cards.map((item) => item.id === card.id ? card : item) : [...book.cards, card] }, modal.id ? 'Card updated.' : 'Card added.')) { setSelectedId(card.id); setBinderId(card.binderId); setTab('cards'); setSearch(''); close(); }
          } else if (modal.type === 'delete-card') {
            if (commit(removeCard(book, modal.card.id), 'Card deleted.')) { setSelectedId(''); setTab('cards'); close(); }
          } else if (modal.type === 'sale') {
            const { card, price, expenses, intent } = modal;
            if (commit(recordSale(book, card.id, price, expenses, intent === 'profit'), `Sale booked: ${intent === 'profit' ? 'profit' : 'loss'}`)) { setSelectedId(''); setTab('cards'); close(); }
          } else if (modal.type === 'restore') {
            if (commit({ ...book, ...modal.book }, 'Backup restored.')) { setBinderId(''); close(); }
          } else if (modal.type === 'undo') {
            if (commit(undoSale(book, modal.transaction.id), 'Sale undone. Card returned to its binder.')) { setSelectedId(modal.transaction.cardId); setTab('cards'); close(); }
          }
        } catch (failure) { setError(failure.message); }
      }}>
        {modal.type === 'restore' ? <p className="br-restore-warning">Restoring a backup will replace your current portfolio. We recommend exporting your current portfolio as a backup first.</p> : null}
        {modal.type === 'binder' || modal.type === 'rename-binder' ? <label>
          Binder name
          <input type="text" maxLength={50} value={modal.name} onChange={(event) => setModal((m) => ({ ...m, name: event.target.value }))} required />
        </label> : null}
        {modal.type === 'card' ? <>
          <p className="br-eyebrow">CARD DETAILS</p>
          <label>
            Card name
            <input type="text" maxLength={50} value={modal.name} onChange={(event) => setModal((m) => ({ ...m, name: event.target.value }))} required />
          </label>
          <label>
            Cost basis
            <div className="br-cost-fields">
              <span className="br-cost-prefix">$</span>
              <input type="number" step="0.01" min="0" value={modal.cost} onChange={(event) => setModal((m) => ({ ...m, cost: event.target.value }))} required />
            </div>
          </label>
          <label>
            Acquisition expenses
            <div className="br-cost-fields">
              <span className="br-cost-prefix">$</span>
              <input type="number" step="0.01" min="0" value={modal.expenses} onChange={(event) => setModal((m) => ({ ...m, expenses: event.target.value }))} />
            </div>
          </label>
          <label>
            Estimated value
            <div className="br-cost-fields">
              <span className="br-cost-prefix">$</span>
              <input type="number" step="0.01" min="0" value={modal.estimated} onChange={(event) => setModal((m) => ({ ...m, estimated: event.target.value }))} />
            </div>
          </label>
          <label>
            Notes
            <textarea maxLength={200} value={modal.notes} onChange={(event) => setModal((m) => ({ ...m, notes: event.target.value }))} />
          </label>
          <label className="br-image-upload"><span>Card image</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              try {
                const image = await photoData(file);
                setModal((m) => ({ ...m, image }));
              } catch (failure) { setError(failure.message); }
            }} />
          </label>
        </> : null}
        {modal.type === 'sale' ? <>
          <p className="br-eyebrow">BOOK A {modal.intent === 'profit' ? 'PROFIT' : 'LOSS'}</p>
          <label>
            Sale price
            <div className="br-cost-fields">
              <span className="br-cost-prefix">$</span>
              <input type="number" step="0.01" min="0" value={modal.price} onChange={(event) => setModal((m) => ({ ...m, price: event.target.value }))} required />
            </div>
          </label>
          <label>
            Additional expenses
            <div className="br-cost-fields">
              <span className="br-cost-prefix">$</span>
              <input type="number" step="0.01" min="0" value={modal.expenses} onChange={(event) => setModal((m) => ({ ...m, expenses: event.target.value }))} />
            </div>
          </label>
        </> : null}
        {modal.type === 'undo' ? <p>This will reverse the most recent sale of <strong>{modal.transaction.name}</strong> for <strong>{money(modal.transaction.proceeds)}</strong>.</p> : null}
        <footer><button type="submit" className="br-primary">{modal.type === 'restore' ? 'Restore backup' : modal.type === 'binder' ? 'Create binder' : modal.type === 'rename-binder' ? 'Rename binder' : modal.type === 'card' ? modal.id ? 'Save changes' : 'Add card' : modal.type === 'sale' ? 'Book sale' : modal.type === 'undo' ? 'Undo sale' : 'Confirm'}</button><button type="button" className="br-secondary" onClick={close}>Cancel</button></footer>
      </form>
    </Modal>}
  </div>;
}