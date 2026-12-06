// Unit tests for src/lib/correlation.ts (correlation matrix card).
// Usage: node --no-warnings --test scripts/correlation.test.mjs   (Node >= 22.18 / 23.6)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { correlationMatrix, MIN_COMMON_RETURNS, returnCorrelation } from '../src/lib/correlation.ts';

const near = (a, b, eps = 1e-12) => Math.abs(a - b) < eps;

/** Every calendar day from `from`, `count` days long, optionally weekdays only. */
function days(from, count, weekdaysOnly) {
  const out = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); out.length < count; t += 86_400_000) {
    const dow = new Date(t).getUTCDay();
    if (weekdaysOnly && (dow === 0 || dow === 6)) continue;
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

/** Values starting at 100 that compound the given returns. */
const compound = (returns) => returns.reduce((vs, r) => [...vs, vs.at(-1) * (1 + r)], [100]);

/** Deterministic pseudo-random returns of about ±1%. */
const noise = (n, seed) => Array.from({ length: n }, (_, i) => Math.sin(seed * 12.9898 + i * 78.233) * 0.01);

/** Textbook Pearson correlation, written independently of the library. */
function pearson(x, y) {
  const n = x.length;
  const mx = x.reduce((s, v) => s + v, 0) / n;
  const my = y.reduce((s, v) => s + v, 0) / n;
  const sxy = x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0);
  const sxx = x.reduce((s, v) => s + (v - mx) ** 2, 0);
  const syy = y.reduce((s, v) => s + (v - my) ** 2, 0);
  return sxy / Math.sqrt(sxx * syy);
}

test('a series with itself, or scaled, correlates at 1; mirrored returns at −1', () => {
  const r = noise(60, 1);
  const dates = days('2024-01-01', 61, true);
  const a = { dates, values: compound(r) };
  assert.ok(near(returnCorrelation(a, a).value, 1));
  assert.ok(near(returnCorrelation(a, { dates, values: a.values.map((v) => v * 3.7) }).value, 1));
  assert.ok(near(returnCorrelation(a, { dates, values: compound(r.map((x) => -x)) }).value, -1));
  assert.equal(returnCorrelation(a, a).count, 60);
});

test('matches a textbook Pearson correlation of the daily returns', () => {
  const dates = days('2024-01-01', 101, true);
  const ra = noise(100, 2);
  const rb = noise(100, 3).map((x, i) => 0.6 * ra[i] + x);
  const pair = returnCorrelation({ dates, values: compound(ra) }, { dates, values: compound(rb) });
  assert.ok(near(pair.value, pearson(ra, rb), 1e-9), `${pair.value} vs ${pearson(ra, rb)}`);
  assert.equal(pair.from, dates[0]);
  assert.equal(pair.to, dates[100]);
});

test('different calendars: returns run between the dates both have', () => {
  // Crypto trades every day, stocks on weekdays: the crypto Friday-to-Monday
  // return (weekend included) pairs with the stock Friday-to-Monday return
  const cryptoDates = days('2024-01-01', 70, false);
  const crypto = compound(noise(69, 4));
  const stockDates = days('2024-01-01', 50, true);
  const stock = compound(noise(49, 5));
  const cryptoByDate = new Map(cryptoDates.map((d, i) => [d, crypto[i]]));
  const common = stockDates.filter((d) => cryptoByDate.has(d));
  const rc = common.slice(1).map((d, k) => cryptoByDate.get(d) / cryptoByDate.get(common[k]) - 1);
  const rs = stock.slice(1).map((v, k) => v / stock[k] - 1).slice(0, common.length - 1);
  const pair = returnCorrelation({ dates: cryptoDates, values: crypto }, { dates: stockDates, values: stock });
  assert.equal(pair.count, common.length - 1);
  assert.ok(near(pair.value, pearson(rc, rs), 1e-9));
  // Either order gives the same answer
  assert.ok(near(returnCorrelation({ dates: stockDates, values: stock }, { dates: cryptoDates, values: crypto }).value, pair.value));
});

test('too few common returns or a flat series give no value', () => {
  const dates = days('2024-01-01', MIN_COMMON_RETURNS, true); // one return short
  const a = { dates, values: compound(noise(MIN_COMMON_RETURNS - 1, 6)) };
  const short = returnCorrelation(a, a);
  assert.equal(short.value, null);
  assert.equal(short.count, MIN_COMMON_RETURNS - 1);

  const longer = days('2024-01-01', 40, true);
  const flat = { dates: longer, values: longer.map(() => 100) };
  assert.equal(returnCorrelation({ dates: longer, values: compound(noise(39, 7)) }, flat).value, null);

  const disjoint = returnCorrelation({ dates: ['2024-01-01', '2024-01-02'], values: [100, 101] },
    { dates: ['2024-02-01', '2024-02-02'], values: [100, 99] });
  assert.deepEqual(disjoint, { value: null, count: 0 });
});

test('matrix is symmetric with 1 on the diagonal', () => {
  const dates = days('2024-01-01', 80, true);
  const series = [8, 9, 10].map((seed) => ({ dates, values: compound(noise(79, seed)) }));
  const m = correlationMatrix(series);
  assert.equal(m.length, 3);
  for (let i = 0; i < 3; i++) {
    assert.ok(near(m[i][i].value, 1));
    for (let j = 0; j < 3; j++) {
      assert.equal(m[i][j].value, m[j][i].value);
      assert.ok(m[i][j].value >= -1 && m[i][j].value <= 1);
    }
  }
  assert.deepEqual(correlationMatrix([]), []);
});
