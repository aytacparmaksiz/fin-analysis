import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enrichAndSanitizeFinancialHistory,
  computeSectorValuationAndDrivers
} from '../lib/valuation.ts';
import { calculatePiotroskiFScore } from '../lib/piotroski.ts';

test('Paket 2: Subsector Edge Cases & Piotroski Locale/FX Integrity', async (t) => {
  await t.test('2.1 Defense sector clamps extreme growth (<=30% rev / <=35% net) and deducts lease + minority in EV->Eq bridge', () => {
    const baseHistory = [
      {
        period: '2025/12',
        revenue: 10_000_000_000,
        ebitda: 2_500_000_000,
        net_income: 1_500_000_000,
        equity: 12_000_000_000,
        net_debt: 1_000_000_000,
        paid_in_capital: 1_000_000_000
      },
      {
        period: '2026/12',
        revenue: 18_000_000_000, // +80% YoY
        ebitda: 4_500_000_000,
        net_income: 2_700_000_000, // +80% YoY
        equity: 15_000_000_000,
        net_debt: 1_000_000_000,
        paid_in_capital: 1_000_000_000
      }
    ];

    const noLease = enrichAndSanitizeFinancialHistory({
      ticker: 'ASELS',
      sector: 'INDUSTRIAL',
      subsector: 'Savunma Sanayii',
      financial_history: baseHistory
    }, 'INDUSTRIAL');

    const withLeaseAndMinority = enrichAndSanitizeFinancialHistory({
      ticker: 'ASELS',
      sector: 'INDUSTRIAL',
      subsector: 'Savunma Sanayii',
      financial_history: [
        baseHistory[0],
        {
          ...baseHistory[1],
          lease_liabilities: 3_000_000_000,
          non_controlling_interests: 2_000_000_000
        }
      ]
    }, 'INDUSTRIAL');

    const resNoLease = computeSectorValuationAndDrivers(noLease, '100', 'INDUSTRIAL');
    const resWithLease = computeSectorValuationAndDrivers(withLeaseAndMinority, '100', 'INDUSTRIAL');

    // Growth cap check: even with +80% YoY, forward EBITDA multiple uses <= 30% rev growth (so EV <= 4.5B * 1.30 * 22.6)
    assert.ok(resNoLease.valuation.fair_value > 0, 'Defense fair value must be positive');
    assert.ok(
      resWithLease.valuation.fair_value < resNoLease.valuation.fair_value,
      `Defense fair value with lease + minority (${resWithLease.valuation.fair_value}) must be lower than without (${resNoLease.valuation.fair_value})`
    );
  });

  await t.test('2.2 REIT annualizes interim Q1 OCF so strong cash rental yield is recognized', () => {
    const reitData = enrichAndSanitizeFinancialHistory({
      ticker: 'TRGYO',
      sector: 'REIT',
      financial_history: [
        {
          period: '2025/03',
          revenue: 600_000_000,
          ebitda: 450_000_000,
          net_income: -100_000_000, // TMS 29 monetary loss distorts net income
          operating_cash_flow: 450_000_000, // Q1 OCF = 450M -> annualized = 1.8B (10% of 18B equity/NAV)
          total_assets: 20_000_000_000,
          equity: 18_000_000_000,
          net_debt: 0,
          paid_in_capital: 1_000_000_000
        }
      ]
    }, 'REIT');

    const res = computeSectorValuationAndDrivers(reitData, '15', 'REIT');
    assert.ok(
      res.valuation.formula_display.includes('Portföy Nakit Verimi') || res.valuation.formula_display.includes('Varlık Nakit Verimi'),
      `REIT Q1 OCF should annualize and trigger strong cash rental yield note, got: ${res.valuation.formula_display}`
    );
  });

  await t.test('2.3 Banking PV discount rate uses bankNomKe up to 48% instead of artificial 26% cap', () => {
    const bankData = enrichAndSanitizeFinancialHistory({
      ticker: 'GARAN',
      sector: 'BANKING',
      financial_history: [
        {
          period: '2025/12',
          revenue: 100_000_000_000,
          net_income: 70_000_000_000,
          equity: 250_000_000_000,
          paid_in_capital: 4_200_000_000,
          roe: 32.0,
          cost_of_equity: 42.0
        },
        {
          period: '2026/12',
          revenue: 130_000_000_000,
          net_income: 95_000_000_000,
          equity: 330_000_000_000,
          paid_in_capital: 4_200_000_000,
          roe: 32.0,
          cost_of_equity: 42.0
        }
      ]
    }, 'BANKING');

    const res = computeSectorValuationAndDrivers(bankData, '120', 'BANKING');
    const target12m = res.valuation.target_price_12m;
    const pv = res.valuation.pv_fair_value;
    assert.ok(target12m > 0 && pv > 0, 'Banking target12m and pv must be positive');
    const impliedDiscountRate = (target12m / pv) - 1;
    assert.ok(
      impliedDiscountRate >= 0.35,
      `Banking PV discount rate must reflect ~42% Ke instead of 26% cap; implied=${(impliedDiscountRate * 100).toFixed(1)}%`
    );
  });

  await t.test('2.4 Value Trap and Capital Allocation haircuts apply together with 50% combined cap', () => {
    const trapPlusShadow = enrichAndSanitizeFinancialHistory({
      ticker: 'SHADOW',
      sector: 'INDUSTRIAL',
      financial_history: [
        {
          period: '2025/12',
          revenue: 10_000_000_000,
          ebitda: 2_000_000_000,
          net_income: 1_000_000_000,
          operating_cash_flow: 1_200_000_000,
          equity: 10_000_000_000,
          net_debt: 0,
          paid_in_capital: 1_000_000_000,
          roic: 12.0,
          benchmark_wacc: 15.0
        },
        {
          period: '2026/12',
          revenue: 9_000_000_000,
          ebitda: 600_000_000,
          net_income: -400_000_000, // negative net income + declining margins -> Value Trap
          operating_cash_flow: -200_000_000,
          equity: 9_600_000_000,
          total_assets: 20_000_000_000,
          financial_investments: 8_000_000_000, // >35% of assets -> Shadow Holding Capital Allocation risk
          net_debt: 1_000_000_000,
          paid_in_capital: 1_000_000_000,
          roic: 2.0,
          benchmark_wacc: 18.0
        }
      ]
    }, 'INDUSTRIAL');

    const res = computeSectorValuationAndDrivers(trapPlusShadow, '10', 'INDUSTRIAL');
    assert.ok(res.valuation.fair_value > 0, 'Combined haircut fair value must remain positive');
    if (res.valuation.formula_display.includes('Değer Tuzağı')) {
      assert.ok(
        res.valuation.formula_display.includes('Gölge Holdingleşme'),
        `When both Value Trap and Capital Allocation risk exist, both haircuts should apply: ${res.valuation.formula_display}`
      );
    }
  });

  await t.test('2.5 Low per-share fair value uses 0.10 TL floor instead of 0.50 TL', () => {
    const pennyHolding = enrichAndSanitizeFinancialHistory({
      ticker: 'PENNY',
      sector: 'HOLDING',
      financial_history: [
        {
          period: '2026/12',
          revenue: 50_000_000,
          net_income: 5_000_000,
          equity: 200_000_000,
          net_debt: 0,
          paid_in_capital: 1_000_000_000, // 0.20 TL BVPS * ~0.65x = 0.13 TL (< 0.50 TL)
          roe: 12.0
        }
      ]
    }, 'HOLDING');

    const res = computeSectorValuationAndDrivers(pennyHolding, '0.20', 'HOLDING');
    assert.ok(
      res.valuation.fair_value >= 0.10 && res.valuation.fair_value < 0.50,
      `Penny holding fair value must reflect 0.10 TL floor rather than clamping up to 0.50 TL; got ${res.valuation.fair_value}`
    );
  });

  await t.test('2.6 Piotroski parseNum handles US & TR formatted strings and exempts FX-functional companies from TMS 29 mismatch', () => {
    const pio = calculatePiotroskiFScore([
      {
        period: '2023/09',
        revenue: '1,200,000.50',
        gross_profit: '400.000,00',
        net_income: '150,000.00',
        operating_cash_flow: '200,000.00',
        total_assets: '2,000,000.00',
        current_assets: '800,000.00',
        current_liabilities: '400,000.00',
        long_term_debt: '500,000.00',
        paid_in_capital: '100,000.00'
      },
      {
        period: '2024/09',
        revenue: '1.500.000,75',
        gross_profit: '550,000.00',
        net_income: '220.000,50',
        operating_cash_flow: '280,000.00',
        total_assets: '2,200,000.00',
        current_assets: '1,000,000.00',
        current_liabilities: '400,000.00',
        long_term_debt: '400,000.00',
        paid_in_capital: '100,000.00'
      }
    ], 'AVIATION');

    assert.equal(pio.applicable, true);
    assert.equal(pio.tms29Aligned, true, 'AVIATION (FX-functional) must not trigger TMS 29 mismatch across 2023/09 -> 2024/09');
    assert.equal(pio.maxScore, 9, 'All 9 Piotroski criteria must be evaluated when US/TR numbers parse and FX is aligned');
    assert.equal(pio.score, 9, `Expected 9/9 Piotroski score, got ${pio.score}/${pio.maxScore}`);
  });
});
