import { DAMODARAN_GLOBAL_BETAS } from '../damodaran-betas.ts';
import type { UsFinancialPeriod, UsMacroSnapshot, UsWaccBreakdown } from './types.ts';

function lookupDamodaranUnleveredBeta(industryName: string): number {
  const target = industryName.trim().toLowerCase();
  const exact = DAMODARAN_GLOBAL_BETAS.find((r) => r.industryName.toLowerCase() === target);
  if (exact && Number.isFinite(exact.unleveredBeta) && exact.unleveredBeta > 0) {
    return exact.unleveredBeta;
  }
  const partial = DAMODARAN_GLOBAL_BETAS.find((r) =>
    r.industryName.toLowerCase().includes(target.split(' ')[0] || '')
  );
  if (partial && Number.isFinite(partial.unleveredBeta) && partial.unleveredBeta > 0) {
    return partial.unleveredBeta;
  }
  return 0.95;
}

const SYNTHETIC_SPREAD_TABLE: { minIcr: number; rating: string; spreadPct: number }[] = [
  { minIcr: 8.5, rating: 'AAA', spreadPct: 0.60 },
  { minIcr: 6.5, rating: 'AA', spreadPct: 0.80 },
  { minIcr: 4.25, rating: 'A', spreadPct: 1.10 },
  { minIcr: 2.5, rating: 'BBB', spreadPct: 1.55 },
  { minIcr: 1.75, rating: 'BB', spreadPct: 2.50 },
  { minIcr: 1.25, rating: 'B', spreadPct: 4.00 },
  { minIcr: -Infinity, rating: 'CCC', spreadPct: 7.50 },
];

function resolveSyntheticCreditSpread(icr: number | null): { rating: string; spreadPct: number } {
  if (icr === null || !Number.isFinite(icr)) {
    return { rating: 'A', spreadPct: 1.10 };
  }
  for (const row of SYNTHETIC_SPREAD_TABLE) {
    if (icr >= row.minIcr) {
      return { rating: row.rating, spreadPct: row.spreadPct };
    }
  }
  return { rating: 'CCC', spreadPct: 7.50 };
}

export interface UsWaccInput {
  ttm: UsFinancialPeriod;
  macro: UsMacroSnapshot;
  damodaranIndustry: string;
  marketCapUsd: number;
  marketBeta?: number | null;
}

/**
 * Computes pure Nominal USD WACC using US 10Y Treasury Yield, Damodaran US ERP,
 * unlevered industry beta relevered for company capital structure, and synthetic credit spread.
 * Pure Nominal USD WACC calculation (no inflation-accounting adjustments).
 */
export function computeUsNominalWacc(input: UsWaccInput): UsWaccBreakdown {
  const rfPct = input.macro.riskFreeRatePct;
  const erpPct = input.macro.erpPct;
  const unleveredBeta = lookupDamodaranUnleveredBeta(input.damodaranIndustry);

  // Effective US tax rate: federal statutory 21% baseline, clamped [10%, 28%]
  let effectiveTaxRatePct = 21.0;
  if (
    input.ttm.pretax_income !== null &&
    input.ttm.pretax_income > 0 &&
    input.ttm.income_tax_expense !== null &&
    input.ttm.income_tax_expense >= 0
  ) {
    const rawTax = (input.ttm.income_tax_expense / input.ttm.pretax_income) * 100;
    effectiveTaxRatePct = Math.min(28.0, Math.max(10.0, rawTax));
  }
  const taxDec = effectiveTaxRatePct / 100;

  const totalDebt = Math.max(0, input.ttm.total_debt ?? 0);
  const marketCap = Math.max(1, input.marketCapUsd);
  const debtToEquityRatio = Math.min(5.0, totalDebt / marketCap);

  const releveredBeta = unleveredBeta * (1 + (1 - taxDec) * debtToEquityRatio);

  let blendedBeta = releveredBeta;
  const marketBeta =
    typeof input.marketBeta === 'number' && Number.isFinite(input.marketBeta) && input.marketBeta > 0
      ? input.marketBeta
      : null;
  if (marketBeta !== null) {
    // Blume adjustment toward 1.0, blended 50/50 with fundamental relevered beta
    const blumeMarketBeta = (2 / 3) * marketBeta + 1 / 3;
    blendedBeta = 0.5 * releveredBeta + 0.5 * blumeMarketBeta;
  }
  blendedBeta = Math.min(2.15, Math.max(0.55, blendedBeta));

  const costOfEquityPct = rfPct + blendedBeta * erpPct;

  const interestExp = input.ttm.interest_expense !== null ? Math.abs(input.ttm.interest_expense) : 0;
  const ebit = input.ttm.operating_income;
  const interestCoverage =
    ebit !== null && interestExp > 0 ? ebit / interestExp : ebit !== null && ebit > 0 ? 12.0 : null;

  const { rating: syntheticRating, spreadPct: creditSpreadPct } =
    resolveSyntheticCreditSpread(interestCoverage);

  const preTaxCostOfDebtPct = rfPct + creditSpreadPct;
  const afterTaxCostOfDebtPct = preTaxCostOfDebtPct * (1 - taxDec);

  const totalCapital = marketCap + totalDebt;
  const equityWeightPct = (marketCap / totalCapital) * 100;
  const debtWeightPct = (totalDebt / totalCapital) * 100;

  const rawWacc = (marketCap / totalCapital) * costOfEquityPct + (totalDebt / totalCapital) * afterTaxCostOfDebtPct;
  const waccPct = Math.min(16.0, Math.max(6.5, rawWacc));

  return {
    riskFreeRatePct: Number(rfPct.toFixed(2)),
    erpPct: Number(erpPct.toFixed(2)),
    damodaranIndustry: input.damodaranIndustry,
    unleveredBeta: Number(unleveredBeta.toFixed(2)),
    releveredBeta: Number(releveredBeta.toFixed(2)),
    marketBeta: marketBeta !== null ? Number(marketBeta.toFixed(2)) : null,
    blendedBeta: Number(blendedBeta.toFixed(2)),
    effectiveTaxRatePct: Number(effectiveTaxRatePct.toFixed(2)),
    debtToEquityRatio: Number(debtToEquityRatio.toFixed(3)),
    equityWeightPct: Number(equityWeightPct.toFixed(1)),
    debtWeightPct: Number(debtWeightPct.toFixed(1)),
    costOfEquityPct: Number(costOfEquityPct.toFixed(2)),
    interestCoverage: interestCoverage !== null ? Number(interestCoverage.toFixed(2)) : null,
    syntheticRating,
    creditSpreadPct: Number(creditSpreadPct.toFixed(2)),
    preTaxCostOfDebtPct: Number(preTaxCostOfDebtPct.toFixed(2)),
    afterTaxCostOfDebtPct: Number(afterTaxCostOfDebtPct.toFixed(2)),
    waccPct: Number(waccPct.toFixed(2)),
  };
}
