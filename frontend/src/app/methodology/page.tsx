import JsonLd, { methodologyGraph } from '@/components/JsonLd';
import TextPage, { textPageMetadata } from '@/components/TextPage';
import { HYPOTHETICAL_NOTICE, METHODOLOGY, METRIC_DEFINITIONS } from '@/lib/content';
import { ISSUES_URL, SITE_NAME, SOURCE_URL } from '@/lib/site';

/** Date the method or this text last changed (also in the structured data). */
const METHODOLOGY_UPDATED = '2026-12-05';

export const metadata = textPageMetadata(
  'Methodology',
  `How ${SITE_NAME} calculates its backtests: Yahoo Finance adjusted prices, rebalancing, currency conversion, exact formulas for every statistic, and known limitations.`,
  '/methodology',
);

const ANALYZER_URL = `${SOURCE_URL}/blob/master/backend/app/services/analyzer.py`;

/** A display formula, read aloud as `label` by screen readers. */
function Formula({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <p className="formula" role="math" aria-label={label}>
      {children}
    </p>
  );
}

/** One statistic: name, plain definition, formula and notes. */
function Stat({ term, formula, label, children }: {
  term: string;
  formula: React.ReactNode;
  label: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="method-stat">
      <h3>{term}</h3>
      <p>{METRIC_DEFINITIONS[term]}</p>
      <Formula label={label}>{formula}</Formula>
      {children}
    </div>
  );
}

const V = ({ t }: { t: React.ReactNode }) => <><var>V</var><sub>{t}</sub></>;

export default function MethodologyPage() {
  return (
    <TextPage title="Methodology" updated={METHODOLOGY_UPDATED}>
      <JsonLd data={methodologyGraph(METHODOLOGY_UPDATED)} />
      <p className="guide-lead">
        How {SITE_NAME} turns daily prices into the growth chart and the statistics table: where
        the data comes from, the exact formulas, and what the results leave out. The
        calculations run on the site’s server, and the{' '}
        <a href={ANALYZER_URL}>code that performs them</a> is public.
      </p>

      <nav className="method-toc" aria-label="On this page">
        <a href="#how-it-works">In short</a>
        <a href="#prices">Prices</a>
        <a href="#portfolio">Portfolios</a>
        <a href="#currencies">Currencies</a>
        <a href="#statistics">Statistics</a>
        <a href="#risk-free-rate">Risk-free rate</a>
        <a href="#limitations">Known limitations</a>
      </nav>

      <h2 id="how-it-works">How the backtest works</h2>
      <div className="guide-grid">
        {METHODOLOGY.map(({ heading, text }) => (
          <div key={heading}>
            <h3>{heading}</h3>
            <p>{text}</p>
          </div>
        ))}
      </div>

      <h2 id="prices">Prices and adjustments</h2>
      <p>
        Daily closing prices come from Yahoo Finance, already adjusted for splits and dividends.
        For a split, every earlier price is divided by the split ratio, so a 4-for-1 split
        doesn’t look like a 75% fall. For a dividend, Yahoo multiplies every price before the
        ex-dividend date by one minus the dividend’s share of the previous close:
      </p>
      <Formula label="adjusted price at t equals price at t times the product, over later ex-dividend dates k, of one minus dividend k over the close before date k">
        <var>P̃</var><sub>t</sub> = <var>P</var><sub>t</sub> × ∏<sub>k</sub> (1 − <var>D</var><sub>k</sub> ÷ <var>C</var><sub>k</sub>)
      </Formula>
      <p>
        where the product runs over the ex-dividend dates after <var>t</var>,{' '}
        <var>D</var><sub>k</sub> is the dividend per share and <var>C</var><sub>k</sub> the
        close the day before. The adjusted series grows as if every dividend were reinvested at
        that close, so the returns shown are total returns. Fund fees are already deducted from
        a fund’s price, so they are included; taxes and trading costs are not.
      </p>
      <p>
        Each portfolio uses only the days on which at least one of its holdings traded. If a
        holding didn’t trade on a day the others did (a holiday on its exchange), its last price
        is carried forward. A portfolio starts on the first day all of its holdings have a price,
        so it can go back no further than its newest holding. Prices go back to 1985 at most,
        and one range can span up to 25 years.
      </p>
      <p>
        When a range ends today, the latest price can be an intraday price (checked again every
        few minutes) that changes until the market closes.
      </p>

      <h2 id="portfolio">Building the portfolio</h2>
      <p>
        A portfolio is a list of holdings with weights <var>w</var><sub>i</sub> that add up to
        100% (a ticker entered twice is counted once, with the weights combined). Its value
        starts at 100 on the first day. Without rebalancing (buy-and-hold), each holding grows
        with its own price and the weights drift:
      </p>
      <Formula label="V t equals 100 times the sum over holdings i of w i times P i t over P i 0">
        <V t="t" /> = 100 × ∑<sub>i</sub> <var>w</var><sub>i</sub> × <var>P̃</var><sub>i,t</sub> ÷ <var>P̃</var><sub>i,0</sub>
      </Formula>
      <p>
        With monthly, quarterly or annual rebalancing, the holdings are reset to the target
        weights at the close of the first trading day of each period (in the portfolio’s own
        calendar). On such a day <var>τ</var> the portfolio holds{' '}
        <var>h</var><sub>i</sub> = <var>w</var><sub>i</sub> × <V t="τ" /> ÷ <var>P̃</var><sub>i,τ</sub>{' '}
        units of each holding, and until the next rebalance:
      </p>
      <Formula label="V t equals the sum over holdings i of h i times P i t">
        <V t="t" /> = ∑<sub>i</sub> <var>h</var><sub>i</sub> × <var>P̃</var><sub>i,t</sub>
      </Formula>
      <p>
        Rebalancing is free, immediate and allows fractional units. When compared portfolios
        start on different dates, they are all clipped to the latest start by default, so their
        statistics cover the same period. If you turn that off, each covers its own period and
        their numbers are not directly comparable.
      </p>

      <h2 id="currencies">Currencies</h2>
      <p>
        Values are calculated in US dollars, then multiplied by Yahoo’s daily closing exchange
        rate <var>X</var><sub>t</sub>, the units of the chosen currency per dollar (a day without
        a rate uses the previous one):
      </p>
      <Formula label="V t in the chosen currency equals V t in US dollars times X t">
        <V t="t" /><sup>ccy</sup> = <V t="t" /><sup>USD</sup> × <var>X</var><sub>t</sub>
      </Formula>
      <p>
        The result is what a dollar investment would have been worth in that currency each day,
        including exchange-rate gains and losses. Holdings listed in another currency, such as
        London shares in pence or Tokyo shares in yen, are used at their quoted prices as if
        those were dollars; the site flags them as not converted.
      </p>

      <h2 id="statistics">Statistics and formulas</h2>
      <p>
        All statistics are computed from the daily values <V t="0" />, …, <V t="T" /> in the
        chosen currency. With <var>n</var> daily returns{' '}
        <var>r</var><sub>t</sub> = <V t="t" /> ÷ <V t="t−1" /> − 1, time is measured in
        calendar days rather than trading days, so stocks (about 252 trading days a year) and
        crypto (365) are treated alike:
      </p>
      <Formula label="Y equals calendar days from first to last date over 365.25">
        <var>Y</var> = calendar days from first to last date ÷ 365.25
      </Formula>
      <Formula label="N equals n over Y">
        <var>N</var> = <var>n</var> ÷ <var>Y</var>
      </Formula>
      <p>
        <var>Y</var> is the length in years and <var>N</var> the number of returns per year.
        The formulas follow the open-source QuantStats library apart from this calendar-time
        annualization. Statistics are rounded to 0.01 percentage point (two decimals for
        ratios) for display.
      </p>

      <div className="method-stats">
        <Stat term="Total Return" label="total return equals V T over V 0 minus 1"
          formula={<><V t="T" /> ÷ <V t="0" /> − 1</>} />
        <Stat term="Annualized Return" label="annualized return equals one plus total return, to the power one over Y, minus 1"
          formula={<>(1 + total return)<sup>1/<var>Y</var></sup> − 1</>}>
          <p>Shown only for periods of 358 days or more (about a year, allowing for weekends and holidays at either end); shorter periods show “—”.</p>
        </Stat>
        <Stat term="Volatility" label="volatility equals s of r times the square root of N"
          formula={<><var>s</var>(<var>r</var>) × √<var>N</var></>}>
          <p><var>s</var> is the sample standard deviation of the daily returns (dividing by <var>n</var> − 1).</p>
        </Stat>
        <Stat term="Sharpe Ratio" label="Sharpe ratio equals mean of e over s of e times the square root of N"
          formula={<>mean(<var>e</var>) ÷ <var>s</var>(<var>e</var>) × √<var>N</var></>}>
          <p>
            <var>e</var><sub>t</sub> = <var>r</var><sub>t</sub> − <var>r</var><sub>f</sub> are
            the daily excess returns over the <a href="#risk-free-rate">risk-free rate</a>.
          </p>
        </Stat>
        <Stat term="Sortino Ratio" label="Sortino ratio equals mean of e over the square root of the sum of min of e t and 0 squared over n, times the square root of N"
          formula={<>mean(<var>e</var>) ÷ √(∑<sub>t</sub> min(<var>e</var><sub>t</sub>, 0)² ÷ <var>n</var>) × √<var>N</var></>}>
          <p>The downside deviation counts every day, with days above the risk-free rate as zero. Shown as “—” when no day fell below it.</p>
        </Stat>
        <Stat term="Max Drawdown" label="max drawdown equals the minimum over t of G t over the larger of 1 and the highest G so far, minus 1"
          formula={<>min<sub>t</sub> <var>G</var><sub>t</sub> ÷ max(1, max<sub>s≤t</sub> <var>G</var><sub>s</sub>) − 1</>}>
          <p>
            <var>G</var><sub>t</sub> = <V t="t" /> ÷ <V t="0" /> is growth since the start, so a
            fall below the starting value counts from the start. It is measured on daily closes;
            the drawdown chart plots the same quantity day by day.
          </p>
        </Stat>
      </div>

      <h2 id="risk-free-rate">Risk-free rate</h2>
      <p>
        Sharpe and Sortino ratios measure return above what cash would have earned: the yield
        on 13-week US Treasury bills (Yahoo symbol ^IRX), averaged over each portfolio’s own
        period. If that series is unavailable, 5% a year is used instead. The annual rate{' '}
        <var>R</var><sub>f</sub> is turned into a daily one, and a rate of zero or below is
        treated as zero:
      </p>
      <Formula label="r f equals one plus R f, to the power one over N, minus 1">
        <var>r</var><sub>f</sub> = (1 + <var>R</var><sub>f</sub>)<sup>1/<var>N</var></sup> − 1
      </Formula>
      <p>The same US-dollar rate is used whatever currency the results are shown in.</p>

      <h2 id="limitations">Known limitations</h2>
      <p>{HYPOTHETICAL_NOTICE} In particular:</p>
      <ul className="method-limits">
        <li>
          <strong>Survivorship bias.</strong> Only securities that still have price history on
          Yahoo can be tested. Funds and companies that closed, merged or went bankrupt drop out,
          so what you can backtest leans toward survivors, and the presets are well-known funds
          picked with hindsight. Results can look better than investors choosing at the time
          would have done.
        </li>
        <li>
          <strong>No taxes or trading costs.</strong> Results ignore income and capital gains
          taxes, commissions, bid-ask spreads and market impact, including on every rebalance.
          Dividends are reinvested in full, before withholding tax, which for many investors
          outside the US takes 15–30% of US dividends.
        </li>
        <li>
          <strong>Quirks in Yahoo’s adjusted prices.</strong> Yahoo rewrites past adjusted prices
          after every new dividend or split, so results for the same past period can change
          slightly over time (the site re-downloads a history when it detects this). Dividends
          count as reinvested at the close before the ex-date, not when they are paid. Yahoo’s
          data can also contain errors, such as missing days, stale or spiking prices, or wrong
          split factors, more often for less-traded and non-US securities; the site does not
          correct them.
        </li>
        <li>
          <strong>Currencies.</strong> Holdings listed outside the US are not converted to
          dollars before the portfolio is built, and exchange rates are daily closes that are
          not taken at the same moment as each market’s close.
        </li>
        <li>
          <strong>The risk-free rate is approximate.</strong> ^IRX is quoted on a discount
          basis, slightly below the yield an investor actually earns; it is a US rate even for
          other currencies; and it is a simple average over the period.
        </li>
        <li>
          <strong>Daily closes only.</strong> Moves within a day are not seen, so drawdowns and
          volatility can understate what happened intraday.
        </li>
        <li>
          <strong>Short periods.</strong> Statistics over weeks or months are dominated by a few
          days and say little about long-run behavior; annualized return is not shown under
          about a year.
        </li>
      </ul>

      <h2 id="check">Check the numbers yourself</h2>
      <p>
        The CSV button under the results downloads the daily values and statistics for the
        current view, so you can recompute them in a spreadsheet. The{' '}
        <a href={ANALYZER_URL}>calculation code</a> is public, and if a number looks wrong,
        please <a href={ISSUES_URL}>open an issue on GitHub</a>.
      </p>
    </TextPage>
  );
}
