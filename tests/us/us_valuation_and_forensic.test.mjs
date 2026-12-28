import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveUsSectorProfile } from '../../lib/us/us-sectors.ts';
import { computeUsNominalWacc } from '../../lib/us/us-wacc.ts';
import { computeUsSbcAndYieldAudit } from '../../lib/us/us-fcf-sbc.ts';
import { computeUsForensic4PillarAudit } from '../../lib/us/us-forensic.ts';
import { computeUsValuation, generateUsAlgorithmicReportMarkdown } from '../../lib/us/us-valuation.ts';

const macro = {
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

function makePeriod(overrides = {}) {
  return {
    period: 'TTM',
    periodType: 'TTM',
    fiscalYear: 2025,
    fiscalQuarter: 4,
    endDate: '2025-12-31',
    revenue: 100_000_000_000,
    cost_of_revenue: 55_000_000_000,
    gross_profit: 45_000_000_000,
    operating_income: 28_000_000_000,
    pretax_income: 27_000_000_000,
    income_tax_expense: 5_000_000_000,
    net_income: 22_000_000_000,
    interest_expense: 1_500_000_000,
    depreciation_amortization: 5_000_000_000,
    ebitda: 33_000_000_000,
    diluted_shares: 1_000_000_000,
    eps_diluted: 22,
    operating_cash_flow: 30_000_000_000,
    capex: 4_000_000_000,
    sbc: 3_000_000_000,
    fcf_gaap: 26_000_000_000,
    fcf_sbc_adjusted: 23_000_000_000,
    dividends_paid: 2_000_000_000,
    share_repurchases: 8_000_000_000,
    share_issuance: 0,
    working_capital_change: 1_000_000_000,
    cash_and_equivalents: 25_000_000_000,
    short_term_investments: 5_000_000_000,
    short_term_debt: 2_000_000_000,
    long_term_debt: 20_000_000_000,
    total_debt: 22_000_000_000,
    total_assets: 120_000_000_000,
    total_liabilities: 60_000_000_000,
    total_equity: 60_000_000_000,
    goodwill: 5_000_000_000,
    intangible_assets: 2_000_000_000,
    tangible_book_value: 53_000_000_000,
    current_assets: 45_000_000_000,
    current_liabilities: 20_000_000_000,
    retained_earnings: 40_000_000_000,
    ffo: 27_000_000_000,
    affo: 25_600_000_000,
    ...overrides,
  };
}

describe('US Valuation & 4-Pillar Forensic Matrix', () => {
  it('supports all 6 US archetypes with >=3 numeric Red Team risks and 5x5 sensitivity guard', () => {
    const cases = [
      { sic: '7372', name: 'Microsoft Corp', expected: 'US_TECH' },
      { sic: '6021', name: 'JPMorgan Chase', expected: 'US_BANK' },
      { sic: '6331', name: 'Chubb Insurance', expected: 'US_INSURANCE' },
      { sic: '6798', name: 'Realty Income REIT', expected: 'US_REIT' },
      { sic: '2911', name: 'Exxon Mobil Energy', expected: 'US_ENERGY_UTIL' },
      { sic: '2834', name: 'Johnson Pharma', expected: 'US_CORE' },
    ];

    for (const c of cases) {
      const profile = resolveUsSectorProfile(c.sic, '', c.name);
      assert.equal(profile.archetype, c.expected);

      const ttm = makePeriod();
      const mcap = 200_000_000_000;
      const wacc = computeUsNominalWacc({
        ttm,
        macro,
        damodaranIndustry: profile.damodaranIndustry,
        marketCapUsd: mcap,
      });
      const sbc = computeUsSbcAndYieldAudit(ttm, [ttm], mcap);
      const forensic = computeUsForensic4PillarAudit(ttm, [ttm], [ttm], wacc, sbc, profile.archetype, mcap);
      const val = computeUsValuation({
        priceUsd: 200,
        ttm,
        annualHistory: [ttm],
        sectorProfile: profile,
        macro,
        wacc,
        sbcAudit: sbc,
        forensic,
      });

      assert.equal(forensic.pillars.length, 4);
      assert.ok(forensic.bearCaseRisks.length >= 3, `${c.expected} must have >= 3 Red Team risks`);
      assert.equal(val.sensitivityMatrix.cells.length, 5);
      assert.equal(val.sensitivityMatrix.cells[0].length, 5);
      assert.ok(val.targetPrice12mUsd > 0);
    }
  });

  it('generates clean US-only markdown report with zero BIST/TR leakage', () => {
    const profile = resolveUsSectorProfile('7372', 'Prepackaged Software', 'Apple Inc');
    const ttm = makePeriod();
    const mcap = 250_000_000_000;
    const wacc = computeUsNominalWacc({ ttm, macro, damodaranIndustry: profile.damodaranIndustry, marketCapUsd: mcap });
    const sbc = computeUsSbcAndYieldAudit(ttm, [ttm], mcap);
    const forensic = computeUsForensic4PillarAudit(ttm, [ttm], [ttm], wacc, sbc, profile.archetype, mcap);
    const valuation = computeUsValuation({
      priceUsd: 250,
      ttm,
      annualHistory: [ttm],
      sectorProfile: profile,
      macro,
      wacc,
      sbcAudit: sbc,
      forensic,
    });

    const md = generateUsAlgorithmicReportMarkdown({
      profile: {
        ticker: 'AAPL',
        cik: '0000320193',
        name: 'Apple Inc.',
        exchange: 'NASDAQ',
        sic: '3571',
        sicDescription: 'Electronic Computers',
        sectorLabel: profile.sectorLabel,
        archetype: profile.archetype,
        fiscalYearEnd: '0930',
      },
      quote: {
        ticker: 'AAPL',
        priceUsd: 250,
        previousCloseUsd: 248,
        changePct: 0.8,
        fiftyTwoWeekHigh: 260,
        fiftyTwoWeekLow: 180,
        marketCapUsd: mcap,
        trailingDividendPerShareUsd: 1,
        beta: 1.2,
        forwardPe: 28,
        analystTargetPriceUsd: 270,
        currency: 'USD',
        exchangeName: 'NASDAQ',
        fetchedAt: '2026-01-01T00:00:00Z',
      },
      macro,
      ttm,
      annualHistory: [ttm],
      quarterlyHistory: [ttm],
      wacc,
      sbcAndYield: sbc,
      forensic,
      valuation,
      filings: [],
      fetchedAt: '2026-01-01T00:00:00Z',
    });

    assert.ok(md.includes('US GAAP'));
    assert.ok(md.includes('SBC-Düzeltmeli FCF'));
    assert.ok(!/\b(BIST|TCMB|TMS 29|İş Yatırım|KAP|EVDS)\b/i.test(md));
  });
});
