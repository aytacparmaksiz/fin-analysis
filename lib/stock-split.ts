export interface StockSplitEvent {
  date: string;
  timestamp: number;
  numerator: number;
  denominator: number;
  factor: number;
  splitRatio: string;
}

export interface LiveShareMeta {
  paidInCapitalMnTl?: number | null;
  marketCapMnTl?: number | null;
  latestPeriod?: string | null;
}

export interface SplitAdjustmentParams {
  reportCreatedAt?: string | number | null;
  reportPrice: number;
  fairValue: number;
  reportShareCount?: number | null;
  livePrice?: number | null;
  splits?: StockSplitEvent[];
  shareMeta?: LiveShareMeta | null;
  alreadyAdjustedUntilTs?: number | null;
}

export interface SplitAdjustmentResult {
  splitFactor: number;
  isSplitAdjusted: boolean;
  appliedSplits: StockSplitEvent[];
  adjustedFairValue: number;
  adjustedReportPrice: number;
  splitBadge: string | null;
}

export function parseYahooSplitEvents(rawSplits: unknown): StockSplitEvent[] {
  if (!rawSplits || typeof rawSplits !== 'object') return [];
  const events: StockSplitEvent[] = [];

  for (const [key, entry] of Object.entries(rawSplits as Record<string, any>)) {
    if (!entry || typeof entry !== 'object') continue;
    const numerator = Number(entry.numerator);
    const denominator = Number(entry.denominator);
    const ts = Number(entry.date ?? key);
    if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || numerator <= 0 || denominator <= 0) {
      continue;
    }
    if (!Number.isFinite(ts) || ts <= 0) continue;
    const factor = numerator / denominator;
    if (!Number.isFinite(factor) || factor <= 0 || Math.abs(factor - 1) <= 0.02) {
      continue;
    }
    const isoDate = new Date(ts * 1000).toISOString().slice(0, 10);
    const splitRatio =
      typeof entry.splitRatio === 'string' && entry.splitRatio.trim()
        ? entry.splitRatio.trim()
        : `${numerator}:${denominator}`;

    events.push({
      date: isoDate,
      timestamp: Math.floor(ts),
      numerator,
      denominator,
      factor,
      splitRatio,
    });
  }

  return events.sort((a, b) => a.timestamp - b.timestamp);
}

export function periodToEndTimestampMs(period: string | null | undefined): number | null {
  if (!period) return null;
  const match = String(period).trim().match(/^(\d{4})[/.-](\d{1,2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) return null;
  return Date.UTC(year, month, 0, 23, 59, 59);
}

export function computePostDateSplitFactor(
  splits: StockSplitEvent[] | undefined,
  referenceTimestampMs: number | null | undefined
): { factor: number; appliedSplits: StockSplitEvent[] } {
  if (!Array.isArray(splits) || splits.length === 0 || !referenceTimestampMs || !Number.isFinite(referenceTimestampMs)) {
    return { factor: 1, appliedSplits: [] };
  }
  let factor = 1;
  const appliedSplits: StockSplitEvent[] = [];
  for (const s of splits) {
    if (s.timestamp * 1000 > referenceTimestampMs) {
      factor *= s.factor;
      appliedSplits.push(s);
    }
  }
  return { factor, appliedSplits };
}

function formatSplitBadge(factor: number): string | null {
  if (!Number.isFinite(factor) || Math.abs(factor - 1) <= 0.02) return null;
  if (factor >= 1) {
    const rounded = Math.round(factor);
    const label = Math.abs(factor - rounded) < 0.05 ? String(rounded) : factor.toFixed(1);
    return `${label}x Bölünme`;
  }
  const inv = 1 / factor;
  const roundedInv = Math.round(inv);
  const label = Math.abs(inv - roundedInv) < 0.05 ? String(roundedInv) : inv.toFixed(1);
  return `1/${label} Ters Bölünme`;
}

function parseTimestampMs(val: string | number | null | undefined): number | null {
  if (val == null || val === '') return null;
  if (typeof val === 'number') {
    if (!Number.isFinite(val) || val <= 0) return null;
    return val > 1e12 ? val : val * 1000;
  }
  const num = Number(val);
  if (Number.isFinite(num) && num > 0) {
    return num > 1e12 ? num : num * 1000;
  }
  const parsed = Date.parse(String(val));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function computeSplitAdjustmentForReport(params: SplitAdjustmentParams): SplitAdjustmentResult {
  const {
    reportCreatedAt,
    reportPrice,
    fairValue,
    reportShareCount,
    livePrice,
    splits,
    shareMeta,
    alreadyAdjustedUntilTs,
  } = params;

  const safeReportPrice = Number.isFinite(reportPrice) && reportPrice > 0 ? reportPrice : 0;
  const safeFairValue = Number.isFinite(fairValue) && fairValue > 0 ? fairValue : 0;
  const safeLivePrice = livePrice != null && Number.isFinite(livePrice) && livePrice > 0 ? livePrice : 0;
  const safeReportShares =
    reportShareCount != null && Number.isFinite(reportShareCount) && reportShareCount > 0 ? reportShareCount : 0;

  const reportTsMs = parseTimestampMs(reportCreatedAt) ?? 0;
  const adjustedUntilMs = parseTimestampMs(alreadyAdjustedUntilTs) ?? 0;
  const effectiveCutoffMs = Math.max(reportTsMs, adjustedUntilMs);

  let splitFactor = 1;
  let appliedSplits: StockSplitEvent[] = [];

  // Signal 1: Yahoo split events after report creation / last split adjustment
  if (Array.isArray(splits) && splits.length > 0) {
    const postReport = computePostDateSplitFactor(splits, effectiveCutoffMs);
    if (postReport.appliedSplits.length > 0 && Math.abs(postReport.factor - 1) > 0.02) {
      let alreadyPostSplit = false;
      if ((postReport.factor >= 1.5 || postReport.factor <= 0.7) && safeLivePrice > 0 && safeReportPrice > 0) {
        const priceRatio = safeReportPrice / safeLivePrice;
        const priceAlreadyMatchesLive = priceRatio >= 0.6 && priceRatio <= 1.65;
        let sharesConfirmPreSplit = false;
        if (safeReportShares > 0 && shareMeta?.paidInCapitalMnTl && shareMeta.paidInCapitalMnTl > 0) {
          const liveShares = shareMeta.paidInCapitalMnTl * 1_000_000;
          const shareRatio = liveShares / safeReportShares;
          if (Math.abs(shareRatio - postReport.factor) / postReport.factor < 0.25) {
            sharesConfirmPreSplit = true;
          }
        }
        if (priceAlreadyMatchesLive && !sharesConfirmPreSplit) {
          alreadyPostSplit = true;
        }
      }
      if (!alreadyPostSplit) {
        splitFactor = postReport.factor;
        appliedSplits = postReport.appliedSplits;
      }
    }

    // Signal 2: Post-split stale report (split occurred within 180 days before reportTsMs,
    // e.g. report analyzed right after split using stale pre-split İş Yatırım data)
    if (splitFactor === 1 && reportTsMs > 0) {
      const lookbackMs = 180 * 24 * 60 * 60 * 1000;
      const recentSplits = splits.filter(
        (s) =>
          s.timestamp * 1000 <= reportTsMs &&
          s.timestamp * 1000 >= reportTsMs - lookbackMs &&
          s.timestamp * 1000 > adjustedUntilMs
      );
      if (recentSplits.length > 0) {
        let candidateFactor = 1;
        for (const s of recentSplits) candidateFactor *= s.factor;
        if (
          Math.abs(candidateFactor - 1) > 0.02 &&
          safeReportPrice > 0 &&
          safeLivePrice > 0
        ) {
          const priceRatio = safeReportPrice / safeLivePrice;
          if (priceRatio >= 0.55 * candidateFactor && priceRatio <= 1.85 * candidateFactor) {
            splitFactor = candidateFactor;
            appliedSplits = recentSplits;
          }
        }
      }
    }
  }

  // Signal 3: Live İş Yatırım share-count ratio fallback when Yahoo split feed is unavailable
  if (
    splitFactor === 1 &&
    shareMeta?.paidInCapitalMnTl &&
    shareMeta.paidInCapitalMnTl > 0 &&
    safeReportShares > 0
  ) {
    const liveShares = shareMeta.paidInCapitalMnTl * 1_000_000;
    const shareRatio = liveShares / safeReportShares;
    if (shareRatio >= 1.25 || shareRatio <= 0.8) {
      const priceMatchesShareRatio =
        !(safeLivePrice > 0 && safeReportPrice > 0) ||
        (safeReportPrice / safeLivePrice >= 0.5 * shareRatio &&
          safeReportPrice / safeLivePrice <= 2.0 * shareRatio);
      if (priceMatchesShareRatio) {
        splitFactor = shareRatio;
      }
    }
  }

  const isSplitAdjusted = Math.abs(splitFactor - 1) > 0.02;
  if (!isSplitAdjusted) {
    return {
      splitFactor: 1,
      isSplitAdjusted: false,
      appliedSplits: [],
      adjustedFairValue: safeFairValue,
      adjustedReportPrice: safeReportPrice,
      splitBadge: null,
    };
  }

  return {
    splitFactor,
    isSplitAdjusted: true,
    appliedSplits,
    adjustedFairValue: safeFairValue > 0 ? safeFairValue / splitFactor : 0,
    adjustedReportPrice: safeReportPrice > 0 ? safeReportPrice / splitFactor : 0,
    splitBadge: formatSplitBadge(splitFactor),
  };
}

export function scaleExtractedValuationBySplit(
  extractedData: any,
  splitFactor: number,
  latestSplitTimestamp?: number
): any {
  if (!extractedData || typeof extractedData !== 'object' || !Number.isFinite(splitFactor) || splitFactor <= 0) {
    return extractedData;
  }
  if (Math.abs(splitFactor - 1) <= 0.02) {
    return extractedData;
  }

  const scalePrice = (v: unknown): number | undefined => {
    if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return undefined;
    return Number((v / splitFactor).toFixed(2));
  };

  const cloned: Record<string, any> = { ...extractedData };

  if (cloned.valuation && typeof cloned.valuation === 'object') {
    const valCopy: Record<string, any> = { ...cloned.valuation };
    const priceFields = [
      'fair_value',
      'target_price_12m',
      'fair_value_12m',
      'pv_fair_value',
      'current_price',
      'bear_price',
      'bull_price',
      'composite_fair_value',
      'dcf_fair_value',
      'multiples_fair_value',
      'implied_price',
      'consensus_target_price',
    ];
    for (const field of priceFields) {
      const scaled = scalePrice(valCopy[field]);
      if (scaled !== undefined) {
        valCopy[field] = scaled;
      }
    }

    if (valCopy.dcf_summary && typeof valCopy.dcf_summary === 'object') {
      const dcfCopy: Record<string, any> = { ...valCopy.dcf_summary };
      for (const df of ['fair_value', 'pv_fair_value', 'target_price_12m', 'per_share_value']) {
        const s = scalePrice(dcfCopy[df]);
        if (s !== undefined) dcfCopy[df] = s;
      }
      valCopy.dcf_summary = dcfCopy;
    }

    if (Array.isArray(valCopy.fair_value_trend)) {
      valCopy.fair_value_trend = valCopy.fair_value_trend.map((pt: any) => {
        if (!pt || typeof pt !== 'object') return pt;
        const ptCopy: Record<string, any> = { ...pt };
        for (const tf of ['fair_value', 'price', 'target_price']) {
          const s = scalePrice(ptCopy[tf]);
          if (s !== undefined) ptCopy[tf] = s;
        }
        return ptCopy;
      });
    }

    if (valCopy.sensitivity_matrix && typeof valCopy.sensitivity_matrix === 'object') {
      const matCopy: Record<string, any> = { ...valCopy.sensitivity_matrix };
      if (Array.isArray(matCopy.rows)) {
        matCopy.rows = matCopy.rows.map((r: any) => {
          if (!r || typeof r !== 'object') return r;
          return Array.isArray(r.values)
            ? { ...r, values: r.values.map((v: any) => scalePrice(v) ?? v) }
            : r;
        });
      }
      if (Array.isArray(matCopy.matrix)) {
        matCopy.matrix = matCopy.matrix.map((row: any) =>
          Array.isArray(row) ? row.map((v: any) => scalePrice(v) ?? v) : row
        );
      }
      valCopy.sensitivity_matrix = matCopy;
    }

    cloned.valuation = valCopy;
  }

  const scaledTopPrice = scalePrice(cloned.current_price);
  if (scaledTopPrice !== undefined) {
    cloned.current_price = scaledTopPrice;
  }

  const rawShareCount = Number(String(cloned.share_count ?? cloned.shares_outstanding ?? '').replace(/[^0-9.]/g, ''));
  if (Number.isFinite(rawShareCount) && rawShareCount > 0) {
    const nextShares = Math.round(rawShareCount * splitFactor);
    cloned.share_count = String(nextShares);
    cloned.shares_outstanding = nextShares;
  } else if (typeof cloned.shares_outstanding === 'number' && cloned.shares_outstanding > 0) {
    const nextShares = Math.round(cloned.shares_outstanding * splitFactor);
    cloned.shares_outstanding = nextShares;
    cloned.share_count = String(nextShares);
  }

  if (Array.isArray(cloned.financial_history) && cloned.financial_history.length > 0) {
    const nextHistory = [...cloned.financial_history];
    const lastIdx = nextHistory.length - 1;
    const lastItem = nextHistory[lastIdx];
    if (lastItem && typeof lastItem === 'object') {
      const nextLast = { ...lastItem };
      if (typeof nextLast.paid_in_capital === 'number' && nextLast.paid_in_capital > 0) {
        nextLast.paid_in_capital = Math.round(nextLast.paid_in_capital * splitFactor);
      }
      nextHistory[lastIdx] = nextLast;
    }
    cloned.financial_history = nextHistory;
  }

  if (latestSplitTimestamp && Number.isFinite(latestSplitTimestamp) && latestSplitTimestamp > 0) {
    cloned.split_adjusted_until = Math.floor(latestSplitTimestamp);
  }
  cloned.split_adjustment_factor = Number(splitFactor.toFixed(4));

  return cloned;
}
