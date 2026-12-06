// Unit tests for src/lib/calendarYears.ts (calendar-year returns card).
// Usage: node --no-warnings --test scripts/calendarYears.test.mjs   (Node >= 22.18 / 23.6)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calendarYearReturns, bestAndWorst } from '../src/lib/calendarYears.ts';

const near = (a, b) => Math.abs(a - b) < 1e-12;

/** Every calendar day from `from` to `to` (YYYY-MM-DD), optionally weekdays only. */
function days(from, to, weekdaysOnly) {
  const out = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += 86_400_000) {
    const d = new Date(t);
    const dow = d.getUTCDay();
    if (weekdaysOnly && (dow === 0 || dow === 6)) continue;
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

test('each year runs from the previous year\'s last close to its own', () => {
  const dates = ['2021-03-01', '2021-12-31', '2022-01-03', '2022-12-30', '2023-01-03', '2023-12-29'];
  const values = [100, 110, 112, 88, 90, 99];
  const rows = calendarYearReturns(dates, values, '2023-12-31');
  assert.deepEqual(rows.map((r) => r.year), [2021, 2022, 2023]);
  assert.ok(near(rows[0].value, 0.1));
  assert.ok(near(rows[1].value, 88 / 110 - 1));
  assert.ok(near(rows[2].value, 99 / 88 - 1));
  assert.deepEqual(rows.map((r) => [r.from, r.to]), [
    ['2021-03-01', '2021-12-31'],
    ['2021-12-31', '2022-12-30'],
    ['2022-12-30', '2023-12-29'],
  ]);
  // The first year starts inside 2021; the range covers 2023 to December 31
  assert.deepEqual(rows.map((r) => r.partial), [true, false, false]);
});

test('the last year is partial when the range ends before December 31', () => {
  const dates = ['2022-06-01', '2022-12-30', '2023-12-29', '2024-05-31'];
  const values = [100, 90, 108, 120];
  const rows = calendarYearReturns(dates, values, '2024-06-01');
  assert.deepEqual(rows.map((r) => [r.year, r.partial]), [[2022, true], [2023, false], [2024, true]]);
  assert.deepEqual(rows.map((r) => [r.startsLate, r.endsEarly]), [[true, false], [false, false], [false, true]]);
  assert.ok(near(rows[2].value, 120 / 108 - 1));
});

test('a series that stops early has a partial last year even if the range runs on', () => {
  const rows = calendarYearReturns(['2022-12-30', '2023-12-29', '2024-06-28'], [100, 110, 99], '2026-12-04');
  assert.deepEqual(rows.map((r) => [r.year, r.partial]), [[2023, false], [2024, true]]);
});

test('without a range end, the last year is complete only if the data reaches December 31', () => {
  const dates = ['2022-12-30', '2023-06-30', '2023-12-29'];
  assert.equal(calendarYearReturns(dates, [100, 105, 110]).at(-1).partial, true);
  assert.equal(calendarYearReturns(dates, [100, 105, 110], '2023-12-31').at(-1).partial, false);
  assert.equal(calendarYearReturns(dates, [100, 105, 110], '2024-01-15').at(-1).partial, false);
  const crypto = ['2022-12-31', '2023-06-30', '2023-12-31'];
  assert.equal(calendarYearReturns(crypto, [100, 105, 110]).at(-1).partial, false);
});

test('a series starting on the previous year\'s last close gives a full first year', () => {
  // Starting on Dec 30 (the last trading day of 2022): 2022 has a single
  // value, so no 2022 row, and 2023 runs from that close
  const rows = calendarYearReturns(['2022-12-30', '2023-01-03', '2023-12-29'], [100, 101, 120], '2023-12-31');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].year, 2023);
  assert.equal(rows[0].partial, false);
  assert.ok(near(rows[0].value, 0.2));
  assert.equal(rows[0].from, '2022-12-30');
});

test('daily crypto (every day) and stock (weekdays) calendars give the same years', () => {
  const crypto = days('2020-01-01', '2023-12-31', false);
  const stocks = days('2020-01-01', '2023-12-31', true);
  // Value grows 10% a year, linearly within each year, from 100 on 2020-01-01
  const valueOn = (d) => {
    const year = Number(d.slice(0, 4));
    const start = Date.parse(`${year}-01-01T00:00:00Z`);
    const end = Date.parse(`${year + 1}-01-01T00:00:00Z`);
    const frac = (Date.parse(`${d}T00:00:00Z`) - start) / (end - start);
    return 100 * 1.1 ** (year - 2020) * (1 + 0.1 * frac);
  };
  for (const dates of [crypto, stocks]) {
    const rows = calendarYearReturns(dates, dates.map(valueOn), '2023-12-31');
    assert.deepEqual(rows.map((r) => r.year), [2020, 2021, 2022, 2023]);
    assert.deepEqual(rows.map((r) => r.partial), [true, false, false, false]);
    // Last close of each year to last close of the next: the same in both
    assert.equal(rows[1].from.slice(0, 4), '2020');
    assert.equal(rows[1].to.slice(0, 4), '2021');
  }
  const c = calendarYearReturns(crypto, crypto.map(valueOn), '2023-12-31');
  const s = calendarYearReturns(stocks, stocks.map(valueOn), '2023-12-31');
  // 2023-12-31 is a Sunday: stocks end on Friday Dec 29, crypto on Dec 31
  assert.equal(s[3].to, '2023-12-29');
  assert.equal(c[3].to, '2023-12-31');
});

test('data within one year gives one partial row; too little data gives none', () => {
  const rows = calendarYearReturns(['2024-02-01', '2024-03-01', '2024-04-01'], [100, 95, 103], '2024-04-01');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].partial, true);
  assert.equal(rows[0].startsLate && rows[0].endsEarly, true);
  assert.ok(near(rows[0].value, 0.03));
  assert.deepEqual(calendarYearReturns(['2024-02-01'], [100]), []);
  assert.deepEqual(calendarYearReturns([], []), []);
});

test('best and worst are chosen among full years only', () => {
  const rows = [
    { year: 2020, value: 0.5, partial: true, from: '', to: '' },
    { year: 2021, value: 0.12, partial: false, from: '', to: '' },
    { year: 2022, value: -0.18, partial: false, from: '', to: '' },
    { year: 2023, value: 0.26, partial: false, from: '', to: '' },
    { year: 2024, value: -0.4, partial: true, from: '', to: '' },
  ];
  const bw = bestAndWorst(rows);
  assert.equal(bw.best.year, 2023);
  assert.equal(bw.worst.year, 2022);
});

test('best and worst need at least three full years', () => {
  const two = [
    { year: 2022, value: 0.1, partial: true, from: '', to: '' },
    { year: 2023, value: 0.2, partial: false, from: '', to: '' },
    { year: 2024, value: -0.1, partial: false, from: '', to: '' },
    { year: 2025, value: 0.3, partial: true, from: '', to: '' },
  ];
  assert.equal(bestAndWorst(two), null);
  assert.equal(bestAndWorst([]), null);
});
