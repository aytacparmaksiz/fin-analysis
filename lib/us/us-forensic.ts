import type {
  UsFinancialPeriod,
  UsForensic4PillarAudit,
  UsForensicPillar,
  UsSbcAndYieldAudit,
  UsSectorArchetype,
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

function computePiotroskiUs(
  latest: UsFinancialPeriod,
  prev: UsFinancialPeriod | null,
  isBankOrIns: boolean
): number | null {
  if (!latest.total_assets || latest.total_assets <= 0) return null;
  let score = 0;
  const roa = latest.net_income !== null ? latest.net_income / latest.total_assets : null;
  const ocf = latest.operating_cash_flow;

  // 1. ROA > 0
  if (roa !== null && roa > 0) score += 1;
  // 2. Positive Cash Flow (or positive ROE >= 8% for financial institutions where trading OCF fluctuates)
  if (isBankOrIns) {
    if (latest.net_income && latest.total_equity && latest.net_income / latest.total_equity >= 0.08) score += 1;
  } else if (ocf !== null && ocf > 0) {
    score += 1;
  }
  // 3. ROA improved YoY
  if (prev && prev.total_assets && prev.total_assets > 0 && prev.net_income !== null && roa !== null) {
    if (roa > prev.net_income / prev.total_assets) score += 1;
  }
  // 4. Accruals: OCF > Net Income (or tangible book value grew for Banks/Insurance)
  if (isBankOrIns) {
    if (prev?.total_equity && latest.total_equity && latest.total_equity >= prev.total_equity) score += 1;
  } else if (ocf !== null && latest.net_income !== null && ocf > latest.net_income) {
    score += 1;
  }
  // 5. Leverage decreased YoY (Long-Term Debt / Assets or Equity/Assets improved)
  if (prev && prev.total_assets && prev.total_assets > 0) {
    if (isBankOrIns && latest.total_equity && prev.total_equity) {
      if (latest.total_equity / latest.total_assets >= prev.total_equity / prev.total_assets) score += 1;
    } else {
      const curLev = (latest.long_term_debt ?? latest.total_debt ?? 0) / latest.total_assets;
      const prevLev = (prev.long_term_debt ?? prev.total_debt ?? 0) / prev.total_assets;
      if (curLev <= prevLev) score += 1;
    }
  }
  // 6. Current ratio improved (or positive capital buffer for financials)
  if (
    latest.current_assets &&
    latest.current_liabilities &&
    prev?.current_assets &&
    prev?.current_liabilities
  ) {
    const curCr = latest.current_assets / latest.current_liabilities;
    const prevCr = prev.current_assets / prev.current_liabilities;
    if (curCr >= prevCr) score += 1;
  } else if (isBankOrIns && latest.total_equity && latest.total_equity / latest.total_assets >= 0.08) {
    score += 1;
  }
  // 7. No share dilution
  if (prev?.diluted_shares && latest.diluted_shares && latest.diluted_shares <= prev.diluted_shares * 1.005) {
    score += 1;
  }
  // 8. Margin improved YoY
  if (
    latest.gross_profit !== null &&
    latest.revenue &&
    prev?.gross_profit !== null &&
    prev?.revenue
  ) {
    if (latest.gross_profit / latest.revenue >= prev.gross_profit / prev.revenue) score += 1;
  } else if (
    latest.net_income !== null &&
    latest.revenue &&
    prev?.net_income !== null &&
    prev?.revenue
  ) {
    if (latest.net_income / latest.revenue >= prev.net_income / prev.revenue) score += 1;
  }
  // 9. Asset turnover improved
  if (latest.revenue && prev?.revenue && prev.total_assets) {
    if (latest.revenue / latest.total_assets >= prev.revenue / prev.total_assets) score += 1;
  }

  return score;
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
  const piotroskiScore = computePiotroskiUs(piotroskiBase, piotroskiPrev, isBankOrIns);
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
    altmanZScore,
    isValueTrap,
    valueTrapSeverity,
    bearCaseRisks,
    valueTrapReasons,
  };
}
