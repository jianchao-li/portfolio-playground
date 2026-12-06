'use client';

import { useMemo } from 'react';
import { PerformanceData } from '@/lib/api';
import { getPortfolioColor } from '@/lib/colors';
import { correlationMatrix, MIN_COMMON_RETURNS, PairCorrelation } from '@/lib/correlation';

/** Strongest fill (at ±1), as a share of the pole color: keeps the cell text at 4.5:1 or more. */
const MAX_MIX = 80;

/** "0.85", "−0.12"; values that round to zero show as "0.00", never "−0.00". */
const formatCorrelation = (value: number) =>
  Math.abs(value) < 0.005 ? '0.00' : value.toFixed(2).replace(/^-/, '−');

const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  });

/** Diverging fill: neutral gray at 0, toward blue (+1) or red (−1). */
const cellBackground = (value: number) =>
  `color-mix(in oklab, var(${value >= 0 ? '--corr-pos' : '--corr-neg'}) ${Math.round(Math.abs(value) * MAX_MIX)}%, var(--corr-mid))`;

const cellTitle = (rowName: string, colName: string, pair: PairCorrelation) => {
  const days = `${pair.count.toLocaleString('en-US')} daily returns`;
  const period = pair.from && pair.to ? `, ${formatDate(pair.from)} – ${formatDate(pair.to)}` : '';
  return pair.value == null
    ? `${rowName} and ${colName}: not shown (${days}${period}; needs ${MIN_COMMON_RETURNS} on common days and some movement)`
    : `${rowName} and ${colName}: ${formatCorrelation(pair.value)} (${days} on common days${period})`;
};

interface CorrelationMatrixProps {
  /** Shown portfolios, in display order (colors follow the index). */
  portfolios: { name: string; performance: PerformanceData }[];
  /** Source line shown under the table (source, as-of date, currency). */
  sourceNote?: string | null;
}

/**
 * Correlation of daily returns between every pair of portfolios, as a table
 * with a diverging fill. Renders nothing with fewer than two portfolios or
 * when no pair has enough common days.
 */
export default function CorrelationMatrix({ portfolios, sourceNote }: CorrelationMatrixProps) {
  const matrix = useMemo(() => correlationMatrix(portfolios.map((p) => p.performance)), [portfolios]);
  const hasPair = matrix.some((row, i) => row.some((pair, j) => i !== j && pair.value != null));
  if (portfolios.length < 2 || !hasPair) return null;

  return (
    <section className="results-card correlation" aria-labelledby="correlation-title">
      <h2 id="correlation-title">Correlation of daily returns</h2>
      <div className="correlation-scroll">
        <table className="correlation-table">
          <thead>
            <tr>
              <th scope="col"><span className="sr-only">Portfolio</span></th>
              {portfolios.map((p, index) => (
                <th key={p.name} scope="col">
                  <span className="chip-swatch" style={{ background: getPortfolioColor(index) }} aria-hidden="true" />
                  {p.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {portfolios.map((row, i) => (
              <tr key={row.name}>
                <th scope="row">
                  <span className="correlation-name">
                    <span className="chip-swatch" style={{ background: getPortfolioColor(i) }} aria-hidden="true" />
                    <span>{row.name}</span>
                  </span>
                </th>
                {matrix[i].map((pair, j) => {
                  if (i === j) return <td key={j} className="correlation-self">{'1.00'}</td>;
                  if (pair.value == null) {
                    return (
                      <td key={j} className="correlation-missing" title={cellTitle(row.name, portfolios[j].name, pair)}>
                        {'—'}
                      </td>
                    );
                  }
                  return (
                    <td
                      key={j}
                      style={{ background: cellBackground(pair.value) }}
                      title={cellTitle(row.name, portfolios[j].name, pair)}
                    >
                      {formatCorrelation(pair.value)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="correlation-legend" aria-hidden="true">
        <span>−1 opposite</span>
        <span className="correlation-legend-bar" />
        <span>+1 together</span>
      </div>
      <p className="stats-footnote">
        Pearson correlation of daily returns, on the days both portfolios have a value.
        Near 1, they tended to rise and fall together; near 0, there was little linear
        relationship; below 0, they tended to move in opposite directions. Correlations
        shift over time and say nothing about cause
        {' · '}<a href="/methodology#correlation">How this is calculated</a>
      </p>
      {sourceNote && <p className="source-note">{sourceNote}</p>}
    </section>
  );
}
