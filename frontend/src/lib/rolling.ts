/**
 * Rolling returns, computed client-side from the daily performance series the
 * backend already returns (like the Drawdown view). Pure (no runtime imports),
 * so it can be unit-tested with plain Node.
 */

/** Window lengths offered, in years. */
export const ROLLING_WINDOWS = [1, 3, 5, 10] as const;
export type RollingWindow = (typeof ROLLING_WINDOWS)[number];

/** A window is offered once some portfolio has at least this many (about a month of trading days). */
export const MIN_ROLLING_POINTS = 20;

export interface RollingPoint {
  /** Last day of the window (YYYY-MM-DD). */
  date: string;
  /** Base close: the last date on or before the same day `years` earlier. */
  start: string;
  /** Annualized return over the window (0.1 = 10% a year); for 1 year, the plain return. */
  value: number;
}

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** The same calendar day `years` earlier; February 29 becomes February 28 in a non-leap year. */
export function yearsBefore(date: string, years: number): string {
  const year = Number(date.slice(0, 4)) - years;
  const monthDay = date.slice(5) === '02-29' && !isLeap(year) ? '02-28' : date.slice(5);
  return `${String(year).padStart(4, '0')}-${monthDay}`;
}

/**
 * Return over every `years`-year window, one per day: from the last value on
 * or before the same day `years` earlier, to that day, annualized over the
 * window's nominal length: (V_end ÷ V_start)^(1/years) − 1. Days less than
 * `years` after the series starts have no full window and are left out.
 */
export function rollingReturns(dates: readonly string[], values: readonly number[], years: number): RollingPoint[] {
  const n = Math.min(dates.length, values.length);
  const points: RollingPoint[] = [];
  let s = -1; // last index on or before the current window's start day
  for (let i = 0; i < n; i++) {
    const startDay = yearsBefore(dates[i], years);
    while (s + 1 < i && dates[s + 1] <= startDay) s++;
    if (s < 0) continue;
    points.push({ date: dates[i], start: dates[s], value: (values[i] / values[s]) ** (1 / years) - 1 });
  }
  return points;
}

export interface RollingSummary {
  count: number;
  best: RollingPoint;
  worst: RollingPoint;
  median: number;
  /** Share of windows with a return above zero (0 to 1). */
  positiveShare: number;
}

/** Best, worst and median window, and the share that gained; null without windows. */
export function rollingSummary(points: readonly RollingPoint[]): RollingSummary | null {
  if (points.length === 0) return null;
  let best = points[0];
  let worst = points[0];
  let positive = 0;
  for (const p of points) {
    if (p.value > best.value) best = p;
    if (p.value < worst.value) worst = p;
    if (p.value > 0) positive++;
  }
  const sorted = points.map((p) => p.value).sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return { count: points.length, best, worst, median, positiveShare: positive / points.length };
}

/** Windows that at least one series covers MIN_ROLLING_POINTS times. */
export function availableWindows(series: readonly { dates: readonly string[]; values: readonly number[] }[]): RollingWindow[] {
  return ROLLING_WINDOWS.filter((years) => series.some((s) => {
    const n = Math.min(s.dates.length, s.values.length);
    if (n === 0) return false;
    // Days whose window start is on or after the first date have a full window
    let count = 0;
    for (let i = n - 1; i >= 0 && yearsBefore(s.dates[i], years) >= s.dates[0]; i--) count++;
    return count >= MIN_ROLLING_POINTS;
  }));
}

/** The window shown first: the longest available up to 3 years. */
export function defaultWindow(available: readonly RollingWindow[]): RollingWindow | null {
  const upTo3 = available.filter((w) => w <= 3);
  return upTo3.length ? upTo3[upTo3.length - 1] : available[0] ?? null;
}

/**
 * Axis ticks on a round step (1, 2, 2.5 or 5 × a power of ten) covering
 * [min, max] in 3 to 6 intervals, choosing the step that wastes the least
 * space (on a tie, the larger step): e.g. −25%, 0%, 25%, 50% for −15%..42%.
 */
export function niceTicks(min: number, max: number): number[] {
  if (!(max > min)) {
    min -= 0.01;
    max += 0.01;
  }
  const pow = 10 ** Math.floor(Math.log10((max - min) / 5));
  let best: { step: number; lo: number; hi: number } | null = null;
  for (const m of [1, 2, 2.5, 5, 10, 20, 25, 50]) {
    const step = m * pow;
    const lo = Math.floor(min / step);
    const hi = Math.ceil(max / step);
    if (hi - lo < 3 || hi - lo > 6) continue;
    if (!best || (hi - lo) * step <= (best.hi - best.lo) * best.step + 1e-12) best = { step, lo, hi };
  }
  // Always found for a non-empty range (some step gives 3 to 6 intervals); kept as a fallback
  const { step, lo, hi } = best ?? { step: 10 * pow, lo: Math.floor(min / (10 * pow)), hi: Math.ceil(max / (10 * pow)) };
  const ticks: number[] = [];
  for (let k = lo; k <= hi; k++) ticks.push(Number((k * step).toPrecision(12)));
  return ticks;
}
