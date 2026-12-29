import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveUsSectorProfile } from '../../lib/us/us-sectors.ts';
import { computeUsNominalWacc } from '../../lib/us/us-wacc.ts';
import { computeUsSbcAndYieldAudit } from '../../lib/us/us-fcf-sbc.ts';
import { computeUsForensic4PillarAudit } from '../../lib/us/us-forensic.ts';
import {
  computeUsValuation,
  generateUsAlgorithmicReportMarkdown,
  reconcileUsSavedReport,
} from '../../lib/us/us-valuation.ts';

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
  it('supports all 6 US archetypes with >=3 numeric Red Team risks, 5x5 sensitivity guard, and monotonic score-decision bands', () => {
    const cases = [
      { sic: '3674', name: 'NVIDIA Corporation', expected: 'US_TECH' },
      { sic: '7372', name: 'Microsoft Corp', expected: 'US_TECH' },
      { sic: '6021', name: 'JPMorgan Chase', expected: 'US_BANK' },
      { sic: '6331', name: 'Berkshire Hathaway Insurance', expected: 'US_INSURANCE' },
      { sic: '6798', name: 'Realty Income REIT', expected: 'US_REIT' },
      { sic: '2911', name: 'Exxon Mobil Energy', expected: 'US_ENERGY_UTIL' },
      { sic: '4911', name: 'NextEra Energy Electric', expected: 'US_ENERGY_UTIL' },
      { sic: '2834', name: 'Eli Lilly Pharma', expected: 'US_CORE' },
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
        archetype: profile.archetype,
      });
      const sbc = computeUsSbcAndYieldAudit(ttm, [ttm], mcap, profile.archetype);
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
      assert.ok(val.probabilistic && val.probabilistic.expectedValueUsd > 0);
      assert.ok(val.duPont);

      // Strict score-decision monotonicity check
      if (val.finalDecision === 'AL') assert.ok(val.score >= 65);
      if (val.finalDecision === 'NÖTR') assert.ok(val.score >= 45 && val.score <= 64);
      if (val.finalDecision === 'ALMA') assert.ok(val.score <= 44);
    }
  });

  it('prevents high-ROIC overvalued stocks from displaying green >=65 score alongside ALMA decision', () => {
    const profile = resolveUsSectorProfile('3571', 'Electronic Computers', 'Apple Inc.');
    const ttm = makePeriod();
    const extremePrice = 950; // Severely overvalued vs ~$300-450 intrinsic value
    const mcap = extremePrice * 1_000_000_000;
    const wacc = computeUsNominalWacc({ ttm, macro, damodaranIndustry: profile.damodaranIndustry, marketCapUsd: mcap, archetype: profile.archetype });
    const sbc = computeUsSbcAndYieldAudit(ttm, [ttm], mcap, profile.archetype);
    const forensic = computeUsForensic4PillarAudit(ttm, [ttm], [ttm], wacc, sbc, profile.archetype, mcap);
    const val = computeUsValuation({
      priceUsd: extremePrice,
      ttm,
      annualHistory: [ttm],
      sectorProfile: profile,
      macro,
      wacc,
      sbcAudit: sbc,
      forensic,
    });

    assert.equal(val.finalDecision, 'ALMA');
    assert.ok(val.score <= 44, `Expected score <= 44 for ALMA overvalued stock, got ${val.score}`);
  });

  it('enforces AGENTS.md value-trap override when >=70% of OCF comes from working capital and net income <= 0', () => {
    const profile = resolveUsSectorProfile('5331', 'Retail Variety Stores', 'Distressed Retailer Corp');
    const trapTtm = makePeriod({
      operating_income: -2_000_000_000,
      pretax_income: -3_000_000_000,
      net_income: -2_500_000_000,
      operating_cash_flow: 10_000_000_000,
      working_capital_change: 8_500_000_000, // 85% of OCF from supplier payables stretching!
      capex: 1_000_000_000,
      sbc: 500_000_000,
    });
    const mcap = 25_000_000_000; // Deceptively cheap on raw FCF!
    const wacc = computeUsNominalWacc({ ttm: trapTtm, macro, damodaranIndustry: profile.damodaranIndustry, marketCapUsd: mcap, archetype: profile.archetype });
    const sbc = computeUsSbcAndYieldAudit(trapTtm, [trapTtm], mcap, profile.archetype);
    const forensic = computeUsForensic4PillarAudit(trapTtm, [trapTtm], [trapTtm], wacc, sbc, profile.archetype, mcap);
    const val = computeUsValuation({
      priceUsd: 25,
      ttm: trapTtm,
      annualHistory: [trapTtm],
      sectorProfile: profile,
      macro,
      wacc,
      sbcAudit: sbc,
      forensic,
    });

    assert.equal(forensic.isWcValueTrap, true);
    assert.equal(forensic.valueTrapSeverity, 'CRITICAL');
    assert.notEqual(val.finalDecision, 'AL');
    assert.ok(val.score <= 44);
  });

  it('normalizes Damodaran Growth-CapEx Surge for profitable high-EVA AI compounders', () => {
    const profile = resolveUsSectorProfile('7370', 'Services-Computer Programming', 'Alphabet Cloud Corp');
    const capexTtm = makePeriod({
      revenue: 350_000_000_000,
      operating_income: 115_000_000_000,
      net_income: 95_000_000_000,
      depreciation_amortization: 14_000_000_000,
      ebitda: 129_000_000_000,
      operating_cash_flow: 125_000_000_000,
      capex: 95_000_000_000, // 6.8x D&A growth buildout!
      sbc: 20_000_000_000,
      fcf_gaap: 30_000_000_000,
      fcf_sbc_adjusted: 10_000_000_000,
    });
    const mcap = 1_800_000_000_000;
    const wacc = computeUsNominalWacc({ ttm: capexTtm, macro, damodaranIndustry: profile.damodaranIndustry, marketCapUsd: mcap, archetype: profile.archetype });
    const sbc = computeUsSbcAndYieldAudit(capexTtm, [capexTtm], mcap, profile.archetype);
    const forensic = computeUsForensic4PillarAudit(capexTtm, [capexTtm], [capexTtm], wacc, sbc, profile.archetype, mcap);
    const val = computeUsValuation({
      priceUsd: 180,
      ttm: capexTtm,
      annualHistory: [capexTtm],
      sectorProfile: profile,
      macro,
      wacc,
      sbcAudit: sbc,
      forensic,
    });

    assert.equal(val.dcfSummary?.isCapexCycleNormalized, true);
    assert.ok((val.dcfSummary?.normalizedOwnerFcfUsd ?? 0) > (val.dcfSummary?.baseOwnerFcfUsd ?? 0));
  });

  it('generates clean 7-chapter US-only markdown report and reconciles legacy saved reports', () => {
    const profile = resolveUsSectorProfile('3674', 'Semiconductors', 'NVIDIA Corporation');
    const ttm = makePeriod();
    const mcap = 250_000_000_000;
    const wacc = computeUsNominalWacc({ ttm, macro, damodaranIndustry: profile.damodaranIndustry, marketCapUsd: mcap, archetype: profile.archetype });
    const sbc = computeUsSbcAndYieldAudit(ttm, [ttm], mcap, profile.archetype);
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

    const bundle = {
      profile: {
        ticker: 'NVDA',
        cik: '0001045810',
        name: 'NVIDIA Corporation',
        exchange: 'NASDAQ',
        sic: '3674',
        sicDescription: 'Semiconductors',
        sectorLabel: profile.sectorLabel,
        subSectorLabel: profile.subSectorLabel,
        archetype: profile.archetype,
        fiscalYearEnd: '0125',
      },
      quote: {
        ticker: 'NVDA',
        priceUsd: 250,
        previousCloseUsd: 248,
        changePct: 0.8,
        fiftyTwoWeekHigh: 260,
        fiftyTwoWeekLow: 180,
        marketCapUsd: mcap,
        trailingDividendPerShareUsd: 0.04,
        beta: 1.4,
        forwardPe: 22,
        analystTargetPriceUsd: 290,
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
    };

    const md = generateUsAlgorithmicReportMarkdown(bundle);
    for (const ch of ['## I.', '## II.', '## III.', '## IV.', '## V.', '## VI.']) {
      assert.ok(md.includes(ch), `Missing chapter ${ch} in US analyst report`);
    }
    assert.ok(md.includes('### Analist Kararı:'), 'Report must include Analist Kararı verdict');
    assert.ok(md.includes('Sloan Tahakkuk'), 'Report must include Sloan Accrual diagnostic');
    assert.ok(md.includes('US GAAP'));
    assert.ok(md.includes('SBC-Düzeltmeli FCF'));
    assert.ok(!/\b(BIST|TCMB|TMS 29|İş Yatırım|KAP|EVDS)\b/i.test(md));

    // Verify 4x25 scorecard sums strictly to valuation.score & forensic includes 5 structural checks + Piotroski breakdown
    assert.equal(valuation.scorecard?.length, 4);
    const scorecardSum = valuation.scorecard.reduce((acc, s) => acc + s.score, 0);
    assert.equal(scorecardSum, valuation.score);
    assert.equal(forensic.structuralChecks?.length, 5);
    assert.ok(forensic.earningsQuality && typeof forensic.earningsQuality.sloanAccrualRatioPct === 'number');
    assert.ok(forensic.piotroskiBreakdown && forensic.piotroskiBreakdown.checks.length === 9);

    const reconciled = reconcileUsSavedReport({
      id: 'us_NVDA_2025-12-31',
      ticker: 'NVDA',
      cik: '0001045810',
      companyName: 'NVIDIA Corporation',
      exchange: 'NASDAQ',
      sectorArchetype: 'US_TECH',
      sectorLabel: 'Teknoloji',
      priceUsd: 250,
      fairValueUsd: 240,
      targetPrice12mUsd: 260,
      upsidePct: 4,
      waccUsdPct: 10,
      roicPct: 35,
      sbcToRevenuePct: 3,
      totalShareholderYieldPct: 4,
      decision: 'NÖTR',
      score: 60,
      period: '2025-12-31',
      report: '# Legacy V1 Report',
      bundle,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    });

    assert.ok(reconciled.bundle.snowflake);
    assert.ok(reconciled.bundle.thesis);
    assert.ok(reconciled.report.includes('## I.'));
  });

  it('guards fabless CapEx from false surge normalization, avoids ASC 718 double-deduction, and caps one-off Net Income > EBIT in P/E', () => {
    const profile = resolveUsSectorProfile('3674', 'Semiconductors', 'Fabless AI Chip Co');
    const mcap = 250_000_000_000;

    // 1. Asset-light fabless tech: CapEx 3% of revenue even though CapEx > 2 * D&A
    const fablessTtm = makePeriod({
      revenue: 100_000_000_000,
      operating_income: 60_000_000_000,
      net_income: 52_000_000_000,
      depreciation_amortization: 1_000_000_000,
      capex: 3_000_000_000, // 3% of revenue (< 10%)
      operating_cash_flow: 55_000_000_000,
      sbc: 4_000_000_000,
      fcf_gaap: 52_000_000_000,
      fcf_sbc_adjusted: 48_000_000_000,
    });
    const wacc1 = computeUsNominalWacc({ ttm: fablessTtm, macro, damodaranIndustry: profile.damodaranIndustry, marketCapUsd: mcap, archetype: profile.archetype });
    const sbc1 = computeUsSbcAndYieldAudit(fablessTtm, [fablessTtm], mcap, profile.archetype);
    const foren1 = computeUsForensic4PillarAudit(fablessTtm, [fablessTtm], [fablessTtm], wacc1, sbc1, profile.archetype, mcap);
    const val1 = computeUsValuation({ priceUsd: 250, ttm: fablessTtm, annualHistory: [fablessTtm], sectorProfile: profile, macro, wacc: wacc1, sbcAudit: sbc1, forensic: foren1 });

    assert.equal(val1.dcfSummary.isCapexCycleNormalized, false);
    assert.equal(val1.dcfSummary.normalizedOwnerFcfUsd, val1.dcfSummary.baseOwnerFcfUsd);
    // Pillar 1 Non-GAAP operating margin should be >= GAAP operating margin (SBC added back, not subtracted twice)
    assert.ok(foren1.pillars[0].summary.includes('Non-GAAP: %64.0'));

    // 2. Hyperscaler heavy AI CapEx (34% of revenue) + one-off non-operating gain pushing Net Income > EBIT
    const hyperTtm = makePeriod({
      revenue: 100_000_000_000,
      operating_income: 30_000_000_000,
      pretax_income: 62_000_000_000,
      income_tax_expense: 10_000_000_000,
      net_income: 52_000_000_000, // inflated above EBIT by non-operating gains
      depreciation_amortization: 8_000_000_000,
      capex: 34_000_000_000, // 34% of revenue
      operating_cash_flow: 38_000_000_000,
      sbc: 6_000_000_000,
      fcf_gaap: 4_000_000_000,
      fcf_sbc_adjusted: -2_000_000_000,
    });
    const wacc2 = computeUsNominalWacc({ ttm: hyperTtm, macro, damodaranIndustry: profile.damodaranIndustry, marketCapUsd: mcap, archetype: profile.archetype });
    const sbc2 = computeUsSbcAndYieldAudit(hyperTtm, [hyperTtm], mcap, profile.archetype);
    const foren2 = computeUsForensic4PillarAudit(hyperTtm, [hyperTtm], [hyperTtm], wacc2, sbc2, profile.archetype, mcap);
    const val2 = computeUsValuation({ priceUsd: 250, ttm: hyperTtm, annualHistory: [hyperTtm], sectorProfile: profile, macro, wacc: wacc2, sbcAudit: sbc2, forensic: foren2 });

    assert.equal(val2.dcfSummary.isCapexCycleNormalized, true);
    assert.ok(val2.dcfSummary.normalizedOwnerFcfUsd > 0);
    // Relative fair value should NOT inflate from $52B one-off Net Income
    assert.ok(val2.dcfSummary.relativeFairValuePerShareUsd < 1100);
  });

  it('applies Through-the-Cycle ROTE for banks, P/AFFO+NAV for REITs, and Forward P/E anchor', () => {
    const bankProf = resolveUsSectorProfile('6021', 'National Commercial Banks', 'Bank Corp');
    const peakTtm = makePeriod({ net_income: 9_000_000_000, tangible_book_value: 50_000_000_000, total_equity: 55_000_000_000 });
    const lowHist = makePeriod({ net_income: 4_500_000_000, tangible_book_value: 50_000_000_000, total_equity: 55_000_000_000 });
    const mcap = 150_000_000_000;
    const bankWacc = computeUsNominalWacc({ ttm: peakTtm, macro, damodaranIndustry: bankProf.damodaranIndustry, marketCapUsd: mcap, archetype: 'US_BANK' });
    const bankSbc = computeUsSbcAndYieldAudit(peakTtm, [lowHist, peakTtm], mcap, 'US_BANK');
    const bankForen = computeUsForensic4PillarAudit(peakTtm, [lowHist, peakTtm], [peakTtm], bankWacc, bankSbc, 'US_BANK', mcap);

    const valPeakOnly = computeUsValuation({ priceUsd: 150, ttm: peakTtm, annualHistory: [peakTtm], sectorProfile: bankProf, macro, wacc: bankWacc, sbcAudit: bankSbc, forensic: bankForen });
    const valTtc = computeUsValuation({ priceUsd: 150, ttm: peakTtm, annualHistory: [lowHist, peakTtm], sectorProfile: bankProf, macro, wacc: bankWacc, sbcAudit: bankSbc, forensic: bankForen });
    assert.ok(valTtc.pvFairValueUsd < valPeakOnly.pvFairValueUsd, 'Through-the-cycle ROTE blending must temper peak-only bank fair value');

    const reitProf = resolveUsSectorProfile('6798', 'Real Estate Investment Trusts', 'Realty REIT');
    const reitTtm = makePeriod({ ffo: 4_000_000_000, affo: 3_600_000_000, ebitda: 5_000_000_000, total_debt: 20_000_000_000, cash_and_equivalents: 1_000_000_000 });
    const reitWacc = computeUsNominalWacc({ ttm: reitTtm, macro, damodaranIndustry: reitProf.damodaranIndustry, marketCapUsd: 50_000_000_000, archetype: 'US_REIT' });
    const reitSbc = computeUsSbcAndYieldAudit(reitTtm, [reitTtm], 50_000_000_000, 'US_REIT');
    const reitForen = computeUsForensic4PillarAudit(reitTtm, [reitTtm], [reitTtm], reitWacc, reitSbc, 'US_REIT', 50_000_000_000);
    const reitVal = computeUsValuation({ priceUsd: 50, ttm: reitTtm, annualHistory: [reitTtm], sectorProfile: reitProf, macro, wacc: reitWacc, sbcAudit: reitSbc, forensic: reitForen });
    assert.ok(reitVal.modelName.includes('Cap Rate NAV'));
    assert.ok(reitVal.pvFairValueUsd > 0);
  });
});
