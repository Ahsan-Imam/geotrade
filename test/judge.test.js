import { test } from 'node:test';
import assert from 'node:assert/strict';
import { judgeCall, dailyBars, istDateKey } from '../api/_lib/judge.js';
import { entryBounds } from '../api/_lib/analyze.js';

const buy = { id: 'a', stock: 'BPCL', action: 'BUY', entryZone: '305', target: '311', stopLoss: '302' };

test('BUY is right at both edges of 10% of the move', () => {
  assert.equal(judgeCall(buy, { high: 310.40, low: 300 }).verdict, 'right');
  assert.equal(judgeCall(buy, { high: 311.60, low: 300 }).verdict, 'right');
});

test('BUY is wrong just outside the band', () => {
  assert.equal(judgeCall(buy, { high: 310.39, low: 300 }).verdict, 'wrong');
  assert.equal(judgeCall(buy, { high: 311.61, low: 300 }).verdict, 'wrong');
});

test('SELL uses the low and the middle of the entry zone', () => {
  const sell = { id: 'b', stock: 'BPCL', action: 'SELL', entryZone: '300-303', target: '290', stopLoss: '308' };
  const r = judgeCall(sell, { high: 305, low: 289 }); // entry 301.5, move 11.5, error 1
  assert.equal(r.verdict, 'right');
  assert.equal(r.entry, 301.5);
  assert.equal(r.real, 289);
  assert.equal(judgeCall(sell, { high: 305, low: 288.8 }).verdict, 'wrong');
  assert.equal(judgeCall(sell, { high: 305, low: 291.2 }).verdict, 'wrong');
});

test('not judged: no levels, no move, no bar', () => {
  assert.equal(judgeCall({ ...buy, entryZone: null, target: null }, { high: 1, low: 1 }).reason, 'no levels');
  assert.equal(judgeCall({ ...buy, target: '305' }, { high: 1, low: 1 }).reason, 'no move');
  const noBar = judgeCall(buy, undefined);
  assert.equal(noBar.verdict, 'not judged');
  assert.equal(noBar.reason, 'no price data');
});

test('dailyBars keys by IST date and skips null bars', () => {
  const ts = [Date.UTC(2026, 11, 11, 3, 45) / 1000, Date.UTC(2026, 11, 12, 3, 45) / 1000];
  const json = { chart: { result: [{ timestamp: ts, indicators: { quote: [{ high: [306.75, null], low: [295, null] }] } }] } };
  assert.deepEqual(dailyBars(json), { '2026-12-11': { high: 306.75, low: 295 } });
  assert.deepEqual(dailyBars({ chart: { result: null } }), {});
});

test('istDateKey rolls over at IST midnight', () => {
  assert.equal(istDateKey(new Date(Date.UTC(2026, 11, 13, 18, 29))), '2026-12-13');
  assert.equal(istDateKey(new Date(Date.UTC(2026, 11, 13, 18, 30))), '2026-12-14');
});

test('entryBounds parses ranges and single numbers', () => {
  assert.deepEqual(entryBounds('300-303'), [300, 303]);
  assert.deepEqual(entryBounds('305'), [305, 305]);
  assert.equal(entryBounds(null), null);
  assert.equal(entryBounds('303-300'), null);
});
