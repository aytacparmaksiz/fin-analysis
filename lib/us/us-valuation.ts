import type {
  UsDcfSummary,
  UsDuPontBreakdown,
  UsFinancialPeriod,
  UsForensic4PillarAudit,
  UsMacroSnapshot,
  UsProbabilisticEdge,
  UsSavedReport,
  UsSbcAndYieldAudit,
  UsSectorArchetype,
  UsSensitivityCell,
  UsTickerBundle,
  UsValuationResult,
  UsWaccBreakdown,
} from './types.ts';
import { resolveUsSectorProfile, type UsSectorProfile } from './us-sectors.ts';
import { computeUsNominalWacc } from './us-wacc.ts';
import { computeUsSbcAndYieldAudit } from './us-fcf-sbc.ts';
import { computeUsForensic4PillarAudit } from './us-forensic.ts';
import { computeUsSnowflake } from './us-snowflake.ts';
import { synthesizeUsInvestmentThesis } from './us-thesis.ts';

function getLiquidCash(p: UsFinancialPeriod): number {
  if (p.total_cash_and_investments !== null && p.total_cash_and_investments !== undefined) {
    return p.total_cash_and_investments;
  }
  return (
    (p.cash_and_equivalents ?? 0) +
    (p.short_term_investments ?? 0) +
    (p.long_term_investments ?? 0)
  );
}

function computeTenYearTwoStageDcfEquityValue(params: {
  baseFcf: number;
  growthStartDec: number;
  growthMidDec: number;
  waccDec: number;
  terminalGrowthDec: number;
  cashAndInv: number;
  totalDebt: number;
}): number | null {
  const {
    baseFcf,
    growthStartDec,
    growthMidDec,
    waccDec,
    terminalGrowthDec,
    cashAndInv,
    totalDebt,
  } = params;

  if (!Number.isFinite(baseFcf) || baseFcf <= 0 || waccDec <= terminalGrowthDec + 0.005) {
    return null;
  }

  let pvExplicit = 0;
  let cf = baseFcf;

  // Stage 1 (Years 1-5): High/Explicit Growth decaying gently from growthStartDec -> growthMidDec
  for (let yr = 1; yr <= 5; yr++) {
    const gYr = growthStartDec - ((growthStartDec - growthMidDec) * (yr - 1)) / 4;
    cf = cf * (1 + gYr);
    pvExplicit += cf / Math.pow(1 + waccDec, yr);
  }

  // Stage 2 (Years 6-10): Linear Fade from growthMidDec -> terminalGrowthDec
  for (let yr = 6; yr <= 10; yr++) {
    const fadeProgress = (yr - 5) / 5;
    const gYr = growthMidDec - (growthMidDec - terminalGrowthDec) * fadeProgress;
    cf = cf * (1 + gYr);
    pvExplicit += cf / Math.pow(1 + waccDec, yr);
  }

  const terminalCf = cf * (1 + terminalGrowthDec);
  const tv = terminalCf / (waccDec - terminalGrowthDec);
  const pvTerminal = tv / Math.pow(1 + waccDec, 10);
  const ev = pvExplicit + pvTerminal;
  return Math.max(0, ev + cashAndInv - totalDebt);
}

function estimateExplicitGrowthProfile(params: {
  ttm: UsFinancialPeriod;
  annualHistory: UsFinancialPeriod[];
  archetype: UsSectorArchetype;
  isCyclicalCommodityEnergy?: boolean;
  roicPct: number | null;
  waccPct: number;
  peTtm: number | null;
  forwardPe: number | null;
  terminalGrowthDec: number;
}): { gStartDec: number; gMidDec: number; rawHistoricalGrowthDec: number } {
  const {
    ttm,
    annualHistory,
    archetype,
    isCyclicalCommodityEnergy = false,
    roicPct,
    waccPct,
    peTtm,
    forwardPe,
    terminalGrowthDec,
  } = params;

  const validRevPeriods = annualHistory.filter((p) => p.revenue !== null && p.revenue > 0);
  let cagr3y = 0.06;
  if (validRevPeriods.length >= 2) {
    const latestAnn = validRevPeriods[validRevPeriods.length - 1];
    const baseIdx = Math.max(0, validRevPeriods.length - 4);
    const baseAnn = validRevPeriods[baseIdx];
    const yrs = Math.max(1, validRevPeriods.length - 1 - baseIdx);
    if (baseAnn.revenue! > 0 && latestAnn.revenue! > 0) {
      cagr3y = Math.pow(latestAnn.revenue! / baseAnn.revenue!, 1 / yrs) - 1;
    }
  }

  // Recent TTM vs Latest Annual acceleration/deceleration
  let yoyRecent = cagr3y;
  if (validRevPeriods.length >= 1 && ttm.revenue && ttm.revenue > 0) {
    const latestAnn = validRevPeriods[validRevPeriods.length - 1];
    if (ttm.endDate > latestAnn.endDate && latestAnn.revenue! > 0) {
      yoyRecent = (ttm.revenue - latestAnn.revenue!) / latestAnn.revenue!;
    } else if (validRevPeriods.length >= 2) {
      const prevAnn = validRevPeriods[validRevPeriods.length - 2];
      if (prevAnn.revenue! > 0) {
        yoyRecent = (latestAnn.revenue! - prevAnn.revenue!) / prevAnn.revenue!;
      }
    }
  }

  // Damp hyper-growth spikes logarithmically so 70%+ YoY surges map prudently to ~22-26% 5Y start
  const dampedRecent =
    yoyRecent > 0.20 ? 0.20 + Math.log1p(yoyRecent - 0.20) * 0.16 : yoyRecent;
  const dampedCagr =
    cagr3y > 0.20 ? 0.20 + Math.log1p(cagr3y - 0.20) * 0.15 : cagr3y;

  let blended = 0.55 * dampedRecent + 0.45 * dampedCagr;

  if (peTtm && forwardPe && peTtm > 0 && forwardPe > 0 && forwardPe < peTtm * 1.5) {
    const impliedFwdEpsG = Math.min(0.30, Math.max(-0.10, peTtm / forwardPe - 1));
    blended = 0.75 * blended + 0.25 * impliedFwdEpsG;
  }

  const hasWideMoat = roicPct !== null && roicPct >= waccPct + 8;
  const maxStart =
    archetype === 'US_TECH'
      ? hasWideMoat
        ? 0.26
        : 0.20
      : archetype === 'US_ENERGY_UTIL'
      ? isCyclicalCommodityEnergy
        ? 0.055
        : 0.085
      : hasWideMoat
      ? 0.18
      : 0.14;

  const gStartDec = Math.min(maxStart, Math.max(-0.04, blended));
  const gMidDec = Math.max(
    terminalGrowthDec,
    gStartDec > terminalGrowthDec ? terminalGrowthDec + (gStartDec - terminalGrowthDec) * 0.58 : gStartDec
  );

  return {
    gStartDec,
    gMidDec,
    rawHistoricalGrowthDec: Math.min(0.45, Math.max(-0.20, 0.5 * yoyRecent + 0.5 * cagr3y)),
  };
}

function computeDuPontUs(ttm: UsFinancialPeriod): UsDuPontBreakdown {
  const rev = ttm.revenue;
  const ni = ttm.net_income;
  const assets = ttm.total_assets;
  const eq = ttm.total_equity;
  const ebit = ttm.operating_income;
  const ebt = ttm.pretax_income;

  const roePct = ni !== null && eq && eq > 0 ? Number(((ni / eq) * 100).toFixed(2)) : null;
  const netProfitMarginPct =
    ni !== null && rev && rev > 0 ? Number(((ni / rev) * 100).toFixed(2)) : null;
  const assetTurnover =
    rev && assets && assets > 0 ? Number((rev / assets).toFixed(3)) : null;
  const equityMultiplier =
    assets && eq && eq > 0 ? Number((assets / eq).toFixed(2)) : null;
  const taxBurden =
    ni !== null && ebt && ebt > 0 ? Number((ni / ebt).toFixed(3)) : null;
  const interestBurden =
    ebt !== null && ebit && ebit > 0 ? Number((ebt / ebit).toFixed(3)) : null;
  const ebitMarginPct =
    ebit !== null && rev && rev > 0 ? Number(((ebit / rev) * 100).toFixed(2)) : null;

  return {
    roePct,
    netProfitMarginPct,
    assetTurnover,
    equityMultiplier,
    taxBurden,
    interestBurden,
    ebitMarginPct,
  };
}

function computeProbabilisticEdge(params: {
  priceUsd: number;
  bearUsd: number;
  baseTargetUsd: number;
  bullUsd: number;
  forensic: UsForensic4PillarAudit;
}): UsProbabilisticEdge {
  const { priceUsd, bearUsd, baseTargetUsd, bullUsd, forensic } = params;

  let pBear = 0.25;
  let pBase = 0.50;
  let pBull = 0.25;

  if (forensic.isValueTrap || forensic.valueTrapSeverity === 'CRITICAL') {
    pBear = 0.45;
    pBase = 0.40;
    pBull = 0.15;
  } else if (forensic.isCapitalErosion) {
    pBear = 0.35;
    pBase = 0.45;
    pBull = 0.20;
  } else if ((forensic.evaSpreadPct ?? 0) >= 6 && (forensic.piotroskiScore ?? 5) >= 6) {
    pBear = 0.18;
    pBase = 0.54;
    pBull = 0.28;
  }

  const expectedValueUsd = Number(
    (pBear * bearUsd + pBase * baseTargetUsd + pBull * bullUsd).toFixed(2)
  );
  const expectedReturnPct = Number(
    (((expectedValueUsd - priceUsd) / Math.max(0.01, priceUsd)) * 100).toFixed(1)
  );

  const upsideGain = Math.max(0, pBase * Math.max(0, baseTargetUsd - priceUsd) + pBull * Math.max(0, bullUsd - priceUsd));
  const downsideLoss = Math.max(
    priceUsd * 0.04,
    pBear * Math.max(0, priceUsd - bearUsd) + pBase * Math.max(0, priceUsd - baseTargetUsd)
  );
  const asymmetryRatio = Number(Math.min(5.0, upsideGain / downsideLoss).toFixed(2));

  let edgeStatus: UsProbabilisticEdge['edgeStatus'] = 'NEUTRAL_EDGE';
  let edgeLabel = 'Dengeli Beklenti';
  if (expectedReturnPct >= 18 && asymmetryRatio >= 1.6) {
    edgeStatus = 'STRONG_POSITIVE_EDGE';
    edgeLabel = 'Güçlü Pozitif Asimetri';
  } else if (expectedReturnPct >= 8 && asymmetryRatio >= 1.15) {
    edgeStatus = 'MODERATE_EDGE';
    edgeLabel = 'Pozitif Beklenen Değer';
  } else if (expectedReturnPct < 0) {
    edgeStatus = 'NEGATIVE_EXPECTANCY';
    edgeLabel = 'Negatif Beklenen Getiri';
  }

  // Prudent Half-Kelly portfolio sizing capped at 15% single-stock institutional limit
  let halfKellyWeightPct = 0;
  if (expectedReturnPct > 5 && asymmetryRatio > 1.0 && !forensic.isValueTrap) {
    const winProb = pBase + pBull;
    const loseProb = pBear;
    const b = Math.max(0.2, asymmetryRatio);
    const fullKelly = Math.max(0, winProb - loseProb / b);
    halfKellyWeightPct = Number(Math.min(15.0, fullKelly * 0.5 * 28).toFixed(1));
  }

  return {
    pBear,
    pBase,
    pBull,
    expectedValueUsd,
    expectedReturnPct,
    asymmetryRatio,
    edgeStatus,
    edgeLabel,
    halfKellyWeightPct,
  };
}

export interface UsValuationInput {
  priceUsd: number;
  ttm: UsFinancialPeriod;
  annualHistory: UsFinancialPeriod[];
  sectorProfile: UsSectorProfile;
  macro: UsMacroSnapshot;
  wacc: UsWaccBreakdown;
  sbcAudit: UsSbcAndYieldAudit;
  forensic: UsForensic4PillarAudit;
  forwardPe?: number | null;
  marketCapOverrideUsd?: number | null;
}

export function computeUsValuation(input: UsValuationInput): UsValuationResult {
  const { priceUsd, ttm, annualHistory, sectorProfile, macro, wacc, sbcAudit, forensic } = input;
  const archetype: UsSectorArchetype = sectorProfile.archetype;
  const isBankOrIns = archetype === 'US_BANK' || archetype === 'US_INSURANCE';

  const shares =
    ttm.diluted_shares && ttm.diluted_shares > 0
      ? ttm.diluted_shares
      : input.marketCapOverrideUsd && input.marketCapOverrideUsd > 0 && priceUsd > 0
      ? input.marketCapOverrideUsd / priceUsd
      : 1;

  const marketCapUsd =
    input.marketCapOverrideUsd && input.marketCapOverrideUsd > 0
      ? input.marketCapOverrideUsd
      : priceUsd * shares;

  const cashAndInv = getLiquidCash(ttm);
  const totalDebt = Math.max(0, ttm.total_debt ?? 0);
  const evUsd = Math.max(1, marketCapUsd + totalDebt - cashAndInv);

  const waccDec = wacc.waccPct / 100;
  const keDec = wacc.costOfEquityPct / 100;
  const isCyclicalCommodityEnergy =
    archetype === 'US_ENERGY_UTIL' &&
    /oil|gas|coal|mining|metal/i.test(sectorProfile.damodaranIndustry);
  const effectiveTermCapPct = isCyclicalCommodityEnergy
    ? Math.min(2.25, macro.terminalGrowthCapPct)
    : macro.terminalGrowthCapPct;
  const baseTermGrowthPct = Math.min(
    effectiveTermCapPct,
    Math.max(isCyclicalCommodityEnergy ? 1.75 : 2.25, wacc.waccPct - 2.5)
  );
  const baseTermGrowthDec = baseTermGrowthPct / 100;

  // Compute multiples
  const peTtm = ttm.net_income && ttm.net_income > 0 ? marketCapUsd / ttm.net_income : null;
  const evToEbitda = !isBankOrIns && ttm.ebitda && ttm.ebitda > 0 ? evUsd / ttm.ebitda : null;
  const evToSales = !isBankOrIns && ttm.revenue && ttm.revenue > 0 ? evUsd / ttm.revenue : null;
  const pb = ttm.total_equity && ttm.total_equity > 0 ? marketCapUsd / ttm.total_equity : null;
  const pToTbv =
    ttm.tangible_book_value && ttm.tangible_book_value > 0
      ? marketCapUsd / ttm.tangible_book_value
      : null;
  const pToFfo = ttm.ffo && ttm.ffo > 0 ? marketCapUsd / ttm.ffo : null;
  const sbcAdjFcfYieldPct =
    sbcAudit.fcfSbcAdjustedUsd !== null && marketCapUsd > 0
      ? (sbcAudit.fcfSbcAdjustedUsd / marketCapUsd) * 100
      : null;

  const { gStartDec, gMidDec, rawHistoricalGrowthDec } = estimateExplicitGrowthProfile({
    ttm,
    annualHistory,
    archetype,
    isCyclicalCommodityEnergy,
    roicPct: forensic.roicPct,
    waccPct: wacc.waccPct,
    peTtm,
    forwardPe: input.forwardPe ?? null,
    terminalGrowthDec: baseTermGrowthDec,
  });

  let modelName = '';
  let formulaDisplay = '';
  let pvFairValueUsd = priceUsd;
  let dcfSummary: UsDcfSummary | null = null;
  let normalizedDcfBaseFcf = sbcAudit.fcfSbcAdjustedUsd ?? sbcAudit.fcfGaapUsd ?? 0;

  if (archetype === 'US_BANK') {
    modelName = 'Artık Getiri (P/TBV) & Özsermaye Getirisi Modeli';
    formulaDisplay = '70% Warranted P/TBV [(ROTE - g)/(Ke - g)] + 30% Kalibre F/K';
    const tbv = Math.max(
      1,
      ttm.tangible_book_value && ttm.tangible_book_value > 0
        ? ttm.tangible_book_value
        : ttm.total_equity ?? marketCapUsd * 0.6
    );
    const rote = ttm.net_income && tbv > 0 ? Math.min(0.25, Math.max(0.03, ttm.net_income / tbv)) : 0.11;
    const g = Math.min(0.03, keDec - 0.025);
    const fairPTbv = Math.min(3.1, Math.max(0.6, (rote - g) / Math.max(0.025, keDec - g)));
    const tbvVal = tbv * fairPTbv;

    const qualityMult = Math.min(1.25, Math.max(0.75, rote / Math.max(0.06, keDec)));
    const peVal =
      ttm.net_income && ttm.net_income > 0
        ? ttm.net_income * sectorProfile.benchmarkPe * Math.sqrt(qualityMult)
        : tbvVal;

    pvFairValueUsd = (0.70 * tbvVal + 0.30 * peVal) / shares;
  } else if (archetype === 'US_INSURANCE') {
    modelName = 'Warranted PD/DD (ROE vs Ke) & Kazanç Gücü Modeli';
    formulaDisplay = '70% Warranted P/BV [(ROE - g)/(Ke - g)] + 30% Kalibre F/K';
    const eq = Math.max(1, ttm.total_equity ?? marketCapUsd * 0.6);
    const roe = ttm.net_income && eq > 0 ? Math.min(0.24, Math.max(0.03, ttm.net_income / eq)) : 0.11;
    const g = Math.min(0.028, keDec - 0.025);
    const fairPb = Math.min(2.8, Math.max(0.65, (roe - g) / Math.max(0.025, keDec - g)));
    const bvVal = eq * fairPb;

    const qualityMult = Math.min(1.25, Math.max(0.75, roe / Math.max(0.06, keDec)));
    const peVal =
      ttm.net_income && ttm.net_income > 0
        ? ttm.net_income * sectorProfile.benchmarkPe * Math.sqrt(qualityMult)
        : bvVal;

    pvFairValueUsd = (0.70 * bvVal + 0.30 * peVal) / shares;
  } else if (archetype === 'US_REIT') {
    modelName = 'ABD GYO P/FFO & AFFO Tahvil Makası Modeli';
    formulaDisplay = 'Adil Değer = Hisse Başı FFO × Faiz-Kalibreli Hedef P/FFO';
    const ffo =
      ttm.ffo && ttm.ffo > 0
        ? ttm.ffo
        : ttm.operating_cash_flow && ttm.operating_cash_flow > 0
        ? ttm.operating_cash_flow
        : marketCapUsd * 0.06;
    const ffoPerShare = ffo / shares;
    const growthBonus = Math.min(2.0, Math.max(-1.5, (gStartDec - 0.04) * 20));
    const targetPFfo = Math.max(
      10.5,
      Math.min(22.0, sectorProfile.benchmarkPFfo - (macro.riskFreeRatePct - 4.0) * 1.1 + growthBonus)
    );
    pvFairValueUsd = Math.max(0.5, ffoPerShare * targetPFfo);
  } else {
    // Operating Companies: US_TECH, US_CORE, US_ENERGY_UTIL
    modelName =
      archetype === 'US_TECH'
        ? '10Y 2-Aşamalı SBC-Adjusted FCFF DCF & Kalite Çarpanı'
        : archetype === 'US_ENERGY_UTIL'
        ? '10Y SBC-Adjusted FCFF DCF + Sektörel EV/EBITDA'
        : '10Y 2-Aşamalı SBC-Adjusted FCFF DCF + Göreceli Çarpan';
    formulaDisplay = 'EV = Σ(t=1..10) FCFF_Owner / (1+WACC)^t + TV_Gordon';

    const rawOwnerFcf = sbcAudit.fcfSbcAdjustedUsd ?? 0;
    const taxDec = wacc.effectiveTaxRatePct / 100;
    // Under US GAAP (ASC 718), operating_income already deducts SBC; do not double-deduct it here
    const ownerNopat =
      ttm.operating_income !== null
        ? Math.max(0, ttm.operating_income * (1 - taxDec))
        : 0;
    const da = Math.max(1, ttm.depreciation_amortization ?? 0);
    const capex = ttm.capex ?? 0;
    const capexIntensity = ttm.revenue && ttm.revenue > 0 ? capex / ttm.revenue : 0;

    const steadyRoicDec = Math.min(
      0.35,
      Math.max(waccDec + 0.03, ((forensic.roicPct ?? 15) / 100) * 0.72)
    );

    // Damodaran Growth-CapEx Surge Normalization: ONLY for capital-intensive (CapEx >= 10% of rev), profitable, positive-EVA compounders
    const isGrowthCapexSurge =
      (forensic.roicPct ?? 0) > wacc.waccPct + 5 &&
      (ttm.net_income ?? 0) > 0 &&
      (ttm.operating_cash_flow ?? 0) > 0 &&
      ownerNopat > 0 &&
      capexIntensity >= 0.10 &&
      capex > 1.85 * da &&
      rawOwnerFcf < 0.78 * ownerNopat;

    let baseFcfToProject = rawOwnerFcf;
    if (isGrowthCapexSurge) {
      const steadyReinvRate = Math.min(0.40, Math.max(0.10, gMidDec / steadyRoicDec));
      const steadyOwnerFcf = ownerNopat * (1 - steadyReinvRate);
      const blendedNormalized = Math.min(
        ownerNopat * 0.90,
        0.20 * Math.max(0, rawOwnerFcf) + 0.80 * steadyOwnerFcf
      );
      baseFcfToProject = Math.max(rawOwnerFcf, blendedNormalized);
    }
    normalizedDcfBaseFcf = baseFcfToProject;

    const dcfEq =
      baseFcfToProject > 0
        ? computeTenYearTwoStageDcfEquityValue({
            baseFcf: baseFcfToProject,
            growthStartDec: gStartDec,
            growthMidDec: gMidDec,
            waccDec,
            terminalGrowthDec: baseTermGrowthDec,
            cashAndInv,
            totalDebt,
          })
        : null;

    // Quality & Growth calibrated US sub-sector multiples
    const evaPts = Math.min(35, Math.max(-15, forensic.evaSpreadPct ?? 0));
    const qualityGrowthMultiplier = Math.min(
      1.36,
      Math.max(0.72, 1 + 0.006 * evaPts + 0.75 * (gStartDec - 0.07))
    );

    const targetEvEbitda = sectorProfile.benchmarkEvToEbitda * qualityGrowthMultiplier;
    const targetPe = sectorProfile.benchmarkPe * qualityGrowthMultiplier;

    const ebitdaEq =
      ttm.ebitda && ttm.ebitda > 0
        ? Math.max(0, ttm.ebitda * targetEvEbitda + cashAndInv - totalDebt)
        : null;
    // Guard against non-operating one-off gains inflating net_income above operating_income
    const coreEarningsForPe =
      ttm.net_income && ttm.net_income > 0
        ? ttm.operating_income !== null && ttm.operating_income > 0 && ttm.net_income > ttm.operating_income
          ? ownerNopat
          : ttm.net_income
        : null;
    const peEq = coreEarningsForPe && coreEarningsForPe > 0 ? coreEarningsForPe * targetPe : null;

    const multParts = [ebitdaEq, peEq].filter((v): v is number => v !== null && v > 0);
    const multAvg =
      multParts.length > 0 ? multParts.reduce((a, b) => a + b, 0) / multParts.length : null;

    const dcfWeight = isCyclicalCommodityEnergy ? 0.45 : archetype === 'US_ENERGY_UTIL' ? 0.55 : 0.70;
    if (dcfEq !== null && dcfEq > 0) {
      const relEq = multAvg ?? dcfEq;
      pvFairValueUsd = (dcfWeight * dcfEq + (1 - dcfWeight) * relEq) / shares;
    } else if (multAvg !== null && multAvg > 0) {
      pvFairValueUsd = (multAvg * 0.80) / shares;
    } else {
      pvFairValueUsd = priceUsd * 0.70;
    }

    dcfSummary = {
      horizonYears: 10,
      explicitGrowthStartPct: Number((gStartDec * 100).toFixed(1)),
      explicitGrowthEndPct: Number((gMidDec * 100).toFixed(1)),
      terminalGrowthPct: Number(baseTermGrowthPct.toFixed(2)),
      waccPct: wacc.waccPct,
      steadyRoicPct: Number((steadyRoicDec * 100).toFixed(1)),
      baseOwnerFcfUsd: rawOwnerFcf,
      normalizedOwnerFcfUsd: baseFcfToProject,
      isCapexCycleNormalized: isGrowthCapexSurge,
      dcfFairValuePerShareUsd: dcfEq !== null ? Number((dcfEq / shares).toFixed(2)) : null,
      relativeFairValuePerShareUsd: multAvg !== null ? Number((multAvg / shares).toFixed(2)) : null,
    };
  }

  // EVA / Value Trap Haircut (AGENTS.md mandatory compliance)
  if (forensic.isCapitalErosion && !forensic.isValueTrap) {
    pvFairValueUsd *= 0.90;
  } else if (forensic.isValueTrap) {
    pvFairValueUsd *= 0.75;
  }

  pvFairValueUsd = Math.max(0.1, Number(pvFairValueUsd.toFixed(2)));
  const divYieldDec = Math.max(0, (sbcAudit.dividendYieldPct ?? 0) / 100);
  const forwardCarry = Math.min(0.14, Math.max(0.03, keDec - divYieldDec));
  const targetPrice12mUsd = Number((pvFairValueUsd * (1 + forwardCarry)).toFixed(2));
  const bearPriceUsd = Number((pvFairValueUsd * 0.78).toFixed(2));
  const bullPriceUsd = Number((targetPrice12mUsd * 1.20).toFixed(2));

  const upsidePct = ((targetPrice12mUsd - priceUsd) / priceUsd) * 100;
  const marginOfSafetyPct = ((pvFairValueUsd - priceUsd) / pvFairValueUsd) * 100;

  // Rule of 40 for US_TECH (uses normalized owner FCF during heavy CapEx surge cycles)
  let ruleOf40Pct: number | null = null;
  if (archetype === 'US_TECH' && ttm.revenue && ttm.revenue > 0 && sbcAudit.fcfSbcAdjustedUsd !== null) {
    const ruleFcf = dcfSummary?.isCapexCycleNormalized ? normalizedDcfBaseFcf : sbcAudit.fcfSbcAdjustedUsd;
    const fcfMarginPct = (ruleFcf / ttm.revenue) * 100;
    ruleOf40Pct = Number((rawHistoricalGrowthDec * 100 + fcfMarginPct).toFixed(1));
  }

  // 5x5 Sensitivity Matrix (Nominal USD WACC x Terminal Growth)
  const waccOffsets = [-1.5, -0.75, 0, 0.75, 1.5];
  const waccSteps = waccOffsets.map((d) => Number(Math.max(4.5, wacc.waccPct + d).toFixed(2)));
  const growthSteps = [1.5, 2.0, 2.5, 3.0, 3.5];

  const cells: UsSensitivityCell[][] = waccSteps.map((wPct) =>
    growthSteps.map((gPct) => {
      if (wPct <= gPct + 0.25) {
        return {
          waccPct: wPct,
          terminalGrowthPct: gPct,
          fairValueUsd: null,
          upsidePct: null,
          isSingularity: true,
        };
      }
      let fv: number;
      if (
        normalizedDcfBaseFcf > 0 &&
        archetype !== 'US_BANK' &&
        archetype !== 'US_INSURANCE' &&
        archetype !== 'US_REIT'
      ) {
        const eq = computeTenYearTwoStageDcfEquityValue({
          baseFcf: normalizedDcfBaseFcf,
          growthStartDec: gStartDec,
          growthMidDec: Math.max(gPct / 100, gMidDec),
          waccDec: wPct / 100,
          terminalGrowthDec: gPct / 100,
          cashAndInv,
          totalDebt,
        });
        fv = eq !== null ? eq / shares : pvFairValueUsd;
      } else {
        const baseSpread = Math.max(1.0, wacc.waccPct - baseTermGrowthPct);
        const cellSpread = Math.max(0.5, wPct - gPct);
        fv = pvFairValueUsd * Math.min(2.2, Math.max(0.45, baseSpread / cellSpread));
      }
      fv = Number(Math.max(0.1, fv).toFixed(2));
      return {
        waccPct: wPct,
        terminalGrowthPct: gPct,
        fairValueUsd: fv,
        upsidePct: Number((((fv - priceUsd) / priceUsd) * 100).toFixed(1)),
        isSingularity: false,
      };
    })
  );

  // Scoring (0-100) across 4 Pillars + Valuation (Sector-Aware & Monotonic with Decision)
  let score = 52;
  if (upsidePct >= 30) score += 20;
  else if (upsidePct >= 18) score += 15;
  else if (upsidePct >= 10) score += 10;
  else if (upsidePct >= 0) score += 3;
  else if (upsidePct >= -10) score -= 6;
  else if (upsidePct >= -20) score -= 16;
  else score -= 26;

  if (forensic.evaSpreadPct !== null) {
    if (forensic.evaSpreadPct >= 8) score += 15;
    else if (forensic.evaSpreadPct >= 3) score += 10;
    else if (forensic.evaSpreadPct >= 0) score += 5;
    else score -= 12;
  }

  if (isBankOrIns) {
    if ((ttm.net_income ?? 0) > 0) score += 8;
    else score -= 15;
  } else if (archetype === 'US_REIT') {
    if ((ttm.ffo ?? 0) > 0) score += 8;
    else score -= 12;
  } else {
    if (sbcAudit.fcfSbcAdjustedUsd !== null && sbcAudit.fcfSbcAdjustedUsd > 0) score += 8;
    else if (dcfSummary?.isCapexCycleNormalized && (ttm.operating_cash_flow ?? 0) > 0) score += 4;
    else score -= 12;
  }

  if ((sbcAudit.totalShareholderYieldPct ?? 0) >= 2.5) score += 5;
  else if ((sbcAudit.totalShareholderYieldPct ?? 0) > 0.5) score += 2;

  if (sbcAudit.isDebtFundedBuyback) score -= 8;
  if (forensic.isWcValueTrap) score -= 15;
  if ((ttm.net_income ?? 0) < 0) score = Math.min(score, 44); // Loss-maker score cap

  if (forensic.piotroskiScore !== null) {
    if (forensic.piotroskiScore >= 7) score += 6;
    else if (forensic.piotroskiScore <= 3) score -= 8;
  }
  score = Math.min(97, Math.max(10, Math.round(score)));

  let rawDecision: 'AL' | 'NÖTR' | 'ALMA' = 'NÖTR';
  if (score >= 65 && upsidePct >= 12) rawDecision = 'AL';
  else if (score <= 44 || upsidePct <= -22) rawDecision = 'ALMA';

  let finalDecision = rawDecision;
  let overrideApplied = false;
  let overrideReason: string | null = null;

  // AGENTS.md Mandatory Overrides: Prevent "AL" on Value Traps / Negative EVA / Loss Makers
  if (rawDecision === 'AL' && (forensic.valueTrapSeverity === 'CRITICAL' || (ttm.net_income ?? 0) < 0)) {
    finalDecision = 'ALMA';
    overrideApplied = true;
    overrideReason =
      'Kritik Değer Tuzağı (WC veya SBC nakit maskelemesi / net zarar) nedeniyle AL kararı ALMA olarak sınırlandı.';
  } else if (rawDecision === 'AL' && (forensic.isCapitalErosion || forensic.valueTrapSeverity === 'HIGH')) {
    finalDecision = 'NÖTR';
    overrideApplied = true;
    overrideReason =
      'Negatif EVA Makası veya Yüksek Değer Tuzağı riski nedeniyle AL kararı NÖTR olarak sınırlandı.';
  }

  // Strict score-band coherence so numeric score and decision badge never contradict each other
  if (finalDecision === 'ALMA') {
    score = Math.min(score, 44);
  } else if (finalDecision === 'NÖTR') {
    score = Math.min(64, Math.max(45, score));
  } else if (finalDecision === 'AL') {
    score = Math.max(65, score);
  }

  const probabilistic = computeProbabilisticEdge({
    priceUsd,
    bearUsd: bearPriceUsd,
    baseTargetUsd: targetPrice12mUsd,
    bullUsd: bullPriceUsd,
    forensic,
  });

  const duPont = computeDuPontUs(ttm);

  return {
    archetype,
    modelName,
    formulaDisplay,
    currentPriceUsd: Number(priceUsd.toFixed(2)),
    marketCapUsd,
    sharesUsed: Math.round(shares),
    pvFairValueUsd,
    targetPrice12mUsd,
    bearPriceUsd,
    bullPriceUsd,
    upsidePct: Number(upsidePct.toFixed(1)),
    marginOfSafetyPct: Number(marginOfSafetyPct.toFixed(1)),
    score,
    rawDecision,
    finalDecision,
    overrideApplied,
    overrideReason,
    ruleOf40Pct,
    dcfSummary,
    probabilistic,
    duPont,
    multiples: {
      peTtm: peTtm !== null ? Number(peTtm.toFixed(1)) : null,
      forwardPe: input.forwardPe ?? null,
      evToEbitda: evToEbitda !== null ? Number(evToEbitda.toFixed(1)) : null,
      evToSales: evToSales !== null ? Number(evToSales.toFixed(2)) : null,
      pb: pb !== null ? Number(pb.toFixed(2)) : null,
      pToTbv: pToTbv !== null ? Number(pToTbv.toFixed(2)) : null,
      pToFfo: pToFfo !== null ? Number(pToFfo.toFixed(1)) : null,
      sbcAdjFcfYieldPct: sbcAdjFcfYieldPct !== null ? Number(sbcAdjFcfYieldPct.toFixed(2)) : null,
      benchmarkEvToEbitda: sectorProfile.benchmarkEvToEbitda,
      benchmarkPe: sectorProfile.benchmarkPe,
      benchmarkPb: sectorProfile.benchmarkPb,
      benchmarkPFfo: sectorProfile.benchmarkPFfo,
    },
    sensitivityMatrix: {
      baseWaccPct: wacc.waccPct,
      baseGrowthPct: Number(baseTermGrowthPct.toFixed(2)),
      waccSteps,
      growthSteps,
      cells,
    },
  };
}

function fmtUsd(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs >= 1e12) return `${sign}$${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  return `${sign}$${abs.toFixed(2)}`;
}

function fmtPct(v: number | null | undefined): string {
  return v !== null && v !== undefined && Number.isFinite(v) ? `%${v.toFixed(1)}` : '—';
}

/**
 * Generates an institutional 7-Chapter (I..VII) US GAAP Turkish analyst report.
 * Pure cold financials, zero promotional fluff, 100% US-native.
 */
export function generateUsAlgorithmicReportMarkdown(bundle: UsTickerBundle): string {
  const { profile, valuation, wacc, sbcAndYield, forensic, ttm, annualHistory, quarterlyHistory, quote } = bundle;
  const isBankOrIns = profile.archetype === 'US_BANK' || profile.archetype === 'US_INSURANCE';
  const isReit = profile.archetype === 'US_REIT';

  const grossMargin = ttm.revenue && ttm.gross_profit !== null ? (ttm.gross_profit / ttm.revenue) * 100 : null;
  const opMargin = ttm.revenue && ttm.operating_income !== null ? (ttm.operating_income / ttm.revenue) * 100 : null;
  const netMargin = ttm.revenue && ttm.net_income !== null ? (ttm.net_income / ttm.revenue) * 100 : null;
  const liquidCash = getLiquidCash(ttm);
  const netDebt = (ttm.total_debt ?? 0) - liquidCash;

  const recentQs = quarterlyHistory.slice(-4);
  const qTableRows =
    recentQs.length > 0
      ? recentQs
          .map(
            (q) =>
              `| ${q.period} (${q.endDate}) | ${fmtUsd(q.revenue)} | ${fmtUsd(q.operating_income)} | ${fmtUsd(
                q.net_income
              )} | ${fmtUsd(q.operating_cash_flow)} |`
          )
          .join('\n')
      : `| TTM (${ttm.endDate}) | ${fmtUsd(ttm.revenue)} | ${fmtUsd(ttm.operating_income)} | ${fmtUsd(
          ttm.net_income
        )} | ${fmtUsd(ttm.operating_cash_flow)} |`;

  const annSlice = annualHistory.slice(-4);
  const annTableRows = annSlice
    .map(
      (a) =>
        `| ${a.period} | ${fmtUsd(a.revenue)} | ${fmtUsd(a.net_income)} | ${fmtUsd(a.fcf_gaap)} | ${fmtUsd(
          a.fcf_sbc_adjusted
        )} |`
    )
    .join('\n');

  const redTeamMd = forensic.bearCaseRisks.map((r, i) => `${i + 1}. ${r}`).join('\n');
  const consensusLine = quote?.consensus?.targetAvg
    ? `- **Wall Street Analist Konsensüsü:** Ortalama Hedef **$${quote.consensus.targetAvg.toFixed(2)}** (Alt: $${
        quote.consensus.targetLow?.toFixed(2) ?? '—'
      } | Medyan: $${quote.consensus.targetMedian?.toFixed(2) ?? '—'} | Üst: $${
        quote.consensus.targetHigh?.toFixed(2) ?? '—'
      } | Eğilim: ${quote.consensus.recommendationLabel})`
    : '';

  const dcfLine = valuation.dcfSummary
    ? `- **10 Yıllık İNA (DCF) Parametreleri:** Açık Büyüme Başlangıcı %${valuation.dcfSummary.explicitGrowthStartPct.toFixed(
        1
      )} → 5. Yıl %${valuation.dcfSummary.explicitGrowthEndPct.toFixed(
        1
      )} → Terminal Büyüme %${valuation.dcfSummary.terminalGrowthPct.toFixed(2)} | İNA Saf Hisse Değeri: **$${
        valuation.dcfSummary.dcfFairValuePerShareUsd?.toFixed(2) ?? '—'
      }**${
        valuation.dcfSummary.isCapexCycleNormalized
          ? ' *(Büyüme CapEx döngüsü Damodaran yeniden yatırım disipliniyle normalize edilmiştir)*'
          : ''
      }`
    : '';

  return `## I. Yönetici Özeti ve Değerleme Kararı

| Gösterge | Değer | Metodolojik Not |
| :--- | :--- | :--- |
| **Nihai Karar & Skor** | **${valuation.finalDecision}** (${valuation.score}/100) | ${
    valuation.overrideApplied && valuation.overrideReason ? valuation.overrideReason : '4 Boyutlu Adli Denetim Uyumlu'
  } |
| **Piyasa Fiyatı** | **$${valuation.currentPriceUsd.toFixed(2)}** | Piyasa Değeri: ${fmtUsd(valuation.marketCapUsd)} |
| **Bugünkü İçsel Değer (PV, t=0)** | **$${valuation.pvFairValueUsd.toFixed(2)}** | Emniyet Marjı: %${valuation.marginOfSafetyPct.toFixed(1)} |
| **12 Aylık Hedef Fiyat** | **$${valuation.targetPrice12mUsd.toFixed(2)}** | Getiri Potansiyeli: **${
    valuation.upsidePct >= 0 ? '+' : ''
  }%${valuation.upsidePct.toFixed(1)}** |
| **Senaryo Aralığı** | $${valuation.bearPriceUsd.toFixed(2)} – $${valuation.bullPriceUsd.toFixed(2)} | Olasılık Ağırlıklı E[V]: $${
    valuation.probabilistic?.expectedValueUsd.toFixed(2) ?? valuation.targetPrice12mUsd.toFixed(2)
  } |

- **Şirket & Borsa Kimliği:** ${profile.name} (${profile.exchange}:${profile.ticker}, SEC CIK: ${profile.cik}) — ${profile.sectorLabel}${profile.subSectorLabel ? ` / ${profile.subSectorLabel}` : ''}.
- **Değerleme Metodolojisi:** ${valuation.modelName} (\`${valuation.formulaDisplay}\`).
${consensusLine}

## II. Gelir Tablosu, Marj Dinamikleri ve Büyüme Kalitesi

- **TTM Gelir ve Kârlılık Özeti:** Son 12 aylık (TTM, bitiş: ${ttm.endDate}) US GAAP hasılat **${fmtUsd(
    ttm.revenue
  )}**, faaliyet kârı (EBIT) **${fmtUsd(ttm.operating_income)}** ve net dönem kârı **${fmtUsd(
    ttm.net_income
  )}** olarak gerçekleşmiştir.
- **Marj Yapısı:** Brüt kâr marjı **${fmtPct(grossMargin)}**, GAAP faaliyet marjı **${fmtPct(
    opMargin
  )}** ve net kâr marjı **${fmtPct(netMargin)}** düzeyindedir.${
    ttm.rd_expense ? ` Ar-Ge harcamaları TTM bazda **${fmtUsd(ttm.rd_expense)}** seviyesindedir.` : ''
  }

| Çeyrek Dönem | Hasılat | Faaliyet Kârı (EBIT) | Net Kâr | İşletme Nakit Akışı (OCF) |
| :--- | :---: | :---: | :---: | :---: |
${qTableRows}

## III. Sermaye Verimliliği, Nominal USD WACC ve EVA Analizi

- **Risksiz Faiz ve Piyasa Primi:** ABD 10 Yıllık Hazine Tahvili ($R_f$) **%${wacc.riskFreeRatePct.toFixed(
    2
  )}**, ABD Hisse Senedi Risk Primi (ERP) **%${wacc.erpPct.toFixed(2)}** baz alınmıştır.
- **Beta ve Özsermaye Maliyeti ($K_e$):** Damodaran *${wacc.damodaranIndustry}* endüstri betası (${wacc.unleveredBeta.toFixed(
    2
  )}) şirketin sermaye yapısıyla kaldıraca uyarlanarak nihai **${wacc.blendedBeta.toFixed(
    2
  )}** beta ve **%${wacc.costOfEquityPct.toFixed(2)}** USD özsermaye maliyeti hesaplanmıştır.
- **Sermaye Maliyeti ve EVA Makası:** ${
    isBankOrIns ? `Özsermaye maliyeti ($K_e$)` : `Nominal USD WACC`
  } **%${wacc.waccPct.toFixed(2)}** (Sentetik Kredi Notu: ${wacc.syntheticRating}, Efektif Vergi: %${wacc.effectiveTaxRatePct.toFixed(
    1
  )}) iken sermaye getirisi (**${isBankOrIns ? 'ROE' : isReit ? 'Nakit ROIC' : 'ROIC'}: ${fmtPct(
    forensic.roicPct
  )}**) olup **EVA Makası ${
    forensic.evaSpreadPct !== null
      ? `${forensic.evaSpreadPct >= 0 ? '+' : ''}${forensic.evaSpreadPct.toFixed(2)} puan`
      : '—'
  }** düzeyindedir.

## IV. Nakit Akışı Ayrıştırması ve SBC (Hisse Bazlı Ödeme) Denetimi

- **GAAP FCF vs. SBC-Düzeltmeli FCF (Sahip Kazancı):** TTM işletme nakit akışı **${fmtUsd(
    ttm.operating_cash_flow
  )}** ve yatırım harcamaları (CapEx) **${fmtUsd(ttm.capex)}** sonrası GAAP FCF **${fmtUsd(
    sbcAndYield.fcfGaapUsd
  )}** düzeyindedir. Hisse bazlı ödemeler (**SBC: ${fmtUsd(sbcAndYield.sbcUsd)}**, gelirin ${fmtPct(
    sbcAndYield.sbcToRevenuePct
  )}'i) gerçek ekonomik gider olarak düşüldüğünde **SBC-Düzeltmeli FCF ${fmtUsd(
    sbcAndYield.fcfSbcAdjustedUsd
  )}** olarak hesaplanmaktadır.
- **Hissedar Getirisi (Total Shareholder Yield):** Nakit temettü verimi **%${
    sbcAndYield.dividendYieldPct?.toFixed(2) ?? '0.00'
  }** ve seyreltme sonrası net hisse geri alım verimi **%${
    sbcAndYield.netBuybackYieldPct?.toFixed(2) ?? '0.00'
  }** ile toplam hissedar getirisi **%${
    sbcAndYield.totalShareholderYieldPct?.toFixed(2) ?? '0.00'
  }** seviyesindedir (Yıllık net pay adedi değişimi: %${
    sbcAndYield.shareDilutionYoYPct?.toFixed(2) ?? '0.00'
  }).

${
  annSlice.length > 0
    ? `| Yıllık Dönem | Hasılat | Net Kâr | GAAP FCF | SBC-Düzeltmeli FCF |
| :--- | :---: | :---: | :---: | :---: |
${annTableRows}`
    : ''
}

## V. Bilanço Sağlığı, Kaldıraç ve Likidite Yapısı

- **Nakit ve Borç Dengesi:** Toplam nakit ve menkul kıymetler **${fmtUsd(
    liquidCash
  )}**, toplam finansal borç **${fmtUsd(ttm.total_debt)}** ve net borç pozisyonu **${
    netDebt <= 0 ? `${fmtUsd(netDebt)} (Net Nakit)` : fmtUsd(netDebt)
  }** düzeyindedir.
- **Solvensi ve M&A Riski:** ${
    isBankOrIns
      ? `Toplam özkaynaklar ${fmtUsd(ttm.total_equity)} ve maddi özkaynak (TBV) ${fmtUsd(ttm.tangible_book_value)}`
      : `Net Borç / EBITDA ${
          netDebt <= 0 ? 'Net Nakit' : forensic.netDebtToEbitda !== null ? `${forensic.netDebtToEbitda.toFixed(2)}x` : '—'
        }, Goodwill / Toplam Aktif ${fmtPct(forensic.goodwillToAssetsPct)}`
  }, Piotroski F-Skoru **${forensic.piotroskiScore ?? '—'}/9**${
    forensic.altmanZScore !== null ? ` ve Altman Z-Skoru **${forensic.altmanZScore.toFixed(2)}**` : ''
  } olarak ölçülmüştür.

## VI. İçsel Değerleme Modeli, Çarpanlar ve Senaryo Analizi

${dcfLine}
- **Çarpan Kıyaslaması:** F/K (TTM) **${valuation.multiples.peTtm ?? '—'}x** (Sektör: ${
    valuation.multiples.benchmarkPe > 0 ? `${valuation.multiples.benchmarkPe}x` : '—'
  })${valuation.multiples.forwardPe ? `, İleri F/K **${valuation.multiples.forwardPe}x**` : ''}${
    !isBankOrIns
      ? `, FD/FAVÖK **${valuation.multiples.evToEbitda ?? '—'}x** (Sektör: ${valuation.multiples.benchmarkEvToEbitda}x), SBC-Adj FCF Verimi **%${
          valuation.multiples.sbcAdjFcfYieldPct?.toFixed(2) ?? '—'
        }**`
      : `, PD/DD **${valuation.multiples.pb ?? '—'}x**`
  }${isReit ? `, P/FFO **${valuation.multiples.pToFfo ?? '—'}x**` : ''}${
    valuation.ruleOf40Pct !== null ? `, Rule of 40: **%${valuation.ruleOf40Pct.toFixed(1)}**` : ''
  }.
- **Risk/Ödül Asimetrisi:** Ayı senaryosu **$${valuation.bearPriceUsd.toFixed(
    2
  )}**, Baz **$${valuation.targetPrice12mUsd.toFixed(2)}**, Boğa **$${valuation.bullPriceUsd.toFixed(
    2
  )}**; Asimetri oranı **${valuation.probabilistic?.asymmetryRatio.toFixed(2) ?? '1.00'}x** (${
    valuation.probabilistic?.edgeLabel ?? 'Dengeli'
  }).

## VII. Kırmızı Takım — Ayı Senaryosu ve Tezi Bozan Riskler

${redTeamMd}
`;
}

/**
 * Reconciles any previously saved US report with the latest US valuation, forensic,
 * Snowflake, and investment-thesis engines so saved items stay mathematically consistent.
 */
export function reconcileUsSavedReport(rep: UsSavedReport): UsSavedReport {
  if (!rep?.bundle?.ttm || !rep?.bundle?.profile || !rep?.bundle?.macro) return rep;
  try {
    const b = rep.bundle;
    const priceUsd = b.quote?.priceUsd && b.quote.priceUsd > 0 ? b.quote.priceUsd : rep.priceUsd;
    const sectorProfile = resolveUsSectorProfile(
      b.profile.sic,
      b.profile.sicDescription,
      b.profile.name
    );
    const shares = Math.max(1, b.ttm.diluted_shares ?? 1);
    const mcap =
      b.quote?.marketCapUsd && b.quote.marketCapUsd > 0 ? b.quote.marketCapUsd : priceUsd * shares;

    const wacc = computeUsNominalWacc({
      ttm: b.ttm,
      macro: b.macro,
      damodaranIndustry: sectorProfile.damodaranIndustry,
      marketCapUsd: mcap,
      marketBeta: b.quote?.beta ?? null,
      archetype: sectorProfile.archetype,
    });
    const sbcAndYield = computeUsSbcAndYieldAudit(
      b.ttm,
      b.annualHistory || [],
      mcap,
      sectorProfile.archetype
    );
    const forensic = computeUsForensic4PillarAudit(
      b.ttm,
      b.annualHistory || [],
      b.quarterlyHistory || [],
      wacc,
      sbcAndYield,
      sectorProfile.archetype,
      mcap
    );
    const valuation = computeUsValuation({
      priceUsd,
      ttm: b.ttm,
      annualHistory: b.annualHistory || [],
      sectorProfile,
      macro: b.macro,
      wacc,
      sbcAudit: sbcAndYield,
      forensic,
      forwardPe: b.quote?.forwardPe ?? null,
      marketCapOverrideUsd: mcap,
    });
    const updatedProfile = {
      ...b.profile,
      sectorLabel: sectorProfile.sectorLabel,
      subSectorLabel: sectorProfile.subSectorLabel,
      archetype: sectorProfile.archetype,
    };
    const snowflake = computeUsSnowflake({
      archetype: sectorProfile.archetype,
      ttm: b.ttm,
      annualHistory: b.annualHistory || [],
      quarterlyHistory: b.quarterlyHistory || [],
      wacc,
      sbcAndYield,
      forensic,
      valuation,
      quote: b.quote,
    });
    const thesis = synthesizeUsInvestmentThesis({
      profile: updatedProfile,
      ttm: b.ttm,
      wacc,
      sbcAndYield,
      forensic,
      valuation,
    });

    const nextBundle: UsTickerBundle = {
      ...b,
      profile: updatedProfile,
      wacc,
      sbcAndYield,
      forensic,
      valuation,
      snowflake,
      thesis,
    };
    const hasModernChapters = typeof rep.report === 'string' && rep.report.includes('## I.');
    const nextReportMd = hasModernChapters ? rep.report : generateUsAlgorithmicReportMarkdown(nextBundle);

    return {
      ...rep,
      sectorArchetype: sectorProfile.archetype,
      sectorLabel: sectorProfile.sectorLabel,
      priceUsd: valuation.currentPriceUsd,
      fairValueUsd: valuation.pvFairValueUsd,
      targetPrice12mUsd: valuation.targetPrice12mUsd,
      upsidePct: valuation.upsidePct,
      waccUsdPct: wacc.waccPct,
      roicPct: forensic.roicPct,
      sbcToRevenuePct: sbcAndYield.sbcToRevenuePct,
      totalShareholderYieldPct: sbcAndYield.totalShareholderYieldPct,
      decision: valuation.finalDecision,
      score: valuation.score,
      report: nextReportMd,
      bundle: nextBundle,
    };
  } catch {
    return rep;
  }
}
