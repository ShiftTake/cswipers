import React, { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, ChevronDown, ChevronUp, Crown, LoaderCircle, Send, Sparkles } from 'lucide-react';
import { portfolioInsightContext } from './bankrollModel.mjs';
import { SafetyResources } from './ComplianceDisclosures.jsx';

const money = (value) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value / 100);

export function PortfolioHistory({ book }) {
  const [expanded, setExpanded] = useState(false);
  const history = (book.portfolioHistory || []).map((point, index, points) => {
    const previous = points[index - 1];
    return { ...point, change: previous ? point.value - previous.value - (point.capital - previous.capital) : null, changed: !previous || point.value !== previous.value || point.capital !== previous.capital || (point.cards && previous.cards && JSON.stringify(point.cards) !== JSON.stringify(previous.cards)) };
  }).filter((point) => point.changed).reverse();
  const visible = expanded ? history : history.slice(0, 5);
  return <section className="br-history" aria-labelledby="br-history-title">
    <header className="br-section-title"><h2 id="br-history-title">Portfolio history</h2><span>{history.length} {history.length === 1 ? 'update' : 'updates'}</span></header>
    {visible.length ? <ol>{visible.map((point) => {
      const Direction = point.change < 0 ? ArrowDownRight : ArrowUpRight;
      return <li key={point.date}><div className={`br-history-icon ${point.change < 0 ? 'br-red' : point.change > 0 ? 'br-green' : ''}`}><Direction size={18} aria-hidden="true" /></div><div className="br-history-date"><strong>{point.change === null ? 'Tracking started' : 'Valuation recorded'}</strong><time dateTime={point.date}>{new Date(point.date).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</time></div><div className="br-history-value"><strong>{money(point.value)}</strong><span className={point.change < 0 ? 'br-red' : point.change > 0 ? 'br-green' : ''}>{point.change === null ? 'Opening value' : `${point.change > 0 ? '+' : ''}${money(point.change)}`}</span></div></li>;
    })}</ol> : <p className="br-muted">No recorded valuations yet.</p>}
    {history.length > 5 && <button className="br-history-more" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}{expanded ? 'Show recent history' : 'Show all history'}</button>}
  </section>;
}

export function AskCardCS({ book, range, requestSummary, premium, canChat = true, onUpgrade, guest, onRequireAccount }) {
  const [question, setQuestion] = useState('');
  const [response, setResponse] = useState('');
  const [failure, setFailure] = useState('');
  const [pending, setPending] = useState(false);
  const [consent, setConsent] = useState(false);
  const [responseType, setResponseType] = useState('notice');
  return <section className="br-ask" aria-labelledby="br-ask-title">
    <header><div><Sparkles size={18} aria-hidden="true" /><h2 id="br-ask-title">Ask Card CS</h2></div><span className="br-ask-status">{premium ? 'Premium' : canChat ? '1 free conversation' : 'Premium required'}</span></header>
    <p className="cs-ai-notice">AI portfolio summaries by OpenAI can be wrong or incomplete. Values are manual estimates, not live prices or financial, legal, tax, or health advice. No emergency monitoring. <a href="/privacy.html" target="_blank" rel="noreferrer">AI and data disclosures</a></p>
    <SafetyResources compact />
    <form onSubmit={async (event) => {
      event.preventDefault();
      if (!question.trim() || pending) return;
      if (guest) { onRequireAccount?.(); return; }
      if (!canChat) { onUpgrade?.(); return; }
      setResponse(''); setResponseType('notice'); setFailure('');
      if (!requestSummary) { setResponse("Card CS isn't connected yet. Your free conversation has not been used."); return; }
      if (!consent) { setFailure('Allow sharing the portfolio context before asking Card CS.'); return; }
      setPending(true);
      try {
        const result = await requestSummary({ question: question.trim(), portfolio: portfolioInsightContext(book, range) });
        const answer = typeof result === 'string' ? result : result?.answer;
        if (typeof answer !== 'string' || !answer.trim()) throw new Error('Card CS returned an empty summary. Please try again.');
        setResponseType(result?.safetyResponse ? 'safety' : 'ai');
        setResponse(answer);
      } catch (error) { if (error.status === 402 || (error.status === 403 && /premium/i.test(error.message))) onUpgrade?.(); setFailure(error.message || 'Card CS is unavailable. Please try again.'); }
      finally { setPending(false); }
    }}>
      <div className="br-ask-input"><input type="text" aria-label="Ask Card CS" placeholder="Ask Card CS..." required maxLength={600} value={question} onChange={(event) => setQuestion(event.target.value)} disabled={pending} /><button type="submit" className="br-icon" aria-label="Send question to Card CS" title="Send question" disabled={!question.trim() || pending}>{pending ? <LoaderCircle size={19} className="br-spin" /> : <Send size={19} />}</button></div>
      {requestSummary && canChat && <label className="br-ai-consent"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />Allow my question, portfolio totals, and card changes to be sent to OpenAI for this answer and safety moderation. Photos and notes are excluded.</label>}
    </form>
    {!canChat && <button className="br-ask-upgrade" onClick={onUpgrade}><Crown size={16} />Continue with Premium · $20/month</button>}
    {pending && <p className="br-muted" role="status">Reviewing your portfolio...</p>}
    {response && <div className="br-ask-response" role="status"><span className="cs-ai-output-label">{responseType === 'safety' ? 'Safety response · not a monitored crisis service' : responseType === 'ai' ? 'AI-generated summary · verify important information' : 'Service notice'}</span><p>{response}</p></div>}
    {failure && <p className="br-red" role="alert">{failure}</p>}
  </section>;
}