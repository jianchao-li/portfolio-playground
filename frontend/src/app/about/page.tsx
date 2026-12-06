import JsonLd, { aboutGraph } from '@/components/JsonLd';
import TextPage, { textPageMetadata } from '@/components/TextPage';
import { HYPOTHETICAL_NOTICE } from '@/lib/content';
import {
  AUTHOR, AUTHOR_PROFILES, CHANGELOG_URL, ISSUES_URL, SITE_NAME, SOURCE_URL,
} from '@/lib/site';

export const metadata = textPageMetadata(
  'About',
  `Who builds ${SITE_NAME}, how its numbers are calculated, where the data comes from, and how to report a problem. Free, independent, no ads.`,
  '/about',
);

const authorHost = new URL(AUTHOR.url).host;

export default function AboutPage() {
  return (
    <TextPage title={`About ${SITE_NAME}`}>
      <JsonLd data={aboutGraph()} />
      <p className="guide-lead">
        {SITE_NAME} is a free tool for seeing how portfolios of ETFs, stocks, gold and bitcoin
        would have performed in the past, and for comparing their returns, risk and drawdowns
        side by side. It launched in February 2026 and is built and maintained by{' '}
        {AUTHOR.name}.
      </p>

      <h2>Who builds it</h2>
      <p>
        {AUTHOR.name} is a research engineer based in Zurich who writes about low-cost index
        investing, AI and software engineering at <a href={AUTHOR.url} rel="author">{authorHost}</a>.
        {' '}{AUTHOR.name.split(' ')[0]} is not a professional investor or financial advisor, and
        nothing on this site is investment advice.
      </p>
      <p>
        Elsewhere:{' '}
        {AUTHOR_PROFILES.map(({ label, url }, i) => (
          <span key={url}>
            {i > 0 && ' · '}
            <a href={url} rel="me">{label}</a>
          </span>
        ))}
      </p>

      <h2>Independent and free</h2>
      <p>
        The site is free, needs no account, and has no advertising or affiliate links. It is not
        affiliated with or endorsed by any fund provider, index provider, exchange or data source. The funds in
        the presets and comparisons are common, widely held examples, not recommendations.
      </p>

      <h2>How the numbers are calculated</h2>
      <p>
        Prices are daily adjusted closes from Yahoo Finance, so splits are accounted for and
        dividends are reinvested. Results can be converted into 40 currencies with daily exchange
        rates, or shown after US inflation using the consumer price index (CPI-U) of the US
        Bureau of Labor Statistics, downloaded from FRED. Sharpe and Sortino ratios use the
        13-week US Treasury bill yield as the risk-free rate. The full method, including rebalancing and how returns are annualized,
        is set out in the <a href="/methodology">methodology</a>, with the exact formula for
        every statistic and the known limitations.
      </p>
      <p>{HYPOTHETICAL_NOTICE}</p>
      <p>
        The calculations are checked by automated tests, and the{' '}
        <a href={SOURCE_URL}>source code</a> is public, so you can see how the numbers are
        produced.
      </p>

      <h2>Corrections and changes</h2>
      <p>
        If a number looks wrong or something doesn’t work, please{' '}
        <a href={ISSUES_URL}>open an issue on GitHub</a> or get in touch through{' '}
        <a href={AUTHOR.url}>{authorHost}</a>. For past updates, see the site’s{' '}
        <a href={CHANGELOG_URL}>version history</a>.
      </p>

      <h2>The fine print</h2>
      <p>
        Using the site means accepting its <a href="/terms">Terms of Use</a>. The{' '}
        <a href="/privacy">Privacy Policy</a> explains what information it handles: no accounts,
        no cookies, no analytics.
      </p>
    </TextPage>
  );
}
