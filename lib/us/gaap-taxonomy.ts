import type { UsFinancialPeriod, UsStockSplitEvent } from './types.ts';

type NumericFieldKey =
  | 'revenue'
  | 'cost_of_revenue'
  | 'gross_profit'
  | 'rd_expense'
  | 'sga_expense'
  | 'operating_income'
  | 'pretax_income'
  | 'income_tax_expense'
  | 'net_income'
  | 'interest_expense'
  | 'depreciation_amortization'
  | 'diluted_shares'
  | 'common_shares_ending'
  | 'eps_diluted'
  | 'operating_cash_flow'
  | 'investing_cash_flow'
  | 'financing_cash_flow'
  | 'capex'
  | 'sbc'
  | 'dividends_paid'
  | 'share_repurchases'
  | 'share_issuance'
  | 'working_capital_change'
  | 'cash_and_equivalents'
  | 'cash_and_st_combined'
  | 'afs_debt_total'
  | 'short_term_investments'
  | 'long_term_investments'
  | 'accounts_receivable'
  | 'inventory'
  | 'ppe_net'
  | 'accounts_payable'
  | 'deferred_revenue'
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
      'Revenue',
      'RevenueFromContractsWithCustomers',
      'SalesRevenueNet',
      'RevenuesNetOfInterestExpense',
      'RevenueFromContractWithCustomerIncludingAssessedTax',
      'SalesRevenueGoodsNet',
      'RegulatedAndUnregulatedOperatingRevenue',
      'ElectricUtilityRevenue',
      'RealEstateRevenueNet',
      'OperatingLeaseLeaseIncome',
      'PremiumsEarnedNet',
      'InterestAndDividendIncomeOperating',
      'TotalRevenuesAndOtherIncome',
    ],
  },
  {
    field: 'cost_of_revenue',
    kind: 'flow',
    tags: [
      'CostOfGoodsAndServicesSold',
      'CostOfRevenue',
      'CostOfGoodsSold',
      'CostOfSales',
      'CostOfServices',
      'BenefitsLossesAndExpenses',
    ],
  },
  {
    field: 'gross_profit',
    kind: 'flow',
    tags: ['GrossProfit'],
  },
  {
    field: 'rd_expense',
    kind: 'flow',
    tags: ['ResearchAndDevelopmentExpense', 'ResearchAndDevelopmentExpenseExcludingAcquiredInProcessCost'],
  },
  {
    field: 'sga_expense',
    kind: 'flow',
    tags: [
      'SellingGeneralAndAdministrativeExpense',
      'GeneralAndAdministrativeExpense',
      'SellingAndMarketingExpense',
      'SalesAndMarketingExpense',
      'AdministrativeExpense',
      'DistributionCosts',
      'NoninterestExpense',
    ],
  },
  {
    field: 'operating_income',
    kind: 'flow',
    tags: ['OperatingIncomeLoss', 'ProfitLossFromOperatingActivities'],
  },
  {
    field: 'pretax_income',
    kind: 'flow',
    tags: [
      'IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest',
      'IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments',
      'ProfitLossBeforeTax',
      'IncomeLossFromContinuingOperationsBeforeIncomeTaxesDomestic',
    ],
  },
  {
    field: 'income_tax_expense',
    kind: 'flow',
    tags: ['IncomeTaxExpenseBenefit', 'IncomeTaxExpenseContinuingOperations'],
  },
  {
    field: 'net_income',
    kind: 'flow',
    tags: [
      'NetIncomeLoss',
      'NetIncomeLossAvailableToCommonStockholdersBasic',
      'NetIncomeLossAvailableToCommonStockholdersDiluted',
      'ProfitLossAttributableToOwnersOfParent',
      'ProfitLoss',
    ],
  },
  {
    field: 'interest_expense',
    kind: 'flow',
    tags: [
      'InterestExpenseNonoperating',
      'InterestExpense',
      'InterestExpenseDebt',
      'InterestAndDebtExpense',
      'FinanceCosts',
    ],
  },
  {
    field: 'depreciation_amortization',
    kind: 'flow',
    tags: [
      'DepreciationDepletionAndAmortization',
      'DepreciationAndAmortization',
      'DepreciationAmortizationAndAccretionNet',
      'AdjustmentsForDepreciationAndAmortisationExpense',
      'DepreciationAndAmortisationExpense',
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
      'AdjustedWeightedAverageShares',
      'WeightedAverageShares',
    ],
  },
  {
    field: 'common_shares_ending',
    kind: 'instant',
    unit: 'shares',
    tags: [
      'CommonStockSharesOutstanding',
      'EntityCommonStockSharesOutstanding',
      'NumberOfSharesIssued',
    ],
  },
  {
    field: 'eps_diluted',
    kind: 'flow',
    unit: 'USD/shares',
    tags: [
      'EarningsPerShareDiluted',
      'EarningsPerShareBasic',
      'DilutedEarningsLossPerShare',
      'BasicEarningsLossPerShare',
    ],
  },
  // Cash Flow (flow)
  {
    field: 'operating_cash_flow',
    kind: 'flow',
    tags: [
      'NetCashProvidedByUsedInOperatingActivities',
      'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations',
      'CashFlowsFromUsedInOperatingActivities',
    ],
  },
  {
    field: 'investing_cash_flow',
    kind: 'flow',
    tags: [
      'NetCashProvidedByUsedInInvestingActivities',
      'NetCashProvidedByUsedInInvestingActivitiesContinuingOperations',
      'CashFlowsFromUsedInInvestingActivities',
    ],
  },
  {
    field: 'financing_cash_flow',
    kind: 'flow',
    tags: [
      'NetCashProvidedByUsedInFinancingActivities',
      'NetCashProvidedByUsedInFinancingActivitiesContinuingOperations',
      'CashFlowsFromUsedInFinancingActivities',
    ],
  },
  {
    field: 'capex',
    kind: 'flow',
    tags: [
      'PaymentsToAcquirePropertyPlantAndEquipment',
      'PaymentsToAcquireProductiveAssets',
      'PaymentsToAcquirePropertyPlantAndEquipmentAndIntangibleAssets',
      'PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities',
      'PaymentsToAcquireRealEstate',
    ],
  },
  {
    field: 'sbc',
    kind: 'flow',
    tags: [
      'ShareBasedCompensation',
      'AllocatedShareBasedCompensationExpense',
      'EmployeeBenefitsAndShareBasedCompensation',
      'AdjustmentsToAdditionalPaidInCapitalSharebasedCompensationRequisiteServicePeriodRecognitionValue',
      'AdjustmentsForSharebasedPayments',
      'SharebasedPayments',
    ],
  },
  {
    field: 'dividends_paid',
    kind: 'flow',
    tags: [
      'PaymentsOfDividendsCommonStock',
      'PaymentsOfDividends',
      'PaymentsOfOrdinaryDividends',
      'DividendsPaidClassifiedAsFinancingActivities',
    ],
  },
  {
    field: 'share_repurchases',
    kind: 'flow',
    tags: [
      'PaymentsForRepurchaseOfCommonStock',
      'PaymentsForRepurchaseOfEquity',
      'StockRepurchasedDuringPeriodValue',
      'PaymentsToAcquireOrRedeemEntitysShares',
    ],
  },
  {
    field: 'share_issuance',
    kind: 'flow',
    tags: [
      'ProceedsFromIssuanceOfCommonStock',
      'ProceedsFromStockOptionsExercised',
      'ProceedsFromIssuingShares',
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
      'CashAndCashEquivalents',
      'CashAndDueFromBanks',
      'Cash',
      'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents',
    ],
  },
  {
    field: 'cash_and_st_combined',
    kind: 'instant',
    tags: ['CashCashEquivalentsAndShortTermInvestments'],
  },
  {
    field: 'afs_debt_total',
    kind: 'instant',
    tags: ['AvailableForSaleSecuritiesDebtSecurities'],
  },
  {
    field: 'short_term_investments',
    kind: 'instant',
    tags: [
      'MarketableSecuritiesCurrent',
      'ShortTermInvestments',
      'AvailableForSaleSecuritiesDebtSecuritiesCurrent',
      'AvailableForSaleSecuritiesDebtMaturitiesWithinOneYearFairValue',
      'AvailableForSaleSecuritiesDebtMaturitiesNextRollingTwelveMonthsFairValue',
      'DebtSecuritiesCurrent',
      'OtherCurrentFinancialAssets',
      'CurrentFinancialAssets',
    ],
  },
  {
    field: 'long_term_investments',
    kind: 'instant',
    tags: [
      'MarketableSecuritiesNoncurrent',
      'AvailableForSaleSecuritiesDebtSecuritiesNoncurrent',
      'AvailableForSaleSecuritiesDebtMaturitiesAfterOneThroughFiveYearsFairValue',
      'LongTermInvestments',
      'DebtSecuritiesNoncurrent',
    ],
  },
  {
    field: 'accounts_receivable',
    kind: 'instant',
    tags: ['AccountsReceivableNetCurrent', 'ReceivablesNetCurrent', 'TradeAndOtherCurrentReceivables'],
  },
  {
    field: 'inventory',
    kind: 'instant',
    tags: ['InventoryNet', 'Inventories'],
  },
  {
    field: 'ppe_net',
    kind: 'instant',
    tags: ['PropertyPlantAndEquipmentNet', 'PropertyPlantAndEquipment', 'RealEstateInvestmentPropertyNet'],
  },
  {
    field: 'accounts_payable',
    kind: 'instant',
    tags: ['AccountsPayableCurrent', 'AccountsPayableAndAccruedLiabilitiesCurrent', 'TradeAndOtherCurrentPayables'],
  },
  {
    field: 'deferred_revenue',
    kind: 'instant',
    tags: ['ContractWithCustomerLiabilityCurrent', 'DeferredRevenueCurrent'],
  },
  {
    field: 'short_term_debt',
    kind: 'instant',
    tags: [
      'DebtCurrent',
      'LongTermDebtCurrent',
      'NotesPayableCurrent',
      'ShortTermBorrowings',
      'CommercialPaper',
      'CurrentBorrowings',
      'ShorttermBorrowings',
    ],
  },
  {
    field: 'long_term_debt',
    kind: 'instant',
    tags: [
      'LongTermDebtNoncurrent',
      'LongTermNotesAndLoans',
      'LongTermDebtAndCapitalLeaseObligations',
      'LongTermDebt',
      'LongTermNotesPayable',
      'NotesPayable',
      'UnsecuredDebt',
      'SecuredDebt',
      'SeniorNotes',
      'NoncurrentBorrowings',
      'LongtermBorrowings',
    ],
  },
  {
    field: 'total_debt',
    kind: 'instant',
    tags: [
      'DebtAndCapitalLeaseObligations',
      'DebtLongtermAndShorttermCombinedAmount',
      'LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities',
      'Borrowings',
    ],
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
      'EquityAttributableToOwnersOfParent',
      'Equity',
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
    tags: ['IntangibleAssetsNetExcludingGoodwill', 'FiniteLivedIntangibleAssetsNet', 'IntangibleAssetsOtherThanGoodwill'],
  },
  {
    field: 'current_assets',
    kind: 'instant',
    tags: ['AssetsCurrent', 'CurrentAssets'],
  },
  {
    field: 'current_liabilities',
    kind: 'instant',
    tags: ['LiabilitiesCurrent', 'CurrentLiabilities'],
  },
  {
    field: 'retained_earnings',
    kind: 'instant',
    tags: ['RetainedEarningsAccumulatedDeficit', 'RetainedEarnings'],
  },
];

interface SecFactRecord {
  start?: string;
  end: string;
  val: number;
  accn?: string;
  fy?: number;
  fp?: string;
  form?: string;
  filed?: string;
  frame?: string;
}

type FlowDuration = 'Q' | '6M' | '9M' | 'FY';

function diffDays(startStr?: string, endStr?: string): number | null {
  if (!startStr || !endStr) return null;
  const s = Date.parse(startStr);
  const e = Date.parse(endStr);
  if (Number.isNaN(s) || Number.isNaN(e)) return null;
  return Math.round((e - s) / (1000 * 60 * 60 * 24));
}

function classifyFlowDuration(days: number | null): FlowDuration | null {
  if (days === null) return null;
  if (days >= 70 && days <= 115) return 'Q';
  if (days >= 155 && days <= 205) return '6M';
  if (days >= 245 && days <= 295) return '9M';
  if (days >= 335 && days <= 395) return 'FY';
  return null;
}

function inferFiscalYearFromEndDate(endDate: string): number {
  const yr = Number(endDate.slice(0, 4));
  const mo = Number(endDate.slice(5, 7));
  const dy = Number(endDate.slice(8, 10));
  if (!Number.isFinite(yr)) return new Date().getFullYear();
  // 52/53-week December fiscal year spilling into first week of January (e.g. Jan 1 - Jan 7)
  if (mo === 1 && dy <= 7) return yr - 1;
  return yr;
}

function getFactBucket(
  companyFacts: any,
  tag: string,
  unit: 'USD' | 'shares' | 'USD/shares',
  reportingCurrency = 'USD'
): SecFactRecord[] {
  const actualUnit =
    unit === 'USD'
      ? reportingCurrency
      : unit === 'USD/shares'
      ? `${reportingCurrency}/shares`
      : 'shares';
  const usGaap = companyFacts?.facts?.['us-gaap']?.[tag]?.units?.[actualUnit];
  if (Array.isArray(usGaap) && usGaap.length > 0) return usGaap;
  const dei = companyFacts?.facts?.['dei']?.[tag]?.units?.[actualUnit];
  if (Array.isArray(dei) && dei.length > 0) return dei;
  const ifrs = companyFacts?.facts?.['ifrs-full']?.[tag]?.units?.[actualUnit];
  if (Array.isArray(ifrs) && ifrs.length > 0) return ifrs;
  return [];
}

const CURRENCY_DETECTION_TAGS = [
  'RevenueFromContractWithCustomerExcludingAssessedTax',
  'Revenues',
  'Revenue',
  'RevenueFromContractsWithCustomers',
  'SalesRevenueNet',
  'NetIncomeLoss',
  'ProfitLossAttributableToOwnersOfParent',
  'ProfitLoss',
  'Assets',
];

/**
 * Detects the primary monetary reporting currency in SEC XBRL CompanyFacts (e.g. 'USD' for 10-K/10-Q,
 * or 'EUR' / 'DKK' / 'TWD' / 'GBP' / 'JPY' for NYSE/NASDAQ 20-F/40-F foreign private issuers),
 * along with any SEC convenience-translation implied FX rate when both USD and local currency exist.
 */
export function detectPrimaryReportingCurrency(companyFacts: any): {
  currency: string;
  impliedFxToUsd: number | null;
} {
  const endDatesByCcy = new Map<string, Set<string>>();
  let impliedFxToUsd: number | null = null;

  for (const ns of ['us-gaap', 'ifrs-full']) {
    const nsObj = companyFacts?.facts?.[ns];
    if (!nsObj || typeof nsObj !== 'object') continue;
    for (const tag of CURRENCY_DETECTION_TAGS) {
      const unitsObj = nsObj[tag]?.units;
      if (!unitsObj || typeof unitsObj !== 'object') continue;

      const usdMap = new Map<string, number>();
      if (Array.isArray(unitsObj.USD)) {
        for (const r of unitsObj.USD) {
          if (r?.end && typeof r.val === 'number' && Number.isFinite(r.val) && Math.abs(r.val) > 0) {
            usdMap.set(`${r.start || ''}::${r.end}`, r.val);
          }
        }
      }

      for (const [unitKey, arr] of Object.entries(unitsObj)) {
        if (!/^[A-Z]{3}$/.test(unitKey) || !Array.isArray(arr)) continue;
        let set = endDatesByCcy.get(unitKey);
        if (!set) {
          set = new Set<string>();
          endDatesByCcy.set(unitKey, set);
        }
        for (const r of arr as SecFactRecord[]) {
          if (r?.end && r.end >= '2020-01-01' && typeof r.val === 'number' && Number.isFinite(r.val)) {
            set.add(r.end);
            if (unitKey !== 'USD' && impliedFxToUsd === null && Math.abs(r.val) > 0) {
              const usdVal = usdMap.get(`${r.start || ''}::${r.end}`);
              if (usdVal && Math.abs(usdVal) > 0) {
                const ratio = usdVal / r.val;
                if (Number.isFinite(ratio) && ratio > 0.00001 && ratio < 100) {
                  impliedFxToUsd = ratio;
                }
              }
            }
          }
        }
      }
    }
  }

  const usdCount = endDatesByCcy.get('USD')?.size ?? 0;
  let bestCcy = 'USD';
  let bestCount = usdCount;

  for (const [ccy, set] of endDatesByCcy.entries()) {
    if (ccy === 'USD') continue;
    if ((usdCount === 0 && set.size > 0) || (set.size > bestCount && set.size >= Math.max(3, usdCount * 2.5))) {
      bestCcy = ccy;
      bestCount = set.size;
    }
  }

  return {
    currency: bestCcy,
    impliedFxToUsd: bestCcy === 'USD' ? 1 : impliedFxToUsd,
  };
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
    rd_expense: null,
    sga_expense: null,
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
    investing_cash_flow: null,
    financing_cash_flow: null,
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
    long_term_investments: null,
    total_cash_and_investments: null,
    accounts_receivable: null,
    inventory: null,
    ppe_net: null,
    accounts_payable: null,
    deferred_revenue: null,
    short_term_debt: null,
    long_term_debt: null,
    total_debt: null,
    net_debt: null,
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

export function finalizeDerivedMetrics(
  p: UsFinancialPeriod,
  cashAndStCombined: number | null = null,
  endingCommonShares: number | null = null,
  afsDebtTotal: number | null = null
): UsFinancialPeriod {
  const copy: UsFinancialPeriod = { ...p };

  if ((copy.diluted_shares === null || copy.diluted_shares <= 0) && endingCommonShares && endingCommonShares > 0) {
    copy.diluted_shares = endingCommonShares;
  }

  // Reconcile pure cash vs combined cash+short_term_investments without double counting
  if (copy.cash_and_equivalents === null && cashAndStCombined !== null) {
    if (copy.short_term_investments !== null && cashAndStCombined >= copy.short_term_investments) {
      copy.cash_and_equivalents = cashAndStCombined - copy.short_term_investments;
    } else {
      copy.cash_and_equivalents = cashAndStCombined;
      copy.short_term_investments = 0;
    }
  } else if (
    copy.cash_and_equivalents !== null &&
    copy.short_term_investments === null &&
    cashAndStCombined !== null &&
    cashAndStCombined > copy.cash_and_equivalents
  ) {
    copy.short_term_investments = cashAndStCombined - copy.cash_and_equivalents;
  }

  // Reconcile total AFS debt securities if current/noncurrent split was omitted
  if (afsDebtTotal !== null && afsDebtTotal > 0) {
    const existingInv = (copy.short_term_investments ?? 0) + (copy.long_term_investments ?? 0);
    if (existingInv === 0) {
      copy.short_term_investments = afsDebtTotal;
    } else if (copy.long_term_investments === null && afsDebtTotal > (copy.short_term_investments ?? 0) * 1.02) {
      copy.long_term_investments = afsDebtTotal - (copy.short_term_investments ?? 0);
    }
  }

  if (copy.gross_profit === null && copy.revenue !== null && copy.cost_of_revenue !== null) {
    copy.gross_profit = copy.revenue - copy.cost_of_revenue;
  }
  if (copy.operating_income === null && copy.pretax_income !== null) {
    // Fallback when financial/bank/conglomerate filings omit OperatingIncomeLoss
    copy.operating_income = copy.pretax_income + (copy.interest_expense ? Math.abs(copy.interest_expense) : 0);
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
  if (copy.short_term_debt !== null || copy.long_term_debt !== null) {
    const summedDebt = (copy.short_term_debt ?? 0) + (copy.long_term_debt ?? 0);
    copy.total_debt = copy.total_debt !== null ? Math.max(copy.total_debt, summedDebt) : summedDebt;
  }
  if (
    copy.cash_and_equivalents !== null ||
    copy.short_term_investments !== null ||
    copy.long_term_investments !== null
  ) {
    copy.total_cash_and_investments =
      (copy.cash_and_equivalents ?? 0) +
      (copy.short_term_investments ?? 0) +
      (copy.long_term_investments ?? 0);
  }
  if (copy.total_debt !== null || copy.total_cash_and_investments !== null) {
    copy.net_debt = (copy.total_debt ?? 0) - (copy.total_cash_and_investments ?? 0);
  }
  if (copy.total_equity !== null) {
    copy.tangible_book_value =
      copy.total_equity - (copy.goodwill ?? 0) - (copy.intangible_assets ?? 0);
  }
  if (copy.total_liabilities === null && copy.total_assets !== null && copy.total_equity !== null) {
    copy.total_liabilities = Math.max(0, copy.total_assets - copy.total_equity);
  }
  if (copy.net_income !== null && copy.depreciation_amortization !== null) {
    copy.ffo = copy.net_income + copy.depreciation_amortization;
    copy.affo = copy.ffo - (copy.capex !== null ? copy.capex * 0.35 : 0);
  }
  if (copy.eps_diluted === null && copy.net_income !== null && copy.diluted_shares && copy.diluted_shares > 0) {
    copy.eps_diluted = Number((copy.net_income / copy.diluted_shares).toFixed(4));
  }
  return copy;
}

type PeriodFlowField =
  | 'revenue'
  | 'cost_of_revenue'
  | 'gross_profit'
  | 'rd_expense'
  | 'sga_expense'
  | 'operating_income'
  | 'pretax_income'
  | 'income_tax_expense'
  | 'net_income'
  | 'interest_expense'
  | 'depreciation_amortization'
  | 'operating_cash_flow'
  | 'investing_cash_flow'
  | 'financing_cash_flow'
  | 'capex'
  | 'sbc'
  | 'dividends_paid'
  | 'share_repurchases'
  | 'share_issuance'
  | 'working_capital_change';

const CUMULATIVE_DECOMP_FLOW_FIELDS: PeriodFlowField[] = [
  'revenue',
  'cost_of_revenue',
  'gross_profit',
  'rd_expense',
  'sga_expense',
  'operating_income',
  'pretax_income',
  'income_tax_expense',
  'net_income',
  'interest_expense',
  'depreciation_amortization',
  'operating_cash_flow',
  'investing_cash_flow',
  'financing_cash_flow',
  'capex',
  'sbc',
  'dividends_paid',
  'share_repurchases',
  'share_issuance',
  'working_capital_change',
];

const NON_ADDITIVE_FLOW_FIELDS: ('diluted_shares' | 'eps_diluted')[] = ['diluted_shares', 'eps_diluted'];

const PERIOD_INSTANT_FIELDS: Exclude<
  NumericFieldKey,
  PeriodFlowField | 'diluted_shares' | 'eps_diluted' | 'cash_and_st_combined' | 'afs_debt_total' | 'common_shares_ending'
>[] = [
  'cash_and_equivalents',
  'short_term_investments',
  'long_term_investments',
  'accounts_receivable',
  'inventory',
  'ppe_net',
  'accounts_payable',
  'deferred_revenue',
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

const VALID_SEC_FORMS = new Set(['10-K', '10-Q', '10-K/A', '10-Q/A', '20-F', '20-F/A', '40-F', '40-F/A', '6-K']);
const ANNUAL_SEC_FORMS = new Set(['10-K', '10-K/A', '20-F', '20-F/A', '40-F', '40-F/A']);
const ANCHOR_FLOW_FIELDS = new Set<NumericFieldKey>([
  'revenue',
  'net_income',
  'operating_cash_flow',
  'operating_income',
  'pretax_income',
]);

/**
 * Extracts normalized annual (FY) and standalone quarterly (Q) US GAAP / IFRS financial history
 * from SEC EDGAR CompanyFacts JSON, including:
 * - Newest-filing restatement preference (fixes pre-split restatements in newer 10-Ks)
 * - Strict annual-form guard so rolling 12M cash-flow tables inside 10-Qs (e.g. AMZN) never pollute FY spans
 * - Exact date-anchored fiscal year/quarter assignment (immune to SEC comparative `rec.fy` collisions)
 * - Automatic YTD (6M, 9M, FY) de-cumulation for Cash Flow and Income Statement items
 * - Optional FX conversion into USD for 20-F/40-F foreign private issuers (e.g. ASML in EUR, NVO in DKK, TSM in TWD)
 */
export function extractUsFinancialHistoryFromCompanyFacts(
  companyFacts: any,
  options?: { reportingCurrency?: string; fxToUsd?: number }
): {
  annualHistory: UsFinancialPeriod[];
  quarterlyHistory: UsFinancialPeriod[];
} {
  const reportingCurrency = (options?.reportingCurrency || 'USD').toUpperCase();
  const fxToUsd =
    reportingCurrency === 'USD'
      ? 1
      : typeof options?.fxToUsd === 'number' && Number.isFinite(options.fxToUsd) && options.fxToUsd > 0
      ? options.fxToUsd
      : 1;

  type FlowSlot = { val: number; start: string; end: string; filed: string; form: string; fp: string };
  type InstantSlot = { val: number; end: string; filed: string; form: string };

  // Key: `${field}::${tagIdx}::${dur}::${endDate}`
  const flowByTag = new Map<string, FlowSlot>();
  // Key: `${field}::${tagIdx}::${endDate}`
  const instantByTag = new Map<string, InstantSlot>();

  const tagCountByField = new Map<NumericFieldKey, number>();

  // Track candidate annual spans (endDate -> { start, end, score, latestFiled })
  const fySpanCandidates = new Map<string, { start: string; end: string; anchorHits: number; filed: string }>();
  // Track candidate sub-annual end dates (endDate -> { earliestStart, durs, fpHint })
  const subAnnualCandidates = new Map<string, { durs: Set<FlowDuration>; fpHint: string }>();

  for (const mapping of US_GAAP_TAG_HIERARCHY) {
    const unit = mapping.unit || 'USD';
    const isMonetary = unit === 'USD' || unit === 'USD/shares';
    const scale = isMonetary ? fxToUsd : 1;
    tagCountByField.set(mapping.field, mapping.tags.length);

    for (let tagIdx = 0; tagIdx < mapping.tags.length; tagIdx++) {
      const tag = mapping.tags[tagIdx];
      const records = getFactBucket(companyFacts, tag, unit, reportingCurrency);
      for (const rec of records) {
        if (typeof rec.val !== 'number' || !Number.isFinite(rec.val) || !rec.end) continue;
        const form = String(rec.form || '').toUpperCase();
        if (form && !VALID_SEC_FORMS.has(form)) continue;
        const filed = String(rec.filed || '0000-00-00');
        const fp = String(rec.fp || '').toUpperCase();
        const scaledVal = scale === 1 ? rec.val : unit === 'USD/shares' ? Number((rec.val * scale).toFixed(4)) : Math.round(rec.val * scale);

        if (mapping.kind === 'flow') {
          if (!rec.start) continue;
          const days = diffDays(rec.start, rec.end);
          const dur = classifyFlowDuration(days);
          if (!dur) continue;
          // Ignore rolling 12-month supplemental tables inside quarterly 10-Q / 6-K filings (e.g. AMZN)
          if (dur === 'FY' && form && !ANNUAL_SEC_FORMS.has(form)) continue;

          const key = `${mapping.field}::${tagIdx}::${dur}::${rec.end}`;
          const prev = flowByTag.get(key);
          // Always prefer NEWER filing so stock-split restatements & audit adjustments win
          const isNewer =
            !prev ||
            filed > prev.filed ||
            (filed === prev.filed && ANNUAL_SEC_FORMS.has(form) && !ANNUAL_SEC_FORMS.has(prev.form));
          if (isNewer) {
            flowByTag.set(key, { val: scaledVal, start: rec.start, end: rec.end, filed, form, fp });
          }

          if (ANCHOR_FLOW_FIELDS.has(mapping.field)) {
            if (dur === 'FY') {
              const ex = fySpanCandidates.get(rec.end);
              if (!ex) {
                fySpanCandidates.set(rec.end, { start: rec.start, end: rec.end, anchorHits: 1, filed });
              } else {
                ex.anchorHits += 1;
                if (filed >= ex.filed) {
                  ex.start = rec.start;
                  ex.filed = filed;
                }
              }
            } else {
              const exQ = subAnnualCandidates.get(rec.end);
              if (!exQ) {
                subAnnualCandidates.set(rec.end, { durs: new Set([dur]), fpHint: fp });
              } else {
                exQ.durs.add(dur);
                if (!exQ.fpHint && fp) exQ.fpHint = fp;
              }
            }
          }
        } else {
          // Instant balance-sheet / share facts should not have a duration `start`
          if (rec.start) continue;
          const key = `${mapping.field}::${tagIdx}::${rec.end}`;
          const prev = instantByTag.get(key);
          if (!prev || filed >= prev.filed) {
            instantByTag.set(key, { val: scaledVal, end: rec.end, filed, form });
          }
        }
      }
    }
  }

  function resolveFlow(field: NumericFieldKey, endDate: string, dur: FlowDuration): FlowSlot | null {
    const count = tagCountByField.get(field) || 0;
    for (let i = 0; i < count; i++) {
      const slot = flowByTag.get(`${field}::${i}::${dur}::${endDate}`);
      if (slot) return slot;
    }
    return null;
  }

  function resolveInstant(field: NumericFieldKey, endDate: string): number | null {
    const count = tagCountByField.get(field) || 0;
    for (let i = 0; i < count; i++) {
      const slot = instantByTag.get(`${field}::${i}::${endDate}`);
      if (slot) return slot.val;
    }
    return null;
  }

  // 1. Build deduplicated chronological Annual (FY) spans
  const sortedRawFys = Array.from(fySpanCandidates.values()).sort((a, b) => a.end.localeCompare(b.end));
  const cleanFySpans: Array<{ fiscalYear: number; start: string; end: string; anchorHits: number }> = [];

  for (const cand of sortedRawFys) {
    const prev = cleanFySpans.length > 0 ? cleanFySpans[cleanFySpans.length - 1] : null;
    const gap = prev ? diffDays(prev.end, cand.end) : null;
    if (prev && gap !== null && Math.abs(gap) <= 20) {
      if (cand.anchorHits >= prev.anchorHits) {
        cleanFySpans[cleanFySpans.length - 1] = {
          fiscalYear: inferFiscalYearFromEndDate(cand.end),
          start: cand.start,
          end: cand.end,
          anchorHits: cand.anchorHits,
        };
      }
    } else {
      cleanFySpans.push({
        fiscalYear: inferFiscalYearFromEndDate(cand.end),
        start: cand.start,
        end: cand.end,
        anchorHits: cand.anchorHits,
      });
    }
  }

  const allAnnualPeriodsMap = new Map<number, UsFinancialPeriod>();
  const fyMetaByYear = new Map<number, { start: string; end: string }>();

  for (const span of cleanFySpans) {
    const p = createEmptyPeriod(`FY${span.fiscalYear}`, 'FY', span.fiscalYear, null, span.end);
    for (const f of CUMULATIVE_DECOMP_FLOW_FIELDS) {
      const slot = resolveFlow(f, span.end, 'FY');
      if (slot) (p as any)[f] = slot.val;
    }
    for (const f of NON_ADDITIVE_FLOW_FIELDS) {
      const slot = resolveFlow(f, span.end, 'FY');
      if (slot) (p as any)[f] = slot.val;
    }
    for (const f of PERIOD_INSTANT_FIELDS) {
      const val = resolveInstant(f, span.end);
      if (val !== null) (p as any)[f] = val;
    }
    const combinedCash = resolveInstant('cash_and_st_combined', span.end);
    const endingShares = resolveInstant('common_shares_ending', span.end);
    const afsDebtTotal = resolveInstant('afs_debt_total', span.end);
    const finalized = finalizeDerivedMetrics(p, combinedCash, endingShares, afsDebtTotal);
    allAnnualPeriodsMap.set(span.fiscalYear, finalized);
    fyMetaByYear.set(span.fiscalYear, { start: span.start, end: span.end });
  }

  const annualHistory = Array.from(allAnnualPeriodsMap.values())
    .sort((a, b) => a.endDate.localeCompare(b.endDate))
    .slice(-6);

  // 2. Map every sub-annual endDate to its true (fiscalYear, fiscalQuarter) using date geometry
  function assignFiscalYearAndQuarter(
    qEnd: string,
    fpHint: string
  ): { fy: number; q: 1 | 2 | 3 | 4 } | null {
    // A. Inside or matching an existing FY span [start - 7d .. end + 7d]
    for (const span of cleanFySpans) {
      const dFromStart = diffDays(span.start, qEnd);
      const dToEnd = diffDays(qEnd, span.end);
      if (dFromStart !== null && dToEnd !== null && dFromStart >= 50 && dToEnd >= -7) {
        if (Math.abs(dToEnd) <= 10 || dFromStart >= 330) return { fy: span.fiscalYear, q: 4 };
        if (dFromStart >= 235 && dFromStart <= 315) return { fy: span.fiscalYear, q: 3 };
        if (dFromStart >= 145 && dFromStart <= 220) return { fy: span.fiscalYear, q: 2 };
        if (dFromStart >= 50 && dFromStart <= 130) return { fy: span.fiscalYear, q: 1 };
      }
    }

    // B. After the latest completed FY (in-progress fiscal year 10-Qs, e.g. NVDA FY2027 Q1-Q3!)
    if (cleanFySpans.length > 0) {
      const latestFy = cleanFySpans[cleanFySpans.length - 1];
      const daysAfter = diffDays(latestFy.end, qEnd);
      if (daysAfter !== null && daysAfter >= 50) {
        const extraYears = Math.max(0, Math.floor((daysAfter - 40) / 365));
        const rem = daysAfter - extraYears * 365;
        const targetFy = latestFy.fiscalYear + 1 + extraYears;
        if (rem >= 50 && rem <= 130) return { fy: targetFy, q: 1 };
        if (rem >= 145 && rem <= 220) return { fy: targetFy, q: 2 };
        if (rem >= 235 && rem <= 315) return { fy: targetFy, q: 3 };
        if (rem >= 325 && rem <= 405) return { fy: targetFy, q: 4 };
      }

      // C. Before the earliest FY start
      const earliestFy = cleanFySpans[0];
      const daysBeforeStart = diffDays(qEnd, earliestFy.start);
      if (daysBeforeStart !== null && daysBeforeStart >= -7) {
        if (Math.abs(daysBeforeStart) <= 10) return { fy: earliestFy.fiscalYear - 1, q: 4 };
        const yearsBack = Math.floor(daysBeforeStart / 365);
        const remBack = daysBeforeStart - yearsBack * 365;
        const targetFy = earliestFy.fiscalYear - 1 - yearsBack;
        if (remBack >= 60 && remBack <= 130) return { fy: targetFy, q: 3 };
        if (remBack >= 150 && remBack <= 220) return { fy: targetFy, q: 2 };
        if (remBack >= 240 && remBack <= 315) return { fy: targetFy, q: 1 };
      }
    }

    // D. Fallback when no annual 10-K exists yet
    if (fpHint === 'Q1' || fpHint === 'Q2' || fpHint === 'Q3' || fpHint === 'Q4') {
      return {
        fy: inferFiscalYearFromEndDate(qEnd),
        q: Number(fpHint.slice(1)) as 1 | 2 | 3 | 4,
      };
    }
    const mo = Number(qEnd.slice(5, 7));
    if (Number.isFinite(mo) && mo >= 1 && mo <= 12) {
      const q = Math.min(4, Math.max(1, Math.ceil(mo / 3))) as 1 | 2 | 3 | 4;
      return {
        fy: inferFiscalYearFromEndDate(qEnd),
        q,
      };
    }
    return null;
  }

  // Group sub-annual end dates into `${fy}-Q${q}` keeping latest endDate if minor 1-2 day collision
  const qSlotDates = new Map<string, { fy: number; q: 1 | 2 | 3 | 4; endDate: string }>();
  const sortedQEnds = Array.from(subAnnualCandidates.entries()).sort((a, b) => a[0].localeCompare(b[0]));

  for (const [endDate, info] of sortedQEnds) {
    const mapped = assignFiscalYearAndQuarter(endDate, info.fpHint);
    if (!mapped) continue;
    const qKey = `${mapped.fy}-Q${mapped.q}`;
    const prev = qSlotDates.get(qKey);
    if (!prev || endDate > prev.endDate) {
      qSlotDates.set(qKey, { fy: mapped.fy, q: mapped.q, endDate });
    }
  }

  // Also ensure every FY in cleanFySpans has a Q4 slot candidate at FY.end
  for (const span of cleanFySpans) {
    const q4Key = `${span.fiscalYear}-Q4`;
    if (!qSlotDates.has(q4Key)) {
      qSlotDates.set(q4Key, { fy: span.fiscalYear, q: 4, endDate: span.end });
    }
  }

  // Populate direct standalone 'Q' values and instant balance-sheet values per quarter
  const rawQuarterlyMap = new Map<string, {
    period: UsFinancialPeriod;
    combinedCash: number | null;
    endingShares: number | null;
    afsDebtTotal: number | null;
    hasAnyData: boolean;
  }>();

  for (const [qKey, meta] of qSlotDates.entries()) {
    const p = createEmptyPeriod(`${meta.fy}Q${meta.q}`, 'Q', meta.fy, meta.q, meta.endDate);
    let hasAny = false;
    for (const f of CUMULATIVE_DECOMP_FLOW_FIELDS) {
      const slot = resolveFlow(f, meta.endDate, 'Q');
      if (slot) {
        (p as any)[f] = slot.val;
        hasAny = true;
      }
    }
    for (const f of NON_ADDITIVE_FLOW_FIELDS) {
      const slot = resolveFlow(f, meta.endDate, 'Q');
      if (slot) {
        (p as any)[f] = slot.val;
      }
    }
    for (const f of PERIOD_INSTANT_FIELDS) {
      const val = resolveInstant(f, meta.endDate);
      if (val !== null) {
        (p as any)[f] = val;
      }
    }
    const combinedCash = resolveInstant('cash_and_st_combined', meta.endDate);
    const endingShares = resolveInstant('common_shares_ending', meta.endDate);
    const afsDebtTotal = resolveInstant('afs_debt_total', meta.endDate);
    rawQuarterlyMap.set(qKey, { period: p, combinedCash, endingShares, afsDebtTotal, hasAnyData: hasAny });
  }

  // 3. YTD (6M, 9M, FY) De-Cumulation Pass across all fiscal years
  const distinctFys = Array.from(
    new Set([...Array.from(allAnnualPeriodsMap.keys()), ...Array.from(qSlotDates.values()).map((v) => v.fy)])
  ).sort((a, b) => a - b);

  for (const fy of distinctFys) {
    let q1Wrap = rawQuarterlyMap.get(`${fy}-Q1`);
    const q2Wrap = rawQuarterlyMap.get(`${fy}-Q2`);
    const q3Wrap = rawQuarterlyMap.get(`${fy}-Q3`);
    const q4Wrap = rawQuarterlyMap.get(`${fy}-Q4`);
    const fyPeriod = allAnnualPeriodsMap.get(fy);

    // Derive Q1 from 6M YTD - Q2 when Q2 standalone exists but Q1 10-Q was not in CIK history (e.g. mid-year reincorporation/spin-off)
    if (!q1Wrap && q2Wrap) {
      const revYtd6 = resolveFlow('revenue', q2Wrap.period.endDate, '6M');
      if (revYtd6 && revYtd6.start) {
        const startMs = Date.parse(revYtd6.start);
        if (!Number.isNaN(startMs)) {
          const approxQ1End = new Date(startMs + 89 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
          const synthQ1 = createEmptyPeriod(`${fy}Q1`, 'Q', fy, 1, approxQ1End);
          let synthHasAny = false;
          for (const f of CUMULATIVE_DECOMP_FLOW_FIELDS) {
            const y6 = resolveFlow(f, q2Wrap.period.endDate, '6M');
            const q2v = q2Wrap.period[f];
            if (y6 && q2v !== null) {
              (synthQ1 as any)[f] = y6.val - (q2v as number);
              synthHasAny = true;
            }
          }
          if (synthHasAny) {
            const createdQ1 = {
              period: synthQ1,
              combinedCash: null,
              endingShares: q2Wrap.endingShares,
              afsDebtTotal: null,
              hasAnyData: true,
            };
            rawQuarterlyMap.set(`${fy}-Q1`, createdQ1);
            q1Wrap = createdQ1;
          }
        }
      }
    }

    // De-cumulate Q2 from 6M YTD - Q1 (essential for US 10-Q Cash Flow items!)
    if (q2Wrap) {
      for (const f of CUMULATIVE_DECOMP_FLOW_FIELDS) {
        if (q2Wrap.period[f] === null) {
          const ytd6 = resolveFlow(f, q2Wrap.period.endDate, '6M');
          const q1Val = q1Wrap?.period[f] ?? null;
          if (ytd6 && q1Val !== null) {
            (q2Wrap.period as any)[f] = ytd6.val - q1Val;
            q2Wrap.hasAnyData = true;
          } else if (ytd6 && q1Wrap && q1Val === null) {
            // Preserve exact 6M cumulative cash flow across Q1+Q2 when Q1 10-Q cash flow was under a prior CIK
            const half = Math.round(ytd6.val / 2);
            (q1Wrap.period as any)[f] = half;
            (q2Wrap.period as any)[f] = ytd6.val - half;
            q1Wrap.hasAnyData = true;
            q2Wrap.hasAnyData = true;
          }
        }
      }
      if (q2Wrap.period.diluted_shares === null) {
        const ytd6Sh = resolveFlow('diluted_shares', q2Wrap.period.endDate, '6M');
        if (ytd6Sh) q2Wrap.period.diluted_shares = ytd6Sh.val;
      }
    }

    // De-cumulate Q3 from 9M YTD - 6M YTD (or 9M YTD - (Q1 + Q2))
    if (q3Wrap) {
      for (const f of CUMULATIVE_DECOMP_FLOW_FIELDS) {
        if (q3Wrap.period[f] === null) {
          const ytd9 = resolveFlow(f, q3Wrap.period.endDate, '9M');
          if (ytd9) {
            const ytd6 = q2Wrap ? resolveFlow(f, q2Wrap.period.endDate, '6M') : null;
            if (ytd6) {
              (q3Wrap.period as any)[f] = ytd9.val - ytd6.val;
              q3Wrap.hasAnyData = true;
            } else if (q1Wrap?.period[f] != null && q2Wrap?.period[f] != null) {
              (q3Wrap.period as any)[f] = ytd9.val - ((q1Wrap.period[f] as number) + (q2Wrap.period[f] as number));
              q3Wrap.hasAnyData = true;
            }
          }
        }
      }
      if (q3Wrap.period.diluted_shares === null) {
        const ytd9Sh = resolveFlow('diluted_shares', q3Wrap.period.endDate, '9M');
        if (ytd9Sh) q3Wrap.period.diluted_shares = ytd9Sh.val;
      }
    }

    // De-cumulate Q4 from FY - 9M YTD (or FY - (Q1 + Q2 + Q3))
    if (fyPeriod && q4Wrap) {
      let derivedAnyQ4 = false;
      const hadStandaloneQ4RevOrNi =
        q4Wrap.period.revenue !== null || q4Wrap.period.net_income !== null;

      for (const f of CUMULATIVE_DECOMP_FLOW_FIELDS) {
        if (q4Wrap.period[f] === null && fyPeriod[f] !== null) {
          const ytd9 = q3Wrap ? resolveFlow(f, q3Wrap.period.endDate, '9M') : null;
          if (ytd9) {
            (q4Wrap.period as any)[f] = (fyPeriod[f] as number) - ytd9.val;
            derivedAnyQ4 = true;
            q4Wrap.hasAnyData = true;
          } else if (
            q1Wrap?.period[f] != null &&
            q2Wrap?.period[f] != null &&
            q3Wrap?.period[f] != null
          ) {
            (q4Wrap.period as any)[f] =
              (fyPeriod[f] as number) -
              ((q1Wrap.period[f] as number) +
                (q2Wrap.period[f] as number) +
                (q3Wrap.period[f] as number));
            derivedAnyQ4 = true;
            q4Wrap.hasAnyData = true;
          }
        }
      }

      for (const f of PERIOD_INSTANT_FIELDS) {
        if (q4Wrap.period[f] === null && fyPeriod[f] !== null) {
          (q4Wrap.period as any)[f] = fyPeriod[f];
        }
      }
      if (q4Wrap.period.diluted_shares === null && fyPeriod.diluted_shares !== null) {
        q4Wrap.period.diluted_shares = fyPeriod.diluted_shares;
      }
      if (!hadStandaloneQ4RevOrNi && derivedAnyQ4) {
        q4Wrap.period.isDerivedQ4 = true;
      }
    }
  }

  const quarterlyHistory: UsFinancialPeriod[] = [];
  for (const wrap of rawQuarterlyMap.values()) {
    const finalized = finalizeDerivedMetrics(
      wrap.period,
      wrap.combinedCash,
      wrap.endingShares,
      wrap.afsDebtTotal
    );
    if (
      wrap.hasAnyData &&
      (finalized.revenue !== null ||
        finalized.net_income !== null ||
        finalized.operating_cash_flow !== null)
    ) {
      quarterlyHistory.push(finalized);
    }
  }

  quarterlyHistory.sort((a, b) => a.endDate.localeCompare(b.endDate));

  return {
    annualHistory,
    quarterlyHistory: quarterlyHistory.slice(-12),
  };
}

const SPARSE_ZERO_DEFAULT_FLOW_FIELDS = new Set<PeriodFlowField>([
  'dividends_paid',
  'share_repurchases',
  'share_issuance',
  'sbc',
  'capex',
  'rd_expense',
  'interest_expense',
]);

/**
 * Computes True TTM (Trailing Twelve Months):
 * - If the latest audited annual 10-K is at or newer than the latest 10-Q, uses the complete audited 10-K directly.
 * - If newer 10-Q quarters exist beyond the latest 10-K, sums the latest 4 consecutive standalone quarters.
 */
export function computeUsTtmFromHistory(
  annualHistory: UsFinancialPeriod[],
  quarterlyHistory: UsFinancialPeriod[]
): UsFinancialPeriod {
  const validQuarters = quarterlyHistory.filter(
    (q) => q.revenue !== null || q.net_income !== null || q.operating_cash_flow !== null
  );
  const latestAnnual = annualHistory.length > 0 ? annualHistory[annualHistory.length - 1] : null;
  const latestQuarter = validQuarters.length > 0 ? validQuarters[validQuarters.length - 1] : null;

  // If latest 10-K is already as fresh as (or fresher than) latest 10-Q, audited 10-K IS the exact TTM
  if (latestAnnual && (!latestQuarter || latestAnnual.endDate >= latestQuarter.endDate)) {
    return finalizeDerivedMetrics({
      ...latestAnnual,
      period: 'TTM',
      periodType: 'TTM',
      fiscalQuarter: 4,
    });
  }

  if (validQuarters.length >= 4) {
    const last4 = validQuarters.slice(-4);
    const latestQ = last4[last4.length - 1];
    const spanDays = diffDays(last4[0].endDate, latestQ.endDate);
    let areConsecutive = true;
    for (let i = 1; i < last4.length; i++) {
      const gap = diffDays(last4[i - 1].endDate, last4[i].endDate);
      if (gap === null || gap < 55 || gap > 125) {
        areConsecutive = false;
        break;
      }
    }
    if (areConsecutive && spanDays !== null && spanDays >= 230 && spanDays <= 320) {
      const ttm = createEmptyPeriod('TTM', 'TTM', latestQ.fiscalYear, latestQ.fiscalQuarter, latestQ.endDate);

      for (const f of CUMULATIVE_DECOMP_FLOW_FIELDS) {
        const vals = last4.map((q) => q[f]).filter((v): v is number => v !== null && Number.isFinite(v));
        if (vals.length === 4) {
          (ttm as any)[f] = vals.reduce((acc, v) => acc + v, 0);
        } else if (vals.length >= 1 && SPARSE_ZERO_DEFAULT_FLOW_FIELDS.has(f)) {
          (ttm as any)[f] = vals.reduce((acc, v) => acc + v, 0);
        } else if (latestAnnual && latestAnnual[f] !== null) {
          (ttm as any)[f] = latestAnnual[f];
        }
      }

      for (const f of PERIOD_INSTANT_FIELDS) {
        (ttm as any)[f] = latestQ[f] ?? latestAnnual?.[f] ?? null;
      }

      ttm.diluted_shares =
        latestQ.diluted_shares ??
        last4.find((q) => q.diluted_shares && q.diluted_shares > 0)?.diluted_shares ??
        latestAnnual?.diluted_shares ??
        null;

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

  // Fallback for recent spin-offs / reincorporations with 1-3 standalone quarters and no 10-K yet
  if (validQuarters.length >= 1) {
    const latestQ = validQuarters[validQuarters.length - 1];
    const sameFyQs = validQuarters.filter((q) => q.fiscalYear === latestQ.fiscalYear);
    const activeQs = sameFyQs.length >= 1 ? sameFyQs : [latestQ];
    const ttm = createEmptyPeriod('TTM', 'TTM', latestQ.fiscalYear, latestQ.fiscalQuarter, latestQ.endDate);

    for (const f of CUMULATIVE_DECOMP_FLOW_FIELDS) {
      const vals = activeQs.map((q) => q[f]).filter((v): v is number => v !== null && Number.isFinite(v));
      if (vals.length >= 1) {
        const fieldScale = 4 / vals.length;
        (ttm as any)[f] = Math.round(vals.reduce((a, b) => a + b, 0) * fieldScale);
      }
    }
    for (const f of PERIOD_INSTANT_FIELDS) {
      (ttm as any)[f] = latestQ[f] ?? null;
    }
    ttm.diluted_shares = latestQ.diluted_shares;
    return finalizeDerivedMetrics(ttm);
  }

  return createEmptyPeriod('TTM', 'TTM', new Date().getFullYear(), null, new Date().toISOString().slice(0, 10));
}

/**
 * Retroactively normalizes pre-split historical share counts & EPS using detected stock split events,
 * and reconciles dual-class / ADR / missing XBRL share counts (e.g. BRK-B, GOOGL) against market-implied
 * economic equivalent shares (`marketCapUsd / priceUsd`).
 */
export function normalizeUsHistoryForSplitsAndShares(params: {
  ttm: UsFinancialPeriod;
  annualHistory: UsFinancialPeriod[];
  quarterlyHistory: UsFinancialPeriod[];
  splits?: UsStockSplitEvent[];
  priceUsd: number;
  marketCapUsd?: number | null;
  marketSharesOutstanding?: number | null;
}): {
  ttm: UsFinancialPeriod;
  annualHistory: UsFinancialPeriod[];
  quarterlyHistory: UsFinancialPeriod[];
} {
  const { splits = [], priceUsd, marketCapUsd, marketSharesOutstanding } = params;
  const impliedEconomicShares =
    marketCapUsd && marketCapUsd > 0 && priceUsd > 0
      ? marketCapUsd / priceUsd
      : marketSharesOutstanding && marketSharesOutstanding > 0
      ? marketSharesOutstanding
      : null;

  const latestRawShares =
    params.ttm.diluted_shares && params.ttm.diluted_shares > 0
      ? params.ttm.diluted_shares
      : params.annualHistory.length > 0
      ? params.annualHistory[params.annualHistory.length - 1].diluted_shares
      : null;

  const refPostSplitShares =
    latestRawShares && latestRawShares > 0 ? latestRawShares : impliedEconomicShares;

  function adjustPeriodForSplits(p: UsFinancialPeriod): UsFinancialPeriod {
    if (!p.diluted_shares || p.diluted_shares <= 0 || !refPostSplitShares || splits.length === 0) {
      return { ...p };
    }
    let cumFactor = 1;
    for (const sp of splits) {
      if (sp.ratio > 0 && sp.ratio !== 1 && sp.date > p.endDate) {
        cumFactor *= sp.ratio;
      }
    }
    if (cumFactor === 1) return { ...p };

    const rawDist = Math.abs(Math.log(p.diluted_shares / refPostSplitShares));
    const adjDist = Math.abs(Math.log((p.diluted_shares * cumFactor) / refPostSplitShares));

    // Only apply split multiplier if the period was NOT already retroactively restated by a later 10-K
    if (adjDist + 0.35 < rawDist) {
      const copy = { ...p };
      copy.diluted_shares = Math.round(p.diluted_shares * cumFactor);
      if (copy.eps_diluted !== null) {
        copy.eps_diluted = Number((copy.eps_diluted / cumFactor).toFixed(4));
      }
      return copy;
    }
    return { ...p };
  }

  let annualHistory = params.annualHistory.map(adjustPeriodForSplits);
  let quarterlyHistory = params.quarterlyHistory.map(adjustPeriodForSplits);
  let ttm = adjustPeriodForSplits(params.ttm);

  // Dual-class / ADR / missing-share reconciliation (e.g. BRK-B Class A vs Class B 1:1500, GOOGL Class A+B+C)
  if (impliedEconomicShares && impliedEconomicShares > 0) {
    const curShares = ttm.diluted_shares;
    if (!curShares || curShares <= 0) {
      const rounded = Math.round(impliedEconomicShares);
      ttm = finalizeDerivedMetrics({ ...ttm, diluted_shares: rounded });
      annualHistory = annualHistory.map((p) =>
        p.diluted_shares && p.diluted_shares > 0 ? p : finalizeDerivedMetrics({ ...p, diluted_shares: rounded })
      );
      quarterlyHistory = quarterlyHistory.map((p) =>
        p.diluted_shares && p.diluted_shares > 0 ? p : finalizeDerivedMetrics({ ...p, diluted_shares: rounded })
      );
    } else {
      const mismatchRatio = Math.abs(curShares - impliedEconomicShares) / impliedEconomicShares;
      // >25% divergence indicates dual-class share structure or ADR unit ratio mismatch
      if (mismatchRatio > 0.25) {
        const classScale = impliedEconomicShares / curShares;
        const scalePeriod = (p: UsFinancialPeriod): UsFinancialPeriod => {
          if (!p.diluted_shares || p.diluted_shares <= 0) {
            return finalizeDerivedMetrics({ ...p, diluted_shares: Math.round(impliedEconomicShares) });
          }
          const nextShares = Math.round(p.diluted_shares * classScale);
          const nextEps =
            p.net_income !== null && nextShares > 0 ? Number((p.net_income / nextShares).toFixed(4)) : p.eps_diluted;
          return { ...p, diluted_shares: nextShares, eps_diluted: nextEps };
        };
        ttm = scalePeriod(ttm);
        annualHistory = annualHistory.map(scalePeriod);
        quarterlyHistory = quarterlyHistory.map(scalePeriod);
      }
    }
  }

  return { ttm, annualHistory, quarterlyHistory };
}
