import React, { useEffect, useRef, useState } from 'react';
import { ColorType, CrosshairMode, createChart, LineSeries } from 'lightweight-charts';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { PORTFOLIO_RANGES, portfolioRange, portfolioTotals } from './bankrollModel.mjs';
import { AskCardCS, PortfolioHistory } from './BankrollPortfolioDetails.jsx';

const money = (value) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value / 100);
const pointDate = (date) => new Date(date).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const rangeNames = { '1D': 'Past day', '1W': 'Past week', '1M': 'Past month', '1Y': 'Past year', '5Y': 'Past 5 years', '10Y': 'Past 10 years' };

export default function BankrollPortfolio({ book, requestSummary, premium, canChat, onUpgrade, guest, onRequireAccount }) {
  const [range, setRange] = useState('1M');
  const [hovered, setHovered] = useState(null);
  const container = useRef(null);
  const totals = portfolioTotals(book);
  const period = portfolioRange(book, range);
  const shown = hovered || { ...totals, date: period.end };
  const first = period.points[0];
  const growth = hovered ? shown.value - first.value - (shown.capital - first.capital) : period.growth;
  const percent = first.value > 0 ? growth / first.value * 100 : null;
  const negative = growth < 0;
  const Direction = negative ? ArrowDownRight : ArrowUpRight;

  useEffect(() => {
    setHovered(null);
    const data = portfolioRange(book, range);
    const color = data.growth < 0 ? '#fb7185' : '#34d399';
    const grouped = new Map();
    for (const point of data.points) grouped.set(Math.floor(Date.parse(point.date) / 1000), point);
    const points = [...grouped].map(([time, point]) => ({ time, value: point.value / 100, point }));
    const chart = createChart(container.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: '#949494', fontFamily: 'Inter, sans-serif', attributionLogo: true },
      grid: { vertLines: { visible: false }, horzLines: { visible: false } },
      leftPriceScale: { visible: false },
      rightPriceScale: { visible: false, scaleMargins: { top: 0.18, bottom: 0.18 } },
      timeScale: { visible: false, borderVisible: false, rightOffset: 3, fixLeftEdge: true, fixRightEdge: true },
      crosshair: { mode: CrosshairMode.Magnet, vertLine: { color: '#777777', labelVisible: false, width: 1, style: 2 }, horzLine: { visible: false, labelVisible: false } },
      handleScroll: false,
      handleScale: false,
      localization: { priceFormatter: (price) => money(Math.round(price * 100)) }
    });
    const series = chart.addSeries(LineSeries, { color, lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerRadius: 5, crosshairMarkerBorderColor: '#080808', crosshairMarkerBackgroundColor: color, pointMarkersVisible: points.length === 1 });
    series.setData(points.map(({ time, value }) => ({ time, value })));
    chart.timeScale().fitContent();
    const observer = new ResizeObserver(() => {
      chart.timeScale().fitContent();
    });
    observer.observe(container.current);
    chart.subscribeCrosshairMove((event) => {
      const match = event.time === undefined ? null : grouped.get(Number(event.time));
      setHovered(match || null);
    });
    return () => { observer.disconnect(); chart.remove(); };
  }, [book, range]);

  return <section className="br-portfolio" aria-label="Total portfolio performance" style={{ '--br-performance': period.growth < 0 ? '#fb7185' : '#34d399' }}>
    <div className="br-portfolio-heading"><h2>Total portfolio value</h2><span>ALL BINDERS</span></div>
    <div className="br-portfolio-value" data-testid="portfolio-value">{money(shown.value)}</div>
    <div className={`br-portfolio-change ${negative ? 'br-red' : 'br-green'}`}><Direction size={17} aria-hidden="true" /><strong>{growth > 0 ? '+' : ''}{money(growth)}{percent !== null && ` (${percent > 0 ? '+' : ''}${percent.toFixed(2)}%)`}</strong><span>{hovered ? 'At selected time' : period.limited ? 'Since tracking began' : rangeNames[range]}</span></div>
    <p className="br-portfolio-date">{hovered ? pointDate(shown.date) : 'Cards + net sale proceeds'}</p>
    <div className="br-portfolio-chart" ref={container} role="img" aria-label={`Portfolio value chart. ${rangeNames[range]}. ${period.limited ? 'History available since ' + pointDate(period.start) + '. ' : ''}Current value ${money(totals.value)}. Growth excluding added cost basis ${money(period.growth)}.`} />
    <label className="br-chart-explore">Explore portfolio history<input type="range" min="0" max={Math.max(0, period.points.length - 1)} step="1" value={hovered ? Math.max(0, period.points.findIndex((point) => point.date === hovered.date)) : period.points.length - 1} aria-valuetext={`${pointDate(shown.date)}, ${money(shown.value)}`} onChange={(event) => setHovered(period.points[Number(event.target.value)])} onBlur={() => setHovered(null)} /></label>
    <div className="br-portfolio-axis" aria-hidden="true"><span>{new Date(period.start).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: ['5Y', '10Y'].includes(range) ? 'numeric' : undefined })}</span><span>Now</span></div>
    <div className="br-portfolio-ranges" role="group" aria-label="Portfolio time range">{PORTFOLIO_RANGES.map((value) => <button key={value} aria-label={rangeNames[value]} aria-pressed={range === value} onClick={() => { setHovered(null); setRange(value); }}>{value}</button>)}</div>
    <div className="br-portfolio-breakdown"><div><span>Card value</span><strong>{money(totals.holdings)}</strong></div><div><span>Net sale proceeds</span><strong>{money(totals.proceeds)}</strong></div></div>
    <p className="br-portfolio-note">Growth excludes added cost basis. Sale proceeds assumed retained. Manual valuations, not live prices.</p>
    <a className="br-chart-credit" href="https://www.tradingview.com/" target="_blank" rel="noreferrer">Charts by TradingView</a>
    {!guest && <PortfolioHistory book={book} />}
    <AskCardCS book={book} range={range} guest={guest} onRequireAccount={onRequireAccount} requestSummary={requestSummary} premium={premium} canChat={canChat} onUpgrade={onUpgrade} />
  </section>;
}