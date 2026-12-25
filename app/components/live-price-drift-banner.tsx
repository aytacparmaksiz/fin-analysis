'use client';

import React, { useEffect, useState } from 'react';
import { RefreshCw, TrendingUp, TrendingDown, AlertTriangle } from 'lucide-react';
import { computeSplitAdjustmentForReport, type StockSplitEvent, type LiveShareMeta } from '@/lib/stock-split';
import { parsePeriodSortKey } from '@/lib/valuation';

interface LivePriceDriftBannerProps {
  ticker: string;
  reportPeriod?: string | null;
  reportCreatedAt?: string | number | null;
  reportPrice: number;
  reportFairValue: number;
  reportShareCount?: number | null;
  recentSplits?: StockSplitEvent[];
  alreadyAdjustedUntilTs?: number | null;
  onRefreshAnalysis?: (ticker: string) => void;
}

export default function LivePriceDriftBanner({
  ticker,
  reportPeriod,
  reportCreatedAt,
  reportPrice,
  reportFairValue,
  reportShareCount,
  recentSplits,
  alreadyAdjustedUntilTs,
  onRefreshAnalysis,
}: LivePriceDriftBannerProps) {
  const [livePrice, setLivePrice] = useState<number | null>(null);
  const [liveSplits, setLiveSplits] = useState<StockSplitEvent[] | undefined>(recentSplits);
  const [shareMeta, setShareMeta] = useState<LiveShareMeta | null>(null);
  const [loading, setLoading] = useState(false);

  const sym = (ticker || '').trim().replace(/\.IS$/i, '').toUpperCase();

  useEffect(() => {
    if (!sym) return;
    let cancelled = false;
    setLoading(true);
    fetch(`/api/live-prices?tickers=${encodeURIComponent(sym)}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled || !json?.success) return;
        const px = Number(json?.prices?.[sym]);
        if (Number.isFinite(px) && px > 0) setLivePrice(px);
        if (Array.isArray(json?.splits?.[sym])) setLiveSplits(json.splits[sym]);
        if (json?.shareMeta?.[sym]) setShareMeta(json.shareMeta[sym]);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sym]);

  if (!sym || (livePrice == null && !loading)) return null;
  if (livePrice == null || livePrice <= 0) return null;

  const splitAdj = computeSplitAdjustmentForReport({
    reportCreatedAt,
    reportPrice,
    fairValue: reportFairValue,
    reportShareCount,
    livePrice,
    splits: liveSplits,
    shareMeta,
    alreadyAdjustedUntilTs,
  });

  const effectiveReportPrice =
    splitAdj.adjustedReportPrice > 0 ? splitAdj.adjustedReportPrice : reportPrice;
  const effectiveFairValue =
    splitAdj.adjustedFairValue > 0 ? splitAdj.adjustedFairValue : reportFairValue;

  const driftPct =
    effectiveReportPrice > 0
      ? Number((((livePrice - effectiveReportPrice) / effectiveReportPrice) * 100).toFixed(1))
      : null;
  const liveUpsidePct =
    effectiveFairValue > 0 && livePrice > 0
      ? Number((((effectiveFairValue - livePrice) / livePrice) * 100).toFixed(1))
      : null;

  const hasNewerQuarter = Boolean(
    shareMeta?.latestPeriod &&
      reportPeriod &&
      parsePeriodSortKey(shareMeta.latestPeriod) > parsePeriodSortKey(reportPeriod)
  );
  const needsRefreshAlert =
    (driftPct !== null && Math.abs(driftPct) >= 15) || splitAdj.isSplitAdjusted || hasNewerQuarter;

  return (
    <div
      className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs ${
        needsRefreshAlert
          ? 'bg-amber-950/25 border-amber-700/50 text-amber-100'
          : 'bg-[#151923] border-[#293142] text-slate-200'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-white">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          Canlı Fiyat: ₺{livePrice.toFixed(2)}
        </span>

        {driftPct !== null && (
          <span
            className={`inline-flex items-center gap-1 font-mono px-2 py-0.5 rounded border ${
              driftPct >= 0
                ? 'bg-emerald-950/60 border-emerald-800/60 text-emerald-300'
                : 'bg-rose-950/60 border-rose-800/60 text-rose-300'
            }`}
          >
            {driftPct >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
            Rapor Fiyatına Göre {driftPct >= 0 ? `+` : `-`}%{Math.abs(driftPct).toFixed(1)}
          </span>
        )}

        {liveUpsidePct !== null && (
          <span className="font-mono text-slate-300">
            Güncel Potansiyel:{' '}
            <strong className={liveUpsidePct >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
              {liveUpsidePct >= 0 ? '+' : '-'}%{Math.abs(liveUpsidePct).toFixed(1)}
            </strong>{' '}
            <span className="text-slate-500">(Adil: ₺{effectiveFairValue.toFixed(2)})</span>
          </span>
        )}

        {splitAdj.splitBadge && (
          <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 font-mono font-semibold">
            {splitAdj.splitBadge}
          </span>
        )}

        {hasNewerQuarter && (
          <span className="px-2 py-0.5 rounded bg-cyan-950/70 border border-cyan-700/60 text-cyan-300 font-mono font-semibold">
            Yeni Bilanço ({shareMeta?.latestPeriod})
          </span>
        )}
      </div>

      {needsRefreshAlert && onRefreshAnalysis && (
        <button
          type="button"
          onClick={() => onRefreshAnalysis(sym)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 font-semibold transition cursor-pointer shrink-0"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
          <span>Güncel Fiyatla Tazele</span>
          <RefreshCw className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}
