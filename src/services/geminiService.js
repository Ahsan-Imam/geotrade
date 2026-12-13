// ============================================================
// Scan service — the server (/api/scan) fetches news + prices and asks Gemini
// ============================================================

/**
 * Runs one scan on the server.
 * Resolves to { calls, headlineCount, pricesFetched, pricesTotal }.
 * Throws an Error carrying isQuotaError / isAuthError, as the scan screen expects.
 */
export async function fetchTradeSignals() {
  const response = await fetch('/api/scan', { method: 'POST' });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.error || `Scan failed (HTTP ${response.status})`);
    error.isQuotaError = Boolean(body.isQuotaError);
    error.isAuthError = Boolean(body.isAuthError);
    throw error;
  }
  return body;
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
