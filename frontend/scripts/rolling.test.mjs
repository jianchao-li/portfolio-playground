// Unit tests for src/lib/rolling.ts (chart Rolling view).
// Usage: node --no-warnings --test scripts/rolling.test.mjs   (Node >= 22.18 / 23.6)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  availableWindows, defaultWindow, MIN_ROLLING_POINTS, niceTicks, rollingReturns, rollingSummary, yearsBefore,
} from '../src/lib/rolling.ts';

const near = (a, b, eps = 1e-12) => Math.abs(a - b) < eps;

/** Calendar days (or weekdays only) from `from` to `to`, inclusive. */
function days(from, to, weekdaysOnly) {
  const out = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += 86_400_000) {
    const dow = new Date(t).getUTCDay();
    if (weekdaysOnly && (dow === 0 || dow === 6)) continue;
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

test('the same day years earlier, February 29 falling back to February 28', () => {
  assert.equal(yearsBefore('2024-03-15', 1), '2023-03-15');
  assert.equal(yearsBefore('2024-02-29', 1), '2023-02-28');
  assert.equal(yearsBefore('2024-02-29', 4), '2020-02-29');
  assert.equal(yearsBefore('2025-02-28', 1), '2024-02-28');
});

test('each window starts at the last close on or before the same day a year earlier', () => {
  // 2024-01-06 is a Saturday: the window ending Monday 2025-01-06 starts on Friday 2024-01-05
  const dates = ['2024-01-04', '2024-01-05', '2024-01-08', '2025-01-03', '2025-01-06', '2025-01-08'];
  const values = [100, 110, 120, 130, 132, 150];
  const points = rollingReturns(dates, values, 1);
  // 2025-01-03 would start on 2024-01-03, before the data: no window
  assert.deepEqual(points.map((p) => [p.date, p.start]), [
    ['2025-01-06', '2024-01-05'],
    ['2025-01-08', '2024-01-08'],
  ]);
  assert.ok(near(points.at(-1).value, 150 / 120 - 1));
  assert.ok(near(points.find((p) => p.date === '2025-01-06').value, 132 / 110 - 1));
});

test('days less than a full window after the start are left out', () => {
  const dates = ['2024-01-04', '2024-06-03', '2025-01-03'];
  // 2025-01-03 needs a close on or before 2024-01-03: there is none
  assert.deepEqual(rollingReturns(dates, [100, 105, 110], 1), []);
  assert.deepEqual(rollingReturns([], [], 1), []);
});

test('multi-year windows are annualized over their nominal length', () => {
  const dates = ['2020-06-01', '2023-06-01'];
  const [p] = rollingReturns(dates, [100, 133.1], 3);
  assert.equal(p.start, '2020-06-01');
  assert.ok(near(p.value, 0.1, 1e-9), String(p.value)); // 1.1^3 = 1.331
});

test('a steadily compounding series has the same return in every window', () => {
  const dates = days('2018-01-01', '2024-12-31', false); // every day, like crypto
  const t0 = Date.parse('2018-01-01T00:00:00Z');
  const values = dates.map((d) => 100 * 1.08 ** ((Date.parse(`${d}T00:00:00Z`) - t0) / (365.25 * 86_400_000)));
  for (const years of [1, 3, 5]) {
    const points = rollingReturns(dates, values, years);
    assert.ok(points.length > 300);
    // Calendar years are 365 or 366 days, so the windows differ slightly from 8%
    for (const p of points) assert.ok(Math.abs(p.value - 0.08) < 0.0006, `${years}y ${p.date}: ${p.value}`);
  }
});

test('summary: best, worst, median and the share of windows that gained', () => {
  const pts = [0.1, -0.05, 0.3, 0.02, -0.2, 0.07].map((value, i) => ({ date: `2025-01-0${i + 1}`, start: '', value }));
  const s = rollingSummary(pts);
  assert.equal(s.count, 6);
  assert.equal(s.best.value, 0.3);
  assert.equal(s.best.date, '2025-01-03');
  assert.equal(s.worst.value, -0.2);
  assert.ok(near(s.median, (0.02 + 0.07) / 2));
  assert.equal(s.positiveShare, 4 / 6);
  assert.equal(rollingSummary(pts.slice(0, 3)).median, 0.1);
  assert.equal(rollingSummary([]), null);
});

test('windows are offered once some series covers them often enough; default is up to 3 years', () => {
  const short = { dates: days('2023-01-02', '2024-01-31', true), values: [] };
  short.values = short.dates.map((_, i) => 100 + i);
  // Weekdays from 2024-01-02 to 2024-01-31: 22 one-year windows
  assert.ok(rollingReturns(short.dates, short.values, 1).length >= MIN_ROLLING_POINTS);
  assert.deepEqual(availableWindows([short]), [1]);

  const long = { dates: days('2014-01-01', '2024-12-31', true), values: [] };
  long.values = long.dates.map((_, i) => 100 + i / 10);
  assert.deepEqual(availableWindows([short, long]), [1, 3, 5, 10]);
  // Counting matches the windows actually computed
  for (const years of [1, 3, 5, 10]) {
    const expected = rollingReturns(long.dates, long.values, years).length >= MIN_ROLLING_POINTS;
    assert.equal(availableWindows([long]).includes(years), expected);
  }

  const tooShort = { dates: days('2024-01-02', '2024-12-31', true), values: [] };
  tooShort.values = tooShort.dates.map(() => 100);
  assert.deepEqual(availableWindows([tooShort]), []);

  assert.equal(defaultWindow([1, 3, 5, 10]), 3);
  assert.equal(defaultWindow([1]), 1);
  assert.equal(defaultWindow([]), null);
});

test('axis ticks: round steps, 3 to 6 intervals, the tightest cover', () => {
  assert.deepEqual(niceTicks(0, 0.26), [0, 0.1, 0.2, 0.3]);
  assert.deepEqual(niceTicks(-0.15, 0.42), [-0.25, 0, 0.25, 0.5]);
  assert.deepEqual(niceTicks(0, 0.012), [0, 0.002, 0.004, 0.006, 0.008, 0.01, 0.012]);
  const flat = niceTicks(0, 0);
  assert.ok(flat[0] < 0 && flat.at(-1) > 0 && flat.includes(0));
  for (const [lo, hi] of [[-0.33, 0.07], [0, 1.7], [-0.02, 0.031], [0.1, 0.1004], [-0.9, 3.2]]) {
    const ticks = niceTicks(lo, hi);
    assert.ok(ticks[0] <= lo && ticks.at(-1) >= hi, `${lo}..${hi}: ${ticks}`);
    assert.ok(ticks.length >= 4 && ticks.length <= 7, `${lo}..${hi}: ${ticks}`);
    const steps = ticks.slice(1).map((v, i) => v - ticks[i]);
    assert.ok(steps.every((st) => Math.abs(st - steps[0]) < 1e-9), `even steps: ${ticks}`);
  }
});
