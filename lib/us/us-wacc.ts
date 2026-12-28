import { DAMODARAN_GLOBAL_BETAS } from '../damodaran-betas.ts';
import type {
  UsFinancialPeriod,
  UsMacroSnapshot,
  UsSectorArchetype,
  UsWaccBreakdown,
} from './types.ts';

function applyInstitutionalUnleveredBetaFloor(industryName: string, rawUnlevered: number): number {
  const lower = industryName.toLowerCase();
  if (/oil|gas|coal|metal|mining|steel|chemical/.test(lower)) {
    return Math.max(0.82, rawUnlevered);
  }
  if (/utility|power|water/.test(lower)) {
    return Math.max(0.48, rawUnlevered);
  }
  if (/r\.e\.i\.t|reit|real estate/.test(lower)) {
    return Math.max(0.55, rawUnlevered);
  }
  return Math.max(0.65, rawUnlevered);
}

function lookupDamodaranIndustryRecord(industryName: string): {
  unleveredBeta: number;
  leveredBeta: number;
} {
  const target = industryName.trim().toLowerCase();
  const exact = DAMODARAN_GLOBAL_BETAS.find((r) => r.industryName.toLowerCase() === target);
  if (exact && Number.isFinite(exact.unleveredBeta) && exact.unleveredBeta > 0) {
    const rawU =
      exact.unleveredBetaCashCorrected > 0 ? exact.unleveredBetaCashCorrected : exact.unleveredBeta;
    return {
      unleveredBeta: applyInstitutionalUnleveredBetaFloor(exact.industryName, rawU),
      leveredBeta: exact.beta > 0 ? exact.beta : 1.0,
    };
  }
  const firstToken = target.split(' ')[0] || '';
  const partial = DAMODARAN_GLOBAL_BETAS.find((r) =>
    r.industryName.toLowerCase().includes(firstToken)
  );
  if (partial && Number.isFinite(partial.unleveredBeta) && partial.unleveredBeta > 0) {
    const rawU =
      partial.unleveredBetaCashCorrected > 0 ? partial.unleveredBetaCashCorrected : partial.unleveredBeta;
    return {
      unleveredBeta: applyInstitutionalUnleveredBetaFloor(partial.industryName, rawU),
      leveredBeta: partial.beta > 0 ? partial.beta : 1.0,
    };
  }
  return { unleveredBeta: 0.95, leveredBeta: 1.05 };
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

function resolveSyntheticCreditSpread(
  icr: number | null,
  isNetCashLargeCap: boolean
): { rating: string; spreadPct: number } {
  if (icr === null || !Number.isFinite(icr)) {
    return isNetCashLargeCap ? { rating: 'AA', spreadPct: 0.80 } : { rating: 'A', spreadPct: 1.10 };
  }
  for (const row of SYNTHETIC_SPREAD_TABLE) {
    if (icr >= row.minIcr) {
      if (isNetCashLargeCap && row.spreadPct > 0.80) {
        return { rating: 'AA', spreadPct: 0.80 };
      }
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
  archetype?: UsSectorArchetype;
}

/**
 * Computes pure Nominal USD WACC (or Cost of Equity Ke for Banks & Insurance)
 * using 10Y US Treasury Yield, Damodaran US ERP, industry beta relevered for
 * company capital structure, and synthetic credit spread.
 */
export function computeUsNominalWacc(input: UsWaccInput): UsWaccBreakdown {
  const rfPct = input.macro.riskFreeRatePct;
  const erpPct = input.macro.erpPct;
  const { unleveredBeta, leveredBeta } = lookupDamodaranIndustryRecord(input.damodaranIndustry);
  const isFinancialEquityModel =
    input.archetype === 'US_BANK' || input.archetype === 'US_INSURANCE';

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

  const marketBeta =
    typeof input.marketBeta === 'number' && Number.isFinite(input.marketBeta) && input.marketBeta > 0.15
      ? input.marketBeta
      : null;

  if (isFinancialEquityModel) {
    // Banks and Insurers are valued on Equity basis at Cost of Equity (Ke)
    const baseFinBeta = Math.max(0.88, Math.min(1.25, leveredBeta < 0.85 ? 0.95 : leveredBeta));
    let blendedBeta = baseFinBeta;
    if (marketBeta !== null) {
      const blumeMarket = (2 / 3) * marketBeta + 1 / 3;
      blendedBeta = 0.6 * baseFinBeta + 0.4 * blumeMarket;
    }
    blendedBeta = Math.min(1.45, Math.max(0.75, blendedBeta));
    const costOfEquityPct = Math.min(14.5, Math.max(7.25, rfPct + blendedBeta * erpPct));

    return {
      riskFreeRatePct: Number(rfPct.toFixed(2)),
      erpPct: Number(erpPct.toFixed(2)),
      damodaranIndustry: input.damodaranIndustry,
      unleveredBeta: Number(baseFinBeta.toFixed(2)),
      releveredBeta: Number(baseFinBeta.toFixed(2)),
      marketBeta: marketBeta !== null ? Number(marketBeta.toFixed(2)) : null,
      blendedBeta: Number(blendedBeta.toFixed(2)),
      effectiveTaxRatePct: Number(effectiveTaxRatePct.toFixed(2)),
      debtToEquityRatio: 0,
      equityWeightPct: 100,
      debtWeightPct: 0,
      costOfEquityPct: Number(costOfEquityPct.toFixed(2)),
      interestCoverage: null,
      syntheticRating: 'A+',
      creditSpreadPct: 0.95,
      preTaxCostOfDebtPct: Number((rfPct + 0.95).toFixed(2)),
      afterTaxCostOfDebtPct: Number(((rfPct + 0.95) * (1 - taxDec)).toFixed(2)),
      waccPct: Number(costOfEquityPct.toFixed(2)),
      isCostOfEquityModel: true,
    };
  }

  const totalDebt = Math.max(0, input.ttm.total_debt ?? 0);
  const totalLiquidCash =
    input.ttm.total_cash_and_investments ??
    (input.ttm.cash_and_equivalents ?? 0) +
      (input.ttm.short_term_investments ?? 0) +
      (input.ttm.long_term_investments ?? 0);
  const marketCap = Math.max(1, input.marketCapUsd);
  const debtToEquityRatio = Math.min(4.0, totalDebt / marketCap);

  const releveredBeta = unleveredBeta * (1 + (1 - taxDec) * debtToEquityRatio);

  let blendedBeta = releveredBeta;
  if (marketBeta !== null) {
    // Blume adjustment toward 1.0, blended 60% fundamental Damodaran / 40% market beta
    const blumeMarketBeta = (2 / 3) * marketBeta + 1 / 3;
    blendedBeta = 0.6 * releveredBeta + 0.4 * blumeMarketBeta;
  }
  blendedBeta = Math.min(1.75, Math.max(0.55, blendedBeta));

  const costOfEquityPct = rfPct + blendedBeta * erpPct;

  const interestExp = input.ttm.interest_expense !== null ? Math.abs(input.ttm.interest_expense) : 0;
  const ebit = input.ttm.operating_income;
  const interestCoverage =
    ebit !== null && interestExp > 0 ? ebit / interestExp : ebit !== null && ebit > 0 ? 15.0 : null;

  const isNetCashLargeCap =
    totalLiquidCash >= totalDebt && marketCap >= 50_000_000_000 && (ebit ?? 0) > 0;
  const { rating: syntheticRating, spreadPct: creditSpreadPct } =
    resolveSyntheticCreditSpread(interestCoverage, isNetCashLargeCap);

  const preTaxCostOfDebtPct = rfPct + creditSpreadPct;
  const afterTaxCostOfDebtPct = preTaxCostOfDebtPct * (1 - taxDec);

  const totalCapital = marketCap + totalDebt;
  const equityWeightPct = (marketCap / totalCapital) * 100;
  const debtWeightPct = (totalDebt / totalCapital) * 100;

  const rawWacc =
    (marketCap / totalCapital) * costOfEquityPct +
    (totalDebt / totalCapital) * afterTaxCostOfDebtPct;
  const waccPct = Math.min(15.5, Math.max(6.5, rawWacc));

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
    isCostOfEquityModel: false,
  };
}
