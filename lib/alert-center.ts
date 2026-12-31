import type { SavedReport } from './report-resolver.ts';
import { getLatestReportsPerTicker, parsePeriodSortKey, parseFinancialNumber } from './valuation.ts';
import { calculateStructuralIntegrity } from './structural-integrity.ts';
import {
  computeSplitAdjustmentForReport,
  type StockSplitEvent,
  type LiveShareMeta,
} from './stock-split.ts';
import type { SectorType } from './sectors.ts';

export type PortfolioAlertType =
  | 'DECISION_CHANGE'
  | 'STOCK_SPLIT'
  | 'NEW_EARNINGS'
  | 'STRUCTURAL_FRAGILE';

export type PortfolioAlertSeverity = 'HIGH' | 'MEDIUM' | 'INFO';

export interface PortfolioAlertItem {
  id: string;
  ticker: string;
  type: PortfolioAlertType;
  severity: PortfolioAlertSeverity;
  scope: 'PORTFOLIO' | 'FAVORITE';
  title: string;
  detail: string;
}

export function buildPortfolioAlerts(params: {
  savedReports: SavedReport[];
  portfolioTickers: string[];
  favoriteTickers: string[];
  livePriceMap?: Record<string, number>;
  liveSplitMap?: Record<string, StockSplitEvent[]>;
  liveShareMetaMap?: Record<string, LiveShareMeta>;
}): PortfolioAlertItem[] {
  const {
    savedReports,
    portfolioTickers,
    favoriteTickers,
    livePriceMap,
    liveSplitMap,
    liveShareMetaMap,
  } = params;

  const portSet = new Set(
    (portfolioTickers || []).map((t) => String(t || '').trim().replace(/\.IS$/i, '').toUpperCase()).filter(Boolean)
  );
  const favSet = new Set(
    (favoriteTickers || []).map((t) => String(t || '').trim().replace(/\.IS$/i, '').toUpperCase()).filter(Boolean)
  );
  if (portSet.size === 0 && favSet.size === 0) return [];

  const latestByTicker = getLatestReportsPerTicker(savedReports || []);
  const alerts: PortfolioAlertItem[] = [];

  for (const rep of latestByTicker) {
    const sym = (rep.ticker || '').trim().replace(/\.IS$/i, '').toUpperCase();
    if (!sym || (!portSet.has(sym) && !favSet.has(sym))) continue;

    const scope: 'PORTFOLIO' | 'FAVORITE' = portSet.has(sym) ? 'PORTFOLIO' : 'FAVORITE';
    const ext = rep.extractedData || {};
    const val = ext.valuation || {};
    const hist = Array.isArray(ext.financial_history) ? ext.financial_history : [];
    const latestHist = hist.length > 0 ? hist[hist.length - 1] : null;

    // 1. Karar Değişimi (en yeni snapshot vs güncel karar — nedenini tarih/skor/fiyat/adil değer ile göster)
    const rawSnaps = Array.isArray((ext as any).analysis_history) ? (ext as any).analysis_history : [];
    const snapTimeMs = (s: any): number => {
      const idNum = Number(s?.id);
      if (Number.isFinite(idNum) && idNum > 1e12) return idNum;
      const parsed = Date.parse(String(s?.createdAt || ''));
      return Number.isFinite(parsed) ? parsed : 0;
    };
    const prevSnaps = [...rawSnaps].sort((a, b) => snapTimeMs(b) - snapTimeMs(a));
    const curDec = String(rep.decision || val.final_decision || 'NÖTR').trim().toUpperCase();
    if (prevSnaps.length > 0) {
      const prevSnap = prevSnaps[0];
      const prevDec = String(prevSnap?.decision || '').trim().toUpperCase();
      if (prevDec && prevDec !== curDec) {
        const downgraded = (prevDec === 'AL' && curDec !== 'AL') || curDec === 'ALMA';
        const parseScoreInt = (v: unknown): number | null => {
          if (typeof v === 'number' && Number.isFinite(v)) return Math.round(v);
          if (typeof v === 'string') {
            const m = v.match(/(\d+(?:[.,]\d+)?)/);
            if (m) {
              const n = Number(m[1].replace(',', '.'));
              return Number.isFinite(n) ? Math.round(n) : null;
            }
          }
          return null;
        };

        const prevPeriod = String(prevSnap?.period || '').trim();
        const curPeriod = String(rep.period || ext.reporting_period || '').trim();
        const prevScore = parseScoreInt(prevSnap?.score);
        const curScore = parseScoreInt(rep.score ?? val.score ?? (ext as any).score);
        const prevPrice = parseFinancialNumber(prevSnap?.price);
        const curPrice = parseFinancialNumber(rep.price);
        const prevFV = parseFinancialNumber(prevSnap?.fairValue);
        const curFV = parseFinancialNumber(rep.fairValue ?? val.fair_value);

        const priceDiffPct =
          prevPrice && prevPrice > 0 && curPrice && curPrice > 0
            ? Math.abs((curPrice - prevPrice) / prevPrice) * 100
            : null;
        const fvDiffPct =
          prevFV && prevFV > 0 && curFV && curFV > 0
            ? Math.abs((curFV - prevFV) / prevFV) * 100
            : null;

        let detail: string;
        if (
          prevPeriod &&
          curPeriod &&
          prevPeriod === curPeriod &&
          (priceDiffPct == null || priceDiffPct < 1) &&
          (fvDiffPct == null || fvDiffPct < 1) &&
          prevScore != null &&
          curScore != null &&
          prevScore !== curScore
        ) {
          const priceStr = curPrice != null ? ` · Fiyat ₺${curPrice.toFixed(2)}` : '';
          const fvStr = curFV != null ? ` · Adil ₺${curFV.toFixed(2)}` : '';
          detail = `${curPeriod} (model güncellemesi) · Skor ${prevScore}→${curScore}/100${priceStr}${fvStr}`;
        } else {
          const parts: string[] = [];
          if (prevPeriod && curPeriod && prevPeriod !== curPeriod) {
            parts.push(`${prevPeriod}→${curPeriod}`);
          } else if (curPeriod) {
            parts.push(curPeriod);
          }
          if (prevScore != null && curScore != null && prevScore !== curScore) {
            parts.push(`Skor ${prevScore}→${curScore}/100`);
          }
          if (prevPrice != null && curPrice != null && priceDiffPct != null && priceDiffPct >= 1) {
            parts.push(`Fiyat ₺${prevPrice.toFixed(2)}→₺${curPrice.toFixed(2)}`);
          }
          if (prevFV != null && curFV != null && fvDiffPct != null && fvDiffPct >= 1) {
            parts.push(`Adil ₺${prevFV.toFixed(2)}→₺${curFV.toFixed(2)}`);
          }
          detail =
            parts.length > 0
              ? parts.join(' · ')
              : `${sym} için önceki analiz kararı (${prevDec}) güncel dönemde ${curDec} olarak değişti.`;
        }

        alerts.push({
          id: `${sym}_DEC_${prevDec}_${curDec}`,
          ticker: sym,
          type: 'DECISION_CHANGE',
          severity: downgraded ? 'HIGH' : 'INFO',
          scope,
          title: `Karar: ${prevDec} → ${curDec}`,
          detail,
        });
      }
    }

    // 2. Bölünme / Bedelsiz Algılama
    const splitAdj = computeSplitAdjustmentForReport({
      reportCreatedAt: rep.createdAt ?? (ext as any).saved_at,
      reportPrice: parseFinancialNumber(rep.price) ?? 0,
      fairValue: parseFinancialNumber(rep.fairValue ?? val.fair_value) ?? 0,
      reportShareCount: parseFinancialNumber(ext.share_count ?? (ext as any).shares_outstanding ?? latestHist?.paid_in_capital),
      livePrice: livePriceMap?.[sym],
      splits: liveSplitMap?.[sym] ?? (ext as any).recent_splits,
      shareMeta: liveShareMetaMap?.[sym],
      alreadyAdjustedUntilTs: (ext as any).split_adjusted_until,
    });
    if (splitAdj.isSplitAdjusted && splitAdj.splitBadge) {
      alerts.push({
        id: `${sym}_SPLIT_${splitAdj.splitBadge}`,
        ticker: sym,
        type: 'STOCK_SPLIT',
        severity: 'MEDIUM',
        scope,
        title: `${splitAdj.splitBadge} Tespit Edildi`,
        detail: `Adil değer bölünme bazında ₺${splitAdj.adjustedFairValue.toFixed(2)} olarak otomatik ölçeklendi; bilançoyu tazeleyebilirsiniz.`,
      });
    }

    // 3. Yeni Bilanço Geldi
    const liveLatestPeriod = liveShareMetaMap?.[sym]?.latestPeriod;
    if (
      liveLatestPeriod &&
      parsePeriodSortKey(liveLatestPeriod) > parsePeriodSortKey(String(rep.period || ext.reporting_period || ''))
    ) {
      alerts.push({
        id: `${sym}_EARNINGS_${liveLatestPeriod}`,
        ticker: sym,
        type: 'NEW_EARNINGS',
        severity: 'MEDIUM',
        scope,
        title: `Yeni Bilanço Hazır (${liveLatestPeriod})`,
        detail: `Mevcut rapor (${rep.period || 'eski'}) dönemine ait; ${liveLatestPeriod} verisiyle güncellenebilir.`,
      });
    }

    // 4. 4.6C KIRILGAN veya Değer Tuzağı Uyarısı
    const sector = (rep.sector || ext.sector || 'INDUSTRIAL') as SectorType;
    const structural = hist.length >= 2 ? calculateStructuralIntegrity(hist, sector) : null;
    if (structural?.applicable && structural.overallRating === 'KIRILGAN') {
      alerts.push({
        id: `${sym}_STRUCTURAL_FRAGILE`,
        ticker: sym,
        type: 'STRUCTURAL_FRAGILE',
        severity: curDec === 'AL' ? 'HIGH' : 'MEDIUM',
        scope,
        title: '4.6C Bilanço Bütünlüğü: KIRILGAN',
        detail: structural.storySummary,
      });
    }
  }

  const weight = { HIGH: 3, MEDIUM: 2, INFO: 1 };
  return alerts.sort((a, b) => weight[b.severity] - weight[a.severity]);
}
