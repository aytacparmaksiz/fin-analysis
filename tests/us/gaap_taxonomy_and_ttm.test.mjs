import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractUsFinancialHistoryFromCompanyFacts,
  computeUsTtmFromHistory,
  normalizeUsHistoryForSplitsAndShares,
} from '../../lib/us/gaap-taxonomy.ts';

function buildFixtureCompanyFacts() {
  return {
    facts: {
      'us-gaap': {
        Revenues: {
          units: {
            USD: [
              // FY2025 (Apple-like Sep fiscal year end)
              { start: '2024-09-29', end: '2025-09-27', val: 400_000_000_000, fy: 2025, fp: 'FY', form: '10-K', filed: '2025-11-01' },
              // Q1, Q2, Q3 2025 (Q4 intentionally omitted to test derivation)
              { start: '2024-09-29', end: '2024-12-28', val: 120_000_000_000, fy: 2025, fp: 'Q1', form: '10-Q', filed: '2025-02-01' },
              { start: '2024-12-29', end: '2025-03-29', val: 90_000_000_000, fy: 2025, fp: 'Q2', form: '10-Q', filed: '2025-05-01' },
              { start: '2025-03-30', end: '2025-06-28', val: 85_000_000_000, fy: 2025, fp: 'Q3', form: '10-Q', filed: '2025-08-01' },
              // Q1 2026
              { start: '2025-09-28', end: '2025-12-27', val: 130_000_000_000, fy: 2026, fp: 'Q1', form: '10-Q', filed: '2026-02-01' },
            ],
          },
        },
        NetIncomeLoss: {
          units: {
            USD: [
              { start: '2024-09-29', end: '2025-09-27', val: 100_000_000_000, fy: 2025, fp: 'FY', form: '10-K', filed: '2025-11-01' },
              { start: '2024-09-29', end: '2024-12-28', val: 34_000_000_000, fy: 2025, fp: 'Q1', form: '10-Q', filed: '2025-02-01' },
              { start: '2024-12-29', end: '2025-03-29', val: 23_000_000_000, fy: 2025, fp: 'Q2', form: '10-Q', filed: '2025-05-01' },
              { start: '2025-03-30', end: '2025-06-28', val: 21_000_000_000, fy: 2025, fp: 'Q3', form: '10-Q', filed: '2025-08-01' },
              { start: '2025-09-28', end: '2025-12-27', val: 36_000_000_000, fy: 2026, fp: 'Q1', form: '10-Q', filed: '2026-02-01' },
            ],
          },
        },
        ShareBasedCompensation: {
          units: {
            USD: [
              { start: '2024-09-29', end: '2025-09-27', val: 12_000_000_000, fy: 2025, fp: 'FY', form: '10-K', filed: '2025-11-01' },
              { start: '2024-09-29', end: '2024-12-28', val: 3_000_000_000, fy: 2025, fp: 'Q1', form: '10-Q', filed: '2025-02-01' },
              { start: '2024-12-29', end: '2025-03-29', val: 3_000_000_000, fy: 2025, fp: 'Q2', form: '10-Q', filed: '2025-05-01' },
              { start: '2025-03-30', end: '2025-06-28', val: 3_000_000_000, fy: 2025, fp: 'Q3', form: '10-Q', filed: '2025-08-01' },
              { start: '2025-09-28', end: '2025-12-27', val: 3_200_000_000, fy: 2026, fp: 'Q1', form: '10-Q', filed: '2026-02-01' },
            ],
          },
        },
        NetCashProvidedByUsedInOperatingActivities: {
          units: {
            USD: [
              { start: '2024-09-29', end: '2025-09-27', val: 115_000_000_000, fy: 2025, fp: 'FY', form: '10-K', filed: '2025-11-01' },
              { start: '2024-09-29', end: '2024-12-28', val: 38_000_000_000, fy: 2025, fp: 'Q1', form: '10-Q', filed: '2025-02-01' },
              // 6M YTD and 9M YTD cash flows (standard US 10-Q YTD reporting)
              { start: '2024-09-29', end: '2025-03-29', val: 63_000_000_000, fy: 2025, fp: 'Q2', form: '10-Q', filed: '2025-05-01' },
              { start: '2024-09-29', end: '2025-06-28', val: 87_000_000_000, fy: 2025, fp: 'Q3', form: '10-Q', filed: '2025-08-01' },
              { start: '2025-09-28', end: '2025-12-27', val: 40_000_000_000, fy: 2026, fp: 'Q1', form: '10-Q', filed: '2026-02-01' },
            ],
          },
        },
        PaymentsToAcquirePropertyPlantAndEquipment: {
          units: {
            USD: [
              { start: '2024-09-29', end: '2025-09-27', val: 10_000_000_000, fy: 2025, fp: 'FY', form: '10-K', filed: '2025-11-01' },
              { start: '2024-09-29', end: '2024-12-28', val: 2_500_000_000, fy: 2025, fp: 'Q1', form: '10-Q', filed: '2025-02-01' },
              { start: '2024-09-29', end: '2025-03-29', val: 5_000_000_000, fy: 2025, fp: 'Q2', form: '10-Q', filed: '2025-05-01' },
              { start: '2024-09-29', end: '2025-06-28', val: 7_500_000_000, fy: 2025, fp: 'Q3', form: '10-Q', filed: '2025-08-01' },
              { start: '2025-09-28', end: '2025-12-27', val: 2_700_000_000, fy: 2026, fp: 'Q1', form: '10-Q', filed: '2026-02-01' },
            ],
          },
        },
        CashAndCashEquivalentsAtCarryingValue: {
          units: {
            USD: [{ end: '2025-12-27', val: 29_000_000_000, form: '10-Q', filed: '2026-02-01' }],
          },
        },
        AvailableForSaleSecuritiesDebtSecurities: {
          units: {
            USD: [{ end: '2025-12-27', val: 36_000_000_000, form: '10-Q', filed: '2026-02-01' }],
          },
        },
      },
    },
  };
}

describe('US GAAP Taxonomy & Q4/TTM Engine', () => {
  it('derives standalone Q2/Q3/Q4 from 6M/9M/FY YTD and reconciles AFS debt securities without double-counting', () => {
    const facts = buildFixtureCompanyFacts();
    const { annualHistory, quarterlyHistory } = extractUsFinancialHistoryFromCompanyFacts(facts);

    assert.equal(annualHistory.length, 1);
    assert.equal(annualHistory[0].period, 'FY2025');
    assert.equal(annualHistory[0].fcf_gaap, 105_000_000_000);
    assert.equal(annualHistory[0].fcf_sbc_adjusted, 93_000_000_000);

    const q2 = quarterlyHistory.find((q) => q.period === '2025Q2');
    const q3 = quarterlyHistory.find((q) => q.period === '2025Q3');
    const q4 = quarterlyHistory.find((q) => q.period === '2025Q4');

    assert.equal(q2?.operating_cash_flow, 25_000_000_000); // 63B - 38B
    assert.equal(q3?.operating_cash_flow, 24_000_000_000); // 87B - 63B
    assert.ok(q4, 'Standalone 2025Q4 should be derived');
    assert.equal(q4.isDerivedQ4, true);
    assert.equal(q4.revenue, 105_000_000_000); // 400B - (120B+90B+85B)
    assert.equal(q4.net_income, 22_000_000_000); // 100B - (34B+23B+21B)
    assert.equal(q4.operating_cash_flow, 28_000_000_000); // 115B - 87B

    const ttm = computeUsTtmFromHistory(annualHistory, quarterlyHistory);
    assert.equal(ttm.period, 'TTM');
    // TTM = 2025Q2(90B) + 2025Q3(85B) + 2025Q4(105B) + 2026Q1(130B) = 410B
    assert.equal(ttm.revenue, 410_000_000_000);
    assert.equal(ttm.sbc, 12_200_000_000);
    assert.equal(ttm.operating_cash_flow, 117_000_000_000); // 25+24+28+40
    // Cash (29B) + AFS Debt Securities (36B) = 65B
    assert.equal(ttm.total_cash_and_investments, 65_000_000_000);
  });

  it('handles mid-year CIK reincorporation (missing Q1 10-Q & no 10-K) without 4x single-quarter OCF distortion', () => {
    const reincorporatedFacts = {
      facts: {
        'us-gaap': {
          Revenues: {
            units: {
              USD: [
                // Q2 10-Q has standalone Q2 + 6M YTD (Q1 10-Q was under prior CIK)
                { start: '2026-04-01', end: '2026-06-30', val: 110_000_000_000, form: '10-Q', filed: '2026-08-01' },
                { start: '2026-01-01', end: '2026-06-30', val: 200_000_000_000, form: '10-Q', filed: '2026-08-01' },
                // Q3 10-Q
                { start: '2026-07-01', end: '2026-09-30', val: 100_000_000_000, form: '10-Q', filed: '2026-11-01' },
                // Prior-year Q3 comparative (non-consecutive!)
                { start: '2025-07-01', end: '2025-09-30', val: 85_000_000_000, form: '10-Q', filed: '2026-11-01' },
              ],
            },
          },
          NetCashProvidedByUsedInOperatingActivities: {
            units: {
              USD: [
                { start: '2026-01-01', end: '2026-06-30', val: 32_000_000_000, form: '10-Q', filed: '2026-08-01' },
                { start: '2026-01-01', end: '2026-09-30', val: 57_000_000_000, form: '10-Q', filed: '2026-11-01' },
              ],
            },
          },
        },
      },
    };

    const { annualHistory, quarterlyHistory } = extractUsFinancialHistoryFromCompanyFacts(reincorporatedFacts);
    assert.equal(annualHistory.length, 0);
    const ttm = computeUsTtmFromHistory(annualHistory, quarterlyHistory);
    // 9M Revenue = 90B (synth Q1) + 110B (Q2) + 100B (Q3) = 300B -> annualized * 4/3 = 400B
    assert.equal(ttm.revenue, 400_000_000_000);
    // 9M OCF = 32B (Q1+Q2) + 25B (Q3) = 57B -> annualized * 4/3 = 76B (NOT 25B * 4 = 100B!)
    assert.equal(ttm.operating_cash_flow, 76_000_000_000);
  });

  it('scales un-restated pre-split share counts by 10x without double-scaling restated periods, and reconciles dual-class shares', () => {
    const fyPreSplitUnrestated = {
      period: 'FY2023',
      periodType: 'FY',
      fiscalYear: 2023,
      fiscalQuarter: null,
      endDate: '2023-01-29',
      diluted_shares: 2_460_000_000, // Pre 10-for-1 split
      eps_diluted: 1.74,
      net_income: 4_280_000_000,
    };
    const fyPostSplitRestated = {
      period: 'FY2025',
      periodType: 'FY',
      fiscalYear: 2025,
      fiscalQuarter: null,
      endDate: '2025-01-26',
      diluted_shares: 24_500_000_000, // Already restated post 10-for-1 split
      eps_diluted: 2.99,
      net_income: 73_255_000_000,
    };
    const ttm = {
      ...fyPostSplitRestated,
      period: 'TTM',
      periodType: 'TTM',
    };

    const norm = normalizeUsHistoryForSplitsAndShares({
      ttm,
      annualHistory: [fyPreSplitUnrestated, fyPostSplitRestated],
      quarterlyHistory: [],
      splits: [{ date: '2024-06-10', numerator: 10, denominator: 1, ratio: 10 }],
      priceUsd: 140,
      marketCapUsd: 140 * 24_500_000_000,
    });

    assert.equal(norm.annualHistory[0].diluted_shares, 24_600_000_000);
    assert.equal(norm.annualHistory[0].eps_diluted, 0.174);
    assert.equal(norm.annualHistory[1].diluted_shares, 24_500_000_000); // Untouched!

    // Dual-class reconciliation (e.g. Class A units vs Class B market price/mcap)
    const dualClass = normalizeUsHistoryForSplitsAndShares({
      ttm: { ...ttm, diluted_shares: 1_440_000 }, // Class A equivalent shares
      annualHistory: [],
      quarterlyHistory: [],
      splits: [],
      priceUsd: 500,
      marketCapUsd: 500 * 2_160_000_000, // 1:1500 Class B equivalent
    });
    assert.equal(dualClass.ttm.diluted_shares, 2_160_000_000);
  });
});
