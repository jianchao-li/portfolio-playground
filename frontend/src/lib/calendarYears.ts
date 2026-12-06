/**
 * Calendar-year returns, computed client-side from the daily performance
 * series the backend already returns (like the Drawdown view). Pure (no
 * runtime imports), so it can be unit-tested with plain Node.
 */

export interface CalendarYear {
  year: number;
  /** Return over the year (0.1 = 10%). */
  value: number;
  /** The series starts inside the year (no close before its first day). */
  startsLate: boolean;
  /** The range or the data ends before the year's last trading day. */
  endsEarly: boolean;
  /** The return doesn't cover the whole year (starts late or ends early). */
  partial: boolean;
  /** First and last dates the return spans (YYYY-MM-DD); `from` is the base close. */
  from: string;
  to: string;
}

/**
 * Return for each calendar year: the last value of the year divided by the
 * last value of the year before, minus 1. A year the series starts inside
 * runs from the series' first value, so it is partial.
 *
 * @param dates ascending YYYY-MM-DD dates
 * @param values values on those dates
 * @param rangeEnd end of the requested range (YYYY-MM-DD). The last year is
 *   complete when the range reaches its December 31 and the data runs into
 *   late December (its last trading day is then in the data); without it,
 *   only when the data ends on December 31.
 */
export function calendarYearReturns(
  dates: readonly string[], values: readonly number[], rangeEnd?: string,
): CalendarYear[] {
  const n = Math.min(dates.length, values.length);
  if (n < 2) return [];
  const rows: CalendarYear[] = [];
  let baseIndex = 0;
  for (let i = 0; i < n; i++) {
    const year = Number(dates[i].slice(0, 4));
    const lastOfYear = i === n - 1 || Number(dates[i + 1].slice(0, 4)) !== year;
    if (!lastOfYear || i === baseIndex) continue;
    // The base is the previous year's last close, except when the series
    // starts inside this year (then the year's first days are missing)
    const startsLate = Number(dates[baseIndex].slice(0, 4)) === year;
    // The last year is complete when the range reaches December 31 and the
    // data reaches the year's last trading days (not a series that stopped early)
    const complete = i < n - 1
      || (dates[i] >= `${year}-12-20` && (rangeEnd ?? dates[i]) >= `${year}-12-31`);
    rows.push({
      year,
      value: values[i] / values[baseIndex] - 1,
      startsLate,
      endsEarly: !complete,
      partial: startsLate || !complete,
      from: dates[baseIndex],
      to: dates[i],
    });
    baseIndex = i;
  }
  return rows;
}

export interface BestAndWorst {
  best: CalendarYear;
  worst: CalendarYear;
}

/** Fewer full years than this and "best" and "worst" say little (with two, they are just the two). */
export const MIN_FULL_YEARS = 3;

/** Best and worst full calendar years, or null with fewer than MIN_FULL_YEARS full years. */
export function bestAndWorst(rows: readonly CalendarYear[]): BestAndWorst | null {
  const full = rows.filter((r) => !r.partial);
  if (full.length < MIN_FULL_YEARS) return null;
  let best = full[0];
  let worst = full[0];
  for (const r of full) {
    if (r.value > best.value) best = r;
    if (r.value < worst.value) worst = r;
  }
  return { best, worst };
}
