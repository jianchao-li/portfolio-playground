import TextPage, { textPageMetadata } from '@/components/TextPage';
import { HYPOTHETICAL_NOTICE } from '@/lib/content';
import { AUTHOR, SITE_NAME, SOURCE_URL } from '@/lib/site';

export const metadata = textPageMetadata(
  'Terms of Use',
  `The terms for using ${SITE_NAME}, a free educational portfolio backtesting tool: no investment advice, hypothetical results, third-party data and acceptable use.`,
  '/terms',
);

export default function TermsPage() {
  return (
    <TextPage title="Terms of Use" updated="2026-12-06">
      <p className="guide-lead">
        {SITE_NAME} is a free tool for learning how portfolios of funds, stocks and other assets
        would have performed in the past. By using it you agree to these terms. If you do not
        agree, please do not use the site.
      </p>

      <h2>Not investment advice</h2>
      <p>
        Everything on {SITE_NAME} is for informational and educational purposes only. Nothing on
        the site is investment, financial, tax or legal advice, a recommendation to buy, sell or
        hold any security or strategy, or an offer or solicitation of any kind. The site does not
        know your goals, finances or risk tolerance and does not tailor anything to them. Its
        author is not a financial advisor, and using the site does not
        create an advisory or any other professional relationship. Investing involves risk,
        including the loss of money you invest. Consult a qualified professional before making
        investment decisions.
      </p>

      <h2>Hypothetical results</h2>
      <p>{HYPOTHETICAL_NOTICE}</p>
      <p>
        Backtests apply the weights you choose to historical prices with the benefit of
        hindsight. Real investors would have faced trading costs, taxes, bid-ask spreads, cash
        flows and decisions made without knowing the outcome, so their results would differ. The
        statistics and summaries describe the selected period only and say nothing about what
        will happen next.
      </p>

      <h2>Market data</h2>
      <p>
        Prices, exchange rates, interest rates and consumer price indexes come from third-party
        sources, currently Yahoo Finance and FRED, and are provided as is. They may be inaccurate, delayed, incomplete or revised,
        and a fund’s history only goes back to its launch. Fund and index names and ticker
        symbols belong to their owners; {SITE_NAME} is not affiliated with or endorsed by any
        fund provider, index provider, exchange or data source, or by the people behind the named
        strategies it approximates, such as the All Weather or three-fund portfolio. Do not rely
        on the site as your only source of information.
      </p>

      <h2>Acceptable use</h2>
      <p>
        Use the site through its normal interface for your own personal, non-commercial purposes.
        Do not send automated or bulk requests, scrape or redistribute its data, try to get
        around its rate limits, or do anything that disrupts the service or other visitors.
        Requests above the rate limits are refused, and abusive traffic may be blocked.
      </p>

      <h2>Availability</h2>
      <p>
        The site is provided free of charge and may be slow, unavailable, changed or discontinued
        at any time without notice. Share links encode portfolios in the address itself and may
        stop working if the site changes.
      </p>

      <h2>No warranty</h2>
      <p>
        The site and everything on it are provided “as is” and “as available”, without
        warranties of any kind, express or implied, including accuracy, completeness, fitness for
        a particular purpose and non-infringement.
      </p>

      <h2>Limitation of liability</h2>
      <p>
        To the fullest extent permitted by law, the author is not liable for any direct,
        indirect, incidental, consequential or other losses or damages arising from using or
        being unable to use the site, or from relying on any information on it, including
        investment losses. Some jurisdictions do not allow certain limitations; in those, the
        limitations apply to the extent the law permits.
      </p>

      <h2>Intellectual property</h2>
      <p>
        The site’s design, text and code belong to {AUTHOR.name}. The{' '}
        <a href={SOURCE_URL}>source code</a> is public so it can be read and reviewed; that does
        not grant a license to reuse it (see the repository’s LICENSE file). You may share links
        to the site and quote individual results with a link back.
      </p>

      <h2>Changes</h2>
      <p>
        These terms may be updated from time to time. The date at the top shows the latest
        version, and continuing to use the site after a change means you accept it.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about these terms can be sent to the author through{' '}
        <a href={AUTHOR.url}>{new URL(AUTHOR.url).host}</a>. See also the{' '}
        <a href="/privacy">Privacy Policy</a>.
      </p>
    </TextPage>
  );
}
