import test from 'node:test';
import assert from 'node:assert/strict';

import {
  parseSnapshotTimeMs,
  mergeAnalysisHistorySnapshots,
} from '../lib/report-resolver.ts';
import {
  buildForensicPortfolioPlan,
  computeCapitalAllocationPlan,
  DEFAULT_PORTFOLIO_ARCHITECT_CONFIG,
} from '../lib/portfolio-architect.ts';

test('Layer 1: parseSnapshotTimeMs & mergeAnalysisHistorySnapshots sort Turkish dates newest-first', () => {
  const tNov20 = parseSnapshotTimeMs('20 Kasım 2026 17:25');
  const tNov05 = parseSnapshotTimeMs('05 Kasım 2026 09:08');
  const tOct15 = parseSnapshotTimeMs('15 Ekim 2026 23:57');
  assert.ok(tNov20 > tNov05 && tNov05 > tOct15, 'Türkçe tarihler kronolojik olarak doğru ayrıştırılmalı');

  const merged = mergeAnalysisHistorySnapshots(
    [
      {
        id: 'old-rec',
        extracted_data: {
          analysis_history: [
            { id: 's-oct', period: '2026/06', price: '167', fairValue: '443', score: '76/100', decision: 'AL', createdAt: '15 Ekim 2026 23:57' },
            { id: 's-nov05', period: '2026/09', price: '167.40', fairValue: '444.53', score: '76/100', decision: 'AL', createdAt: '05 Kasım 2026 09:08' },
            { id: 's-nov20', period: '2026/09', price: '152.50', fairValue: '331.91', score: '76/100', decision: 'NÖTR', createdAt: '20 Kasım 2026 17:25' },
          ],
        },
      },
    ],
    { id: 'active-rec' }
  );

  assert.equal(merged[0]?.id, 's-nov20');
  assert.equal(merged[1]?.id, 's-nov05');
  assert.equal(merged[2]?.id, 's-oct');
});

test('Layer 2a: Distressed ALMA holdings with fairValue=0 and missing-price holdings never produce NaN', () => {
  const reports = [
    {
      id: 'cmbtn',
      ticker: 'CMBTN',
      period: '2026/09',
      sector: 'INDUSTRIAL',
      price: '926',
      fairValue: '0',
      score: '40/100',
      decision: 'ALMA',
      createdAt: '2026-11-28T00:00:00.000Z',
      extractedData: { valuation: { fair_value: 0, final_decision: 'ALMA' }, financial_history: [{ period: '2026/09', net_income: -1e7 }] },
    },
    {
      id: 'noprice',
      ticker: 'NOPRC',
      period: '2026/09',
      sector: 'INDUSTRIAL',
      price: '0',
      fairValue: '100',
      score: '82/100',
      decision: 'AL',
      createdAt: '2026-11-28T00:00:00.000Z',
      extractedData: { valuation: { fair_value: 100, final_decision: 'AL' }, financial_history: [{ period: '2026/09', net_income: 5e7 }] },
    },
    {
      id: 'thyao',
      ticker: 'THYAO',
      period: '2026/09',
      sector: 'TRANSPORTATION',
      price: '300',
      fairValue: '550',
      score: '88/100',
      decision: 'AL',
      createdAt: '2026-11-28T00:00:00.000Z',
      extractedData: { valuation: { fair_value: 550, final_decision: 'AL', roic_pct: 25, wacc_pct: 17 }, financial_history: [{ period: '2026/09', revenue: 5e9, ebitda: 1e9, net_income: 8e8, operating_cash_flow: 9e8 }] },
    },
  ];

  const plan = buildForensicPortfolioPlan(reports, ['CMBTN', 'NOPRC', 'THYAO'], DEFAULT_PORTFOLIO_ARCHITECT_CONFIG);
  const holdings = ['CMBTN', 'NOPRC', 'THYAO'].map((t) => plan.candidatesByTicker[t]);
  const alloc = computeCapitalAllocationPlan({
    holdings,
    mode: 'initial',
    initialCapitalTry: 30000,
    topUpCapitalTry: 0,
    topUpStrategy: 'smart_rebalance',
  });

  assert.ok(Number.isFinite(alloc.deployedAmountTry) && Number.isFinite(alloc.impliedPortfolioFairValueTry));
  const cmbtn = alloc.rows.find((r) => r.ticker === 'CMBTN');
  const noprc = alloc.rows.find((r) => r.ticker === 'NOPRC');
  const thyao = alloc.rows.find((r) => r.ticker === 'THYAO');
  assert.equal(cmbtn?.orderLots, 0);
  assert.equal(noprc?.orderLots, 0);
  assert.ok((thyao?.orderLots || 0) > 0);
});

test('Layer 2b: Explicit %0 customWeightPct overrides dcaLocked, and >100% custom weights normalize cleanly', () => {
  const reports = [
    {
      id: 'mpark',
      ticker: 'MPARK',
      period: '2026/09',
      sector: 'HEALTHCARE',
      price: '400',
      fairValue: '700',
      score: '87/100',
      decision: 'AL',
      createdAt: '2026-11-28T00:00:00.000Z',
      extractedData: { valuation: { fair_value: 700, final_decision: 'AL' }, financial_history: [{ period: '2026/09', net_income: 1e8 }] },
    },
    {
      id: 'thyao',
      ticker: 'THYAO',
      period: '2026/09',
      sector: 'TRANSPORTATION',
      price: '300',
      fairValue: '550',
      score: '88/100',
      decision: 'AL',
      createdAt: '2026-11-28T00:00:00.000Z',
      extractedData: { valuation: { fair_value: 550, final_decision: 'AL' }, financial_history: [{ period: '2026/09', net_income: 2e8 }] },
    },
  ];

  const plan = buildForensicPortfolioPlan(reports, ['MPARK', 'THYAO'], DEFAULT_PORTFOLIO_ARCHITECT_CONFIG);
  const holdings = ['MPARK', 'THYAO'].map((t) => plan.candidatesByTicker[t]);

  // Explicit %0 freeze must beat dcaLocked
  const frozenAlloc = computeCapitalAllocationPlan({
    holdings,
    mode: 'topup',
    initialCapitalTry: 0,
    topUpCapitalTry: 20000,
    topUpStrategy: 'smart_rebalance',
    savedPositions: {
      MPARK: { shares: 10, customWeightPct: 0, dcaLocked: true },
      THYAO: { shares: 10 },
    },
  });
  assert.equal(frozenAlloc.rows.find((r) => r.ticker === 'MPARK')?.orderLots, 0);
  assert.equal(frozenAlloc.rows.find((r) => r.ticker === 'MPARK')?.isSkippedForRotation, true);

  // Custom weights > 100% normalize cleanly
  const overCustomAlloc = computeCapitalAllocationPlan({
    holdings,
    mode: 'initial',
    initialCapitalTry: 100000,
    topUpCapitalTry: 0,
    topUpStrategy: 'smart_rebalance',
    savedPositions: {
      MPARK: { customWeightPct: 80 },
      THYAO: { customWeightPct: 80 },
    },
  });
  const sumW = overCustomAlloc.rows.reduce((a, r) => a + r.targetWeightPct, 0);
  assert.ok(Math.abs(sumW - 100) < 0.2, `Normalleştirilmiş toplam ağırlık %100 olmalı (gelen: ${sumW})`);
});

test('Layer 2c: All TARGET_REACHED holdings without DCA lock yield graceful warning and 0 deployed cash', () => {
  const reports = [
    {
      id: 't1',
      ticker: 'BIMAS',
      period: '2026/09',
      sector: 'RETAIL',
      price: '550',
      fairValue: '500', // upside <= 0 => TARGET_REACHED
      score: '84/100',
      decision: 'NÖTR',
      createdAt: '2026-11-28T00:00:00.000Z',
      extractedData: { valuation: { fair_value: 500, final_decision: 'NÖTR' }, financial_history: [{ period: '2026/09', net_income: 1e8 }] },
    },
  ];
  const plan = buildForensicPortfolioPlan(reports, ['BIMAS'], DEFAULT_PORTFOLIO_ARCHITECT_CONFIG);
  const holdings = [plan.candidatesByTicker['BIMAS']];
  const alloc = computeCapitalAllocationPlan({
    holdings,
    mode: 'topup',
    initialCapitalTry: 0,
    topUpCapitalTry: 15000,
    topUpStrategy: 'smart_rebalance',
    savedPositions: { BIMAS: { shares: 20 } },
  });

  assert.equal(alloc.deployedAmountTry, 0);
  assert.equal(alloc.unallocatedCashTry, 15000);
  assert.ok(alloc.warningMessage && alloc.warningMessage.length > 0);
});

test('Layer 2d: rotateOut surfaces both cross-sector suggestedReplacement and distinct sameSectorReplacement', () => {
  const reports = [
    {
      id: 'r1',
      ticker: 'RGYAS',
      period: '2026/09',
      sector: 'REIT',
      price: '100',
      fairValue: '105', // +5% < 15% rotation threshold -> rotateOut
      score: '68/100',
      decision: 'NÖTR',
      createdAt: '2026-11-28T00:00:00.000Z',
      extractedData: { valuation: { fair_value: 105, final_decision: 'NÖTR' }, financial_history: [{ period: '2026/09', revenue: 5e8, ebitda: 2e8, net_income: 1e8, operating_cash_flow: 9e7 }] },
    },
    {
      id: 't1',
      ticker: 'TRGYO',
      period: '2026/09',
      sector: 'REIT',
      price: '82.75',
      fairValue: '136.48', // +64.9% AL in same sector
      score: '80/100',
      decision: 'AL',
      createdAt: '2026-11-28T00:00:00.000Z',
      extractedData: { valuation: { fair_value: 136.48, final_decision: 'AL', roic_pct: 22, wacc_pct: 17 }, financial_history: [{ period: '2026/09', revenue: 1e9, ebitda: 6e8, net_income: 4e8, operating_cash_flow: 4e8 }] },
    },
    {
      id: 't2',
      ticker: 'THYAO',
      period: '2026/09',
      sector: 'TRANSPORTATION',
      price: '300',
      fairValue: '600', // +100% AL in different sector (higher rank)
      score: '92/100',
      decision: 'AL',
      createdAt: '2026-11-28T00:00:00.000Z',
      extractedData: { valuation: { fair_value: 600, final_decision: 'AL', roic_pct: 28, wacc_pct: 17 }, financial_history: [{ period: '2026/09', revenue: 5e9, ebitda: 2e9, net_income: 1.5e9, operating_cash_flow: 1.6e9 }] },
    },
  ];

  const plan = buildForensicPortfolioPlan(reports, ['RGYAS'], DEFAULT_PORTFOLIO_ARCHITECT_CONFIG);
  const out = plan.rotationSignals.rotateOut.find((r) => r.candidate.ticker === 'RGYAS');
  assert.ok(out, 'RGYAS rotasyon çıkışında olmalı');
  assert.equal(out.suggestedReplacement?.ticker, 'THYAO', 'Çapraz sektör önerisi THYAO olmalı');
  assert.equal(out.sameSectorReplacement?.ticker, 'TRGYO', 'Aynı sektör önerisi TRGYO olmalı');
});
