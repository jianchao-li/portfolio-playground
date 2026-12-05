/**
 * The source line shown under every chart and table, and in the CSV export:
 * where the numbers come from, how current they are and what they measure.
 * Pure (no runtime imports), so it can be unit-tested with plain Node.
 */

/** Who supplied the data and who computed the results. */
export const DATA_SOURCE = 'Yahoo Finance; Portfolio Playground calculations';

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
 */
export function sourceNote(asOf: string, currency: string): string {
  return `Source: ${DATA_SOURCE}. Data as of ${longDate(asOf)}. ` +
    `Total return in ${currency}, dividends reinvested. Hypothetical backtest.`;
}
