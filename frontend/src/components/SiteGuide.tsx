import LandingLinks from './LandingLinks';
import { FAQ } from '@/lib/content';

/**
 * Server-rendered explanation of the tool: a short "how it works" pointing to
 * the full methodology page, and common questions. Visible text for visitors
 * and crawlers alike (the FAQPage structured data mirrors the FAQ here).
 */
export default function SiteGuide() {
  return (
    <div className="guide">
      <LandingLinks />

      <section className="guide-card" aria-labelledby="how-it-works">
        <h2 id="how-it-works">How the backtest works</h2>
        <p className="guide-lead">
          Portfolio Playground replays history: pick ETFs, stocks, gold or bitcoin, give each a
          weight, and see how a portfolio would have grown, how bumpy the ride was, and how far it
          fell in the worst stretches, side by side with the alternatives.
        </p>
        <p>
          Prices are daily adjusted closes from Yahoo Finance with dividends reinvested, every
          portfolio starts at 100, and the statistics are annualized over calendar time. The{' '}
          <a href="/methodology">methodology</a> sets out the data, the exact formulas for every
          statistic, and the known limitations of backtests like these.
        </p>
      </section>

      <section className="guide-card" aria-labelledby="faq">
        <h2 id="faq">Frequently asked questions</h2>
        <div className="guide-faq">
          {FAQ.map(({ question, answer }) => (
            <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
