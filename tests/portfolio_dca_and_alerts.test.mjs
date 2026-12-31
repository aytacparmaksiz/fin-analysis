import test from 'node:test';
import assert from 'node:assert/strict';

import { buildPortfolioAlerts } from '../lib/alert-center.ts';
import {
  buildForensicPortfolioPlan,
  computeCapitalAllocationPlan,
  DEFAULT_PORTFOLIO_ARCHITECT_CONFIG,
} from '../lib/portfolio-architect.ts';

test('Alert Center: DECISION_CHANGE explains same-period model score jump (TRGYO) and period/price/FV shift (SAHOL)', () => {
  const alerts = buildPortfolioAlerts({
    savedReports: [
      {
        id: 'trgyo-1',
        ticker: 'TRGYO',
        period: '2026/09',
        price: '82.75',
        fairValue: '136.48',
        score: '76/100',
        decision: 'AL',
        createdAt: '2026-11-26T20:25:08.840Z',
        extractedData: {
          analysis_history: [
            {
              id: 'trgyo-prev',
              period: '2026/09',
              price: '82.75',
              fairValue: '136.48 TL',
              score: '73/100',
              decision: 'NÖTR',
              createdAt: '15 Ekim 2026 23:57',
            },
          ],
        },
      },
      {
        id: 'sahol-1',
        ticker: 'SAHOL',
        period: '2026/09',
        price: '75.95',
        fairValue: '155.55',
        score: '82/100',
        decision: 'AL',
        createdAt: '2026-11-28T15:34:08.596Z',
        extractedData: {
          analysis_history: [
            {
              id: 'sahol-prev',
              period: '2026/06',
              price: '87',
              fairValue: '142.80 TL',
              score: '74/100',
              decision: 'NÖTR',
              createdAt: '30 Ekim 2026 18:58',
            },
          ],
        },
      },
    ],
    portfolioTickers: ['TRGYO', 'SAHOL'],
    favoriteTickers: [],
  });

  const trgyo = alerts.find((a) => a.ticker === 'TRGYO' && a.type === 'DECISION_CHANGE');
  assert.ok(trgyo, 'TRGYO DECISION_CHANGE uyarısı üretilmeli');
  assert.match(trgyo.detail, /model güncellemesi/);
  assert.match(trgyo.detail, /Skor 73→76\/100/);

  const sahol = alerts.find((a) => a.ticker === 'SAHOL' && a.type === 'DECISION_CHANGE');
  assert.ok(sahol, 'SAHOL DECISION_CHANGE uyarısı üretilmeli');
  assert.match(sahol.detail, /2026\/06→2026\/09/);
  assert.match(sahol.detail, /Skor 74→82\/100/);
  assert.match(sahol.detail, /Fiyat ₺87\.00→₺75\.95/);
  assert.match(sahol.detail, /Adil ₺142\.80→₺155\.55/);
});

test('Portfolio Architect: dcaLocked allows NEAR_TARGET/BELOW_RF_HURDLE top-up while blocking ALMA/value-trap', () => {
  const reports = [
    {
      id: 'mpark',
      ticker: 'MPARK',
      period: '2026/09',
      sector: 'HEALTHCARE',
      price: '100',
      fairValue: '124', // +24% upside (< 38% Rf hurdle, > 15% rotation threshold, so BELOW_RF_HURDLE)
      score: '85/100',
      decision: 'AL',
      createdAt: '2026-11-20T00:00:00.000Z',
      extractedData: {
        valuation: { fair_value: 124, final_decision: 'AL', roic_pct: 25, wacc_pct: 18 },
        financial_history: [{ period: '2026/09', revenue: 1e9, ebitda: 2e8, net_income: 1.5e8, operating_cash_flow: 1.8e8 }],
      },
    },
    {
      id: 'near',
      ticker: 'GARAN',
      period: '2026/09',
      sector: 'BANKING',
      price: '100',
      fairValue: '108', // +8% upside (NEAR_TARGET)
      score: '84/100',
      decision: 'AL',
      createdAt: '2026-11-20T00:00:00.000Z',
      extractedData: {
        valuation: { fair_value: 108, final_decision: 'AL' },
        financial_history: [{ period: '2026/09', net_income: 5e9 }],
      },
    },
    {
      id: 'trap',
      ticker: 'VESBE',
      period: '2026/09',
      sector: 'INDUSTRIAL',
      price: '100',
      fairValue: '150',
      score: '45/100',
      decision: 'ALMA',
      isValueTrap: true,
      createdAt: '2026-11-20T00:00:00.000Z',
      extractedData: {
        valuation: { fair_value: 150, final_decision: 'ALMA' },
        financial_history: [{ period: '2026/09', revenue: 1e9, ebitda: 4e7, net_income: -1e8 }],
      },
    },
  ];

  const plan = buildForensicPortfolioPlan(reports, ['MPARK', 'GARAN', 'VESBE'], DEFAULT_PORTFOLIO_ARCHITECT_CONFIG);
  const holdings = ['MPARK', 'GARAN', 'VESBE'].map((t) => plan.candidatesByTicker[t]);

  // 1. Without dcaLocked: MPARK (BELOW_RF_HURDLE) and GARAN (NEAR_TARGET) are skipped in top-up
  const unlockedAlloc = computeCapitalAllocationPlan({
    holdings,
    mode: 'topup',
    initialCapitalTry: 0,
    topUpCapitalTry: 30000,
    topUpStrategy: 'smart_rebalance',
    savedPositions: {
      MPARK: { shares: 100 },
      GARAN: { shares: 100 },
      VESBE: { shares: 100 },
    },
  });
  const mparkUnlocked = unlockedAlloc.rows.find((r) => r.ticker === 'MPARK');
  assert.equal(mparkUnlocked?.isSkippedForRotation, true);
  assert.equal(mparkUnlocked?.orderLots, 0);

  // 2. With dcaLocked: MPARK and GARAN receive top-up, while VESBE (ALMA/value trap) stays blocked
  const lockedAlloc = computeCapitalAllocationPlan({
    holdings,
    mode: 'topup',
    initialCapitalTry: 0,
    topUpCapitalTry: 30000,
    topUpStrategy: 'smart_rebalance',
    savedPositions: {
      MPARK: { shares: 100, dcaLocked: true },
      GARAN: { shares: 100, dcaLocked: true },
      VESBE: { shares: 100, dcaLocked: true },
    },
  });
  const mparkLocked = lockedAlloc.rows.find((r) => r.ticker === 'MPARK');
  const garanLocked = lockedAlloc.rows.find((r) => r.ticker === 'GARAN');
  const vesbeLocked = lockedAlloc.rows.find((r) => r.ticker === 'VESBE');

  assert.equal(mparkLocked?.isSkippedForRotation, false);
  assert.ok((mparkLocked?.orderLots || 0) > 0, 'DCA kilitli MPARK lot almalı');
  assert.equal(garanLocked?.isSkippedForRotation, false);
  assert.ok((garanLocked?.orderLots || 0) > 0, 'DCA kilitli GARAN lot almalı');
  assert.equal(vesbeLocked?.isSkippedForRotation, true, 'ALMA / değer tuzağı DCA kilidi ile bile alınmamalı');
  assert.equal(vesbeLocked?.orderLots, 0);
});

test('Portfolio Architect: surfaces sameSectorUpgrade for NÖTR hold items (RGYAS -> TRGYO)', () => {
  const reports = [
    {
      id: 'rgyas',
      ticker: 'RGYAS',
      period: '2026/09',
      sector: 'REIT',
      price: '100',
      fairValue: '130', // +30% upside, NÖTR
      score: '65/100',
      decision: 'NÖTR',
      createdAt: '2026-11-20T00:00:00.000Z',
      extractedData: {
        valuation: { fair_value: 130, final_decision: 'NÖTR', roic_pct: 10, wacc_pct: 18 },
        financial_history: [{ period: '2026/09', revenue: 5e8, ebitda: 2e8, net_income: 1e8, operating_cash_flow: 9e7 }],
      },
    },
    {
      id: 'trgyo',
      ticker: 'TRGYO',
      period: '2026/09',
      sector: 'REIT',
      price: '82.75',
      fairValue: '136.48', // +64.9% upside, AL
      score: '78/100',
      decision: 'AL',
      createdAt: '2026-11-26T00:00:00.000Z',
      extractedData: {
        valuation: { fair_value: 136.48, final_decision: 'AL', roic_pct: 22, wacc_pct: 17 },
        financial_history: [{ period: '2026/09', revenue: 1e9, ebitda: 6e8, net_income: 4e8, operating_cash_flow: 3.8e8 }],
      },
    },
  ];

  const plan = buildForensicPortfolioPlan(reports, ['RGYAS'], DEFAULT_PORTFOLIO_ARCHITECT_CONFIG);
  const rgyasHold = plan.rotationSignals.hold.find((h) => h.candidate.ticker === 'RGYAS');
  assert.ok(rgyasHold, 'RGYAS korunan/izlenen listede olmalı');
  assert.equal(rgyasHold.sameSectorUpgrade?.ticker, 'TRGYO', 'Aynı sektördeki AL adayı TRGYO upgrade olarak önerilmeli');
});

test('Alert Center: sorts unsorted analysis_history newest-first so RGYAS does not emit false AL -> NÖTR', () => {
  const alerts = buildPortfolioAlerts({
    savedReports: [
      {
        id: 'rgyas-cur',
        ticker: 'RGYAS',
        period: '2026/09',
        price: '155',
        fairValue: '320.06',
        score: '76/100',
        decision: 'NÖTR',
        createdAt: '2026-11-28T13:50:19.092Z',
        extractedData: {
          analysis_history: [
            { id: '1793858898262', period: '2026/09', price: '167.40', fairValue: '444.53', score: '76/100', decision: 'AL', createdAt: '05 Kasım 2026 09:08' },
            { id: '1795184701517', period: '2026/09', price: '152.50', fairValue: '331.91', score: '76/100', decision: 'NÖTR', createdAt: '20 Kasım 2026 17:25' },
          ],
        },
      },
    ],
    portfolioTickers: ['RGYAS'],
    favoriteTickers: [],
  });

  const decAlert = alerts.find((a) => a.ticker === 'RGYAS' && a.type === 'DECISION_CHANGE');
  assert.equal(decAlert, undefined, 'En yeni snapshot zaten NÖTR olduğu için sahte AL -> NÖTR uyarısı üretilmemeli');
});

test('Portfolio Architect: dcaLocked guarantees positive top-up lots even when overweight and above single-stock cap', () => {
  const reports = [
    {
      id: 'mpark',
      ticker: 'MPARK',
      period: '2026/09',
      sector: 'HEALTHCARE',
      price: '433.25',
      fairValue: '706.32',
      score: '87/100',
      decision: 'AL',
      createdAt: '2026-11-28T00:00:00.000Z',
      extractedData: {
        valuation: { fair_value: 706.32, final_decision: 'AL', roic_pct: 25, wacc_pct: 18 },
        financial_history: [{ period: '2026/09', revenue: 1e9, ebitda: 2e8, net_income: 1.5e8, operating_cash_flow: 1.8e8 }],
      },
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
      extractedData: {
        valuation: { fair_value: 550, final_decision: 'AL', roic_pct: 24, wacc_pct: 17 },
        financial_history: [{ period: '2026/09', revenue: 5e9, ebitda: 1e9, net_income: 8e8, operating_cash_flow: 9e8 }],
      },
    },
  ];

  const plan = buildForensicPortfolioPlan(reports, ['MPARK', 'THYAO'], DEFAULT_PORTFOLIO_ARCHITECT_CONFIG);
  const holdings = ['MPARK', 'THYAO'].map((t) => plan.candidatesByTicker[t]);

  // MPARK already holds ~85% of portfolio (> 15% cap and > 50% target)
  const alloc = computeCapitalAllocationPlan({
    holdings,
    mode: 'topup',
    initialCapitalTry: 0,
    topUpCapitalTry: 20000,
    topUpStrategy: 'smart_rebalance',
    maxSingleStockWeightPct: 15,
    savedPositions: {
      MPARK: { shares: 200, dcaLocked: true },
      THYAO: { shares: 50 },
    },
  });

  const mparkRow = alloc.rows.find((r) => r.ticker === 'MPARK');
  assert.ok((mparkRow?.orderLots || 0) > 0, 'Ağırlığı yüksek olsa bile DCA kilitli MPARK ek alım lotu almalı');
});
