# Version History

## 2026-12-06

### New Features
- **Results After Inflation**: An "After inflation (US CPI)" checkbox next to the currency deflates every value by the US consumer price index (CPI-U, not seasonally adjusted), so the chart, returns, volatility, drawdown, rolling and calendar-year returns, correlations and key takeaways show the change in purchasing power. Sharpe and Sortino stay on returns before inflation, because the T-bill rate they subtract is before inflation too. USD only: picking another currency turns it off. The backend downloads the monthly series from FRED (no API key; cached for 12 hours, one download shared by concurrent requests, the last copy kept if FRED is down), places each month on its 15th and interpolates daily; days after the latest published month keep its value. The source lines name the BLS via FRED and the latest CPI month; shared links carry `i=1`; the CSV header records the adjustment; the methodology, privacy notice (the server now also contacts FRED, with nothing from your portfolios), terms, About page and FAQ say so
- **Rolling Returns**: A third chart view, Rolling, next to Growth and Drawdown, plots each portfolio's return over every 1-, 3-, 5- or 10-year window (annualized for windows over a year), one window ending on each day, with a 0% line. Only window lengths the data covers can be picked; the default is the longest up to 3 years. Under the chart, a table gives each portfolio's best and worst window (with its end date), median window and share of windows with a gain, and names each line in place of the legend. Computed in the browser from the loaded series; the methodology page gives the formula, the window rule, and why overlapping windows are not independent
- **Calendar-Year Returns**: A new card under the Key takeaways lists each portfolio's return in every calendar year, newest first, from the last close of the year before to the last close of the year. Years a portfolio starts or the range ends in are labelled with their dates ("from Jun 15", "to Dec 4"). With at least three full years, each portfolio's best and worst full years are tagged in the table and summed up in Best year and Worst year rows. Computed in the browser from the loaded series, like the Drawdown view; hidden until some portfolio covers a full calendar year. The CSV export adds the same returns (one row per portfolio and year, with the dates and whether the year is full), and the methodology page gives the formula and the partial-year rule
- **Correlation Matrix**: With two or more portfolios, a "Correlation of daily returns" card (beside the calendar-year returns on wide screens) shows the Pearson correlation of every pair's daily returns, on the dates both have a value, so a crypto portfolio's weekend lines up with a stock portfolio's Friday-to-Monday return. Each cell prints its value on a diverging fill (red −1, gray 0, blue +1, lightness-matched and capped so the text keeps 4.5:1 contrast) and gives the number of days and the period on hover; pairs with fewer than 20 common returns show "—". Computed in the browser; the CSV export adds the matrix, and the methodology page gives the formula and how to read it (currency effects, crashes, time zones)

### Trust
- **Accuracy and Legal Review**: Landing-page facts are corrected: VEA also holds small companies, the 2011 gold start is described accurately, IBIT launched with the first US spot bitcoin ETFs rather than first bringing bitcoin to brokerage accounts, the Bogleheads are named after John Bogle, and the All Weather page says it is not Bridgewater's fund. Max drawdown is defined on daily closes instead of as the "worst-case loss". The Privacy Policy gives the right date the AI analysis was removed (December 5, 2026), says the data server's own logs record request addresses, that the US hosting providers may process logs outside Switzerland and the EU, and who runs the site, and no longer says the site holds nothing that can be connected to a visitor (logs can contain IP addresses). The Terms add that investing can lose money and that the site is not affiliated with index providers or the people behind the named strategies. The LICENSE names the author and the year the project started (2026)
- **Fewer Contact Invitations**: The legal pages no longer ask visitors to send questions. The Terms drop their Contact section, the Privacy Policy's last section states who runs the site and where contact details are (Swiss data protection law asks for that), and the About page sends corrections to GitHub issues only

## 2026-12-05

### Trust
- **Source Notes**: The chart and the statistics table each end with the same line, built from the data shown: "Source: Yahoo Finance; Portfolio Playground calculations. Data as of December 4, 2026. Total return in EUR, dividends reinvested. Hypothetical backtest." The CSV export gets Source and Data as of rows; the page footer keeps only its short notice. The table footnote no longer repeats the currency or "Dividends reinvested"
- **Methodology Page**: New `/methodology` page with how prices are adjusted (Yahoo's split and dividend multipliers), how portfolios are built (buy-and-hold and rebalancing formulas, own trading calendar, start alignment), currency conversion, the exact formula for every statistic (calendar-time annualization, sample standard deviation, Sortino downside deviation, drawdown from the starting value), the risk-free rate, and known limitations (survivorship bias, no taxes or costs, dividend withholding, Yahoo adjusted-price quirks, unconverted foreign listings, approximate risk-free rate, daily closes, short periods). "How the backtest works" and "Portfolio statistics explained" moved there from the home page, which keeps a short summary linking to it; the header, footer, stats footnote, About and landing pages link to it, and it is in the sitemap with TechArticle structured data
- **About Page**: New `/about` page saying who builds the site, that it is free and independent (no ads or affiliate links), how the numbers are calculated, and how to report errors (GitHub issues) or follow changes (this file). The header and footer About links now open it instead of leaving the site; it has AboutPage structured data, and the Person data now lists GitHub, LinkedIn and X
- **Terms of Use and Privacy Policy**: New `/terms` and `/privacy` pages (in the sitemap, linked from the header and every footer) covering no investment advice, hypothetical results, third-party data, acceptable use, and exactly what the server and hosting logs record
- **Hypothetical-Results Disclosure**: The footer, the Key takeaways note, the methodology and the terms now say plainly that results are backtests calculated after the fact, not real trading, and leave out taxes and trading costs. The header's hover-only Disclaimer tooltip is removed: the visible notices sit beside the results and the Terms carry the full text
- **Key Takeaways Replace the AI Panel**: The in-browser LLM analysis (a ~900MB opt-in download that could misstate numbers) is replaced by a summary worded from the statistics themselves: highest return, best Sharpe, lowest volatility, smallest drawdown and the return/drawdown trade-off. It always matches the table, renders on the server, and drops the `@mlc-ai/web-llm` dependency
- **Accurate Licensing Claim**: The FAQ no longer calls the project open source (the code is public but all rights reserved)

### Performance
- **Faster Preset Clicks After a Cold Start**: Adding a preset (e.g. NASDAQ 100) while the background preset prefetch is still running now waits for that request instead of aborting it and sending a second one
- **Single-Flight Price Downloads**: Concurrent requests for the same symbol share one Yahoo download instead of each downloading the full history
- **Startup Cache Warm-Up**: The backend loads the preset symbols and the T-bill series in the background as soon as it starts (off with `WARM_CACHE=0`)
- **Wake-Up Notice**: A load that takes more than 4 seconds says the server is waking up, instead of looking stuck
- **Keep-Alive**: The GitHub Actions keep-alive (which GitHub had disabled after 60 days of inactivity) now pings `/health` every 10 minutes; an external uptime monitor is documented as the primary keep-alive

## 2026-11-20

### SEO
- **Landing Pages**: 13 indexable, server-rendered pages: 9 comparisons (`/compare/voo-vs-qqq`, `spy-vs-voo`, `voo-vs-gld`, …) and 4 classic allocations (`/portfolios/60-40`, `three-fund`, `all-weather`, `golden-butterfly`). Each page has its own title, description, canonical URL and social card, hand-written context, a summary sentence generated from the live statistics, and related links. Defined in `src/lib/landingPages.ts`
- **Crawlability**: `robots.txt`, `sitemap.xml`, a canonical URL for every page (share links point to `/`), and `noindex` on Vercel preview deployments
- **On-Page Content**: Keyword-bearing title, description and H1. A server-rendered guide covers how the backtest works, explains the statistics, and has an FAQ. Internal links point to the landing pages. The disclaimer, data source and "market data as of" date are now in the footer as visible text
- **Structured Data**: JSON-LD for WebSite, WebApplication, Person and FAQPage on the home page, and WebPage plus BreadcrumbList on landing pages
- **Social and Icons**: Per-page Open Graph images (`next/og`), shared Open Graph/Twitter defaults, an apple-touch icon, a web manifest, and titles for the chart SVGs
- **Headers**: HSTS, `nosniff` and Referrer-Policy; no `X-Powered-By`

## 2026-11-08

### New Features
- **Shareable Links**: The address bar mirrors the current view (portfolios, dates, currency, alignment, rebalancing) as a versioned, validated query string; a Share button copies it
- **CSV Export**: Downloads statistics and daily values for the current view, with the date window, currency and methodology in the header; cells are escaped against spreadsheet formula injection
- **Rebalancing**: None / Monthly / Quarterly / Annually, back to target weights on the first trading day of each period (no costs)
- **Drawdown View and Sortino Ratio**: Growth/Drawdown chart toggle (drawdown computed in the browser from the loaded series) and a Sortino column using the same risk-free rate and annualization as Sharpe
- **Align Start Dates**: When portfolios start trading on different dates, stats and chart are clipped to the latest common start by default; can be turned off
- **Currency Badges**: Holdings priced in a non-USD currency (e.g. JPY, GBp) are flagged as not converted
- **Date Range Shortcuts**: 1Y / 3Y / 5Y / 10Y / Max
- **Mobile Layout**: Statistics as per-portfolio cards and inactive presets behind a "+ Add" menu at narrow widths

### Performance
- **Server-Renderable Chart**: The first paint renders a downsampled (min/max-preserving) series with no entry animation; chart visible in ~0.44 s instead of 1.79 s, with no layout shift
- **Smaller Bundle**: First Load JS reduced from 193 kB to ~103 kB (lazy-loaded allocation popover, currency list bundled with the frontend)
- **Per-Symbol Price Cache**: The backend caches full per-symbol histories and slices ranges from them (refetching when Yahoo re-adjusts past prices); range shortcuts are served from cache in ~10–40 ms
- **Preset Prefetch**: After the page settles, one batched request loads the presets not shown, so adding one is instant; it skips Save-Data visitors and uses its own rate budget
- **Backend Wake-Up**: One background `/health` request per session starts waking a sleeping backend before the first interaction
- **Server-Rendered Default Portfolios**: The page prefetches the default portfolios on the server and regenerates hourly (ISR), so the first paint no longer waits on the backend
- **Faster Backend Cold Start**: Replaced QuantStats with equivalent pandas formulas, cutting import time from ~2.3s to ~0.9s and reducing memory use
- **Opt-In AI Model Download**: The ~900MB model now auto-loads only when it is already cached; first-time visitors opt in with one click, and the engine runs in a Web Worker
- Keep serving the last good page when an hourly regeneration fails, instead of caching a page without data
- Preconnect to the API origin
- Fetch the risk-free rate in the same Yahoo Finance request as prices
- Gzip API responses and cache past date ranges for longer

### Improvements
- **Accessibility**: All tooltips, the disclaimer and chip actions are keyboard- and touch-operable buttons; the custom portfolio dialog traps focus and returns it on close; the symbol search is an ARIA combobox; visible focus ring; reduced-motion support; axe reports no violations
- **Visual Refresh**: Higher-contrast series palette, quieter statistics table with signed values, calmer surfaces
- **Clearer States**: Guided empty state, stale results dimmed while reloading, errors with Retry, readable rate-limit messages
- **Methodology Footnote**: Shows the actual data window, currency, dividend reinvestment, rebalancing, calendar-time annualization and risk-free rate
- **Testing and CI**: Offline backend tests, frontend unit tests, and browser smoke tests against a mock backend, run in GitHub Actions together with type-checking, lint and a production build
- Annualized return is shown as "—" for ranges shorter than about a year
- Metadata: page title, description, Open Graph/Twitter card, theme color and app icon
- Removed dead code and simplified frontend components and backend services

### Bug Fixes
- Fix the last selected day being excluded from every range
- Fix very short ranges crashing the page or returning a server error; ranges under 2 trading days now return a clear message
- Fix one invalid ticker making every ticker in the request appear invalid
- Fix stats of a portfolio changing when it is compared with assets that trade on other days (e.g. crypto)
- Fix a portfolio added during a date or currency change being lost or shown for the wrong range
- Fix renaming a portfolio creating a duplicate, and silently overwriting a portfolio with the same name
- Fix the first keystroke wiping an already-selected ticker, and out-of-order symbol search results
- Fix the chart crashing for ranges of fewer than 3 trading days
- Fix shared links dropping custom portfolios whose name starts with "@"
- Normalize ticker case and avoid exposing internal error details
- Fix custom portfolio form keeping previous input after closing
- Fix AI analysis Retry doing nothing after a generation error

---

## 2026-02-22

### New Features
- **AI Portfolio Analysis**: Added client-side AI portfolio analysis using WebLLM
- **Multi-Portfolio AI Comparison**: Enhanced AI analysis with larger model and multi-portfolio comparison support
- **Simplified AI Workflow**: Streamlined AI analysis to single-click workflow
- **QuantStats Integration**: Refactored portfolio metrics to use QuantStats library

### Improvements
- Show compared portfolios in AI analysis result
- Update blog post link to project page URL

### Bug Fixes
- Fix tooltip text wrapping in Portfolio Statistics table

---

## 2026-02-20

### Improvements
- Add architecture diagram and update README documentation
- Clean up dead code, fix undefined CSS variable, and improve accessibility

---

## 2026-02-12

### Improvements
- Update featured.png screenshot
- Update site URLs from jianchao-li.github.io to jianchao.xyz

---

## 2026-02-11

### Improvements
- Replace inline first-load message with full-page loading overlay

---

## 2026-02-10

### New Features
- **Vibrant Gradient Accents**: Add vibrant gradient accents throughout the page

---

## 2026-02-09

### Improvements
- Widen custom portfolio modal and ticker column to fix symbol overlap
- Update About link to projects page
- Add star emoji to About link and remove "live" from loading message

### Bug Fixes
- Fix Portfolio Statistics table being cut off by equalizing chart/table flex ratio

---

## 2026-02-08

### New Features
- **Global Currency Support**: Added 40 currencies for broader global coverage
- **Dynamic Currency List**: Backend is now single source of truth for currencies
- **Inline Sparklines**: Added inline sparklines in stats table
- **Rate Limiting**: Added rate limiting to API endpoints using slowapi
- **Request Caching**: Added TTL cache for Yahoo Finance API calls
- **Keep-Alive Cron**: Added GitHub Actions cron to keep Render free tier alive

### Improvements
- Make currency list dynamic with backend as single source of truth
- Highlight chart curve on stats table row hover
- Show performance chart and stats table side by side
- Add subtle hover effect to stats table rows
- Batch stock price fetch in compare endpoint
- Pre-fetch risk-free rates and exchange rates in compare endpoint
- Make CORS origins configurable via ALLOWED_ORIGINS env var
- Improve portfolio builder UX: contextual weight errors, name reuse, and layout fixes
- Make custom portfolio name clickable to edit, red-on-hover delete button
- Group custom and preset chips with divider
- Rename custom button to "+ Custom Portfolio" and add "Presets:" label
- Show donut chart popover on hover for inactive preset chips
- Only load S&P 500, Developed and Emerging Markets by default
- Sort supported currencies alphabetically
- Add About and Source Code links
- Responsive stats table: abbreviated headers, right-aligned, tighter padding
- Disclose Sharpe ratio 5% fallback rate in tooltip
- Add buy-and-hold disclaimer to chart info tooltip
- Add disclaimers section
- Update README for deployment and cron documentation

### Bug Fixes
- Fix currency dropdown and Max Drawdown tooltip overflowing right edge
- Fix chart date alignment for portfolios with different date ranges
- Skip cross-column dropna in batch mode so newer tickers don't trim dates
- Fix S&P 500 ticker (VTI → VOO)
- Fix single-slice pie chart gap
- Fix ticker validation to catch symbols missing from yfinance results
- Validate invalid tickers and improve form error messages
- Add date input validation to prevent opaque 500 errors
- Fix blocking I/O in async FastAPI endpoints
- Fix chip sections layout: wrap presets to own row
- Tighten weight validation tolerance from 1% to 1e-9
- Handle network errors and non-JSON responses in fetchFromAPI
- Limit compare endpoint to 20 portfolios and 50 total assets
- Cancel in-flight requests on rapid date/currency changes

### Security
- Added rate limiting (20/min for analyze and compare endpoints)
- Added portfolio/asset count limits to prevent abuse

---

## 2026-02-07

### Initial Release

#### Core Features
- **FastAPI Backend + Next.js Frontend**: Initial scaffold with modern stack
- **Portfolio Analysis**: Analyze custom portfolios with multiple assets
- **Portfolio Comparison**: Compare multiple portfolios side-by-side
- **Preset Portfolios**: Diverse global preset portfolios including S&P 500, Developed Markets, Emerging Markets, Gold, Bitcoin, Volatility
- **Custom Portfolio Builder**: Create custom portfolios with symbol autocomplete
- **Multi-Currency Support**: Currency selector for multi-currency portfolio analysis
- **Real Risk-Free Rate**: Use historical daily T-bill rates for Sharpe ratio calculation

#### UI/UX Features
- **Interactive Chart**: Performance chart with date refresh, X-axis formatting, and tooltip styling
- **Chart-Table Correlation**: Bidirectional hover highlighting between chart and stats table
- **Portfolio Chips**: Color-coded portfolio chips matching chart curves
- **Info Tooltips**: Explanatory tooltips for portfolio statistics definitions
- **Loading States**: Lazy loading, skeletons, and loading overlay
- **Custom Currency Dropdown**: Redesigned with flags and search
- **Sticky Chart**: Chart container sticky for table hover interaction visibility
- **Symbol Autocomplete**: With error handling and light mint theme

#### Technical Improvements
- Use sample standard deviation (ddof=1) for volatility and Sharpe ratio
- Apply currency conversion after normalization for combined returns
- Batch API calls for better performance
- Refactor frontend to reduce duplication and improve maintainability
