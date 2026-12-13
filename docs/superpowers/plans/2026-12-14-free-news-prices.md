# Free news + prices, Gemini analyzes only — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Scans run on a free Gemini key: a Vercel function fetches Google News RSS headlines and Yahoo prices, then makes one tool-free Gemini call and returns checked trade calls.

**Architecture:** Pure server modules in `api/_lib/` (Vercel ignores `_`-prefixed paths as routes) take an injected `fetchImpl`, so they are unit-testable with `node --test`. `api/scan.js` is the Vercel entry; a dev-only Vite middleware serves the same `runScan` locally. The browser just POSTs `/api/scan`; the key screen and all API-key state are removed.

**Tech Stack:** React 19 + Vite 8, Vercel Node functions (Web `Request`/`Response` handler), Node 24 built-in `node:test` + `node:assert/strict` (no new dependencies), raw `fetch`.

**Spec:** `docs/superpowers/specs/2026-12-14-free-news-prices-design.md`

## Global Constraints

- No new npm dependencies (runtime or dev). RSS parsing is a small regex parser.
- Model is the alias `gemini-flash-latest` (owner decision). Endpoint `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent`.
- Gemini request: no `tools`; key only in the `x-goog-api-key` header, never in the URL; `maxOutputTokens: 8192`; no `temperature`/`topP`. Omit `thinkingConfig`: the REST field is unverified, and a rejected field would 400 every scan. A follow-up once a real scan works.
- Exactly one Gemini request per scan.
- Key is `process.env.GEMINI_API_KEY` (never `VITE_*`). Locally it comes from an untracked `.env`.
- News URL: `https://news.google.com/rss/search?q=<encoded query>+when:1d&hl=en-IN&gl=IN&ceid=IN:en`; keep ≤ 8 headlines per topic.
- Price URL: `https://query1.finance.yahoo.com/v8/finance/chart/<SYMBOL>.NS?range=1d&interval=1d` with header `User-Agent: Mozilla/5.0`.
- Every upstream fetch has a timeout (default 8000 ms, via `AbortSignal.timeout`).
- Missing-key error copy, exact: `Gemini key on the server is missing or invalid. Set GEMINI_API_KEY in Vercel.`
- Level check: blank levels (set `entryZone`, `target`, `stopLoss` to `null`) when there is no price, either entry bound is more than 3% from price, or order is wrong (BUY: stop < entryLow ≤ entryHigh < target; SELL: target < entryLow ≤ entryHigh < stop).
- Commit on branch `feat/free-news-prices`, not `main` (only with the owner's OK to commit).

## Review Focus

1. Gemini wraps the JSON in ```` ```json ```` fences or adds prose before or after it. Parse the first complete JSON array, not a greedy `[...]` match. Test in Task 3 (`parseCallsText`).
2. Google News titles carry HTML entities (`&amp;`, `&#39;`, `&quot;`) and a trailing ` - Source` suffix. Show them decoded and without the suffix. Test in Task 1.
3. Yahoo answers 200 with `chart.result: null` or `chart.error` for a bad symbol, or answers non-200. That stock has no price and the scan carries on. Test in Task 2.
4. An upstream hangs. The scan must fail or degrade within the timeout, not hang the function. Test in Task 4 (a fetch that never resolves plus `timeoutMs: 50`).
5. Gemini returns a call for a stock outside the watchlist, with a missing `action`, or with `confidence` out of range. Drop the first two and clamp confidence to 50–95. Test in Task 3.

---

### Task 1: Shared config, test runner and news fetcher

**Files:**
- Create: `api/_lib/config.js`, `api/_lib/news.js`
- Create: `test/news.test.js`
- Modify: `package.json` (add `"test": "node --test test/"`)

**Interfaces:**
- Produces:
  - `config.js`: `export const MODEL = 'gemini-flash-latest'`. `export const WATCHLIST: {name: string, symbol: string}[]` with exactly these 14 entries: BPCL→BPCL, HPCL→HINDPETRO, IOC→IOC, INDIGO→INDIGO, ASIAN PAINTS→ASIANPAINT, BERGER PAINTS→BERGEPAINT, APOLLO TYRES→APOLLOTYRE, MRF→MRF, BAJAJ FINANCE→BAJFINANCE, LT FINANCE→LTF, ONGC→ONGC, OIL INDIA→OIL, ULTRATECH CEMENT→ULTRACEMCO, LT→LT. `export const TOPICS: string[]` with 5 queries: `crude oil Brent price`, `Iran Hormuz Middle East`, `OPEC supply`, `India petrol diesel fuel prices`, and one built from watchlist company names joined with ` OR `.
  - `news.js`: `newsUrl(query: string) → string`. `parseRss(xml: string) → {title, link, source, pubDate}[]`. `fetchHeadlines(fetchImpl, {timeoutMs = 8000} = {}) → Promise<{id, title, link, source, pubDate}[]>`. Ids are `h1…hN` in output order.

- [ ] **Step 1: Write failing tests in `test/news.test.js`**

  - `parseRss decodes entities and strips source suffix`: an item `<title>Oil &amp; gas jumps &#39;sharply&#39; - The Times of India</title>` with `<source url="x">The Times of India</source>` gives `title === "Oil & gas jumps 'sharply'"` and `source === 'The Times of India'`. `link` and `pubDate` are copied.
  - `parseRss returns [] for a feed with no items`.
  - `newsUrl adds past-day filter and India edition`: the result contains `when%3A1d` or `when:1d`, plus `gl=IN` and `ceid=IN:en`.
  - `fetchHeadlines dedupes, caps 8 per topic, numbers ids`: a fake `fetchImpl` returns, for every topic, 10 items whose titles overlap across topics. Assert no duplicate titles, at most 8 from any topic, and `ids[0] === 'h1'` with ids consecutive.
  - `fetchHeadlines skips a failing topic`: one topic's fetch rejects. Results still come from the others.
  - `fetchHeadlines throws when every topic fails`: `assert.rejects(..., /No news fetched/)`.

- [ ] **Step 2: Run `npm test`.** Expected: FAIL, cannot find module `../api/_lib/news.js`.
- [ ] **Step 3: Implement `config.js` and `news.js`** to the interfaces above. Fetch topics with `Promise.allSettled`. Decode `&amp; &lt; &gt; &quot; &#39;` and numeric `&#NNN;`. Strip the suffix only when the title ends with `' - ' + source`.
- [ ] **Step 4: Run `npm test`.** Expected: all news tests PASS.
- [ ] **Step 5: Commit** `feat: add Google News RSS headline fetcher`.

### Task 2: Yahoo price fetcher

**Files:**
- Create: `api/_lib/prices.js`, `test/prices.test.js`

**Interfaces:**
- Consumes: `WATCHLIST` from `config.js`.
- Produces: `parseChart(json) → {price: number, prevClose: number} | null`. `fetchPrices(fetchImpl, {timeoutMs = 8000} = {}) → Promise<Record<name, {price, prevClose}>>`, keyed by the WATCHLIST `name` and holding only the stocks that succeeded.

- [ ] **Step 1: Write failing tests in `test/prices.test.js`**

  - `parseChart reads price and previous close`: `{chart:{result:[{meta:{regularMarketPrice:305,chartPreviousClose:300}}]}}` gives `{price:305, prevClose:300}`. Use `meta.previousClose ?? meta.chartPreviousClose`.
  - `parseChart returns null for chart.error or null result` (Review Focus 3).
  - `fetchPrices requests .NS symbols with a User-Agent`: the fake fetch records URLs and headers. Assert 14 calls, one URL ending `ULTRACEMCO.NS?range=1d&interval=1d`, and headers including `User-Agent`.
  - `fetchPrices omits failed stocks`: the BPCL fetch returns status 500 and HPCL rejects. The result lacks `BPCL` and `HPCL` and has the other 12.

- [ ] **Step 2: Run `npm test`.** Expected: FAIL on the missing module.
- [ ] **Step 3: Implement `prices.js`** with `Promise.allSettled` over WATCHLIST.
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: add Yahoo Finance price fetcher`.

### Task 3: Prompt, Gemini call, and call checking

**Files:**
- Create: `api/_lib/analyze.js`, `test/analyze.test.js`

**Interfaces:**
- Consumes: `MODEL`, `WATCHLIST` from `config.js`; headline and price shapes from Tasks 1–2.
- Produces:
  - `buildPrompt(headlines, prices, today: string) → string`. It lists each headline as `[h3] title (source, pubDate)` and a price table `NAME: price (prev close X)`, or `NAME: no price`. Rules to state: use only the watchlist, base each call on one listed headline id, return `headlineId`, put levels near the given price, and set levels to null when the stock has no price. Output a JSON array of `{stock, action, entryZone, target, stopLoss, confidence, reason, headlineId}`. Port the analyst tone and rules from the current `SYSTEM_PROMPT` in `src/services/geminiService.js`, minus "use web search".
  - `callGemini(prompt, apiKey, fetchImpl, {timeoutMs = 8000} = {}) → Promise<string>` returns the response's joined `text` parts. On non-OK it throws an `Error` with `.status` (HTTP code) and `.message` = Google's `error.message`. It sets `.isQuotaError` (status 429 or message contains `Quota exceeded`) and `.isAuthError` (400/401/403 or the API-key strings the current `geminiService.js` checks).
  - `parseCallsText(text) → object[]` returns the first complete JSON array: strip code fences, scan for a balanced `[...]`, `JSON.parse`. It throws `Model did not return a JSON array` when none is found.
  - `levelsOk(call, price) → boolean`
  - `finalizeCalls(rawCalls, headlines, prices) → call[]`. Each output call has `{id, stock, action, entryZone, target, stopLoss, confidence, reason, triggerHeadline, triggerLink, triggerSource, price, prevClose, status:'pending', generatedAt}`.

- [ ] **Step 1: Write failing tests in `test/analyze.test.js`**

  - `callGemini sends no tools and keeps the key out of the URL`: the fake fetch captures the request. Assert the URL contains `gemini-flash-latest:generateContent` and not `key=`, the header `x-goog-api-key` equals the key, the body has no `tools`, and `generationConfig.maxOutputTokens === 8192`.
  - `callGemini passes 429 through`: the fake returns 429 with `{error:{message:'Quota exceeded for metric: x, limit: 0'}}`. The error has `status === 429`, `isQuotaError === true`, and a message containing `limit: 0`.
  - `parseCallsText handles fences and prose` (Review Focus 1): ``'Here you go:\n```json\n[{"a":1}]\n```\nThanks [x]'`` parses to `[{a:1}]`.
  - `levelsOk`: BUY `{entryZone:'300-303', target:'315', stopLoss:'295'}` at price 302 → true. Same with price 320 → false (more than 3% off). BUY with stopLoss `'310'` → false (wrong order). SELL `{entryZone:'300-303', target:'290', stopLoss:'308'}` at price 301 → true.
  - `finalizeCalls maps headlines and drops unknown ids`: `headlineId:'h2'` yields `triggerHeadline`/`triggerLink` from h2; `headlineId:'h99'` is dropped.
  - `finalizeCalls blanks levels without a price or when the check fails`: those calls keep `stock`/`action` but have `entryZone === null`, `target === null` and `stopLoss === null`.
  - `finalizeCalls drops off-watchlist and action-less calls and clamps confidence` (Review Focus 5): stock `'TCS'` is dropped; a missing action is dropped; `confidence: 120` → 95 and `10` → 50.

- [ ] **Step 2: Run `npm test`.** Expected: FAIL on the missing module.
- [ ] **Step 3: Implement `analyze.js`.** Parse levels with `parseFloat` on each side of the `-` in `entryZone`. Match stock names case-insensitively against WATCHLIST `name`. Make ids `${Date.now()}-${i}` as today.
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: add Gemini analysis with headline and level checks`.

### Task 4: Scan orchestrator, Vercel entry, local dev route

**Files:**
- Create: `api/_lib/scan.js`, `api/scan.js`, `test/scan.test.js`
- Modify: `vite.config.js`, `.gitignore` (add `.env`)

**Interfaces:**
- Consumes: `fetchHeadlines`, `fetchPrices`, `buildPrompt`, `callGemini`, `parseCallsText`, `finalizeCalls`.
- Produces: `runScan({geminiKey, fetchImpl = fetch, timeoutMs = 8000, today = <IST date string>}) → Promise<{status: number, body: object}>`. Success gives `status 200, body {calls, headlineCount, pricesFetched, pricesTotal: 14}`. Failure gives `body {error, isQuotaError, isAuthError}`, with `status` = the upstream status for Gemini errors, `500` when the key is missing, and `502` when there is no news. `api/scan.js` exports `async function POST()`, which calls `runScan({geminiKey: process.env.GEMINI_API_KEY})` and returns `Response.json(body, {status})`.

- [ ] **Step 1: Write failing tests in `test/scan.test.js`**, using a fake `fetchImpl` that routes by URL host (news, yahoo, gemini).

  - `runScan without a key returns 500 with exact copy`: `body.error` equals the Global Constraints string. Assert no fetch calls were made.
  - `runScan happy path`: 1 Gemini call exactly (count the hits), `status 200`, `calls.length > 0`, `pricesFetched === 14`.
  - `runScan with every price failing still returns calls with null levels` and `pricesFetched === 0`.
  - `runScan passes Gemini 429 through`: `status 429`, `body.isQuotaError === true`, and `body.error` is Google's message.
  - `runScan returns 502 when no news`: every news fetch fails, and Gemini is not called.
  - `runScan does not hang on a stuck upstream` (Review Focus 4): the Yahoo fetch never resolves unless aborted, with `timeoutMs: 50`. The scan resolves within 1 s and `pricesFetched === 0`. The fake must honor `init.signal`.

- [ ] **Step 2: Run `npm test`.** Expected: FAIL on the missing module.
- [ ] **Step 3: Implement `scan.js` and `api/scan.js`.** Fetch news and prices in parallel with `Promise.all`.
- [ ] **Step 4: Add the dev route in `vite.config.js`.** Add a plugin with `configureServer(server)` that mounts `server.middlewares.use('/api/scan', …)`. Have it load `runScan` through `server.ssrLoadModule('/api/_lib/scan.js')`, read the key from `loadEnv(mode, process.cwd(), '').GEMINI_API_KEY`, and write `res.statusCode`, the `Content-Type: application/json` header and `JSON.stringify(body)`. Accept POST only.
- [ ] **Step 5: Run `npm test`.** Expected: PASS. Then run `npm run dev` with no `.env` and `curl -s -X POST localhost:5173/api/scan`. Expected: JSON with the exact missing-key copy, HTTP 500.
- [ ] **Step 6: Commit** `feat: add /api/scan Vercel function and local dev route`.

### Task 5: Browser uses /api/scan; remove the key flow

**Files:**
- Modify: `src/services/geminiService.js` (shrink to `fetchTradeSignals` + `getTodayKey`), `src/context/AppContext.jsx`, `src/App.jsx`, `src/components/NavBar.jsx`, `src/screens/ScanScreen.jsx`
- Delete: `src/screens/SetupScreen.jsx`

**Interfaces:**
- Consumes: `POST /api/scan` response from Task 4; `MODEL` and `WATCHLIST` from `api/_lib/config.js` (imported by ScanScreen for the MODEL tile and `WATCHLIST.length` for the WATCHLIST tile).
- Produces: `fetchTradeSignals() → Promise<{calls, headlineCount, pricesFetched, pricesTotal}>`. On non-OK it throws `Error(body.error)` with `.isQuotaError` and `.isAuthError` copied from the body, so the existing quota UI (limit: 0 → no retry, countdown, STOP) keeps working unchanged.

- [ ] **Step 1: Rewrite `geminiService.js`.** Keep `getTodayKey` exactly. Remove `MODEL`, `WATCHLIST`, `SYSTEM_PROMPT` and the Gemini URL.
- [ ] **Step 2: AppContext.** Remove `KEYS.API_KEY`, `apiKey` state, `SAVE_API_KEY`, `CLEAR_API_KEY`, `saveApiKey` and `clearApiKey`, and the `'setup'` start screen. Add `localStorage.removeItem('geotrade_api_key')` in `loadInitialState` so old browsers drop the stored key.
- [ ] **Step 3: App, NavBar, SetupScreen.** Remove the `'setup'` case and import from `App.jsx`, the `screen === 'setup'` check from `NavBar.jsx`, and delete `SetupScreen.jsx`.
- [ ] **Step 4: ScanScreen.**
  - Call `fetchTradeSignals()` and pass `result.calls` to `scanSuccess`.
  - Replace the `isAuthError` redirect branch: show `err.message` as an ordinary error with no countdown.
  - Delete the `change-key-btn` block.
  - Replace `SCAN_STEPS` text with the real steps: `> Fetching today's news (Google News, India)...`, `> Fetching live NSE prices...`, `> Analyzing with Gemini Flash (latest)...`.
  - After success, append the log line `> ✓ {headlineCount} headlines · prices {pricesFetched}/{pricesTotal} · {calls.length} calls`. This is the "first deployed scan shows whether prices came through" requirement.
- [ ] **Step 5: Verify.**
  - `npm run lint` shows no new warnings beyond the 3 known ones (2 exhaustive-deps, 1 only-export-components; AppContext's may disappear).
  - `npm run build` succeeds.
  - `grep -rn "apiKey\|setup" src` finds no remaining key flow.
- [ ] **Step 6: Commit** `feat: scan via /api/scan and remove browser API key`.

### Task 6: Cards show price, real link, or "no live price"; README; end-to-end check

**Files:**
- Create: `src/services/format.js`
- Modify: `src/components/TradeCard.jsx:132-134,164`, `src/screens/TodayLogScreen.jsx:198-217`, `src/screens/HistoryScreen.jsx:197-212`, `README.md`

**Interfaces:**
- Consumes: call fields `price`, `prevClose`, `triggerLink`, `triggerSource` and possibly-null `entryZone`/`target`/`stopLoss` from Task 3.
- Produces: `formatLevel(v) → string`, which returns `'—'` for null/undefined and `` `₹${v}` `` otherwise.

- [ ] **Step 1: Add `format.js` and use `formatLevel`** for every entry/target/stop render in the three files. No `₹null` may remain.
- [ ] **Step 2: TradeCard.**
  - Show `Price ₹{price} ({±change}% vs prev close)` when `price` is set.
  - When `entryZone` is null, show `no live price` under the levels row.
  - Render `triggerHeadline` as `<a href={triggerLink} target="_blank" rel="noopener noreferrer">`, followed by ` – {triggerSource}`.
  - In TodayLog and History, link the headline the same way when `triggerLink` exists.
- [ ] **Step 3: README.**
  - Replace the Firebase deploy section and the "paste your Gemini key" setup steps with: create a `.env` holding `GEMINI_API_KEY=` for local dev, then `npx vercel link`, `npx vercel env add GEMINI_API_KEY`, `npx vercel --prod`.
  - Note that the endpoint is unlisted and unprotected because the app is single-user.
  - Name the data sources (Google News RSS, Yahoo Finance, both unofficial) and point to the diagnosis report.
- [ ] **Step 4: Browser check with a mocked `/api/scan`.** Drive the app with the Playwright driver at `/private/tmp/claude-501/s/584265800873/scratchpad/pw/` (or recreate it), using `page.route('**/api/scan', …)` to return fixture bodies. The server side is covered by Tasks 1–4's unit tests, so no server mocking or dev flags. Fixtures: (a) 2 calls, one with levels and price, one with null levels; (b) a 429 body `{error:'Quota exceeded for metric: x, limit: 15 … Please retry in 3s.', isQuotaError:true}`. Expected:
  - The app opens on Scan with no key screen.
  - The scan lands on Signals with a price line and a clickable headline.
  - A card with null levels shows `—` and `no live price`.
  - A 429 shows Google's quota line and the countdown/STOP.
  - The page has no console errors.
- [ ] **Step 5: Run `npm test && npm run build`.** Expected: all PASS.
- [ ] **Step 6: Commit** `feat: show live price, source link and no-price state on cards`.
- [ ] **Step 7: Owner check (manual).** With the real key in `.env`, run one scan locally, then deploy and run one scan on Vercel. Read the `prices x/14` log line. If it reads `0/14` on Vercel only, Yahoo is blocking Vercel: per the spec, ship as is and note it as a follow-up.
