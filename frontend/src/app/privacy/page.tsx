import TextPage, { textPageMetadata } from '@/components/TextPage';
import { AUTHOR, SITE_NAME } from '@/lib/site';

export const metadata = textPageMetadata(
  'Privacy Policy',
  `How ${SITE_NAME} handles information: no accounts, cookies, analytics or ads; what the server and hosting logs record, and why.`,
  '/privacy',
);

export default function PrivacyPage() {
  return (
    <TextPage title="Privacy Policy" updated="2026-12-06">
      <p className="guide-lead">
        {SITE_NAME} has no accounts, sets no cookies, and runs no analytics, advertising or
        tracking scripts. This page explains the small amount of information the site does
        handle, and why.
      </p>

      <h2>What you enter</h2>
      <p>
        The portfolios you build (names, ticker symbols and weights), the dates, currency and
        rebalancing you choose, and the text you type into the symbol search are sent to the
        site’s server so it can calculate results and find matching tickers. They are used to
        answer that request and are not saved to a database or linked to you. The server keeps
        recently downloaded market prices in memory so it can answer faster; that cache holds
        prices, not your portfolios.
      </p>

      <h2>Share links and downloads</h2>
      <p>
        The Share button writes your portfolios, dates and settings into the link itself, so
        anyone you give the link to can see them. The site does not keep a copy. CSV downloads
        are created in your browser.
      </p>

      <h2>Server logs and rate limits</h2>
      <p>
        Like most websites, the site runs on hosting providers whose servers automatically record
        technical details of each request: your IP address, browser type, the address requested
        (for symbol searches this includes the search text) and the time. The pages are hosted
        by <a href="https://vercel.com/legal/privacy-notice">Vercel</a> and the data server by{' '}
        <a href="https://render.com/privacy">Render</a>, whose network runs through Cloudflare.
        They keep these logs for limited periods under their own privacy policies, and as US
        companies may process them outside Switzerland and the EU. The data server’s own logs,
        also kept by Render, record each request’s address (including any search text) and may
        include your IP address; its error logs can also name the symbols of a request that
        failed. It counts requests per IP address, in memory only, for its rate limits. These
        records are used only to run, secure and fix the service.
      </p>

      <h2>Market data providers</h2>
      <p>
        Prices, exchange rates and interest rates are downloaded by the site’s server from Yahoo
        Finance. To do that, the server sends Yahoo the ticker symbols in your portfolios and the
        text you type into the symbol search, but nothing about you: your browser does not
        contact Yahoo, so your IP address is not sent to it.
      </p>
      <p>
        When results are shown after inflation, the server also downloads the US consumer price
        index from <a href="https://fred.stlouisfed.org/">FRED</a>, the Federal Reserve Bank of
        St. Louis’s data service. That download is the same for every visitor: it includes
        nothing from your portfolios and nothing about you.
      </p>

      <h2>Browser storage</h2>
      <p>
        The site stores one value in your browser’s session storage: the time it woke its data
        server during this visit, so it does not do it again. Session storage belongs to that tab
        and is normally cleared when you close it, though browsers may bring it back if you
        reopen the tab. Like any website, your browser may also keep copies of pages and files in
        its cache so they load faster.
      </p>
      <p>
        Until December 5, 2026 the site offered an optional AI analysis that downloaded a language
        model into your browser. If you used it, those model files and a small marker in local
        storage may still be there; clearing this site’s data in your browser settings removes
        them.
      </p>

      <h2>Sharing and selling</h2>
      <p>
        Information is not sold, rented or shared with anyone for advertising or profiling. It
        is only processed by the hosting providers above to run the site, or disclosed if the
        law requires it.
      </p>

      <h2>Children</h2>
      <p>The site is not directed at children under 13 and does not knowingly collect their information.</p>

      <h2>Your information</h2>
      <p>
        The site keeps no accounts or profiles. The logs above can contain your IP address, but
        they are kept and deleted by the hosting providers under their own policies. To remove
        what the site has stored in your browser, clear this site’s data in your browser
        settings.
      </p>

      <h2>Changes</h2>
      <p>
        If the way the site handles information changes (for example, adding analytics), this
        page will be updated first and the date at the top will change.
      </p>

      <h2>Contact</h2>
      <p>
        {SITE_NAME} is run by {AUTHOR.name}, based in Zurich, Switzerland. Questions about this
        policy can be sent to the author through{' '}
        <a href={AUTHOR.url}>{new URL(AUTHOR.url).host}</a>. See also the{' '}
        <a href="/terms">Terms of Use</a>.
      </p>
    </TextPage>
  );
}
