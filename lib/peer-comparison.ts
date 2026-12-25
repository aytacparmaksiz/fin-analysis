import type { SavedReport } from './report-resolver.ts';
import { getCompanySectorDisplayName, detectSector, type SectorType } from './sectors.ts';
import { parseFinancialNumber, getLatestReportsPerTicker } from './valuation.ts';
import { calculateStructuralIntegrity } from './structural-integrity.ts';

export interface PeerComparisonRow {
  ticker: string;
  companyName: string;
  sectorDisplayName: string;
  isCurrent: boolean;
  roicPct: number | null;
  evaSpreadPct: number | null;
  evEbitda: number | null;
  pe: number | null;
  cashConversionPct: number | null;
  structuralRating: 'SAĞLAM' | 'DENGELİ' | 'KIRILGAN' | null;
  score: number | null;
  upsidePct: number | null;
  decision: 'AL' | 'NÖTR' | 'ALMA';
}

export interface PeerComparisonMatrix {
  sectorGroupName: string;
  isSubSectorMatch: boolean;
  rows: PeerComparisonRow[];
}

function getCanonicalSubSector(rep: SavedReport): { display: string; macro: SectorType } {
  const sym = (rep.ticker || '').trim().replace(/\.IS$/i, '').toUpperCase();
  const macro =
    (rep.sector as SectorType) ||
    (rep.extractedData?.sector as SectorType) ||
    detectSector(sym, rep.extractedData?.company_name) ||
    'INDUSTRIAL';
  const display = getCompanySectorDisplayName(sym, macro);
  return { display, macro };
}

function extractRowFromReport(rep: SavedReport, isCurrent: boolean): PeerComparisonRow {
  const sym = (rep.ticker || '').trim().replace(/\.IS$/i, '').toUpperCase();
  const ext = rep.extractedData || {};
  const val = ext.valuation || {};
  const hist = Array.isArray(ext.financial_history) ? ext.financial_history : [];
  const latest = hist.length > 0 ? hist[hist.length - 1] : {};
  const { display, macro } = getCanonicalSubSector(rep);

  const roicPct = parseFinancialNumber(latest?.roic ?? ext.unified_metrics?.margins?.roic);
  const waccPct = parseFinancialNumber(
    (latest?.is_tms29 && latest?.real_wacc != null)
      ? latest.real_wacc
      : (latest?.benchmark_wacc ?? latest?.real_wacc ?? latest?.wacc ?? ext.unified_metrics?.margins?.wacc)
  );
  const evaSpreadPct =
    parseFinancialNumber(latest?.eva_spread ?? ext.unified_metrics?.margins?.evaSpread) ??
    (roicPct !== null && waccPct !== null ? Number((roicPct - waccPct).toFixed(1)) : null);

  const mult = ext.market_multiples || {};
  const evEbitda = parseFinancialNumber(mult.ev_ebitda ?? ext.unified_metrics?.valuation?.evEbitda);
  const pe = parseFinancialNumber(mult.pe ?? ext.unified_metrics?.valuation?.pe);

  const ocf = parseFinancialNumber(latest?.operating_cash_flow);
  const ni = parseFinancialNumber(latest?.net_income);
  const cashConversionPct =
    ocf !== null && ni !== null && ni > 0 ? Number(((ocf / ni) * 100).toFixed(0)) : null;

  const structural =
    hist.length >= 2 ? calculateStructuralIntegrity(hist, macro) : null;
  const structuralRating = structural?.applicable ? structural.overallRating : null;

  const score = parseFinancialNumber(rep.score ?? ext.scoreResult?.totalScore);
  const priceNum = parseFinancialNumber(rep.price ?? val.current_price) ?? 0;
  const fvNum = parseFinancialNumber(rep.fairValue ?? val.fair_value) ?? 0;
  const upsidePct =
    priceNum > 0 && fvNum > 0
      ? Number((((fvNum - priceNum) / priceNum) * 100).toFixed(1))
      : parseFinancialNumber(val.discount_pct);

  const rawDec = String(rep.decision || val.final_decision || val.decision || 'NÖTR')
    .trim()
    .toUpperCase();
  const decision: 'AL' | 'NÖTR' | 'ALMA' =
    rawDec === 'AL' ? 'AL' : rawDec === 'ALMA' ? 'ALMA' : 'NÖTR';

  return {
    ticker: sym,
    companyName: String((rep as any).companyName || ext.company_name || sym),
    sectorDisplayName: display,
    isCurrent,
    roicPct: roicPct !== null ? Number(roicPct.toFixed(1)) : null,
    evaSpreadPct: evaSpreadPct !== null ? Number(evaSpreadPct.toFixed(1)) : null,
    evEbitda: evEbitda !== null && evEbitda > 0 ? Number(evEbitda.toFixed(1)) : null,
    pe: pe !== null && pe > 0 ? Number(pe.toFixed(1)) : null,
    cashConversionPct,
    structuralRating,
    score: score !== null ? Math.round(score) : null,
    upsidePct,
    decision,
  };
}

export function buildPeerComparisonMatrix(
  currentReport: SavedReport,
  allReports: SavedReport[],
  maxPeers = 8
): PeerComparisonMatrix {
  const curSym = (currentReport?.ticker || '').trim().replace(/\.IS$/i, '').toUpperCase();
  const { display: curSubSector, macro: curMacro } = getCanonicalSubSector(currentReport);
  const unique = getLatestReportsPerTicker(allReports || []);

  const exactSubPeers = unique.filter((r) => {
    const sym = (r.ticker || '').trim().replace(/\.IS$/i, '').toUpperCase();
    if (!sym || sym === curSym) return false;
    return getCanonicalSubSector(r).display === curSubSector;
  });

  const isSubSectorMatch = exactSubPeers.length >= 2;
  const candidatePeers = isSubSectorMatch
    ? exactSubPeers
    : unique.filter((r) => {
        const sym = (r.ticker || '').trim().replace(/\.IS$/i, '').toUpperCase();
        if (!sym || sym === curSym) return false;
        return getCanonicalSubSector(r).macro === curMacro;
      });

  const currentRow = extractRowFromReport(currentReport, true);
  const peerRows = candidatePeers
    .map((r) => extractRowFromReport(r, false))
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1))
    .slice(0, Math.max(1, maxPeers - 1));

  return {
    sectorGroupName: isSubSectorMatch ? curSubSector : `${curSubSector} & Sektör Grubu`,
    isSubSectorMatch,
    rows: [currentRow, ...peerRows],
  };
}
