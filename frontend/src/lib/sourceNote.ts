/**
 * The source line shown under every chart and table, and in the CSV export:
 * where the numbers come from, how current they are and what they measure.
 * Pure (no runtime imports), so it can be unit-tested with plain Node.
 */

/** Who supplied the data and who computed the results. */
export const DATA_SOURCE = 'Yahoo Finance; Portfolio Playground calculations';
/** The same, for results after inflation (US CPI-U from the BLS, via FRED). */
export const REAL_DATA_SOURCE =
  'Yahoo Finance; US Bureau of Labor Statistics via FRED; Portfolio Playground calculations';

/** "October 2026" for a YYYY-MM(-DD) date. */
export const monthYear = (iso: string) =>
  new Date(`${iso.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'long', year: 'numeric', timeZone: 'UTC',
  });

const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  });

/**
 * "Source: Yahoo Finance; Portfolio Playground calculations. Data as of
 * December 4, 2026. Total return in EUR, dividends reinvested. Hypothetical
 * backtest."
 *
 * @param asOf last date with data shown (YYYY-MM-DD)
 * @param currency currency the values are in
 * @param cpiThrough for results after inflation, the latest US CPI month used (YYYY-MM-DD)
 */
export function sourceNote(asOf: string, currency: string, cpiThrough?: string | null): string {
  if (cpiThrough) {
    return `Source: ${REAL_DATA_SOURCE}. Data as of ${longDate(asOf)}. ` +
      `Total return in ${currency} after inflation (US CPI through ${monthYear(cpiThrough)}), ` +
      'dividends reinvested. Hypothetical backtest.';
  }
  return `Source: ${DATA_SOURCE}. Data as of ${longDate(asOf)}. ` +
    `Total return in ${currency}, dividends reinvested. Hypothetical backtest.`;
}
