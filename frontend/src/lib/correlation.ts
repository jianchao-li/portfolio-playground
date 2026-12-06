/**
 * Correlation of daily returns between portfolios, computed client-side from
 * the daily performance series the backend already returns (like the Drawdown
 * view). Pure (no runtime imports), so it can be unit-tested with plain Node.
 */

/** Fewer common daily returns than this and a correlation says little; shown as missing. */
export const MIN_COMMON_RETURNS = 20;

export interface Series {
  /** Ascending YYYY-MM-DD dates. */
  dates: readonly string[];
  values: readonly number[];
}

export interface PairCorrelation {
  /** Pearson correlation (−1 to 1), or null with too few returns or a flat series. */
  value: number | null;
  /** Number of daily return pairs used. */
  count: number;
  /** First and last common date (the returns run between them), when there are any. */
  from?: string;
  to?: string;
}

/**
 * Pearson correlation of the two series' returns between consecutive dates
 * that both have a value. Using only common dates lines up different
 * calendars: a crypto portfolio's Friday-to-Monday return (weekend included)
 * is paired with a stock portfolio's Friday-to-Monday return.
 */
export function returnCorrelation(a: Series, b: Series): PairCorrelation {
  const bByDate = new Map<string, number>();
  for (let i = 0; i < Math.min(b.dates.length, b.values.length); i++) bByDate.set(b.dates[i], b.values[i]);

  const ra: number[] = [];
  const rb: number[] = [];
  let first: string | undefined;
  let last: string | undefined;
  let prevA = NaN;
  let prevB = NaN;
  for (let i = 0; i < Math.min(a.dates.length, a.values.length); i++) {
    const vb = bByDate.get(a.dates[i]);
    if (vb === undefined) continue;
    const va = a.values[i];
    if (first === undefined) first = a.dates[i];
    else {
      ra.push(va / prevA - 1);
      rb.push(vb / prevB - 1);
    }
    last = a.dates[i];
    prevA = va;
    prevB = vb;
  }

  const count = ra.length;
  const span = first === undefined ? {} : { from: first, to: last };
  if (count < MIN_COMMON_RETURNS) return { value: null, count, ...span };

  const meanA = ra.reduce((s, x) => s + x, 0) / count;
  const meanB = rb.reduce((s, x) => s + x, 0) / count;
  let cov = 0;
  let varA = 0;
  let varB = 0;
  for (let k = 0; k < count; k++) {
    const da = ra[k] - meanA;
    const db = rb[k] - meanB;
    cov += da * db;
    varA += da * da;
    varB += db * db;
  }
  if (varA === 0 || varB === 0) return { value: null, count, ...span };
  // Clamp floating-point overshoot (e.g. 1.0000000000000002)
  const value = Math.max(-1, Math.min(1, cov / Math.sqrt(varA * varB)));
  return { value, count, ...span };
}

/**
 * Every pair's correlation: a symmetric N×N matrix whose diagonal is each
 * series with itself (1 unless the series is too short or flat).
 */
export function correlationMatrix(series: readonly Series[]): PairCorrelation[][] {
  const n = series.length;
  const matrix: PairCorrelation[][] = Array.from({ length: n }, () => new Array<PairCorrelation>(n));
  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      const pair = returnCorrelation(series[i], series[j]);
      matrix[i][j] = pair;
      matrix[j][i] = pair;
    }
  }
  return matrix;
}
