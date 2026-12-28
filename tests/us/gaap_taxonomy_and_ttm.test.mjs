import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractUsFinancialHistoryFromCompanyFacts,
  computeUsTtmFromHistory,
} from '../../lib/us/gaap-taxonomy.ts';

function buildFixtureCompanyFacts() {
  return {
    facts: {
      'us-gaap': {
        Revenues: {
          units: {
            USD: [
              // FY2025 (Apple-like Sep fiscal year end)
              { start: '2024-09-29', end: '2025-09-27', val: 400_000_000_000, fy: 2025, fp: 'FY', form: '10-K' },
              // Q1, Q2, Q3 2025 (Q4 intentionally omitted to test derivation)
              { start: '2024-09-29', end: '2024-12-28', val: 120_000_000_000, fy: 2025, fp: 'Q1', form: '10-Q' },
              { start: '2024-12-29', end: '2025-03-29', val: 90_000_000_000, fy: 2025, fp: 'Q2', form: '10-Q' },
              { start: '2025-03-30', end: '2025-06-28', val: 85_000_000_000, fy: 2025, fp: 'Q3', form: '10-Q' },
              // Q1 2026
              { start: '2025-09-28', end: '2025-12-27', val: 130_000_000_000, fy: 2026, fp: 'Q1', form: '10-Q' },
            ],
          },
        },
        NetIncomeLoss: {
          units: {
            USD: [
              { start: '2024-09-29', end: '2025-09-27', val: 100_000_000_000, fy: 2025, fp: 'FY', form: '10-K' },
              { start: '2024-09-29', end: '2024-12-28', val: 34_000_000_000, fy: 2025, fp: 'Q1', form: '10-Q' },
              { start: '2024-12-29', end: '2025-03-29', val: 23_000_000_000, fy: 2025, fp: 'Q2', form: '10-Q' },
              { start: '2025-03-30', end: '2025-06-28', val: 21_000_000_000, fy: 2025, fp: 'Q3', form: '10-Q' },
              { start: '2025-09-28', end: '2025-12-27', val: 36_000_000_000, fy: 2026, fp: 'Q1', form: '10-Q' },
            ],
          },
        },
        ShareBasedCompensation: {
          units: {
            USD: [
              { start: '2024-09-29', end: '2025-09-27', val: 12_000_000_000, fy: 2025, fp: 'FY', form: '10-K' },
              { start: '2024-09-29', end: '2024-12-28', val: 3_000_000_000, fy: 2025, fp: 'Q1', form: '10-Q' },
              { start: '2024-12-29', end: '2025-03-29', val: 3_000_000_000, fy: 2025, fp: 'Q2', form: '10-Q' },
              { start: '2025-03-30', end: '2025-06-28', val: 3_000_000_000, fy: 2025, fp: 'Q3', form: '10-Q' },
              { start: '2025-09-28', end: '2025-12-27', val: 3_200_000_000, fy: 2026, fp: 'Q1', form: '10-Q' },
            ],
          },
        },
        NetCashProvidedByUsedInOperatingActivities: {
          units: {
            USD: [
              { start: '2024-09-29', end: '2025-09-27', val: 115_000_000_000, fy: 2025, fp: 'FY', form: '10-K' },
              { start: '2024-09-29', end: '2024-12-28', val: 38_000_000_000, fy: 2025, fp: 'Q1', form: '10-Q' },
              { start: '2024-12-29', end: '2025-03-29', val: 25_000_000_000, fy: 2025, fp: 'Q2', form: '10-Q' },
              { start: '2025-03-30', end: '2025-06-28', val: 24_000_000_000, fy: 2025, fp: 'Q3', form: '10-Q' },
              { start: '2025-09-28', end: '2025-12-27', val: 40_000_000_000, fy: 2026, fp: 'Q1', form: '10-Q' },
            ],
          },
        },
        PaymentsToAcquirePropertyPlantAndEquipment: {
          units: {
            USD: [
              { start: '2024-09-29', end: '2025-09-27', val: 10_000_000_000, fy: 2025, fp: 'FY', form: '10-K' },
              { start: '2024-09-29', end: '2024-12-28', val: 2_500_000_000, fy: 2025, fp: 'Q1', form: '10-Q' },
              { start: '2024-12-29', end: '2025-03-29', val: 2_500_000_000, fy: 2025, fp: 'Q2', form: '10-Q' },
              { start: '2025-03-30', end: '2025-06-28', val: 2_500_000_000, fy: 2025, fp: 'Q3', form: '10-Q' },
              { start: '2025-09-28', end: '2025-12-27', val: 2_700_000_000, fy: 2026, fp: 'Q1', form: '10-Q' },
            ],
          },
        },
      },
    },
  };
}

describe('US GAAP Taxonomy & Q4/TTM Engine', () => {
  it('derives standalone Q4 from FY - (Q1+Q2+Q3) and computes accurate TTM', () => {
    const facts = buildFixtureCompanyFacts();
    const { annualHistory, quarterlyHistory } = extractUsFinancialHistoryFromCompanyFacts(facts);

    assert.equal(annualHistory.length, 1);
    assert.equal(annualHistory[0].period, 'FY2025');
    assert.equal(annualHistory[0].fcf_gaap, 105_000_000_000);
    assert.equal(annualHistory[0].fcf_sbc_adjusted, 93_000_000_000);

    const q4 = quarterlyHistory.find((q) => q.period === '2025Q4');
    assert.ok(q4, 'Standalone 2025Q4 should be derived');
    assert.equal(q4.isDerivedQ4, true);
    assert.equal(q4.revenue, 105_000_000_000); // 400B - (120B+90B+85B)
    assert.equal(q4.net_income, 22_000_000_000); // 100B - (34B+23B+21B)

    const ttm = computeUsTtmFromHistory(annualHistory, quarterlyHistory);
    assert.equal(ttm.period, 'TTM');
    // TTM = 2025Q2(90B) + 2025Q3(85B) + 2025Q4(105B) + 2026Q1(130B) = 410B
    assert.equal(ttm.revenue, 410_000_000_000);
    assert.equal(ttm.sbc, 12_200_000_000);
  });
});
