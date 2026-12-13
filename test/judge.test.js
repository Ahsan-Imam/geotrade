import { test } from 'node:test';
import assert from 'node:assert/strict';
import { judgeCall, dailyBars, istDateKey, runJudge, getResults } from '../api/_lib/judge.js';
import { GET as judgeRoute } from '../api/judge.js';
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

// In-memory store with the createStore interface.
function memStore(entries = {}) {
  const m = new Map(Object.entries(entries));
  return {
    m,
    get: async (k) => m.get(k) ?? null,
    set: async (k, v) => { m.set(k, v); },
    mget: async (keys) => keys.map(k => m.get(k) ?? null),
  };
}

const bar = (date, high, low) => ({ ts: Date.parse(`${date}T03:45:00Z`) / 1000, high, low });
// Fake Yahoo: one month of bars for every symbol; counts hits.
function fakeYahoo(bars, { fail = false } = {}) {
  const hits = [];
  const fetchImpl = async (url) => {
    hits.push(url);
    if (fail) return { ok: false, status: 500, json: async () => ({}) };
    const json = { chart: { result: [{ timestamp: bars.map(b => b.ts), indicators: { quote: [{ high: bars.map(b => b.high), low: bars.map(b => b.low) }] } }] } };
    return { ok: true, status: 200, json: async () => json };
  };
  return { fetchImpl, hits };
}

const afterClose = new Date(Date.UTC(2026, 11, 14, 11, 0)); // 16:30 IST

test('judges a past scan and writes result:<date>', async () => {
  const store = memStore({ 'scan:2026-12-14': [buy] });
  const { fetchImpl, hits } = fakeYahoo([bar('2026-12-14', 311, 300)]);
  const { status, body } = await runJudge({ store, fetchImpl, now: afterClose });
  assert.equal(status, 200);
  assert.deepEqual(body.judged, ['2026-12-14']);
  const result = store.m.get('result:2026-12-14');
  assert.equal(result.date, '2026-12-14');
  assert.equal(result.items[0].verdict, 'right');
  assert.match(hits[0], /chart\/BPCL\.NS\?range=1mo&interval=1d/);
});

test('skips today before 15:30 IST', async () => {
  const store = memStore({ 'scan:2026-12-14': [buy] });
  const { fetchImpl } = fakeYahoo([bar('2026-12-14', 311, 300)]);
  await runJudge({ store, fetchImpl, now: new Date(Date.UTC(2026, 11, 14, 9, 59)) }); // 15:29 IST
  assert.equal(store.m.has('result:2026-12-14'), false);
});

test('already judged dates are left alone', async () => {
  const store = memStore({ 'scan:2026-12-14': [buy], 'result:2026-12-14': { date: '2026-12-14', items: [] } });
  const { fetchImpl, hits } = fakeYahoo([bar('2026-12-14', 311, 300)]);
  const { body } = await runJudge({ store, fetchImpl, now: afterClose });
  assert.equal(hits.length, 0);
  assert.deepEqual(body.judged, []);
});

test('a Yahoo failure leaves the date for the next run', async () => {
  const store = memStore({ 'scan:2026-12-14': [buy] });
  const { fetchImpl } = fakeYahoo([], { fail: true });
  const { status } = await runJudge({ store, fetchImpl, now: afterClose });
  assert.equal(status, 200);
  assert.equal(store.m.has('result:2026-12-14'), false);
});

test('fetches each stock once across dates', async () => {
  const store = memStore({ 'scan:2026-12-11': [buy], 'scan:2026-12-14': [buy] });
  const { fetchImpl, hits } = fakeYahoo([bar('2026-12-11', 309, 300), bar('2026-12-14', 311, 300)]);
  const { body } = await runJudge({ store, fetchImpl, now: afterClose });
  assert.equal(hits.length, 1);
  assert.deepEqual(body.judged.sort(), ['2026-12-11', '2026-12-14']);
  assert.equal(store.m.get('result:2026-12-11').items[0].verdict, 'wrong');
});

test('runJudge without a store is 503 with setup copy', async () => {
  const { status, body } = await runJudge({ store: null, now: afterClose });
  assert.equal(status, 503);
  assert.equal(body.error, 'Storage is not set up. Add Upstash Redis to the Vercel project.');
});

test('GET /api/judge rejects a wrong or missing secret', async () => {
  const prev = process.env.CRON_SECRET;
  process.env.CRON_SECRET = 's';
  try {
    const bad = await judgeRoute(new Request('http://x/api/judge', { headers: { authorization: 'Bearer nope' } }));
    assert.equal(bad.status, 401);
    const none = await judgeRoute(new Request('http://x/api/judge'));
    assert.equal(none.status, 401);
  } finally {
    if (prev === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = prev;
  }
});

test('GET /api/judge refuses when CRON_SECRET is unset', async () => {
  const prev = process.env.CRON_SECRET;
  delete process.env.CRON_SECRET;
  try {
    const res = await judgeRoute(new Request('http://x/api/judge', { headers: { authorization: 'Bearer undefined' } }));
    assert.equal(res.status, 401);
  } finally {
    if (prev !== undefined) process.env.CRON_SECRET = prev;
  }
});

test('getResults returns saved results newest first', async () => {
  const store = memStore({
    'result:2026-12-11': { date: '2026-12-11', items: [] },
    'result:2026-12-14': { date: '2026-12-14', items: [] },
    'result:2026-10-01': { date: '2026-10-01', items: [] }, // older than 56 days
  });
  const { status, body } = await getResults({ store, now: afterClose });
  assert.equal(status, 200);
  assert.deepEqual(body.results.map(r => r.date), ['2026-12-14', '2026-12-11']);
});

test('getResults without a store is 503 with setup copy', async () => {
  const { status, body } = await getResults({ store: null, now: afterClose });
  assert.equal(status, 503);
  assert.equal(body.error, 'Storage is not set up. Add Upstash Redis to the Vercel project.');
});

test('Yahoo float32 prices at the exact 10% edge still count as right', () => {
  const ts = [Date.UTC(2026, 11, 14, 3, 45) / 1000];
  const json = { chart: { result: [{ timestamp: ts, indicators: { quote: [{ high: [Math.fround(310.40)], low: [Math.fround(300)] }] } }] } };
  const bars = dailyBars(json);
  assert.equal(bars['2026-12-14'].high, 310.4);
  assert.equal(judgeCall(buy, bars['2026-12-14']).verdict, 'right');
  const json2 = { chart: { result: [{ timestamp: ts, indicators: { quote: [{ high: [Math.fround(311.60)], low: [300] }] } }] } };
  assert.equal(judgeCall(buy, dailyBars(json2)['2026-12-14']).verdict, 'right');
});

test('calls scanned after the close are not judged against that finished day', async () => {
  const late = { ...buy, id: 'late', generatedAt: '2026-12-14T12:30:00.000Z' };  // 18:00 IST
  const early = { ...buy, id: 'early', generatedAt: '2026-12-14T04:30:00.000Z' }; // 10:00 IST
  const store = memStore({ 'scan:2026-12-14': [late, early] });
  const { fetchImpl } = fakeYahoo([bar('2026-12-14', 311, 300)]);
  await runJudge({ store, fetchImpl, now: new Date(Date.UTC(2026, 11, 15, 11, 0)) });
  const items = store.m.get('result:2026-12-14').items;
  assert.equal(items.find(i => i.id === 'late').verdict, 'not judged');
  assert.equal(items.find(i => i.id === 'late').reason, 'scanned after close');
  assert.equal(items.find(i => i.id === 'early').verdict, 'right');
});
