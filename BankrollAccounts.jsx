import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Crown, KeyRound, LogOut, Mail, RefreshCw, ShieldCheck, Trash2, UserRound } from 'lucide-react';
import CSBankroll from './CSBankroll.jsx';
import { accountError, bankrollRequest, identityConfigured, logoutAccount, removeAccount, resetAccountPassword, serviceURL, verifyAccountEmail, watchAccount } from './bankrollIdentity.mjs';
import { billingForUser, purchasePremium, restorePremium } from './bankrollBilling.mjs';
import { accountStorageKey, chatUsageKey, readChatUsage } from './bankrollAccess.mjs';
import { primaryProvider, signInMethods } from './bankrollAuthPolicy.mjs';
import BankrollSignIn from './BankrollSignIn.jsx';

const demoMode = new URLSearchParams(window.location.search).get('demo') === '1' || (!identityConfigured && ['localhost', '127.0.0.1'].includes(window.location.hostname));
const demoAccount = demoMode ? {
  uid: 'local-demo', demo: true, displayName: 'Local Demo Collector', email: 'demo@local.test', phoneNumber: null,
  emailVerified: true, isAnonymous: false, providerData: [{ providerId: 'password' }], getIdToken: async () => 'local-demo-token'
} : null;

export function PremiumPanel({ premium, monthly, pending, error, onPurchase, onRestore, onClose }) {
  const price = monthly?.product?.priceString || '$20.00';
  return <section className="br-premium-panel"><div className="br-premium-symbol"><Crown size={30} /></div><p className="br-eyebrow">PORTFOLIO PREMIUM</p><h2>{premium ? 'Your collection, without limits.' : 'More room for your collection.'}</h2><p className="br-premium-price">{price}<span> / month</span></p><ul><li><Check size={17} />Unlimited stored cards</li><li><Check size={17} />Unlimited card value tracking</li><li><Check size={17} />Unlimited transaction tracking</li><li><Check size={17} />Ask Card CS portfolio conversations</li></ul><p className="br-muted">Free includes 20 stored cards and one Card CS conversation.</p>{premium ? <p className="br-green">Premium is active.</p> : <button className="br-primary" disabled={pending || !monthly} onClick={onPurchase}><Crown size={17} />{pending ? 'Please wait...' : monthly ? `Subscribe for ${price}/month` : 'Subscriptions coming soon'}</button>}<button className="br-text-action" disabled={pending} onClick={onRestore}><RefreshCw size={15} />Restore purchases</button>{error && <p className="br-red" role="alert">{error}</p>}<p className="br-billing-disclosure">Payment is charged to your Apple Account. Renews monthly unless canceled at least 24 hours before renewal. Manage or cancel in App Store subscriptions.</p><div className="br-legal-links"><a href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/" target="_blank" rel="noreferrer">Terms</a>{import.meta.env.VITE_BANKROLL_PRIVACY_URL && <a href={import.meta.env.VITE_BANKROLL_PRIVACY_URL} target="_blank" rel="noreferrer">Privacy</a>}<a href="https://apps.apple.com/account/subscriptions" target="_blank" rel="noreferrer">Manage subscription</a></div>{onClose && <button className="br-text-action" onClick={onClose}>Continue with Free</button>}</section>;
}

export function AccountPage({ account, premium, freeChatsUsed, cardCount, onUpgrade, onLogout, onDelete, onRestore, error, pending }) {
  const [deleting, setDeleting] = useState(false);
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const provider = primaryProvider(account);
  const methodNames = { 'apple.com': 'Apple', 'google.com': 'Google', phone: 'Text', password: 'Email' };
  const methods = signInMethods(account).map((method) => methodNames[method]).join(', ');
  return <section className="br-account-page">
    <div className="br-account-identity"><div><UserRound size={26} /></div><h2>{account.displayName || 'Collector'}</h2>{account.demo && <p className="br-demo-badge">LOCAL DEMO ACCOUNT</p>}<p>{account.email || account.phoneNumber}</p>{methods && <p className="br-muted">Sign-in method: {methods}</p>}</div>
    <div className="br-account-plan"><div><span className="br-eyebrow">YOUR PLAN</span><h2>{premium ? 'Premium' : 'Free'}</h2></div><Crown size={24} /><div className="br-plan-usage"><span>{cardCount} {premium ? 'cards stored' : '/ 20 cards stored'}</span><span>{premium ? 'Card CS included' : freeChatsUsed ? 'Free conversation used' : '1 free Card CS conversation'}</span></div>{!premium && <button className="br-primary" onClick={onUpgrade}>Explore Premium<ArrowRight size={16} /></button>}</div>
    {(account.email || account.phoneNumber) && <div className="br-account-status"><ShieldCheck size={17} /><span>{account.email ? account.emailVerified ? 'Email verified' : 'Email verification required for Card CS' : 'Phone verified'}</span></div>}
    {account.email && !account.emailVerified && !account.demo && <button className="br-account-action" onClick={async () => { try { await verifyAccountEmail(); setMessage('Verification email sent. Sign in again after verifying.'); } catch (failure) { setMessage(accountError(failure)); } }}><Mail size={18} />Send verification email</button>}
    {provider === 'password' && !account.demo && <button className="br-account-action" onClick={async () => { try { await resetAccountPassword(account.email); setMessage('Password reset email sent.'); } catch (failure) { setMessage(accountError(failure)); } }}><KeyRound size={18} />Reset password</button>}
    <button className="br-account-action" disabled={pending} onClick={onRestore}><RefreshCw size={18} />Restore purchases</button>
    <a className="br-account-action" href="https://apps.apple.com/account/subscriptions" target="_blank" rel="noreferrer"><Crown size={18} />Manage or cancel Apple subscription</a>
    {message && <p role="status" className="br-muted">{message}</p>}
    <button className="br-account-action" disabled={pending} onClick={onLogout}><LogOut size={18} />Log out</button>
    <button className="br-account-action br-red" onClick={() => setDeleting(!deleting)}><Trash2 size={18} />Delete account</button>
    {deleting && <form className="br-delete-account" onSubmit={(event) => { event.preventDefault(); onDelete(password); }}>
      <p>Delete your account and its portfolio on this device? This cannot be undone. Export a backup first. Deleting your account does not cancel your Apple subscription.</p>
      {provider === 'password' && <label>Confirm password<input type="password" required autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>}
      {(provider === 'apple.com' || provider === 'google.com') && <p className="br-muted">Continuing will ask you to sign in with {methodNames[provider]} again to confirm deletion.</p>}
      {provider === 'phone' && <p className="br-muted">Deleting your account requires a recent sign-in with an SMS code. If prompted, log out and sign in again with your phone number, then return here to delete your account.</p>}
      <button className="br-primary" disabled={pending}>{provider === 'apple.com' || provider === 'google.com' ? `Continue with ${methodNames[provider]}` : 'Permanently delete account'}</button>
    </form>}
    {error && <p role="alert" className="br-red">{error}</p>}
    <p className="br-service-note">Cards and photos are stored on this device, separately for each account. Cloud portfolio sync is not included.</p>
  </section>;
}

export default function BankrollAccounts() {
  const [account, setAccount] = useState(demoAccount);
  const activeAccount = useRef(null);
  activeAccount.current = account?.uid;
  const [loading, setLoading] = useState(demoMode ? false : identityConfigured);
  const [showSignup, setShowSignup] = useState(false);
  const [access, setAccess] = useState({ premium: false, freeChatsUsed: 0 });
  const [monthly, setMonthly] = useState(demoMode ? { product: { identifier: 'local-demo-premium', priceString: '$20.00' } } : null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (demoMode || !identityConfigured) return;
    try { return watchAccount((user) => { setAccess({ premium: false, freeChatsUsed: 0 }); setMonthly(null); setError(''); setAccount(user); setLoading(false); }, (failure) => { setError(accountError(failure)); setLoading(false); }); }
    catch (failure) { setError(accountError(failure)); setLoading(false); }
  }, []);
  useEffect(() => { if (account) setShowSignup(false); }, [account]);
  useEffect(() => {
    if (demoMode || !account) return;
    let active = true;
    async function refresh() {
      let native = { premium: false, monthly: null };
      let server = { premium: false, freeChatsUsed: readChatUsage(localStorage, account.uid) };
      try { native = await billingForUser(account.uid); } catch { if (active) setError('Purchases could not be refreshed. Try Restore purchases.'); }
      try { if (serviceURL) server = await bankrollRequest(account, 'access'); } catch { if (active) setError('Card CS services could not be refreshed. Please try again later.'); }
      if (active) { setAccess({ premium: Boolean(native.premium || server.premium), freeChatsUsed: Math.max(server.freeChatsUsed || 0, readChatUsage(localStorage, account.uid)) }); setMonthly(native.monthly); }
    }
    refresh();
    const resumed = () => { if (!document.hidden) refresh(); };
    document.addEventListener('visibilitychange', resumed);
    return () => { active = false; document.removeEventListener('visibilitychange', resumed); };
  }, [account]);

  async function billingAction(restore = false) {
    const userId = account?.uid;
    if (!userId) return;
    setPending(true); setError('');
    try {
      if (demoMode) {
        setAccess((current) => ({ ...current, premium: true }));
        setMonthly({ product: { identifier: 'local-demo-premium', priceString: '$20.00' } });
        return;
      }
      const premium = restore ? await restorePremium() : await purchasePremium(monthly);
      if (activeAccount.current !== userId) return;
      setAccess((current) => ({ ...current, premium }));
      if (!premium) setError('No active Premium subscription was found.');
    } catch (failure) { if (!failure.userCancelled && activeAccount.current === userId) setError(accountError(failure)); }
    finally { setPending(false); }
  }

  if (demoMode) {
    return <CSBankroll key="demo" account={demoAccount} premium={access.premium} freeChatsUsed={access.freeChatsUsed} monthly={monthly} accountPending={pending} accountError={error} onPurchase={() => billingAction(false)} onRestore={() => billingAction(true)} onLogout={async () => {
      setAccess({ premium: false, freeChatsUsed: 0 });
      setMonthly(null);
      setAccount(null);
    }} onDelete={async () => {
      setAccess({ premium: false, freeChatsUsed: 0 });
      setMonthly(null);
      setAccount(null);
    }} requestSummary={async (payload) => {
      const used = access.premium ? access.freeChatsUsed : 1;
      localStorage.setItem(chatUsageKey(account.uid), String(used));
      setAccess((current) => ({ ...current, freeChatsUsed: used }));
      return {
        answer: `Demo summary: your ${payload.portfolio.range} portfolio context shows ${payload.portfolio.closingValue / 100} dollars in closing value with ${payload.portfolio.growth / 100} dollars of adjusted growth. This is a local demo response, not financial advice.`,
        safetyResponse: false
      };
    }} />;
  }

  if (!account) return <><CSBankroll key="guest" account={{ uid: 'guest', guest: true }} onRequireAccount={() => setShowSignup(true)} />{showSignup && <BankrollSignIn restoring={loading} onClose={() => setShowSignup(false)} />}{error && showSignup && <p className="br-red br-auth-error" role="alert">{error}</p>}</>;
  return <CSBankroll key={account.uid} account={account} premium={access.premium} freeChatsUsed={access.freeChatsUsed} monthly={monthly} accountPending={pending} accountError={error} onPurchase={() => billingAction(false)} onRestore={() => billingAction(true)} onLogout={async () => {
    try { await logoutAccount(); setAccess({ premium: false, freeChatsUsed: 0 }); setMonthly(null); setAccount(null); }
    catch (failure) { setError(accountError(failure)); }
  }} onDelete={async (password) => {
    setPending(true); setError('');
    try { await removeAccount(account, password); localStorage.removeItem(accountStorageKey(account.uid)); localStorage.removeItem(chatUsageKey(account.uid)); setAccount(null); }
    catch (failure) { setError(accountError(failure)); }
    finally { setPending(false); }
  }} requestSummary={serviceURL ? async (payload) => {
    const result = await bankrollRequest(account, 'chat', { question: payload.question, context: payload.portfolio });
    if (activeAccount.current !== account.uid) throw new Error('You signed out. Sign in again to continue.');
    const used = Math.max(result.freeChatsUsed || 0, access.freeChatsUsed);
    localStorage.setItem(chatUsageKey(account.uid), String(used));
    setAccess({ premium: Boolean(result.premium), freeChatsUsed: used });
    return { answer: result.answer, safetyResponse: result.safetyResponse === true };
  } : undefined} />;
}