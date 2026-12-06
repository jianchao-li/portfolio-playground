// Browser smoke tests against a production build, with an offline mock backend.
//
// Covers the regressions fixed in cycle 1: the analyze-vs-refresh race,
// rename / name collision, editing a selected ticker, short date ranges,
// the empty state, and keyboard / ARIA basics.
//
// Prerequisite: a production build whose API URL points at the mock:
//   NEXT_PUBLIC_API_URL=http://127.0.0.1:8765 pnpm build
// (the mock is not running during the build, so the build also proves it
// survives a dead backend).
//
// Usage:  pnpm test:smoke
// Env:    CHROME_PATH   Chrome/Chromium binary (default: system Chrome)
//         SMOKE_API_PORT  mock backend port (default 8765; must match the build)
//         SMOKE_APP_PORT  port for `next start` (default 3100)
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { requestLog, startMockBackend } from './smoke-mock-backend.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const API_PORT = Number(process.env.SMOKE_API_PORT ?? 8765);
const APP_PORT = Number(process.env.SMOKE_APP_PORT ?? 3100);
const APP_URL = `http://127.0.0.1:${APP_PORT}/`;
const API_URL = `http://127.0.0.1:${API_PORT}`;
const TIME_LIMIT_MS = 60_000;

const DEFAULT_CHROME = {
  darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  linux: '/usr/bin/google-chrome',
  win32: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
}[process.platform];
const CHROME_PATH = process.env.CHROME_PATH ?? DEFAULT_CHROME;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (!existsSync(resolve(root, '.next/BUILD_ID'))) {
  console.error(`No production build found. Run: NEXT_PUBLIC_API_URL=${API_URL} pnpm build`);
  process.exit(1);
}
if (!CHROME_PATH || !existsSync(CHROME_PATH)) {
  console.error(`Chrome not found at "${CHROME_PATH}". Set CHROME_PATH.`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Servers
// ---------------------------------------------------------------------------

/** Fail fast if a port is taken (e.g. a stale server would serve an old build). */
const assertPortFree = (port) => new Promise((ok, fail) => {
  const probe = net.createServer().once('error', () => fail(new Error(`Port ${port} is already in use`)));
  probe.listen(port, '127.0.0.1', () => probe.close(ok));
});
try {
  await assertPortFree(API_PORT);
  await assertPortFree(APP_PORT);
} catch (err) {
  console.error(`${err.message}. Stop whatever is listening there, or set SMOKE_API_PORT / SMOKE_APP_PORT.`);
  process.exit(1);
}

const mock = await startMockBackend(API_PORT);
// Run Next's CLI with this Node directly, in its own process group, so the
// server it forks is stopped together with it.
const nextBin = createRequire(import.meta.url).resolve('next/dist/bin/next');
const next = spawn(process.execPath, [nextBin, 'start', '-p', String(APP_PORT), '-H', '127.0.0.1'], {
  cwd: root, detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NODE_ENV: 'production' },
});
const stopNext = () => {
  try { process.kill(-next.pid, 'SIGTERM'); } catch { next.kill(); }
};
let nextOutput = '';
next.stdout.on('data', (d) => { nextOutput += d; });
next.stderr.on('data', (d) => { nextOutput += d; });

let browser;
const cleanup = async () => {
  await browser?.close().catch(() => {});
  stopNext();
  mock.close();
};
const watchdog = setTimeout(async () => {
  console.error(`\nSmoke tests exceeded ${TIME_LIMIT_MS / 1000}s`);
  await cleanup();
  process.exit(1);
}, TIME_LIMIT_MS);

for (let i = 0; ; i++) {
  try {
    if ((await fetch(APP_URL)).ok) break;
  } catch { /* not up yet */ }
  if (i > 100 || next.exitCode !== null) {
    console.error(`next start did not come up:\n${nextOutput}`);
    await cleanup();
    process.exit(1);
  }
  await sleep(100);
}

// ---------------------------------------------------------------------------
// Browser helpers
// ---------------------------------------------------------------------------

browser = await puppeteer.launch({
  executablePath: CHROME_PATH,
  headless: true,
  args: process.platform === 'linux' ? ['--no-sandbox', '--disable-dev-shm-usage'] : [],
});
const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 1000 });

const consoleErrors = [];
const pageErrors = [];
const unexpectedResponses = [];
page.on('console', (m) => {
  // Failed requests are tracked via responses below (expected 400s are fine)
  if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) consoleErrors.push(m.text().split('\n')[0]);
});
page.on('pageerror', (e) => pageErrors.push(e.message));
page.on('response', (r) => {
  if (r.url().startsWith(API_URL) && r.status() >= 400 && r.status() !== 400) {
    unexpectedResponses.push(`${r.status()} ${r.url()}`);
  }
});

// Optional artificial latency for /analyze, to force the race condition, and
// a switch to make the idle preset prefetch fail (so clicks use /analyze)
let analyzeDelayMs = 0;
let blockPrefetch = false;
const browserRequests = []; // as sent by the page (incl. ones aborted before reaching the mock)
await page.setRequestInterception(true);
page.on('request', async (req) => {
  if (req.url().startsWith(API_URL)) browserRequests.push(new URL(req.url()).pathname);
  if (blockPrefetch && req.url().includes('/api/portfolio/prefetch')) {
    req.abort().catch(() => {});
    return;
  }
  if (analyzeDelayMs && req.url().includes('/api/portfolio/analyze') && req.method() === 'POST') {
    await sleep(analyzeDelayMs);
  }
  req.continue().catch(() => {});
});
// Capture CSV downloads (blob links) instead of saving files
await page.evaluateOnNewDocument(() => {
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function patchedClick() {
    if (this.download && this.href.startsWith('blob:')) {
      window.__downloads = window.__downloads ?? [];
      const entry = { name: this.download, text: null };
      window.__downloads.push(entry);
      fetch(this.href).then((r) => r.text()).then((t) => { entry.text = t; });
      return undefined;
    }
    return click.call(this);
  };
});

const rows = () => page.$$eval('.stats-row', (trs) => trs.map((tr) => ({
  name: tr.querySelector('.portfolio-name')?.textContent.trim(),
  total: tr.querySelector('td[data-label="Total return"]')?.textContent.trim(),
  annualized: tr.querySelector('td[data-label="Annualized"]')?.textContent.trim(),
})));
const names = async () => (await rows()).map((r) => r.name);
/** API calls made by the page (the idle preset prefetch has its own /prefetch path). */
const calls = (path) => requestLog.filter((r) => r.path === `/api/portfolio/${path}`);
const isPrefetch = (r) => r.path === '/api/portfolio/prefetch';
const footnote = () => page.$eval('.stats-footnote', (e) => e.textContent.replace(/\s+/g, ' '));
const removePreset = (name) => page.evaluate((n) => {
  const b = [...document.querySelectorAll('.portfolio-chips-right .portfolio-chip-unified.active')]
    .find((e) => e.textContent.includes(n));
  if (!b) throw new Error(`active preset "${n}" not found`);
  b.click();
}, name);
const waitIdle = async () => {
  await sleep(150);
  await page.waitForFunction(
    () => !document.querySelector('[aria-busy="true"], .results-progress'),
    { timeout: 15_000 },
  );
  await sleep(150);
};
const alerts = () => page.$$eval('[role="alert"]', (els) => els.map((e) => e.textContent.trim()));
const clickButton = (scope, text) => page.evaluate((scope, text) => {
  const b = [...document.querySelectorAll(`${scope} button`)].find((e) => e.textContent.trim() === text);
  if (!b) throw new Error(`button "${text}" not found in ${scope}`);
  b.click();
}, scope, text);
const setDate = (id, value) => page.evaluate((id, value) => {
  const el = document.getElementById(id);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}, id, value);
const setRange = async (start, end) => {
  await setDate('start-date', start);
  await setDate('end-date', end);
  await waitIdle();
};
const activeIs = (selector) => page.evaluate((s) => document.activeElement?.matches(s) ?? false, selector);
const tooltipOf = (selector) => page.$eval(selector, (b) => {
  const tip = document.getElementById(b.getAttribute('aria-describedby'));
  return tip && !tip.hidden;
});
/** Pick a symbol in the focused combobox using only the keyboard. */
const pickSymbolByKeyboard = async (query, symbol) => {
  await page.keyboard.type(query);
  await page.waitForFunction(
    (s) => [...document.querySelectorAll('[role="listbox"] [role="option"]')].some((o) => o.textContent.includes(s)),
    { timeout: 5_000 }, symbol,
  );
  const index = await page.$$eval('[role="listbox"] [role="option"]',
    (opts, s) => opts.findIndex((o) => o.querySelector('.symbol-ticker')?.textContent === s), symbol);
  for (let i = 0; i <= index; i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
};
const replaceText = async (selector, text) => {
  const el = await page.$(selector);
  await el.focus();
  await el.evaluate((e) => e.select());
  await page.keyboard.press('Backspace');
  if (text) await el.type(text);
};
const closeDialog = () => page.waitForFunction(() => !document.querySelector('[role="dialog"]'), { timeout: 10_000 });
/** Add a custom portfolio through the dialog, keyboard only after opening it. */
async function addCustom(name, query, symbol) {
  await page.focus('.add-custom-btn');
  await page.keyboard.press('Enter');
  await page.waitForSelector('[role="dialog"]');
  assert.ok(await activeIs('[role="dialog"] input'), 'dialog focuses its first field');
  await replaceText('[role="dialog"] .form-group input', name);
  await page.keyboard.press('Tab');
  assert.ok(await activeIs('[role="combobox"]'), 'Tab moves to the ticker combobox');
  await pickSymbolByKeyboard(query, symbol);
  await page.keyboard.press('Tab');
  await page.keyboard.type('1');
  await page.keyboard.press('Enter');
  await closeDialog();
  await waitIdle();
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

test('loads the default portfolios from the backend', async () => {
  await page.goto(APP_URL, { waitUntil: 'networkidle0' });
  await page.waitForSelector('.stats-row', { timeout: 15_000 });
  await waitIdle();
  assert.deepEqual(await names(), ['S&P 500', 'Developed Markets ex-US', 'Emerging Markets']);
  assert.ok(requestLog.some((r) => r.path === '/api/portfolio/compare'),
    `the page did not call the mock backend; build with NEXT_PUBLIC_API_URL=${API_URL}`);
});

test('key takeaways are worded from the statistics; About, methodology and policies are linked', async () => {
  const summary = await page.$eval('.summary-panel', (e) => e.textContent);
  assert.match(summary, /Highest return: /);
  assert.match(summary, /Hypothetical backtest/);
  const sources = await page.$$eval('.source-note', (ps) => ps.map((p) => p.textContent));
  assert.ok(await page.$('.results-card-chart .source-note'), 'a source line under the chart');
  assert.ok(await page.$('.results-card-table .source-note'), 'a source line under the table');
  assert.ok(sources.every((line) => line === sources[0]), 'every source line is the same');
  assert.match(sources[0], /^Source: Yahoo Finance; Portfolio Playground calculations\. Data as of \w+ \d{1,2}, \d{4}\. Total return in USD, dividends reinvested\. Hypothetical backtest\.$/);
  const footerLinks = await page.$$eval('.site-footer a', (as) => as.map((a) => a.getAttribute('href')));
  assert.ok(['/about', '/methodology', '/terms', '/privacy'].every((h) => footerLinks.includes(h)), `footer links: ${footerLinks}`);
  assert.equal(await page.$eval('.header-link-about', (a) => a.getAttribute('href')), '/about');
  assert.equal(await page.$eval('.header-link-methodology', (a) => a.getAttribute('href')), '/methodology');
  assert.equal(await page.$eval('.header-link-terms', (a) => a.getAttribute('href')), '/terms');
  assert.equal(await page.$eval('.header-link-privacy', (a) => a.getAttribute('href')), '/privacy');
  assert.equal(await page.$eval('.stats-footnote a', (a) => a.getAttribute('href')), '/methodology#statistics');
});

test('preset prefetch: one batched /prefetch after idle, then preset clicks skip the network', async () => {
  await page.waitForFunction(() => true);
  for (let i = 0; i < 60 && !requestLog.some(isPrefetch); i++) await sleep(100);
  const prefetches = requestLog.filter(isPrefetch);
  assert.equal(prefetches.length, 1, 'exactly one prefetch request');
  assert.deepEqual(prefetches[0].body.portfolios.map((p) => p.name).sort(),
    ['Bitcoin', 'Gold', 'NASDAQ 100', 'Volatility'], 'prefetches every preset not shown');
  await sleep(300); // let the response land
  const before = requestLog.length;
  await clickButton('.portfolio-chips-right', '+ Gold');
  await page.waitForFunction(() => [...document.querySelectorAll('.stats-row .portfolio-name')].some((e) => e.textContent.includes('Gold')));
  await waitIdle();
  assert.deepEqual(requestLog.slice(before).filter((r) => r.path !== '/health').map((r) => r.path), [], 'adding a prefetched preset makes no request');
  await removePreset('Gold');
  await waitIdle();
});

test('race: adding a preset while the range changes keeps it, on the new range', async () => {
  // A new query (and no prefetch) so the preset click goes through /analyze
  blockPrefetch = true;
  await clickButton('.range-presets', '5Y');
  await waitIdle();
  analyzeDelayMs = 1500;
  await clickButton('.portfolio-chips-right', '+ NASDAQ 100');
  await sleep(200);
  await clickButton('.range-presets', '1Y');
  await sleep(analyzeDelayMs + 300);
  await waitIdle();
  analyzeDelayMs = 0;

  const shown = await rows();
  assert.deepEqual(shown.map((r) => r.name), ['S&P 500', 'Developed Markets ex-US', 'Emerging Markets', 'NASDAQ 100']);
  // The stale single-portfolio analysis was folded into the range refresh
  assert.ok(browserRequests.includes('/api/portfolio/analyze'), 'the preset click used /analyze');
  const lastCompare = calls('compare').at(-1);
  assert.ok(lastCompare.body.portfolios.some((p) => p.name === 'NASDAQ 100'), 'refresh included the pending preset');
  const start = await page.$eval('#start-date', (e) => e.value);
  const end = await page.$eval('#end-date', (e) => e.value);
  const expected = await (await fetch(`${API_URL}/api/portfolio/compare`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      start_date: start, end_date: end, currency: 'USD',
      portfolios: [['S&P 500', 'VOO'], ['Developed Markets ex-US', 'VEA'], ['Emerging Markets', 'VWO'], ['NASDAQ 100', 'QQQ']]
        .map(([name, symbol]) => ({ name, assets: [{ symbol, weight: 1 }] })),
    }),
  })).json();
  for (const { stats } of expected.portfolios) {
    const row = shown.find((r) => r.name === stats.name);
    const pct = `${(stats.total_return * 100).toFixed(2)}%`;
    assert.equal(row.total.replace('\u2212', '-').replace('+', ''), pct, `${stats.name} shows the new range's total return`);
  }
});

test('short ranges: "—" under a year, 2 days render, 1 day gives a clean error', async () => {
  await setRange('2025-06-02', '2025-09-01');
  const underYear = await rows();
  assert.ok(underYear.length > 0 && underYear.every((r) => r.annualized === '—'), 'annualized return shows "—"');

  await setRange('2024-03-04', '2024-03-05');
  assert.equal((await rows()).length, 4, '2-day range still renders every row');
  assert.ok(await page.$('.recharts-line-curve'), 'chart renders for 2 days');

  await setDate('start-date', '2024-03-01');
  await setDate('end-date', '2024-03-02');
  await waitIdle();
  assert.ok((await alerts()).some((t) => t.includes('Not enough trading days')), 'clean error for 1 trading day');
  assert.deepEqual(pageErrors, [], 'no uncaught errors');

  await clickButton('.range-presets', '3Y');
  await waitIdle();
  assert.equal((await rows()).length, 4);
});

test('rebalance: the select changes the request, footnote and share link', async () => {
  const before = calls('compare').length;
  await page.select('#rebalance', 'monthly');
  await waitIdle();
  const sent = calls('compare').slice(before);
  assert.ok(sent.length > 0 && sent.at(-1).body.rebalance === 'monthly', 'refresh sent rebalance=monthly');
  assert.match(await footnote(), /Rebalanced monthly/);
  await page.waitForFunction(() => window.location.search.includes('r=monthly'), { timeout: 2_000 })
    .catch(() => assert.fail(`share link lacks r=monthly: ${page.url()}`));
  await page.select('#rebalance', 'none');
  await waitIdle();
  assert.equal(calls('compare').at(-1).body.rebalance, 'none');
  assert.match(await footnote(), /Buy-and-hold/);
});

test('align start dates: shown when starts differ, on by default, toggling re-queries', async () => {
  assert.equal(await page.$('.align-control input'), null, 'no align control while starts match');
  await clickButton('.portfolio-chips-right', '+ Bitcoin'); // IBIT starts trading later
  await waitIdle();
  await page.waitForSelector('.align-control input', { timeout: 5_000 });
  assert.ok(await page.$eval('.align-control input', (e) => e.checked), 'aligned by default');
  assert.match(await footnote(), /aligned to Jan 11, 2024/);
  const before = calls('compare').length;
  await page.click('.align-control input');
  await waitIdle();
  assert.equal(calls('compare').slice(before).at(-1)?.body.align_start, false, 'unchecking re-queries unaligned');
  assert.doesNotMatch(await footnote(), /aligned to/);
  await page.click('.align-control input');
  await waitIdle();
  assert.match(await footnote(), /aligned to Jan 11, 2024/);
  await removePreset('Bitcoin');
  await waitIdle();
  assert.equal(await page.$('.align-control input'), null, 'align control hides again');
  assert.doesNotMatch(await footnote(), /aligned to/, 'removing the late starter drops the alignment');
});

test('drawdown view: deepest drawdown per portfolio equals the table\'s Max DD', async () => {
  await clickButton('.chart-view-toggle', 'Drawdown');
  await page.waitForSelector('[data-testid="drawdown-summary"]', { timeout: 5_000 });
  const deepest = JSON.parse(await page.$eval('[data-testid="drawdown-summary"]', (e) => e.dataset.deepest));
  const table = await page.$$eval('.stats-row', (trs) => Object.fromEntries(trs.map((tr) => [
    tr.querySelector('.portfolio-name').textContent.trim(),
    tr.querySelector('td[data-label="Max drawdown"]').textContent.trim(),
  ])));
  for (const [name, text] of Object.entries(table)) {
    const shown = parseFloat(text.replace('\u2212', '-')) / 100;
    assert.ok(Math.abs(deepest[name] - shown) < 0.0001, `${name}: chart ${deepest[name]} vs table ${shown}`);
  }
  await clickButton('.chart-view-toggle', 'Growth');
  await page.waitForSelector('.recharts-line-curve');
});

test('calendar-year returns: full and partial years, best and worst, rows link up to the total return', async () => {
  const percent = (text) => parseFloat(text.replace('\u2212', '-')) / 100;
  const card = () => page.evaluate(() => {
    const table = document.querySelector('.calendar-years-table');
    if (!table) return null;
    const cells = (tr) => [...tr.querySelectorAll('td')].map((td) => td.firstChild.textContent);
    return {
      names: [...table.querySelectorAll('thead th')].slice(1).map((th) => th.textContent.trim()),
      years: [...table.querySelectorAll('tbody tr')].map((tr) => ({
        label: tr.querySelector('th').textContent.trim(),
        cells: cells(tr),
      })),
      extremes: [...table.querySelectorAll('tfoot tr')].map((tr) => cells(tr)),
      tags: table.querySelectorAll('.calendar-years-tag').length,
      link: document.querySelector('.calendar-years .stats-footnote a')?.getAttribute('href'),
    };
  });

  // From the last trading day of 2016 to the end of 2021: five full years
  await setRange('2016-12-30', '2021-12-31');
  await page.waitForSelector('.calendar-years-table', { timeout: 5_000 });
  const full = await card();
  assert.deepEqual(full.years.map((y) => y.label), ['2021', '2020', '2019', '2018', '2017']);
  assert.equal(full.extremes.length, 2, 'best and worst rows');
  assert.equal(full.tags, 2 * full.names.length, 'a best and a worst tag per portfolio');
  assert.equal(full.link, '/methodology#calendar-years');
  const totals = Object.fromEntries((await rows()).map((r) => [r.name, percent(r.total)]));
  full.names.forEach((name, i) => {
    const product = full.years.reduce((acc, y) => acc * (1 + percent(y.cells[i])), 1);
    assert.ok(Math.abs(product - 1 - totals[name]) < 0.002, `${name}: years compound to ${product - 1}, total ${totals[name]}`);
    const values = full.years.map((y) => percent(y.cells[i]));
    assert.equal(percent(full.extremes[0][i]), Math.max(...values), `${name}: best year`);
    assert.equal(percent(full.extremes[1][i]), Math.min(...values), `${name}: worst year`);
  });

  // Starting and ending mid-year: the first and last rows are partial and dated
  await setRange('2017-06-15', '2021-06-30');
  const partial = await card();
  assert.deepEqual(partial.years.map((y) => y.label), ['2021to Jun 30', '2020', '2019', '2018', '2017from Jun 15']);

  // Within a single year there is no full year, so no card (end first: the
  // start must stay before the end)
  await setDate('end-date', '2025-09-30');
  await setRange('2025-02-03', '2025-09-30');
  assert.equal(await card(), null);

  await clickButton('.range-presets', '3Y');
  await waitIdle();
});

test('CSV export: downloads the current view with every portfolio', async () => {
  await page.click('.csv-btn');
  await page.waitForFunction(() => window.__downloads?.[0]?.text != null, { timeout: 5_000 });
  const [file] = await page.evaluate(() => window.__downloads);
  assert.match(file.name, /\.csv$/);
  for (const name of await names()) assert.ok(file.text.includes(name), `CSV includes ${name}`);
  assert.ok(file.text.split('\n').length > 50, 'CSV includes daily values');
});

test('correlation matrix: symmetric, 1 on the diagonal, matches the CSV\'s daily values', async () => {
  const matrix = await page.evaluate(() => {
    const table = document.querySelector('.correlation-table');
    if (!table) return null;
    return {
      names: [...table.querySelectorAll('thead th')].slice(1).map((th) => th.textContent.trim()),
      cells: [...table.querySelectorAll('tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent)),
      link: document.querySelector('.correlation .stats-footnote a')?.getAttribute('href'),
    };
  });
  assert.ok(matrix, 'correlation card shown for several portfolios');
  assert.deepEqual(matrix.names, await names());
  assert.equal(matrix.link, '/methodology#correlation');
  const value = (text) => parseFloat(text.replace('\u2212', '-'));
  matrix.cells.forEach((row, i) => row.forEach((text, j) => {
    if (i === j) assert.equal(text, '1.00');
    else {
      assert.equal(text, matrix.cells[j][i], `symmetric at ${i},${j}`);
      assert.ok(Math.abs(value(text)) <= 1, `in range: ${text}`);
    }
  }));

  // Recompute the first pair from the daily values in the CSV export above
  const [file] = await page.evaluate(() => window.__downloads);
  assert.match(file.text, /\r\nCorrelation of daily returns \(Pearson/);
  const lines = file.text.split('\r\n');
  const start = lines.findIndex((l) => l.startsWith('Date,')) + 1;
  const daily = lines.slice(start).filter(Boolean).map((l) => l.split(','));
  const both = daily.filter((r) => r[1] !== '' && r[2] !== '').map((r) => [Number(r[1]), Number(r[2])]);
  const ret = (k) => both.slice(1).map((r, t) => r[k] / both[t][k] - 1);
  const [x, y] = [ret(0), ret(1)];
  const mean = (v) => v.reduce((s, e) => s + e, 0) / v.length;
  const [mx, my] = [mean(x), mean(y)];
  const sxy = x.reduce((s, e, t) => s + (e - mx) * (y[t] - my), 0);
  const sxx = x.reduce((s, e) => s + (e - mx) ** 2, 0);
  const syy = y.reduce((s, e) => s + (e - my) ** 2, 0);
  const rho = sxy / Math.sqrt(sxx * syy);
  assert.ok(Math.abs(rho - value(matrix.cells[0][1])) <= 0.005 + 1e-9, `card ${matrix.cells[0][1]} vs recomputed ${rho}`);
});

test('rolling view: windows the data covers, 1-year summary matches the CSV\'s daily values', async () => {
  // Five years of data: 1- and 3-year windows, not 5 or 10
  await setRange('2016-12-30', '2021-12-31');
  await clickButton('.chart-view-toggle', 'Rolling');
  await page.waitForSelector('[data-testid="rolling-summary"]', { timeout: 5_000 });
  const windowButtons = () => page.$$eval('.rolling-controls button', (bs) => bs.map((b) => ({
    label: b.textContent, disabled: b.disabled, pressed: b.getAttribute('aria-pressed') === 'true',
  })));
  assert.deepEqual(await windowButtons(), [
    { label: '1Y', disabled: false, pressed: false },
    { label: '3Y', disabled: false, pressed: true },
    { label: '5Y', disabled: true, pressed: false },
    { label: '10Y', disabled: true, pressed: false },
  ]);
  assert.equal(await page.$('.chart-legend'), null, 'the summary table stands in for the legend');
  await clickButton('.rolling-controls', '1Y');
  await page.waitForFunction(() => document.querySelector('[data-testid="rolling-summary"] caption')?.textContent === '1-year rolling returns');
  const shown = await page.$eval('[data-testid="rolling-summary"] tbody tr', (tr) => {
    const cells = [...tr.querySelectorAll('td')];
    return {
      name: tr.querySelector('th').textContent.trim(),
      best: cells[0].firstChild.textContent,
      worst: cells[1].firstChild.textContent,
      median: cells[2].textContent,
      positive: cells[3].firstChild.textContent,
      count: cells[3].lastChild.textContent,
    };
  });

  // Recompute from the daily values in a CSV of this view
  const before = await page.evaluate(() => window.__downloads?.length ?? 0);
  await page.click('.csv-btn');
  await page.waitForFunction((n) => window.__downloads?.[n]?.text != null, { timeout: 5_000 }, before);
  const file = await page.evaluate((n) => window.__downloads[n], before);
  const lines = file.text.split('\r\n');
  const header = lines.findIndex((l) => l.startsWith('Date,'));
  assert.equal(lines[header].split(',')[1], shown.name);
  const daily = lines.slice(header + 1).filter(Boolean).map((l) => l.split(','))
    .filter((r) => r[1] !== '').map((r) => [r[0], Number(r[1])]);
  const leap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const yearBefore = (d) => {
    const y = Number(d.slice(0, 4)) - 1;
    return `${y}-${d.slice(5) === '02-29' && !leap(y) ? '02-28' : d.slice(5)}`;
  };
  const windows = [];
  for (const [date, value] of daily) {
    const base = daily.filter(([d]) => d <= yearBefore(date)).at(-1);
    if (base) windows.push(value / base[1] - 1);
  }
  const sorted = [...windows].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  const pct = (text) => parseFloat(text.replace('\u2212', '-')) / 100;
  const close = (text, v) => Math.abs(pct(text) - v) <= 0.00005 + 1e-12;
  assert.ok(close(shown.best, sorted.at(-1)), `best ${shown.best} vs ${sorted.at(-1)}`);
  assert.ok(close(shown.worst, sorted[0]), `worst ${shown.worst} vs ${sorted[0]}`);
  assert.ok(close(shown.median, median), `median ${shown.median} vs ${median}`);
  assert.equal(shown.count, `of ${windows.length.toLocaleString('en-US')}`);
  assert.equal(shown.positive, `${Math.round((windows.filter((v) => v > 0).length / windows.length) * 100)}%`);

  await clickButton('.chart-view-toggle', 'Growth');
  await page.waitForSelector('.recharts-line-curve');
  await clickButton('.range-presets', '3Y');
  await waitIdle();
});

test('after inflation: re-queries, says so in every source line and the link; USD only', async () => {
  const percent = (text) => parseFloat(text.replace('\u2212', '-')) / 100;
  const nominal = Object.fromEntries((await rows()).map((r) => [r.name, percent(r.total)]));
  const before = calls('compare').length;
  await page.click('.inflation-toggle input');
  await waitIdle();
  assert.equal(calls('compare').slice(before).at(-1)?.body.inflation_adjusted, true, 'refresh asked for real values');
  const sources = await page.$$eval('.source-note', (ps) => ps.map((p) => p.textContent));
  assert.ok(sources.length >= 2);
  for (const line of sources) {
    assert.match(line, /^Source: Yahoo Finance; US Bureau of Labor Statistics via FRED; Portfolio Playground calculations\. /);
    assert.match(line, /Total return in USD after inflation \(US CPI through October 2026\), dividends reinvested\./);
  }
  assert.match(await footnote(), /After US inflation \(CPI\)/);
  assert.match(await footnote(), /Sharpe and Sortino use nominal returns and the average/);
  // The mock's CPI rises 3% a year: every total return is lower after inflation
  for (const r of await rows()) assert.ok(percent(r.total) < nominal[r.name], `${r.name}: ${r.total} vs nominal ${nominal[r.name]}`);
  await page.waitForFunction(() => new URLSearchParams(window.location.search).get('i') === '1', { timeout: 2_000 })
    .catch(() => assert.fail(`share link lacks i=1: ${page.url()}`));

  // Another currency turns it off (US CPI deflates dollar values only)
  await page.click('.currency-trigger');
  await page.waitForSelector('.currency-option');
  await page.evaluate(() => [...document.querySelectorAll('.currency-option')]
    .find((o) => o.querySelector('.currency-option-code')?.textContent === 'EUR').click());
  await waitIdle();
  assert.deepEqual(await page.$eval('.inflation-toggle input', (i) => [i.checked, i.disabled]), [false, true]);
  assert.match(await page.$eval('.inflation-toggle', (l) => l.textContent), /USD only/);
  assert.equal(calls('compare').at(-1).body.inflation_adjusted, false);
  assert.match(await page.$eval('.source-note', (p) => p.textContent), /Total return in EUR, dividends/);

  await page.click('.currency-trigger');
  await page.waitForSelector('.currency-option');
  await page.evaluate(() => [...document.querySelectorAll('.currency-option')]
    .find((o) => o.querySelector('.currency-option-code')?.textContent === 'USD').click());
  await waitIdle();
  assert.deepEqual(await page.$eval('.inflation-toggle input', (i) => [i.checked, i.disabled]), [false, false]);
  await page.waitForFunction(() => !new URLSearchParams(window.location.search).has('i'), { timeout: 2_000 })
    .catch(() => assert.fail(`i= left in the link: ${page.url()}`));
});

test('custom portfolios: ticker edit, name collision, rename in place, Esc + focus return', async () => {
  await addCustom('Mine', 'VT', 'VTI');
  assert.ok(await activeIs('.add-custom-btn'), 'focus returns to "+ Custom Portfolio"');
  await addCustom('Other', 'MS', 'MSFT');
  const before = await names();
  assert.deepEqual(before.slice(-2), ['Mine', 'Other']);

  // Esc closes the edit dialog and returns focus to the chip
  await page.evaluate(() => [...document.querySelectorAll('.chip-name')].find((b) => b.textContent === 'Mine').focus());
  await page.keyboard.press('Enter');
  await page.waitForSelector('[role="dialog"]');
  await page.keyboard.press('Escape');
  await closeDialog();
  assert.ok(await page.evaluate(() => document.activeElement?.textContent === 'Mine'), 'focus returns to the chip');

  // Typing into an already-selected ticker must not wipe it
  await page.keyboard.press('Enter');
  await page.waitForSelector('[role="dialog"]');
  await page.focus('[role="dialog"] [role="combobox"]');
  await page.keyboard.press('End');
  await page.keyboard.type('X');
  await sleep(400);
  assert.equal(await page.$eval('[role="dialog"] [role="combobox"]', (e) => e.value), 'VTIX');
  // Esc closes only the suggestion list, not the dialog
  await page.keyboard.press('Escape');
  assert.ok(await page.$('[role="dialog"]'), 'Esc in the combobox keeps the dialog open');
  await replaceText('[role="dialog"] [role="combobox"]', '');
  await pickSymbolByKeyboard('VT', 'VTI');

  // Colliding name is rejected inline
  await replaceText('[role="dialog"] .form-group input', 'Other');
  await page.click('[role="dialog"] .submit-btn');
  await page.waitForFunction(() => document.querySelector('[role="dialog"] [role="alert"]'));
  assert.match(await page.$eval('[role="dialog"] [role="alert"]', (e) => e.textContent), /already exists/);
  assert.deepEqual(await names(), before);

  // Real rename replaces the original in place
  await replaceText('[role="dialog"] .form-group input', 'Renamed');
  await page.click('[role="dialog"] .submit-btn');
  await closeDialog();
  await waitIdle();
  const after = await names();
  assert.deepEqual(after, before.map((n) => (n === 'Mine' ? 'Renamed' : n)));

  // A non-USD holding is flagged as not converted
  await addCustom('Japan', '72', '7203.T');
  assert.match(await footnote(), /JPY/);
});

test('keyboard and ARIA basics: tooltips, labelled focus stops with a visible indicator', async () => {
  await page.focus('.stats-table .info-icon');
  assert.ok(await tooltipOf('.stats-table .info-icon'), 'tooltip opens on focus');
  await page.keyboard.press('Escape');
  assert.ok(!(await tooltipOf('.stats-table .info-icon')), 'Esc closes the tooltip');

  await page.evaluate(() => document.activeElement?.blur());
  await page.focus('.stats-table .info-icon');
  assert.ok(await tooltipOf('.stats-table .info-icon'), 'tooltip reopens on focus');
  await page.keyboard.press('Tab');
  assert.ok(!(await tooltipOf('.stats-table .info-icon')), 'tooltip closes on blur');
  assert.equal(await page.$('.disclaimer-link'), null, 'no header disclaimer tooltip');

  // Every Tab stop from the top has an accessible name and a focus indicator
  await page.evaluate(() => document.activeElement?.blur());
  const problems = [];
  let visited = 0;
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab');
    const inspect = () => page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const labelled = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')
        || (el.id && document.querySelector(`label[for="${el.id}"]`)) || el.textContent.trim();
      const cs = getComputedStyle(el);
      // A date input's calendar button is a separate Tab stop inside the
      // input; Chrome draws its own focus ring there (host is not :focus)
      const pickerButton = el.type === 'date' && !el.matches(':focus');
      const indicator = pickerButton || cs.outlineStyle !== 'none' || cs.boxShadow !== 'none';
      return { tag: el.tagName, id: el.id, text: el.textContent.trim().slice(0, 30), labelled: Boolean(labelled), indicator };
    });
    let stop = await inspect();
    // Box-shadow focus styles transition in; re-check once they've settled
    if (stop && !stop.indicator) { await sleep(250); stop = await inspect(); }
    if (!stop) break;
    visited++;
    if (!stop.labelled || !stop.indicator) problems.push(stop);
  }
  assert.ok(visited >= 20, `expected at least 20 Tab stops, reached ${visited}`);
  assert.deepEqual(problems, [], 'unlabelled focus stops or stops without a focus indicator');
});

test('empty state appears when every portfolio is removed, and a preset can be added from it', async () => {
  for (let i = 0; i < 10 && (await rows()).length > 0; i++) {
    await page.evaluate(() => {
      const custom = document.querySelector('.chip-remove');
      const preset = document.querySelector('.portfolio-chips-right .portfolio-chip-unified.active');
      (custom ?? preset)?.click();
    });
    await sleep(100);
  }
  await page.waitForSelector('.empty-state', { timeout: 5_000 });
  assert.match(await page.$eval('.empty-state h2', (e) => e.textContent), /No portfolios/);
  await clickButton('.empty-state', '+ S&P 500');
  await page.waitForSelector('.stats-row', { timeout: 10_000 });
  await waitIdle();
  assert.deepEqual(await names(), ['S&P 500']);
});

test('no console errors, uncaught errors or unexpected API failures', async () => {
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(consoleErrors, []);
  assert.deepEqual(unexpectedResponses, []);
});

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------

const started = Date.now();
let failed = 0;
for (const { name, fn } of tests) {
  const t0 = Date.now();
  try {
    await fn();
    console.log(`ok   ${name} (${Date.now() - t0} ms)`);
  } catch (err) {
    failed++;
    console.log(`FAIL ${name} (${Date.now() - t0} ms)\n     ${String(err.message).split('\n').join('\n     ')}`);
    const shot = resolve(process.env.SMOKE_ARTIFACTS ?? tmpdir(), `smoke-failure-${failed}.png`);
    await page.screenshot({ path: shot }).then(() => console.log(`     screenshot: ${shot}`), () => {});
  }
}
console.log(`\n${tests.length - failed}/${tests.length} passed in ${((Date.now() - started) / 1000).toFixed(1)}s`);
clearTimeout(watchdog);
await cleanup();
process.exit(failed ? 1 : 0);
