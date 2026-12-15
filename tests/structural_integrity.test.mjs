import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { calculateStructuralIntegrity } from '../lib/structural-integrity.ts';

test('Structural Integrity 5-Pillar Cross-Check Suite', async (t) => {
  await t.test('1. Healthy compounder passes all 5 checks as SAĞLAM', () => {
    const history = [
      {
        period: '2024/09',
        revenue: 1_000_000_000,
        equity: 500_000_000,
        short_term_debt: 80_000_000,
        long_term_debt: 120_000_000,
        net_income: 120_000_000,
        dividends_paid: 20_000_000,
        depreciation: 50_000_000,
        capex: 75_000_000,
        tangible_assets: 400_000_000,
      },
      {
        period: '2025/09',
        revenue: 1_280_000_000, // +28% sales
        equity: 640_000_000, // +28% equity (+140M actual vs 160M - 20M = 140M expected)
        short_term_debt: 70_000_000,
        long_term_debt: 110_000_000, // 180M (-10% debt)
        net_income: 160_000_000,
        dividends_paid: 20_000_000,
        depreciation: 55_000_000,
        capex: 80_000_000, // 1.45x D&A
        tangible_assets: 440_000_000, // +10%
      },
    ];

    const res = calculateStructuralIntegrity(history, 'INDUSTRIAL');
    assert.equal(res.applicable, true);
    assert.equal(res.tms29Aligned, true);
    assert.equal(res.healthyCount, 5);
    assert.equal(res.warningCount, 0);
    assert.equal(res.overallRating, 'SAĞLAM');
    assert.equal(res.checks.length, 5);
    for (const c of res.checks) {
      assert.equal(c.status, 'HEALTHY', `Expected ${c.id} to be HEALTHY, got ${c.status}: ${c.diagnosis}`);
    }
  });

  await t.test('2. Debt-fueled value trap with shrinking equity and deferred CapEx flags KIRILGAN', () => {
    const history = [
      {
        period: '2024/09',
        revenue: 1_000_000_000,
        equity: 500_000_000,
        short_term_debt: 100_000_000,
        long_term_debt: 100_000_000,
        net_income: 40_000_000,
        dividends_paid: 0,
        depreciation: 80_000_000,
        capex: 30_000_000,
        tangible_assets: 600_000_000,
      },
      {
        period: '2025/09',
        revenue: 1_300_000_000, // +30% sales
        equity: 420_000_000, // -16% equity despite +90M net income -> -170M clean surplus gap!
        short_term_debt: 250_000_000,
        long_term_debt: 250_000_000, // +150% debt
        net_income: 90_000_000,
        dividends_paid: 0,
        depreciation: 100_000_000,
        capex: 30_000_000, // 0.30x D&A
        tangible_assets: 530_000_000, // -11.7% aging base
      },
    ];

    const res = calculateStructuralIntegrity(history, 'RETAIL');
    assert.equal(res.applicable, true);
    assert.equal(res.overallRating, 'KIRILGAN');
    assert.ok(res.warningCount >= 4, `Expected >=4 warnings, got ${res.warningCount}`);
    const byId = Object.fromEntries(res.checks.map((c) => [c.id, c]));
    assert.equal(byId.sales_vs_equity.status, 'WARNING');
    assert.equal(byId.sales_vs_debt.status, 'WARNING');
    assert.equal(byId.clean_surplus.status, 'WARNING');
    assert.equal(byId.equity_vs_debt.status, 'WARNING');
    assert.equal(byId.profit_capex_renewal.status, 'WARNING');
  });

  await t.test('3. High-dividend distributor is not falsely flagged on sales vs equity growth', () => {
    const history = [
      {
        period: '2024/12',
        revenue: 2_000_000_000,
        equity: 800_000_000,
        short_term_debt: 50_000_000,
        long_term_debt: 50_000_000,
        net_income: 300_000_000,
        dividends_paid: 250_000_000,
        depreciation: 60_000_000,
        capex: 65_000_000,
        tangible_assets: 500_000_000,
      },
      {
        period: '2025/12',
        revenue: 2_600_000_000, // +30% sales
        equity: 840_000_000, // +5% equity (because 86% of earnings paid out as dividend)
        short_term_debt: 45_000_000,
        long_term_debt: 45_000_000,
        net_income: 350_000_000,
        dividends_paid: 300_000_000,
        depreciation: 65_000_000,
        capex: 70_000_000,
        tangible_assets: 515_000_000,
      },
    ];

    const res = calculateStructuralIntegrity(history, 'AUTOMOTIVE');
    const c1 = res.checks.find((c) => c.id === 'sales_vs_equity');
    const c3 = res.checks.find((c) => c.id === 'clean_surplus');
    assert.equal(c1?.status, 'HEALTHY');
    assert.ok(c1?.diagnosis.includes('temettü'), 'Diagnosis must recognize dividend distribution');
    assert.equal(c3?.status, 'HEALTHY');
  });

  await t.test('4. Financial sectors (BANKING, INSURANCE) are excluded cleanly', () => {
    const resBank = calculateStructuralIntegrity([{ period: '2025/09' }, { period: '2026/09' }], 'BANKING');
    const resIns = calculateStructuralIntegrity([{ period: '2025/09' }, { period: '2026/09' }], 'INSURANCE');
    assert.equal(resBank.applicable, false);
    assert.equal(resIns.applicable, false);
  });

  await t.test('5. TMS 29 cross-regime comparison (2023/09 vs 2024/09) flags tms29Aligned=false', () => {
    const history = [
      { period: '2023/09', revenue: 100, equity: 50, net_income: 10 },
      { period: '2024/09', revenue: 250, equity: 120, net_income: 25 },
    ];
    const res = calculateStructuralIntegrity(history, 'INDUSTRIAL');
    assert.equal(res.applicable, true);
    assert.equal(res.tms29Aligned, false);
  });

  await t.test('6. simply-view.tsx renders StructuralIntegrityCard with 4.6C title', () => {
    const cardSrc = fs.readFileSync(path.join(process.cwd(), 'app/components/structural-integrity-card.tsx'), 'utf8');
    const viewSrc = fs.readFileSync(path.join(process.cwd(), 'app/simply/simply-view.tsx'), 'utf8');
    assert.ok(cardSrc.includes('4.6C Bilanço & Büyüme Bütünlüğü'));
    assert.ok(viewSrc.includes('StructuralIntegrityCard'));
  });
});
