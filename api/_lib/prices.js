import { WATCHLIST } from './config.js';

// shortcut: Yahoo's chart endpoint is unofficial and may block or change; swap this module for a paid quote API if it does
const chartUrl = (symbol) => `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}.NS?range=1d&interval=1d`;

export function parseChart(json) {
  const meta = json?.chart?.result?.[0]?.meta;
  if (!meta || typeof meta.regularMarketPrice !== 'number') return null;
  return { price: meta.regularMarketPrice, prevClose: meta.previousClose ?? meta.chartPreviousClose };
}

export async function fetchPrices(fetchImpl, { timeoutMs = 8000 } = {}) {
  const results = await Promise.allSettled(WATCHLIST.map(async ({ name, symbol }) => {
    const res = await fetchImpl(chartUrl(symbol), {
      headers: { 'User-Agent': 'Mozilla/5.0' }, // Yahoo rejects requests without a browser-like UA
      signal: AbortSignal.timeout(timeoutMs),
    });
    const quote = res.ok ? parseChart(await res.json()) : null;
    return quote && [name, quote];
  }));
  return Object.fromEntries(results.filter(r => r.status === 'fulfilled' && r.value).map(r => r.value));
}
