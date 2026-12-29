import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { resolveUsSectorProfile } from '../../lib/us/us-sectors.ts';
import { computeUsNominalWacc } from '../../lib/us/us-wacc.ts';
import { computeUsSbcAndYieldAudit } from '../../lib/us/us-fcf-sbc.ts';
import { computeUsForensic4PillarAudit } from '../../lib/us/us-forensic.ts';
import { computeUsValuation } from '../../lib/us/us-valuation.ts';
import { computeUsSnowflake } from '../../lib/us/us-snowflake.ts';
import { synthesizeUsInvestmentThesis } from '../../lib/us/us-thesis.ts';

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
    revenue: 120_000_000_000,
    cost_of_revenue: 40_000_000_000,
    gross_profit: 80_000_000_000,
    rd_expense: 14_000_000_000,
    operating_income: 55_000_000_000,
    pretax_income: 54_000_000_000,
    income_tax_expense: 9_000_000_000,
    net_income: 45_000_000_000,
    interest_expense: 500_000_000,
    depreciation_amortization: 4_000_000_000,
    ebitda: 59_000_000_000,
    diluted_shares: 2_000_000_000,
    eps_diluted: 22.5,
    operating_cash_flow: 52_000_000_000,
    capex: 5_000_000_000,
    sbc: 4_000_000_000,
    fcf_gaap: 47_000_000_000,
    fcf_sbc_adjusted: 43_000_000_000,
    dividends_paid: 2_000_000_000,
    share_repurchases: 18_000_000_000,
    share_issuance: 0,
    working_capital_change: -1_000_000_000,
    cash_and_equivalents: 35_000_000_000,
    short_term_investments: 25_000_000_000,
    short_term_debt: 1_000_000_000,
    long_term_debt: 9_000_000_000,
    total_debt: 10_000_000_000,
    total_assets: 150_000_000_000,
    total_liabilities: 50_000_000_000,
    total_equity: 100_000_000_000,
    goodwill: 6_000_000_000,
    intangible_assets: 2_000_000_000,
    tangible_book_value: 92_000_000_000,
    current_assets: 80_000_000_000,
    current_liabilities: 22_000_000_000,
    retained_earnings: 75_000_000_000,
    ffo: 49_000_000_000,
    affo: 47_250_000_000,
    ...overrides,
  };
}

describe('US 30-Point Snowflake, Investment Thesis & UI/UX Invariants', () => {
  it('computes 30-point (5x6) US Snowflake and Investment Thesis with live thesis-breaker breach alerts', () => {
    const sector = resolveUsSectorProfile('3674', 'Semiconductors', 'NVIDIA Corporation');
    const prevFy = makePeriod({ period: 'FY2024', periodType: 'FY', endDate: '2024-12-31', revenue: 85_000_000_000, diluted_shares: 2_040_000_000 });
    const ttm = makePeriod();
    const mcap = 400_000_000_000;
    const wacc = computeUsNominalWacc({ ttm, macro, damodaranIndustry: sector.damodaranIndustry, marketCapUsd: mcap, archetype: sector.archetype });
    const sbc = computeUsSbcAndYieldAudit(ttm, [prevFy, ttm], mcap, sector.archetype);
    const forensic = computeUsForensic4PillarAudit(ttm, [prevFy, ttm], [ttm, ttm, ttm, ttm], wacc, sbc, sector.archetype, mcap);
    const valuation = computeUsValuation({
      priceUsd: 200,
      ttm,
      annualHistory: [prevFy, ttm],
      sectorProfile: sector,
      macro,
      wacc,
      sbcAudit: sbc,
      forensic,
      forwardPe: 18,
    });

    const sf = computeUsSnowflake({
      archetype: sector.archetype,
      ttm,
      annualHistory: [prevFy, ttm],
      quarterlyHistory: [ttm, ttm, ttm, ttm],
      wacc,
      sbcAndYield: sbc,
      forensic,
      valuation,
    });

    assert.ok(sf.totalScore >= 0 && sf.totalScore <= 30);
    for (const axisKey of ['value', 'future', 'past', 'health', 'dividend']) {
      const ax = sf.axes[axisKey];
      assert.equal(ax.maxScore, 6);
      assert.equal(ax.checks.length, 6);
      assert.ok(ax.score >= 0 && ax.score <= 6);
    }

    const thesis = synthesizeUsInvestmentThesis({
      profile: {
        ticker: 'NVDA',
        cik: '0001045810',
        name: 'NVIDIA Corporation',
        exchange: 'NASDAQ',
        sic: '3674',
        sicDescription: 'Semiconductors',
        sectorLabel: sector.sectorLabel,
        subSectorLabel: sector.subSectorLabel,
        archetype: sector.archetype,
        fiscalYearEnd: '0125',
      },
      ttm,
      wacc,
      sbcAndYield: sbc,
      forensic,
      valuation,
    });

    assert.ok(thesis.strengths.length >= 2);
    assert.ok(thesis.bearCaseRisks.length >= 3);
    assert.equal(thesis.catalysts.length, 3);
    assert.equal(thesis.thesisBreakers.length, 3);

    // Distressed high-SBC / negative-EVA / over-levered company triggers all 3 live thesis breakers
    const distressedTtm = makePeriod({
      revenue: 10_000_000_000,
      operating_income: -500_000_000,
      net_income: -1_200_000_000,
      ebitda: 1_000_000_000,
      sbc: 2_200_000_000, // 22% SBC/Revenue >= 15%
      total_debt: 12_000_000_000,
      cash_and_equivalents: 1_000_000_000,
      short_term_investments: 0,
      total_cash_and_investments: 1_000_000_000, // Net Debt/EBITDA = 11x > 3.5x
    });
    const dMcap = 15_000_000_000;
    const dWacc = computeUsNominalWacc({ ttm: distressedTtm, macro, damodaranIndustry: sector.damodaranIndustry, marketCapUsd: dMcap, archetype: sector.archetype });
    const dSbc = computeUsSbcAndYieldAudit(distressedTtm, [distressedTtm], dMcap, sector.archetype);
    const dFor = computeUsForensic4PillarAudit(distressedTtm, [distressedTtm], [distressedTtm], dWacc, dSbc, sector.archetype, dMcap);
    const dVal = computeUsValuation({ priceUsd: 15, ttm: distressedTtm, annualHistory: [distressedTtm], sectorProfile: sector, macro, wacc: dWacc, sbcAudit: dSbc, forensic: dFor });
    const dThesis = synthesizeUsInvestmentThesis({
      profile: {
        ticker: 'TRAP',
        cik: '0009999999',
        name: 'Trap SaaS Inc',
        exchange: 'NASDAQ',
        sic: '7372',
        sicDescription: 'Software',
        sectorLabel: sector.sectorLabel,
        archetype: sector.archetype,
        fiscalYearEnd: '1231',
      },
      ttm: distressedTtm,
      wacc: dWacc,
      sbcAndYield: dSbc,
      forensic: dFor,
      valuation: dVal,
    });

    const breachedIds = dThesis.thesisBreakers.filter((b) => b.status === 'breached').map((b) => b.id);
    assert.deepEqual(breachedIds.sort(), ['brk_eva', 'brk_lev', 'brk_sbc']);
  });

  it('verifies header search pill has zero Ctrl K text, bell marks notifications read, and US UI has zero AI-buzzword clutter', () => {
    const root = process.cwd();
    const trPage = fs.readFileSync(path.join(root, 'app', 'page.tsx'), 'utf8');
    const usHeader = fs.readFileSync(path.join(root, 'app', 'us', 'components', 'us-header.tsx'), 'utf8');
    const usPage = fs.readFileSync(path.join(root, 'app', 'us', 'page.tsx'), 'utf8');

    // 1. Neither TR nor US search pill renders visible "Ctrl K" / "⌘K" kbd badges
    const trSearchMatch = trPage.match(/Hisse Ara\.\.\.[\s\S]{0,220}<\/button>/);
    assert.ok(trSearchMatch, 'TR Hisse Ara button found');
    assert.equal(/Ctrl\s*\+?\s*K|⌘\s*K/i.test(trSearchMatch[0]), false, 'TR search button must not render Ctrl K text');

    const usSearchMatch = usHeader.match(/Hisse Ara\.\.\.[\s\S]{0,220}<\/button>/);
    assert.ok(usSearchMatch, 'US Hisse Ara button found');
    assert.equal(/Ctrl\s*\+?\s*K|⌘\s*K/i.test(usSearchMatch[0]), false, 'US search button must not render Ctrl K text');

    // 2. Notification bell click marks notifications read & persists to localStorage in both TR and US
    assert.ok(trPage.includes('markNotificationsAsRead(scoredBell.map(n => n.id))'));
    assert.ok(trPage.includes('fv_read_notifications_v1'));
    assert.ok(usHeader.includes('onMarkNotificationsRead(visibleNotifications.map((n) => n.id))'));
    assert.ok(usPage.includes('fv_us_read_notifications_v1'));

    // 2B. Verify Yatırım Temaları tab, Snowflake Analizi card, 7.5 SEC section & single 8.2 card
    assert.ok(usHeader.includes("'themes'") && usHeader.includes('Yatırım Temaları'));
    const usAnalysisView = fs.readFileSync(path.join(root, 'app', 'us', 'components', 'us-analysis-view.tsx'), 'utf8');
    assert.ok(usAnalysisView.includes('Snowflake Analizi'));
    assert.ok(usAnalysisView.includes('Kriter Kontrol Listesini'));
    assert.ok(usAnalysisView.includes('7.5 SEC EDGAR'));
    const card82Count = (usAnalysisView.match(/8\.2 Karar ve Portföy Özeti/g) || []).length;
    assert.equal(card82Count, 1, '8.2 Karar ve Portföy Özeti must render exactly once in Section 8');
    assert.ok(usPage.includes('persistUsReport(bundle, generatedMd)'), 'Analyzed US stocks must auto-save to savedReports');

    // 3. Isolated US localStorage keys and zero AI-buzzword bloat in app/us UI components
    for (const key of [
      'fv_us_reports_v1',
      'fv_us_portfolio_v1',
      'fv_us_favorites_v1',
      'fv_us_read_notifications_v1',
    ]) {
      assert.ok(usPage.includes(key), `Isolated US storage key ${key} must be used`);
    }

    const usUiFiles = [
      path.join(root, 'app', 'us', 'page.tsx'),
      ...fs
        .readdirSync(path.join(root, 'app', 'us', 'components'))
        .filter((f) => f.endsWith('.tsx'))
        .map((f) => path.join(root, 'app', 'us', 'components', f)),
    ];
    for (const file of usUiFiles) {
      const src = fs.readFileSync(file, 'utf8');
      assert.equal(
        /Yapay Zeka\s+Analiz|AI\s+Destekli|Gemini\s+AI|LLM\s+Rapor/i.test(src),
        false,
        `Forbidden AI-buzzword clutter found in US UI file: ${file}`
      );
    }
  });
});
