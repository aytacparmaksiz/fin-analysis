export const US_TICKER_REGEX = /^[A-Z]{1,5}(?:[.-][A-Z]{1,2})?$/;

/**
 * Normalizes a US stock ticker to canonical Yahoo/URL format (e.g. "brk.b " -> "BRK-B").
 */
export function normalizeUsTicker(raw: string | null | undefined): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/\./g, '-');
}

/**
 * Validates that a ticker matches strict US NYSE/NASDAQ symbol syntax
 * and rejects SQL wildcards, paths, scripts, or unexpected characters.
 */
export function isValidUsTicker(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned || cleaned.length > 8) return false;
  if (/[%_*;<>'"\\/\s]/.test(cleaned)) return false;
  return US_TICKER_REGEX.test(cleaned);
}

/**
 * Generates candidate ticker keys for SEC company_tickers.json matching
 * (handles both BRK-B and BRK.B).
 */
export function getSecTickerCandidates(raw: string): string[] {
  const upper = String(raw || '').trim().toUpperCase();
  const dash = upper.replace(/\./g, '-');
  const dot = upper.replace(/-/g, '.');
  return Array.from(new Set([upper, dash, dot].filter(Boolean)));
}
