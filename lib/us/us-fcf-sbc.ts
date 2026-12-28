import type { UsFinancialPeriod, UsSbcAndYieldAudit, UsSectorArchetype } from './types.ts';

function getLiquidCash(p: UsFinancialPeriod): number {
  if (p.total_cash_and_investments !== null && p.total_cash_and_investments !== undefined) {
    return p.total_cash_and_investments;
  }
  return (
    (p.cash_and_equivalents ?? 0) +
    (p.short_term_investments ?? 0) +
    (p.long_term_investments ?? 0)
  );
}

/**
 * Computes SBC-Adjusted Free Cash Flow (Owner Earnings), split-normalized share dilution,
 * SBC sterilization ratio, and Net Buyback + Dividend Total Shareholder Yield.
 */
export function computeUsSbcAndYieldAudit(
  ttm: UsFinancialPeriod,
  annualHistory: UsFinancialPeriod[],
  marketCapUsd: number,
  archetype?: UsSectorArchetype
): UsSbcAndYieldAudit {
  const isBankOrIns = archetype === 'US_BANK' || archetype === 'US_INSURANCE';
  const isReit = archetype === 'US_REIT';

  const ocf = ttm.operating_cash_flow;
  const capex = ttm.capex ?? 0;
  const sbc = ttm.sbc ?? 0;
  const rev = ttm.revenue;

  const fcfGaapUsd = !isBankOrIns && ocf !== null ? ocf - capex : null;
  const fcfSbcAdjustedUsd = !isBankOrIns && ocf !== null ? ocf - capex - sbc : null;

  const sbcToRevenuePct =
    rev !== null && rev > 0 && ttm.sbc !== null ? (sbc / rev) * 100 : null;
  const sbcToOcfPct =
    !isBankOrIns && ocf !== null && ocf > 0 && ttm.sbc !== null ? (sbc / ocf) * 100 : null;
  const fcfConversionPct =
    fcfSbcAdjustedUsd !== null && ttm.net_income !== null && ttm.net_income > 0
      ? (fcfSbcAdjustedUsd / ttm.net_income) * 100
      : null;

  // Share dilution (YoY and 3Y CAGR) using split-normalized share history
  const sharePeriods = annualHistory.filter((p) => p.diluted_shares !== null && p.diluted_shares > 0);
  let shareDilutionYoYPct: number | null = null;
  let shareDilution3YCagrPct: number | null = null;

  if (sharePeriods.length >= 1 && ttm.diluted_shares && ttm.diluted_shares > 0) {
    const latestAnn = sharePeriods[sharePeriods.length - 1];
    // If TTM is newer than latest FY, compare TTM vs latest FY; otherwise compare latest FY vs prior FY
    if (ttm.endDate > latestAnn.endDate && latestAnn.diluted_shares! > 0) {
      shareDilutionYoYPct = ((ttm.diluted_shares - latestAnn.diluted_shares!) / latestAnn.diluted_shares!) * 100;
    } else if (sharePeriods.length >= 2) {
      const prev = sharePeriods[sharePeriods.length - 2].diluted_shares!;
      if (prev > 0) {
        shareDilutionYoYPct = ((latestAnn.diluted_shares! - prev) / prev) * 100;
      }
    }
  } else if (sharePeriods.length >= 2) {
    const latest = sharePeriods[sharePeriods.length - 1].diluted_shares!;
    const prev = sharePeriods[sharePeriods.length - 2].diluted_shares!;
    if (prev > 0) {
      shareDilutionYoYPct = ((latest - prev) / prev) * 100;
    }
  }

  if (sharePeriods.length >= 4) {
    const latest =
      ttm.diluted_shares && ttm.diluted_shares > 0 && ttm.endDate >= sharePeriods[sharePeriods.length - 1].endDate
        ? ttm.diluted_shares
        : sharePeriods[sharePeriods.length - 1].diluted_shares!;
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
  const dilutionLeakage = isReit ? sbc : Math.max(sbc, issuance);
  const netBuybackYieldPct = mcap > 0 ? ((buybacks - dilutionLeakage) / mcap) * 100 : null;
  const totalShareholderYieldPct =
    dividendYieldPct !== null && netBuybackYieldPct !== null
      ? dividendYieldPct + netBuybackYieldPct
      : null;

  const sbcSterilizationRatioPct =
    buybacks > 0 && ttm.sbc !== null ? (sbc / buybacks) * 100 : null;

  // Debt-Funded Buyback check: (Buybacks + Dividends) > FCF_GAAP AND Net Debt increased YoY (with positive Net Debt)
  let netDebtIncreased = false;
  if (!isBankOrIns && annualHistory.length >= 2) {
    const latest = ttm.endDate > annualHistory[annualHistory.length - 1].endDate
      ? ttm
      : annualHistory[annualHistory.length - 1];
    const prev = ttm.endDate > annualHistory[annualHistory.length - 1].endDate
      ? annualHistory[annualHistory.length - 1]
      : annualHistory[annualHistory.length - 2];
    const latestNetDebt = (latest.total_debt ?? 0) - getLiquidCash(latest);
    const prevNetDebt = (prev.total_debt ?? 0) - getLiquidCash(prev);
    netDebtIncreased = latestNetDebt > 0 && latestNetDebt > prevNetDebt + Math.max(1, Math.abs(prevNetDebt) * 0.05);
  }
  const totalCapitalReturned = buybacks + dividends;
  const isDebtFundedBuyback =
    !isBankOrIns &&
    buybacks > 0 &&
    totalCapitalReturned > 0 &&
    fcfGaapUsd !== null &&
    totalCapitalReturned > Math.max(0, fcfGaapUsd) * 1.1 &&
    netDebtIncreased;

  const isHighCapexGrowthCycle =
    !isBankOrIns &&
    (ttm.net_income ?? 0) > 0 &&
    (ttm.operating_cash_flow ?? 0) > 0 &&
    capex > 2.0 * Math.max(1, ttm.depreciation_amortization ?? 0) &&
    (sbcToRevenuePct ?? 0) < 10;

  const isSbcValueTrap =
    (sbcToRevenuePct !== null && sbcToRevenuePct >= 15) ||
    (!isBankOrIns &&
      !isHighCapexGrowthCycle &&
      (sbcToRevenuePct ?? 100) >= 8 &&
      fcfGaapUsd !== null &&
      fcfGaapUsd > 0 &&
      fcfSbcAdjustedUsd !== null &&
      fcfSbcAdjustedUsd <= 0);

  const flags: string[] = [];
  if (sbcToRevenuePct !== null && sbcToRevenuePct >= 10) {
    flags.push(`Yüksek SBC Yükü: SBC / Gelir %${sbcToRevenuePct.toFixed(1)}`);
  }
  if (
    !isBankOrIns &&
    !isHighCapexGrowthCycle &&
    fcfGaapUsd !== null &&
    fcfGaapUsd > 0 &&
    fcfSbcAdjustedUsd !== null &&
    fcfSbcAdjustedUsd <= 0
  ) {
    flags.push('Yapay GAAP FCF: SBC düşüldüğünde gerçek FCF negatife dönüyor');
  }
  if (isDebtFundedBuyback) {
    flags.push('Borçla Finanse Edilen Geri Alım (Finansal Mühendislik Riski)');
  }
  if (sbcSterilizationRatioPct !== null && sbcSterilizationRatioPct >= 60) {
    flags.push(
      `Geri Alım Sterilizasyonu: Buyback bütçesinin %${sbcSterilizationRatioPct.toFixed(0)}'i SBC seyreltmesini kapatmaya gidiyor`
    );
  }
  if (!isReit && shareDilutionYoYPct !== null && shareDilutionYoYPct > 2.5) {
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
    totalShareholderYieldPct:
      totalShareholderYieldPct !== null ? Number(totalShareholderYieldPct.toFixed(2)) : null,
    sbcSterilizationRatioPct:
      sbcSterilizationRatioPct !== null ? Number(sbcSterilizationRatioPct.toFixed(1)) : null,
    isDebtFundedBuyback,
    isSbcValueTrap,
    flags,
  };
}
