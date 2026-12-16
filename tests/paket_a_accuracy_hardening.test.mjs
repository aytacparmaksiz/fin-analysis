import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeSectorValuationAndDrivers,
  calculateSectorScore,
  generateAlgorithmicReportFallback,
  syncReportTextWithValuation,
} from '../lib/valuation.ts';
import { SECTOR_DEFINITIONS } from '../lib/sectors.ts';

test('Paket A: Accuracy Hardening (ALMA Deflator, Loss-Maker Score Cap, Retail/Health Caps, Bank/Ins FAVÖK Cleanup & Prompt)', async (t) => {
  await t.test('P0-1: ALMA retains 100% price-independent intrinsic fair value and flags paper upside >30%', () => {
    const mockWeakExtracted = {
      ticker: 'MOCKTRAP',
      currency: 'TRY',
      share_count: '100000000',
      financial_history: [
        {
          period: '2025/09',
          revenue: 2_000_000_000,
          gross_profit: 300_000_000,
          ebitda: 200_000_000,
          operating_profit: 150_000_000,
          net_income: 80_000_000,
          equity: 1_500_000_000,
          net_debt: 300_000_000,
          operating_cash_flow: 100_000_000,
          roic: 10,
          wacc: 17,
          roe: 6,
        },
        {
          period: '2026/09',
          revenue: 1_600_000_000,
          gross_profit: 160_000_000,
          ebitda: 90_000_000,
          operating_profit: 40_000_000,
          net_income: -120_000_000,
          net_income_ttm: -120_000_000,
          equity: 1_300_000_000,
          net_debt: 900_000_000,
          operating_cash_flow: -80_000_000,
          free_cash_flow: -120_000_000,
          roic: 3.0,
          wacc: 17.5,
          eva_spread: -14.5,
          roe: -9.2,
          current_ratio: 0.9,
        },
      ],
    };

    const resLowPx = computeSectorValuationAndDrivers(mockWeakExtracted, '2.00', 'INDUSTRIAL');
    const resHighPx = computeSectorValuationAndDrivers(mockWeakExtracted, '50.00', 'INDUSTRIAL');

    assert.equal(resLowPx.optimization.finalDecision, 'ALMA');
    assert.equal(resLowPx.valuation.fair_value, resHighPx.valuation.fair_value, 'Fair value must remain 100% price-independent');
    assert.ok(resLowPx.valuation.bear_price <= resLowPx.valuation.fair_value);
    assert.ok(resLowPx.valuation.fair_value <= resLowPx.valuation.bull_price);
    if (resLowPx.valuation.discount_pct > 30) {
      assert.ok(
        typeof resLowPx.valuation.alma_paper_upside_warning === 'string' &&
          resLowPx.valuation.alma_paper_upside_warning.includes('Değer Kapanı Uyarısı'),
        'ALMA with >30% paper upside must emit alma_paper_upside_warning'
      );
    }
  });

  await t.test('P0-2: Genuine loss makers (including Healthcare with OCF > 0) are capped at <= 64/100', () => {
    const lossHealthcare = {
      ticker: 'MOCKHLTH',
      currency: 'TRY',
      share_count: '100000000',
      financial_history: [
        {
          period: '2025/09',
          revenue: 1_000_000_000,
          gross_profit: 250_000_000,
          ebitda: 150_000_000,
          operating_profit: 100_000_000,
          net_income: 50_000_000,
          equity: 800_000_000,
          net_debt: 100_000_000,
          operating_cash_flow: 120_000_000,
          current_ratio: 1.8,
        },
        {
          period: '2026/09',
          revenue: 1_050_000_000,
          gross_profit: 220_000_000,
          ebitda: 140_000_000,
          operating_profit: 80_000_000,
          net_income: -40_000_000,
          net_income_ttm: -40_000_000,
          equity: 760_000_000,
          net_debt: 120_000_000,
          operating_cash_flow: 130_000_000,
          free_cash_flow: 90_000_000,
          current_ratio: 1.7,
          ebitda_margin: 13.3,
          roe: -5.3,
        },
      ],
    };

    const scoreRes = calculateSectorScore(lossHealthcare, 'HEALTHCARE');
    assert.ok(scoreRes.totalScore <= 64, `Loss-maker score must be <= 64, got ${scoreRes.totalScore}`);
  });

  await t.test('P0-3: Retail & Healthcare valuation ceilings prevent extreme target bubbles', () => {
    const retailData = {
      ticker: 'MOCKRET',
      currency: 'TRY',
      share_count: '100000000',
      financial_history: [
        {
          period: '2025/09',
          revenue: 4_000_000_000,
          gross_profit: 800_000_000,
          ebitda: 300_000_000,
          operating_profit: 200_000_000,
          net_income: 100_000_000,
          equity: 500_000_000,
          net_debt: -100_000_000,
          operating_cash_flow: 350_000_000,
          roe: 20,
        },
        {
          period: '2026/09',
          revenue: 5_200_000_000,
          gross_profit: 1_050_000_000,
          ebitda: 900_000_000,
          operating_profit: 700_000_000,
          net_income: 120_000_000,
          equity: 620_000_000,
          net_debt: -200_000_000,
          operating_cash_flow: 600_000_000,
          roe: 21,
        },
      ],
    };
    const res = computeSectorValuationAndDrivers(retailData, '15.00', 'RETAIL');
    // BVPS = 6.2 TL, Forward EPS ~ 1.44 TL -> 14x = 20.16 TL -> ceiling max(6.2*3.5=21.7, ...) keeps it bounded
    assert.ok(res.valuation.fair_value <= 45, `Retail fair value should be bounded, got ${res.valuation.fair_value}`);
  });

  await t.test('P0-4: BANKING & INSURANCE fallback reports never mention FAVÖK and syncReportTextWithValuation enforces decision', () => {
    for (const sec of ['BANKING', 'INSURANCE']) {
      const dummy = {
        ticker: sec === 'BANKING' ? 'GARAN' : 'AGESA',
        sector: sec,
        sectorDef: SECTOR_DEFINITIONS[sec],
        price: '100.00',
        valuation: {
          fair_value: 130,
          bear_price: 95,
          bull_price: 165,
          discount_pct: 30,
          final_decision: 'AL',
          decision: 'AL',
          valuation_model_name: sec === 'BANKING' ? 'Artık Gelir' : 'Sigorta',
          margin_of_safety_status: 'SAFE',
        },
        drivers: { target_multiple: { value: '1.8x' } },
        scoreResult: { totalScore: 82, breakdown: [] },
        optimization: { finalDecision: 'AL', conditionalWarnings: [] },
        currentDateStr: '2026-12-16',
        extractedData: {
          currency: 'TRY',
          financial_history: [
            { period: '2026/09', roe: 32, technical_margin: 18, net_margin: 22, ebitda_margin: 18, nominal_wacc: 35, expected_inflation: 22 },
          ],
        },
      };
      const md = generateAlgorithmicReportFallback(dummy);
      assert.equal(/FAVÖK/i.test(md), false, `${sec} report must not contain FAVÖK`);
    }

    const mismatched = `## I. ÖZET\n**Temel Yatırım Tezi:** Test\n\n### Analist Kararı: **[NÖTR]**`;
    const synced = syncReportTextWithValuation(mismatched, {
      fair_value: 20,
      bear_price: 15,
      bull_price: 25,
      current_price: 30,
      discount_pct: -33.3,
      final_decision: 'ALMA',
    });
    assert.ok(synced.includes('Analist Kararı: **[ALMA]**'));
    assert.equal(synced.includes('[NÖTR]'), false);
  });

  await t.test('P0-5: app/api/analyze/route.ts removes hardcoded 15.64 / 29.6 / Güçlü Pozitif / localeCompare', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'app/api/analyze/route.ts'), 'utf8');
    assert.equal(src.includes('15.64'), false, 'analyze/route.ts must not contain hardcoded 15.64 fallback ROIC');
    assert.equal(src.includes('29.6'), false, 'analyze/route.ts must not contain hardcoded 29.6 fallback WACC');
    assert.equal(src.includes('Güçlü Pozitif'), false, 'analyze/route.ts must not hardcode Güçlü Pozitif for negative FCF');
    assert.equal(src.includes("localeCompare(b?.period"), false, 'analyze/route.ts must use parsePeriodSortKey');
  });
});
