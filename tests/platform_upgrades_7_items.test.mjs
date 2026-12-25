import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import module from 'node:module';
import { pathToFileURL } from 'node:url';

if (!globalThis.__finAnalizHooksRegistered && typeof module.registerHooks === 'function') {
  globalThis.__finAnalizHooksRegistered = true;
  module.registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier.startsWith('@/')) {
        const rel = specifier.slice(2);
        const direct = path.resolve(process.cwd(), rel);
        const candidate =
          fs.existsSync(direct) && fs.statSync(direct).isFile()
            ? direct
            : fs.existsSync(`${direct}.ts`)
              ? `${direct}.ts`
              : fs.existsSync(`${direct}.tsx`)
                ? `${direct}.tsx`
                : path.join(direct, 'index.ts');
        return { url: pathToFileURL(candidate).href, shortCircuit: true };
      }
      if (specifier === 'next/server') {
        return nextResolve('next/server.js', context);
      }
      return nextResolve(specifier, context);
    },
  });
}

import { buildPeerComparisonMatrix } from '../lib/peer-comparison.ts';
import { computeModelBacktestScorecard } from '../lib/backtest-engine.ts';
import { buildPortfolioAlerts } from '../lib/alert-center.ts';

test('Platform Upgrades 7-Item Verification Suite', async (t) => {
  await t.test('Item 3: /api/reports/resync enforces auth and returns 401 for unauthenticated external POST', async () => {
    const resyncRoute = await import('../app/api/reports/resync/route.ts');
    const unauth = await resyncRoute.POST(
      new Request('http://localhost:3000/api/reports/resync', { method: 'POST', body: '{}' })
    );
    assert.equal(unauth.status, 401);
  });

  await t.test('Item 1: sync-market prioritizes newer earnings and live-prices exposes latestPeriod', () => {
    const cronSrc = fs.readFileSync(path.join(process.cwd(), 'app/api/cron/sync-market/route.ts'), 'utf8');
    assert.ok(cronSrc.includes('hasNewerEarnings'));
    assert.ok(cronSrc.includes('fetchAndAnalyzeBistCompany'));

    const lpSrc = fs.readFileSync(path.join(process.cwd(), 'app/api/live-prices/route.ts'), 'utf8');
    assert.ok(lpSrc.includes('latestPeriod:'));
  });

  await t.test('Item 2: LivePriceDriftBanner is mounted in simply-view.tsx sec-ozet', () => {
    const viewSrc = fs.readFileSync(path.join(process.cwd(), 'app/simply/simply-view.tsx'), 'utf8');
    assert.ok(viewSrc.includes('LivePriceDriftBanner'));
  });

  await t.test('Item 5: buildPeerComparisonMatrix groups same-sector peers cleanly', () => {
    const mk = (ticker, score, fv, px, dec) => ({
      id: `rep_${ticker}`,
      ticker,
      sector: 'RETAIL',
      price: String(px),
      fairValue: String(fv),
      score: `${score}/100`,
      decision: dec,
      extractedData: {
        company_name: `${ticker} A.Ş.`,
        valuation: { fair_value: fv, current_price: px, final_decision: dec },
        financial_history: [
          { period: '2025/09', revenue: 1e9, equity: 4e8, net_income: 1e8, roic: 22, wacc: 17, eva_spread: 5 },
          { period: '2026/09', revenue: 1.3e9, equity: 5e8, net_income: 1.2e8, roic: 24, wacc: 17, eva_spread: 7, operating_cash_flow: 1.4e8 },
        ],
      },
    });
    const bimas = mk('BIMAS', 86, 650, 480, 'AL');
    const mgros = mk('MGROS', 78, 520, 460, 'NÖTR');
    const sokm = mk('SOKM', 54, 42, 48, 'ALMA');
    const matrix = buildPeerComparisonMatrix(bimas, [bimas, mgros, sokm]);
    assert.equal(matrix.rows.length, 3);
    assert.equal(matrix.rows[0].ticker, 'BIMAS');
    assert.equal(matrix.rows[0].isCurrent, true);
  });

  await t.test('Item 4: computeModelBacktestScorecard calculates split-adjusted realized alpha spread', () => {
    const now = Date.parse('2026-12-25T12:00:00.000Z');
    const reports = [
      {
        id: 'r1',
        ticker: 'THYAO',
        price: '300',
        fairValue: '420',
        decision: 'AL',
        createdAt: '2026-12-20T00:00:00.000Z',
        extractedData: {
          analysis_history: [
            { id: 'h1', createdAt: '2026-09-01T00:00:00.000Z', price: '200', fairValue: '320', decision: 'AL', discountPct: 60 },
          ],
        },
      },
      {
        id: 'r2',
        ticker: 'VESTL',
        price: '40',
        fairValue: '35',
        decision: 'ALMA',
        createdAt: '2026-12-20T00:00:00.000Z',
        extractedData: {
          analysis_history: [
            { id: 'h2', createdAt: '2026-09-01T00:00:00.000Z', price: '60', fairValue: '40', decision: 'ALMA', discountPct: -33.3 },
          ],
        },
      },
    ];
    const scorecard = computeModelBacktestScorecard(reports, { THYAO: 300, VESTL: 40 }, {}, now);
    assert.equal(scorecard.totalEvaluated, 2);
    assert.equal(scorecard.buckets.AL.avgReturnPct, 50);
    assert.equal(scorecard.buckets.ALMA.avgReturnPct, -33.3);
    assert.equal(scorecard.alphaSpreadAlMinusAlma, 83.3);
  });

  await t.test('Item 6: analyze-pdf/route.ts integrates FinancialDataValidator + deterministic valuation', () => {
    const pdfSrc = fs.readFileSync(path.join(process.cwd(), 'app/api/analyze-pdf/route.ts'), 'utf8');
    assert.ok(pdfSrc.includes('FinancialDataValidator.validateSeries'));
    assert.ok(pdfSrc.includes('computeSectorValuationAndDrivers'));
    assert.ok(pdfSrc.includes('syncReportTextWithValuation'));
  });

  await t.test('Item 7: buildPortfolioAlerts detects decision change, split, new earnings & 4.6C fragile', () => {
    const alerts = buildPortfolioAlerts({
      savedReports: [
        {
          id: 'r_oncm',
          ticker: 'ONCSM',
          sector: 'HEALTHCARE',
          period: '2026/09',
          price: '94',
          fairValue: '100',
          decision: 'NÖTR',
          createdAt: '2026-11-15T00:00:00.000Z',
          extractedData: {
            share_count: '23900000',
            analysis_history: [{ id: 'prev', decision: 'AL', createdAt: '2026-08-01T00:00:00.000Z', price: '80', fairValue: '110' }],
            financial_history: [
              { period: '2025/09', revenue: 1e9, equity: 5e8, short_term_debt: 1e8, long_term_debt: 1e8, net_income: 4e7, depreciation: 8e7, capex: 3e7, tangible_assets: 6e8 },
              { period: '2026/09', revenue: 1.3e9, equity: 4.2e8, short_term_debt: 2.5e8, long_term_debt: 2.5e8, net_income: 9e7, depreciation: 1e8, capex: 3e7, tangible_assets: 5.3e8 },
            ],
          },
        },
      ],
      portfolioTickers: ['ONCSM'],
      favoriteTickers: [],
      livePriceMap: { ONCSM: 7.23 },
      liveSplitMap: { ONCSM: [{ date: '2026-12-10', timestamp: 1796884200, numerator: 1300, denominator: 100, factor: 13, splitRatio: '1300:100' }] },
      liveShareMetaMap: { ONCSM: { latestPeriod: '2026/12' } },
    });

    const types = new Set(alerts.map((a) => a.type));
    assert.ok(types.has('DECISION_CHANGE'));
    assert.ok(types.has('STOCK_SPLIT'));
    assert.ok(types.has('NEW_EARNINGS'));
    assert.ok(types.has('STRUCTURAL_FRAGILE'));
  });
});
