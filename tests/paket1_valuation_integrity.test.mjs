import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enrichAndSanitizeFinancialHistory,
  computeIndustrialFairValue,
  computeSectorValuationAndDrivers
} from '../lib/valuation.ts';

test('Paket 1: Critical Valuation & Methodology Integrity Suite', async (t) => {
  await t.test('1.1 FX-reporting company includes Turkey CDS risk premium and uses nominal FX WACC in DCF', () => {
    const thyao = enrichAndSanitizeFinancialHistory({
      ticker: 'THYAO',
      sector: 'AVIATION',
      currency: 'USD',
      financial_history: [
        {
          period: '2025/09',
          revenue: 18_000_000_000,
          operating_profit: 2_500_000_000,
          ebitda: 3_600_000_000,
          net_income: 2_100_000_000,
          equity: 20_000_000_000,
          net_debt: 7_000_000_000,
          is_tms29: false
        },
        {
          period: '2026/09',
          revenue: 20_000_000_000,
          operating_profit: 2_800_000_000,
          ebitda: 4_000_000_000,
          net_income: 2_400_000_000,
          equity: 22_500_000_000,
          net_debt: 6_500_000_000,
          is_tms29: false
        }
      ]
    }, 'AVIATION');

    const latest = thyao.financial_history[1];
    assert.ok(latest.benchmark_wacc >= 9.5, `FX nominal WACC with Turkey CDS must be >= 9.5%, got ${latest.benchmark_wacc}%`);
    const res = computeSectorValuationAndDrivers(thyao, '300', 'AVIATION');
    if (res.valuation?.dcf_summary) {
      assert.equal(res.valuation.dcf_summary.isRealBasis, false, 'FX DCF must discount nominal FX cash flows with nominal FX WACC');
      assert.ok(res.valuation.dcf_summary.waccPct >= 8.5, `FX DCF WACC must be >= 8.5%, got ${res.valuation.dcf_summary.waccPct}%`);
    }
  });

  await t.test('1.2 Agro/Paint low-margin loss-maker does NOT fabricate synthetic positive net income', () => {
    const data = enrichAndSanitizeFinancialHistory({
      ticker: 'HEKTS',
      sector: 'INDUSTRIAL',
      financial_history: [
        {
          period: '2025/09',
          revenue: 5_000_000_000,
          ebitda: 120_000_000,
          net_income: -150_000_000,
          equity: 4_000_000_000,
          net_debt: 2_500_000_000,
          paid_in_capital: 2_530_000_000
        },
        {
          period: '2026/09',
          revenue: 4_800_000_000,
          ebitda: 100_000_000, // ~2% margin
          net_income: -200_000_000, // negative net income
          equity: 3_800_000_000,
          net_debt: 2_800_000_000,
          paid_in_capital: 2_530_000_000
        }
      ]
    }, 'INDUSTRIAL');

    const res = computeSectorValuationAndDrivers(data, '4.0', 'INDUSTRIAL');
    assert.ok(!res.valuation.formula_display.includes('F/K'), 'Loss-making company must not receive fabricated positive F/K leg');
  });

  await t.test('1.4 & 1.5 Distressed Kademe 2 activates for debt-overhang positive EBITDA and positive netFull does not cause erosion penalty', () => {
    const res = computeIndustrialFairValue({
      ebitdaFull: 500_000_000,
      netFull: -200_000_000,
      totalEquityFull: 2_000_000_000,
      netDebt: 6_000_000_000, // enterpriseVal < debtBridge -> evEbitdaEquity <= 0
      leaseLiabilities: 0,
      minorityInterests: 0,
      effectiveShareCount: 1_000_000_000,
      targetMultipleNum: 7.0,
      clampedRevGrowth: 0,
      clampedNetGrowth: 0,
      currentRoic: 4.0,
      currentWacc: 15.0,
      roe: -10.0,
      currentRatio: 1.1
    });

    assert.ok(res.appliedDistressedPb != null && res.appliedDistressedPb >= 0.28 && res.appliedDistressedPb <= 0.38,
      `Kademe 2 must apply 0.28x-0.38x for positive-EBITDA debt overhang, got ${res.appliedDistressedPb}`);

    // Positive netFull under distressed flag must not reduce capitalRetentionFactor as an equity loss
    const posNetDistressed = computeIndustrialFairValue({
      ebitdaFull: 500_000_000,
      netFull: 100_000_000,
      totalEquityFull: 2_000_000_000,
      netDebt: 500_000_000,
      leaseLiabilities: 0,
      minorityInterests: 0,
      effectiveShareCount: 1_000_000_000,
      targetMultipleNum: 7.0,
      clampedRevGrowth: 0,
      clampedNetGrowth: 0,
      currentRoic: 4.0,
      currentWacc: 15.0,
      roe: 5.0,
      currentRatio: 1.5,
      isDistressed: true
    });
    assert.ok(posNetDistressed.fairValue != null && posNetDistressed.fairValue > 0);
  });

  await t.test('1.6 Forward P/E does NOT apply double EVA haircut', () => {
    const res = computeIndustrialFairValue({
      ebitdaFull: 1_000_000_000,
      netFull: 500_000_000,
      totalEquityFull: 3_000_000_000,
      netDebt: 0,
      leaseLiabilities: 0,
      minorityInterests: 0,
      effectiveShareCount: 100_000_000,
      targetMultipleNum: 8.0,
      clampedRevGrowth: 0,
      clampedNetGrowth: 0,
      currentRoic: 5.0,
      currentWacc: 20.0, // negative EVA -> evaDiscountPct = 0.40
      roe: 16.0,
      currentRatio: 1.8
    });
    // Single haircut on targetPe: baseTargetPe = 8.0 * 1.35 = 10.8 -> evaDiscountPct = 0.225 -> ~9.10x
    // forwardNet = 500M (not double cut) -> pePerShare ~45.5-48.5 TL
    assert.ok(res.pePerShare > 44 && res.pePerShare < 52, `Single EVA haircut on P/E must yield ~45-49 TL, got ${res.pePerShare}`);
  });

  await t.test('1.8 Insurance formula does NOT hardcode 2,63x when Gordon PB differs and gates leadership premium on ROE >= Ke + 5', () => {
    const lowRoeInsurer = enrichAndSanitizeFinancialHistory({
      ticker: 'ANHYT',
      sector: 'INSURANCE',
      financial_history: [
        {
          period: '2026/03',
          gross_written_premiums: 4_000_000_000,
          net_income: 500_000_000,
          equity: 8_000_000_000,
          paid_in_capital: 430_000_000,
          roe: 25.0 // Below Ke (~46%) + 5 -> no unconditional leadership premium
        }
      ]
    }, 'INSURANCE');

    const res = computeSectorValuationAndDrivers(lowRoeInsurer, '60', 'INSURANCE');
    assert.ok(!res.valuation.formula_display.includes('Saf Gordon 2,63x'),
      `Insurance formula must not hardcode 2,63x: ${res.valuation.formula_display}`);
    assert.ok(!res.valuation.formula_display.includes('Liderlik Primi'),
      `Low-ROE insurer below Ke+5 must not receive unconditional leadership premium: ${res.valuation.formula_display}`);
  });
});
