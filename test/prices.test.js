import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseChart, fetchPrices } from '../api/_lib/prices.js';

// Shapes captured from the real endpoint on 2026-12-14 (range=1d has chartPreviousClose, no previousClose).
const chart = (price, prevClose) => ({
  chart: {
    result: [{ meta: { symbol: 'BPCL.NS', currency: 'INR', regularMarketPrice: price, chartPreviousClose: prevClose, regularMarketTime: 1796983746 }, timestamp: [1796983746], indicators: {} }],
    error: null,
  },
});
const notFound = { chart: { result: null, error: { code: 'Not Found', description: 'No data found, symbol may be delisted' } } };
const json = (body, status = 200) => ({ ok: status < 300, status, json: async () => body });

test('parseChart reads price and previous close', () => {
  assert.deepEqual(parseChart(chart(305, 295.8)), { price: 305, prevClose: 295.8 });
});

test('parseChart prefers previousClose when present', () => {
  const body = chart(305, 295.8);
  body.chart.result[0].meta.previousClose = 300;
  assert.deepEqual(parseChart(body), { price: 305, prevClose: 300 });
});

test('parseChart returns null for chart.error or null result', () => {
  assert.equal(parseChart(notFound), null);
  assert.equal(parseChart({ chart: { result: [], error: null } }), null);
  assert.equal(parseChart({}), null);
});

test('parseChart returns null when price is missing', () => {
  const body = chart(undefined, 295.8);
  assert.equal(parseChart(body), null);
});

test('fetchPrices requests .NS symbols with a User-Agent', async () => {
  const calls = [];
  const prices = await fetchPrices(async (url, init) => { calls.push({ url, init }); return json(chart(100, 99)); });
  assert.equal(calls.length, 14);
  assert.ok(calls.some(c => c.url === 'https://query1.finance.yahoo.com/v8/finance/chart/ULTRACEMCO.NS?range=1d&interval=1d'));
  assert.ok(calls.every(c => c.init.headers['User-Agent']));
  assert.deepEqual(prices['ULTRATECH CEMENT'], { price: 100, prevClose: 99 });
});

test('fetchPrices omits failed stocks', async () => {
  const prices = await fetchPrices(async (url) => {
    if (url.includes('/BPCL.NS')) return json({}, 500);
    if (url.includes('/HINDPETRO.NS')) throw new Error('reset');
    if (url.includes('/IOC.NS')) return json(notFound, 404);
    return json(chart(100, 99));
  });
  assert.equal('BPCL' in prices, false);
  assert.equal('HPCL' in prices, false);
  assert.equal('IOC' in prices, false);
  assert.equal(Object.keys(prices).length, 11);
});
