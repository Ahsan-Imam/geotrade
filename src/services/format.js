// Display helpers for trade levels and prices

// Levels are null when the server had no live price or the AI's numbers failed the sanity check
export const formatLevel = (v) => (v === null || v === undefined ? '—' : `₹${v}`);

export function formatChange(price, prevClose) {
  if (!Number.isFinite(price) || !Number.isFinite(prevClose) || prevClose === 0) return '';
  const pct = ((price - prevClose) / prevClose) * 100;
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
}
