import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeUsNominalWacc } from '../../lib/us/us-wacc.ts';
import { computeUsSbcAndYieldAudit } from '../../lib/us/us-fcf-sbc.ts';

const baseMacro = {
  riskFreeRatePct: 4.25,
  erpPct: 4.5,
  terminalGrowthCapPct: 3.25,
  sp500: null,
  nasdaq100: null,
  tenYearYield: null,
  vix: null,
  source: 'test',
  fetchedAt: '2026-01-01T00:00:00Z',
};

describe('US Nominal USD WACC & SBC/Buyback Yield', () => {
  it('computes Nominal USD WACC with Damodaran relevering and synthetic credit spread', () => {
    const ttm = {
      period: 'TTM',
      periodType: 'TTM',
      fiscalYear: 2025,
      fiscalQuarter: 4,
      endDate: '2025-12-31',
      operating_income: 120_000_000_000,
      pretax_income: 118_000_000_000,
      income_tax_expense: 20_000_000_000,
      interest_expense: 3_000_000_000,
      total_debt: 100_000_000_000,
    };

    const wacc = computeUsNominalWacc({
      ttm,
      macro: baseMacro,
      damodaranIndustry: 'Software (System & Application)',
      marketCapUsd: 3_000_000_000_000,
      marketBeta: 1.15,
      archetype: 'US_TECH',
    });

    assert.equal(wacc.riskFreeRatePct, 4.25);
    assert.equal(wacc.syntheticRating, 'AAA'); // ICR = 40x
    assert.equal(wacc.isCostOfEquityModel, false);
    assert.ok(wacc.waccPct >= 7.0 && wacc.waccPct <= 13.0);
    assert.ok(wacc.costOfEquityPct > wacc.afterTaxCostOfDebtPct);
  });

  it('uses pure Cost of Equity (Ke) model for US Banks & Insurers and applies cyclical beta floor for Oil & Gas', () => {
    const bankTtm = {
      period: 'TTM',
      periodType: 'TTM',
      fiscalYear: 2025,
      fiscalQuarter: 4,
      endDate: '2025-12-31',
      pretax_income: 60_000_000_000,
      income_tax_expense: 12_000_000_000,
      total_debt: 400_000_000_000, // Deposit/funding debt must NOT distort bank Ke!
    };
    const bankWacc = computeUsNominalWacc({
      ttm: bankTtm,
      macro: baseMacro,
      damodaranIndustry: 'Bank (Money Center)',
      marketCapUsd: 600_000_000_000,
      marketBeta: 1.1,
      archetype: 'US_BANK',
    });
    assert.equal(bankWacc.isCostOfEquityModel, true);
    assert.equal(bankWacc.equityWeightPct, 100);
    assert.equal(bankWacc.debtWeightPct, 0);
    assert.equal(bankWacc.waccPct, bankWacc.costOfEquityPct);

    const oilWacc = computeUsNominalWacc({
      ttm: { ...bankTtm, operating_income: 55_000_000_000, interest_expense: 1_200_000_000, total_debt: 35_000_000_000 },
      macro: baseMacro,
      damodaranIndustry: 'Oil/Gas (Integrated)',
      marketCapUsd: 500_000_000_000,
      archetype: 'US_ENERGY_UTIL',
    });
    // Institutional floor prevents 0.28 regression artifact
    assert.ok(oilWacc.unleveredBeta >= 0.82);
    assert.ok(oilWacc.waccPct >= 7.6);
  });

  it('flags artificial GAAP FCF and debt-funded buybacks accurately while exempting profitable high-CapEx compounders', () => {
    const prevYear = {
      period: 'FY2024',
      periodType: 'FY',
      fiscalYear: 2024,
      fiscalQuarter: null,
      endDate: '2024-12-31',
      diluted_shares: 1_000_000_000,
      total_debt: 10_000_000_000,
      cash_and_equivalents: 5_000_000_000,
    };
    const ttm = {
      period: 'TTM',
      periodType: 'TTM',
      fiscalYear: 2025,
      fiscalQuarter: 4,
      endDate: '2025-12-31',
      revenue: 20_000_000_000,
      net_income: 2_000_000_000,
      operating_cash_flow: 5_000_000_000,
      capex: 1_000_000_000,
      depreciation_amortization: 800_000_000,
      sbc: 4_500_000_000, // 22.5% of revenue -> turns GAAP FCF (+4B) into SBC-Adj FCF (-0.5B)
      dividends_paid: 1_000_000_000,
      share_repurchases: 5_000_000_000, // Buybacks + Div (6B) > FCF_GAAP (4B)
      share_issuance: 0,
      diluted_shares: 1_040_000_000,
      total_debt: 15_000_000_000,
      cash_and_equivalents: 4_000_000_000,
    };

    const audit = computeUsSbcAndYieldAudit(ttm, [prevYear, ttm], 100_000_000_000, 'US_TECH');
    assert.equal(audit.fcfGaapUsd, 4_000_000_000);
    assert.equal(audit.fcfSbcAdjustedUsd, -500_000_000);
    assert.equal(audit.isSbcValueTrap, true);
    assert.equal(audit.isDebtFundedBuyback, true);
    assert.equal(audit.netBuybackYieldPct, 0.5);
    assert.equal(audit.totalShareholderYieldPct, 1.5);

    // Profitable AI infrastructure CapEx surge (CapEx > 2x D&A, SBC/Rev = 6.5%) should NOT be marked SBC value trap
    const capexSurgeTtm = {
      ...ttm,
      revenue: 400_000_000_000,
      net_income: 120_000_000_000,
      operating_cash_flow: 160_000_000_000,
      depreciation_amortization: 15_000_000_000,
      capex: 145_000_000_000,
      sbc: 26_000_000_000, // 6.5% of revenue
      share_repurchases: 10_000_000_000,
      dividends_paid: 2_000_000_000,
      total_debt: 20_000_000_000,
      cash_and_equivalents: 100_000_000_000,
    };
    const surgeAudit = computeUsSbcAndYieldAudit(capexSurgeTtm, [capexSurgeTtm], 2_500_000_000_000, 'US_TECH');
    assert.equal(surgeAudit.isSbcValueTrap, false);
  });
});
