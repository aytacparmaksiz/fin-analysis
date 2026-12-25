import type { SavedReport } from './report-resolver.ts';
import { parseFinancialNumber, getLatestReportsPerTicker } from './valuation.ts';
import { computeSplitAdjustmentForReport, type StockSplitEvent } from './stock-split.ts';

export interface BacktestCallRecord {
  ticker: string;
  decision: 'AL' | 'NÖTR' | 'ALMA';
  entryDate: string;
  entryPrice: number;
  currentPrice: number;
  realizedReturnPct: number;
  targetUpsideAtEntryPct: number | null;
  hitSuccess: boolean;
}

export interface BacktestBucketStats {
  decision: 'AL' | 'NÖTR' | 'ALMA';
  count: number;
  avgReturnPct: number | null;
  medianReturnPct: number | null;
  hitRatePct: number | null;
}

export interface ModelBacktestScorecard {
  totalEvaluated: number;
  buckets: {
    AL: BacktestBucketStats;
    NOTR: BacktestBucketStats;
    ALMA: BacktestBucketStats;
  };
  alphaSpreadAlMinusAlma: number | null;
  topCalls: BacktestCallRecord[];
}

function median(vals: number[]): number | null {
  if (vals.length === 0) return null;
  const sorted = [...vals].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function buildBucket(
  decision: 'AL' | 'NÖTR' | 'ALMA',
  rows: BacktestCallRecord[]
): BacktestBucketStats {
  if (rows.length === 0) {
    return { decision, count: 0, avgReturnPct: null, medianReturnPct: null, hitRatePct: null };
  }
  const rets = rows.map((r) => r.realizedReturnPct);
  const avg = rets.reduce((a, b) => a + b, 0) / rets.length;
  const med = median(rets);
  const hits = rows.filter((r) => r.hitSuccess).length;
  return {
    decision,
    count: rows.length,
    avgReturnPct: Number(avg.toFixed(1)),
    medianReturnPct: med !== null ? Number(med.toFixed(1)) : null,
    hitRatePct: Number(((hits / rows.length) * 100).toFixed(1)),
  };
}

export function computeModelBacktestScorecard(
  reports: SavedReport[],
  livePriceMap?: Record<string, number>,
  liveSplitMap?: Record<string, StockSplitEvent[]>,
  nowMs: number = Date.now()
): ModelBacktestScorecard {
  const latestByTicker = getLatestReportsPerTicker(reports || []);
  const calls: BacktestCallRecord[] = [];
  const MIN_AGE_MS = 7 * 24 * 60 * 60 * 1000;

  for (const rep of latestByTicker) {
    const sym = (rep.ticker || '').trim().replace(/\.IS$/i, '').toUpperCase();
    if (!sym) continue;

    const ext = rep.extractedData || {};
    const livePx = livePriceMap?.[sym];
    const currentFallbackPx = parseFinancialNumber(rep.price ?? ext.valuation?.current_price) ?? 0;
    const currentPrice =
      typeof livePx === 'number' && Number.isFinite(livePx) && livePx > 0 ? livePx : currentFallbackPx;
    if (currentPrice <= 0) continue;

    const splits = liveSplitMap?.[sym] ?? (ext as any)?.recent_splits;
    const history = Array.isArray((ext as any).analysis_history) ? (ext as any).analysis_history : [];
    const seenIds = new Set<string>();

    // 1. Öncelik: Geçmiş karar anlık görüntüleri (analysis_history)
    for (const snap of history) {
      if (!snap || typeof snap !== 'object') continue;
      const snapId = String(snap.id || `${sym}_${snap.createdAt || ''}`);
      if (seenIds.has(snapId)) continue;
      seenIds.add(snapId);

      const snapCreatedMs = Date.parse(String(snap.createdAt || ''));
      if (!Number.isFinite(snapCreatedMs) || nowMs - snapCreatedMs < MIN_AGE_MS) continue;

      const rawEntryPx = parseFinancialNumber(snap.price) ?? 0;
      const rawEntryFv = parseFinancialNumber(snap.fairValue) ?? 0;
      if (rawEntryPx <= 0) continue;

      const splitAdj = computeSplitAdjustmentForReport({
        reportCreatedAt: snap.createdAt,
        reportPrice: rawEntryPx,
        fairValue: rawEntryFv,
        livePrice: currentPrice,
        splits,
      });
      const entryPx = splitAdj.adjustedReportPrice > 0 ? splitAdj.adjustedReportPrice : rawEntryPx;
      if (entryPx <= 0) continue;

      const realized = Number((((currentPrice - entryPx) / entryPx) * 100).toFixed(1));
      const rawDec = String(snap.decision || 'NÖTR').trim().toUpperCase();
      const decision: 'AL' | 'NÖTR' | 'ALMA' =
        rawDec === 'AL' ? 'AL' : rawDec === 'ALMA' ? 'ALMA' : 'NÖTR';
      const hitSuccess =
        decision === 'AL' ? realized > 0 : decision === 'ALMA' ? realized <= 5 : Math.abs(realized) <= 25;

      calls.push({
        ticker: sym,
        decision,
        entryDate: String(snap.createdAt).slice(0, 10),
        entryPrice: Number(entryPx.toFixed(2)),
        currentPrice: Number(currentPrice.toFixed(2)),
        realizedReturnPct: realized,
        targetUpsideAtEntryPct: parseFinancialNumber(snap.discountPct),
        hitSuccess,
      });
    }

    // 2. Raporun kendisi en az 7 günlükse ve canlı fiyat farklıysa kaydet
    const repCreatedMs = Date.parse(String(rep.createdAt || (ext as any)?.saved_at || ''));
    if (Number.isFinite(repCreatedMs) && nowMs - repCreatedMs >= MIN_AGE_MS && typeof livePx === 'number' && livePx > 0) {
      const rawRepPx = parseFinancialNumber(rep.price) ?? 0;
      const rawRepFv = parseFinancialNumber(rep.fairValue ?? ext.valuation?.fair_value) ?? 0;
      if (rawRepPx > 0) {
        const splitAdj = computeSplitAdjustmentForReport({
          reportCreatedAt: rep.createdAt || (ext as any)?.saved_at,
          reportPrice: rawRepPx,
          fairValue: rawRepFv,
          livePrice: currentPrice,
          splits,
          alreadyAdjustedUntilTs: (ext as any)?.split_adjusted_until,
        });
        const entryPx = splitAdj.adjustedReportPrice > 0 ? splitAdj.adjustedReportPrice : rawRepPx;
        const realized = Number((((currentPrice - entryPx) / entryPx) * 100).toFixed(1));
        const rawDec = String(rep.decision || ext.valuation?.final_decision || 'NÖTR').trim().toUpperCase();
        const decision: 'AL' | 'NÖTR' | 'ALMA' =
          rawDec === 'AL' ? 'AL' : rawDec === 'ALMA' ? 'ALMA' : 'NÖTR';
        const hitSuccess =
          decision === 'AL' ? realized > 0 : decision === 'ALMA' ? realized <= 5 : Math.abs(realized) <= 25;

        calls.push({
          ticker: sym,
          decision,
          entryDate: new Date(repCreatedMs).toISOString().slice(0, 10),
          entryPrice: Number(entryPx.toFixed(2)),
          currentPrice: Number(currentPrice.toFixed(2)),
          realizedReturnPct: realized,
          targetUpsideAtEntryPct: parseFinancialNumber(ext.valuation?.discount_pct),
          hitSuccess,
        });
      }
    }
  }

  const alRows = calls.filter((c) => c.decision === 'AL');
  const notrRows = calls.filter((c) => c.decision === 'NÖTR');
  const almaRows = calls.filter((c) => c.decision === 'ALMA');

  const alBucket = buildBucket('AL', alRows);
  const notrBucket = buildBucket('NÖTR', notrRows);
  const almaBucket = buildBucket('ALMA', almaRows);

  const alphaSpreadAlMinusAlma =
    alBucket.avgReturnPct !== null && almaBucket.avgReturnPct !== null
      ? Number((alBucket.avgReturnPct - almaBucket.avgReturnPct).toFixed(1))
      : null;

  const topCalls = [...calls]
    .sort((a, b) => Math.abs(b.realizedReturnPct) - Math.abs(a.realizedReturnPct))
    .slice(0, 8);

  return {
    totalEvaluated: calls.length,
    buckets: { AL: alBucket, NOTR: notrBucket, ALMA: almaBucket },
    alphaSpreadAlMinusAlma,
    topCalls,
  };
}
