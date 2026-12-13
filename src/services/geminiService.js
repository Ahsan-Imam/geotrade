// ============================================================
// Gemini Service — API calls with google_search grounding
// ============================================================

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
// Alias Google repoints to the newest Flash release (2-week email notice before each swap)
export const MODEL = 'gemini-flash-latest';

const WATCHLIST = [
  'BPCL', 'HPCL', 'IOC', 'INDIGO', 'ASIAN PAINTS', 'BERGER PAINTS',
  'APOLLO TYRES', 'MRF', 'BAJAJ FINANCE', 'LT FINANCE', 'ONGC',
  'OIL INDIA', 'ULTRATECH CEMENT', 'LT'
];

const SYSTEM_PROMPT = `You are a geopolitical intraday trading analyst for Indian stock markets (NSE/BSE).
Today's date is ${new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}.

Use web search to find the LATEST news on:
1. Crude oil prices (Brent, WTI) — today's price and direction
2. Iran, Hormuz Strait, Lebanon, Middle East conflict escalation or de-escalation
3. OPEC decisions or supply disruptions
4. India-specific commodity and fuel implications
5. Any relevant geopolitical events affecting the listed stocks

Based on your research, generate 3 to 5 high-conviction intraday trade calls for Indian stocks.
ONLY use stocks from this watchlist: ${WATCHLIST.join(', ')}.

CRITICAL RULES:
- Each trade must be directly justified by a geopolitical news trigger you found
- Entry zones should be realistic based on typical NSE price ranges
- Confidence should reflect how strong the geopolitical signal is (50-95)
- triggerHeadline must be a real headline or paraphrased real news you found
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
    "triggerHeadline": "Brent crude falls 2.3% on Hormuz ceasefire talks"
  }
]`;

/**
 * Calls Gemini API with google_search grounding tool.
 * Returns parsed array of trade calls.
 */
export async function fetchTradeSignals(apiKey) {
  const url = `${GEMINI_API_BASE}/models/${MODEL}:generateContent?key=${apiKey}`;

  const body = {
    system_instruction: {
      parts: [{ text: SYSTEM_PROMPT }]
    },
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `Search for today's latest geopolitical news — crude oil prices, Middle East tensions, OPEC updates, Iran/Hormuz situation — and generate ${Math.floor(Math.random() * 3) + 3} intraday trade calls for Indian stocks from my watchlist. Return ONLY the JSON array.`
          }
        ]
      }
    ],
    tools: [{ google_search: {} }],
    generationConfig: {
      maxOutputTokens: 8192, // counts the model's thinking tokens too; 2048 risked truncating the JSON
    }
  };

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    const message = err?.error?.message || `HTTP ${response.status}`;
    const isQuotaError = response.status === 429 || message.includes('Quota exceeded');
    const isAuthError = !isQuotaError && ([400, 401, 403].includes(response.status)
      || message.includes('API_KEY_INVALID')
      || message.includes('API key not valid')
      || message.includes('PERMISSION_DENIED')
      || message.includes('invalid API key'));
    const error = new Error(message);
    error.isAuthError = isAuthError;
    error.isQuotaError = isQuotaError;
    throw error;
  }

  const data = await response.json();

  // Extract text from response
  const rawText = data?.candidates?.[0]?.content?.parts
    ?.map(p => p.text || '')
    .join('') || '';

  // Parse JSON — strip any markdown fences if model disobeys
  const jsonMatch = rawText.match(/\[[\s\S]*\]/);
  if (!jsonMatch) {
    throw new Error('Model did not return valid JSON array. Response: ' + rawText.substring(0, 200));
  }

  const calls = JSON.parse(jsonMatch[0]);

  // Validate structure
  if (!Array.isArray(calls) || calls.length === 0) {
    throw new Error('Empty trade calls array received.');
  }

  return calls.map((call, i) => ({
    id: `${Date.now()}-${i}`,
    ...call,
    confidence: Math.min(95, Math.max(50, Number(call.confidence) || 70)),
    generatedAt: new Date().toISOString(),
    status: 'pending', // pending | confirmed | skipped
  }));
}

/**
 * Returns today's date string as YYYY-MM-DD (local IST)
 */
export function getTodayKey() {
  const now = new Date();
  // Use IST offset
  const ist = new Date(now.getTime() + (5.5 * 60 * 60 * 1000));
  return ist.toISOString().split('T')[0];
}
