import { MODEL, WATCHLIST } from './config.js';

const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
const MAX_ENTRY_DISTANCE = 0.03; // entry must sit within 3% of the live price

export function buildPrompt(headlines, prices, today) {
  const news = headlines.map(h => `[${h.id}] ${h.title} (${h.source}, ${h.pubDate})`).join('\n');
  const table = WATCHLIST.map(({ name }) => {
    const p = prices[name];
    return p ? `${name}: ${p.price} (prev close ${p.prevClose})` : `${name}: no price`;
  }).join('\n');

  return `You are a geopolitical intraday trading analyst for Indian stock markets (NSE/BSE).
Today's date is ${today}.

Below are today's news headlines (each with an id) and the latest NSE prices for the watchlist.
Generate 3 to 5 high-conviction intraday trade calls.

HEADLINES:
${news}

PRICES (INR):
${table}

CRITICAL RULES:
- ONLY use stocks from the price list above, spelled exactly as listed.
- Each call must be justified by ONE headline above; put its id in "headlineId". Never invent news.
- entryZone, target and stopLoss must be close to the stock's listed price (entry within 3%).
  BUY: stopLoss < entry < target. SELL: target < entry < stopLoss.
- If a stock shows "no price", set entryZone, target and stopLoss to null.
- confidence (50-95) reflects how strong the news signal is.
- Return ONLY a valid JSON array. No markdown fences, no explanation text, no preamble.

JSON format:
[
  {
    "stock": "BPCL",
    "action": "BUY",
    "entryZone": "320-325",
    "target": "340",
    "stopLoss": "312",
    "confidence": 78,
    "reason": "Crude dip expected to expand OMC marketing margins",
    "headlineId": "h3"
  }
]`;
}

const AUTH_MARKERS = ['API_KEY_INVALID', 'API key not valid', 'PERMISSION_DENIED', 'invalid API key'];

export async function callGemini(prompt, apiKey, fetchImpl, { timeoutMs = 45000 } = {}) {
  const res = await fetchImpl(GEMINI_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: 8192 }, // counts thinking tokens too; 2048 risked truncating the JSON
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = data?.error?.message || `Gemini HTTP ${res.status}`;
    const error = new Error(message);
    error.status = res.status;
    error.isQuotaError = res.status === 429 || message.includes('Quota exceeded');
    // 400 alone is not a key problem (e.g. unsupported location); Google's bad-key 400 carries API_KEY_INVALID
    error.isAuthError = !error.isQuotaError && ([401, 403].includes(res.status) || AUTH_MARKERS.some(m => message.includes(m)));
    throw error;
  }
  return (data?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
}

// First complete JSON array that parses, ignoring brackets inside strings and any prose/fences around it.
// Tries each '[' in turn: the model may echo headline ids like [h3] before the real array.
export function parseCallsText(text) {
  for (let start = text.indexOf('['); start !== -1; start = text.indexOf('[', start + 1)) {
    let depth = 0, inString = false, escaped = false;
    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
      } else if (ch === '"') inString = true;
      else if (ch === '[') depth++;
      else if (ch === ']' && --depth === 0) {
        try {
          const parsed = JSON.parse(text.slice(start, i + 1));
          if (Array.isArray(parsed)) return parsed;
        } catch { /* not JSON: try the next '[' */ }
        break;
      }
    }
  }
  throw new Error('Model did not return a JSON array');
}

// "300-303" -> [300, 303]; "305" -> [305, 305]; anything else -> null
export function entryBounds(entryZone) {
  if (entryZone == null || String(entryZone).trim() === '') return null;
  const [low, high = low] = String(entryZone).split('-').map(s => Number(s.trim()));
  return Number.isFinite(low) && Number.isFinite(high) && low <= high ? [low, high] : null;
}

export function levelsOk(call, price) {
  const bounds = entryBounds(call.entryZone);
  if (!bounds) return false;
  const [low, high] = bounds;
  const target = Number(call.target), stop = Number(call.stopLoss);
  if (![target, stop, price].every(Number.isFinite)) return false;
  if ([low, high].some(e => Math.abs(e - price) / price > MAX_ENTRY_DISTANCE)) return false;
  return call.action === 'BUY' ? stop < low && high < target : target < low && high < stop;
}

export function finalizeCalls(rawCalls, headlines, prices) {
  const byId = new Map(headlines.map(h => [h.id, h]));
  const now = Date.now();

  return rawCalls.flatMap((c) => {
    const stock = WATCHLIST.find(s => s.name.toLowerCase() === String(c.stock ?? '').trim().toLowerCase())?.name;
    const action = String(c.action ?? '').toUpperCase();
    const headline = byId.get(c.headlineId);
    if (!stock || !['BUY', 'SELL'].includes(action) || !headline) return [];

    const quote = prices[stock];
    const call = { ...c, stock, action };
    const keepLevels = quote && levelsOk(call, quote.price);
    return [{
      stock,
      action,
      entryZone: keepLevels ? String(c.entryZone) : null,
      target: keepLevels ? String(c.target) : null,
      stopLoss: keepLevels ? String(c.stopLoss) : null,
      confidence: Math.min(95, Math.max(50, Number(c.confidence) || 70)),
      reason: c.reason || '',
      triggerHeadline: headline.title,
      triggerLink: headline.link,
      triggerSource: headline.source,
      price: quote?.price ?? null,
      prevClose: quote?.prevClose ?? null,
    }];
  }).map((c, i) => ({ id: `${now}-${i}`, ...c, status: 'pending', generatedAt: new Date(now).toISOString() }));
}
