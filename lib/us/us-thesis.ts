import type {
  UsCompanyProfile,
  UsFinancialPeriod,
  UsForensic4PillarAudit,
  UsInvestmentThesis,
  UsSbcAndYieldAudit,
  UsThesisCriterion,
  UsValuationResult,
  UsWaccBreakdown,
} from './types.ts';

function fmtUsdCompact(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs >= 1e12) return `${sign}$${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  return `${sign}$${abs.toFixed(2)}`;
}

export function synthesizeUsInvestmentThesis(params: {
  profile: UsCompanyProfile;
  ttm: UsFinancialPeriod;
  wacc: UsWaccBreakdown;
  sbcAndYield: UsSbcAndYieldAudit;
  forensic: UsForensic4PillarAudit;
  valuation: UsValuationResult;
}): UsInvestmentThesis {
  const { profile, ttm, wacc, sbcAndYield, forensic, valuation } = params;
  const isBankOrIns = profile.archetype === 'US_BANK' || profile.archetype === 'US_INSURANCE';
  const isReit = profile.archetype === 'US_REIT';

  const verdictTitle =
    valuation.finalDecision === 'AL'
      ? `${profile.ticker}: Pozitif EVA ve İçsel Değer İskontosuyla Alım Fırsatı`
      : valuation.finalDecision === 'ALMA'
      ? `${profile.ticker}: Mevcut Fiyatlamada Yetersiz Emniyet Marjı`
      : `${profile.ticker}: Dengeli Risk/Ödül Profili — Seçici İzleme`;

  const returnLabel = isBankOrIns ? 'ROE' : isReit ? 'Nakit ROIC' : 'ROIC';
  const hurdleLabel = isBankOrIns ? 'USD Ke' : 'Nominal USD WACC';
  const hurdleVal = isBankOrIns ? wacc.costOfEquityPct : wacc.waccPct;

  const executiveSummary = `${profile.name} (${profile.exchange}:${profile.ticker}), $${valuation.currentPriceUsd.toFixed(
    2
  )} piyasa fiyatına karşılık ${valuation.modelName} çerçevesinde $${valuation.pvFairValueUsd.toFixed(
    2
  )} bugünkü içsel değer (PV) ve $${valuation.targetPrice12mUsd.toFixed(2)} 12 aylık hedef fiyat (${
    valuation.upsidePct >= 0 ? '+' : ''
  }%${valuation.upsidePct.toFixed(1)} potansiyel) üretmektedir. Şirketin sermaye getirisi (${returnLabel}: ${
    forensic.roicPct !== null ? `%${forensic.roicPct.toFixed(1)}` : '—'
  }) ile ${hurdleLabel} (%${hurdleVal.toFixed(2)}) arasındaki EVA makası ${
    forensic.evaSpreadPct !== null
      ? `${forensic.evaSpreadPct >= 0 ? '+' : ''}${forensic.evaSpreadPct.toFixed(2)} puan`
      : 'nötr'
  } düzeyindedir.${
    !isBankOrIns && sbcAndYield.fcfSbcAdjustedUsd !== null
      ? ` TTM SBC-düzeltmeli serbest nakit akışı ${fmtUsdCompact(
          sbcAndYield.fcfSbcAdjustedUsd
        )} ve toplam hissedar getirisi %${(sbcAndYield.totalShareholderYieldPct ?? 0).toFixed(2)} seviyesindedir.`
      : ''
  }`;

  const strengths: string[] = [];
  if ((forensic.evaSpreadPct ?? 0) >= 4) {
    strengths.push(
      `Güçlü Ekonomik Değer Yaratımı: ${returnLabel} (%${forensic.roicPct?.toFixed(1)}), ${hurdleLabel} (%${hurdleVal.toFixed(2)}) üzerinde +${forensic.evaSpreadPct?.toFixed(1)} puan pozitif EVA üretiyor.`
    );
  }
  if (!isBankOrIns && (sbcAndYield.fcfSbcAdjustedUsd ?? 0) > 0) {
    strengths.push(
      `Gerçek Sahip Nakit Üretimi: Hisse bazlı ödemeler (${fmtUsdCompact(
        sbcAndYield.sbcUsd
      )}) düşüldükten sonra dahi ${fmtUsdCompact(sbcAndYield.fcfSbcAdjustedUsd)} pozitif serbest nakit akışı.`
    );
  }
  if ((sbcAndYield.totalShareholderYieldPct ?? 0) >= 1.5 || (sbcAndYield.shareDilutionYoYPct ?? 0) < 0) {
    strengths.push(
      `Hissedar Dostu Sermaye İadesi: %${(sbcAndYield.totalShareholderYieldPct ?? 0).toFixed(
        2
      )} toplam hissedar getirisi ve yıllık %${(sbcAndYield.shareDilutionYoYPct ?? 0).toFixed(2)} net pay değişimi.`
    );
  }
  if ((forensic.piotroskiScore ?? 0) >= 6) {
    strengths.push(
      `Sağlam Bilanço Kalitesi: Piotroski F-Skoru ${forensic.piotroskiScore}/9 ve sentetik kredi profili ${wacc.syntheticRating}.`
    );
  }
  if (strengths.length < 2) {
    strengths.push(
      `Ölçek ve Pazar Konumu: TTM ${fmtUsdCompact(ttm.revenue)} gelir tabanı ve ${profile.sectorLabel} sektöründe yerleşik operasyonel ölçek.`
    );
  }

  const opMarginPct =
    ttm.revenue && ttm.operating_income !== null ? (ttm.operating_income / ttm.revenue) * 100 : null;

  const catalysts: UsThesisCriterion[] = [
    {
      id: 'cat_eva',
      category: 'Sermaye Verimliliği & Marj Genişlemesi',
      threshold: `${returnLabel} > %${Math.max(12, Math.round((forensic.roicPct ?? 12) + 1.5))}`,
      period: 'Gelecek 2-4 Çeyrek (10-Q / 10-K)',
      text: `Operasyonel kaldıraç ve yüksek katma değerli ürün karmasıyla faaliyet marjının korunarak EVA makasının genişlemesi hedef çarpanları yukarı taşıyabilir.`,
    },
    {
      id: 'cat_fcf',
      category: isBankOrIns ? 'Maddi Özkaynak & Sermaye İadesi' : 'SBC-Düzeltmeli FCF & Geri Alım İvmesi',
      threshold: isBankOrIns
        ? 'Shareholder Yield > %3.5'
        : `SBC/Gelir < %${Math.max(4, Math.round((sbcAndYield.sbcToRevenuePct ?? 6) - 1))}`,
      period: 'Yıllık 10-K Dönemi',
      text: isBankOrIns
        ? `Sermaye yeterliliği fazlasının net hisse geri alımı ve temettü artışıyla hissedarlara aktarılması hisse başı defter değerini hızlandırır.`
        : `Yatırım döngüsünün nakit hasadına dönüşmesi ve SBC disiplinindeki iyileşme hisse başı serbest nakit akışını büyütecektir.`,
    },
    {
      id: 'cat_macro',
      category: 'ABD 10Y Tahvil Faizi & İskonto Normalleşmesi',
      threshold: `WACC < %${Math.max(6.5, Number((hurdleVal - 0.75).toFixed(2)))}`,
      period: 'FOMC & Tahvil Piyasası Döngüsü',
      text: `ABD 10 yıllık Hazine tahvil getirisinde (%${wacc.riskFreeRatePct.toFixed(
        2
      )}) olası gerileme, uzun vadeli nakit akışlarının bugünkü değerini doğrudan artırır.`,
    },
  ];

  // Automated Live Thesis-Breaker Evaluations
  const sbcPct = sbcAndYield.sbcToRevenuePct ?? 0;
  const sbcBreached = sbcPct >= 15;

  const evaVal = forensic.evaSpreadPct ?? 0;
  const evaBreached = forensic.evaSpreadPct !== null && evaVal < -1.5;

  const ndEb = forensic.netDebtToEbitda;
  const levLimit = isReit ? 6.5 : 3.5;
  const levBreached = !isBankOrIns && ndEb !== null && ndEb > levLimit;

  const thesisBreakers: UsThesisCriterion[] = [
    {
      id: 'brk_eva',
      category: 'EVA Makası & Sermaye Erozyonu Eşiği',
      threshold: `${returnLabel} < ${hurdleLabel} (-1.5 puan)`,
      period: 'Çeyreklik 10-Q Denetimi',
      text: `Rekabet baskısı veya verimsiz sermaye yatırımları nedeniyle ${returnLabel} oranının sermaye maliyetinin kalıcı biçimde altına inmesi içsel değer tezini bozar.`,
      status: evaBreached ? 'breached' : 'ok',
      actualLabel:
        forensic.evaSpreadPct !== null
          ? `EVA ${forensic.evaSpreadPct >= 0 ? '+' : ''}${forensic.evaSpreadPct.toFixed(1)}%`
          : undefined,
    },
    {
      id: 'brk_sbc',
      category: 'SBC Seyreltme & Sahip Nakit Akışı Eşiği',
      threshold: 'SBC / Gelir >= %15',
      period: 'TTM Nakit Akışı Tablosu',
      text: `Hisse bazlı ödemelerin gelirin %15'ini aşması veya geri alımların borçla finanse edilerek net pay sayısının seyrelmesi değer tuzağı sinyali üretir.`,
      status: sbcBreached || sbcAndYield.isDebtFundedBuyback ? 'breached' : 'ok',
      actualLabel: `SBC/Gelir %${sbcPct.toFixed(1)}`,
    },
    {
      id: 'brk_lev',
      category: isBankOrIns ? 'Özkaynak Tamponu & Kârlılık Eşiği' : 'Kaldıraç & Marj Daralması Eşiği',
      threshold: isBankOrIns ? 'Özkaynak/Aktif < %6.5' : `Net Borç/EBITDA > ${levLimit.toFixed(1)}x`,
      period: 'Bilanço Stres Testi',
      text: isBankOrIns
        ? `Kredi karşılıklarındaki artış veya menkul kıymet zararlarıyla maddi özkaynak tamponunun zayıflaması hedef PD/DD çarpanını aşağı çeker.`
        : `Net Borç/EBITDA çarpanının ${levLimit.toFixed(1)}x eşiğini aşması veya faaliyet marjının (${
            opMarginPct !== null ? `%${opMarginPct.toFixed(1)}` : '—'
          }) sert daralması bilanço riskini artırır.`,
      status: levBreached ? 'breached' : 'ok',
      actualLabel:
        !isBankOrIns && ndEb !== null
          ? ndEb <= 0
            ? 'Net Nakit'
            : `${ndEb.toFixed(2)}x`
          : undefined,
    },
  ];

  return {
    verdictTitle,
    executiveSummary,
    strengths,
    bearCaseRisks: forensic.bearCaseRisks,
    catalysts,
    thesisBreakers,
  };
}
