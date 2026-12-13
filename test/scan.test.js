import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runScan } from '../api/_lib/scan.js';

const MISSING_KEY = 'Gemini key on the server is missing or invalid. Set GEMINI_API_KEY in Vercel.';

const rss = `<rss><channel><item><title>Brent jumps 3% on Hormuz tension - Mint</title><link>https://news.google.com/a1</link>` +
  `<pubDate>Sun, 13 Dec 2026 10:00:00 GMT</pubDate><source url="https://livemint.com">Mint</source></item></channel></rss>`;
const chart = { chart: { result: [{ meta: { regularMarketPrice: 302, chartPreviousClose: 298 } }], error: null } };
const calls = [{ stock: 'BPCL', action: 'SELL', entryZone: '300-303', target: '290', stopLoss: '308', confidence: 78, reason: 'r', headlineId: 'h1' }];

// Routes by host; each upstream can be overridden. Counts hits so "exactly one Gemini call" is checkable.
function fakeFetch({ news, yahoo, gemini } = {}) {
  const hits = { news: 0, yahoo: 0, gemini: 0 };
  const ok = (body) => ({ ok: true, status: 200, text: async () => body, json: async () => body });
  const fetchImpl = async (url, init) => {
    const host = new URL(url).host;
    if (host === 'news.google.com') { hits.news++; return news ? news(url, init) : ok(rss); }
    if (host === 'query1.finance.yahoo.com') { hits.yahoo++; return yahoo ? yahoo(url, init) : ok(chart); }
    if (host === 'generativelanguage.googleapis.com') {
      hits.gemini++;
      return gemini ? gemini(url, init) : ok({ candidates: [{ content: { parts: [{ text: JSON.stringify(calls) }] } }] });
    }
    throw new Error(`unexpected host ${host}`);
  };
  return { fetchImpl, hits };
}

test('runScan without a key returns 500 with exact copy', async () => {
  const { fetchImpl, hits } = fakeFetch();
  const { status, body } = await runScan({ geminiKey: '', fetchImpl });
  assert.equal(status, 500);
  assert.equal(body.error, MISSING_KEY);
  assert.deepEqual(hits, { news: 0, yahoo: 0, gemini: 0 });
});

test('runScan happy path', async () => {
  const { fetchImpl, hits } = fakeFetch();
  const { status, body } = await runScan({ geminiKey: 'k', fetchImpl });
  assert.equal(status, 200);
  assert.equal(hits.gemini, 1);
  assert.equal(body.calls.length, 1);
  assert.equal(body.calls[0].triggerHeadline, 'Brent jumps 3% on Hormuz tension');
  assert.equal(body.calls[0].entryZone, '300-303');
  assert.equal(body.headlineCount, 1, 'same headline from 5 topics is deduped');
  assert.equal(body.pricesFetched, 14);
  assert.equal(body.pricesTotal, 14);
});

test('runScan with every price failing still returns calls with null levels', async () => {
  const { fetchImpl } = fakeFetch({ yahoo: async () => ({ ok: false, status: 429, json: async () => ({}) }) });
  const { status, body } = await runScan({ geminiKey: 'k', fetchImpl });
  assert.equal(status, 200);
  assert.equal(body.pricesFetched, 0);
  assert.equal(body.calls[0].entryZone, null);
  assert.equal(body.calls[0].stopLoss, null);
});

test('runScan passes Gemini 429 through', async () => {
  const message = 'Quota exceeded for metric: generate_content_free_tier_requests, limit: 15\nPlease retry in 3s.';
  const { fetchImpl } = fakeFetch({ gemini: async () => ({ ok: false, status: 429, json: async () => ({ error: { code: 429, message } }) }) });
  const { status, body } = await runScan({ geminiKey: 'k', fetchImpl });
  assert.equal(status, 429);
  assert.equal(body.isQuotaError, true);
  assert.equal(body.isAuthError, false);
  assert.equal(body.error, message);
});

test('runScan maps an invalid key to the missing-key copy as auth error', async () => {
  const { fetchImpl } = fakeFetch({ gemini: async () => ({ ok: false, status: 400, json: async () => ({ error: { message: 'API key not valid. Please pass a valid API key.' } }) }) });
  const { status, body } = await runScan({ geminiKey: 'bad', fetchImpl });
  assert.equal(status, 400);
  assert.equal(body.isAuthError, true);
  assert.equal(body.error, MISSING_KEY);
});

test('runScan returns 502 when no news', async () => {
  const { fetchImpl, hits } = fakeFetch({ news: async () => { throw new Error('offline'); } });
  const { status, body } = await runScan({ geminiKey: 'k', fetchImpl });
  assert.equal(status, 502);
  assert.match(body.error, /No news fetched/);
  assert.equal(hits.gemini, 0);
});

test('runScan returns 502 when the model answers without a JSON array', async () => {
  const { fetchImpl } = fakeFetch({ gemini: async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'No trades today.' }] } }] }) }) });
  const { status, body } = await runScan({ geminiKey: 'k', fetchImpl });
  assert.equal(status, 502);
  assert.match(body.error, /JSON array/);
});

test('runScan does not hang on a stuck upstream', async () => {
  const stuck = (url, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)));
  const { fetchImpl } = fakeFetch({ yahoo: stuck });
  const started = Date.now();
  const { status, body } = await runScan({ geminiKey: 'k', fetchImpl, timeoutMs: 50 });
  assert.ok(Date.now() - started < 1000, 'resolved within 1 s');
  assert.equal(status, 200);
  assert.equal(body.pricesFetched, 0);
});

test('a successful scan saves calls under scan:<date>', async () => {
  const { fetchImpl } = fakeFetch();
  const saved = [];
  const store = { set: async (key, value) => { saved.push([key, value]); } };
  const { status, body } = await runScan({ geminiKey: 'k', fetchImpl, store, dateKey: '2026-12-14' });
  assert.equal(status, 200);
  assert.equal(saved.length, 1);
  assert.equal(saved[0][0], 'scan:2026-12-14');
  assert.deepEqual(saved[0][1], body.calls);
});

test('a store failure does not fail the scan', async () => {
  const { fetchImpl } = fakeFetch();
  const store = { set: async () => { throw new Error('Redis 500'); } };
  const errors = [];
  const orig = console.error;
  console.error = (...a) => errors.push(a);
  try {
    const { status } = await runScan({ geminiKey: 'k', fetchImpl, store, dateKey: '2026-12-14' });
    assert.equal(status, 200);
  } finally { console.error = orig; }
  assert.equal(errors.length, 1);
});

test('no store still scans', async () => {
  const { fetchImpl } = fakeFetch();
  const { status } = await runScan({ geminiKey: 'k', fetchImpl, store: null });
  assert.equal(status, 200);
});
