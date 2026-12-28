import type { UsFinancialPeriod, UsSbcAndYieldAudit } from './types.ts';

/**
 * Computes SBC-Adjusted Free Cash Flow (Owner Earnings), share dilution,
 * SBC sterilization ratio, and Net Buyback + Dividend Total Shareholder Yield.
 */
export function computeUsSbcAndYieldAudit(
  ttm: UsFinancialPeriod,
  annualHistory: UsFinancialPeriod[],
  marketCapUsd: number
): UsSbcAndYieldAudit {
  const ocf = ttm.operating_cash_flow;
  const capex = ttm.capex ?? 0;
  const sbc = ttm.sbc ?? 0;
  const rev = ttm.revenue;

  const fcfGaapUsd = ocf !== null ? ocf - capex : null;
  const fcfSbcAdjustedUsd = ocf !== null ? ocf - capex - sbc : null;

  const sbcToRevenuePct =
    rev !== null && rev > 0 && ttm.sbc !== null ? (sbc / rev) * 100 : null;
  const sbcToOcfPct =
    ocf !== null && ocf > 0 && ttm.sbc !== null ? (sbc / ocf) * 100 : null;
  const fcfConversionPct =
    fcfSbcAdjustedUsd !== null && ttm.net_income !== null && ttm.net_income > 0
      ? (fcfSbcAdjustedUsd / ttm.net_income) * 100
      : null;

  // Share dilution (YoY and 3Y CAGR)
  const sharePeriods = annualHistory.filter((p) => p.diluted_shares !== null && p.diluted_shares > 0);
  let shareDilutionYoYPct: number | null = null;
  let shareDilution3YCagrPct: number | null = null;

  if (sharePeriods.length >= 2) {
    const latest = sharePeriods[sharePeriods.length - 1].diluted_shares!;
    const prev = sharePeriods[sharePeriods.length - 2].diluted_shares!;
    if (prev > 0) {
      shareDilutionYoYPct = ((latest - prev) / prev) * 100;
    }
  }
  if (sharePeriods.length >= 4) {
    const latest = sharePeriods[sharePeriods.length - 1].diluted_shares!;
    const base3y = sharePeriods[sharePeriods.length - 4].diluted_shares!;
    if (base3y > 0) {
      shareDilution3YCagrPct = (Math.pow(latest / base3y, 1 / 3) - 1) * 100;
    }
  }

  // Buyback & Dividend Yield
  const mcap = marketCapUsd > 0 ? marketCapUsd : 0;
  const dividends = Math.max(0, ttm.dividends_paid ?? 0);
  const buybacks = Math.max(0, ttm.share_repurchases ?? 0);
  const issuance = Math.max(0, ttm.share_issuance ?? 0);

  const dividendYieldPct = mcap > 0 ? (dividends / mcap) * 100 : null;
  const grossBuybackYieldPct = mcap > 0 ? (buybacks / mcap) * 100 : null;
  // Net buyback deducts SBC / share issuance to prevent counting dilution-offsetting buybacks as net return
  const dilutionLeakage = Math.max(sbc, issuance);
  const netBuybackYieldPct = mcap > 0 ? ((buybacks - dilutionLeakage) / mcap) * 100 : null;
  const totalShareholderYieldPct =
    dividendYieldPct !== null && netBuybackYieldPct !== null
      ? dividendYieldPct + netBuybackYieldPct
      : null;

  const sbcSterilizationRatioPct =
    buybacks > 0 && ttm.sbc !== null ? (sbc / buybacks) * 100 : null;

  // Debt-Funded Buyback check: (Buybacks + Dividends) > FCF_GAAP AND Net Debt increased YoY
  let netDebtIncreased = false;
  if (annualHistory.length >= 2) {
    const latest = annualHistory[annualHistory.length - 1];
    const prev = annualHistory[annualHistory.length - 2];
    const latestNetDebt = (latest.total_debt ?? 0) - (latest.cash_and_equivalents ?? 0);
    const prevNetDebt = (prev.total_debt ?? 0) - (prev.cash_and_equivalents ?? 0);
    netDebtIncreased = latestNetDebt > prevNetDebt * 1.05 && latestNetDebt > 0;
  }
  const totalCapitalReturned = buybacks + dividends;
  const isDebtFundedBuyback =
    totalCapitalReturned > 0 &&
    fcfGaapUsd !== null &&
    totalCapitalReturned > Math.max(0, fcfGaapUsd) * 1.1 &&
    netDebtIncreased;

  const isSbcValueTrap =
    (sbcToRevenuePct !== null && sbcToRevenuePct >= 15) ||
    (fcfGaapUsd !== null && fcfGaapUsd > 0 && fcfSbcAdjustedUsd !== null && fcfSbcAdjustedUsd <= 0);

  const flags: string[] = [];
  if (sbcToRevenuePct !== null && sbcToRevenuePct >= 10) {
    flags.push(`Yüksek SBC Yükü: SBC / Gelir %${sbcToRevenuePct.toFixed(1)}`);
  }
  if (fcfGaapUsd !== null && fcfGaapUsd > 0 && fcfSbcAdjustedUsd !== null && fcfSbcAdjustedUsd <= 0) {
    flags.push('Yapay GAAP FCF: SBC düşüldüğünde gerçek FCF negatife dönüyor');
  }
  if (isDebtFundedBuyback) {
    flags.push('Borçla Finanse Edilen Geri Alım (Financial Engineering Riski)');
  }
  if (sbcSterilizationRatioPct !== null && sbcSterilizationRatioPct >= 60) {
    flags.push(`Geri Alım Sterilizasyonu: Buyback bütçesinin %${sbcSterilizationRatioPct.toFixed(0)}'i SBC seyreltmesini kapatmaya gidiyor`);
  }
  if (shareDilutionYoYPct !== null && shareDilutionYoYPct > 2.5) {
    flags.push(`Hisse Seyreltmesi: Yıllık pay adedi artışı +%${shareDilutionYoYPct.toFixed(2)}`);
  }

  return {
    fcfGaapUsd,
    fcfSbcAdjustedUsd,
    sbcUsd: ttm.sbc,
    sbcToRevenuePct: sbcToRevenuePct !== null ? Number(sbcToRevenuePct.toFixed(2)) : null,
    sbcToOcfPct: sbcToOcfPct !== null ? Number(sbcToOcfPct.toFixed(2)) : null,
    fcfConversionPct: fcfConversionPct !== null ? Number(fcfConversionPct.toFixed(1)) : null,
    shareDilutionYoYPct: shareDilutionYoYPct !== null ? Number(shareDilutionYoYPct.toFixed(2)) : null,
    shareDilution3YCagrPct: shareDilution3YCagrPct !== null ? Number(shareDilution3YCagrPct.toFixed(2)) : null,
    dividendYieldPct: dividendYieldPct !== null ? Number(dividendYieldPct.toFixed(2)) : null,
    grossBuybackYieldPct: grossBuybackYieldPct !== null ? Number(grossBuybackYieldPct.toFixed(2)) : null,
    netBuybackYieldPct: netBuybackYieldPct !== null ? Number(netBuybackYieldPct.toFixed(2)) : null,
    totalShareholderYieldPct: totalShareholderYieldPct !== null ? Number(totalShareholderYieldPct.toFixed(2)) : null,
    sbcSterilizationRatioPct: sbcSterilizationRatioPct !== null ? Number(sbcSterilizationRatioPct.toFixed(1)) : null,
    isDebtFundedBuyback,
    isSbcValueTrap,
    flags,
  };
}
