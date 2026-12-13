# Weekly accuracy page — design

## Intent
The owner wants to see, week by week (not all-time), how many of Gemini's suggestions were right,
judged automatically every trading day after the market closes, by a job that runs on Vercel.

## The rule (owner's)
- BUY: compare the day's real **high** with Gemini's target. SELL: compare the day's real **low**.
- **Right** when `|real high-or-low − target| ≤ 10% × |target − entry|` (10% of the move Gemini
  predicted; overshooting and falling short both count against it).
- Entry is the middle of `entryZone` ("305-307" → 306; a single number is used as is).
- Every suggestion counts, confirmed or skipped: this measures Gemini, not the owner's choices.
- **Not judged** (left out of the count, shown greyed): no levels, predicted move of 0, or no
  Yahoo daily bar for that stock and date.
- The stop-loss plays no part (not in the owner's rule).

Example: BUY BPCL, entry 305, target 311 → move 6 → right if the day's high is 310.40–311.60.

## Goals / non-goals / anti-goals
- Goal: per-week "X of Y right" with a per-suggestion breakdown, current week first.
- Goal: no click needed — judged by a daily Vercel cron.
- Non-goal: judging scans made before this ships (they exist only in the browser).
- Non-goal: changing the manual WON/LOST history or its win rate.
- Anti-goal: spending Gemini quota — judging uses only Yahoo.
- Anti-goal: showing a day as "wrong" because data was missing; missing data is "not judged".

## Approaches considered
1. Judge in the browser when the app is opened after 3:30 PM — no new service, but only runs when
   the app is opened.
2. Judge during the next scan — couples judging to scanning.
3. **Vercel cron + small server store (chosen by the owner).** Runs every weekday whether or not
   the app is opened. Costs: a storage service, scans saved server-side, a protected route.

## Design
**Storage — Upstash Redis from the Vercel Marketplace (my call: free tier, one-click add,
plain REST so no new npm dependency).** `api/_lib/store.js` exposes `get(key)`, `set(key, value)`
via `fetch` to the REST URL with the bearer token. Env vars: the integration's
`KV_REST_API_URL` / `KV_REST_API_TOKEN` (builder: confirm the names the integration injects).
- `scan:YYYY-MM-DD` → JSON array of that day's finalized calls.
- `result:YYYY-MM-DD` → `{ date, judgedAt, items: [{ id, stock, action, entry, target, real,
  move, error, verdict: 'right'|'wrong'|'not judged', reason? }] }`.

**Saving scans.** `runScan` (api/_lib/scan.js) writes `scan:<today>` after a successful scan,
overwriting on FORCE RESCAN (last scan of the day wins, matching the browser). A store failure is
logged and does not fail the scan. With no store env vars, saving is skipped.

**Judging — `api/_lib/judge.js` (pure, unit-tested).**
- `parseEntry(entryZone)` → number|null (shares parsing with `levelsOk` in analyze.js).
- `judgeCall(call, bar)` → item with verdict, per the rule above.
- `dailyBars(json)` → `{ 'YYYY-MM-DD': { high, low } }` from Yahoo
  `chart/<SYM>.NS?range=1mo&interval=1d`; date = timestamp + 19800 s (IST); skip null high/low.
  (Checked live: BPCL bars arrive stamped 03:45 UTC = 09:15 IST.)

**Cron route `api/judge.js` (GET).** Rejects unless `Authorization: Bearer ${CRON_SECRET}`.
Looks at the last 7 days; for each `scan:` date with no `result:`, and not today before
15:30 IST, fetches 1-month bars once per stock involved, judges, writes `result:`. Catches up
missed days. `vercel.json`: `{ "crons": [{ "path": "/api/judge", "schedule": "0 11 * * 1-5" }] }`
— Hobby fires somewhere in 11:00–11:59 UTC = 16:30–17:29 IST, always after the 15:30 close.

**Read route `api/results.js` (GET).** Returns `result:` entries from the last 56 days, newest
first. Unprotected like `/api/scan` (single user, unlisted URL).

**Weekly page.** New nav tab `WEEKLY`; `src/screens/WeeklyScreen.jsx`. Groups results by
Mon–Fri week: header "Week of 14 Dec · 7 of 12 right (58%)", then each day's suggestions:
stock, BUY/SELL, target, real high/low, ✓ / ✗ / — . Today before judging: "checked after
4:30 PM IST". Store not set up: say so plainly.

**Local dev.** `vite.config.js` gains dev routes for `/api/results` and `/api/judge` (no secret
locally), reading store vars from `.env` (`npx vercel env pull .env` after adding Redis).

## Owner setup (one-time)
Deploy to Vercel, add Upstash Redis from the project's Storage tab, set `CRON_SECRET`, redeploy.

## Left to the builder
Exact store env-var names; page styling within the existing look.
