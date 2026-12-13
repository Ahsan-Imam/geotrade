# Weekly Accuracy Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Save each scan's suggestions on the server, judge them every weekday after the close with a Vercel cron, and show a WEEKLY tab with "X of Y right" per week.

**Architecture:** Upstash Redis (REST via `fetch`, no SDK) holds `scan:<date>` and `result:<date>`. `runScan` writes the day's calls; a cron-triggered `runJudge` fetches Yahoo daily bars and writes verdicts; `GET /api/results` feeds a new React screen. Pure logic lives in `api/_lib/` with `node:test` tests, the same pattern as the scan.

**Tech Stack:** React 19 + Vite, Vercel Node functions (Web `Request`/`Response`), Upstash Redis REST, Yahoo chart endpoint, `node:test`.

**Spec:** docs/superpowers/specs/2026-12-14-weekly-accuracy-design.md

## Global Constraints

- No new npm dependencies. All network calls take an injectable `fetchImpl`.
- Right when `|real − target| ≤ 10% × |target − entry|`; BUY uses the day's high, SELL the day's low; entry = middle of `entryZone`.
- Every suggestion counts (confirmed or skipped). No levels, a zero move, or no Yahoo bar → `'not judged'`, left out of the count.
- Date keys are IST `YYYY-MM-DD` (`new Date(ms + 19800000).toISOString().slice(0, 10)`), matching `getTodayKey()` in the browser.
- Store env vars: read `KV_REST_API_URL`/`KV_REST_API_TOKEN`, falling back to `UPSTASH_REDIS_REST_URL`/`UPSTASH_REDIS_REST_TOKEN`.
- Cron: `vercel.json` `{ "crons": [{ "path": "/api/judge", "schedule": "0 11 * * 1-5" }] }`; `/api/judge` needs `Authorization: Bearer ${CRON_SECRET}`.
- Judging never calls Gemini.
- Copy: store missing → `Storage is not set up. Add Upstash Redis to the Vercel project.`; today unjudged → `Checked after 4:30 PM IST`.

## Review Focus

1. Yahoo fails for a stock during the cron → that date is not written, so the next run retries it (Task 4 test).
2. Real price exactly 10% of the move from the target (float edge, e.g. 310.40 vs 311 on a 6 move) → right (Task 2 test).
3. Judge run before 15:30 IST (manual or dev trigger) → today is skipped, not judged on a half-day bar (Task 4 test).
4. Store env vars missing → scan still returns 200; `/api/results` returns 503 with the copy above (Task 3 and 5 tests).
5. A scan saved on Saturday/Sunday → no bar, its items are `'not judged'` and it groups into that week (Task 2 and 6 tests).

---

### Task 1: Redis store

**Files:**
- Create: `api/_lib/store.js`
- Test: `test/store.test.js`

**Interfaces:**
- Produces: `createStore(env, fetchImpl = fetch) -> null | { get(key): Promise<any|null>, set(key, value): Promise<void>, mget(keys: string[]): Promise<(any|null)[]> }`. Values are JSON-encoded on write and decoded on read. Returns `null` when the URL or token is missing.

- [ ] **Step 1: Write the failing tests**

```js
test('createStore returns null without url or token', () => {
  assert.equal(createStore({}), null);
  assert.equal(createStore({ KV_REST_API_URL: 'https://x.upstash.io' }), null);
});
test('set posts a SET command with bearer auth and JSON value', async () => {
  // fake fetch records (url, init); returns { ok: true, json: async () => ({ result: 'OK' }) }
  await createStore({ KV_REST_API_URL: 'https://x.upstash.io', KV_REST_API_TOKEN: 't' }, fake).set('scan:2026-12-14', [{ a: 1 }]);
  assert.equal(seen.url, 'https://x.upstash.io');
  assert.equal(seen.init.headers.Authorization, 'Bearer t');
  assert.deepEqual(JSON.parse(seen.init.body), ['SET', 'scan:2026-12-14', '[{"a":1}]']);
});
test('mget decodes values and keeps nulls', async () => {
  // fake returns { result: ['[1]', null] } for ['MGET', 'a', 'b']
  assert.deepEqual(await store.mget(['a', 'b']), [[1], null]);
});
test('UPSTASH_REDIS_REST_* names work too', ...); // createStore non-null
test('a non-ok response throws with the status', async () => {
  await assert.rejects(store.get('a'), /Redis 401/);
});
```

- [ ] **Step 2: Run, expect FAIL** — `node --test test/store.test.js` → "Cannot find module …/store.js".
- [ ] **Step 3: Implement `createStore`** — one helper `cmd(args)` POSTs `JSON.stringify(args)` to the URL with `Authorization: Bearer <token>` and `AbortSignal.timeout(8000)`, throws `new Error(\`Redis ${res.status}\`)` when not ok, returns `(await res.json()).result`.
- [ ] **Step 4: Run, expect PASS** — `npm test` → all pass.
- [ ] **Step 5: Commit** — `git add api/_lib/store.js test/store.test.js && git commit -m "feat: add Upstash Redis REST store"`

### Task 2: Judging logic

**Files:**
- Create: `api/_lib/judge.js`
- Modify: `api/_lib/analyze.js:100-106` (`levelsOk` uses the shared parser)
- Test: `test/judge.test.js`

**Interfaces:**
- Produces (analyze.js): `entryBounds(entryZone) -> [low, high] | null` (null unless both finite and low ≤ high; single number → `[n, n]`). `levelsOk` uses it; its existing tests must stay green.
- Produces (judge.js): `istDateKey(date: Date) -> 'YYYY-MM-DD'`; `dailyBars(json) -> { [date]: { high, low } }`; `judgeCall(call, bar | undefined) -> { id, stock, action, entry, target, real, move, error, verdict: 'right'|'wrong'|'not judged', reason? }` (`reason` set only when not judged: `'no levels'`, `'no move'`, `'no price data'`).

- [ ] **Step 1: Write the failing tests**

```js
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
  const r = judgeCall(sell, { high: 305, low: 289 });   // entry 301.5, move 11.5, error 1
  assert.equal(r.verdict, 'right'); assert.equal(r.entry, 301.5); assert.equal(r.real, 289);
  assert.equal(judgeCall(sell, { high: 305, low: 288.8 }).verdict, 'wrong');
  assert.equal(judgeCall(sell, { high: 305, low: 291.2 }).verdict, 'wrong');
});
test('not judged: no levels, no move, no bar', () => {
  assert.equal(judgeCall({ ...buy, entryZone: null, target: null }, { high: 1, low: 1 }).reason, 'no levels');
  assert.equal(judgeCall({ ...buy, target: '305' }, { high: 1, low: 1 }).reason, 'no move');
  assert.equal(judgeCall(buy, undefined).reason, 'no price data');
});
test('dailyBars keys by IST date and skips null bars', () => {
  const ts = [Date.UTC(2026, 11, 11, 3, 45) / 1000, Date.UTC(2026, 11, 12, 3, 45) / 1000];
  const json = { chart: { result: [{ timestamp: ts, indicators: { quote: [{ high: [306.75, null], low: [295, null] }] } }] } };
  assert.deepEqual(dailyBars(json), { '2026-12-11': { high: 306.75, low: 295 } });
});
test('istDateKey rolls over at IST midnight', () => {
  assert.equal(istDateKey(new Date(Date.UTC(2026, 11, 13, 18, 30))), '2026-12-14');
});
test('entryBounds parses ranges and single numbers', () => {
  assert.deepEqual(entryBounds('300-303'), [300, 303]);
  assert.deepEqual(entryBounds('305'), [305, 305]);
  assert.equal(entryBounds(null), null);
});
```

- [ ] **Step 2: Run, expect FAIL** — `node --test test/judge.test.js` → module not found.
- [ ] **Step 3: Implement** — compare with a tolerance of `0.1 * |move| + 1e-6` (float edge: `311 - 310.4` is `0.6000000000000227`). `dailyBars` returns `{}` for a missing result.
- [ ] **Step 4: Run, expect PASS** — `npm test` → all pass (analyze tests included).
- [ ] **Step 5: Commit** — `git commit -m "feat: add suggestion judging rule"` (judge.js, analyze.js, test).

### Task 3: Save each scan's calls

**Files:**
- Modify: `api/_lib/scan.js`, `api/scan.js`
- Test: `test/scan.test.js`

**Interfaces:**
- Consumes: `createStore` (Task 1), `istDateKey` (Task 2).
- Produces: `runScan({ ..., store = null, dateKey = istDateKey(new Date()) })` writes `scan:<dateKey>` = the finalized `calls` (also when empty) before returning 200. A rejected `set` is `console.error`-logged and the 200 is still returned. `api/scan.js` passes `store: createStore(process.env)`.

- [ ] **Step 1: Write the failing tests** — `'a successful scan saves calls under scan:<date>'` (fake store records `set` args; assert key `'scan:2026-12-14'` and value deep-equals `body.calls`); `'a store failure does not fail the scan'` (`set` rejects → status 200); `'no store still scans'` (existing tests cover it; assert one explicitly with `store: null`).
- [ ] **Step 2: Run, expect FAIL** — `node --test test/scan.test.js` → first test fails (no `set` call).
- [ ] **Step 3: Implement** in `runScan` after `finalizeCalls`.
- [ ] **Step 4: Run, expect PASS** — `npm test`.
- [ ] **Step 5: Commit** — `git commit -m "feat: save each scan's calls to the store"`

### Task 4: Daily judge run and cron route

**Files:**
- Modify: `api/_lib/judge.js` (add `runJudge`)
- Create: `api/judge.js`, `vercel.json`
- Test: `test/judge.test.js`

**Interfaces:**
- Consumes: `createStore`, `judgeCall`, `dailyBars`, `istDateKey`, `WATCHLIST` (name → symbol).
- Produces: `runJudge({ store, fetchImpl = fetch, now = new Date(), timeoutMs = 8000 }) -> { status, body }`. Body `{ judged: string[] }` on 200; `store` null → 503 with the Global Constraints copy.
- Behaviour: candidate dates = the 7 IST dates ending today, minus today when the IST time is before 15:30. One `mget` for their `scan:` and `result:` keys. For dates with a scan and no result, collect stocks, fetch `…/chart/<SYMBOL>.NS?range=1mo&interval=1d` once per stock (same UA header as `prices.js`). A date where any of its stocks' fetch failed (throw or non-ok) is skipped and retried next run. Others: `set('result:<date>', { date, judgedAt: now.toISOString(), items })`.
- `api/judge.js`: `export async function GET(request)` → 401 `{ error: 'Unauthorized' }` unless `CRON_SECRET` is set and `authorization` equals `Bearer ${CRON_SECRET}`; else `runJudge({ store: createStore(process.env) })`.

- [ ] **Step 1: Write the failing tests** (fake store backed by a `Map`; fake Yahoo returning bars for 2026-12-14):
  - `'judges a past scan and writes result:<date>'` — `now` = 2026-12-14 11:00 UTC; store has `scan:2026-12-14` with `buy`; result items[0].verdict `'right'` for high 311; `body.judged` = `['2026-12-14']`.
  - `'skips today before 15:30 IST'` — `now` = 2026-12-14 09:59 UTC (15:29 IST) → no `result:` written.
  - `'already judged dates are left alone'` — existing `result:` → no Yahoo call.
  - `'a Yahoo failure leaves the date for the next run'` — Yahoo 500 → no `result:` written, 200 returned.
  - `'fetches each stock once across dates'` — two dates, same stock → 1 Yahoo hit.
  - `'GET /api/judge rejects a wrong secret'` — `process.env.CRON_SECRET = 's'`; `GET(new Request('http://x/api/judge', { headers: { authorization: 'Bearer nope' } }))` → 401.
- [ ] **Step 2: Run, expect FAIL** — `runJudge` not exported.
- [ ] **Step 3: Implement** `runJudge`, `api/judge.js`, and `vercel.json` with the exact cron from Global Constraints.
- [ ] **Step 4: Run, expect PASS** — `npm test`.
- [ ] **Step 5: Commit** — `git commit -m "feat: daily judge cron for saved suggestions"`

### Task 5: Results route and local dev routes

**Files:**
- Create: `api/results.js`
- Modify: `api/_lib/judge.js` (add `getResults`), `vite.config.js`, `README.md`
- Test: `test/judge.test.js`

**Interfaces:**
- Produces: `getResults({ store, now = new Date() }) -> { status, body }` — 200 `{ results }`: non-null `result:` entries for the 56 IST dates ending today, newest first (one `mget`); `store` null → 503 with the copy. `api/results.js`: `export async function GET()`.
- `vite.config.js`: the dev plugin serves `/api/scan` (POST), `/api/judge` (GET, no secret in dev) and `/api/results` (GET) from the same `_lib` functions, passing `createStore(loadEnv(mode, cwd, ''))`; wraps each handler in try/catch → 500 `{ error: err.message }`.

- [ ] **Step 1: Write the failing tests** — `'getResults returns saved results newest first'`; `'getResults without a store is 503 with setup copy'`.
- [ ] **Step 2: Run, expect FAIL**.
- [ ] **Step 3: Implement**; README gains a "Weekly accuracy" section: add Upstash Redis from the Vercel project's Storage tab (free plan; no card), `npx vercel env add CRON_SECRET`, redeploy, `npx vercel env pull .env` for local, and `curl localhost:5173/api/judge` to judge locally.
- [ ] **Step 4: Run, expect PASS** — `npm test`; `npx vite build` → OK.
- [ ] **Step 5: Commit** — `git commit -m "feat: results route and local dev routes"`

### Task 6: WEEKLY tab

**Files:**
- Create: `src/services/weekly.js`, `src/screens/WeeklyScreen.jsx`
- Modify: `src/App.jsx` (case `'weekly'`), `src/components/NavBar.jsx` (item `{ key: 'weekly', label: 'WEEKLY', icon: '▤' }` after HISTORY)
- Test: `test/weekly.test.js`

**Interfaces:**
- Consumes: `GET /api/results` → `{ results }`; `getTodayKey()`.
- Produces: `groupByWeek(results) -> [{ weekStart: 'YYYY-MM-DD' (Monday), right, judged, days: [{ date, items }] }]`, newest week first, days newest first; `judged` counts only `'right'`/`'wrong'`.

- [ ] **Step 1: Write the failing tests** — `'groups Mon–Sun into the week starting Monday'` (2026-12-14 Mon and 2026-12-19 Sat → one week `'2026-12-14'`; 2026-12-11 Fri → week `'2026-12-07'`); `'counts right of judged, ignoring not judged'` (items right, wrong, not judged → right 1, judged 2).
- [ ] **Step 2: Run, expect FAIL** — `node --test test/weekly.test.js`.
- [ ] **Step 3: Implement** `groupByWeek`, then `WeeklyScreen`: fetch on mount; loading line; error → show `body.error`. Per week: header `Week of 14 Dec · 7 of 12 right (58%)` (no `%` when judged is 0). Per suggestion row: stock, BUY/SELL, `formatLevel(target)`, real high/low, ✓ / ✗ / — with reason. If today has no result yet: `Checked after 4:30 PM IST`. Match the existing screens' inline styles and CSS variables.
- [ ] **Step 4: Run, expect PASS** — `npm test`; `npx vite build`; `npx oxlint src api` → no new warnings.
- [ ] **Step 5: Verify in the browser** — dev server, stub `/api/results` with one week of data, open WEEKLY, confirm header and rows; 0 console errors.
- [ ] **Step 6: Commit** — `git commit -m "feat: weekly accuracy tab"`
