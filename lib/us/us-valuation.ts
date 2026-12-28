import type {
  UsFinancialPeriod,
  UsForensic4PillarAudit,
  UsMacroSnapshot,
  UsSbcAndYieldAudit,
  UsSectorArchetype,
  UsSensitivityCell,
  UsSensitivityMatrix,
  UsTickerBundle,
  UsValuationResult,
  UsWaccBreakdown,
} from './types.ts';
import type { UsSectorProfile } from './us-sectors.ts';

function computeTwoStageDcfEquityValue(
  baseFcf: number,
  growthRateDec: number,
  waccDec: number,
  terminalGrowthDec: number,
  cashAndInv: number,
  totalDebt: number
): number | null {
  if (!Number.isFinite(baseFcf) || waccDec <= terminalGrowthDec + 0.005) return null;
  let pvExplicit = 0;
  let cf = baseFcf;
  // Fade growth linearly from explicit growthRateDec toward terminalGrowthDec over 5 years
  for (let yr = 1; yr <= 5; yr++) {
    const fade = growthRateDec - ((growthRateDec - terminalGrowthDec) * (yr - 1)) / 5;
    cf = cf * (1 + fade);
    pvExplicit += cf / Math.pow(1 + waccDec, yr);
  }
  const terminalCf = cf * (1 + terminalGrowthDec);
  const tv = terminalCf / (waccDec - terminalGrowthDec);
  const pvTerminal = tv / Math.pow(1 + waccDec, 5);
  const ev = pvExplicit + pvTerminal;
  return Math.max(0, ev + cashAndInv - totalDebt);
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
}

export function computeUsValuation(input: UsValuationInput): UsValuationResult {
  const { priceUsd, ttm, annualHistory, sectorProfile, macro, wacc, sbcAudit, forensic } = input;
  const archetype: UsSectorArchetype = sectorProfile.archetype;
  const shares = Math.max(1, ttm.diluted_shares ?? 1);
  const marketCapUsd = priceUsd * shares;

  const cashAndInv = (ttm.cash_and_equivalents ?? 0) + (ttm.short_term_investments ?? 0);
  const totalDebt = Math.max(0, ttm.total_debt ?? 0);
  const evUsd = Math.max(1, marketCapUsd + totalDebt - cashAndInv);

  // Estimate historical revenue CAGR for explicit DCF growth
  let revGrowthDec = 0.06;
  const validRevPeriods = annualHistory.filter((p) => p.revenue !== null && p.revenue > 0);
  if (validRevPeriods.length >= 2) {
    const latestRev = validRevPeriods[validRevPeriods.length - 1].revenue!;
    const baseRev = validRevPeriods[Math.max(0, validRevPeriods.length - 4)].revenue!;
    const yrs = Math.min(3, validRevPeriods.length - 1);
    if (baseRev > 0 && yrs > 0) {
      const cagr = Math.pow(latestRev / baseRev, 1 / yrs) - 1;
      revGrowthDec = Math.min(0.24, Math.max(-0.05, cagr));
    }
  }

  const waccDec = wacc.waccPct / 100;
  const keDec = wacc.costOfEquityPct / 100;
  const baseTermGrowthPct = Math.min(macro.terminalGrowthCapPct, Math.max(2.0, wacc.waccPct - 2.5));
  const baseTermGrowthDec = baseTermGrowthPct / 100;

  // Compute multiples
  const peTtm = ttm.net_income && ttm.net_income > 0 ? marketCapUsd / ttm.net_income : null;
  const evToEbitda = ttm.ebitda && ttm.ebitda > 0 ? evUsd / ttm.ebitda : null;
  const evToSales = ttm.revenue && ttm.revenue > 0 ? evUsd / ttm.revenue : null;
  const pb = ttm.total_equity && ttm.total_equity > 0 ? marketCapUsd / ttm.total_equity : null;
  const pToFfo = ttm.ffo && ttm.ffo > 0 ? marketCapUsd / ttm.ffo : null;
  const sbcAdjFcfYieldPct =
    sbcAudit.fcfSbcAdjustedUsd !== null && marketCapUsd > 0
      ? (sbcAudit.fcfSbcAdjustedUsd / marketCapUsd) * 100
      : null;

  let modelName = '';
  let formulaDisplay = '';
  let pvFairValueUsd = priceUsd;

  if (archetype === 'US_BANK') {
    modelName = 'Excess Return / Residual Income (P/TBV)';
    formulaDisplay = 'Fair P/TBV = (ROE - g) / (Ke - g) × Tangible Book Value';
    const tbv = Math.max(1, ttm.tangible_book_value ?? ttm.total_equity ?? marketCapUsd * 0.6);
    const roe = ttm.net_income && tbv > 0 ? Math.min(0.24, Math.max(0.02, ttm.net_income / tbv)) : 0.10;
    const g = Math.min(0.03, keDec - 0.02);
    const fairPTbv = Math.min(2.8, Math.max(0.55, (roe - g) / Math.max(0.02, keDec - g)));
    pvFairValueUsd = (tbv * fairPTbv) / shares;
  } else if (archetype === 'US_INSURANCE') {
    modelName = 'Warranted P/BV vs. ROE Model';
    formulaDisplay = 'Fair P/BV = (ROE - g) / (Ke - g) × Book Value';
    const eq = Math.max(1, ttm.total_equity ?? marketCapUsd * 0.6);
    const roe = ttm.net_income && eq > 0 ? Math.min(0.24, Math.max(0.03, ttm.net_income / eq)) : 0.11;
    const g = 0.025;
    const fairPb = Math.min(2.6, Math.max(0.6, (roe - g) / Math.max(0.02, keDec - g)));
    pvFairValueUsd = (eq * fairPb) / shares;
  } else if (archetype === 'US_REIT') {
    modelName = 'US REIT P/FFO & Yield Spread Model';
    formulaDisplay = 'Fair Value = (FFO × Hedef P/FFO) + Temettü Yayılımı';
    const ffo = ttm.ffo && ttm.ffo > 0 ? ttm.ffo : (ttm.operating_cash_flow ?? marketCapUsd * 0.06);
    const ffoPerShare = ffo / shares;
    const targetPFfo = Math.max(10, Math.min(22, sectorProfile.benchmarkPFfo - (macro.riskFreeRatePct - 4.0) * 1.2));
    pvFairValueUsd = Math.max(0.5, ffoPerShare * targetPFfo);
  } else if (archetype === 'US_ENERGY_UTIL') {
    modelName = 'EV/EBITDA + SBC-Adjusted FCF Karma Değerleme';
    formulaDisplay = '50% SBC-Adj DCF + 50% Hedef EV/EBITDA';
    const baseFcf = sbcAudit.fcfSbcAdjustedUsd ?? sbcAudit.fcfGaapUsd ?? 0;
    const dcfEq =
      baseFcf > 0
        ? computeTwoStageDcfEquityValue(baseFcf, Math.min(0.08, revGrowthDec), waccDec, baseTermGrowthDec, cashAndInv, totalDebt)
        : null;
    const ebitdaEq =
      ttm.ebitda && ttm.ebitda > 0
        ? Math.max(0, ttm.ebitda * sectorProfile.benchmarkEvToEbitda + cashAndInv - totalDebt)
        : null;
    const parts = [dcfEq, ebitdaEq].filter((v): v is number => v !== null && v > 0);
    pvFairValueUsd = parts.length > 0 ? parts.reduce((a, b) => a + b, 0) / parts.length / shares : priceUsd * 0.85;
  } else {
    // US_TECH and US_CORE
    modelName =
      archetype === 'US_TECH'
        ? '2-Aşamalı SBC-Adjusted FCFF DCF (Tech)'
        : '2-Aşamalı SBC-Adjusted FCFF DCF + Çarpan';
    formulaDisplay = 'EV = Σ FCFF_SBC_Adj / (1+WACC)^t + TV_Gordon';

    const baseFcf = sbcAudit.fcfSbcAdjustedUsd ?? 0;
    const dcfEq =
      baseFcf > 0
        ? computeTwoStageDcfEquityValue(
            baseFcf,
            revGrowthDec,
            waccDec,
            baseTermGrowthDec,
            cashAndInv,
            totalDebt
          )
        : null;

    const ebitdaEq =
      ttm.ebitda && ttm.ebitda > 0
        ? Math.max(0, ttm.ebitda * sectorProfile.benchmarkEvToEbitda + cashAndInv - totalDebt)
        : null;
    const peEq =
      ttm.net_income && ttm.net_income > 0 ? ttm.net_income * sectorProfile.benchmarkPe : null;

    if (dcfEq !== null && dcfEq > 0) {
      const multParts = [ebitdaEq, peEq].filter((v): v is number => v !== null && v > 0);
      const multAvg = multParts.length > 0 ? multParts.reduce((a, b) => a + b, 0) / multParts.length : dcfEq;
      pvFairValueUsd = (0.70 * dcfEq + 0.30 * multAvg) / shares;
    } else if (ebitdaEq !== null && ebitdaEq > 0) {
      pvFairValueUsd = (ebitdaEq * 0.80) / shares; // haircut when SBC-Adj FCF <= 0
    } else {
      pvFairValueUsd = priceUsd * 0.70;
    }
  }

  // EVA / Value Trap Haircut (AGENTS.md compliance)
  if (forensic.isCapitalErosion && !forensic.isValueTrap) {
    pvFairValueUsd *= 0.90;
  } else if (forensic.isValueTrap) {
    pvFairValueUsd *= 0.75;
  }

  pvFairValueUsd = Math.max(0.1, Number(pvFairValueUsd.toFixed(2)));
  const divYieldDec = Math.max(0, (sbcAudit.dividendYieldPct ?? 0) / 100);
  const targetPrice12mUsd = Number((pvFairValueUsd * (1 + Math.max(0.03, keDec - divYieldDec))).toFixed(2));
  const bearPriceUsd = Number((pvFairValueUsd * 0.78).toFixed(2));
  const bullPriceUsd = Number((targetPrice12mUsd * 1.18).toFixed(2));

  const upsidePct = ((targetPrice12mUsd - priceUsd) / priceUsd) * 100;
  const marginOfSafetyPct = ((pvFairValueUsd - priceUsd) / pvFairValueUsd) * 100;

  // Rule of 40 for US_TECH
  let ruleOf40Pct: number | null = null;
  if (archetype === 'US_TECH' && ttm.revenue && ttm.revenue > 0 && sbcAudit.fcfSbcAdjustedUsd !== null) {
    const fcfMarginPct = (sbcAudit.fcfSbcAdjustedUsd / ttm.revenue) * 100;
    ruleOf40Pct = Number((revGrowthDec * 100 + fcfMarginPct).toFixed(1));
  }

  // 5x5 Sensitivity Matrix (Nominal USD WACC x Terminal Growth)
  const waccOffsets = [-2.0, -1.0, 0, 1.0, 2.0];
  const waccSteps = waccOffsets.map((d) => Number(Math.max(4.5, wacc.waccPct + d).toFixed(2)));
  const growthSteps = [1.5, 2.0, 2.5, 3.0, 3.5];

  const baseFcfForMatrix = sbcAudit.fcfSbcAdjustedUsd ?? sbcAudit.fcfGaapUsd ?? 0;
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
      if (baseFcfForMatrix > 0 && archetype !== 'US_BANK' && archetype !== 'US_INSURANCE' && archetype !== 'US_REIT') {
        const eq = computeTwoStageDcfEquityValue(
          baseFcfForMatrix,
          revGrowthDec,
          wPct / 100,
          gPct / 100,
          cashAndInv,
          totalDebt
        );
        fv = eq !== null ? eq / shares : pvFairValueUsd;
      } else {
        // Scale PV Fair Value proportionally by Gordon factor ratio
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

  // Scoring (0-100) across 4 Pillars + Valuation
  let score = 50;
  if (upsidePct >= 25) score += 16;
  else if (upsidePct >= 10) score += 10;
  else if (upsidePct <= -15) score -= 14;
  else if (upsidePct < 0) score -= 6;

  if (forensic.evaSpreadPct !== null) {
    if (forensic.evaSpreadPct >= 6) score += 14;
    else if (forensic.evaSpreadPct >= 0) score += 6;
    else score -= 12;
  }
  if (sbcAudit.fcfSbcAdjustedUsd !== null && sbcAudit.fcfSbcAdjustedUsd > 0) score += 8;
  else score -= 12;

  if ((sbcAudit.totalShareholderYieldPct ?? 0) >= 3) score += 6;
  if (sbcAudit.isDebtFundedBuyback) score -= 8;
  if (forensic.isWcValueTrap) score -= 15;
  if (forensic.piotroskiScore !== null) {
    if (forensic.piotroskiScore >= 7) score += 6;
    else if (forensic.piotroskiScore <= 3) score -= 8;
  }
  score = Math.min(98, Math.max(8, Math.round(score)));

  let rawDecision: 'AL' | 'NÖTR' | 'ALMA' = 'NÖTR';
  if (score >= 68 && upsidePct >= 15) rawDecision = 'AL';
  else if (score <= 42 || upsidePct <= -15) rawDecision = 'ALMA';

  let finalDecision = rawDecision;
  let overrideApplied = false;
  let overrideReason: string | null = null;

  // AGENTS.md Mandatory Overrides: Prevent "AL" on Value Traps / Negative EVA
  if (rawDecision === 'AL' && forensic.valueTrapSeverity === 'CRITICAL') {
    finalDecision = 'ALMA';
    overrideApplied = true;
    overrideReason = 'Kritik Değer Tuzağı (WC veya SBC nakit maskelemesi) nedeniyle AL kararı ALMA olarak tırpanlandı.';
  } else if (rawDecision === 'AL' && (forensic.isCapitalErosion || forensic.valueTrapSeverity === 'HIGH')) {
    finalDecision = 'NÖTR';
    overrideApplied = true;
    overrideReason = 'Negatif EVA Makası veya Yüksek Değer Tuzağı riski nedeniyle AL kararı NÖTR olarak sınırlandı.';
  }

  return {
    archetype,
    modelName,
    formulaDisplay,
    currentPriceUsd: Number(priceUsd.toFixed(2)),
    marketCapUsd,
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
    multiples: {
      peTtm: peTtm !== null ? Number(peTtm.toFixed(1)) : null,
      forwardPe: input.forwardPe ?? null,
      evToEbitda: evToEbitda !== null ? Number(evToEbitda.toFixed(1)) : null,
      evToSales: evToSales !== null ? Number(evToSales.toFixed(2)) : null,
      pb: pb !== null ? Number(pb.toFixed(2)) : null,
      pToFfo: pToFfo !== null ? Number(pToFfo.toFixed(1)) : null,
      sbcAdjFcfYieldPct: sbcAdjFcfYieldPct !== null ? Number(sbcAdjFcfYieldPct.toFixed(2)) : null,
      benchmarkEvToEbitda: sectorProfile.benchmarkEvToEbitda,
      benchmarkPe: sectorProfile.benchmarkPe,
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

function fmtUsd(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return 'N/A';
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  return `${sign}$${abs.toFixed(2)}`;
}

/**
 * Generates an institutional US GAAP Turkish analyst report (100% US-native).
 */
export function generateUsAlgorithmicReportMarkdown(bundle: UsTickerBundle): string {
  const { profile, valuation, wacc, sbcAndYield, forensic, ttm } = bundle;
  const pillarsMd = forensic.pillars
    .map((p) => `- **${p.title} [${p.status}]:** ${p.summary}`)
    .join('\n');
  const redTeamMd = forensic.bearCaseRisks.map((r, i) => `${i + 1}. ${r}`).join('\n');

  return `## ${profile.ticker} (${profile.name}) — Kurumsal US GAAP Değerleme ve Adli Denetim Raporu

**Karar:** \`${valuation.finalDecision}\` | **Skor:** ${valuation.score}/100 | **Güncel Fiyat:** $${valuation.currentPriceUsd.toFixed(2)} | **12A Hedef Fiyat:** $${valuation.targetPrice12mUsd.toFixed(2)} (%${valuation.upsidePct >= 0 ? '+' : ''}${valuation.upsidePct.toFixed(1)})
**Sektör Arketipi:** ${profile.sectorLabel} (${profile.exchange}, CIK: ${profile.cik})

---

### 1. Yönetici Özeti & Değerleme Çerçevesi
- **Kullanılan Model:** ${valuation.modelName} (\`${valuation.formulaDisplay}\`)
- **Bugünkü İçsel Değer (PV, t=0):** $${valuation.pvFairValueUsd.toFixed(2)} | **Güvenlik Marjı:** %${valuation.marginOfSafetyPct.toFixed(1)}
- **Senaryo Bandı:** Ayı $${valuation.bearPriceUsd.toFixed(2)} | Baz $${valuation.targetPrice12mUsd.toFixed(2)} | Boğa $${valuation.bullPriceUsd.toFixed(2)}
${valuation.overrideApplied && valuation.overrideReason ? `- **Adli Tırpan Notu:** ${valuation.overrideReason}` : ''}

### 2. Nominal USD Sermaye Maliyeti (WACC)
- **10Y US Treasury ($R_f$):** %${wacc.riskFreeRatePct.toFixed(2)} | **US ERP:** %${wacc.erpPct.toFixed(2)}
- **Damodaran Endüstri:** ${wacc.damodaranIndustry} (Unlevered Beta: ${wacc.unleveredBeta.toFixed(2)}, Relevered/Blended Beta: ${wacc.blendedBeta.toFixed(2)})
- **Özsermaye Maliyeti ($K_e$):** %${wacc.costOfEquityPct.toFixed(2)} | **Sentetik Kredi Notu:** ${wacc.syntheticRating} (Vergi Sonrası $K_d$: %${wacc.afterTaxCostOfDebtPct.toFixed(2)})
- **Nominal USD WACC:** **%${wacc.waccPct.toFixed(2)}**

### 3. SBC-Düzeltmeli Serbest Nakit Akışı & Buyback Yield
- **TTM Gelir:** ${fmtUsd(ttm.revenue)} | **GAAP FCF:** ${fmtUsd(sbcAndYield.fcfGaapUsd)} | **SBC Gideri:** ${fmtUsd(sbcAndYield.sbcUsd)} (${sbcAndYield.sbcToRevenuePct !== null ? `%${sbcAndYield.sbcToRevenuePct.toFixed(1)} Gelir` : 'N/A'})
- **SBC-Düzeltmeli FCF (Owner Earnings):** **${fmtUsd(sbcAndYield.fcfSbcAdjustedUsd)}**
- **Hissedar Getirisi (Shareholder Yield):** Temettü %${sbcAndYield.dividendYieldPct?.toFixed(2) ?? '0.00'} + Net Geri Alım %${sbcAndYield.netBuybackYieldPct?.toFixed(2) ?? '0.00'} = **%${sbcAndYield.totalShareholderYieldPct?.toFixed(2) ?? '0.00'}**

### 4. Dört Boyutlu Adli Stres Matrisi (4-Pillar Forensic Matrix)
${pillarsMd}

### 5. Kırmızı Takım — Ayı Senaryosu & Değer Tuzağı Riskleri
${redTeamMd}
`;
}
