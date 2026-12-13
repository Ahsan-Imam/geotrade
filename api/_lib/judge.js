import { entryBounds } from './analyze.js';
import { WATCHLIST } from './config.js';

const IST_OFFSET_MS = 19800 * 1000; // +05:30

export const istDateKey = (date) => new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);

// Yahoo daily chart -> { 'YYYY-MM-DD': { high, low } }, dated by the IST trading day
export function dailyBars(json) {
  const r = json?.chart?.result?.[0];
  const q = r?.indicators?.quote?.[0];
  if (!r?.timestamp || !q) return {};
  const bars = {};
  r.timestamp.forEach((t, i) => {
    if (typeof q.high[i] === 'number' && typeof q.low[i] === 'number') {
      // Yahoo sends float32 (310.40 arrives as 310.3999938964844); round to paise
      bars[istDateKey(new Date(t * 1000))] = { high: Math.round(q.high[i] * 100) / 100, low: Math.round(q.low[i] * 100) / 100 };
    }
  });
  return bars;
}

// Owner's rule: right when the day's high (BUY) or low (SELL) lands within 10% of the predicted move from the target.
export function judgeCall(call, bar) {
  const bounds = entryBounds(call.entryZone);
  const target = Number(call.target);
  const base = { id: call.id, stock: call.stock, action: call.action };
  const notJudged = (reason, extra = {}) => ({ ...base, ...extra, verdict: 'not judged', reason });

  if (!bounds || call.target == null || !Number.isFinite(target)) return notJudged('no levels');
  const entry = (bounds[0] + bounds[1]) / 2;
  const move = target - entry;
  if (move === 0) return notJudged('no move', { entry, target });
  if (!bar) return notJudged('no price data', { entry, target, move });

  const real = call.action === 'BUY' ? bar.high : bar.low;
  const error = Math.abs(real - target);
  const verdict = error <= 0.1 * Math.abs(move) + 1e-6 ? 'right' : 'wrong'; // 1e-6: 311 - 310.4 is 0.6000000000000227
  return { ...base, entry, target, real, move, error, verdict };
}

export const NO_STORE = 'Storage is not set up. Add Upstash Redis to the Vercel project.';
const DAY_MS = 86400000;
const MARKET_CLOSE_MIN = 15 * 60 + 30; // 15:30 IST
const istMinutes = (date) => { const ist = new Date(date.getTime() + IST_OFFSET_MS); return ist.getUTCHours() * 60 + ist.getUTCMinutes(); };

// A call made after that day's close was aimed at the next session; that day's high/low says nothing about it.
const scannedAfterClose = (call, date) => {
  const at = call.generatedAt ? new Date(call.generatedAt) : null;
  return !!at && !isNaN(at) && istDateKey(at) === date && istMinutes(at) >= MARKET_CLOSE_MIN;
};
const LOOKBACK_DAYS = 7; // a missed run is caught up within a week

const barsUrl = (symbol) => `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}.NS?range=1mo&interval=1d`;

// Fetch one stock's daily bars; null on any failure so the caller can retry the date later.
async function fetchBars(fetchImpl, stock, timeoutMs) {
  const symbol = WATCHLIST.find(s => s.name === stock)?.symbol;
  if (!symbol) return {}; // not on the watchlist: nothing to fetch, items end up 'no price data'
  try {
    const res = await fetchImpl(barsUrl(symbol), {
      headers: { 'User-Agent': 'Mozilla/5.0' }, // Yahoo rejects requests without a browser-like UA
      signal: AbortSignal.timeout(timeoutMs),
    });
    return res.ok ? dailyBars(await res.json()) : null;
  } catch {
    return null;
  }
}

export async function runJudge({ store, fetchImpl = fetch, now = new Date(), timeoutMs = 8000 }) {
  if (!store) return { status: 503, body: { error: NO_STORE } };

  const afterClose = istMinutes(now) >= MARKET_CLOSE_MIN;
  const dates = Array.from({ length: LOOKBACK_DAYS }, (_, i) => istDateKey(new Date(now.getTime() - i * DAY_MS)))
    .filter((d, i) => i > 0 || afterClose);

  const saved = await store.mget([...dates.map(d => `scan:${d}`), ...dates.map(d => `result:${d}`)]);
  const todo = dates
    .map((date, i) => ({ date, calls: saved[i], done: saved[dates.length + i] }))
    .filter(d => Array.isArray(d.calls) && !d.done);

  const stocks = [...new Set(todo.flatMap(d => d.calls.map(c => c.stock)))];
  const bars = Object.fromEntries(await Promise.all(stocks.map(async s => [s, await fetchBars(fetchImpl, s, timeoutMs)])));

  const judged = [];
  for (const { date, calls } of todo) {
    if (calls.some(c => bars[c.stock] === null)) continue; // Yahoo failed: retry on the next run
    const items = calls.map(c => scannedAfterClose(c, date)
      ? { id: c.id, stock: c.stock, action: c.action, verdict: 'not judged', reason: 'scanned after close' }
      : judgeCall(c, bars[c.stock][date]));
    await store.set(`result:${date}`, { date, judgedAt: now.toISOString(), items });
    judged.push(date);
  }
  return { status: 200, body: { judged } };
}

const RESULT_DAYS = 56; // 8 weeks on the Weekly page

export async function getResults({ store, now = new Date() }) {
  if (!store) return { status: 503, body: { error: NO_STORE } };
  const dates = Array.from({ length: RESULT_DAYS }, (_, i) => istDateKey(new Date(now.getTime() - i * DAY_MS)));
  const results = (await store.mget(dates.map(d => `result:${d}`))).filter(Boolean);
  return { status: 200, body: { results } };
}
