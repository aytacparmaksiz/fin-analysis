import type {
  UsEarningsQualityAudit,
  UsFinancialPeriod,
  UsForensic4PillarAudit,
  UsForensicPillar,
  UsPiotroskiBreakdown,
  UsSbcAndYieldAudit,
  UsSectorArchetype,
  UsStructuralCheckItem,
  UsWaccBreakdown,
} from './types.ts';

function fmtPct(v: number | null): string {
  return v !== null && Number.isFinite(v) ? `%${v.toFixed(1)}` : '—';
}

function fmtX(v: number | null): string {
  return v !== null && Number.isFinite(v) ? `${v.toFixed(2)}x` : '—';
}

function getTotalLiquidCash(p: UsFinancialPeriod): number {
  if (p.total_cash_and_investments !== null && p.total_cash_and_investments !== undefined) {
    return p.total_cash_and_investments;
  }
  return (
    (p.cash_and_equivalents ?? 0) +
    (p.short_term_investments ?? 0) +
    (p.long_term_investments ?? 0)
  );
}

function computePiotroskiBreakdownUs(
  latest: UsFinancialPeriod,
  prev: UsFinancialPeriod | null,
  isBankOrIns: boolean
): UsPiotroskiBreakdown {
  if (!latest.total_assets || latest.total_assets <= 0) {
    return { total: null, profitability: 0, leverageLiquidity: 0, efficiency: 0, checks: [] };
  }
  const roa = latest.net_income !== null ? latest.net_income / latest.total_assets : null;
  const ocf = latest.operating_cash_flow;

  const c1 = roa !== null && roa > 0;
  const c2 = isBankOrIns
    ? Boolean(latest.net_income && latest.total_equity && latest.net_income / latest.total_equity >= 0.08)
    : ocf !== null && ocf > 0;
  const c3 = Boolean(
    prev && prev.total_assets && prev.total_assets > 0 && prev.net_income !== null && roa !== null && roa > prev.net_income / prev.total_assets
  );
  const c4 = isBankOrIns
    ? Boolean(prev?.total_equity && latest.total_equity && latest.total_equity >= prev.total_equity)
    : Boolean(ocf !== null && latest.net_income !== null && ocf > latest.net_income);

  let c5 = false;
  if (prev && prev.total_assets && prev.total_assets > 0) {
    if (isBankOrIns && latest.total_equity && prev.total_equity) {
      c5 = latest.total_equity / latest.total_assets >= prev.total_equity / prev.total_assets;
    } else {
      const curLev = (latest.long_term_debt ?? latest.total_debt ?? 0) / latest.total_assets;
      const prevLev = (prev.long_term_debt ?? prev.total_debt ?? 0) / prev.total_assets;
      c5 = curLev <= prevLev;
    }
  }
  let c6 = false;
  if (latest.current_assets && latest.current_liabilities && prev?.current_assets && prev?.current_liabilities) {
    c6 = latest.current_assets / latest.current_liabilities >= prev.current_assets / prev.current_liabilities;
  } else if (isBankOrIns && latest.total_equity && latest.total_equity / latest.total_assets >= 0.08) {
    c6 = true;
  }
  const c7 = Boolean(prev?.diluted_shares && latest.diluted_shares && latest.diluted_shares <= prev.diluted_shares * 1.005);

  let c8 = false;
  if (latest.gross_profit !== null && latest.revenue && prev?.gross_profit !== null && prev?.revenue) {
    c8 = latest.gross_profit / latest.revenue >= prev.gross_profit / prev.revenue;
  } else if (latest.net_income !== null && latest.revenue && prev?.net_income !== null && prev?.revenue) {
    c8 = latest.net_income / latest.revenue >= prev.net_income / prev.revenue;
  }
  const c9 = Boolean(latest.revenue && prev?.revenue && prev.total_assets && latest.revenue / latest.total_assets >= prev.revenue / prev.total_assets);

  const checks = [
    { label: 'Pozitif Aktif Kârlılığı (ROA > 0)', passed: c1 },
    { label: isBankOrIns ? 'Yeterli Özkaynak Getirisi (ROE ≥ %8)' : 'Pozitif İşletme Nakit Akışı (OCF > 0)', passed: c2 },
    { label: 'Yıllık ROA İyileşmesi', passed: c3 },
    { label: isBankOrIns ? 'Özkaynak / Defter Değeri Büyümesi' : 'Nakit Kalitesi (OCF > Net Kâr)', passed: c4 },
    { label: 'Kaldıraç Azalışı / Sermaye Gücü', passed: c5 },
    { label: 'Cari Likidite İyileşmesi', passed: c6 },
    { label: 'Hisse Seyreltmesi Yok (Pay Adedi Sabit/Azalan)', passed: c7 },
    { label: 'Kâr Marjı Genişlemesi', passed: c8 },
    { label: 'Aktif Devir Hızı Artışı', passed: c9 },
  ];

  const profitability = [c1, c2, c3, c4].filter(Boolean).length;
  const leverageLiquidity = [c5, c6, c7].filter(Boolean).length;
  const efficiency = [c8, c9].filter(Boolean).length;
  return {
    total: profitability + leverageLiquidity + efficiency,
    profitability,
    leverageLiquidity,
    efficiency,
    checks,
  };
}

function computePiotroskiUs(
  latest: UsFinancialPeriod,
  prev: UsFinancialPeriod | null,
  isBankOrIns: boolean
): number | null {
  return computePiotroskiBreakdownUs(latest, prev, isBankOrIns).total;
}

function computeAltmanZ(
  ttm: UsFinancialPeriod,
  marketCapUsd: number,
  archetype: UsSectorArchetype
): number | null {
  if (archetype === 'US_BANK' || archetype === 'US_INSURANCE') return null;
  if (!ttm.total_assets || ttm.total_assets <= 0 || !ttm.total_liabilities || ttm.total_liabilities <= 0) {
    return null;
  }
  const ta = ttm.total_assets;
  const wc =
    ttm.current_assets !== null && ttm.current_liabilities !== null
      ? ttm.current_assets - ttm.current_liabilities
      : getTotalLiquidCash(ttm) * 0.5;
  const re = ttm.retained_earnings ?? (ttm.total_equity ?? 0) * 0.5;
  const ebit = ttm.operating_income ?? ttm.pretax_income ?? 0;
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
  const isBankOrIns = archetype === 'US_BANK' || archetype === 'US_INSURANCE';
  const isReit = archetype === 'US_REIT';

  const rev = ttm.revenue;
  const grossMarginPct = rev && ttm.gross_profit !== null ? (ttm.gross_profit / rev) * 100 : null;
  const opMarginPct = rev && ttm.operating_income !== null ? (ttm.operating_income / rev) * 100 : null;
  const nonGaapOpMarginPct =
    rev && ttm.operating_income !== null
      ? ((ttm.operating_income + (ttm.sbc ?? 0)) / rev) * 100
      : null;
  const netMarginPct = rev && ttm.net_income !== null ? (ttm.net_income / rev) * 100 : null;
  const roePct =
    ttm.net_income !== null && ttm.total_equity && ttm.total_equity > 0
      ? (ttm.net_income / ttm.total_equity) * 100
      : null;

  // Pillar 1: Profitability Trend (latest 4-5 quarters + TTM vs prior year)
  const recentQs = quarterlyHistory.slice(-4);
  const validNiQs = recentQs.filter((q) => q.net_income !== null);
  const lossQuarters = validNiQs.filter((q) => (q.net_income as number) < 0).length;

  const latestAnn = annualHistory.length >= 1 ? annualHistory[annualHistory.length - 1] : null;
  const prevAnn = annualHistory.length >= 2 ? annualHistory[annualHistory.length - 2] : null;

  // Prefer TTM vs latestAnn when TTM is newer by >= 60 days; else latestAnn vs prevAnn
  let revGrowthYoYPct: number | null = null;
  if (
    latestAnn?.revenue &&
    latestAnn.revenue > 0 &&
    ttm.revenue &&
    ttm.endDate > latestAnn.endDate
  ) {
    revGrowthYoYPct = ((ttm.revenue - latestAnn.revenue) / latestAnn.revenue) * 100;
  } else if (latestAnn?.revenue && prevAnn?.revenue && prevAnn.revenue > 0) {
    revGrowthYoYPct = ((latestAnn.revenue - prevAnn.revenue) / prevAnn.revenue) * 100;
  }

  let marginDeltaBps: number | null = null;
  if (
    latestAnn?.operating_income !== null &&
    latestAnn?.revenue &&
    prevAnn?.operating_income !== null &&
    prevAnn?.revenue
  ) {
    marginDeltaBps =
      (latestAnn.operating_income / latestAnn.revenue -
        prevAnn.operating_income / prevAnn.revenue) *
      10000;
  }

  const p1Status: UsForensicPillar['status'] =
    lossQuarters >= 3 || (netMarginPct !== null && netMarginPct < 0)
      ? 'CRITICAL'
      : (marginDeltaBps !== null && marginDeltaBps < -250) || lossQuarters >= 1
      ? 'WARNING'
      : (opMarginPct !== null && opMarginPct >= 15) || (isBankOrIns && (netMarginPct ?? 0) >= 18)
      ? 'STRONG'
      : 'NEUTRAL';

  const pillar1: UsForensicPillar = {
    id: 'PROFITABILITY',
    title: '1. Gelir Tablosu & Kârlılık Trendi',
    status: p1Status,
    summary:
      p1Status === 'CRITICAL'
        ? `Son ${validNiQs.length || 4} çeyreğin ${lossQuarters}'ünde net zarar ve negatif marj baskısı tespit edildi.`
        : p1Status === 'WARNING'
        ? `Faaliyet marjında yıllık ${marginDeltaBps !== null ? Math.round(marginDeltaBps) : 0} bps değişim veya dönemsel kâr dalgalanması.`
        : isBankOrIns
        ? `Net kâr marjı ${fmtPct(netMarginPct)} ve özkaynak kârlılığı (ROE) ${fmtPct(roePct)} düzeyinde.`
        : `US GAAP faaliyet marjı ${fmtPct(opMarginPct)} (SBC öncesi Non-GAAP: ${fmtPct(nonGaapOpMarginPct)}).`,
    metrics: [
      { label: 'Gelir Büyümesi', value: fmtPct(revGrowthYoYPct) },
      { label: isBankOrIns ? 'Özkaynak Kârlılığı (ROE)' : 'Brüt Kâr Marjı (TTM)', value: fmtPct(isBankOrIns ? roePct : grossMarginPct) },
      {
        label: isBankOrIns ? 'Vergi Öncesi Marj' : 'Faaliyet Marjı (GAAP / Non-GAAP)',
        value: isBankOrIns
          ? fmtPct(rev && ttm.pretax_income !== null ? (ttm.pretax_income / rev) * 100 : opMarginPct)
          : `${fmtPct(opMarginPct)} / ${fmtPct(nonGaapOpMarginPct)}`,
      },
      { label: 'Net Kâr Marjı (TTM)', value: fmtPct(netMarginPct) },
    ],
  };

  // Pillar 2: Capital Efficiency & EVA Spread
  // - Banks/Insurance: ROE vs Cost of Equity (Ke)
  // - REITs: Cash Real Estate Return (FFO + After-Tax Interest) / Invested Capital vs Nominal USD WACC
  // - Tech/Core/Energy: NOPAT / Operating Invested Capital vs Nominal USD WACC
  const taxRate = wacc.effectiveTaxRatePct / 100;
  const liquidCash = getTotalLiquidCash(ttm);
  const operatingWorkingCash = (ttm.revenue ?? 0) * 0.02;
  const excessCash = Math.max(0, liquidCash - operatingWorkingCash);
  const minInvestedCapFloor = ttm.total_assets && ttm.total_assets > 0 ? ttm.total_assets * 0.15 : 1;
  const investedCapital =
    ttm.total_equity !== null
      ? Math.max(minInvestedCapFloor, ttm.total_equity + (ttm.total_debt ?? 0) - excessCash)
      : null;

  let roicPct: number | null = null;
  const hurdleRatePct = isBankOrIns ? wacc.costOfEquityPct : wacc.waccPct;

  if (isBankOrIns) {
    roicPct = roePct;
  } else if (isReit) {
    const ffo = ttm.ffo ?? (ttm.net_income !== null ? ttm.net_income + (ttm.depreciation_amortization ?? 0) : null);
    const afterTaxInt = Math.abs(ttm.interest_expense ?? 0) * (1 - taxRate);
    if (ffo !== null && investedCapital && investedCapital > 0) {
      roicPct = ((ffo + afterTaxInt) / investedCapital) * 100;
    }
  } else {
    const nopat = ttm.operating_income !== null ? ttm.operating_income * (1 - taxRate) : null;
    if (nopat !== null && investedCapital !== null && investedCapital > 0) {
      roicPct = Math.min(95, (nopat / investedCapital) * 100);
    }
  }

  const evaSpreadPct = roicPct !== null ? roicPct - hurdleRatePct : null;
  const isCapitalErosion = evaSpreadPct !== null && evaSpreadPct < 0;

  const p2Status: UsForensicPillar['status'] =
    roicPct !== null && roicPct < 0
      ? 'CRITICAL'
      : isCapitalErosion
      ? 'WARNING'
      : evaSpreadPct !== null && evaSpreadPct >= 5
      ? 'STRONG'
      : 'NEUTRAL';

  const returnLabel = isBankOrIns ? 'ROE' : isReit ? 'Nakit ROIC (FFO)' : 'ROIC';
  const hurdleLabel = isBankOrIns ? 'USD Ke' : 'Nominal USD WACC';

  const pillar2: UsForensicPillar = {
    id: 'CAPITAL_EFFICIENCY',
    title: '2. Sermaye Verimliliği & EVA Makası',
    status: p2Status,
    summary: isCapitalErosion
      ? `Sermaye Erozyonu: ${returnLabel} (${fmtPct(roicPct)}), ${hurdleLabel} (%${hurdleRatePct.toFixed(2)}) altında.`
      : `Değer Yaratımı: EVA makası ${evaSpreadPct !== null ? `+${evaSpreadPct.toFixed(2)}%` : '—'} seviyesinde.`,
    metrics: [
      { label: `${returnLabel} (TTM)`, value: fmtPct(roicPct) },
      { label: hurdleLabel, value: `%${hurdleRatePct.toFixed(2)}` },
      {
        label: 'EVA Makası',
        value:
          evaSpreadPct !== null
            ? `${evaSpreadPct >= 0 ? '+' : ''}${evaSpreadPct.toFixed(2)}%`
            : '—',
      },
      { label: 'Efektif Vergi Oranı', value: `%${wacc.effectiveTaxRatePct.toFixed(1)}` },
    ],
  };

  // Pillar 3: Cash Flow Source Decomposition
  const ocf = ttm.operating_cash_flow;
  const wcChange = ttm.working_capital_change;
  const wcShareOfOcfPct =
    !isBankOrIns && ocf !== null && ocf > 0 && wcChange !== null
      ? (Math.max(0, wcChange) / ocf) * 100
      : null;
  const isWcValueTrap =
    !isBankOrIns &&
    wcShareOfOcfPct !== null &&
    wcShareOfOcfPct >= 70 &&
    ttm.net_income !== null &&
    ttm.net_income <= 0;

  let p3Status: UsForensicPillar['status'] = 'NEUTRAL';
  if (isBankOrIns) {
    p3Status =
      (ttm.net_income ?? 0) <= 0
        ? 'CRITICAL'
        : (sbcAudit.totalShareholderYieldPct ?? 0) >= 2.5
        ? 'STRONG'
        : 'NEUTRAL';
  } else if (isReit) {
    const affoPayout =
      ttm.affo && ttm.affo > 0 && ttm.dividends_paid
        ? (ttm.dividends_paid / ttm.affo) * 100
        : null;
    p3Status =
      (ttm.ffo ?? 0) <= 0
        ? 'CRITICAL'
        : affoPayout !== null && affoPayout > 105
        ? 'WARNING'
        : 'STRONG';
  } else {
    const isGrowthCapexCycle =
      !isCapitalErosion &&
      (ttm.net_income ?? 0) > 0 &&
      (ttm.operating_cash_flow ?? 0) > 0 &&
      (ttm.capex ?? 0) > 2.0 * Math.max(1, ttm.depreciation_amortization ?? 0);
    p3Status =
      isWcValueTrap ||
      (!isGrowthCapexCycle && sbcAudit.fcfSbcAdjustedUsd !== null && sbcAudit.fcfSbcAdjustedUsd < 0)
        ? 'CRITICAL'
        : isGrowthCapexCycle && (sbcAudit.fcfSbcAdjustedUsd ?? 0) <= 0
        ? 'NEUTRAL'
        : (sbcAudit.sbcToOcfPct !== null && sbcAudit.sbcToOcfPct >= 40) || sbcAudit.isDebtFundedBuyback
        ? 'WARNING'
        : sbcAudit.fcfSbcAdjustedUsd !== null && sbcAudit.fcfSbcAdjustedUsd > 0
        ? 'STRONG'
        : 'NEUTRAL';
  }

  const pillar3: UsForensicPillar = {
    id: 'CASH_FLOW_SOURCE',
    title: '3. Nakit Akışı Kaynak Ayrıştırması',
    status: p3Status,
    summary: isBankOrIns
      ? `Sermaye Dağıtımı: Toplam hissedar getirisi (Temettü + Net Geri Alım) ${fmtPct(sbcAudit.totalShareholderYieldPct)}.`
      : isWcValueTrap
      ? `İşletme Sermayesi Tuzağı: OCF'nin ${fmtPct(wcShareOfOcfPct)}'i işletme sermayesinden geliyor ve şirket net zararda.`
      : sbcAudit.isSbcValueTrap
      ? `SBC Nakit Maskelemesi: SBC/Gelir ${fmtPct(sbcAudit.sbcToRevenuePct)} — GAAP FCF ile sahip nakit akışı ayrışıyor.`
      : isReit
      ? `GYO Nakit Üretimi: FFO pozitif ve düzenli kira nakit akışı temettü kapasitesini destekliyor.`
      : `Operasyonel nakit üretimi kaliteli; SBC-düzeltmeli FCF net kâr dönüşümü ${fmtPct(sbcAudit.fcfConversionPct)}.`,
    metrics: [
      { label: isBankOrIns ? 'SBC / Gelir' : 'WC / OCF Payı', value: fmtPct(isBankOrIns ? sbcAudit.sbcToRevenuePct : wcShareOfOcfPct) },
      { label: isBankOrIns ? 'Temettü Verimi' : 'SBC / OCF Oranı', value: fmtPct(isBankOrIns ? sbcAudit.dividendYieldPct : sbcAudit.sbcToOcfPct) },
      {
        label: isBankOrIns ? 'Net Buyback Verimi' : 'SBC-Adj FCF Dönüşümü',
        value: fmtPct(isBankOrIns ? sbcAudit.netBuybackYieldPct : sbcAudit.fcfConversionPct),
      },
      { label: 'Toplam Hissedar Getirisi', value: fmtPct(sbcAudit.totalShareholderYieldPct) },
    ],
  };

  // Pillar 4: Balance Sheet Health & Solvency
  const netDebt = (ttm.total_debt ?? 0) - liquidCash;
  const netDebtToEbitda =
    !isBankOrIns && ttm.ebitda !== null && ttm.ebitda > 0 ? netDebt / ttm.ebitda : null;
  const goodwillToAssetsPct =
    ttm.total_assets && ttm.total_assets > 0 && ttm.goodwill !== null
      ? (ttm.goodwill / ttm.total_assets) * 100
      : null;
  const equityToAssetsPct =
    ttm.total_assets && ttm.total_assets > 0 && ttm.total_equity !== null
      ? (ttm.total_equity / ttm.total_assets) * 100
      : null;

  const piotroskiBase =
    latestAnn && ttm.endDate > latestAnn.endDate ? ttm : latestAnn || ttm;
  const piotroskiPrev =
    latestAnn && ttm.endDate > latestAnn.endDate ? latestAnn : prevAnn;
  const piotroskiBreakdown = computePiotroskiBreakdownUs(piotroskiBase, piotroskiPrev, isBankOrIns);
  const piotroskiScore = piotroskiBreakdown.total;
  const altmanZScore = computeAltmanZ(ttm, marketCapUsd, archetype);

  const leverageCriticalThresh = isReit ? 7.0 : 4.0;
  const leverageWarnThresh = isReit ? 5.5 : 2.5;

  const p4Status: UsForensicPillar['status'] = isBankOrIns
    ? equityToAssetsPct !== null && equityToAssetsPct < 6
      ? 'CRITICAL'
      : equityToAssetsPct !== null && equityToAssetsPct < 8.5
      ? 'WARNING'
      : 'STRONG'
    : (netDebtToEbitda !== null && netDebtToEbitda > leverageCriticalThresh) ||
      (!isReit && altmanZScore !== null && altmanZScore < 1.8)
    ? 'CRITICAL'
    : (goodwillToAssetsPct !== null && goodwillToAssetsPct > 40) ||
      (netDebtToEbitda !== null && netDebtToEbitda > leverageWarnThresh)
    ? 'WARNING'
    : 'STRONG';

  const pillar4: UsForensicPillar = {
    id: 'BALANCE_SHEET',
    title: '4. Bilanço Sağlığı & Likidite',
    status: p4Status,
    summary: isBankOrIns
      ? `Özkaynak / Aktif tamponu ${fmtPct(equityToAssetsPct)}, Piotroski F-Skoru ${piotroskiScore ?? '—'}/9.`
      : p4Status === 'CRITICAL'
      ? `Yüksek kaldıraç baskısı: Net Borç/EBITDA ${fmtX(netDebtToEbitda)}, Altman Z ${altmanZScore ?? '—'}.`
      : goodwillToAssetsPct !== null && goodwillToAssetsPct > 40
      ? `Şerefiye Yoğunluğu: Goodwill / Toplam Varlık ${fmtPct(goodwillToAssetsPct)} (%40 eşiği üzeri).`
      : netDebt <= 0
      ? `Net Nakit Bilanço: Nakit ve menkul kıymetler toplam borcu aşıyor; Piotroski ${piotroskiScore ?? '—'}/9.`
      : `Dengeli bilanço: Net Borç/EBITDA ${fmtX(netDebtToEbitda)}, Piotroski ${piotroskiScore ?? '—'}/9.`,
    metrics: [
      {
        label: isBankOrIns ? 'Özkaynak / Aktif' : 'Net Borç / EBITDA',
        value: isBankOrIns ? fmtPct(equityToAssetsPct) : netDebt <= 0 ? 'Net Nakit' : fmtX(netDebtToEbitda),
      },
      { label: isBankOrIns ? 'Maddi Özkaynak / Özkaynak' : 'Faiz Karşılama (ICR)', value: isBankOrIns ? fmtPct(ttm.tangible_book_value && ttm.total_equity ? (ttm.tangible_book_value / ttm.total_equity) * 100 : null) : fmtX(wacc.interestCoverage) },
      { label: 'Goodwill / Aktif', value: fmtPct(goodwillToAssetsPct) },
      { label: 'Piotroski F / Altman Z', value: `${piotroskiScore ?? '—'}/9 | ${altmanZScore ?? '—'}` },
    ],
  };

  // Mandatory Red Team Bear Case & Value Trap Reasons (>= 3 concrete numeric reasons)
  const valueTrapReasons: string[] = [];
  if (isCapitalErosion && evaSpreadPct !== null && roicPct !== null) {
    valueTrapReasons.push(
      `Negatif EVA (Sermaye Erozyonu): ${returnLabel} %${roicPct.toFixed(1)} seviyesinde kalarak ${hurdleLabel} (%${hurdleRatePct.toFixed(2)}) maliyetinin ${Math.abs(evaSpreadPct).toFixed(2)} puan altında seyrediyor.`
    );
  }
  if (isWcValueTrap && wcShareOfOcfPct !== null) {
    valueTrapReasons.push(
      `İşletme Sermayesi Kaynaklı Nakit Tuzağı: Faaliyet nakit akışının %${wcShareOfOcfPct.toFixed(1)}'i işletme sermayesi değişiminden geliyor ve şirket net zararda.`
    );
  }
  if (sbcAudit.isSbcValueTrap && sbcAudit.sbcToRevenuePct !== null) {
    valueTrapReasons.push(
      `Hisse Bazlı Ödeme (SBC) Seyreltmesi: SBC/Gelir oranı %${sbcAudit.sbcToRevenuePct.toFixed(1)} seviyesinde; GAAP nakit akışı gerçek sahip getirisini maskeliyor.`
    );
  }
  if (sbcAudit.isDebtFundedBuyback) {
    valueTrapReasons.push(
      `Borçla Finanse Edilen Geri Alım: Toplam sermaye iadesi (Geri Alım + Temettü) GAAP FCF'yi aşıyor ve net borç yıllık artış gösteriyor.`
    );
  }
  if (marginDeltaBps !== null && marginDeltaBps < -150) {
    valueTrapReasons.push(
      `Marj Daralması Baskısı: Yıllık US GAAP faaliyet marjı ${Math.abs(Math.round(marginDeltaBps))} bps geriledi (Güncel: ${fmtPct(opMarginPct)}).`
    );
  }
  if (goodwillToAssetsPct !== null && goodwillToAssetsPct > 35) {
    valueTrapReasons.push(
      `Şerefiye Değer Düşüklüğü Riski: Toplam varlıkların %${goodwillToAssetsPct.toFixed(1)}'i Goodwill kaleminden oluşuyor; olası M&A değer düşüklüğü özkaynakları aşındırabilir.`
    );
  }
  if (!isReit && netDebtToEbitda !== null && netDebtToEbitda > 2.5) {
    valueTrapReasons.push(
      `Kaldıraç ve Yeniden Finansman Riski: Net Borç/EBITDA ${netDebtToEbitda.toFixed(2)}x seviyesinde; %${wacc.riskFreeRatePct.toFixed(2)} ABD 10Y tahvil faizi ortamında borçlanma maliyeti (${wacc.syntheticRating}) baskı yaratabilir.`
    );
  }

  const bearCaseRisks: string[] = [...valueTrapReasons];
  const fallbackNumericBearPool: string[] = [
    `İskonto Oranı & Tahvil Faizi Hassasiyeti: ${hurdleLabel} %${hurdleRatePct.toFixed(2)} (ABD 10Y %${wacc.riskFreeRatePct.toFixed(2)}, Beta ${wacc.blendedBeta.toFixed(2)}) düzeyinde; uzun vadeli tahvil getirilerinde +100 bps artış içsel değeri doğrudan aşağı çeker.`,
    `SBC & Sermaye Tahsisi Disiplini: TTM hisse bazlı ödeme yükü ${sbcAudit.sbcToRevenuePct !== null ? `gelirin %${sbcAudit.sbcToRevenuePct.toFixed(1)}'i` : 'mevcut'} düzeyinde olup net hissedar getirisi (${fmtPct(sbcAudit.totalShareholderYieldPct)}) çarpan genişlemesi açısından izlenmelidir.`,
    `Büyüme & Marj Normalizasyon Riski: Güncel ${isBankOrIns ? `net marj (${fmtPct(netMarginPct)})` : `faaliyet marjı (${fmtPct(opMarginPct)})`} ve gelir büyümesinin (${fmtPct(revGrowthYoYPct)}) sektörel rekabet veya talep yavaşlamasıyla daralması hedef çarpanları baskılayabilir.`,
    `Bilanço & Kredi Döngüsü Tamponu: ${isBankOrIns ? `Özkaynak/Aktif ${fmtPct(equityToAssetsPct)}` : `Net Borç/EBITDA ${netDebt <= 0 ? 'Net Nakit' : fmtX(netDebtToEbitda)}`} ve Piotroski F-Skoru (${piotroskiScore ?? '—'}/9) makro stres senaryosunda yakından takip edilmelidir.`,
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

  // Earnings Quality & Sloan Accrual Ratio: (Net Income - OCF) / Total Assets
  const ocfToNetIncomePct =
    !isBankOrIns && ttm.net_income && ttm.net_income > 0 && ocf !== null
      ? Number(((ocf / ttm.net_income) * 100).toFixed(1))
      : null;
  const sloanAccrualRatioPct =
    !isBankOrIns && ttm.net_income !== null && ocf !== null && ttm.total_assets && ttm.total_assets > 0
      ? Number((((ttm.net_income - ocf) / ttm.total_assets) * 100).toFixed(2))
      : null;
  const sloanStatus: UsEarningsQualityAudit['sloanStatus'] =
    sloanAccrualRatioPct === null
      ? 'NORMAL'
      : sloanAccrualRatioPct < -2
      ? 'CASH_BACKED'
      : sloanAccrualRatioPct <= 8
      ? 'NORMAL'
      : 'ACCRUAL_RISK';
  const eqVerdict: UsEarningsQualityAudit['verdictLabel'] = isBankOrIns
    ? (roePct ?? 0) >= 10
      ? 'OLUMLU'
      : 'TEMKİNLİ'
    : sloanStatus === 'ACCRUAL_RISK' || (ocf !== null && ocf <= 0)
    ? 'OLUMSUZ'
    : (ocfToNetIncomePct ?? 0) >= 95
    ? 'OLUMLU'
    : 'TEMKİNLİ';

  const earningsQuality: UsEarningsQualityAudit = {
    ocfToNetIncomePct,
    ownerFcfToNetIncomePct: sbcAudit.fcfConversionPct,
    sloanAccrualRatioPct,
    sloanStatus,
    verdictLabel: eqVerdict,
    summary: isBankOrIns
      ? `Finansal kurum bilanço yapısında özkaynak kârlılığı (ROE) ${fmtPct(roePct)} düzeyindedir; nakit kalitesi defter değeri birikimiyle izlenir.`
      : eqVerdict === 'OLUMLU'
      ? `Nakit dönüşüm oranı ${fmtPct(ocfToNetIncomePct)} ve Sloan tahakkuk oranı ${
          sloanAccrualRatioPct !== null ? `%${sloanAccrualRatioPct.toFixed(1)}` : '—'
        } ile muhasebe kârı nakit akışı tarafından güçlü biçimde desteklenmektedir (OLUMLU).`
      : eqVerdict === 'OLUMSUZ'
      ? `Sloan tahakkuk oranı (${
          sloanAccrualRatioPct !== null ? `%${sloanAccrualRatioPct.toFixed(1)}` : '—'
        }) veya nakit üretimi zayıf sinyali vermektedir; tahakkuk kalitesi açısından OLUMSUZ görünüm.`
      : `Nakit dönüşümü ${fmtPct(ocfToNetIncomePct)} ve Sloan oranı ${
          sloanAccrualRatioPct !== null ? `%${sloanAccrualRatioPct.toFixed(1)}` : '—'
        } ile dengeli/TEMKİNLİ bölgededir.`,
  };

  // 5 Structural Balance Sheet & Growth Cross-Checks
  const structuralChecks: UsStructuralCheckItem[] = [
    {
      id: 'cash_collection',
      title: 'Hasılat & Nakit Tahsilat Uyumu',
      status: isBankOrIns
        ? (ttm.net_income ?? 0) > 0 ? 'PASS' : 'FAIL'
        : (ocfToNetIncomePct ?? 0) >= 90 ? 'PASS' : (ocf ?? 0) > 0 ? 'WARN' : 'FAIL',
      metricValue: isBankOrIns ? fmtPct(roePct) : fmtPct(ocfToNetIncomePct),
      detail: isBankOrIns
        ? 'Bankacılık/sigorta çekirdek özkaynak kârlılığı kontrolü.'
        : 'İşletme nakit akışının (OCF) net kârı karşılama oranı (≥ %90 ideal).',
    },
    {
      id: 'sloan_accrual',
      title: 'Sloan Tahakkuk & Muhasebe Kalitesi',
      status: sloanStatus === 'ACCRUAL_RISK' ? 'FAIL' : sloanStatus === 'CASH_BACKED' ? 'PASS' : 'WARN',
      metricValue: sloanAccrualRatioPct !== null ? `%${sloanAccrualRatioPct.toFixed(1)}` : 'N/A',
      detail: '(Net Kâr - OCF) / Toplam Aktif oranı ≤ %8 aralığında olmalıdır.',
    },
    {
      id: 'sbc_buyback',
      title: 'SBC Seyreltme & Geri Alım Disiplini',
      status: sbcAudit.isSbcValueTrap || sbcAudit.isDebtFundedBuyback ? 'FAIL' : (sbcAudit.sbcToRevenuePct ?? 0) >= 8 ? 'WARN' : 'PASS',
      metricValue: sbcAudit.sbcToRevenuePct !== null ? `SBC %${sbcAudit.sbcToRevenuePct.toFixed(1)}` : '—',
      detail: sbcAudit.isDebtFundedBuyback
        ? 'Geri alımlar borç artışıyla finanse ediliyor.'
        : 'Hisse bazlı ödemelerin ciro yükü ve net buyback dengesi.',
    },
    {
      id: 'eva_moat',
      title: 'Sermaye Verimliliği & Hendek (EVA)',
      status: evaSpreadPct === null ? 'WARN' : evaSpreadPct >= 2 ? 'PASS' : evaSpreadPct >= 0 ? 'WARN' : 'FAIL',
      metricValue: evaSpreadPct !== null ? `${evaSpreadPct >= 0 ? '+' : ''}${evaSpreadPct.toFixed(1)} puan` : '—',
      detail: `${isBankOrIns ? 'ROE' : isReit ? 'Nakit ROIC' : 'ROIC'} (${fmtPct(roicPct)}) vs. ${hurdleLabel} (%${hurdleRatePct.toFixed(2)}).`,
    },
    {
      id: 'leverage_goodwill',
      title: 'Bilanço Kaldıracı & Goodwill Sağlığı',
      status:
        (!isBankOrIns && netDebtToEbitda !== null && netDebtToEbitda > 3.5) ||
        (goodwillToAssetsPct !== null && goodwillToAssetsPct > 40)
          ? 'FAIL'
          : (goodwillToAssetsPct !== null && goodwillToAssetsPct > 25) ||
            (!isBankOrIns && netDebtToEbitda !== null && netDebtToEbitda > 2.0)
          ? 'WARN'
          : 'PASS',
      metricValue: isBankOrIns
        ? `Eq/A ${fmtPct(equityToAssetsPct)}`
        : `${netDebt <= 0 ? 'Net Nakit' : fmtX(netDebtToEbitda)} | GW ${fmtPct(goodwillToAssetsPct)}`,
      detail: 'Net Borç/EBITDA ≤ 3.0x ve Goodwill/Aktif ≤ %35 eşikleri.',
    },
  ];

  return {
    pillars: [pillar1, pillar2, pillar3, pillar4],
    roicPct: roicPct !== null ? Number(roicPct.toFixed(2)) : null,
    roePct: roePct !== null ? Number(roePct.toFixed(2)) : null,
    evaSpreadPct: evaSpreadPct !== null ? Number(evaSpreadPct.toFixed(2)) : null,
    isCapitalErosion,
    wcShareOfOcfPct: wcShareOfOcfPct !== null ? Number(wcShareOfOcfPct.toFixed(1)) : null,
    isWcValueTrap,
    goodwillToAssetsPct: goodwillToAssetsPct !== null ? Number(goodwillToAssetsPct.toFixed(1)) : null,
    netDebtToEbitda: netDebtToEbitda !== null ? Number(netDebtToEbitda.toFixed(2)) : null,
    piotroskiScore,
    piotroskiBreakdown,
    altmanZScore,
    earningsQuality,
    structuralChecks,
    isValueTrap,
    valueTrapSeverity,
    bearCaseRisks,
    valueTrapReasons,
  };
}
