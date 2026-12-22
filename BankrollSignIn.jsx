import React, { useEffect, useRef, useState } from 'react';
import { Apple, ArrowLeft, ArrowRight, Mail, MessageSquare, X } from 'lucide-react';
import { accountError, beginPhoneLogin, cancelPendingPhoneLogin, identityConfigured, loginAccount, loginWithProvider, registerAccount, resetAccountPassword } from './bankrollIdentity.mjs';

export default function BankrollSignIn({ onClose, restoring = false }) {
  const [mode, setMode] = useState('choose');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const dialog = useRef(null);
  const recaptcha = useRef(null);
  const challenge = useRef(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    dialog.current.showModal();
    return () => { mounted.current = false; void cancelPendingPhoneLogin(); };
  }, []);

  async function perform(action) {
    if (pending) return;
    setPending(true); setError(''); setMessage('');
    try { await action(); }
    catch (failure) { if (mounted.current) setError(accountError(failure)); }
    finally { if (mounted.current) setPending(false); }
  }

  function changeMode(value) {
    void cancelPendingPhoneLogin(); challenge.current = null;
    setMode(value); setError(''); setMessage(''); setCode('');
  }

  const disabled = pending || restoring || !identityConfigured;
  return <dialog ref={dialog} className="br-dialog br-signup" aria-labelledby="br-signup-title" onCancel={onClose} onClick={(event) => { if (event.target === dialog.current) onClose(); }}>
    <header><span className="br-eyebrow">YOUR PORTFOLIO, YOUR ACCOUNT</span><button className="br-icon" aria-label="Close signup" title="Close" onClick={onClose}><X size={20} /></button></header>
    <h2 id="br-signup-title">{mode === 'choose' ? 'Start your collection' : mode === 'phone' ? 'Continue with text' : mode === 'code' ? 'Check your messages' : mode === 'register' ? 'Create your account' : mode === 'reset' ? 'Reset your password' : 'Welcome back'}</h2>
    <p className="br-muted">{mode === 'choose' ? 'Create an account or sign in to add cards and save your portfolio.' : mode === 'code' ? `Enter the six-digit code sent to ${phone}.` : mode === 'phone' ? 'We will text you a verification code. Message and data rates may apply.' : mode === 'reset' ? 'We will email you a reset link.' : 'Your sign-in stays saved on this device.'}</p>
    {mode === 'choose' ? <div className="br-signup-providers">
      <button className="br-provider br-provider-apple" disabled={disabled} onClick={() => perform(() => loginWithProvider('apple'))}><Apple size={20} fill="currentColor" />Continue with Apple</button>
      <button className="br-provider br-provider-google" disabled={disabled} onClick={() => perform(() => loginWithProvider('google'))}><span className="br-google-mark" aria-hidden="true">G</span>Continue with Google</button>
      <button className="br-provider" disabled={pending || restoring} onClick={() => changeMode('phone')}><MessageSquare size={19} />Continue with text</button>
      <button className="br-text-action" disabled={pending || restoring} onClick={() => changeMode('register')}><Mail size={16} />Continue with email</button>
      <button className="br-text-action" disabled={pending || restoring} onClick={() => changeMode('login')}>Already have an account? Sign in</button>
    </div> : <form onSubmit={(event) => {
      event.preventDefault();
      perform(async () => {
        if (mode === 'phone') {
          challenge.current = await beginPhoneLogin(phone, recaptcha.current);
          if (mounted.current) setMode('code');
        } else if (mode === 'code') {
          if (!challenge.current) { setMode('phone'); throw new Error('Request a new verification code.'); }
          try { await challenge.current.confirm(code); }
          catch (failure) { challenge.current = null; if (mounted.current) setMode('phone'); throw failure; }
        } else if (mode === 'register') await registerAccount(email, password, name);
        else if (mode === 'login') await loginAccount(email, password);
        else { await resetAccountPassword(email); if (mounted.current) setMessage('If this email has an account, a reset link is on its way.'); }
      });
    }}>
      {mode === 'register' && <label>Name<input required autoComplete="name" maxLength={70} value={name} onChange={(event) => setName(event.target.value)} disabled={pending} /></label>}
      {mode === 'phone' ? <label>Phone number<input required type="tel" autoComplete="tel" placeholder="+1 650 555 0101" value={phone} onChange={(event) => setPhone(event.target.value.replace(/[ ()-]/g, ''))} disabled={pending} /></label> : mode === 'code' ? <label>Verification code<input required type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} disabled={pending} /></label> : <><label>Email<input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} disabled={pending} /></label>{mode !== 'reset' && <label>Password<input required type="password" minLength={mode === 'register' ? 8 : undefined} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} disabled={pending} /></label>}</>}
      <button className="br-primary" disabled={disabled}>{pending ? 'Please wait...' : mode === 'phone' ? 'Send verification code' : mode === 'code' ? 'Verify and continue' : mode === 'register' ? 'Create account' : mode === 'reset' ? 'Send reset link' : 'Sign in'}<ArrowRight size={17} /></button>
      {mode === 'code' && <button type="button" className="br-text-action" disabled={pending} onClick={() => changeMode('phone')}>Resend or change number</button>}
      {mode === 'login' && <button type="button" className="br-text-action" onClick={() => changeMode('reset')}>Forgot password?</button>}
      <button type="button" className="br-text-action" disabled={pending} onClick={() => changeMode('choose')}><ArrowLeft size={16} />Other sign-in options</button>
    </form>}
    <div ref={recaptcha} />
    {pending && <p className="br-muted" role="status">{mode === 'phone' ? 'Sending your code...' : 'Connecting securely...'}</p>}
    {restoring && <p className="br-muted" role="status">Checking your saved session...</p>}
    {message && <p className="br-green" role="status">{message}</p>}
    {error && <p className="br-red" role="alert">{error}</p>}
    {!identityConfigured && <p className="br-service-note">Sign-in services are not connected yet. You can keep browsing your portfolio.</p>}
    <button className="br-text-action" onClick={onClose}>Not now</button>
  </dialog>;
}