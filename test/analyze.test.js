import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPrompt, callGemini, parseCallsText, levelsOk, finalizeCalls } from '../api/_lib/analyze.js';

const headlines = [
  { id: 'h1', title: 'Brent jumps 3% on Hormuz tension', link: 'https://news.google.com/a1', source: 'Mint', pubDate: 'Sun, 13 Dec 2026 10:00:00 GMT' },
  { id: 'h2', title: 'OMC shares slide as crude climbs', link: 'https://news.google.com/a2', source: 'Business Standard', pubDate: 'Sun, 13 Dec 2026 11:00:00 GMT' },
];
const prices = { BPCL: { price: 302, prevClose: 298 }, ONGC: { price: 219.29, prevClose: 221.4 } };

// Real generateContent success shape: candidates[0].content.parts[].text
const geminiOk = (text) => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text }], role: 'model' }, finishReason: 'STOP' }], modelVersion: 'gemini-3-flash-preview' }) });

test('buildPrompt lists headline ids, prices and missing prices', () => {
  const p = buildPrompt(headlines, prices, 'Monday, 14 December 2026');
  assert.ok(p.includes('[h1] Brent jumps 3% on Hormuz tension (Mint, Sun, 13 Dec 2026 10:00:00 GMT)'));
  assert.ok(p.includes('BPCL: 302 (prev close 298)'));
  assert.ok(p.includes('HPCL: no price'));
  assert.ok(p.includes('Monday, 14 December 2026'));
  assert.ok(!/web search/i.test(p));
});

test('callGemini sends no tools and keeps the key out of the URL', async () => {
  let req;
  const text = await callGemini('PROMPT', 'secret-key', async (url, init) => { req = { url, init }; return geminiOk('[]'); });
  assert.equal(text, '[]');
  assert.ok(req.url.includes('gemini-flash-latest:generateContent'));
  assert.ok(!req.url.includes('key='));
  assert.equal(req.init.headers['x-goog-api-key'], 'secret-key');
  const body = JSON.parse(req.init.body);
  assert.equal('tools' in body, false);
  assert.equal(body.generationConfig.maxOutputTokens, 8192);
  assert.equal('temperature' in body.generationConfig, false);
  assert.ok(JSON.stringify(body.contents).includes('PROMPT'));
});

test('callGemini joins multiple text parts', async () => {
  const res = { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: '[{"a"' }, { text: ':1}]' }] } }] }) };
  assert.equal(await callGemini('p', 'k', async () => res), '[{"a":1}]');
});

test('callGemini passes 429 through', async () => {
  const res = { ok: false, status: 429, json: async () => ({ error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded for metric: x, limit: 0' } }) };
  await assert.rejects(callGemini('p', 'k', async () => res), (err) => {
    assert.equal(err.status, 429);
    assert.equal(err.isQuotaError, true);
    assert.equal(err.isAuthError, false);
    assert.ok(err.message.includes('limit: 0'));
    return true;
  });
});

test('callGemini flags an invalid key as auth error', async () => {
  const res = { ok: false, status: 400, json: async () => ({ error: { code: 400, status: 'INVALID_ARGUMENT', message: 'API key not valid. Please pass a valid API key.' } }) };
  await assert.rejects(callGemini('p', 'bad', async () => res), (err) => err.isAuthError === true && err.isQuotaError === false && err.status === 400);
});

test('parseCallsText handles fences and prose', () => {
  assert.deepEqual(parseCallsText('Here you go:\n```json\n[{"a":1}]\n```\nThanks [x]'), [{ a: 1 }]);
});

test('parseCallsText keeps brackets inside strings', () => {
  assert.deepEqual(parseCallsText('[{"reason":"range [300-310] holds"}]'), [{ reason: 'range [300-310] holds' }]);
});

test('parseCallsText throws when there is no array', () => {
  assert.throws(() => parseCallsText('Sorry, no trades today.'), /Model did not return a JSON array/);
});

test('levelsOk', () => {
  const buy = { action: 'BUY', entryZone: '300-303', target: '315', stopLoss: '295' };
  assert.equal(levelsOk(buy, 302), true);
  assert.equal(levelsOk(buy, 320), false, 'entry more than 3% from price');
  assert.equal(levelsOk({ ...buy, stopLoss: '310' }, 302), false, 'BUY stop above entry');
  assert.equal(levelsOk({ ...buy, target: '299' }, 302), false, 'BUY target below entry');
  const sell = { action: 'SELL', entryZone: '300-303', target: '290', stopLoss: '308' };
  assert.equal(levelsOk(sell, 301), true);
  assert.equal(levelsOk({ ...sell, stopLoss: '298' }, 301), false, 'SELL stop below entry');
  assert.equal(levelsOk({ ...buy, entryZone: 'around 300' }, 302), false, 'unparseable entry');
  assert.equal(levelsOk({ ...buy, entryZone: '301' }, 302), true, 'single-number entry');
});

const raw = (over = {}) => ({ stock: 'BPCL', action: 'SELL', entryZone: '300-303', target: '290', stopLoss: '308', confidence: 78, reason: 'Crude up squeezes OMC margins', headlineId: 'h2', ...over });

test('finalizeCalls maps headlines and drops unknown ids', () => {
  const out = finalizeCalls([raw(), raw({ headlineId: 'h99' })], headlines, prices);
  assert.equal(out.length, 1);
  assert.equal(out[0].triggerHeadline, 'OMC shares slide as crude climbs');
  assert.equal(out[0].triggerLink, 'https://news.google.com/a2');
  assert.equal(out[0].triggerSource, 'Business Standard');
  assert.equal(out[0].price, 302);
  assert.equal(out[0].prevClose, 298);
  assert.equal(out[0].entryZone, '300-303');
  assert.equal(out[0].status, 'pending');
  assert.ok(out[0].id && out[0].generatedAt);
});

test('finalizeCalls blanks levels without a price or when the check fails', () => {
  const out = finalizeCalls([raw({ stock: 'HPCL' }), raw({ stock: 'ONGC' })], headlines, prices);
  assert.equal(out.length, 2);
  for (const c of out) {
    assert.ok(c.stock && c.action);
    assert.equal(c.entryZone, null);
    assert.equal(c.target, null);
    assert.equal(c.stopLoss, null);
  }
  assert.equal(out[0].price, null, 'HPCL had no price');
  assert.equal(out[1].price, 219.29, 'ONGC price kept even though its levels failed the check');
});

test('finalizeCalls drops off-watchlist and action-less calls and clamps confidence', () => {
  const out = finalizeCalls([
    raw({ stock: 'TCS' }),
    raw({ action: undefined }),
    raw({ action: 'HOLD' }),
    raw({ stock: 'bpcl', confidence: 120 }),
    raw({ confidence: 10, action: 'sell' }),
  ], headlines, prices);
  assert.equal(out.length, 2);
  assert.equal(out[0].stock, 'BPCL', 'name normalized to watchlist spelling');
  assert.equal(out[0].confidence, 95);
  assert.equal(out[1].confidence, 50);
  assert.equal(out[1].action, 'SELL');
});

test('parseCallsText skips bracketed headline ids in prose before the JSON', () => {
  assert.deepEqual(parseCallsText('Based on [h1], here:\n[{"a":1}]'), [{ a: 1 }]);
  assert.deepEqual(parseCallsText('Calls (see headline [h1] and [h2):[{"a":2}]'), [{ a: 2 }]);
});

test('callGemini does not treat a non-key 400 as an auth error', async () => {
  const res = { ok: false, status: 400, json: async () => ({ error: { code: 400, status: 'FAILED_PRECONDITION', message: 'User location is not supported for the API use.' } }) };
  await assert.rejects(callGemini('p', 'k', async () => res), (err) => err.isAuthError === false && err.message.includes('location'));
});
