import React, { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { PORTFOLIO_RANGES, portfolioRange, portfolioTotals } from './bankrollModel.mjs';
import { AskCardCS, PortfolioHistory } from './BankrollPortfolioDetails.jsx';
import { createCustomChartGeometry } from './customChart.mjs';

const money = (value) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value / 100);
const pointDate = (date) => new Date(date).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const rangeNames = { '1D': 'Past day', '1W': 'Past week', '1M': 'Past month', '1Y': 'Past year', '5Y': 'Past 5 years', '10Y': 'Past 10 years' };

export default function BankrollPortfolio({ book, requestSummary, premium, canChat, onUpgrade, guest, onRequireAccount }) {
  const [range, setRange] = useState('1M');
  const [hoverIndex, setHoverIndex] = useState(null);
  const totals = portfolioTotals(book);
  const period = portfolioRange(book, range);
  const hovered = hoverIndex === null ? null : period.points[hoverIndex];
  const shown = hovered || { ...totals, date: period.end };
  const first = period.points[0];
  const growth = hovered ? shown.value - first.value - (shown.capital - first.capital) : period.growth;
  const percent = first.value > 0 ? growth / first.value * 100 : null;
  const negative = growth < 0;
  const Direction = negative ? ArrowDownRight : ArrowUpRight;
  const chart = useMemo(() => createCustomChartGeometry(period.points), [period.points]);
  const hoverPoint = hoverIndex === null ? null : chart.coordinates[hoverIndex];
  const color = period.growth < 0 ? '#fb7185' : '#34d399';
  const gradientId = `br-chart-fill-${period.growth < 0 ? 'loss' : 'gain'}`;

  function exploreChart(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!period.points.length) return;
    const chartX = Math.max(0, Math.min(chart.width, ((event.clientX - bounds.left) / bounds.width) * chart.width));
    let nearestIndex = 0;
    let nearestDistance = Number.POSITIVE_INFINITY;
    chart.coordinates.forEach((point, index) => {
      const distance = Math.abs(point.x - chartX);
      if (distance < nearestDistance) { nearestDistance = distance; nearestIndex = index; }
    });
    setHoverIndex(nearestIndex);
  }

  function clearHover() {
    setHoverIndex(null);
  }

  return <section className="br-portfolio" aria-label="Total portfolio performance" style={{ '--br-performance': period.growth < 0 ? '#fb7185' : '#34d399' }}>
    <div className="br-portfolio-heading"><h2>Total portfolio value</h2><span>ALL BINDERS</span></div>
    <div className="br-portfolio-value" data-testid="portfolio-value">{money(shown.value)}</div>
    <div className={`br-portfolio-change ${negative ? 'br-red' : 'br-green'}`}><Direction size={17} aria-hidden="true" /><strong>{growth > 0 ? '+' : ''}{money(growth)}{percent !== null && ` (${percent > 0 ? '+' : ''}${percent.toFixed(2)}%)`}</strong><span>{hovered ? 'At selected time' : period.limited ? 'Since tracking began' : rangeNames[range]}</span></div>
    <p className="br-portfolio-date">{hovered ? pointDate(shown.date) : 'Cards + net sale proceeds'}</p>
    <div
      className="br-portfolio-chart"
      role="img"
      tabIndex="0"
      aria-label={`Portfolio value chart. ${rangeNames[range]}. ${period.limited ? 'History available since ' + pointDate(period.start) + '. ' : ''}Current value ${money(totals.value)}. Growth excluding added cost basis ${money(period.growth)}.`}
      onPointerMove={exploreChart}
      onPointerLeave={clearHover}
      onPointerDown={exploreChart}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        const current = hoverIndex ?? period.points.length - 1;
        setHoverIndex(Math.max(0, Math.min(period.points.length - 1, current + (event.key === 'ArrowRight' ? 1 : -1))));
      }}
    >
      <svg viewBox={`0 0 ${chart.width} ${chart.height}`} preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity="0.22" /><stop offset="100%" stopColor={color} stopOpacity="0" /></linearGradient></defs>
        {[0.2, 0.4, 0.6, 0.8].map((ratio) => <line key={ratio} x1={chart.left} x2={chart.width - chart.right} y1={chart.top + (chart.height - chart.top - chart.bottom) * ratio} y2={chart.top + (chart.height - chart.top - chart.bottom) * ratio} stroke="#ffffff" strokeOpacity="0.055" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
        {chart.areaPath && <path d={chart.areaPath} fill={`url(#${gradientId})`} />}
        {chart.linePath && <path d={chart.linePath} fill="none" stroke={color} strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
        {chart.coordinates.length === 1 && <circle cx={chart.coordinates[0].x} cy={chart.coordinates[0].y} r="5" fill={color} stroke="#080808" strokeWidth="3" />}
        {hoverPoint && hovered && <><line x1={hoverPoint.x} x2={hoverPoint.x} y1={chart.top} y2={chart.height - chart.bottom} stroke="#777777" strokeWidth="1" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" /><circle cx={hoverPoint.x} cy={hoverPoint.y} r="5" fill={color} stroke="#080808" strokeWidth="3" /></>}
      </svg>
    </div>
    <label className="br-chart-explore">Explore portfolio history<input type="range" min="0" max={Math.max(0, period.points.length - 1)} step="1" value={hoverIndex ?? period.points.length - 1} aria-valuetext={`${pointDate(shown.date)}, ${money(shown.value)}`} onChange={(event) => setHoverIndex(Number(event.target.value))} onBlur={clearHover} /></label>
    <div className="br-portfolio-axis" aria-hidden="true"><span>{new Date(period.start).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: ['5Y', '10Y'].includes(range) ? 'numeric' : undefined })}</span><span>Now</span></div>
    <div className="br-portfolio-ranges" role="group" aria-label="Portfolio time range">{PORTFOLIO_RANGES.map((value) => <button key={value} aria-label={rangeNames[value]} aria-pressed={range === value} onClick={() => { clearHover(); setRange(value); }}>{value}</button>)}</div>
    <div className="br-portfolio-breakdown"><div><span>Card value</span><strong>{money(totals.holdings)}</strong></div><div><span>Net sale proceeds</span><strong>{money(totals.proceeds)}</strong></div></div>
    <p className="br-portfolio-note">Growth excludes added cost basis. Sale proceeds assumed retained. Manual valuations, not live prices.</p>
    {!guest && <PortfolioHistory book={book} />}
    <AskCardCS book={book} range={range} guest={guest} onRequireAccount={onRequireAccount} requestSummary={requestSummary} premium={premium} canChat={canChat} onUpgrade={onUpgrade} />
  </section>;
}