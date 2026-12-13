# GeoTrade: free news + prices, Gemini only analyzes — design

Date: 2026-12-14 · Status: draft for owner approval

## Why

Scans fail with Gemini 429 "quota exceeded" while the owner's usage dashboard shows almost nothing. Research (`reports/Gemini quota failure diagnosis.md`) traced this to the `google_search` tool: Search grounding is "Not available" on the Gemini free tier for every current Flash model. The owner wants Gemini used only for analysis and suggestions, with news fetched by the app itself, which also cuts and stabilizes token use. Everything should stay free.

## Goals

- A scan works on a free Gemini key: no `google_search` tool.
- News comes from Google News RSS, prices from Yahoo Finance, both free and keyless.
- Entry / target / stop levels are anchored to today's real price instead of "typical NSE price ranges".
- Each card's trigger headline is a real article the owner can open.
- Neither key nor any secret reaches the browser.

## Non-goals

- Multiple users, accounts, or a public deployment for others. The app has one user: the owner.
- Live intraday price streaming or charts. One price snapshot per scan is enough.
- Changing the swipe / confirm / log / history flow.

## Anti-goals (a failure even if it "works")

- Gemini inventing headlines: every `triggerHeadline` must come from the fetched list.
- Silent fallback to guessed price levels presented as real.
- A scan that burns more than one Gemini request (duplicate calls, retry loops).

## Constraints

- Google News RSS and Yahoo Finance do not send CORS headers (verified 2026-12-14), and the Gemini key must not be in the browser. So a server function is required.
- Both sources are unofficial. Google News RSS is for personal use (fits a single user). Yahoo's chart endpoint is undocumented and can change or rate-limit.
- Gemini free tier is small (about 5 requests per minute and 20 per day per project, from user reports). One scan must be one Gemini request.
- The owner wants the model alias `gemini-flash-latest`, not a pinned version.
- Daily quota resets at 13:30 IST (midnight Pacific).

## Approaches considered

1. **Google News RSS + Yahoo prices (chosen).** $0, no keys besides Gemini. Risk: both sources are unofficial, so each lives in its own small function that can be swapped.
2. Brave News Search + Yahoo prices. Official, better search, but needs a card (about $5 of free credit a month). Kept as the fallback if Google's feed breaks.
3. Google News RSS only, no prices. Simplest, but Gemini goes back to guessing levels or drops them.

The owner picked 1.

## Design

### Flow

```
Browser (ScanScreen) ──POST /api/scan──► Vercel function api/scan.js
                                          ├─ Google News RSS × ~5 topics (past day, India edition)
                                          ├─ Yahoo chart × 14 watchlist stocks (.NS)   [in parallel]
                                          └─ Gemini generateContent (no tools), 1 request
                         ◄── JSON: { calls: [...], prices fetched?, headlines count } ──
```

### Server function `api/scan.js` (Vercel Node function)

- **News:** for each topic query (crude oil / Brent; Iran, Hormuz, Middle East; OPEC; India fuel prices; plus one query naming the watchlist companies) fetch `https://news.google.com/rss/search?q=<query>+when:1d&hl=en-IN&gl=IN&ceid=IN:en`. Parse `<item>` title, link, source, pubDate. Dedupe by title, keep about 8 per topic (about 40 headlines in total). Give each headline a short id (`h1`, `h2`, …).
- **Prices:** for each watchlist symbol fetch `https://query1.finance.yahoo.com/v8/finance/chart/<SYMBOL>.NS?range=1d&interval=1d`. Keep `regularMarketPrice` and `previousClose`. Maintain a symbol map (for example ASIAN PAINTS → ASIANPAINT, BERGER PAINTS → BERGEPAINT, APOLLO TYRES → APOLLOTYRE, BAJAJ FINANCE → BAJFINANCE, LT FINANCE → LTF, OIL INDIA → OIL, ULTRATECH CEMENT → ULTRACEMCO). The builder verifies every symbol returns a price.
- **Gemini:** one `generateContent` call to `gemini-flash-latest`, no `tools`, key in the `x-goog-api-key` header, low thinking level, `maxOutputTokens` 8192. The prompt contains the headline list (id, title, source, age) and the price table. Rules: use only the watchlist, cite the headline by its id, and set entry, target and stop relative to the given price. If a stock has no price, give no levels for it.
- **Level check (Claude's call):** the server blanks the levels, keeping the call and showing "—", when the stock had no fetched price, when entry is more than 3% from the price, or when the order is wrong (BUY needs stop < entry < target; SELL the reverse). Levels shown are therefore always tied to a real price.
- **Response to the browser:** the server maps each call's headline id to the real title and link (`triggerHeadline`, `triggerLink`) and drops any call whose id doesn't exist. That enforces the "no invented headlines" anti-goal.
- **Errors:** pass Gemini 429s through with Google's message, so the existing quota UI (limit: 0 → no retry, per-minute → countdown, STOP) keeps working. If news fails completely, return an error (no news means no scan). If prices fail, continue without levels and say so in the response.
- **Keys:** `GEMINI_API_KEY` is a Vercel environment variable (never `VITE_*`). There's no extra protection on the endpoint beyond that it is unlisted. The owner is the only user. Call it out in the README.

### Browser changes

- `geminiService.js`: `fetchTradeSignals()` becomes `POST /api/scan` and keeps the same error shape (`isQuotaError`, message). Prompt and watchlist move to the server.
- Remove the paste-your-key flow: SetupScreen, `apiKey` state and storage key, `SAVE_API_KEY` / `CLEAR_API_KEY`, the auth-error redirect, and the CHANGE API KEY / BACK buttons added on 2026-12-13. The app starts on Scan (or Signals or Log, as now). A missing or invalid server key shows as a scan error: "Gemini key on the server is missing or invalid. Set GEMINI_API_KEY in Vercel."
- TradeCard: the trigger headline opens `triggerLink` in a new tab. If a call has no levels, show "—" with "no live price".
- Scan log lines describe the real steps (fetching news, prices, analyzing).
- One scan per day is still cached in localStorage, as now.

### Local development

`npm run dev` must keep working without the Vercel CLI. A small dev-only Vite middleware in `vite.config.js` serves `/api/scan` by importing the same handler, with `GEMINI_API_KEY` read from an untracked `.env` (loaded server-side, never exposed to the client). `.env` is added to `.gitignore`.

## Decided by the owner

- Gemini analyzes only; news and prices come from the app (option 1).
- Single user (the owner); keys live server-side; the key screen goes away.
- Keep the `gemini-flash-latest` alias.
- Hosting is Vercel (free Hobby plan). Firebase is dropped because its server functions need the paid Blaze plan. The README's Firebase deploy section is replaced by Vercel steps (link the project, set `GEMINI_API_KEY`, deploy).

## Claude's calls (owner can override)

- If Yahoo refuses requests from Vercel's servers, version 1 still ships: calls come with reasons and headlines, and levels show "—" with "no live price". A second price source is a follow-up, considered only if that actually happens. The first deployed scan must log whether prices came through, so this is seen at once.
- Level sanity check as described under the server function.

## Left to the builder

- RSS/XML parsing approach (a small regex parser or a tiny dependency). Prefer no new dependency.
- Exact topic queries and headline cap, staying near 40 headlines.
- The REST field for low thinking (`thinkingConfig.thinkingLevel`): confirm with one call; omit it if rejected.
- Whether Yahoo needs a browser-like User-Agent (it did in a 2026-12-14 test).
- Timeouts per upstream call (suggest 8 s), and Vercel function `maxDuration`.
- Whether to pin the function to the Mumbai region (`bom1`) in `vercel.json`, if the Hobby plan allows it. It is closer to Indian news and market sources.

## Verification

- Unit check of the RSS parser and the headline-id mapping (drops unknown ids) with a saved sample feed.
- Drive the real app with mocked Gemini using a Playwright driver kept outside the repo (as done during the 2026-12-13 session; no new repo dependency, Claude's call): scan → cards with real-looking headlines, links and levels; a 429 passes through to the existing UI.
- One real scan with the owner's key once deployed or run locally.
