# GeoTrade 📡

> Personal intraday trade signal app powered by Gemini AI + live geopolitical news.

![GeoTrade Dark Terminal UI](./public/favicon.svg)

## What it does

Every morning, GeoTrade auto-scans live geopolitical news using the **latest Gemini Flash** API (`gemini-flash-latest` alias) with Google Search grounding — crude oil prices, Iran/Hormuz tensions, OPEC decisions — and generates **3–5 high-conviction intraday trade calls** for Indian NSE stocks.

Trade calls are presented as swipeable cards. You tap **CONFIRM** or **SKIP**. That's it.

---

## Screens

| Screen | Description |
|---|---|
| **Setup** | Enter your Gemini API key (stored in localStorage only) |
| **Scan** | Terminal-style animated log of live geopolitical news fetch |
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

- **React** (Vite) — SPA, no backend
- **Gemini Flash (`gemini-flash-latest`)** — always the newest Flash release, with `google_search` grounding tool
- **localStorage** — all data stored in browser, zero database
- **JetBrains Mono** — dense terminal aesthetic

---

## Design

- `#0A0A0A` background — dark terminal aesthetic
- `#00C853` BUY · `#FF1744` SELL · `#00B4D8` accent
- No gradients · No shadows · Dense data UI
- Swipe gestures (touch + mouse drag)

---

## Getting Started

### 1. Get a Gemini API Key
Visit [aistudio.google.com](https://aistudio.google.com/apikey) and create a key.  
Ensure your project has access to **Gemini Flash** with Google Search grounding enabled.

### 2. Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) and enter your API key.

### 3. Deploy to Vercel

```bash
npx vercel --prod
```

### 4. Deploy to Firebase

```bash
npm run build
firebase init hosting   # set public dir to "dist"
firebase deploy
```

---

## Rules

- **One API scan per day** — result is cached in `localStorage`. Re-open won't re-fetch.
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
  "triggerHeadline": "Brent crude falls 2.3% on Hormuz ceasefire talks"
}
```
