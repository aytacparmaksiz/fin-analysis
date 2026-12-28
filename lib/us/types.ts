export type UsSectorArchetype =
  | 'US_TECH'
  | 'US_CORE'
  | 'US_BANK'
  | 'US_INSURANCE'
  | 'US_REIT'
  | 'US_ENERGY_UTIL';

export interface UsFinancialPeriod {
  period: string; // e.g., 'FY2025', '2026Q1', 'TTM'
  periodType: 'FY' | 'Q' | 'TTM';
  fiscalYear: number;
  fiscalQuarter: number | null;
  endDate: string; // YYYY-MM-DD
  filedDate?: string;
  isDerivedQ4?: boolean;
  // Income Statement (USD)
  revenue: number | null;
  cost_of_revenue: number | null;
  gross_profit: number | null;
  operating_income: number | null;
  pretax_income: number | null;
  income_tax_expense: number | null;
  net_income: number | null;
  interest_expense: number | null;
  depreciation_amortization: number | null;
  ebitda: number | null;
  diluted_shares: number | null;
  eps_diluted: number | null;
  // Cash Flow Statement (USD)
  operating_cash_flow: number | null;
  capex: number | null;
  sbc: number | null;
  fcf_gaap: number | null;
  fcf_sbc_adjusted: number | null;
  dividends_paid: number | null;
  share_repurchases: number | null;
  share_issuance: number | null;
  working_capital_change: number | null;
  // Balance Sheet (USD)
  cash_and_equivalents: number | null;
  short_term_investments: number | null;
  short_term_debt: number | null;
  long_term_debt: number | null;
  total_debt: number | null;
  total_assets: number | null;
  total_liabilities: number | null;
  total_equity: number | null;
  goodwill: number | null;
  intangible_assets: number | null;
  tangible_book_value: number | null;
  current_assets: number | null;
  current_liabilities: number | null;
  retained_earnings: number | null;
  // REIT / Specialized
  ffo: number | null;
  affo: number | null;
}

export interface UsIndexQuote {
  symbol: string;
  name: string;
  price: number;
  changePct: number | null;
}

export interface UsMacroSnapshot {
  riskFreeRatePct: number; // 10Y US Treasury Yield (%)
  erpPct: number; // US Equity Risk Premium (%)
  terminalGrowthCapPct: number; // Nominal US GDP terminal cap (%)
  sp500: UsIndexQuote | null;
  nasdaq100: UsIndexQuote | null;
  tenYearYield: UsIndexQuote | null;
  vix: UsIndexQuote | null;
  source: string;
  fetchedAt: string;
}

export interface UsWaccBreakdown {
  riskFreeRatePct: number;
  erpPct: number;
  damodaranIndustry: string;
  unleveredBeta: number;
  releveredBeta: number;
  marketBeta: number | null;
  blendedBeta: number;
  effectiveTaxRatePct: number;
  debtToEquityRatio: number;
  equityWeightPct: number;
  debtWeightPct: number;
  costOfEquityPct: number;
  interestCoverage: number | null;
  syntheticRating: string;
  creditSpreadPct: number;
  preTaxCostOfDebtPct: number;
  afterTaxCostOfDebtPct: number;
  waccPct: number;
}

export interface UsSbcAndYieldAudit {
  fcfGaapUsd: number | null;
  fcfSbcAdjustedUsd: number | null;
  sbcUsd: number | null;
  sbcToRevenuePct: number | null;
  sbcToOcfPct: number | null;
  fcfConversionPct: number | null;
  shareDilutionYoYPct: number | null;
  shareDilution3YCagrPct: number | null;
  dividendYieldPct: number | null;
  grossBuybackYieldPct: number | null;
  netBuybackYieldPct: number | null;
  totalShareholderYieldPct: number | null;
  sbcSterilizationRatioPct: number | null;
  isDebtFundedBuyback: boolean;
  isSbcValueTrap: boolean;
  flags: string[];
}

export interface UsForensicPillar {
  id: 'PROFITABILITY' | 'CAPITAL_EFFICIENCY' | 'CASH_FLOW_SOURCE' | 'BALANCE_SHEET';
  title: string;
  status: 'STRONG' | 'NEUTRAL' | 'WARNING' | 'CRITICAL';
  summary: string;
  metrics: { label: string; value: string; note?: string }[];
}

export interface UsForensic4PillarAudit {
  pillars: UsForensicPillar[];
  roicPct: number | null;
  evaSpreadPct: number | null;
  isCapitalErosion: boolean;
  wcShareOfOcfPct: number | null;
  isWcValueTrap: boolean;
  goodwillToAssetsPct: number | null;
  netDebtToEbitda: number | null;
  piotroskiScore: number | null;
  altmanZScore: number | null;
  isValueTrap: boolean;
  valueTrapSeverity: 'NONE' | 'MODERATE' | 'HIGH' | 'CRITICAL';
  bearCaseRisks: string[]; // Mandatory >= 3 concrete numeric risks
  valueTrapReasons: string[];
}

export interface UsSensitivityCell {
  waccPct: number;
  terminalGrowthPct: number;
  fairValueUsd: number | null;
  upsidePct: number | null;
  isSingularity: boolean;
}

export interface UsSensitivityMatrix {
  baseWaccPct: number;
  baseGrowthPct: number;
  waccSteps: number[];
  growthSteps: number[];
  cells: UsSensitivityCell[][];
}

export interface UsValuationResult {
  archetype: UsSectorArchetype;
  modelName: string;
  formulaDisplay: string;
  currentPriceUsd: number;
  marketCapUsd: number;
  pvFairValueUsd: number;
  targetPrice12mUsd: number;
  bearPriceUsd: number;
  bullPriceUsd: number;
  upsidePct: number;
  marginOfSafetyPct: number;
  score: number;
  rawDecision: 'AL' | 'NÖTR' | 'ALMA';
  finalDecision: 'AL' | 'NÖTR' | 'ALMA';
  overrideApplied: boolean;
  overrideReason: string | null;
  ruleOf40Pct: number | null;
  multiples: {
    peTtm: number | null;
    forwardPe: number | null;
    evToEbitda: number | null;
    evToSales: number | null;
    pb: number | null;
    pToFfo: number | null;
    sbcAdjFcfYieldPct: number | null;
    benchmarkEvToEbitda: number;
    benchmarkPe: number;
  };
  sensitivityMatrix: UsSensitivityMatrix;
}

export interface SecFilingItem {
  form: string; // '10-K' | '10-Q' | '8-K'
  filingDate: string;
  reportDate: string;
  accessionNumber: string;
  primaryDocument: string;
  description: string;
  url: string;
}

export interface UsCompanyProfile {
  ticker: string;
  cik: string;
  name: string;
  exchange: string;
  sic: string;
  sicDescription: string;
  sectorLabel: string;
  archetype: UsSectorArchetype;
  fiscalYearEnd: string;
  website?: string;
}

export interface UsYahooQuoteData {
  ticker: string;
  priceUsd: number;
  previousCloseUsd: number | null;
  changePct: number | null;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  marketCapUsd: number | null;
  trailingDividendPerShareUsd: number | null;
  beta: number | null;
  forwardPe: number | null;
  analystTargetPriceUsd: number | null;
  currency: string;
  exchangeName: string;
  fetchedAt: string;
}

export interface UsTickerBundle {
  profile: UsCompanyProfile;
  quote: UsYahooQuoteData;
  macro: UsMacroSnapshot;
  ttm: UsFinancialPeriod;
  annualHistory: UsFinancialPeriod[];
  quarterlyHistory: UsFinancialPeriod[];
  wacc: UsWaccBreakdown;
  sbcAndYield: UsSbcAndYieldAudit;
  forensic: UsForensic4PillarAudit;
  valuation: UsValuationResult;
  filings: SecFilingItem[];
  fetchedAt: string;
}

export interface UsSavedReport {
  id: string;
  ticker: string;
  cik: string;
  companyName: string;
  exchange: string;
  sectorArchetype: UsSectorArchetype;
  sectorLabel: string;
  priceUsd: number;
  fairValueUsd: number;
  targetPrice12mUsd: number;
  upsidePct: number;
  waccUsdPct: number;
  roicPct: number | null;
  sbcToRevenuePct: number | null;
  totalShareholderYieldPct: number | null;
  decision: 'AL' | 'NÖTR' | 'ALMA';
  score: number;
  period: string;
  report: string;
  bundle: UsTickerBundle;
  createdAt: string;
  updatedAt: string;
}
