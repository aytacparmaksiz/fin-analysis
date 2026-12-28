import type {
  UsFinancialPeriod,
  UsForensic4PillarAudit,
  UsForensicPillar,
  UsSbcAndYieldAudit,
  UsSectorArchetype,
  UsWaccBreakdown,
} from './types.ts';

function fmtPct(v: number | null): string {
  return v !== null && Number.isFinite(v) ? `%${v.toFixed(1)}` : 'N/A';
}

function fmtX(v: number | null): string {
  return v !== null && Number.isFinite(v) ? `${v.toFixed(2)}x` : 'N/A';
}

function computePiotroskiUs(
  latest: UsFinancialPeriod,
  prev: UsFinancialPeriod | null
): number | null {
  if (!latest.total_assets || latest.total_assets <= 0) return null;
  let score = 0;
  const roa = latest.net_income !== null ? latest.net_income / latest.total_assets : null;
  const ocf = latest.operating_cash_flow;

  // 1. ROA > 0
  if (roa !== null && roa > 0) score += 1;
  // 2. OCF > 0
  if (ocf !== null && ocf > 0) score += 1;
  // 3. ROA improved YoY
  if (prev && prev.total_assets && prev.total_assets > 0 && prev.net_income !== null && roa !== null) {
    if (roa > prev.net_income / prev.total_assets) score += 1;
  }
  // 4. Accruals: OCF > Net Income
  if (ocf !== null && latest.net_income !== null && ocf > latest.net_income) score += 1;

  // 5. Leverage decreased YoY (Long-Term Debt / Assets)
  if (prev && prev.total_assets && prev.total_assets > 0) {
    const curLev = (latest.long_term_debt ?? latest.total_debt ?? 0) / latest.total_assets;
    const prevLev = (prev.long_term_debt ?? prev.total_debt ?? 0) / prev.total_assets;
    if (curLev <= prevLev) score += 1;
  }
  // 6. Current ratio improved
  if (
    latest.current_assets &&
    latest.current_liabilities &&
    prev?.current_assets &&
    prev?.current_liabilities
  ) {
    const curCr = latest.current_assets / latest.current_liabilities;
    const prevCr = prev.current_assets / prev.current_liabilities;
    if (curCr > prevCr) score += 1;
  }
  // 7. No share dilution
  if (prev?.diluted_shares && latest.diluted_shares && latest.diluted_shares <= prev.diluted_shares * 1.005) {
    score += 1;
  }
  // 8. Gross margin improved
  if (
    latest.gross_profit !== null &&
    latest.revenue &&
    prev?.gross_profit !== null &&
    prev?.revenue
  ) {
    if (latest.gross_profit / latest.revenue > prev.gross_profit / prev.revenue) score += 1;
  }
  // 9. Asset turnover improved
  if (latest.revenue && prev?.revenue && prev.total_assets) {
    if (latest.revenue / latest.total_assets > prev.revenue / prev.total_assets) score += 1;
  }

  return score;
}

function computeAltmanZ(ttm: UsFinancialPeriod, marketCapUsd: number, archetype: UsSectorArchetype): number | null {
  if (archetype === 'US_BANK' || archetype === 'US_INSURANCE') return null;
  if (!ttm.total_assets || ttm.total_assets <= 0 || !ttm.total_liabilities || ttm.total_liabilities <= 0) {
    return null;
  }
  const ta = ttm.total_assets;
  const wc = (ttm.current_assets ?? 0) - (ttm.current_liabilities ?? 0);
  const re = ttm.retained_earnings ?? 0;
  const ebit = ttm.operating_income ?? 0;
  const sales = ttm.revenue ?? 0;
  const tl = ttm.total_liabilities;

  const z =
    1.2 * (wc / ta) +
    1.4 * (re / ta) +
    3.3 * (ebit / ta) +
    0.6 * (marketCapUsd / tl) +
    1.0 * (sales / ta);
  return Number.isFinite(z) ? Number(z.toFixed(2)) : null;
}

export function computeUsForensic4PillarAudit(
  ttm: UsFinancialPeriod,
  annualHistory: UsFinancialPeriod[],
  quarterlyHistory: UsFinancialPeriod[],
  wacc: UsWaccBreakdown,
  sbcAudit: UsSbcAndYieldAudit,
  archetype: UsSectorArchetype,
  marketCapUsd: number
): UsForensic4PillarAudit {
  const rev = ttm.revenue;
  const grossMarginPct = rev && ttm.gross_profit !== null ? (ttm.gross_profit / rev) * 100 : null;
  const opMarginPct = rev && ttm.operating_income !== null ? (ttm.operating_income / rev) * 100 : null;
  const sbcAdjOpMarginPct =
    rev && ttm.operating_income !== null
      ? ((ttm.operating_income - (ttm.sbc ?? 0)) / rev) * 100
      : null;
  const netMarginPct = rev && ttm.net_income !== null ? (ttm.net_income / rev) * 100 : null;

  // Pillar 1: Profitability Trend (4-8 quarters)
  const recentQs = quarterlyHistory.slice(-4);
  const lossQuarters = recentQs.filter((q) => q.net_income !== null && q.net_income < 0).length;
  const latestAnn = annualHistory.length >= 1 ? annualHistory[annualHistory.length - 1] : null;
  const prevAnn = annualHistory.length >= 2 ? annualHistory[annualHistory.length - 2] : null;
  const revGrowthYoYPct =
    latestAnn?.revenue && prevAnn?.revenue && prevAnn.revenue > 0
      ? ((latestAnn.revenue - prevAnn.revenue) / prevAnn.revenue) * 100
      : null;

  let marginDeltaBps: number | null = null;
  if (latestAnn?.operating_income !== null && latestAnn?.revenue && prevAnn?.operating_income !== null && prevAnn?.revenue) {
    marginDeltaBps =
      ((latestAnn.operating_income / latestAnn.revenue) - (prevAnn.operating_income / prevAnn.revenue)) * 10000;
  }

  const p1Status: UsForensicPillar['status'] =
    lossQuarters >= 3 || (netMarginPct !== null && netMarginPct < 0)
      ? 'CRITICAL'
      : (marginDeltaBps !== null && marginDeltaBps < -250) || lossQuarters >= 1
      ? 'WARNING'
      : opMarginPct !== null && opMarginPct >= 15
      ? 'STRONG'
      : 'NEUTRAL';

  const pillar1: UsForensicPillar = {
    id: 'PROFITABILITY',
    title: '1. Gelir Tablosu & Kârlılık Trendi',
    status: p1Status,
    summary:
      p1Status === 'CRITICAL'
        ? `Son 4 çeyreğin ${lossQuarters}'ünde net zarar ve negatif marj baskısı tespit edildi.`
        : p1Status === 'WARNING'
        ? `Faaliyet marjında yıllık ${marginDeltaBps !== null ? Math.round(marginDeltaBps) : 0} bps daralma veya dönemsel kâr dalgalanması.`
        : `US GAAP faaliyet marjı ${fmtPct(opMarginPct)} (SBC-düzeltmeli: ${fmtPct(sbcAdjOpMarginPct)}).`,
    metrics: [
      { label: 'Yıllık Gelir Büyümesi', value: fmtPct(revGrowthYoYPct) },
      { label: 'Brüt Kâr Marjı (TTM)', value: fmtPct(grossMarginPct) },
      { label: 'Faaliyet Marjı (GAAP / SBC-Adj)', value: `${fmtPct(opMarginPct)} / ${fmtPct(sbcAdjOpMarginPct)}` },
      { label: 'Net Kâr Marjı (TTM)', value: fmtPct(netMarginPct) },
    ],
  };

  // Pillar 2: Capital Efficiency & EVA (ROIC vs Nominal USD WACC)
  const taxRate = wacc.effectiveTaxRatePct / 100;
  const nopat = ttm.operating_income !== null ? ttm.operating_income * (1 - taxRate) : null;
  const cashAndInv = (ttm.cash_and_equivalents ?? 0) + (ttm.short_term_investments ?? 0);
  const investedCapital =
    ttm.total_equity !== null ? Math.max(1, ttm.total_equity + (ttm.total_debt ?? 0) - cashAndInv) : null;
  const roicPct =
    nopat !== null && investedCapital !== null && investedCapital > 0
      ? (nopat / investedCapital) * 100
      : null;
  const evaSpreadPct = roicPct !== null ? roicPct - wacc.waccPct : null;
  const isCapitalErosion = evaSpreadPct !== null && evaSpreadPct < 0;

  const p2Status: UsForensicPillar['status'] =
    roicPct !== null && roicPct < 0
      ? 'CRITICAL'
      : isCapitalErosion
      ? 'WARNING'
      : evaSpreadPct !== null && evaSpreadPct >= 5
      ? 'STRONG'
      : 'NEUTRAL';

  const pillar2: UsForensicPillar = {
    id: 'CAPITAL_EFFICIENCY',
    title: '2. Sermaye Verimliliği & EVA Makası',
    status: p2Status,
    summary: isCapitalErosion
      ? `Sermaye Erozyonu: ROIC (${fmtPct(roicPct)}), Nominal USD WACC (%${wacc.waccPct.toFixed(2)}) altında.`
      : `Değer Yaratımı: EVA makası ${evaSpreadPct !== null ? `+${evaSpreadPct.toFixed(2)}%` : 'N/A'} seviyesinde.`,
    metrics: [
      { label: 'ROIC (TTM)', value: fmtPct(roicPct) },
      { label: 'Nominal USD WACC', value: `%${wacc.waccPct.toFixed(2)}` },
      { label: 'EVA Spread (ROIC - WACC)', value: evaSpreadPct !== null ? `${evaSpreadPct >= 0 ? '+' : ''}${evaSpreadPct.toFixed(2)}%` : 'N/A' },
      { label: 'Efektif ABD Vergi Oranı', value: `%${wacc.effectiveTaxRatePct.toFixed(1)}` },
    ],
  };

  // Pillar 3: Cash Flow Source Decomposition (WC Trap + SBC Inflation)
  const ocf = ttm.operating_cash_flow;
  const wcChange = ttm.working_capital_change;
  const wcShareOfOcfPct =
    ocf !== null && ocf > 0 && wcChange !== null ? (Math.max(0, wcChange) / ocf) * 100 : null;
  const isWcValueTrap =
    wcShareOfOcfPct !== null &&
    wcShareOfOcfPct >= 70 &&
    ttm.net_income !== null &&
    ttm.net_income <= 0;

  const p3Status: UsForensicPillar['status'] =
    isWcValueTrap || (sbcAudit.fcfSbcAdjustedUsd !== null && sbcAudit.fcfSbcAdjustedUsd < 0)
      ? 'CRITICAL'
      : (sbcAudit.sbcToOcfPct !== null && sbcAudit.sbcToOcfPct >= 40) || sbcAudit.isDebtFundedBuyback
      ? 'WARNING'
      : sbcAudit.fcfSbcAdjustedUsd !== null && sbcAudit.fcfSbcAdjustedUsd > 0
      ? 'STRONG'
      : 'NEUTRAL';

  const pillar3: UsForensicPillar = {
    id: 'CASH_FLOW_SOURCE',
    title: '3. Nakit Akışı Kaynak Ayrıştırması',
    status: p3Status,
    summary: isWcValueTrap
      ? `İşletme Sermayesi Tuzağı: OCF'nin ${fmtPct(wcShareOfOcfPct)}'i işletme sermayesinden geliyor ve şirket net zararda.`
      : sbcAudit.isSbcValueTrap
      ? `SBC Nakit Maskelemesi: SBC/Gelir ${fmtPct(sbcAudit.sbcToRevenuePct)} — GAAP FCF ile gerçek sahip nakit akışı ayrışıyor.`
      : `Operasyonel nakit üretimi kaliteli; SBC-düzeltmeli FCF dönüşümü ${fmtPct(sbcAudit.fcfConversionPct)}.`,
    metrics: [
      { label: 'WC / OCF Payı', value: fmtPct(wcShareOfOcfPct) },
      { label: 'SBC / OCF Oranı', value: fmtPct(sbcAudit.sbcToOcfPct) },
      { label: 'SBC-Düzeltmeli FCF Dönüşümü', value: fmtPct(sbcAudit.fcfConversionPct) },
      { label: 'Net Buyback + Temettü Verimi', value: fmtPct(sbcAudit.totalShareholderYieldPct) },
    ],
  };

  // Pillar 4: Balance Sheet Health & Solvency
  const netDebt = (ttm.total_debt ?? 0) - cashAndInv;
  const netDebtToEbitda =
    ttm.ebitda !== null && ttm.ebitda > 0 ? netDebt / ttm.ebitda : null;
  const goodwillToAssetsPct =
    ttm.total_assets && ttm.total_assets > 0 && ttm.goodwill !== null
      ? (ttm.goodwill / ttm.total_assets) * 100
      : null;
  const piotroskiScore = computePiotroskiUs(latestAnn || ttm, prevAnn);
  const altmanZScore = computeAltmanZ(ttm, marketCapUsd, archetype);

  const p4Status: UsForensicPillar['status'] =
    (netDebtToEbitda !== null && netDebtToEbitda > 4.0) || (altmanZScore !== null && altmanZScore < 1.8)
      ? 'CRITICAL'
      : (goodwillToAssetsPct !== null && goodwillToAssetsPct > 40) ||
        (netDebtToEbitda !== null && netDebtToEbitda > 2.5)
      ? 'WARNING'
      : 'STRONG';

  const pillar4: UsForensicPillar = {
    id: 'BALANCE_SHEET',
    title: '4. Bilanço Sağlığı & Likidite',
    status: p4Status,
    summary:
      p4Status === 'CRITICAL'
        ? `Yüksek kaldıraç baskısı: Net Borç/FAVÖK ${fmtX(netDebtToEbitda)}, Altman Z ${altmanZScore ?? 'N/A'}.`
        : goodwillToAssetsPct !== null && goodwillToAssetsPct > 40
        ? `M&A Şişkinliği: Goodwill / Toplam Varlık ${fmtPct(goodwillToAssetsPct)} (%40 eşiği üzeri).`
        : `Sağlam bilanço: Net Borç/FAVÖK ${fmtX(netDebtToEbitda)}, Piotroski ${piotroskiScore ?? 'N/A'}/9.`,
    metrics: [
      { label: 'Net Borç / EBITDA', value: fmtX(netDebtToEbitda) },
      { label: 'Faiz Karşılama (ICR)', value: fmtX(wacc.interestCoverage) },
      { label: 'Goodwill / Aktif', value: fmtPct(goodwillToAssetsPct) },
      { label: 'Piotroski F / Altman Z', value: `${piotroskiScore ?? '-'}/9 | ${altmanZScore ?? '-'}` },
    ],
  };

  // Mandatory Red Team Bear Case & Value Trap Reasons (>= 3 concrete numeric reasons)
  const valueTrapReasons: string[] = [];
  if (isCapitalErosion && evaSpreadPct !== null && roicPct !== null) {
    valueTrapReasons.push(
      `Negatif EVA (Sermaye Erozyonu): ROIC %${roicPct.toFixed(1)} seviyesinde kalarak Nominal USD WACC (%${wacc.waccPct.toFixed(2)}) maliyetinin ${Math.abs(evaSpreadPct).toFixed(2)} puan altında seyrediyor.`
    );
  }
  if (isWcValueTrap && wcShareOfOcfPct !== null) {
    valueTrapReasons.push(
      `İşletme Sermayesi Kaynaklı Nakit Tuzağı: Faaliyet nakit akışının %${wcShareOfOcfPct.toFixed(1)}'i işletme sermayesi değişiminden geliyor ve şirket net zararda.`
    );
  }
  if (sbcAudit.isSbcValueTrap && sbcAudit.sbcToRevenuePct !== null) {
    valueTrapReasons.push(
      `Aşırı Hisse Bazlı Ödeme (SBC) Seyreltmesi: SBC/Gelir oranı %${sbcAudit.sbcToRevenuePct.toFixed(1)} seviyesinde; GAAP dışı nakit akışı gerçek sahip getirisini maskeliyor.`
    );
  }
  if (sbcAudit.isDebtFundedBuyback) {
    valueTrapReasons.push(
      `Borçla Finanse Edilen Geri Alım: Toplam sermaye iadesi (Buyback + Temettü) GAAP FCF'yi aşıyor ve net borç yıllık artış gösteriyor.`
    );
  }
  if (marginDeltaBps !== null && marginDeltaBps < -150) {
    valueTrapReasons.push(
      `Marj Daralması Baskısı: Yıllık US GAAP faaliyet marjı ${Math.abs(Math.round(marginDeltaBps))} bps geriledi (Güncel: ${fmtPct(opMarginPct)}).`
    );
  }
  if (goodwillToAssetsPct !== null && goodwillToAssetsPct > 35) {
    valueTrapReasons.push(
      `Goodwill Değer Düşüklüğü Riski: Toplam varlıkların %${goodwillToAssetsPct.toFixed(1)}'i Goodwill kaleminden oluşuyor; olası M&A değer düşüklüğü özkaynakları aşındırabilir.`
    );
  }
  if (netDebtToEbitda !== null && netDebtToEbitda > 2.5) {
    valueTrapReasons.push(
      `Kaldıraç ve Yeniden Finansman Riski: Net Borç/EBITDA ${netDebtToEbitda.toFixed(2)}x seviyesinde; %${wacc.riskFreeRatePct.toFixed(2)} 10Y UST ortamında faiz giderleri (${wacc.syntheticRating}) baskı yaratabilir.`
    );
  }

  // Always guarantee at least 3 concrete numeric Red Team bear-case bullets
  const bearCaseRisks: string[] = [...valueTrapReasons];
  const fallbackNumericBearPool: string[] = [
    `Faiz & İskonto Oranı Hassasiyeti: Nominal USD WACC %${wacc.waccPct.toFixed(2)} (10Y UST %${wacc.riskFreeRatePct.toFixed(2)}, Beta ${wacc.blendedBeta.toFixed(2)}) seviyesinde; +100 bps faiz artışı DCF içsel değerini doğrudan aşağı çeker.`,
    `SBC & Hisse Seyreltme Riski: TTM SBC yükü ${sbcAudit.sbcToRevenuePct !== null ? `gelirin %${sbcAudit.sbcToRevenuePct.toFixed(1)}'i` : 'mevcut'} düzeyinde olup SBC-düzeltmeli FCF (${fmtPct(sbcAudit.fcfConversionPct)} net kâr dönüşümü) çarpan genişlemesini sınırlayabilir.`,
    `Büyüme & Marj Normalizasyon Riski: Güncel faaliyet marjı ${fmtPct(opMarginPct)} ve gelir büyümesi ${fmtPct(revGrowthYoYPct)} seviyesinin makro yavaşlamada gerilemesi değerleme çarpanlarında daralmaya yol açabilir.`,
    `Bilanço & Likidite Tamponu: Net Borç/EBITDA ${fmtX(netDebtToEbitda)} ve Faiz Karşılama ${fmtX(wacc.interestCoverage)} (${wacc.syntheticRating} sentetik not) düzeyinde izlenmelidir.`,
  ];

  for (const item of fallbackNumericBearPool) {
    if (bearCaseRisks.length >= 3) break;
    if (!bearCaseRisks.some((r) => r.slice(0, 20) === item.slice(0, 20))) {
      bearCaseRisks.push(item);
    }
  }

  const isValueTrap = isWcValueTrap || sbcAudit.isSbcValueTrap || (isCapitalErosion && lossQuarters >= 2);
  const valueTrapSeverity: UsForensic4PillarAudit['valueTrapSeverity'] =
    isWcValueTrap || (sbcAudit.isSbcValueTrap && isCapitalErosion)
      ? 'CRITICAL'
      : isValueTrap
      ? 'HIGH'
      : isCapitalErosion || sbcAudit.isDebtFundedBuyback
      ? 'MODERATE'
      : 'NONE';

  return {
    pillars: [pillar1, pillar2, pillar3, pillar4],
    roicPct: roicPct !== null ? Number(roicPct.toFixed(2)) : null,
    evaSpreadPct: evaSpreadPct !== null ? Number(evaSpreadPct.toFixed(2)) : null,
    isCapitalErosion,
    wcShareOfOcfPct: wcShareOfOcfPct !== null ? Number(wcShareOfOcfPct.toFixed(1)) : null,
    isWcValueTrap,
    goodwillToAssetsPct: goodwillToAssetsPct !== null ? Number(goodwillToAssetsPct.toFixed(1)) : null,
    netDebtToEbitda: netDebtToEbitda !== null ? Number(netDebtToEbitda.toFixed(2)) : null,
    piotroskiScore,
    altmanZScore,
    isValueTrap,
    valueTrapSeverity,
    bearCaseRisks,
    valueTrapReasons,
  };
}
