import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scaleExtractedValuationBySplit } from '../lib/stock-split.ts';
import { optimizeFinalDecision } from '../lib/valuation.ts';

test('Paket B: Split Scaling Completeness, Cron Recompute, INV-7 & 4.6C Governance Warning', async (t) => {
  await t.test('P1-1: scaleExtractedValuationBySplit scales target_price_12m, current_price, dcf_summary, fair_value_trend, and sensitivity_matrix', () => {
    const ext = {
      current_price: 130,
      share_count: '10000000',
      valuation: {
        fair_value: 260,
        target_price_12m: 260,
        pv_fair_value: 195,
        current_price: 130,
        bear_price: 195,
        bull_price: 325,
        dcf_summary: {
          fair_value: 260,
          pv_fair_value: 195,
          target_price_12m: 260,
          per_share_value: 195,
        },
        fair_value_trend: [
          { period: '2026/06', fair_value: 195, price: 130, target_price: 260 },
        ],
        sensitivity_matrix: {
          rows: [{ wacc: 18, values: [260, 195] }],
          matrix: [[260, 195]],
        },
      },
    };

    const scaled = scaleExtractedValuationBySplit(ext, 13, 1796884200);
    assert.equal(scaled.current_price, 10);
    assert.equal(scaled.valuation.fair_value, 20);
    assert.equal(scaled.valuation.target_price_12m, 20);
    assert.equal(scaled.valuation.current_price, 10);
    assert.equal(scaled.valuation.dcf_summary.fair_value, 20);
    assert.equal(scaled.valuation.dcf_summary.pv_fair_value, 15);
    assert.equal(scaled.valuation.fair_value_trend[0].fair_value, 15);
    assert.equal(scaled.valuation.fair_value_trend[0].price, 10);
    assert.equal(scaled.valuation.sensitivity_matrix.rows[0].values[0], 20);
    assert.equal(scaled.valuation.sensitivity_matrix.matrix[0][1], 15);
  });

  await t.test('P1-2: optimizeFinalDecision flags 4.6C KIRILGAN on an AL stock as conditional warning + isGreyZone', () => {
    const fragileHistory = [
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
        revenue: 1_300_000_000,
        equity: 420_000_000,
        short_term_debt: 250_000_000,
        long_term_debt: 250_000_000,
        net_income: 90_000_000,
        dividends_paid: 0,
        depreciation: 100_000_000,
        capex: 30_000_000,
        tangible_assets: 530_000_000,
        operating_cash_flow: 120_000_000,
        roic: 25,
        wacc: 17,
        eva_spread: 8,
        ebitda_margin: 18,
      },
    ];

    const opt = optimizeFinalDecision({
      rawDecision: 'AL',
      score: 80,
      valuation: {
        current_price: 10,
        fair_value: 15,
        discount_pct: 50,
        bear_price: 8,
        bull_price: 18,
        margin_of_safety: 50,
        margin_of_safety_status: 'SAFE',
        valuation_model_name: 'Sanayi',
        formula_display: 'test',
      },
      latestData: fragileHistory[1],
      financialHistory: fragileHistory,
      sector: 'INDUSTRIAL',
    });

    assert.equal(opt.finalDecision, 'AL');
    assert.equal(opt.isGreyZone, true);
    assert.ok(
      opt.conditionalWarnings.some((w) => w.includes('4.6C') && w.includes('KIRILGAN')),
      'AL stock with KIRILGAN 4.6C must emit 4.6C conditional warning'
    );
  });

  await t.test('P1-3: forensic_database_audit.mjs INV-7 reads bear_price / bull_price and sync-market recomputes up to 15 reports', () => {
    const auditSrc = fs.readFileSync(path.join(process.cwd(), 'scripts/forensic_database_audit.mjs'), 'utf8');
    assert.ok(auditSrc.includes('val.bear_price ?? val.bear_case_price'), 'INV-7 must check bear_price');
    assert.ok(auditSrc.includes('val.bull_price ?? val.bull_case_price'), 'INV-7 must check bull_price');

    const cronSrc = fs.readFileSync(path.join(process.cwd(), 'app/api/cron/sync-market/route.ts'), 'utf8');
    assert.ok(cronSrc.includes('targetRows.length >= 15'), 'sync-market batch limit should be 15');
    assert.ok(cronSrc.includes('computeSectorValuationAndDrivers'), 'sync-market must recompute valuation on price/split update');
    assert.ok(cronSrc.includes('syncReportTextWithValuation'), 'sync-market must sync report text after recompute');
  });
});
