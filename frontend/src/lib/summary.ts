/**
 * Data-driven summaries of results, in words: a one-paragraph comparison for
 * landing pages (so the server-rendered HTML states the actual result) and
 * the key takeaways shown under the statistics. Pure (no runtime imports), so
 * it can be unit-tested with plain Node.
 */
import type { PortfolioStats } from './api';

/** Percent with a typographic minus. */
const pct = (x: number, digits = 1) => `${(x * 100).toFixed(digits)}%`.replace(/^-/, '\u2212');

const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'long', year: 'numeric', timeZone: 'UTC',
  });

/** Summary sentences, or null when there is nothing meaningful to say. */
export function summarizeComparison(
  stats: PortfolioStats[], start: string, end: string
): string | null {
  if (stats.length < 2) return null;
  const period = `From ${longDate(start)} to ${longDate(end)}`;
  const sentences: string[] = [];

  const byGrowth = [...stats].sort((a, b) => b.total_return - a.total_return);
  const annualized = stats.every((s) => s.annualized_return != null);
  const growthText = (s: PortfolioStats) => (annualized
    ? `${pct(s.annualized_return as number)} a year (${pct(s.total_return, 0)} in total)`
    : `${pct(s.total_return)}`);
  const [best, ...rest] = byGrowth;
  sentences.push(
    `${period}, ${best.name} returned ${growthText(best)}, compared with ${rest
      .map((s) => `${growthText(s)} for ${s.name}`)
      .join(' and ')}.`
  );

  // Max drawdown is negative: list from shallowest to deepest
  const byDrawdown = [...stats].sort((a, b) => b.max_drawdown - a.max_drawdown);
  const falls = byDrawdown.map((s) => `${pct(-s.max_drawdown)} for ${s.name}`);
  sentences.push(
    `The worst peak-to-trough falls were ${falls.slice(0, -1).join(', ')} and ${falls[falls.length - 1]}.`
  );

  const sharpe = stats.filter((s) => s.sharpe_ratio != null);
  if (sharpe.length === stats.length) {
    const top = [...sharpe].sort((a, b) => (b.sharpe_ratio as number) - (a.sharpe_ratio as number))[0];
    sentences.push(
      `On a risk-adjusted basis, ${top.name} had the ${stats.length === 2 ? 'higher' : 'highest'} Sharpe ratio (${(top.sharpe_ratio as number).toFixed(2)}).`
    );
  }
  return sentences.join(' ');
}

/** One line of the results summary: an optional bold lead, then the fact. */
export interface Takeaway {
  label?: string;
  text: string;
}

/** Ratio with two decimals and a typographic minus. */
const num = (x: number) => x.toFixed(2).replace(/^-/, '\u2212');

/** "A", "A and B", "A, B and C". */
const joinNames = (names: string[]) =>
  names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

interface Lead {
  names: string[];
  value: number;
  shown: string;
}

/**
 * The portfolio(s) with the best value of a metric; ties at the displayed
 * precision share the lead. Null when fewer than two portfolios have a value,
 * or when they all tie (nothing to single out).
 */
function lead(
  stats: PortfolioStats[],
  value: (s: PortfolioStats) => number | null,
  show: (x: number) => string,
  higherIsBetter: boolean,
): Lead | null {
  const valued = stats.flatMap((s) => {
    const v = value(s);
    return v != null && Number.isFinite(v) ? [{ name: s.name, v }] : [];
  });
  if (valued.length < 2) return null;
  const best = valued.reduce((b, x) => ((higherIsBetter ? x.v > b.v : x.v < b.v) ? x : b));
  const shown = show(best.v);
  const names = valued.filter((x) => show(x.v) === shown).map((x) => x.name);
  return names.length === valued.length ? null : { names, value: best.v, shown };
}

const sameSingle = (a: Lead | null, b: Lead | null) =>
  a != null && b != null && a.names.length === 1 && b.names.length === 1 && a.names[0] === b.names[0];

/** Plain-language reading of one portfolio's statistics. */
function describeOne(s: PortfolioStats): Takeaway[] {
  const growth = s.annualized_return != null
    ? `${pct(s.annualized_return)} a year (${pct(s.total_return, 0)} in total)`
    : pct(s.total_return);
  const vol = s.volatility != null ? `, with ${pct(s.volatility)} volatility` : '';
  const fall = s.max_drawdown < 0
    ? `At its worst it was ${pct(-s.max_drawdown)} below its previous peak`
    : 'It never fell below a previous peak';
  const sharpe = s.sharpe_ratio != null ? `, and its Sharpe ratio was ${num(s.sharpe_ratio)}` : '';
  return [{ text: `${s.name} returned ${growth}${vol}.` }, { text: `${fall}${sharpe}.` }];
}

/**
 * Key facts from the statistics table, computed rather than generated, so
 * they always match the numbers shown: who returned most, who did best per
 * unit of risk, who was steadiest, and the trade-off between them.
 */
export function keyTakeaways(stats: PortfolioStats[]): Takeaway[] {
  if (stats.length === 0) return [];
  if (stats.length === 1) return describeOne(stats[0]);

  const points: Takeaway[] = [];
  const annualized = stats.every((s) => s.annualized_return != null);
  const ret = lead(stats, (s) => (annualized ? s.annualized_return : s.total_return), (x) => pct(x), true);
  if (ret) {
    points.push({
      label: 'Highest return',
      text: `${joinNames(ret.names)}, ${ret.shown}${annualized ? ' a year' : ' in total'}`,
    });
  }

  const sharpe = lead(stats, (s) => s.sharpe_ratio, num, true);
  if (sharpe) {
    points.push({
      label: 'Best risk-adjusted return',
      text: `${joinNames(sharpe.names)}, with a Sharpe ratio of ${sharpe.shown}`,
    });
  }

  const vol = lead(stats, (s) => s.volatility, (x) => pct(x), false);
  if (vol) {
    points.push({ label: 'Lowest volatility', text: `${joinNames(vol.names)}, ${vol.shown}` });
  }

  // Max drawdown is negative: the smallest fall is the highest value
  const fall = (x: number) => pct(-x);
  const shallow = lead(stats, (s) => s.max_drawdown, fall, true);
  const deep = lead(stats, (s) => s.max_drawdown, fall, false);
  if (shallow && deep) {
    points.push({
      label: 'Smallest drawdown',
      text: `${joinNames(shallow.names)}, falling ${shallow.shown} at worst, against ${deep.shown} for ${joinNames(deep.names)}`,
    });
  }

  if (ret && shallow && ret.names.length === 1 && shallow.names.length === 1 && !sameSingle(ret, shallow)) {
    const winner = stats.find((s) => s.name === ret.names[0]) as PortfolioStats;
    points.push({
      text: `The highest return came with a deeper fall: ${winner.name} dropped ${fall(winner.max_drawdown)} at its worst, against ${shallow.shown} for ${shallow.names[0]}.`,
    });
  } else if (sameSingle(ret, shallow) && sameSingle(ret, sharpe)) {
    points.push({
      text: `${ret?.names[0]} led on return, risk-adjusted return and drawdown over this period.`,
    });
  }
  return points;
}
