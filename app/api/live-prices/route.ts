import { NextResponse } from 'next/server';
import { fetchAllIsYatirimMultiples } from '@/lib/isyatirim-service';
import { checkRateLimit, isValidTicker, normalizeTicker } from '@/lib/security';
import { parseYahooSplitEvents, type StockSplitEvent, type LiveShareMeta } from '@/lib/stock-split';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

function normalizeLastPeriod(raw: unknown): string | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  const m1 = s.match(/^(\d{1,2})[/.-](20\d{2})$/);
  if (m1) return `${m1[2]}/${String(Number(m1[1])).padStart(2, '0')}`;
  const m2 = s.match(/^(20\d{2})[/.-](\d{1,2})$/);
  if (m2) return `${m2[1]}/${String(Number(m2[2])).padStart(2, '0')}`;
  return null;
}

const INTRADAY_CACHE_TTL_MS = 60_000;
const MAX_INTRADAY_TICKERS = 80;
const INTRADAY_CONCURRENCY = 15;
const intradayCache = new Map<string, { price: number; splits: StockSplitEvent[]; ts: number }>();

async function fetchYahooIntradayQuote(
  ticker: string
): Promise<{ price: number; splits: StockSplitEvent[] } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}.IS?interval=1mo&range=1y&events=split`;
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
    const chartRes = json?.chart?.result?.[0];
    const px = Number(chartRes?.meta?.regularMarketPrice);
    if (!Number.isFinite(px) || px <= 0) return null;
    const splits = parseYahooSplitEvents(chartRes?.events?.splits);
    return { price: px, splits };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchYahooIntradayBatch(
  tickers: string[],
  forceRefresh: boolean
): Promise<{ prices: Record<string, number>; splits: Record<string, StockSplitEvent[]> }> {
  const now = Date.now();
  const prices: Record<string, number> = {};
  const splits: Record<string, StockSplitEvent[]> = {};
  const toFetch: string[] = [];

  for (const tk of tickers.slice(0, MAX_INTRADAY_TICKERS)) {
    const cached = !forceRefresh ? intradayCache.get(tk) : undefined;
    if (cached && now - cached.ts < INTRADAY_CACHE_TTL_MS) {
      prices[tk] = cached.price;
      if (cached.splits.length > 0) splits[tk] = cached.splits;
    } else {
      toFetch.push(tk);
    }
  }

  if (toFetch.length === 0) return { prices, splits };

  let cursor = 0;
  const workerCount = Math.min(INTRADAY_CONCURRENCY, toFetch.length);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (cursor < toFetch.length) {
        const idx = cursor++;
        const tk = toFetch[idx];
        const quote = await fetchYahooIntradayQuote(tk);
        if (quote && quote.price > 0) {
          prices[tk] = quote.price;
          if (quote.splits.length > 0) splits[tk] = quote.splits;
          intradayCache.set(tk, { price: quote.price, splits: quote.splits, ts: Date.now() });
        }
      }
    })
  );

  return { prices, splits };
}

export async function GET(request: Request) {
  try {
    const rl = checkRateLimit(request, 'live-prices', 30, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: 'Çok fazla canlı fiyat isteği gönderildi. Lütfen kısa süre bekleyin.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
      );
    }

    const url = new URL(request.url);
    const forceRefresh = url.searchParams.get('force') === '1' || url.searchParams.get('force') === 'true';
    let requestedTickers: string[] | null = null;

    if (url.searchParams.has('tickers')) {
      const rawParam = (url.searchParams.get('tickers') || '').trim();
      if (!rawParam) {
        return NextResponse.json(
          { success: false, error: 'Geçerli hisse kodu belirtilmedi.' },
          { status: 400 }
        );
      }

      const tokens = rawParam
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);

      if (tokens.length === 0) {
        return NextResponse.json(
          { success: false, error: 'Geçerli hisse kodu belirtilmedi.' },
          { status: 400 }
        );
      }
      if (tokens.length > 400) {
        return NextResponse.json(
          { success: false, error: 'Tek seferde en fazla 400 hisse sorgulanabilir.' },
          { status: 400 }
        );
      }

      const cleanSet = new Set<string>();
      for (const tok of tokens) {
        const sym = normalizeTicker(tok);
        if (!isValidTicker(sym)) {
          return NextResponse.json(
            { success: false, error: `Geçersiz hisse kodu formatı: ${tok.slice(0, 16)}` },
            { status: 400 }
          );
        }
        cleanSet.add(sym);
      }
      requestedTickers = Array.from(cleanSet);
    }

    const prices: Record<string, number> = {};
    const splits: Record<string, StockSplitEvent[]> = {};
    const shareMeta: Record<string, LiveShareMeta> = {};
    let intradayCount = 0;

    // 1. Öncelik: Gerçek zamanlı seans içi BIST fiyatı + bölünme olayları (Yahoo Finance .IS)
    if (requestedTickers && requestedTickers.length > 0) {
      const yahooBatch = await fetchYahooIntradayBatch(requestedTickers, forceRefresh);
      for (const [tk, px] of Object.entries(yahooBatch.prices)) {
        prices[tk] = px;
        intradayCount++;
      }
      for (const [tk, sp] of Object.entries(yahooBatch.splits)) {
        if (sp.length > 0) splits[tk] = sp;
      }
    }

    // 2. Yedek: Yahoo Finance'ten alınamayan veya 80 üstü hisseler için İş Yatırım (T-1) son kapanış + ödenmiş sermaye metası
    const needsFallback =
      !requestedTickers || requestedTickers.some((tk) => !(prices[tk] > 0));

    if (needsFallback) {
      let allMultiples = await fetchAllIsYatirimMultiples();
      const firstEntry = allMultiples ? Object.values(allMultiples)[0] : undefined;
      if (firstEntry?.isBaselineFallback) {
        await new Promise((r) => setTimeout(r, 2500));
        allMultiples = await fetchAllIsYatirimMultiples();
      }

      if (requestedTickers) {
        for (const tk of requestedTickers) {
          const rec = allMultiples?.[tk];
          if (rec && !rec.isBaselineFallback && rec.paidInCapitalMnTl && rec.paidInCapitalMnTl > 0) {
            shareMeta[tk] = {
              paidInCapitalMnTl: rec.paidInCapitalMnTl,
              marketCapMnTl: rec.marketCapMnTl ?? null,
              latestPeriod: normalizeLastPeriod(rec.lastPeriod),
            };
          }
          if (prices[tk] > 0) continue;
          if (rec?.isBaselineFallback) continue;
          const px = rec?.lastPrice;
          if (typeof px === 'number' && Number.isFinite(px) && px > 0) {
            prices[tk] = px;
          }
        }
      } else if (allMultiples && typeof allMultiples === 'object') {
        for (const [tk, rec] of Object.entries(allMultiples)) {
          if (rec?.isBaselineFallback) continue;
          if (rec?.paidInCapitalMnTl && rec.paidInCapitalMnTl > 0) {
            shareMeta[tk] = {
              paidInCapitalMnTl: rec.paidInCapitalMnTl,
              marketCapMnTl: rec.marketCapMnTl ?? null,
              latestPeriod: normalizeLastPeriod(rec.lastPeriod),
            };
          }
          const px = rec?.lastPrice;
          if (typeof px === 'number' && Number.isFinite(px) && px > 0) {
            prices[tk] = px;
          }
        }
      }
    }

    return NextResponse.json(
      {
        success: true,
        prices,
        splits,
        shareMeta,
        count: Object.keys(prices).length,
        intradayCount,
        updatedAt: new Date().toISOString(),
      },
      {
        headers: {
          'Cache-Control': forceRefresh ? 'no-store' : 'private, max-age=30',
        },
      }
    );
  } catch (err: any) {
    console.error('[LivePrices] Canlı fiyat çekim hatası:', err?.message || err);
    return NextResponse.json(
      { success: false, error: 'Canlı BIST fiyatları alınırken beklenmeyen bir hata oluştu.' },
      { status: 500 }
    );
  }
}
