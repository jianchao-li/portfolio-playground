import type { PortfolioStats } from '@/lib/api';
import { keyTakeaways } from '@/lib/summary';

interface SummaryPanelProps {
  portfolios: PortfolioStats[];
  /** False when portfolios start on different dates (statistics cover different periods). */
  samePeriod: boolean;
}

/**
 * Key takeaways from the statistics table, worded from the numbers
 * themselves, so they always agree with the table and render on the server.
 */
export default function SummaryPanel({ portfolios, samePeriod }: SummaryPanelProps) {
  const points = keyTakeaways(portfolios);
  if (points.length === 0) return null;

  return (
    <section className="summary-panel" aria-labelledby="summary-heading">
      <h2 id="summary-heading">{portfolios.length > 1 ? 'Key takeaways' : 'In brief'}</h2>
      <ul className="summary-list">
        {points.map(({ label, text }) => (
          <li key={text}>
            {label && <strong>{label}: </strong>}
            {text}
          </li>
        ))}
      </ul>
      <p className="summary-note">
        {!samePeriod && portfolios.length > 1 && (
          <>These portfolios start on different dates, so their statistics cover different periods. </>
        )}
        Computed from the statistics above for the selected period. Hypothetical backtest; past
        performance does not guarantee future results.
      </p>
    </section>
  );
}
