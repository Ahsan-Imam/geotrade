import { entryBounds } from './analyze.js';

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
      bars[istDateKey(new Date(t * 1000))] = { high: q.high[i], low: q.low[i] };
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
