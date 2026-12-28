import type {
  UsCockpitCardData,
  UsCockpitChartRange,
  UsCockpitOverview,
  UsCockpitSectorPerf,
  UsCockpitStockSummary,
  UsConsensusSnapshot,
  UsIndexQuote,
  UsPerformanceHorizons,
} from './types.ts';
import { getSecTickerCandidates, normalizeUsTicker } from './us-security.ts';
import { fetchUsMacroSnapshot } from './us-macro-service.ts';
import { fetchUsChartPointsForRange } from './yahoo-service.ts';

const TV_US_SECTOR_TR: Record<string, string> = {
  'Electronic Technology': 'Yarı İletken & Donanım',
  'Technology Services': 'Yazılım & Bulut Bilişim',
  Finance: 'Bankacılık, Sigorta & GYO',
  'Health Technology': 'İlaç & Medikal Teknoloji',
  'Health Services': 'Sağlık Hizmetleri',
  'Retail Trade': 'Perakende & E-Ticaret',
  'Consumer Non-Durables': 'Temel Tüketim',
  'Consumer Durables': 'Dayanıklı Tüketim & Otomotiv',
  'Consumer Services': 'Tüketici Hizmetleri & Medya',
  'Producer Manufacturing': 'Sanayi & Havacılık-Savunma',
  'Energy Minerals': 'Enerji, Petrol & Doğalgaz',
  Utilities: 'Elektrik & Altyapı',
  Communications: 'Telekomünikasyon',
  'Process Industries': 'Kimya & Endüstriyel Girdi',
  Transportation: 'Ulaştırma & Lojistik',
  'Commercial Services': 'Kurumsal & Finansal Hizmetler',
  'Industrial Services': 'Endüstriyel Mühendislik',
  'Non-Energy Minerals': 'Madencilik & Metaller',
  'Distribution Services': 'Toptan Dağıtım',
};

export interface UsTradingViewSnapshot {
  ticker: string;
  name: string;
  exchange: string;
  sectorTr: string;
  priceUsd: number | null;
  changePct: number | null;
  marketCapUsd: number | null;
  sharesOutstanding: number | null;
  peTtm: number | null;
  evEbitdaTtm: number | null;
  pbFq: number | null;
  beta1Y: number | null;
  epsDilutedTtm: number | null;
  epsForecastNextFy: number | null;
  forwardPe: number | null;
  dividendYieldPct: number | null;
  consensus: UsConsensusSnapshot | null;
  perf: UsPerformanceHorizons;
}

const TV_COLUMNS = [
  'name',
  'description',
  'exchange',
  'close',
  'change',
  'market_cap_basic',
  'total_shares_outstanding',
  'price_earnings_ttm',
  'enterprise_value_ebitda_ttm',
  'price_book_fq',
  'beta_1_year',
  'price_target_average',
  'price_target_median',
  'price_target_high',
  'price_target_low',
  'recommendation_mark',
  'earnings_per_share_diluted_ttm',
  'earnings_per_share_forecast_next_fy',
  'dividends_yield_current',
  'Perf.W',
  'Perf.1M',
  'Perf.3M',
  'Perf.6M',
  'Perf.YTD',
  'Perf.Y',
  'sector',
];

function numOrNull(v: unknown, min?: number): number | null {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return null;
  if (min !== undefined && n < min) return null;
  return n;
}

function mapRecommendationLabel(mark: number | null): string {
  if (mark === null) return 'NÖTR';
  if (mark <= 1.5) return 'GÜÇLÜ AL';
  if (mark <= 2.4) return 'AL';
  if (mark <= 3.4) return 'TUT';
  if (mark <= 4.2) return 'SAT';
  return 'GÜÇLÜ SAT';
}

function parseTvRow(d: any[]): UsTradingViewSnapshot | null {
  if (!Array.isArray(d) || d.length < 26) return null;
  const rawName = String(d[0] || '').trim();
  if (!rawName) return null;
  const ticker = normalizeUsTicker(rawName);
  const priceUsd = numOrNull(d[3], 0.0001);
  const changePct = numOrNull(d[4]);
  const marketCapUsd = numOrNull(d[5], 1);
  const sharesOutstanding = numOrNull(d[6], 1);
  const peTtm = numOrNull(d[7], 0.1);
  const evEbitdaTtm = numOrNull(d[8], 0.1);
  const pbFq = numOrNull(d[9], 0.05);
  const beta1Y = numOrNull(d[10]);

  const targetAvg = numOrNull(d[11], 0.01);
  const targetMedian = numOrNull(d[12], 0.01);
  const targetHigh = numOrNull(d[13], 0.01);
  const targetLow = numOrNull(d[14], 0.01);
  const recMark = numOrNull(d[15], 0.5);

  const epsDilutedTtm = numOrNull(d[16]);
  const epsForecastNextFy = numOrNull(d[17]);
  const dividendYieldPct = numOrNull(d[18], 0);

  const forwardPe =
    priceUsd && epsForecastNextFy && epsForecastNextFy > 0
      ? Number((priceUsd / epsForecastNextFy).toFixed(1))
      : null;

  const hasConsensus = targetAvg !== null || targetMedian !== null || recMark !== null;
  const consensus: UsConsensusSnapshot | null = hasConsensus
    ? {
        targetAvg: targetAvg !== null ? Number(targetAvg.toFixed(2)) : null,
        targetMedian: targetMedian !== null ? Number(targetMedian.toFixed(2)) : null,
        targetHigh: targetHigh !== null ? Number(targetHigh.toFixed(2)) : null,
        targetLow: targetLow !== null ? Number(targetLow.toFixed(2)) : null,
        recommendationMark: recMark !== null ? Number(recMark.toFixed(2)) : null,
        recommendationLabel: mapRecommendationLabel(recMark),
      }
    : null;

  const rawSector = String(d[25] || '').trim();
  const sectorTr = TV_US_SECTOR_TR[rawSector] || rawSector || 'ABD Kurumsal';

  return {
    ticker,
    name: String(d[1] || ticker).trim(),
    exchange: String(d[2] || 'NYSE/NASDAQ').trim(),
    sectorTr,
    priceUsd: priceUsd !== null ? Number(priceUsd.toFixed(2)) : null,
    changePct: changePct !== null ? Number(changePct.toFixed(2)) : null,
    marketCapUsd,
    sharesOutstanding,
    peTtm: peTtm !== null ? Number(peTtm.toFixed(1)) : null,
    evEbitdaTtm: evEbitdaTtm !== null ? Number(evEbitdaTtm.toFixed(1)) : null,
    pbFq: pbFq !== null ? Number(pbFq.toFixed(2)) : null,
    beta1Y: beta1Y !== null ? Number(beta1Y.toFixed(2)) : null,
    epsDilutedTtm: epsDilutedTtm !== null ? Number(epsDilutedTtm.toFixed(2)) : null,
    epsForecastNextFy: epsForecastNextFy !== null ? Number(epsForecastNextFy.toFixed(2)) : null,
    forwardPe,
    dividendYieldPct: dividendYieldPct !== null ? Number(dividendYieldPct.toFixed(2)) : null,
    consensus,
    perf: {
      w1: d[19] != null && Number.isFinite(Number(d[19])) ? Number(Number(d[19]).toFixed(2)) : null,
      m1: d[20] != null && Number.isFinite(Number(d[20])) ? Number(Number(d[20]).toFixed(2)) : null,
      m3: d[21] != null && Number.isFinite(Number(d[21])) ? Number(Number(d[21]).toFixed(2)) : null,
      m6: d[22] != null && Number.isFinite(Number(d[22])) ? Number(Number(d[22]).toFixed(2)) : null,
      ytd: d[23] != null && Number.isFinite(Number(d[23])) ? Number(Number(d[23]).toFixed(2)) : null,
      y1: d[24] != null && Number.isFinite(Number(d[24])) ? Number(Number(d[24]).toFixed(2)) : null,
    },
  };
}

async function postTvAmericaScan(payload: Record<string, any>, timeoutMs = 6500): Promise<any | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch('https://scanner.tradingview.com/america/scan', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      body: JSON.stringify(payload),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const singleSnapshotCache = new Map<string, { data: UsTradingViewSnapshot | null; ts: number }>();
const SNAPSHOT_TTL_MS = 2 * 60 * 1000;

export async function fetchUsTradingViewSnapshot(rawTicker: string): Promise<UsTradingViewSnapshot | null> {
  const ticker = normalizeUsTicker(rawTicker);
  const now = Date.now();
  const cached = singleSnapshotCache.get(ticker);
  if (cached && now - cached.ts < SNAPSHOT_TTL_MS) {
    return cached.data;
  }

  // Query both dash and dot candidates (e.g. BRK-B -> BRK.B in TradingView)
  const candidates = getSecTickerCandidates(ticker);
  const json = await postTvAmericaScan({
    filter: [
      { left: 'name', operation: 'in_range', right: candidates },
      { left: 'exchange', operation: 'in_range', right: ['NASDAQ', 'NYSE', 'AMEX'] },
    ],
    columns: TV_COLUMNS,
  });

  const rows: any[] = Array.isArray(json?.data) ? json.data : [];
  let best: UsTradingViewSnapshot | null = null;
  for (const item of rows) {
    const snap = parseTvRow(item?.d);
    if (!snap) continue;
    if (!best || (snap.marketCapUsd ?? 0) > (best.marketCapUsd ?? 0)) {
      best = snap;
    }
  }

  singleSnapshotCache.set(ticker, { data: best, ts: now });
  return best;
}

let cockpitCache: { data: UsCockpitOverview; ts: number } | null = null;
const COCKPIT_TTL_MS = 45 * 1000;

export async function fetchUsCockpitOverview(forceRefresh = false): Promise<UsCockpitOverview> {
  const now = Date.now();
  if (!forceRefresh && cockpitCache && now - cockpitCache.ts < COCKPIT_TTL_MS) {
    return cockpitCache.data;
  }

  const [macro, scanJson] = await Promise.all([
    fetchUsMacroSnapshot(),
    postTvAmericaScan(
      {
        filter: [
          { left: 'exchange', operation: 'in_range', right: ['NASDAQ', 'NYSE'] },
          { left: 'type', operation: 'equal', right: 'stock' },
          { left: 'is_primary', operation: 'equal', right: true },
          { left: 'market_cap_basic', operation: 'greater', right: 15_000_000_000 },
        ],
        options: { lang: 'en' },
        sort: { sortBy: 'market_cap_basic', sortOrder: 'desc' },
        range: [0, 140],
        columns: TV_COLUMNS,
      },
      7500
    ),
  ]);

  const indices: UsIndexQuote[] = [
    macro.sp500 || { symbol: '^GSPC', name: 'S&P 500', price: 0, changePct: null, decimals: 2 },
    macro.nasdaq100 || { symbol: '^NDX', name: 'NASDAQ 100', price: 0, changePct: null, decimals: 2 },
    macro.dowJones || { symbol: '^DJI', name: 'DOW JONES', price: 0, changePct: null, decimals: 2 },
    macro.russell2000 || { symbol: '^RUT', name: 'RUSSELL 2000', price: 0, changePct: null, decimals: 2 },
    macro.tenYearYield || {
      symbol: '^TNX',
      name: 'ABD 10Y',
      price: macro.riskFreeRatePct,
      changePct: null,
      decimals: 2,
    },
    macro.vix || { symbol: '^VIX', name: 'VIX', price: 0, changePct: null, decimals: 2 },
  ];

  const quotesMap: Record<string, UsCockpitStockSummary> = {};
  const stocks: UsCockpitStockSummary[] = [];

  const rows: any[] = Array.isArray(scanJson?.data) ? scanJson.data : [];
  for (const item of rows) {
    const snap = parseTvRow(item?.d);
    if (!snap || !snap.priceUsd || snap.priceUsd <= 0) continue;
    // Skip secondary alphabet duplicate share classes when primary already recorded (e.g. GOOG vs GOOGL)
    if (quotesMap[snap.ticker]) continue;
    const summary: UsCockpitStockSummary = {
      ticker: snap.ticker,
      name: snap.name,
      exchange: snap.exchange,
      sector: snap.sectorTr,
      price: snap.priceUsd,
      changePct: snap.changePct ?? 0,
      marketCapUsd: snap.marketCapUsd,
      pe: snap.peTtm,
      pb: snap.pbFq,
      evEbitda: snap.evEbitdaTtm,
      perf: snap.perf,
    };
    quotesMap[snap.ticker] = summary;
    stocks.push(summary);
  }

  const allTickers = stocks.map((s) => ({
    ticker: s.ticker,
    name: s.name,
    sector: s.sector,
    price: s.price,
    changePct: s.changePct,
  }));

  const sortedByChgDesc = [...stocks].sort((a, b) => b.changePct - a.changePct);
  const topGainers = sortedByChgDesc.slice(0, 10);
  const topLosers = [...stocks].sort((a, b) => a.changePct - b.changePct).slice(0, 10);

  const sectorBuckets = new Map<
    string,
    { sum: number; count: number; leaderTicker: string; leaderChg: number }
  >();
  for (const st of stocks) {
    const cur = sectorBuckets.get(st.sector);
    if (!cur) {
      sectorBuckets.set(st.sector, {
        sum: st.changePct,
        count: 1,
        leaderTicker: st.ticker,
        leaderChg: st.changePct,
      });
    } else {
      cur.sum += st.changePct;
      cur.count += 1;
      if (st.changePct > cur.leaderChg) {
        cur.leaderChg = st.changePct;
        cur.leaderTicker = st.ticker;
      }
    }
  }

  const topSectors: UsCockpitSectorPerf[] = Array.from(sectorBuckets.entries())
    .map(([sector, b]) => ({
      sector,
      avgChangePct: Number((b.sum / b.count).toFixed(2)),
      stockCount: b.count,
      leaderTicker: b.leaderTicker,
      leaderChangePct: Number(b.leaderChg.toFixed(2)),
    }))
    .sort((a, b) => b.avgChangePct - a.avgChangePct);

  const overview: UsCockpitOverview = {
    updatedAt: new Date().toISOString(),
    macro,
    indices,
    allTickers,
    quotesMap,
    topGainers,
    topLosers,
    topSectors,
  };

  cockpitCache = { data: overview, ts: now };
  return overview;
}

export async function fetchUsCockpitCardData(
  rawTicker: string,
  range: UsCockpitChartRange
): Promise<UsCockpitCardData | null> {
  const ticker = normalizeUsTicker(rawTicker);
  const [tvSnap, chartSeries] = await Promise.all([
    fetchUsTradingViewSnapshot(ticker),
    fetchUsChartPointsForRange(ticker, range),
  ]);

  const price = chartSeries.price ?? tvSnap?.priceUsd ?? null;
  if (!price || price <= 0) return null;

  return {
    ticker,
    name: tvSnap?.name || ticker,
    exchange: tvSnap?.exchange || 'NYSE/NASDAQ',
    sector: tvSnap?.sectorTr || 'ABD Piyasası',
    range,
    price: Number(price.toFixed(2)),
    prevClose: chartSeries.prevClose,
    changePct: tvSnap?.changePct ?? chartSeries.changePct,
    dayHigh: chartSeries.dayHigh,
    dayLow: chartSeries.dayLow,
    points: chartSeries.points,
    multiples: {
      pe: tvSnap?.peTtm ?? null,
      pb: tvSnap?.pbFq ?? null,
      evEbitda: tvSnap?.evEbitdaTtm ?? null,
      marketCapUsd: tvSnap?.marketCapUsd ?? null,
    },
    perf: tvSnap?.perf || { w1: null, m1: null, m3: null, m6: null, ytd: null, y1: null },
    updatedAt: new Date().toISOString(),
  };
}
