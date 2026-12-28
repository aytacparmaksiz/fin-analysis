import type { UsFinancialPeriod } from './types.ts';

type NumericFieldKey =
  | 'revenue'
  | 'cost_of_revenue'
  | 'gross_profit'
  | 'operating_income'
  | 'pretax_income'
  | 'income_tax_expense'
  | 'net_income'
  | 'interest_expense'
  | 'depreciation_amortization'
  | 'diluted_shares'
  | 'eps_diluted'
  | 'operating_cash_flow'
  | 'capex'
  | 'sbc'
  | 'dividends_paid'
  | 'share_repurchases'
  | 'share_issuance'
  | 'working_capital_change'
  | 'cash_and_equivalents'
  | 'short_term_investments'
  | 'short_term_debt'
  | 'long_term_debt'
  | 'total_debt'
  | 'total_assets'
  | 'total_liabilities'
  | 'total_equity'
  | 'goodwill'
  | 'intangible_assets'
  | 'current_assets'
  | 'current_liabilities'
  | 'retained_earnings';

interface TagMapping {
  field: NumericFieldKey;
  kind: 'flow' | 'instant';
  tags: string[];
  unit?: 'USD' | 'shares' | 'USD/shares';
}

export const US_GAAP_TAG_HIERARCHY: TagMapping[] = [
  // Income Statement (flow)
  {
    field: 'revenue',
    kind: 'flow',
    tags: [
      'RevenueFromContractWithCustomerExcludingAssessedTax',
      'Revenues',
      'SalesRevenueNet',
      'RevenueFromContractWithCustomerIncludingAssessedTax',
      'SalesRevenueGoodsNet',
      'InterestAndDividendIncomeOperating',
      'TotalRevenuesAndOtherIncome',
    ],
  },
  {
    field: 'cost_of_revenue',
    kind: 'flow',
    tags: ['CostOfGoodsAndServicesSold', 'CostOfRevenue', 'CostOfGoodsSold', 'CostOfServices'],
  },
  {
    field: 'gross_profit',
    kind: 'flow',
    tags: ['GrossProfit'],
  },
  {
    field: 'operating_income',
    kind: 'flow',
    tags: ['OperatingIncomeLoss'],
  },
  {
    field: 'pretax_income',
    kind: 'flow',
    tags: [
      'IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest',
      'IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments',
      'IncomeLossFromContinuingOperationsBeforeIncomeTaxesDomestic',
    ],
  },
  {
    field: 'income_tax_expense',
    kind: 'flow',
    tags: ['IncomeTaxExpenseBenefit'],
  },
  {
    field: 'net_income',
    kind: 'flow',
    tags: ['NetIncomeLoss', 'ProfitLoss', 'NetIncomeLossAvailableToCommonStockholdersBasic'],
  },
  {
    field: 'interest_expense',
    kind: 'flow',
    tags: ['InterestExpense', 'InterestExpenseDebt', 'InterestAndDebtExpense'],
  },
  {
    field: 'depreciation_amortization',
    kind: 'flow',
    tags: [
      'DepreciationDepletionAndAmortization',
      'DepreciationAndAmortization',
      'Depreciation',
      'AmortizationOfIntangibleAssets',
    ],
  },
  {
    field: 'diluted_shares',
    kind: 'flow',
    unit: 'shares',
    tags: [
      'WeightedAverageNumberOfDilutedSharesOutstanding',
      'WeightedAverageNumberOfSharesOutstandingBasic',
      'CommonStockSharesOutstanding',
    ],
  },
  {
    field: 'eps_diluted',
    kind: 'flow',
    unit: 'USD/shares',
    tags: ['EarningsPerShareDiluted', 'EarningsPerShareBasic'],
  },
  // Cash Flow (flow)
  {
    field: 'operating_cash_flow',
    kind: 'flow',
    tags: [
      'NetCashProvidedByUsedInOperatingActivities',
      'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations',
    ],
  },
  {
    field: 'capex',
    kind: 'flow',
    tags: [
      'PaymentsToAcquirePropertyPlantAndEquipment',
      'PaymentsToAcquireProductiveAssets',
      'PaymentsToAcquirePropertyPlantAndEquipmentAndIntangibleAssets',
      'CapitalExpendituresIncurredButNotYetPaid',
    ],
  },
  {
    field: 'sbc',
    kind: 'flow',
    tags: [
      'ShareBasedCompensation',
      'AllocatedShareBasedCompensationExpense',
      'EmployeeBenefitsAndShareBasedCompensation',
    ],
  },
  {
    field: 'dividends_paid',
    kind: 'flow',
    tags: [
      'PaymentsOfDividendsCommonStock',
      'PaymentsOfDividends',
      'PaymentsOfOrdinaryDividends',
    ],
  },
  {
    field: 'share_repurchases',
    kind: 'flow',
    tags: [
      'PaymentsForRepurchaseOfCommonStock',
      'PaymentsForRepurchaseOfEquity',
      'StockRepurchasedDuringPeriodValue',
    ],
  },
  {
    field: 'share_issuance',
    kind: 'flow',
    tags: [
      'ProceedsFromIssuanceOfCommonStock',
      'ProceedsFromStockOptionsExercised',
    ],
  },
  {
    field: 'working_capital_change',
    kind: 'flow',
    tags: ['IncreaseDecreaseInOperatingCapital'],
  },
  // Balance Sheet (instant)
  {
    field: 'cash_and_equivalents',
    kind: 'instant',
    tags: [
      'CashAndCashEquivalentsAtCarryingValue',
      'CashCashEquivalentsAndShortTermInvestments',
      'Cash',
    ],
  },
  {
    field: 'short_term_investments',
    kind: 'instant',
    tags: [
      'ShortTermInvestments',
      'MarketableSecuritiesCurrent',
      'AvailableForSaleSecuritiesDebtSecuritiesCurrent',
    ],
  },
  {
    field: 'short_term_debt',
    kind: 'instant',
    tags: ['ShortTermBorrowings', 'DebtCurrent', 'LongTermDebtCurrent'],
  },
  {
    field: 'long_term_debt',
    kind: 'instant',
    tags: ['LongTermDebtNoncurrent', 'LongTermDebt', 'LongTermDebtAndCapitalLeaseObligations'],
  },
  {
    field: 'total_debt',
    kind: 'instant',
    tags: ['DebtAndCapitalLeaseObligations', 'LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities'],
  },
  {
    field: 'total_assets',
    kind: 'instant',
    tags: ['Assets'],
  },
  {
    field: 'total_liabilities',
    kind: 'instant',
    tags: ['Liabilities'],
  },
  {
    field: 'total_equity',
    kind: 'instant',
    tags: [
      'StockholdersEquity',
      'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest',
    ],
  },
  {
    field: 'goodwill',
    kind: 'instant',
    tags: ['Goodwill'],
  },
  {
    field: 'intangible_assets',
    kind: 'instant',
    tags: ['IntangibleAssetsNetExcludingGoodwill', 'FiniteLivedIntangibleAssetsNet'],
  },
  {
    field: 'current_assets',
    kind: 'instant',
    tags: ['AssetsCurrent'],
  },
  {
    field: 'current_liabilities',
    kind: 'instant',
    tags: ['LiabilitiesCurrent'],
  },
  {
    field: 'retained_earnings',
    kind: 'instant',
    tags: ['RetainedEarningsAccumulatedDeficit'],
  },
];

interface SecFactRecord {
  start?: string;
  end: string;
  val: number;
  accn?: string;
  fy?: number;
  fp?: string; // FY, Q1, Q2, Q3, Q4
  form?: string; // 10-K, 10-Q
  filed?: string;
  frame?: string;
}

function diffDays(startStr?: string, endStr?: string): number | null {
  if (!startStr || !endStr) return null;
  const s = Date.parse(startStr);
  const e = Date.parse(endStr);
  if (Number.isNaN(s) || Number.isNaN(e)) return null;
  return Math.round((e - s) / (1000 * 60 * 60 * 24));
}

function classifyFlowDuration(days: number | null): 'Q' | '6M' | '9M' | 'FY' | null {
  if (days === null) return null;
  if (days >= 70 && days <= 115) return 'Q';
  if (days >= 155 && days <= 205) return '6M';
  if (days >= 245 && days <= 295) return '9M';
  if (days >= 335 && days <= 395) return 'FY';
  return null;
}

function getFactBucket(companyFacts: any, tag: string, unit: 'USD' | 'shares' | 'USD/shares'): SecFactRecord[] {
  const usGaap = companyFacts?.facts?.['us-gaap']?.[tag]?.units?.[unit];
  if (Array.isArray(usGaap) && usGaap.length > 0) return usGaap;
  const ifrs = companyFacts?.facts?.['ifrs-full']?.[tag]?.units?.[unit];
  if (Array.isArray(ifrs) && ifrs.length > 0) return ifrs;
  const dei = companyFacts?.facts?.['dei']?.[tag]?.units?.[unit];
  if (Array.isArray(dei) && dei.length > 0) return dei;
  return [];
}

function createEmptyPeriod(
  period: string,
  periodType: 'FY' | 'Q' | 'TTM',
  fiscalYear: number,
  fiscalQuarter: number | null,
  endDate: string
): UsFinancialPeriod {
  return {
    period,
    periodType,
    fiscalYear,
    fiscalQuarter,
    endDate,
    revenue: null,
    cost_of_revenue: null,
    gross_profit: null,
    operating_income: null,
    pretax_income: null,
    income_tax_expense: null,
    net_income: null,
    interest_expense: null,
    depreciation_amortization: null,
    ebitda: null,
    diluted_shares: null,
    eps_diluted: null,
    operating_cash_flow: null,
    capex: null,
    sbc: null,
    fcf_gaap: null,
    fcf_sbc_adjusted: null,
    dividends_paid: null,
    share_repurchases: null,
    share_issuance: null,
    working_capital_change: null,
    cash_and_equivalents: null,
    short_term_investments: null,
    short_term_debt: null,
    long_term_debt: null,
    total_debt: null,
    total_assets: null,
    total_liabilities: null,
    total_equity: null,
    goodwill: null,
    intangible_assets: null,
    tangible_book_value: null,
    current_assets: null,
    current_liabilities: null,
    retained_earnings: null,
    ffo: null,
    affo: null,
  };
}

function finalizeDerivedMetrics(p: UsFinancialPeriod): UsFinancialPeriod {
  const copy = { ...p };
  if (copy.gross_profit === null && copy.revenue !== null && copy.cost_of_revenue !== null) {
    copy.gross_profit = copy.revenue - copy.cost_of_revenue;
  }
  if (copy.ebitda === null && copy.operating_income !== null) {
    copy.ebitda = copy.operating_income + (copy.depreciation_amortization ?? 0);
  }
  if (copy.capex !== null && copy.capex < 0) {
    copy.capex = Math.abs(copy.capex);
  }
  if (copy.dividends_paid !== null && copy.dividends_paid < 0) {
    copy.dividends_paid = Math.abs(copy.dividends_paid);
  }
  if (copy.share_repurchases !== null && copy.share_repurchases < 0) {
    copy.share_repurchases = Math.abs(copy.share_repurchases);
  }
  if (copy.operating_cash_flow !== null) {
    const capex = copy.capex ?? 0;
    const sbc = copy.sbc ?? 0;
    copy.fcf_gaap = copy.operating_cash_flow - capex;
    copy.fcf_sbc_adjusted = copy.operating_cash_flow - capex - sbc;
  }
  if (copy.total_debt === null && (copy.short_term_debt !== null || copy.long_term_debt !== null)) {
    copy.total_debt = (copy.short_term_debt ?? 0) + (copy.long_term_debt ?? 0);
  }
  if (copy.total_equity !== null) {
    copy.tangible_book_value =
      copy.total_equity - (copy.goodwill ?? 0) - (copy.intangible_assets ?? 0);
  }
  if (copy.net_income !== null && copy.depreciation_amortization !== null) {
    copy.ffo = copy.net_income + copy.depreciation_amortization;
    copy.affo = copy.ffo - (copy.capex !== null ? copy.capex * 0.35 : 0);
  }
  return copy;
}

const FLOW_FIELDS: NumericFieldKey[] = [
  'revenue',
  'cost_of_revenue',
  'gross_profit',
  'operating_income',
  'pretax_income',
  'income_tax_expense',
  'net_income',
  'interest_expense',
  'depreciation_amortization',
  'operating_cash_flow',
  'capex',
  'sbc',
  'dividends_paid',
  'share_repurchases',
  'share_issuance',
  'working_capital_change',
];

const INSTANT_FIELDS: NumericFieldKey[] = [
  'diluted_shares',
  'cash_and_equivalents',
  'short_term_investments',
  'short_term_debt',
  'long_term_debt',
  'total_debt',
  'total_assets',
  'total_liabilities',
  'total_equity',
  'goodwill',
  'intangible_assets',
  'current_assets',
  'current_liabilities',
  'retained_earnings',
];

/**
 * Extracts normalized annual (FY) and standalone quarterly (Q) US GAAP financial history
 * from SEC EDGAR CompanyFacts JSON, including derived Q4 from FY - (Q1+Q2+Q3).
 */
export function extractUsFinancialHistoryFromCompanyFacts(companyFacts: any): {
  annualHistory: UsFinancialPeriod[];
  quarterlyHistory: UsFinancialPeriod[];
} {
  // Collect best records per (field, endDate, durationType)
  type FactSlot = { val: number; filed: string; fy: number; fp: string; form: string };
  const flowStore = new Map<string, FactSlot>();
  const instantStore = new Map<string, FactSlot>();

  const fyEndDates = new Map<number, string>(); // fy -> endDate
  const qEndDates = new Map<string, { fy: number; q: number; endDate: string }>(); // `${fy}-Q${q}`

  for (const mapping of US_GAAP_TAG_HIERARCHY) {
    const unit = mapping.unit || 'USD';
    for (const tag of mapping.tags) {
      const records = getFactBucket(companyFacts, tag, unit);
      for (const rec of records) {
        if (typeof rec.val !== 'number' || !Number.isFinite(rec.val) || !rec.end) continue;
        const form = String(rec.form || '');
        if (form && !['10-K', '10-Q', '10-K/A', '10-Q/A', '20-F'].includes(form)) continue;
        const filed = String(rec.filed || '0000-00-00');
        const fp = String(rec.fp || '');
        const fy = Number(rec.fy || rec.end.slice(0, 4));
        if (!Number.isFinite(fy)) continue;

        if (mapping.kind === 'flow') {
          const days = diffDays(rec.start, rec.end);
          const dur = classifyFlowDuration(days);
          if (!dur) continue;

          if (dur === 'FY' && (fp === 'FY' || form.startsWith('10-K') || form === '20-F')) {
            const existingDate = fyEndDates.get(fy);
            if (!existingDate || rec.end > existingDate) {
              fyEndDates.set(fy, rec.end);
            }
          }
          if (dur === 'Q' && (fp === 'Q1' || fp === 'Q2' || fp === 'Q3' || fp === 'Q4')) {
            const qNum = Number(fp.slice(1));
            const qKey = `${fy}-Q${qNum}`;
            if (!qEndDates.has(qKey)) {
              qEndDates.set(qKey, { fy, q: qNum, endDate: rec.end });
            }
          }

          const key = `${mapping.field}::${rec.end}::${dur}`;
          const prev = flowStore.get(key);
          // Prefer earlier tag in hierarchy unless same tag has newer filing
          if (!prev) {
            flowStore.set(key, { val: rec.val, filed, fy, fp, form });
          }
        } else {
          const key = `${mapping.field}::${rec.end}`;
          const prev = instantStore.get(key);
          if (!prev) {
            instantStore.set(key, { val: rec.val, filed, fy, fp, form });
          }
        }
      }
      // If we already populated data for this field from a higher-priority tag, keep going only to fill missing dates
    }
  }

  // Build Annual Periods (latest 6 years)
  const sortedFys = Array.from(fyEndDates.entries())
    .sort((a, b) => b[0] - a[0])
    .slice(0, 6)
    .reverse();

  const annualHistory: UsFinancialPeriod[] = sortedFys.map(([fy, endDate]) => {
    const p = createEmptyPeriod(`FY${fy}`, 'FY', fy, null, endDate);
    for (const m of US_GAAP_TAG_HIERARCHY) {
      if (m.kind === 'flow') {
        const slot = flowStore.get(`${m.field}::${endDate}::FY`);
        if (slot) (p as any)[m.field] = slot.val;
      } else {
        const slot = instantStore.get(`${m.field}::${endDate}`);
        if (slot) (p as any)[m.field] = slot.val;
      }
    }
    return finalizeDerivedMetrics(p);
  });

  // Build Quarterly Periods (standalone Q1-Q3 + standalone or derived Q4)
  const quarterlyMap = new Map<string, UsFinancialPeriod>();
  for (const [qKey, meta] of qEndDates.entries()) {
    const p = createEmptyPeriod(`${meta.fy}Q${meta.q}`, 'Q', meta.fy, meta.q, meta.endDate);
    for (const m of US_GAAP_TAG_HIERARCHY) {
      if (m.kind === 'flow') {
        const slot = flowStore.get(`${m.field}::${meta.endDate}::Q`);
        if (slot) (p as any)[m.field] = slot.val;
      } else {
        const slot = instantStore.get(`${m.field}::${meta.endDate}`);
        if (slot) (p as any)[m.field] = slot.val;
      }
    }
    quarterlyMap.set(qKey, finalizeDerivedMetrics(p));
  }

  // Derive standalone Q4 from FY - (Q1 + Q2 + Q3) when missing
  for (const fyPeriod of annualHistory) {
    const fy = fyPeriod.fiscalYear;
    const q4Key = `${fy}-Q4`;
    const q1 = quarterlyMap.get(`${fy}-Q1`);
    const q2 = quarterlyMap.get(`${fy}-Q2`);
    const q3 = quarterlyMap.get(`${fy}-Q3`);
    if (q1 && q2 && q3) {
      const existingQ4 = quarterlyMap.get(q4Key);
      const q4 = existingQ4
        ? { ...existingQ4 }
        : createEmptyPeriod(`${fy}Q4`, 'Q', fy, 4, fyPeriod.endDate);
      let derivedAny = false;

      for (const f of FLOW_FIELDS) {
        if (q4[f] === null && fyPeriod[f] !== null && q1[f] !== null && q2[f] !== null && q3[f] !== null) {
          q4[f] = (fyPeriod[f] as number) - ((q1[f] as number) + (q2[f] as number) + (q3[f] as number));
          derivedAny = true;
        }
      }
      for (const f of INSTANT_FIELDS) {
        if (q4[f] === null && fyPeriod[f] !== null) {
          q4[f] = fyPeriod[f];
        }
      }
      if (q4.diluted_shares === null && fyPeriod.diluted_shares !== null) {
        q4.diluted_shares = fyPeriod.diluted_shares;
      }
      if (!existingQ4 && derivedAny) {
        q4.isDerivedQ4 = true;
      }
      if (existingQ4 || derivedAny) {
        quarterlyMap.set(q4Key, finalizeDerivedMetrics(q4));
      }
    }
  }

  const quarterlyHistory = Array.from(quarterlyMap.values())
    .sort((a, b) => a.endDate.localeCompare(b.endDate))
    .slice(-10);

  return { annualHistory, quarterlyHistory };
}

/**
 * Computes True TTM (Trailing Twelve Months) from the latest 4 standalone quarters
 * (with fallback to latest FY if fewer than 4 consecutive quarters are available).
 */
export function computeUsTtmFromHistory(
  annualHistory: UsFinancialPeriod[],
  quarterlyHistory: UsFinancialPeriod[]
): UsFinancialPeriod {
  const validQuarters = quarterlyHistory.filter((q) => q.revenue !== null || q.net_income !== null);
  const latestAnnual = annualHistory.length > 0 ? annualHistory[annualHistory.length - 1] : null;

  if (validQuarters.length >= 4) {
    const last4 = validQuarters.slice(-4);
    const latestQ = last4[last4.length - 1];
    // Verify 4 quarters are roughly within ~13 months span
    const spanDays = diffDays(last4[0].endDate, latestQ.endDate);
    if (spanDays !== null && spanDays <= 330) {
      const ttm = createEmptyPeriod('TTM', 'TTM', latestQ.fiscalYear, latestQ.fiscalQuarter, latestQ.endDate);
      for (const f of FLOW_FIELDS) {
        const vals = last4.map((q) => q[f]).filter((v): v is number => v !== null);
        if (vals.length === 4) {
          (ttm as any)[f] = vals.reduce((acc, v) => acc + v, 0);
        } else if (latestAnnual && latestAnnual[f] !== null) {
          (ttm as any)[f] = latestAnnual[f];
        }
      }
      for (const f of INSTANT_FIELDS) {
        (ttm as any)[f] = latestQ[f] ?? latestAnnual?.[f] ?? null;
      }
      if (ttm.diluted_shares === null) {
        ttm.diluted_shares = latestQ.diluted_shares ?? latestAnnual?.diluted_shares ?? null;
      }
      return finalizeDerivedMetrics(ttm);
    }
  }

  if (latestAnnual) {
    return finalizeDerivedMetrics({
      ...latestAnnual,
      period: 'TTM',
      periodType: 'TTM',
    });
  }

  return createEmptyPeriod('TTM', 'TTM', new Date().getFullYear(), null, new Date().toISOString().slice(0, 10));
}
