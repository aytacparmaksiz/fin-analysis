export type UsSectorArchetype =
  | 'US_TECH'
  | 'US_CORE'
  | 'US_BANK'
  | 'US_INSURANCE'
  | 'US_REIT'
  | 'US_ENERGY_UTIL';

export interface UsFinancialPeriod {
  period: string; // e.g., 'FY2026', '2027Q3', 'TTM'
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
  rd_expense?: number | null;
  sga_expense?: number | null;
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
  investing_cash_flow?: number | null;
  financing_cash_flow?: number | null;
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
  long_term_investments?: number | null;
  total_cash_and_investments?: number | null;
  accounts_receivable?: number | null;
  inventory?: number | null;
  ppe_net?: number | null;
  accounts_payable?: number | null;
  deferred_revenue?: number | null;
  short_term_debt: number | null;
  long_term_debt: number | null;
  total_debt: number | null;
  net_debt?: number | null;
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
  decimals?: number;
}

export interface UsMacroSnapshot {
  riskFreeRatePct: number; // 10Y US Treasury Yield (%)
  erpPct: number; // US Equity Risk Premium (%)
  terminalGrowthCapPct: number; // Nominal US GDP terminal cap (%)
  sp500: UsIndexQuote | null;
  nasdaq100: UsIndexQuote | null;
  dowJones?: UsIndexQuote | null;
  russell2000?: UsIndexQuote | null;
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
  isCostOfEquityModel?: boolean;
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

export interface UsEarningsQualityAudit {
  ocfToNetIncomePct: number | null;
  ownerFcfToNetIncomePct: number | null;
  sloanAccrualRatioPct: number | null;
  sloanStatus: 'CASH_BACKED' | 'NORMAL' | 'ACCRUAL_RISK';
  verdictLabel: 'OLUMLU' | 'TEMKİNLİ' | 'OLUMSUZ';
  summary: string;
}

export interface UsStructuralCheckItem {
  id: string;
  title: string;
  status: 'PASS' | 'WARN' | 'FAIL';
  metricValue: string;
  detail: string;
}

export interface UsPiotroskiBreakdown {
  total: number | null;
  profitability: number;
  leverageLiquidity: number;
  efficiency: number;
  checks: Array<{ label: string; passed: boolean }>;
}

export interface UsScorecardItem {
  category: string;
  score: number;
  maxScore: 25;
  reason: string;
}

export interface UsValueDrivers {
  revenueGrowth: { valuePct: number; bearPct: number; bullPct: number; note: string };
  operatingMargin: { valuePct: number; sbcPct: number | null; ownerFcfMarginPct: number | null; note: string };
  capitalAndMultiple: { waccPct: number; targetMultipleLabel: string; note: string };
}

export interface UsForensic4PillarAudit {
  pillars: UsForensicPillar[];
  roicPct: number | null;
  roePct?: number | null;
  evaSpreadPct: number | null;
  isCapitalErosion: boolean;
  wcShareOfOcfPct: number | null;
  isWcValueTrap: boolean;
  goodwillToAssetsPct: number | null;
  netDebtToEbitda: number | null;
  piotroskiScore: number | null;
  piotroskiBreakdown?: UsPiotroskiBreakdown;
  altmanZScore: number | null;
  earningsQuality?: UsEarningsQualityAudit;
  structuralChecks?: UsStructuralCheckItem[];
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

export interface UsDcfSummary {
  horizonYears: number;
  explicitGrowthStartPct: number;
  explicitGrowthEndPct: number;
  terminalGrowthPct: number;
  waccPct: number;
  steadyRoicPct: number;
  baseOwnerFcfUsd: number;
  normalizedOwnerFcfUsd: number;
  isCapexCycleNormalized: boolean;
  dcfFairValuePerShareUsd: number | null;
  relativeFairValuePerShareUsd: number | null;
}

export interface UsProbabilisticEdge {
  pBear: number;
  pBase: number;
  pBull: number;
  expectedValueUsd: number;
  expectedReturnPct: number;
  asymmetryRatio: number;
  edgeStatus: 'STRONG_POSITIVE_EDGE' | 'MODERATE_EDGE' | 'NEUTRAL_EDGE' | 'NEGATIVE_EXPECTANCY';
  edgeLabel: string;
  halfKellyWeightPct: number;
}

export interface UsDuPontBreakdown {
  roePct: number | null;
  netProfitMarginPct: number | null;
  assetTurnover: number | null;
  equityMultiplier: number | null;
  taxBurden: number | null;
  interestBurden: number | null;
  ebitMarginPct: number | null;
}

export interface UsValuationResult {
  archetype: UsSectorArchetype;
  modelName: string;
  formulaDisplay: string;
  currentPriceUsd: number;
  marketCapUsd: number;
  sharesUsed?: number;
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
  dcfSummary?: UsDcfSummary | null;
  probabilistic?: UsProbabilisticEdge;
  duPont?: UsDuPontBreakdown;
  scorecard?: UsScorecardItem[];
  drivers?: UsValueDrivers;
  multiples: {
    peTtm: number | null;
    forwardPe: number | null;
    evToEbitda: number | null;
    evToSales: number | null;
    pb: number | null;
    pToTbv?: number | null;
    pToFfo: number | null;
    sbcAdjFcfYieldPct: number | null;
    benchmarkEvToEbitda: number;
    benchmarkPe: number;
    benchmarkPb?: number;
    benchmarkPFfo?: number;
  };
  sensitivityMatrix: UsSensitivityMatrix;
}

export interface UsSnowflakeCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface UsSnowflakeAxis {
  score: number; // 0..6
  maxScore: 6;
  label: string;
  checks: UsSnowflakeCheck[];
}

export interface UsSnowflakeResult {
  totalScore: number; // 0..30
  axes: {
    value: UsSnowflakeAxis;
    future: UsSnowflakeAxis;
    past: UsSnowflakeAxis;
    health: UsSnowflakeAxis;
    dividend: UsSnowflakeAxis;
  };
}

export interface UsThesisCriterion {
  id: string;
  category: string;
  threshold: string;
  period: string;
  text: string;
  status?: 'ok' | 'breached';
  actualLabel?: string;
}

export interface UsInvestmentThesis {
  verdictTitle: string;
  executiveSummary: string;
  strengths: string[];
  bearCaseRisks: string[];
  catalysts: UsThesisCriterion[];
  thesisBreakers: UsThesisCriterion[];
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
  subSectorLabel?: string;
  archetype: UsSectorArchetype;
  fiscalYearEnd: string;
  reportingCurrency?: string;
  website?: string;
}

export interface UsStockSplitEvent {
  date: string; // YYYY-MM-DD
  numerator: number;
  denominator: number;
  ratio: number;
}

export interface UsDividendEvent {
  date: string; // YYYY-MM-DD
  year: number;
  amount: number;
}

export interface UsPricePoint {
  date: string; // YYYY-MM-DD or HH:mm
  price: number;
}

export interface UsConsensusSnapshot {
  targetAvg: number | null;
  targetMedian: number | null;
  targetHigh: number | null;
  targetLow: number | null;
  recommendationMark: number | null;
  recommendationLabel: string;
}

export interface UsPerformanceHorizons {
  w1: number | null;
  m1: number | null;
  m3: number | null;
  m6: number | null;
  ytd: number | null;
  y1: number | null;
}

export interface UsYahooQuoteData {
  ticker: string;
  priceUsd: number;
  previousCloseUsd: number | null;
  changePct: number | null;
  dayHigh?: number | null;
  dayLow?: number | null;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  marketCapUsd: number | null;
  sharesOutstanding?: number | null;
  trailingDividendPerShareUsd: number | null;
  dividendYieldPct?: number | null;
  beta: number | null;
  peTtmMarket?: number | null;
  evEbitdaMarket?: number | null;
  pbMarket?: number | null;
  forwardPe: number | null;
  epsTtmMarket?: number | null;
  epsForwardNextFy?: number | null;
  analystTargetPriceUsd: number | null;
  consensus?: UsConsensusSnapshot | null;
  perf?: UsPerformanceHorizons | null;
  splits?: UsStockSplitEvent[];
  dividendHistory?: UsDividendEvent[];
  monthlyPrices?: UsPricePoint[];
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
  snowflake?: UsSnowflakeResult;
  thesis?: UsInvestmentThesis;
  filings: SecFilingItem[];
  fetchedAt: string;
}

export type UsCockpitChartRange = '1G' | '1H' | '1A' | '1Y';

export interface UsCockpitStockSummary {
  ticker: string;
  name: string;
  exchange: string;
  sector: string;
  price: number;
  changePct: number;
  marketCapUsd: number | null;
  pe: number | null;
  pb: number | null;
  evEbitda: number | null;
  perf: UsPerformanceHorizons;
}

export interface UsCockpitSectorPerf {
  sector: string;
  avgChangePct: number;
  stockCount: number;
  leaderTicker: string;
  leaderChangePct: number;
}

export interface UsCockpitOverview {
  updatedAt: string;
  macro: UsMacroSnapshot;
  indices: UsIndexQuote[];
  allTickers: Array<{ ticker: string; name: string; sector: string; price: number; changePct: number }>;
  quotesMap: Record<string, UsCockpitStockSummary>;
  topGainers: UsCockpitStockSummary[];
  topLosers: UsCockpitStockSummary[];
  topSectors: UsCockpitSectorPerf[];
}

export interface UsCockpitCardData {
  ticker: string;
  name: string;
  exchange: string;
  sector: string;
  range: UsCockpitChartRange;
  price: number;
  prevClose: number | null;
  changePct: number | null;
  dayHigh: number | null;
  dayLow: number | null;
  points: Array<{ t: string; v: number }>;
  multiples: {
    pe: number | null;
    pb: number | null;
    evEbitda: number | null;
    marketCapUsd: number | null;
  };
  perf: UsPerformanceHorizons;
  updatedAt: string;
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
