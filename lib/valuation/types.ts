import type { SectorType } from '../sectors.ts';

export interface DriverDetail {
  value: number;
  label: string;
  bearLabel: string;
  bullLabel: string;
  note: string;
  sourceExplanation: string;
}

export interface TargetMultipleDriver {
  value: string;
  numericValue: number;
  label: string;
  bearLabel: string;
  bullLabel: string;
  note: string;
  sourceExplanation: string;
}

export interface FairValueDrivers {
  revenue_growth: DriverDetail;
  net_income_growth: DriverDetail;
  margin: DriverDetail;
  target_multiple: TargetMultipleDriver;
}

export interface FairValueTrendPoint {
  period: string;
  fairValue: number;
  sharePrice: number | null;
  discountPct: number | null;
  isEroding?: boolean;
}

export interface ValueTrapAnalysis {
  isValueTrap: boolean;
  severity: 'NONE' | 'MODERATE' | 'HIGH' | 'CRITICAL';
  reasons: string[];
  warningTitle: string;
  description: string;
}

export interface ValuationSensitivityCell {
  wacc: number;
  growth: number;
  fairValue: number | null;
  discountPct: number | null;
  isValid: boolean;
  isSingularity: boolean;
  status: 'VALID' | 'WACC_LE_G_SINGULARITY' | 'DISTRESSED' | 'INSOLVENT';
  statusLabel: string;
}

export interface ValuationSensitivityMatrixResult {
  baseWacc: number;
  baseGrowth: number;
  currentPrice: number;
  baseFairValue: number;
  waccRange: number[];
  growthRange: number[];
  matrix: ValuationSensitivityCell[][];
  hasSingularity: boolean;
  singularityCount: number;
  summary: string;
}

export interface CapitalAllocationIndicator {
  code: 'SHADOW_HOLDING_BLOAT' | 'IDLE_INVESTMENT_YIELD' | 'MINORITY_PROFIT_LEAKAGE' | 'WORKING_CAPITAL_CASH_DRAIN';
  title: string;
  triggered: boolean;
  metricValueStr: string;
  thresholdStr: string;
  explanation: string;
}

export interface CapitalAllocationAuditResult {
  isRiskDetected: boolean;
  isInvestmentEntity?: boolean;
  severity: 'NONE' | 'MODERATE' | 'HIGH' | 'CRITICAL';
  triggeredCount: number;
  haircutPct: number;
  nonCurrentFinInvRatioAssets: number | null;
  nonCurrentFinInvRatioEquity: number | null;
  annualizedInvYieldPct: number | null;
  minorityProfitLeakagePct: number | null;
  minorityEquitySharePct: number | null;
  wcCashDrainPct: number | null;
  fcfConversionPct: number | null;
  indicators: CapitalAllocationIndicator[];
  summaryTitle: string;
  summaryText: string;
  reasons: string[];
}

export interface DcfValuationSummary {
  dcfFairValue: number;
  waccPct: number;
  terminalGrowthPct: number;
  reinvestmentRatePct: number;
  nopatTtm: number;
  explicitPv: number;
  terminalPv: number;
  enterpriseValue: number;
  debtBridge: number;
  associatesAdded: number;
  equityValue: number;
  isRealBasis: boolean;
}

export interface ReitSpecialMetrics {
  noi_cap_rate: number | null;
  payout_ratio: number | null;
  is_noi_positive: boolean;
  is_payout_positive: boolean;
  noi_label: string;
  payout_label: string;
  tax_exemption_status: string;
}

export interface ValuationMetrics {
  current_price: number;
  fair_value: number;
  discount_pct: number;
  /** Faz 2 Kurumsal Standart: 12 Aylık Hedef Fiyat (t+1) ve Bugünkü İçsel Değer (PV, t=0) ayrımı */
  target_price_12m?: number | null;
  pv_fair_value?: number | null;
  upside_pct?: number | null;
  pv_upside_pct?: number | null;
  discount_to_fv_pct?: number | null;
  dcf_summary?: DcfValuationSummary;
  target_pb?: number;
  current_pb?: number;
  target_pe?: number;
  current_pe?: number;
  bear_price: number;
  bull_price: number;
  margin_of_safety: number;
  graham_margin_of_safety?: number;
  margin_of_safety_status?: 'SAFE' | 'BORDERLINE' | 'UNSAFE';
  is_insolvent?: boolean;
  boundary_warning?: string;
  safety_flags?: string[];
  valuation_model_name: string;
  formula_display: string;
  gordon_formula_text?: string;
  is_value_trap?: boolean;
  alma_paper_upside_warning?: string;
  value_trap_severity?: 'NONE' | 'MODERATE' | 'HIGH' | 'CRITICAL';
  value_trap_reasons?: string[];
  capital_allocation_risk?: CapitalAllocationAuditResult;
  fair_value_trend?: FairValueTrendPoint[];
  eva_haircut_applied?: boolean;
  eva_discount_pct?: number;
  debt_distress_discount_pct?: number;
  final_decision?: 'AL' | 'ALMA' | 'NÖTR';
  decision?: 'AL' | 'ALMA' | 'NÖTR';
  sensitivity_matrix?: ValuationSensitivityMatrixResult;
  reit_metrics?: ReitSpecialMetrics;
}

export interface SectorScoreBreakdown {
  category: string;
  score: number;
  maxScore: number;
  reason: string;
  status: 'good' | 'warning' | 'danger';
}

export interface SectorScoreResult {
  totalScore: number;
  sector?: SectorType;
  breakdown: SectorScoreBreakdown[];
  anomalies: string[];
  conditionalWarnings: string[];
  isGreyZone: boolean;
  suggestedDecision: 'AL' | 'ALMA' | 'NÖTR';
  dataCompletenessPct?: number;
  latestData?: any;
  financialHistory?: any[];
}

export interface FinalDecisionOptimization {
  finalDecision: 'AL' | 'ALMA' | 'NÖTR';
  rawDecision: 'AL' | 'ALMA' | 'NÖTR';
  score: number;
  overrideApplied: boolean;
  overrideReason?: string;
  marginOfSafety: number;
  marginOfSafetyStatus: 'SAFE' | 'BORDERLINE' | 'UNSAFE';
  safetyFlags: string[];
  conditionalWarnings: string[];
  isGreyZone: boolean;
  isValueTrap?: boolean;
  valueTrapSeverity?: 'NONE' | 'MODERATE' | 'HIGH' | 'CRITICAL';
  valueTrapReasons?: string[];
}

export interface CoreOperatingAdjustment {
  isNonCoreInflated: boolean;
  reportedEbit: number | null;
  coreEbit: number | null;
  otherOpIncomeNet: number | null;
  ooiSharePct: number;
  normalizedEbit: number | null;
  normalizedEbitda: number | null;
  normalizedNetIncome: number | null;
}

export interface IndustrialFairValueInputs {
  ebitdaFull: number;
  netFull: number;
  totalEquityFull: number;
  netDebt: number;
  leaseLiabilities?: number;
  minorityInterests?: number;
  effectiveShareCount: number | null;
  targetMultipleNum: number;
  clampedRevGrowth: number;
  clampedNetGrowth: number;
  currentRoic?: number | null;
  currentWacc?: number | null;
  roe?: number | null;
  currentRatio?: number | null;
  isCapExTransitionPhase?: boolean;
  isWorkingCapitalExempt?: boolean;
  isDistressed?: boolean;
  operatingCashFlow?: number | null;
  operatingProfit?: number | null;
  grossProfit?: number | null;
}

export interface IndustrialFairValueResult {
  fairValue: number | null;
  evEbitdaPerShare: number;
  pePerShare: number;
  pbPerShare: number;
  enterpriseVal: number;
  totalDebtBridge: number;
  evEbitdaEquity: number;
  evaDiscountPct: number;
  debtDiscountPct: number;
  evaHaircutApplied: boolean;
  isInsolvent: boolean;
  boundaryWarning?: string;
  formulaStr: string;
  modelName: string;
  appliedDistressedPb?: number;
}

export interface EarningsQualityHistoricalPoint {
  period: string;
  ocf: number | null;
  netIncome: number | null;
  conversionRatio: number | null;
  sloanRatio: number | null;
}

export interface EarningsQualityAudit {
  hasData: boolean;
  cashConversionRatio: number | null; // % (OCF / Net Income) * 100
  sloanAccrualRatio: number | null; // (Net Income - OCF) / Total Assets
  status: 'EXCELLENT' | 'MODERATE' | 'CRITICAL_RISK' | 'DEPRECIATION_MASK' | 'DOUBLE_NEGATIVE' | 'INSUFFICIENT_DATA';
  statusTitle: string;
  badgeColor: 'emerald' | 'amber' | 'rose' | 'indigo' | 'gray';
  guidanceText: string;
  beginnerExplanation: string;
  sloanAssessment: string;
  ocf: number | null;
  netIncome: number | null;
  totalAssets: number | null;
  historicalTrend: EarningsQualityHistoricalPoint[];
  dsri?: number | null; // Days Sales in Receivables Index (Alacak Şişkinliği Endeksi)
  gmi?: number | null;  // Gross Margin Index (Brüt Marj Bozulma Endeksi)
  aqi?: number | null;  // Asset Quality Index (Aktif Kalitesi Endeksi)
  accountingRiskLevel?: 'DÜŞÜK' | 'ORTA' | 'YÜKSEK';
  accountingRiskLabel?: string;
}

export interface Dupont5StepResult {
  hasData: boolean;
  taxBurden: number | null; // Net Income / EBT
  interestBurden: number | null; // EBT / EBIT
  ebitMargin: number | null; // EBIT / Revenue (%)
  assetTurnover: number | null; // Revenue / Total Assets (x)
  financialLeverage: number | null; // Total Assets / Equity (x)
  calculatedRoe: number | null; // Product of the 5 (%)
  reportedRoe: number | null;
  driverSummary: string;
}

export type DuPont5StepResult = Dupont5StepResult;

export interface FxSensitivityPoint {
  shockPct: number; // e.g. -20, -10, 0, +10, +20
  shockLabel: string;
  fxGainLossTl: number; // Kur farkı kâr/zararı (TL)
  ebtImpactPct: number; // Vergi öncesi kâra etkisi (%)
  direction: 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE';
}

export interface FxSensitivityResult {
  netFxPosition: number;
  fxAssets: number | null;
  fxLiabilities: number | null;
  positionType: 'LONG' | 'SHORT' | 'BALANCED';
  positionLabel: string;
  summaryNote: string;
  matrix: FxSensitivityPoint[];
}

export interface ProbabilisticEdgeInput {
  currentPrice: number;
  fairValue: number;
  bullPrice?: number | null;
  bearPrice?: number | null;
  totalScore?: number;
  evaSpread?: number;
  cashConversionRatio?: number | null;
  isNetCash?: boolean;
  isValueTrap?: boolean;
  decision?: 'AL' | 'NÖTR' | 'ALMA' | string;
}

export interface ProbabilisticEdgeResult {
  bullPrice: number;
  basePrice: number;
  bearPrice: number;
  pBull: number;
  pBase: number;
  pBear: number;
  expectedValue: number;
  expectedReturnPct: number;
  asymmetryRatio: number;
  halfKellyWeightPct: number;
  edgeStatus: 'STRONG_POSITIVE_EDGE' | 'MODERATE_EDGE' | 'NEUTRAL_EDGE' | 'NEGATIVE_EXPECTANCY';
  edgeLabel: string;
}

export interface FundamentalMomentumResult {
  hasEnoughHistory: boolean;
  quartersAnalyzed: number;
  marginSlopePtsPerQ: number;
  roicSlopePtsPerQ: number;
  ocfMarginSlopePtsPerQ: number;
  latestMargin: number;
  earliestMargin: number;
  latestRoicOrRoe: number;
  earliestRoicOrRoe: number;
  regime:
    | 'TURNAROUND_ALPHA'
    | 'COMPOUNDING_ACCELERATION'
    | 'STABLE'
    | 'EARLY_DECAY_WARNING'
    | 'CHRONIC_CONTRACTION';
  regimeLabel: string;
  regimeSummary: string;
  badgeTone: 'emerald' | 'cyan' | 'amber' | 'rose';
}

export interface ConsensusComparisonResult {
  hasConsensus: boolean;
  consensusPrice: number | null;
  currentPrice: number;
  fairValue: number;
  modelUpsidePct: number;
  consensusUpsidePct: number | null;
  spreadVsConsensusPct: number | null;
  evaluationText: string;
  divergenceBadge: 'ALIGNED' | 'MORE_BULLISH' | 'MORE_CONSERVATIVE' | 'NO_DATA';
}

export interface SectorMultipleBenchmark {
  sector: SectorType;
  sectorName: string;
  peMedian: number;
  pbMedian: number;
  evEbitdaMedian: number | null;
  evSalesMedian: number | null;
  description: string;
}

export interface MultipleMetricDetail {
  code: string;
  name: string;
  companyValue: number | null;
  sectorMedian: number | null;
  diffPct: number | null; // ((Company - Sector) / Sector) * 100
  zScore?: number | null;
  status: 'DISCOUNTED' | 'PARITY' | 'PREMIUM' | 'NA';
  statusLabel: string;
  badgeColor: 'emerald' | 'amber' | 'rose' | 'gray';
  impliedPrice: number | null;
}

export interface CompanyMultiplesComparison {
  sector: SectorType;
  benchmark: SectorMultipleBenchmark;
  multiples: {
    pe: MultipleMetricDetail;
    pb: MultipleMetricDetail;
    evEbitda: MultipleMetricDetail;
    evSales: MultipleMetricDetail;
  };
  overallValuationStatus: 'CHEAP' | 'FAIR' | 'EXPENSIVE';
  overallSummary: string;
  compositeZScore?: number | null;
  residualAlphaStatus?: 'UNDERVALUED_QUALITY' | 'FAIR_VALUED' | 'JUSTIFIED_DISCOUNT' | 'OVERVALUED';
  residualAlphaLabel?: string;
}
