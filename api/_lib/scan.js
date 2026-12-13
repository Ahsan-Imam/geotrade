import { WATCHLIST } from './config.js';
import { fetchHeadlines } from './news.js';
import { fetchPrices } from './prices.js';
import { buildPrompt, callGemini, parseCallsText, finalizeCalls } from './analyze.js';

export const MISSING_KEY = 'Gemini key on the server is missing or invalid. Set GEMINI_API_KEY in Vercel.';

const istToday = () => new Date().toLocaleDateString('en-IN', {
  timeZone: 'Asia/Kolkata', weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
});

const fail = (status, error, { isQuotaError = false, isAuthError = false } = {}) =>
  ({ status, body: { error, isQuotaError, isAuthError } });

export async function runScan({ geminiKey, fetchImpl = fetch, timeoutMs = 8000, today = istToday() }) {
  if (!geminiKey) return fail(500, MISSING_KEY, { isAuthError: true });

  let headlines, prices;
  try {
    [headlines, prices] = await Promise.all([
      fetchHeadlines(fetchImpl, { timeoutMs }),
      fetchPrices(fetchImpl, { timeoutMs }),
    ]);
  } catch (err) {
    return fail(502, err.message); // no news means no scan
  }

  let text;
  try {
    text = await callGemini(buildPrompt(headlines, prices, today), geminiKey, fetchImpl);
  } catch (err) {
    const status = err.status || 504;
    return fail(status, err.isAuthError ? MISSING_KEY : err.message, err);
  }

  let rawCalls;
  try {
    rawCalls = parseCallsText(text);
  } catch (err) {
    return fail(502, err.message);
  }

  return {
    status: 200,
    body: {
      calls: finalizeCalls(rawCalls, headlines, prices),
      headlineCount: headlines.length,
      pricesFetched: Object.keys(prices).length,
      pricesTotal: WATCHLIST.length,
    },
  };
}
