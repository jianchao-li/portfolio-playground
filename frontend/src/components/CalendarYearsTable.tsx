'use client';

import { useMemo } from 'react';
import { PerformanceData } from '@/lib/api';
import { getPortfolioColor } from '@/lib/colors';
import { formatPercent } from '@/lib/formatting';
import { bestAndWorst, calendarYearReturns, CalendarYear, MIN_FULL_YEARS } from '@/lib/calendarYears';

/** Percent with an explicit sign (+ / −), like the statistics table. */
const formatSignedPercent = (value: number) => {
  const text = formatPercent(value);
  return value > 0 ? `+${text}` : text.replace(/^-/, '\u2212');
};

/** "Jan 3" (the row already shows the year). */
const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** Dates a partial year covers, or null for a full year. */
const spanLabel = (r: CalendarYear) => {
  if (r.startsLate && r.endsEarly) return `${shortDate(r.from)} – ${shortDate(r.to)}`;
  if (r.startsLate) return `from ${shortDate(r.from)}`;
  if (r.endsEarly) return `to ${shortDate(r.to)}`;
  return null;
};

interface CalendarYearsTableProps {
  /** Shown portfolios, in display order (colors follow the index). */
  portfolios: { name: string; performance: PerformanceData }[];
  /** End of the requested range (YYYY-MM-DD), to tell a full last year from a partial one. */
  rangeEnd: string;
  /** Source line shown under the table (source, as-of date, currency). */
  sourceNote?: string | null;
}

/**
 * Return in each calendar year, newest first, one column per portfolio, with
 * each portfolio's best and worst full year. Renders nothing until some
 * portfolio covers a full calendar year.
 */
export default function CalendarYearsTable({ portfolios, rangeEnd, sourceNote }: CalendarYearsTableProps) {
  const columns = useMemo(() => portfolios.map((p) => {
    const rows = calendarYearReturns(p.performance.dates, p.performance.values, rangeEnd);
    return { name: p.name, byYear: new Map(rows.map((r) => [r.year, r])), extremes: bestAndWorst(rows) };
  }), [portfolios, rangeEnd]);

  const years = useMemo(() => Array.from(
    new Set(columns.flatMap((c) => Array.from(c.byYear.keys())))
  ).sort((a, b) => b - a), [columns]);

  const hasFullYear = columns.some((c) => Array.from(c.byYear.values()).some((r) => !r.partial));
  if (!hasFullYear) return null;
  const hasExtremes = columns.some((c) => c.extremes);

  return (
    <section className="results-card calendar-years" aria-labelledby="calendar-years-title">
      <h2 id="calendar-years-title">Calendar-year returns</h2>
      <div className="calendar-years-scroll">
        <table className="calendar-years-table">
          <thead>
            <tr>
              <th scope="col">Year</th>
              {columns.map((c, index) => (
                <th key={c.name} scope="col">
                  <span className="chip-swatch" style={{ background: getPortfolioColor(index) }} aria-hidden="true" />
                  {c.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {years.map((year) => {
              const cells = columns.map((c) => c.byYear.get(year));
              // One partial span for the whole row (e.g. the year to date) is
              // shown once, under the year; differing spans go in their cells
              const labels = new Set(cells.filter(Boolean).map((r) => spanLabel(r!)));
              const rowLabel = labels.size === 1 ? Array.from(labels)[0] : null;
              return (
                <tr key={year}>
                  <th scope="row">
                    {year}
                    {rowLabel && <span className="calendar-years-span">{rowLabel}</span>}
                  </th>
                  {cells.map((r, index) => {
                    if (!r) return <td key={columns[index].name} className="calendar-years-empty">{'—'}</td>;
                    const { extremes } = columns[index];
                    const mark = extremes?.best.year === year ? 'best' : extremes?.worst.year === year ? 'worst' : null;
                    const cellLabel = rowLabel ? null : spanLabel(r);
                    return (
                      <td
                        key={columns[index].name}
                        className={[r.value >= 0 ? 'positive' : 'negative', mark && 'calendar-years-extreme-cell']
                          .filter(Boolean).join(' ')}
                      >
                        {formatSignedPercent(r.value)}
                        {mark && <span className="calendar-years-tag">{mark === 'best' ? 'Best' : 'Worst'}</span>}
                        {cellLabel && <span className="calendar-years-span">{cellLabel}</span>}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
          {hasExtremes && (
          <tfoot>
            {(['best', 'worst'] as const).map((kind) => (
              <tr key={kind} className={`calendar-years-extreme calendar-years-extreme-${kind}`}>
                <th scope="row">{kind === 'best' ? 'Best year' : 'Worst year'}</th>
                {columns.map((c) => {
                  const r = c.extremes?.[kind];
                  return r ? (
                    <td key={c.name} className={r.value >= 0 ? 'positive' : 'negative'}>
                      {formatSignedPercent(r.value)}
                      <span className="calendar-years-span">{r.year}</span>
                    </td>
                  ) : (
                    <td key={c.name} className="calendar-years-empty" title={`Needs at least ${MIN_FULL_YEARS} full calendar years`}>
                      {'—'}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tfoot>
          )}
        </table>
      </div>
      <p className="stats-footnote">
        Each year runs from the last close of the year before to the last close of the year.
        Partial years, when a portfolio starts or the range ends during the year, show their dates
        {hasExtremes && (
          <>. Best and worst are each portfolio&rsquo;s highest and lowest full-year returns,
            shown when it has at least {MIN_FULL_YEARS} full years</>
        )}
        {' · '}<a href="/methodology#calendar-years">How these are calculated</a>
      </p>
      {sourceNote && <p className="source-note">{sourceNote}</p>}
    </section>
  );
}
