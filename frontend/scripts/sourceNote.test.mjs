// Unit tests for src/lib/sourceNote.ts (source line under charts and tables).
// Usage: node --no-warnings --test scripts/sourceNote.test.mjs   (Node >= 22.18 / 23.6)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DATA_SOURCE, REAL_DATA_SOURCE, monthYear, sourceNote } from '../src/lib/sourceNote.ts';

test('names the source, the as-of date and what the numbers measure', () => {
  assert.equal(
    sourceNote('2026-12-04', 'EUR'),
    'Source: Yahoo Finance; Portfolio Playground calculations. Data as of December 4, 2026. ' +
      'Total return in EUR, dividends reinvested. Hypothetical backtest.',
  );
});

test('the as-of date is read as a calendar date, not shifted by time zone', () => {
  assert.match(sourceNote('2026-01-01', 'USD'), /Data as of January 1, 2026\./);
});

test('the CSV export can reuse the same source text', () => {
  assert.ok(sourceNote('2026-12-04', 'USD').startsWith(`Source: ${DATA_SOURCE}.`));
  assert.ok(sourceNote('2026-12-04', 'USD', '2026-10-01').startsWith(`Source: ${REAL_DATA_SOURCE}.`));
});

test('after inflation: names the CPI source and its latest month', () => {
  assert.equal(
    sourceNote('2026-12-04', 'USD', '2026-10-01'),
    'Source: Yahoo Finance; US Bureau of Labor Statistics via FRED; Portfolio Playground calculations. ' +
      'Data as of December 4, 2026. Total return in USD after inflation (US CPI through October 2026), ' +
      'dividends reinvested. Hypothetical backtest.',
  );
  assert.equal(sourceNote('2026-12-04', 'USD', null), sourceNote('2026-12-04', 'USD'));
  assert.equal(monthYear('2025-01-01'), 'January 2025');
  assert.equal(monthYear('2025-12'), 'December 2025');
});
