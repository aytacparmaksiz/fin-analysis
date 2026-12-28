import type {
  UsCockpitChartRange,
  UsDividendEvent,
  UsIndexQuote,
  UsPricePoint,
  UsStockSplitEvent,
  UsYahooQuoteData,
} from './types.ts';
import { normalizeUsTicker } from './us-security.ts';

const quoteCache = new Map<string, { data: UsYahooQuoteData; ts: number }>();
const QUOTE_TTL_MS = 60 * 1000;

let indicesCache: {
  sp500: UsIndexQuote | null;
  nasdaq100: UsIndexQuote | null;
  dowJones: UsIndexQuote | null;
  russell2000: UsIndexQuote | null;
  tenYearYield: UsIndexQuote | null;
  vix: UsIndexQuote | null;
  ts: number;
} | null = null;
const INDICES_TTL_MS = 2 * 60 * 1000;

async function fetchYahooChartRaw(
  symbol: string,
  range = '1y',
  interval = '1mo',
  timeoutMs = 6000
): Promise<any | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      symbol
    )}?interval=${interval}&range=${range}&events=div,split`;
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

function extractTrueDailyPrevCloseAndChange(
  chart: any,
  currentPrice: number,
  divideIfGt20 = false
): { previousClose: number | null; changePct: number | null } {
  const meta = chart?.meta || {};
  const metaRegChgPct = Number(meta?.regularMarketChangePercent);

  const closesRaw: unknown[] = chart?.indicators?.quote?.[0]?.close || [];
  const validCloses = closesRaw
    .map((v) => Number(v))
    .filter((v) => Number.isFinite(v) && v > 0)
    .map((v) => (divideIfGt20 && v > 20 ? v / 10 : v));

  if (Number.isFinite(metaRegChgPct) && metaRegChgPct !== 0) {
    const impliedPrev = currentPrice / (1 + metaRegChgPct / 100);
    return {
      previousClose: Number.isFinite(impliedPrev) && impliedPrev > 0 ? Number(impliedPrev.toFixed(4)) : null,
      changePct: Number(metaRegChgPct.toFixed(2)),
    };
  }

  if (validCloses.length >= 2) {
    const lastBar = validCloses[validCloses.length - 1];
    const prevBar =
      Math.abs(lastBar - currentPrice) / currentPrice < 0.0005
        ? validCloses[validCloses.length - 2]
        : lastBar;
    if (prevBar > 0) {
      return {
        previousClose: Number(prevBar.toFixed(4)),
        changePct: Number((((currentPrice - prevBar) / prevBar) * 100).toFixed(2)),
      };
    }
  }

  const fallbackPrevRaw = Number(meta?.previousClose);
  const fallbackPrev =
    Number.isFinite(fallbackPrevRaw) && fallbackPrevRaw > 0
      ? divideIfGt20 && fallbackPrevRaw > 20
        ? fallbackPrevRaw / 10
        : fallbackPrevRaw
      : null;

  return {
    previousClose: fallbackPrev,
    changePct:
      fallbackPrev !== null ? Number((((currentPrice - fallbackPrev) / fallbackPrev) * 100).toFixed(2)) : null,
  };
}

export async function fetchUsYahooChartQuote(rawTicker: string): Promise<UsYahooQuoteData | null> {
  const ticker = normalizeUsTicker(rawTicker);
  const now = Date.now();
  const cached = quoteCache.get(ticker);
  if (cached && now - cached.ts < QUOTE_TTL_MS) {
    return cached.data;
  }

  const [chart1y, chart10y] = await Promise.all([
    fetchYahooChartRaw(ticker, '1y', '1d', 6500),
    fetchYahooChartRaw(ticker, '10y', '1mo', 6500),
  ]);

  const chart = chart1y || chart10y;
  const meta = chart?.meta;
  const price = Number(meta?.regularMarketPrice);
  if (!Number.isFinite(price) || price <= 0) return null;

  const { previousClose: previousCloseUsd, changePct } = extractTrueDailyPrevCloseAndChange(
    chart1y || chart,
    price,
    false
  );

  const high52 = Number(meta?.fiftyTwoWeekHigh);
  const low52 = Number(meta?.fiftyTwoWeekLow);
  const dayHigh = Number(meta?.regularMarketDayHigh);
  const dayLow = Number(meta?.regularMarketDayLow);

  // Extract 10Y stock splits
  const splits: UsStockSplitEvent[] = [];
  const splitObj = chart10y?.events?.splits || chart1y?.events?.splits;
  if (splitObj && typeof splitObj === 'object') {
    for (const ev of Object.values(splitObj) as any[]) {
      const num = Number(ev?.numerator);
      const den = Number(ev?.denominator);
      const dt = Number(ev?.date);
      if (Number.isFinite(num) && Number.isFinite(den) && num > 0 && den > 0 && Number.isFinite(dt)) {
        const ratio = num / den;
        if (ratio !== 1) {
          splits.push({
            date: new Date(dt * 1000).toISOString().slice(0, 10),
            numerator: num,
            denominator: den,
            ratio,
          });
        }
      }
    }
    splits.sort((a, b) => a.date.localeCompare(b.date));
  }

  // Extract 10Y dividend events & trailing 12M dividends
  const dividendHistory: UsDividendEvent[] = [];
  let trailingDiv = 0;
  const divEvents = chart10y?.events?.dividends || chart1y?.events?.dividends;
  if (divEvents && typeof divEvents === 'object') {
    const oneYearAgoSec = Math.floor(Date.now() / 1000) - 365 * 24 * 60 * 60;
    for (const ev of Object.values(divEvents) as any[]) {
      const amt = Number(ev?.amount);
      const dt = Number(ev?.date);
      if (Number.isFinite(amt) && amt > 0 && Number.isFinite(dt)) {
        const dateStr = new Date(dt * 1000).toISOString().slice(0, 10);
        dividendHistory.push({
          date: dateStr,
          year: Number(dateStr.slice(0, 4)),
          amount: Number(amt.toFixed(4)),
        });
        if (dt >= oneYearAgoSec) {
          trailingDiv += amt;
        }
      }
    }
    dividendHistory.sort((a, b) => a.date.localeCompare(b.date));
  }

  // Extract last 36 monthly price points for Historical Price vs Fair Value chart
  const monthlyPrices: UsPricePoint[] = [];
  const tsList: unknown[] = chart10y?.timestamp || [];
  const mCloses: unknown[] = chart10y?.indicators?.quote?.[0]?.close || [];
  if (Array.isArray(tsList) && Array.isArray(mCloses)) {
    for (let i = 0; i < tsList.length; i++) {
      const ts = Number(tsList[i]);
      const cl = Number(mCloses[i]);
      if (Number.isFinite(ts) && Number.isFinite(cl) && cl > 0) {
        monthlyPrices.push({
          date: new Date(ts * 1000).toISOString().slice(0, 10),
          price: Number(cl.toFixed(2)),
        });
      }
    }
  }

  const data: UsYahooQuoteData = {
    ticker,
    priceUsd: price,
    previousCloseUsd,
    changePct,
    dayHigh: Number.isFinite(dayHigh) && dayHigh > 0 ? dayHigh : null,
    dayLow: Number.isFinite(dayLow) && dayLow > 0 ? dayLow : null,
    fiftyTwoWeekHigh: Number.isFinite(high52) && high52 > 0 ? high52 : null,
    fiftyTwoWeekLow: Number.isFinite(low52) && low52 > 0 ? low52 : null,
    marketCapUsd: null,
    trailingDividendPerShareUsd: trailingDiv > 0 ? Number(trailingDiv.toFixed(4)) : null,
    beta: null,
    forwardPe: null,
    analystTargetPriceUsd: null,
    splits,
    dividendHistory: dividendHistory.slice(-40),
    monthlyPrices: monthlyPrices.slice(-36),
    currency: String(meta?.currency || 'USD'),
    exchangeName: String(meta?.fullExchangeName || meta?.exchangeName || 'NYSE/NASDAQ'),
    fetchedAt: new Date().toISOString(),
  };

  quoteCache.set(ticker, { data, ts: now });
  return data;
}

export async function fetchUsChartPointsForRange(
  rawTicker: string,
  range: UsCockpitChartRange
): Promise<{
  price: number | null;
  prevClose: number | null;
  changePct: number | null;
  dayHigh: number | null;
  dayLow: number | null;
  points: Array<{ t: string; v: number }>;
}> {
  const ticker = normalizeUsTicker(rawTicker);
  const cfg =
    range === '1G'
      ? { yRange: '1d', interval: '5m' }
      : range === '1H'
      ? { yRange: '5d', interval: '30m' }
      : range === '1A'
      ? { yRange: '1mo', interval: '1d' }
      : { yRange: '1y', interval: '1wk' };

  const chart = await fetchYahooChartRaw(ticker, cfg.yRange, cfg.interval, 5500);
  if (!chart) {
    return { price: null, prevClose: null, changePct: null, dayHigh: null, dayLow: null, points: [] };
  }

  const meta = chart.meta || {};
  const price = Number(meta.regularMarketPrice);
  const safePrice = Number.isFinite(price) && price > 0 ? price : null;
  const { previousClose, changePct } =
    safePrice !== null
      ? extractTrueDailyPrevCloseAndChange(chart, safePrice, false)
      : { previousClose: null, changePct: null };

  const dayHigh = Number(meta.regularMarketDayHigh);
  const dayLow = Number(meta.regularMarketDayLow);

  const timestamps: unknown[] = chart?.timestamp || [];
  const closes: unknown[] = chart?.indicators?.quote?.[0]?.close || [];
  const points: Array<{ t: string; v: number }> = [];

  for (let i = 0; i < timestamps.length; i++) {
    const ts = Number(timestamps[i]);
    const val = Number(closes[i]);
    if (!Number.isFinite(ts) || !Number.isFinite(val) || val <= 0) continue;
    const d = new Date(ts * 1000);
    const label =
      range === '1G'
        ? d.toISOString().slice(11, 16)
        : d.toISOString().slice(5, 10);
    points.push({ t: label, v: Number(val.toFixed(2)) });
  }

  return {
    price: safePrice,
    prevClose: previousClose,
    changePct,
    dayHigh: Number.isFinite(dayHigh) && dayHigh > 0 ? dayHigh : null,
    dayLow: Number.isFinite(dayLow) && dayLow > 0 ? dayLow : null,
    points,
  };
}

async function fetchIndexQuote(
  symbol: string,
  name: string,
  decimals = 2,
  divideIfGt20 = false
): Promise<UsIndexQuote | null> {
  const chart = await fetchYahooChartRaw(symbol, '5d', '1d', 5000);
  const meta = chart?.meta;
  let price = Number(meta?.regularMarketPrice);
  if (!Number.isFinite(price) || price <= 0) return null;
  if (divideIfGt20 && price > 20) {
    price = price / 10;
  }

  const { changePct } = extractTrueDailyPrevCloseAndChange(chart, price, divideIfGt20);
  return { symbol, name, price: Number(price.toFixed(decimals)), changePct, decimals };
}

export async function fetchUsMarketIndices(): Promise<{
  sp500: UsIndexQuote | null;
  nasdaq100: UsIndexQuote | null;
  dowJones: UsIndexQuote | null;
  russell2000: UsIndexQuote | null;
  tenYearYield: UsIndexQuote | null;
  vix: UsIndexQuote | null;
}> {
  const now = Date.now();
  if (indicesCache && now - indicesCache.ts < INDICES_TTL_MS) {
    return {
      sp500: indicesCache.sp500,
      nasdaq100: indicesCache.nasdaq100,
      dowJones: indicesCache.dowJones,
      russell2000: indicesCache.russell2000,
      tenYearYield: indicesCache.tenYearYield,
      vix: indicesCache.vix,
    };
  }

  const [sp500, nasdaq100, dowJones, russell2000, tenYearYield, vix] = await Promise.all([
    fetchIndexQuote('^GSPC', 'S&P 500', 2),
    fetchIndexQuote('^NDX', 'NASDAQ 100', 2),
    fetchIndexQuote('^DJI', 'DOW JONES', 2),
    fetchIndexQuote('^RUT', 'RUSSELL 2000', 2),
    fetchIndexQuote('^TNX', 'ABD 10Y', 2, true),
    fetchIndexQuote('^VIX', 'VIX', 2),
  ]);

  indicesCache = { sp500, nasdaq100, dowJones, russell2000, tenYearYield, vix, ts: now };
  return { sp500, nasdaq100, dowJones, russell2000, tenYearYield, vix };
}

const FX_FALLBACK_TO_USD: Record<string, number> = {
  USD: 1,
  EUR: 1.08,
  GBP: 1.27,
  CHF: 1.13,
  CAD: 0.72,
  AUD: 0.65,
  DKK: 0.145,
  SEK: 0.095,
  NOK: 0.092,
  TWD: 0.031,
  JPY: 0.0067,
  KRW: 0.00072,
  ILS: 0.275,
  BRL: 0.175,
  HKD: 0.128,
  SGD: 0.745,
  CNY: 0.138,
  INR: 0.0118,
  MXN: 0.050,
};

const fxCache = new Map<string, { rate: number; ts: number }>();
const FX_TTL_MS = 30 * 60 * 1000;

/**
 * Resolves live FX conversion factor (1 unit of `currency` -> USD) for NYSE/NASDAQ 20-F/40-F filers.
 */
export async function fetchUsFxRateToUsd(rawCurrency: string): Promise<number | null> {
  const ccy = String(rawCurrency || 'USD').trim().toUpperCase();
  if (ccy === 'USD') return 1;

  const now = Date.now();
  const cached = fxCache.get(ccy);
  if (cached && now - cached.ts < FX_TTL_MS) {
    return cached.rate;
  }

  // Try direct XXXUSD=X first, then inverse USDXXX=X
  const [directChart, inverseChart] = await Promise.all([
    fetchYahooChartRaw(`${ccy}USD=X`, '5d', '1d', 4500),
    fetchYahooChartRaw(`USD${ccy}=X`, '5d', '1d', 4500),
  ]);

  const directPrice = Number(directChart?.meta?.regularMarketPrice);
  if (Number.isFinite(directPrice) && directPrice > 0) {
    fxCache.set(ccy, { rate: directPrice, ts: now });
    return directPrice;
  }

  const invPrice = Number(inverseChart?.meta?.regularMarketPrice);
  if (Number.isFinite(invPrice) && invPrice > 0) {
    const rate = 1 / invPrice;
    fxCache.set(ccy, { rate, ts: now });
    return rate;
  }

  return FX_FALLBACK_TO_USD[ccy] ?? null;
}
