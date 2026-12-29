import React from 'react';
import { ArrowDown, ArrowRight, ChartNoAxesCombined, CircleDollarSign, Layers3, NotebookTabs } from 'lucide-react';
import heroCards from './ChatGPT Image Jun 22, 2026, 07_46_56 AM.png';
import logo from './image (3).png';
import { DisclosureFooter } from './ComplianceDisclosures.jsx';
import './showcase.css';

const questions = [
  {
    question: 'What does Card Portfolio track?',
    answer: 'Organize cards into binders, record purchase prices and additional expenses, enter your own estimated values, and keep a history of sales and transactions.'
  },
  {
    question: 'How does it show trading performance over time?',
    answer: 'The portfolio view compares recorded values across day, week, month, year, five-year and ten-year ranges as history becomes available. Growth excludes added cost basis. Past values are not reconstructed before tracking starts.'
  },
  {
    question: 'Does it automatically know my cards’ market value?',
    answer: 'No. Values are estimates you enter. They are not live prices, appraisals, promised returns, or a recommendation to buy or sell.'
  },
  {
    question: 'How does recording a sale work?',
    answer: 'Enter the sale price and any additional selling expenses. Card Portfolio calculates the net profit or loss against your recorded purchase cost and acquisition expenses.'
  },
  {
    question: 'What is Card CS?',
    answer: 'Card CS is a planned AI portfolio-summary feature. With permission, it can summarize recorded value changes and card attribution. AI answers may be inaccurate and are not financial, tax, legal, medical, or mental-health advice.'
  },
  {
    question: 'When can I download the iPhone app?',
    answer: 'Card Portfolio is being prepared for iPhone. There is no confirmed release date or App Store link yet. This page will be updated when an official listing is available.'
  },
  {
    question: 'What are the planned Free and Premium options?',
    answer: 'The current plan is Free with up to 20 stored cards and one successful Card CS conversation. Premium is planned at $20/month for unlimited stored cards, value tracking, transactions, and Card CS. Availability and the final localized price will be shown in Apple’s purchase sheet if launched.'
  }
];

export default function CardSwipersShowcase() {
  return <div className="showcase-page">
    <header className="showcase-header">
      <a className="showcase-brand" href="#top" aria-label="CardSwipers home"><span className="showcase-mark"><img src={logo} alt="" /></span><span>CARDSWIPERS<small>CARD PORTFOLIO</small></span></a>
      <nav aria-label="Page navigation"><a href="#features">Features</a><a href="#faq">FAQ</a><a href="/privacy.html">Privacy</a><a className="showcase-header-cta" href="#ios-launch">iPhone app coming soon</a></nav>
    </header>

    <main id="top">
      <section className="showcase-hero" aria-labelledby="showcase-title">
        <div className="showcase-hero-copy">
          <p className="showcase-eyebrow"><span />BUILT FOR CARD COLLECTORS</p>
          <h1 id="showcase-title">Your cards.<br /><span>Your numbers.</span></h1>
          <p className="showcase-lede">A dedicated iOS portfolio tracker for card binders, purchase costs, sale history, and how your recorded results change over time.</p>
          <a className="showcase-primary" href="#ios-launch">Look out for the iPhone app <ArrowRight size={17} /></a>
          <p className="showcase-note">A dedicated iPhone app is in preparation</p>
        </div>
        <figure className="showcase-art">
          <img src={heroCards} alt="Illustrative collection of sports trading cards; not live listings or customer results" />
          <figcaption>Illustrative card collection artwork</figcaption>
        </figure>
        <a className="showcase-scroll" href="#features" aria-label="Scroll to portfolio features"><ArrowDown size={16} />Explore the tracker</a>
      </section>

      <section className="showcase-features" id="features" aria-labelledby="features-title">
        <div className="showcase-section-heading"><p className="showcase-eyebrow">ONE PLACE FOR THE FULL PICTURE</p><h2 id="features-title">Track the collection.<br /><span>Understand the outcome.</span></h2></div>
        <div className="showcase-feature-list">
          <article><span><Layers3 size={20} /></span><div><h3>Build your card binders</h3><p>Group your collection and record purchase price, acquisition expenses, notes, photos, and your own estimated value.</p></div></article>
          <article><span><CircleDollarSign size={20} /></span><div><h3>Know each sale’s net result</h3><p>Record the sale price and selling expenses to calculate profit or loss against your recorded cost basis.</p></div></article>
          <article><span><ChartNoAxesCombined size={20} /></span><div><h3>See performance over time</h3><p>Review portfolio history across available time ranges. Growth separates value changes from additional cost basis.</p></div></article>
          <article><span><NotebookTabs size={20} /></span><div><h3>Keep a transaction history</h3><p>See recorded purchases and completed sales together. Values are manual estimates, not a live market feed.</p></div></article>
        </div>
        <p className="showcase-disclaimer">Portfolio estimates depend on the values you enter. Historical charts begin when tracking starts and do not guarantee future results.</p>
      </section>

      <section className="showcase-faq" id="faq" aria-labelledby="faq-title">
        <div className="showcase-section-heading"><p className="showcase-eyebrow">STRAIGHT ANSWERS</p><h2 id="faq-title">Frequently asked questions</h2></div>
        <div className="showcase-faq-list">{questions.map(({ question, answer }) => <details key={question}><summary>{question}<span aria-hidden="true">+</span></summary><p>{answer}</p></details>)}</div>
      </section>

      <section className="showcase-launch" id="ios-launch" aria-labelledby="launch-title">
        <p className="showcase-eyebrow">THE NEXT CARD GOES IN YOUR BINDER</p>
        <h2 id="launch-title">Card Portfolio is coming to iOS.</h2>
        <p>We’re preparing the dedicated iPhone app. An official App Store link will be added here when it is available.</p>
        <span className="showcase-launch-status">iPhone app · In preparation</span>
      </section>
    </main>

    <DisclosureFooter displayOnly />
  </div>;
}
