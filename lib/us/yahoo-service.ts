import type { UsIndexQuote, UsYahooQuoteData } from './types.ts';
import { normalizeUsTicker } from './us-security.ts';

const quoteCache = new Map<string, { data: UsYahooQuoteData; ts: number }>();
const QUOTE_TTL_MS = 60 * 1000;

let indicesCache: {
  sp500: UsIndexQuote | null;
  nasdaq100: UsIndexQuote | null;
  tenYearYield: UsIndexQuote | null;
  vix: UsIndexQuote | null;
  ts: number;
} | null = null;
const INDICES_TTL_MS = 2 * 60 * 1000;

async function fetchYahooChartRaw(symbol: string, range = '1y', interval = '1mo', timeoutMs = 6000): Promise<any | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${interval}&range=${range}&events=div,split`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'application/json',
      },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.chart?.result?.[0] || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchUsYahooChartQuote(rawTicker: string): Promise<UsYahooQuoteData | null> {
  const ticker = normalizeUsTicker(rawTicker);
  const now = Date.now();
  const cached = quoteCache.get(ticker);
  if (cached && now - cached.ts < QUOTE_TTL_MS) {
    return cached.data;
  }

  const chart = await fetchYahooChartRaw(ticker, '1y', '1d', 6500);
  const meta = chart?.meta;
  const price = Number(meta?.regularMarketPrice);
  if (!Number.isFinite(price) || price <= 0) return null;

  const prevCloseRaw = Number(meta?.chartPreviousClose ?? meta?.previousClose);
  const previousCloseUsd = Number.isFinite(prevCloseRaw) && prevCloseRaw > 0 ? prevCloseRaw : null;
  const changePct =
    previousCloseUsd !== null ? ((price - previousCloseUsd) / previousCloseUsd) * 100 : null;

  const high52 = Number(meta?.fiftyTwoWeekHigh);
  const low52 = Number(meta?.fiftyTwoWeekLow);

  // Sum trailing 12M dividends from chart events
  let trailingDiv = 0;
  const divEvents = chart?.events?.dividends;
  if (divEvents && typeof divEvents === 'object') {
    const oneYearAgoSec = Math.floor(Date.now() / 1000) - 365 * 24 * 60 * 60;
    for (const ev of Object.values(divEvents) as any[]) {
      const amt = Number(ev?.amount);
      const dt = Number(ev?.date);
      if (Number.isFinite(amt) && amt > 0 && (!Number.isFinite(dt) || dt >= oneYearAgoSec)) {
        trailingDiv += amt;
      }
    }
  }

  const data: UsYahooQuoteData = {
    ticker,
    priceUsd: price,
    previousCloseUsd,
    changePct,
    fiftyTwoWeekHigh: Number.isFinite(high52) && high52 > 0 ? high52 : null,
    fiftyTwoWeekLow: Number.isFinite(low52) && low52 > 0 ? low52 : null,
    marketCapUsd: null,
    trailingDividendPerShareUsd: trailingDiv > 0 ? trailingDiv : null,
    beta: null,
    forwardPe: null,
    analystTargetPriceUsd: null,
    currency: String(meta?.currency || 'USD'),
    exchangeName: String(meta?.exchangeName || meta?.fullExchangeName || 'US'),
    fetchedAt: new Date().toISOString(),
  };

  quoteCache.set(ticker, { data, ts: now });
  return data;
}

async function fetchIndexQuote(symbol: string, name: string, divideIfGt20 = false): Promise<UsIndexQuote | null> {
  const chart = await fetchYahooChartRaw(symbol, '5d', '1d', 5000);
  const meta = chart?.meta;
  let price = Number(meta?.regularMarketPrice);
  if (!Number.isFinite(price) || price <= 0) return null;
  if (divideIfGt20 && price > 20) {
    price = price / 10;
  }
  let prev = Number(meta?.chartPreviousClose ?? meta?.previousClose);
  if (divideIfGt20 && Number.isFinite(prev) && prev > 20) {
    prev = prev / 10;
  }
  const changePct =
    Number.isFinite(prev) && prev > 0 ? ((price - prev) / prev) * 100 : null;

  return { symbol, name, price, changePct };
}

export async function fetchUsMarketIndices(): Promise<{
  sp500: UsIndexQuote | null;
  nasdaq100: UsIndexQuote | null;
  tenYearYield: UsIndexQuote | null;
  vix: UsIndexQuote | null;
}> {
  const now = Date.now();
  if (indicesCache && now - indicesCache.ts < INDICES_TTL_MS) {
    return {
      sp500: indicesCache.sp500,
      nasdaq100: indicesCache.nasdaq100,
      tenYearYield: indicesCache.tenYearYield,
      vix: indicesCache.vix,
    };
  }

  const [sp500, nasdaq100, tenYearYield, vix] = await Promise.all([
    fetchIndexQuote('^GSPC', 'S&P 500'),
    fetchIndexQuote('^NDX', 'Nasdaq 100'),
    fetchIndexQuote('^TNX', '10Y US Treasury', true),
    fetchIndexQuote('^VIX', 'CBOE VIX'),
  ]);

  indicesCache = { sp500, nasdaq100, tenYearYield, vix, ts: now };
  return { sp500, nasdaq100, tenYearYield, vix };
}
