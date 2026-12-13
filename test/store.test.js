import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../api/_lib/store.js';

const env = { KV_REST_API_URL: 'https://x.upstash.io', KV_REST_API_TOKEN: 't' };

// Records the last request; answers with the given Redis result.
function fake(result, { ok = true, status = 200 } = {}) {
  const seen = {};
  const fetchImpl = async (url, init) => {
    Object.assign(seen, { url, init });
    return { ok, status, json: async () => ({ result }) };
  };
  return { fetchImpl, seen };
}

test('createStore returns null without url or token', () => {
  assert.equal(createStore({}), null);
  assert.equal(createStore({ KV_REST_API_URL: 'https://x.upstash.io' }), null);
});

test('UPSTASH_REDIS_REST_* names work too', () => {
  assert.notEqual(createStore({ UPSTASH_REDIS_REST_URL: 'https://x.upstash.io', UPSTASH_REDIS_REST_TOKEN: 't' }), null);
});

test('set posts a SET command with bearer auth and JSON value', async () => {
  const { fetchImpl, seen } = fake('OK');
  await createStore(env, fetchImpl).set('scan:2026-12-14', [{ a: 1 }]);
  assert.equal(seen.url, 'https://x.upstash.io');
  assert.equal(seen.init.method, 'POST');
  assert.equal(seen.init.headers.Authorization, 'Bearer t');
  assert.deepEqual(JSON.parse(seen.init.body), ['SET', 'scan:2026-12-14', '[{"a":1}]']);
});

test('get decodes the stored JSON, null when missing', async () => {
  assert.deepEqual(await createStore(env, fake('{"x":2}').fetchImpl).get('a'), { x: 2 });
  assert.equal(await createStore(env, fake(null).fetchImpl).get('a'), null);
});

test('mget decodes values and keeps nulls', async () => {
  const { fetchImpl, seen } = fake(['[1]', null]);
  assert.deepEqual(await createStore(env, fetchImpl).mget(['a', 'b']), [[1], null]);
  assert.deepEqual(JSON.parse(seen.init.body), ['MGET', 'a', 'b']);
});

test('a non-ok response throws with the status', async () => {
  await assert.rejects(createStore(env, fake(null, { ok: false, status: 401 }).fetchImpl).get('a'), /Redis 401/);
});
