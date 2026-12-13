# GeoTrade 📡

> Personal intraday trade signal app powered by Gemini AI + live geopolitical news.

![GeoTrade Dark Terminal UI](./public/favicon.svg)

## What it does

Every morning, GeoTrade pulls today's geopolitical and market headlines from **Google News** (crude oil, Iran/Hormuz, OPEC, India fuel, your watchlist) and live NSE prices from **Yahoo Finance**. It then asks **Gemini Flash** (`gemini-flash-latest`, no search tool) to turn them into **3–5 intraday trade calls**. Each call cites a real headline you can open, and its entry / target / stop are checked against the live price.

Trade calls are presented as swipeable cards. You tap **CONFIRM** or **SKIP**. That's it.

---

## Screens

| Screen | Description |
|---|---|
| **Scan** | Fetches news + prices on the server, then runs one Gemini analysis |
| **Signals** | Swipeable trade cards — one at a time |
| **Today's Log** | Confirmed trades, mark WON / LOST / OPEN, enter P&L |
| **History** | Win rate %, total P&L, date-grouped trade history |

---

## Watchlist (hardcoded)

```
BPCL · HPCL · IOC · INDIGO · ASIAN PAINTS · BERGER PAINTS
APOLLO TYRES · MRF · BAJAJ FINANCE · LT FINANCE
ONGC · OIL INDIA · ULTRATECH CEMENT · LT
```

---

## Tech Stack

- **React** (Vite) SPA + one **Vercel function** (`api/scan.js`) that holds the Gemini key
- **Google News RSS** (news) and **Yahoo Finance** chart endpoint (prices): both free, keyless and **unofficial**, so they can change or block without notice. Each lives in its own small module in `api/_lib/` and can be swapped
- **Gemini Flash (`gemini-flash-latest`)**: always the newest Flash release; analysis only, no `google_search` tool (Search grounding isn't on the free tier, see `reports/Gemini quota failure diagnosis.md`)
- **localStorage**: trades and history stay in the browser, zero database
- **JetBrains Mono** — dense terminal aesthetic

---

## Design

- `#0A0A0A` background — dark terminal aesthetic
- `#00C853` BUY · `#FF1744` SELL · `#00B4D8` accent
- No gradients · No shadows · Dense data UI
- Swipe gestures (touch + mouse drag)

---

## Getting Started

### 1. Get a Gemini API key
Create one at [aistudio.google.com](https://aistudio.google.com/apikey). The free tier is enough: GeoTrade makes **one** Gemini request per scan.

### 2. Run locally

```bash
npm install
echo "GEMINI_API_KEY=your-key-here" > .env   # git-ignored; read only by the dev server
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) and the scan starts. `npm test` runs the server-side unit tests.

### 3. Deploy to Vercel

```bash
npx vercel link
npx vercel env add GEMINI_API_KEY   # never a VITE_* variable: those end up in the browser bundle
npx vercel --prod
```

> **Single-user app:** `/api/scan` is unlisted but not password-protected. Anyone who finds the URL could run scans on your Gemini quota. Don't share the deployment link.

### 4. Weekly accuracy (WEEKLY tab)

Every weekday between 4:30 and 5:30 PM IST a Vercel cron (`vercel.json`) calls `/api/judge`. For each saved suggestion it takes the day's real high (BUY) or low (SELL) from Yahoo and marks it **right** when that lands within 10% of the move Gemini predicted (`|real − target| ≤ 10% × |target − entry|`, entry = middle of the entry zone). No Gemini call; free.

One-time setup:

1. In the Vercel project, **Storage → Upstash Redis → free plan** (no card needed; adding a card moves it to pay-as-you-go).
2. `npx vercel env add CRON_SECRET` with any long random string. Vercel sends it to `/api/judge`; other callers get 401.
3. `npx vercel --prod` to redeploy so both take effect.

Locally: `npx vercel env pull .env.local` (git-ignored) brings the Redis settings down; scans then save to Redis, and `curl localhost:5173/api/judge` judges by hand (no secret in dev). Only scans made after setup get judged.

---

## Rules

- **One scan per day**: the result is cached in `localStorage`, so re-opening the app won't re-fetch.
- **Manual execution** — no broker integration. Execute trades on Groww or any platform.
- **Not financial advice** — personal tool only.

---

## Trade Call Format

Each Gemini-generated signal looks like:

```json
{
  "stock": "BPCL",
  "action": "BUY",
  "entryZone": "320-325",
  "target": "340",
  "stopLoss": "312",
  "confidence": 78,
  "reason": "Crude dip expected to expand OMC marketing margins",
  "triggerHeadline": "Brent crude falls 2.3% on Hormuz ceasefire talks",
  "triggerLink": "https://news.google.com/rss/articles/…",
  "triggerSource": "Mint",
  "price": 322.4,
  "prevClose": 318.9
}
```

`entryZone`, `target` and `stopLoss` are `null` (shown as "—") when there was no live price, or when Gemini's levels were more than 3% from the price or in the wrong order.
