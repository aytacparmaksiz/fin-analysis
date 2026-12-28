import type {
  UsFinancialPeriod,
  UsForensic4PillarAudit,
  UsSbcAndYieldAudit,
  UsSectorArchetype,
  UsSnowflakeAxis,
  UsSnowflakeCheck,
  UsSnowflakeResult,
  UsValuationResult,
  UsWaccBreakdown,
  UsYahooQuoteData,
} from './types.ts';

function buildAxis(label: string, checks: UsSnowflakeCheck[]): UsSnowflakeAxis {
  const score = Math.min(6, Math.max(0, checks.filter((c) => c.passed).length));
  return {
    score,
    maxScore: 6,
    label,
    checks,
  };
}

export function computeUsSnowflake(params: {
  archetype: UsSectorArchetype;
  ttm: UsFinancialPeriod;
  annualHistory: UsFinancialPeriod[];
  quarterlyHistory: UsFinancialPeriod[];
  wacc: UsWaccBreakdown;
  sbcAndYield: UsSbcAndYieldAudit;
  forensic: UsForensic4PillarAudit;
  valuation: UsValuationResult;
  quote?: UsYahooQuoteData | null;
}): UsSnowflakeResult {
  const {
    archetype,
    ttm,
    annualHistory,
    quarterlyHistory,
    wacc,
    sbcAndYield,
    forensic,
    valuation,
    quote,
  } = params;

  const isBankOrIns = archetype === 'US_BANK' || archetype === 'US_INSURANCE';
  const isReit = archetype === 'US_REIT';

  // 1. VALUE (6 checks)
  const mult = valuation.multiples;
  const peOk =
    isReit && mult.pToFfo && mult.benchmarkPFfo
      ? mult.pToFfo <= mult.benchmarkPFfo * 1.05
      : mult.peTtm !== null && mult.benchmarkPe > 0
      ? mult.peTtm <= mult.benchmarkPe * 1.05
      : false;

  const evOk = isBankOrIns
    ? mult.pb !== null && (mult.benchmarkPb ?? 1.6) > 0 && mult.pb <= (mult.benchmarkPb ?? 1.6) * 1.15
    : mult.evToEbitda !== null && mult.benchmarkEvToEbitda > 0
    ? mult.evToEbitda <= mult.benchmarkEvToEbitda * 1.05
    : (mult.sbcAdjFcfYieldPct ?? 0) >= wacc.riskFreeRatePct;

  const fcfYieldOk = isBankOrIns
    ? (forensic.roePct ?? forensic.roicPct ?? 0) >= wacc.costOfEquityPct + 2
    : (mult.sbcAdjFcfYieldPct ?? 0) >= 3.25;

  const asymOk = (valuation.probabilistic?.asymmetryRatio ?? (valuation.upsidePct >= 12 ? 1.3 : 0.8)) >= 1.2;

  const valueChecks: UsSnowflakeCheck[] = [
    {
      id: 'val_1',
      label: '12A Hedef Fiyatın Altında İşlem Görüyor',
      passed: valuation.upsidePct >= 8,
      detail: `Potansiyel: ${valuation.upsidePct >= 0 ? '+' : ''}%${valuation.upsidePct.toFixed(1)}`,
    },
    {
      id: 'val_2',
      label: 'Bugünkü İçsel Değere (PV) Göre İskontolu',
      passed: valuation.pvFairValueUsd > valuation.currentPriceUsd,
      detail: `PV: $${valuation.pvFairValueUsd.toFixed(2)} vs Fiyat: $${valuation.currentPriceUsd.toFixed(2)}`,
    },
    {
      id: 'val_3',
      label: isReit ? 'P/FFO Sektör Dengesinde' : 'F/K Sektör Ortalamasının Altında veya Dengeli',
      passed: peOk,
      detail: isReit
        ? `P/FFO: ${mult.pToFfo ?? '—'}x`
        : `F/K: ${mult.peTtm ?? '—'}x (Referans: ${mult.benchmarkPe}x)`,
    },
    {
      id: 'val_4',
      label: isBankOrIns ? 'PD/DD Özsermaye Getirisiyle Uyumlu' : 'FD/FAVÖK Makul Seviyede',
      passed: evOk,
      detail: isBankOrIns
        ? `PD/DD: ${mult.pb ?? '—'}x`
        : `FD/FAVÖK: ${mult.evToEbitda ?? '—'}x (Referans: ${mult.benchmarkEvToEbitda}x)`,
    },
    {
      id: 'val_5',
      label: isBankOrIns ? 'Pozitif Artık Getiri (ROE > Ke)' : 'SBC-Adj FCF Verimi Tatminkâr',
      passed: fcfYieldOk,
      detail: isBankOrIns
        ? `ROE: %${(forensic.roePct ?? forensic.roicPct ?? 0).toFixed(1)}`
        : `FCF Verimi: %${(mult.sbcAdjFcfYieldPct ?? 0).toFixed(2)}`,
    },
    {
      id: 'val_6',
      label: 'Olumlu Risk/Ödül Asimetrisi',
      passed: asymOk,
      detail: `Asimetri: ${(valuation.probabilistic?.asymmetryRatio ?? 1).toFixed(2)}x`,
    },
  ];

  // 2. FUTURE (6 checks)
  const latestAnn = annualHistory.length >= 1 ? annualHistory[annualHistory.length - 1] : null;
  const prevAnn = annualHistory.length >= 2 ? annualHistory[annualHistory.length - 2] : null;
  const revYoY =
    latestAnn?.revenue && latestAnn.revenue > 0 && ttm.revenue && ttm.endDate > latestAnn.endDate
      ? ((ttm.revenue - latestAnn.revenue) / latestAnn.revenue) * 100
      : latestAnn?.revenue && prevAnn?.revenue && prevAnn.revenue > 0
      ? ((latestAnn.revenue - prevAnn.revenue) / prevAnn.revenue) * 100
      : 0;

  const epsGrowthFwd =
    quote?.epsForwardNextFy && quote?.epsTtmMarket && quote.epsTtmMarket > 0
      ? ((quote.epsForwardNextFy - quote.epsTtmMarket) / quote.epsTtmMarket) * 100
      : null;

  const consensusTarget = quote?.consensus?.targetAvg ?? quote?.analystTargetPriceUsd ?? null;
  const rdPct =
    ttm.revenue && ttm.revenue > 0 && ttm.rd_expense
      ? (ttm.rd_expense / ttm.revenue) * 100
      : null;

  const futureChecks: UsSnowflakeCheck[] = [
    {
      id: 'fut_1',
      label: 'Gelir Büyümesi ABD Nominal GSYİH Üzerinde',
      passed: revYoY >= 4.5,
      detail: `Yıllık Gelir Değişimi: %${revYoY.toFixed(1)}`,
    },
    {
      id: 'fut_2',
      label: 'Pozitif EVA Değer Yaratımı (ROIC > WACC)',
      passed: (forensic.evaSpreadPct ?? -1) > 0,
      detail: `EVA Makası: ${forensic.evaSpreadPct !== null ? `${forensic.evaSpreadPct >= 0 ? '+' : ''}${forensic.evaSpreadPct.toFixed(1)}%` : '—'}`,
    },
    {
      id: 'fut_3',
      label: 'İleriye Dönük Hisse Başı Kâr Artışı',
      passed: epsGrowthFwd !== null ? epsGrowthFwd > 3 : revYoY > 6,
      detail:
        epsGrowthFwd !== null
          ? `Beklenen EPS Artışı: %${epsGrowthFwd.toFixed(1)}`
          : `Operasyonel Momentum: %${revYoY.toFixed(1)}`,
    },
    {
      id: 'fut_4',
      label: 'Yüksek Sermaye Getirisi Hendeği',
      passed: (forensic.roicPct ?? 0) >= (isBankOrIns ? 13 : 15),
      detail: `Sermaye Getirisi: %${(forensic.roicPct ?? 0).toFixed(1)}`,
    },
    {
      id: 'fut_5',
      label: 'Piyasa Konsensüs Hedefi Güncel Fiyatın Üzerinde',
      passed:
        consensusTarget !== null
          ? consensusTarget > valuation.currentPriceUsd * 1.03
          : valuation.targetPrice12mUsd > valuation.currentPriceUsd * 1.05,
      detail:
        consensusTarget !== null
          ? `Konsensüs Ort.: $${consensusTarget.toFixed(2)}`
          : `Model 12A Hedef: $${valuation.targetPrice12mUsd.toFixed(2)}`,
    },
    {
      id: 'fut_6',
      label: 'Ar-Ge / Ölçek Verimliliği veya Rule of 40 Gücü',
      passed:
        valuation.ruleOf40Pct !== null
          ? valuation.ruleOf40Pct >= 35
          : rdPct !== null && rdPct >= 5
          ? true
          : (forensic.evaSpreadPct ?? 0) >= 3,
      detail:
        valuation.ruleOf40Pct !== null
          ? `Rule of 40: %${valuation.ruleOf40Pct.toFixed(1)}`
          : `EVA: %${(forensic.evaSpreadPct ?? 0).toFixed(1)}`,
    },
  ];

  // 3. PAST (6 checks)
  const recentQs = quarterlyHistory.slice(-4);
  const profQs = recentQs.filter((q) => (q.net_income ?? 0) > 0).length;
  const rev3yPositive =
    annualHistory.length >= 3 &&
    (annualHistory[annualHistory.length - 1].revenue ?? 0) >
      (annualHistory[Math.max(0, annualHistory.length - 4)].revenue ?? 0);

  const pastChecks: UsSnowflakeCheck[] = [
    {
      id: 'past_1',
      label: 'Son 12 Ayda (TTM) Net Kârlılık',
      passed: (ttm.net_income ?? 0) > 0,
      detail: `TTM Net Kâr: ${(ttm.net_income ?? 0) > 0 ? 'Pozitif' : 'Zarar'}`,
    },
    {
      id: 'past_2',
      label: 'Son 4 Çeyreğin En Az 3’ünde Kâr İstikrarı',
      passed: recentQs.length >= 3 ? profQs >= 3 : (ttm.net_income ?? 0) > 0,
      detail: `${profQs}/${recentQs.length || 4} kârlı çeyrek`,
    },
    {
      id: 'past_3',
      label: 'Çok Yıllı Gelir Büyüme Trendi',
      passed: rev3yPositive || revYoY > 5,
      detail: rev3yPositive ? '3Y Gelir Trendi Pozitif' : `YoY: %${revYoY.toFixed(1)}`,
    },
    {
      id: 'past_4',
      label: 'Sürdürülebilir Faaliyet / Net Marj',
      passed: isBankOrIns
        ? (ttm.net_income ?? 0) / Math.max(1, ttm.revenue ?? 1) >= 0.15
        : (ttm.operating_income ?? 0) / Math.max(1, ttm.revenue ?? 1) >= 0.12,
      detail: `Faaliyet Marjı: %${(((ttm.operating_income ?? 0) / Math.max(1, ttm.revenue ?? 1)) * 100).toFixed(1)}`,
    },
    {
      id: 'past_5',
      label: isBankOrIns ? 'ROE >= %11' : isReit ? 'Pozitif FFO Üretimi' : 'Yüksek Nakit Kâr Dönüşümü',
      passed: isBankOrIns
        ? (forensic.roePct ?? 0) >= 11
        : isReit
        ? (ttm.ffo ?? 0) > 0
        : (sbcAndYield.fcfConversionPct ?? 0) >= 75,
      detail: isBankOrIns
        ? `ROE: %${(forensic.roePct ?? 0).toFixed(1)}`
        : `FCF Dönüşümü: %${(sbcAndYield.fcfConversionPct ?? 0).toFixed(1)}`,
    },
    {
      id: 'past_6',
      label: 'Piotroski F-Skoru >= 6/9',
      passed: (forensic.piotroskiScore ?? 0) >= 6,
      detail: `Piotroski: ${forensic.piotroskiScore ?? '—'}/9`,
    },
  ];

  // 4. HEALTH (6 checks)
  const liquidCash =
    ttm.total_cash_and_investments ??
    (ttm.cash_and_equivalents ?? 0) +
      (ttm.short_term_investments ?? 0) +
      (ttm.long_term_investments ?? 0);
  const netDebt = (ttm.total_debt ?? 0) - liquidCash;
  const currentRatio =
    ttm.current_assets && ttm.current_liabilities && ttm.current_liabilities > 0
      ? ttm.current_assets / ttm.current_liabilities
      : null;

  const healthChecks: UsSnowflakeCheck[] = [
    {
      id: 'hlth_1',
      label: isBankOrIns ? 'Güçlü Özkaynak / Aktif Oranı' : 'Net Nakit veya Düşük Kaldıraç',
      passed: isBankOrIns
        ? ((ttm.total_equity ?? 0) / Math.max(1, ttm.total_assets ?? 1)) >= 0.08
        : netDebt <= 0 || (forensic.netDebtToEbitda !== null && forensic.netDebtToEbitda <= (isReit ? 5.5 : 2.2)),
      detail: isBankOrIns
        ? `Özkaynak/Aktif: %${(((ttm.total_equity ?? 0) / Math.max(1, ttm.total_assets ?? 1)) * 100).toFixed(1)}`
        : netDebt <= 0
        ? 'Net Nakit Pozisyonu'
        : `Net Borç/EBITDA: ${forensic.netDebtToEbitda ?? '—'}x`,
    },
    {
      id: 'hlth_2',
      label: 'Yüksek Faiz Karşılama Gücü',
      passed: isBankOrIns || (wacc.interestCoverage ?? 10) >= (isReit ? 2.5 : 5.0),
      detail: isBankOrIns ? `Kredi Notu: ${wacc.syntheticRating}` : `ICR: ${wacc.interestCoverage ?? '—'}x (${wacc.syntheticRating})`,
    },
    {
      id: 'hlth_3',
      label: 'Kısa Vadeli Likidite Tamponu',
      passed: isBankOrIns || (currentRatio !== null && currentRatio >= 1.05) || netDebt <= 0,
      detail: currentRatio !== null ? `Cari Oran: ${currentRatio.toFixed(2)}x` : 'Yeterli Nakit Rezervi',
    },
    {
      id: 'hlth_4',
      label: 'Altman Z-Skoru Güvenli Bölgede',
      passed: isBankOrIns || isReit ? (forensic.piotroskiScore ?? 0) >= 5 : (forensic.altmanZScore ?? 0) >= 2.6,
      detail: forensic.altmanZScore !== null ? `Altman Z: ${forensic.altmanZScore.toFixed(2)}` : 'Finansal Kurum Modeli',
    },
    {
      id: 'hlth_5',
      label: 'Kontrollü Şerefiye (Goodwill) Yoğunluğu',
      passed: (forensic.goodwillToAssetsPct ?? 0) <= 35,
      detail: `Goodwill / Aktif: %${(forensic.goodwillToAssetsPct ?? 0).toFixed(1)}`,
    },
    {
      id: 'hlth_6',
      label: 'İşletme Sermayesi Nakit Tuzağı Yok',
      passed: !forensic.isWcValueTrap,
      detail: forensic.isWcValueTrap ? 'WC Tuzağı Riski' : 'Temiz Nakit Kaynağı',
    },
  ];

  // 5. DIVIDEND & BUYBACK (6 checks — US Total Shareholder Return standard)
  const totalYield = sbcAndYield.totalShareholderYieldPct ?? 0;
  const divChecks: UsSnowflakeCheck[] = [
    {
      id: 'div_1',
      label: 'Pozitif Toplam Hissedar Getirisi (Temettü + Net Geri Alım)',
      passed: totalYield > 0.4,
      detail: `Toplam Getiri: %${totalYield.toFixed(2)}`,
    },
    {
      id: 'div_2',
      label: 'Anlamlı Sermaye İadesi (>=%2) veya Azalan Pay Adedi',
      passed: totalYield >= 2.0 || (sbcAndYield.shareDilutionYoYPct !== null && sbcAndYield.shareDilutionYoYPct < -0.3),
      detail: `Pay Değişimi (YoY): %${(sbcAndYield.shareDilutionYoYPct ?? 0).toFixed(2)}`,
    },
    {
      id: 'div_3',
      label: 'Düşük SBC Seyreltme Yükü (SBC / Gelir < %8)',
      passed: (sbcAndYield.sbcToRevenuePct ?? 0) < 8.0,
      detail: `SBC / Gelir: %${(sbcAndYield.sbcToRevenuePct ?? 0).toFixed(1)}`,
    },
    {
      id: 'div_4',
      label: 'Organik Nakitle Finanse Edilen Geri Alım',
      passed: !sbcAndYield.isDebtFundedBuyback,
      detail: sbcAndYield.isDebtFundedBuyback ? 'Borçla Geri Alım Uyarısı' : 'Organik Nakit Finansmanı',
    },
    {
      id: 'div_5',
      label: 'Serbest Nakit Akışı Temettü & Geri Alımı Karşılıyor',
      passed: isBankOrIns
        ? (ttm.net_income ?? 0) >= (ttm.dividends_paid ?? 0)
        : isReit
        ? (ttm.ffo ?? 0) >= (ttm.dividends_paid ?? 0)
        : (sbcAndYield.fcfGaapUsd ?? 0) >= (ttm.dividends_paid ?? 0),
      detail: 'Nakit Karşılama Yeterli',
    },
    {
      id: 'div_6',
      label: '3 Yıllık Pay Seyreltme Disiplini',
      passed: isReit
        ? (ttm.ffo ?? 0) > 0
        : (sbcAndYield.shareDilution3YCagrPct ?? sbcAndYield.shareDilutionYoYPct ?? 0) <= 1.5,
      detail: `3Y Pay CAGR: %${(sbcAndYield.shareDilution3YCagrPct ?? 0).toFixed(2)}`,
    },
  ];

  const axes = {
    value: buildAxis('Değerleme', valueChecks),
    future: buildAxis('Gelecek', futureChecks),
    past: buildAxis('Geçmiş', pastChecks),
    health: buildAxis('Sağlık', healthChecks),
    dividend: buildAxis('Temettü', divChecks),
  };

  const totalScore =
    axes.value.score +
    axes.future.score +
    axes.past.score +
    axes.health.score +
    axes.dividend.score;

  return { totalScore, axes };
}
