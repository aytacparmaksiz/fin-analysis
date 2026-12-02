import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calculatePiotroskiFScore, isTms29Period } from '../lib/piotroski.ts';

describe('Piotroski F-Score (TMS 29-Aligned) Test Suite', () => {
  it('1. Identifies TMS 29 periods starting from 2023/12', () => {
    assert.equal(isTms29Period('2023/09'), false);
    assert.equal(isTms29Period('2023/12'), true);
    assert.equal(isTms29Period('2025/09'), true);
    assert.equal(isTms29Period('2026/09'), true);
  });

  it('2. Scores 9/9 GÜÇLÜ for a strong TMS 29-aligned industrial company', () => {
    const history = [
      {
        period: '2025/09',
        revenue: 1000,
        gross_profit: 250,
        net_income: 80,
        operating_cash_flow: 90,
        total_assets: 2000,
        current_assets: 800,
        current_liabilities: 500,
        long_term_debt: 400,
        paid_in_capital: 100
      },
      {
        period: '2026/09',
        revenue: 1400,
        gross_profit: 420,
        net_income: 160,
        operating_cash_flow: 210,
        total_assets: 2200,
        current_assets: 1100,
        current_liabilities: 500,
        long_term_debt: 350,
        paid_in_capital: 100
      }
    ];
    const res = calculatePiotroskiFScore(history, 'INDUSTRIAL');
    assert.equal(res.applicable, true);
    assert.equal(res.tms29Aligned, true);
    assert.equal(res.score, 9);
    assert.equal(res.maxScore, 9);
    assert.equal(res.rating, 'GÜÇLÜ');
  });

  it('3. Double-negative guard: negative OCF and deeper Net Loss does NOT award accrual quality point', () => {
    const history = [
      {
        period: '2025/09',
        revenue: 1000,
        gross_profit: 200,
        net_income: 50,
        operating_cash_flow: 60,
        total_assets: 1500,
        current_assets: 600,
        current_liabilities: 400,
        long_term_debt: 300,
        paid_in_capital: 100
      },
      {
        period: '2026/09',
        revenue: 800,
        gross_profit: 80,
        net_income: -120,
        operating_cash_flow: -40,
        total_assets: 1600,
        current_assets: 450,
        current_liabilities: 500,
        long_term_debt: 500,
        paid_in_capital: 150
      }
    ];
    const res = calculatePiotroskiFScore(history, 'INDUSTRIAL');
    assert.equal(res.applicable, true);
    const accrual = res.criteria.find(c => c.id === 'f_accrual');
    assert.equal(accrual?.passed, false);
    assert.equal(res.score, 0);
    assert.equal(res.rating, 'ZAYIF');
  });

  it('4. TMS 29 basis mismatch (2023/09 nominal vs 2024/09 TMS 29) skips YoY delta criteria safely', () => {
    const history = [
      {
        period: '2023/09',
        revenue: 500,
        gross_profit: 100,
        net_income: 40,
        operating_cash_flow: 50,
        total_assets: 1000,
        current_assets: 400,
        current_liabilities: 200,
        long_term_debt: 100,
        paid_in_capital: 100
      },
      {
        period: '2024/09',
        revenue: 1200,
        gross_profit: 300,
        net_income: 100,
        operating_cash_flow: 130,
        total_assets: 3000,
        current_assets: 900,
        current_liabilities: 400,
        long_term_debt: 300,
        paid_in_capital: 100
      }
    ];
    const res = calculatePiotroskiFScore(history, 'RETAIL');
    assert.equal(res.applicable, true);
    assert.equal(res.tms29Aligned, false);
    assert.equal(res.maxScore, 4); // f_roa, f_cfo, f_accrual, f_no_dilution
    assert.equal(res.score, 4);
    assert.equal(res.criteria.find(c => c.id === 'f_delta_roa')?.passed, null);
    assert.equal(res.criteria.find(c => c.id === 'f_delta_gm')?.passed, null);
  });

  it('5. Sector guard excludes BANKING and INSURANCE', () => {
    const sample = [{ period: '2026/09', net_income: 100, total_assets: 1000 }];
    assert.equal(calculatePiotroskiFScore(sample, 'BANKING').applicable, false);
    assert.equal(calculatePiotroskiFScore(sample, 'INSURANCE').applicable, false);
  });
});
