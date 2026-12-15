import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  parseYahooSplitEvents,
  computeSplitAdjustmentForReport,
  scaleExtractedValuationBySplit,
  periodToEndTimestampMs,
  computePostDateSplitFactor,
} from '../lib/stock-split.ts';
import { buildForensicPortfolioPlan } from '../lib/portfolio-architect.ts';

test('Stock Split & Bedelsiz/Bedelli Corporate Action Detection Suite', async (t) => {
  const oncsmSplitEvent = parseYahooSplitEvents({
    '1796884200': {
      date: 1796884200, // 2026-12-10
      numerator: 1300,
      denominator: 100,
      splitRatio: '1300:100',
    },
  });

  await t.test('1. Real-world ONCSM 13:1 (1300:100) bedelsiz split rescales fair value and report price cleanly', () => {
    assert.equal(oncsmSplitEvent.length, 1);
    assert.equal(oncsmSplitEvent[0].factor, 13);

    const adj = computeSplitAdjustmentForReport({
      reportCreatedAt: '2026-11-15T10:00:00.000Z',
      reportPrice: 94.0,
      fairValue: 100.0,
      reportShareCount: 23_900_000,
      livePrice: 7.23,
      splits: oncsmSplitEvent,
    });

    assert.equal(adj.isSplitAdjusted, true);
    assert.equal(adj.splitFactor, 13);
    assert.equal(adj.splitBadge, '13x Bölünme');
    assert.ok(Math.abs(adj.adjustedFairValue - 7.69) < 0.02, `Expected ~7.69, got ${adj.adjustedFairValue}`);
    assert.ok(Math.abs(adj.adjustedReportPrice - 7.23) < 0.02, `Expected ~7.23, got ${adj.adjustedReportPrice}`);
  });

  await t.test('2. Anti-double-adjustment guard prevents re-dividing an already post-split report', () => {
    const alreadyAdjusted = computeSplitAdjustmentForReport({
      reportCreatedAt: '2026-12-11T10:00:00.000Z',
      reportPrice: 7.35,
      fairValue: 7.69,
      reportShareCount: 310_700_000,
      livePrice: 7.23,
      splits: oncsmSplitEvent,
      alreadyAdjustedUntilTs: 1796884200,
    });

    assert.equal(alreadyAdjusted.isSplitAdjusted, false);
    assert.equal(alreadyAdjusted.splitFactor, 1);
    assert.equal(alreadyAdjusted.adjustedFairValue, 7.69);
    assert.equal(alreadyAdjusted.splitBadge, null);
  });

  await t.test('3. Reverse split (1:5 -> factor 0.2) scales fair value up by 5x', () => {
    const revSplit = parseYahooSplitEvents({
      '1796000000': {
        date: 1796000000,
        numerator: 1,
        denominator: 5,
        splitRatio: '1:5',
      },
    });
    assert.equal(revSplit[0].factor, 0.2);

    const adj = computeSplitAdjustmentForReport({
      reportCreatedAt: '2026-10-01T00:00:00.000Z',
      reportPrice: 2.0,
      fairValue: 2.5,
      reportShareCount: 500_000_000,
      livePrice: 10.0,
      splits: revSplit,
    });

    assert.equal(adj.isSplitAdjusted, true);
    assert.equal(adj.splitFactor, 0.2);
    assert.equal(adj.splitBadge, '1/5 Ters Bölünme');
    assert.ok(Math.abs(adj.adjustedFairValue - 12.5) < 0.02);
    assert.ok(Math.abs(adj.adjustedReportPrice - 10.0) < 0.02);
  });

  await t.test('4. buildForensicPortfolioPlan with liveSplitMap eliminates fake +1300% upside on ONCSM', () => {
    const mockOncsmReport = {
      id: 'rep_oncsm_presplit',
      ticker: 'ONCSM',
      sector: 'HEALTHCARE',
      period: '2026/09',
      price: '94.00',
      fairValue: '100.00',
      score: '82/100',
      decision: 'NÖTR',
      createdAt: '2026-11-15T10:00:00.000Z',
      extractedData: {
        share_count: '23900000',
        valuation: { fair_value: 100.0, decision: 'NÖTR', final_decision: 'NÖTR' },
        financial_history: [
          {
            period: '2026/09',
            revenue: 500_000_000,
            ebitda: 120_000_000,
            net_income: 80_000_000,
            operating_cash_flow: 95_000_000,
            paid_in_capital: 23_900_000,
            ebitda_margin: 24,
            net_margin: 16,
            roic: 22,
            wacc: 17,
            risk_free_rate: 38,
          },
        ],
      },
    };

    const plan = buildForensicPortfolioPlan(
      [mockOncsmReport],
      ['ONCSM'],
      {},
      { ONCSM: 7.23 },
      { ONCSM: oncsmSplitEvent }
    );

    const cand = plan.candidatesByTicker['ONCSM'];
    assert.ok(cand, 'ONCSM candidate must exist');
    assert.equal(cand.splitFactor, 13);
    assert.equal(cand.splitBadge, '13x Bölünme');
    assert.ok(cand.fairValue < 8.5, `Fair value must be scaled down (~7.69), got ${cand.fairValue}`);
    assert.ok(cand.upsidePct < 20, `Upside must not be +1300%, got ${cand.upsidePct}%`);
  });

  await t.test('5. scaleExtractedValuationBySplit rescales all per-share targets and stamps split_adjusted_until', () => {
    const ext = {
      share_count: '23900000',
      shares_outstanding: 23_900_000,
      valuation: {
        fair_value: 100,
        fair_value_12m: 110,
        pv_fair_value: 85,
        bear_price: 70,
        bull_price: 130,
        composite_fair_value: 100,
      },
      financial_history: [{ period: '2026/09', paid_in_capital: 23_900_000 }],
    };

    const scaled = scaleExtractedValuationBySplit(ext, 13, 1796884200);
    assert.equal(scaled.valuation.fair_value, 7.69);
    assert.equal(scaled.valuation.fair_value_12m, 8.46);
    assert.equal(scaled.valuation.pv_fair_value, 6.54);
    assert.equal(scaled.valuation.bear_price, 5.38);
    assert.equal(scaled.valuation.bull_price, 10);
    assert.equal(scaled.shares_outstanding, 310_700_000);
    assert.equal(scaled.financial_history[0].paid_in_capital, 310_700_000);
    assert.equal(scaled.split_adjusted_until, 1796884200);
  });

  await t.test('6. bist-service.ts fetches events=split and scales post-balance-sheet splits', () => {
    const bsEndMs = periodToEndTimestampMs('2026/09');
    assert.ok(bsEndMs && bsEndMs < 1796884200 * 1000);
    const post = computePostDateSplitFactor(oncsmSplitEvent, bsEndMs);
    assert.equal(post.factor, 13);

    const bistSrc = fs.readFileSync(path.join(process.cwd(), 'lib/bist-service.ts'), 'utf8');
    assert.ok(bistSrc.includes('events=split'), 'bist-service.ts must request Yahoo split events');
    assert.ok(bistSrc.includes('computePostDateSplitFactor'), 'bist-service.ts must adjust post-BS split share counts');
  });
});
