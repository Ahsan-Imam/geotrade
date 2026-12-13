// Upstash Redis over its REST API (one JSON command per POST), so no SDK dependency.
// Vercel's Marketplace integration injects KV_REST_API_*; a plain Upstash database uses UPSTASH_REDIS_REST_*.
export function createStore(env, fetchImpl = fetch) {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;

  const cmd = async (args) => {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`Redis ${res.status}`);
    return (await res.json()).result;
  };
  const decode = (v) => (v == null ? null : JSON.parse(v));

  return {
    get: async (key) => decode(await cmd(['GET', key])),
    set: async (key, value) => { await cmd(['SET', key, JSON.stringify(value)]); },
    mget: async (keys) => (await cmd(['MGET', ...keys])).map(decode),
  };
}
