import { isMetricDisabled, type SectorType } from '../sectors.ts';
import { OFFICIAL_ISYATIRIM_SECTOR_AVERAGES_BASELINE } from '../isyatirim-sector-averages-cache.ts';
import type {
  CompanyMultiplesComparison,
  ConsensusComparisonResult,
  Dupont5StepResult,
  EarningsQualityAudit,
  EarningsQualityHistoricalPoint,
  FundamentalMomentumResult,
  FxSensitivityPoint,
  FxSensitivityResult,
  MultipleMetricDetail,
  ProbabilisticEdgeInput,
  ProbabilisticEdgeResult,
  SectorMultipleBenchmark,
  ValuationSensitivityCell,
  ValuationSensitivityMatrixResult,
} from './types.ts';
import {
  formatSignedPct,
  getAnnualizationFactor,
  parseFinancialNumber,
  parsePeriodSortKey,
  withTurkishPctSuffix,
} from './parsers-and-formatters.ts';

// ============================================================================
// 6. KÂR KALİTESİ & NAKİT AKIŞI TEŞHİSİ (EARNINGS QUALITY & SLOAN AUDIT)
// ============================================================================

export function calculateEarningsQuality(
  financialHistory: any,
  sector?: SectorType
): EarningsQualityAudit {
  const history: any[] = Array.isArray(financialHistory)
    ? financialHistory
    : (financialHistory && typeof financialHistory === 'object' ? [financialHistory] : []);
  const sorted = [...history].sort((a, b) => parsePeriodSortKey(a?.period) - parsePeriodSortKey(b?.period));
  const latest = sorted.length > 0 ? sorted[sorted.length - 1] : null;

  const ocf = parseFinancialNumber(latest?.operating_cash_flow ?? latest?.ocf);
  const netIncome = parseFinancialNumber(latest?.net_income);
  const totalAssets = parseFinancialNumber(latest?.total_assets);

  const historicalTrend: EarningsQualityHistoricalPoint[] = sorted.map(item => {
    const itemOcf = parseFinancialNumber(item?.operating_cash_flow ?? item?.ocf);
    const itemNet = parseFinancialNumber(item?.net_income);
    const itemAssets = parseFinancialNumber(item?.total_assets);
    const conv = (itemOcf !== null && itemNet !== null && itemNet > 0)
      ? Number(((itemOcf / itemNet) * 100).toFixed(1))
      : null;
    const sloan = (itemOcf !== null && itemNet !== null && itemAssets !== null && itemAssets > 0)
      ? Number(((itemNet - itemOcf) / itemAssets).toFixed(3))
      : null;
    return {
      period: item?.period || '',
      ocf: itemOcf,
      netIncome: itemNet,
      conversionRatio: conv,
      sloanRatio: sloan
    };
  });

  const beginnerExplanation = "Net kâr, muhasebe kayıtlarına dayalı bir tahakkuktur ve satış faturalarından oluşur; ancak paranın fiilen kasaya girip girmediğini göstermez. Operasyonel Nakit Akışı (OCF) ise müşterilerden tahsil edilen ve operasyonlardan kalan gerçek sıcak paradır. Kârın nakde dönüşmemesi, şirketin kağıt üzerinde kârlı görünürken nakit darboğazına girmesine (alacak veya stok tuzağı) yol açabilir.";

  if (sector === 'BANKING' || sector === 'INSURANCE' || sector === 'FINANCIAL_SERVICES') {
    return {
      hasData: true,
      cashConversionRatio: null,
      sloanAccrualRatio: null,
      status: 'EXCELLENT',
      statusTitle: sector === 'BANKING' ? 'Banka Fonlama & Mevduat Akışı' : (sector === 'INSURANCE' ? 'Sigorta Float & Prim Tahsilatı' : 'Finansal Kiralama/Faktoring Fonlama Akışı'),
      badgeColor: 'indigo',
      guidanceText: sector === 'BANKING'
        ? 'Bankacılıkta klasik işletme nakit akışı yerine kredi-mevduat büyümesi, net faiz marjı ve SYR sermaye yeterliliği takip edilir.'
        : (sector === 'INSURANCE'
          ? 'Sigorta şirketlerinde klasik nakit akışı yerine brüt prim tahsilatı, hasar ödeme oranı ve yatırım portföyü float getirisi esastır.'
          : 'Faktoring ve finansal kiralamada klasik nakit akışı yerine fonlama maliyeti, faktoring alacakları büyümesi ve tahsilat performansı esastır.'),
      beginnerExplanation,
      sloanAssessment: 'Finans ve sigorta sektörlerinde nakit akışı fonlama ve plasman hareketleriyle belirlendiğinden tahakkuk anomalisi uygulanmaz.',
      ocf,
      netIncome,
      totalAssets,
      historicalTrend,
      dsri: null,
      gmi: null,
      aqi: null,
      accountingRiskLevel: 'DÜŞÜK',
      accountingRiskLabel: 'Sektörel Standart (Finans)'
    };
  }

  const prev = sorted.length > 1 ? sorted[sorted.length - 2] : null;
  const recCurr = parseFinancialNumber(latest?.trade_receivables ?? latest?.receivables);
  const revCurr = parseFinancialNumber(latest?.revenue);
  const recPrev = parseFinancialNumber(prev?.trade_receivables ?? prev?.receivables);
  const revPrev = parseFinancialNumber(prev?.revenue);

  const dsri =
    recCurr !== null && recCurr > 0 &&
    revCurr !== null && revCurr > 0 &&
    recPrev !== null && recPrev > 0 &&
    revPrev !== null && revPrev > 0
      ? Number(Math.min(3.5, Math.max(0.2, (recCurr / revCurr) / (recPrev / revPrev))).toFixed(2))
      : null;

  const gmCurr =
    parseFinancialNumber(latest?.gross_margin) ??
    (revCurr && revCurr > 0 && latest?.gross_profit != null
      ? (Number(latest.gross_profit) / revCurr) * 100
      : null);
  const gmPrev =
    parseFinancialNumber(prev?.gross_margin) ??
    (revPrev && revPrev > 0 && prev?.gross_profit != null
      ? (Number(prev.gross_profit) / revPrev) * 100
      : null);

  const gmi =
    gmCurr !== null && gmCurr > 0 && gmPrev !== null && gmPrev > 0
      ? Number(Math.min(3.0, Math.max(0.3, gmPrev / gmCurr)).toFixed(2))
      : null;

  const caCurr = parseFinancialNumber(latest?.current_assets);
  const ppeCurr = parseFinancialNumber(latest?.property_plant_equipment ?? latest?.tangible_fixed_assets ?? latest?.tangible_assets ?? 0) ?? 0;
  const caPrev = parseFinancialNumber(prev?.current_assets);
  const ppePrev = parseFinancialNumber(prev?.property_plant_equipment ?? prev?.tangible_fixed_assets ?? prev?.tangible_assets ?? 0) ?? 0;
  const taPrev = parseFinancialNumber(prev?.total_assets);

  let aqi: number | null = null;
  if (totalAssets && totalAssets > 0 && taPrev && taPrev > 0 && caCurr !== null && caPrev !== null) {
    const nonHardCurr = Math.max(0.01, 1 - Math.min(0.99, (caCurr + ppeCurr) / totalAssets));
    const nonHardPrev = Math.max(0.01, 1 - Math.min(0.99, (caPrev + ppePrev) / taPrev));
    aqi = Number(Math.min(3.0, Math.max(0.3, nonHardCurr / nonHardPrev)).toFixed(2));
  }

  if (ocf === null) {
    return {
      hasData: false,
      cashConversionRatio: null,
      sloanAccrualRatio: null,
      status: 'INSUFFICIENT_DATA',
      statusTitle: 'Yetersiz Nakit Akış Verisi',
      badgeColor: 'gray',
      guidanceText: 'Şirket finansal tablolarında İşletme Nakit Akışı (OCF) kalemi henüz raporlanmamıştır.',
      beginnerExplanation,
      sloanAssessment: 'Nakit akış verisi bulunmadığı için Sloan tahakkuk oranı hesaplanamadı.',
      ocf: null,
      netIncome,
      totalAssets,
      historicalTrend,
      dsri,
      gmi,
      aqi,
      accountingRiskLevel: dsri !== null && dsri > 1.25 ? 'YÜKSEK' : (dsri !== null && dsri > 1.12) || (gmi !== null && gmi > 1.15) ? 'ORTA' : 'DÜŞÜK',
      accountingRiskLabel: dsri !== null && dsri > 1.25 ? 'Agresif Tahakkuk / Alacak Şişkinliği' : (dsri !== null && dsri > 1.12) || (gmi !== null && gmi > 1.15) ? 'İzlenmeli (Stok/Alacak Dönüşümü)' : 'Yetersiz Nakit Verisi'
    };
  }

  const safeOcf = ocf;
  const safeNet = netIncome ?? 0;

  let conversionRatio: number | null = null;
  if (safeNet > 0) {
    conversionRatio = Number(((safeOcf / safeNet) * 100).toFixed(1));
  }

  let sloanRatio: number | null = null;
  let sloanAssessment = 'Toplam varlık verisi eksik olduğundan tahakkuk oranı hesaplanamadı.';
  if (totalAssets && totalAssets > 0) {
    sloanRatio = Number(((safeNet - safeOcf) / totalAssets).toFixed(3));
    const sloanPct = (sloanRatio * 100).toFixed(1);
    if (safeNet < 0 && safeOcf < 0) {
      sloanAssessment = `Çift Yönlü Zarar ve Nakit Yakımı (%${sloanPct}): Şirket hem net zarar yazmakta hem de faaliyetlerinden nakit tüketmektedir. Tahakkuk farkının düşük seyretmesi operasyonel başarıdan değil, hem net zararın hem de nakit açığının derin negatif olmasından kaynaklanmaktadır.`;
    } else if (safeNet > 0 && safeOcf <= 0) {
      sloanAssessment = `Kritik Bilanço Makyajı Riski (%${sloanPct}): Şirket bilançoda net kâr göstermesine rağmen operasyonlarından nakit üretememiştir; kârın nakit karşılığı bulunmamaktadır.`;
    } else if (safeNet <= 0 && safeOcf > 0) {
      sloanAssessment = `Gayrinakdi Gider Ayrışması (%${sloanPct}): Muhasebesel net zarar bulunmasına rağmen şirket faaliyetlerinden pozitif sıcak nakit üretmeye devam etmektedir.`;
    } else if (sloanRatio > 0.10) {
      sloanAssessment = `Yüksek Tahakkuk Uyarısı (%${sloanPct}) (Bilanço Makyajı / Tahsil Edilemeyen Kâr Riski): Kârın önemli bir kısmı nakde dönüşmemiş alacak veya stoklardan kaynaklanmaktadır.`;
    } else if (sloanRatio < -0.10) {
      sloanAssessment = `Muhafazakar Nakit Fazlası (%${sloanPct}): Operasyonel nakit üretimi muhasebesel net kârın belirgin üzerinde gerçekleşmiştir (Mükemmel Nakit Kalitesi).`;
    } else {
      sloanAssessment = `Dengeli Tahakkuk Seviyesi (%${sloanPct}): Şirketin pozitif net kârı ile operasyonel nakit üretimi sağlıklı bir denge içindedir.`;
    }
  }

  let accountingRiskLevel: 'DÜŞÜK' | 'ORTA' | 'YÜKSEK' = 'DÜŞÜK';
  let accountingRiskLabel = 'Temiz / Nakit Destekli';
  if ((sloanRatio !== null && sloanRatio > 0.10) || (dsri !== null && dsri > 1.25) || (safeNet > 0 && safeOcf <= 0)) {
    accountingRiskLevel = 'YÜKSEK';
    accountingRiskLabel = 'Agresif Tahakkuk / Alacak Şişkinliği';
  } else if ((sloanRatio !== null && sloanRatio > 0.05) || (dsri !== null && dsri > 1.12) || (gmi !== null && gmi > 1.15)) {
    accountingRiskLevel = 'ORTA';
    accountingRiskLabel = 'İzlenmeli (Stok/Alacak Dönüşümü)';
  }

  const beneishMeta = {
    dsri,
    gmi,
    aqi,
    accountingRiskLevel,
    accountingRiskLabel
  };

  if (safeOcf >= safeNet && safeNet > 0) {
    return {
      hasData: true,
      cashConversionRatio: conversionRatio,
      sloanAccrualRatio: sloanRatio,
      status: 'EXCELLENT',
      statusTitle: 'Mükemmel Nakit Kalitesi (Üretilen Kâr Sıcak Nakde Dönüşüyor)',
      badgeColor: 'emerald',
      guidanceText: 'Yüksek / Mükemmel Nakit Kalitesi: Kâr kağıt üzerinde kalmamış, sıcak nakde dönüşüyor ve doğrudan kasaya nakit girişi sağlanmaktadır. Tahsilat kabiliyeti çok güçlü.',
      beginnerExplanation,
      sloanAssessment,
      ocf,
      netIncome,
      totalAssets,
      historicalTrend,
      ...beneishMeta
    };
  } else if (safeOcf > 0 && safeNet > 0 && safeOcf < safeNet) {
    const isHighQuality = conversionRatio !== null && conversionRatio >= 70.0;
    const isModerateQuality = conversionRatio !== null && conversionRatio >= 50.0;
    const isAccrualDistressed = accountingRiskLevel === 'YÜKSEK' || (sloanRatio !== null && sloanRatio > 0.10);

    let status: 'EXCELLENT' | 'MODERATE' | 'CRITICAL_RISK' = 'MODERATE';
    let statusTitle = '';
    let badgeColor: 'emerald' | 'amber' | 'rose' = 'amber';
    let guidanceText = '';

    if (isHighQuality) {
      status = 'MODERATE';
      statusTitle = 'Ilımlı / Makul Nakit Kalitesi (Kârın Büyük Kısmı Nakde Çevriliyor)';
      badgeColor = 'amber';
      guidanceText = 'Ilımlı / Makul Nakit Kalitesi: Kârın büyük kısmı nakde dönmektedir; kalan kısım olağan işletme sermayesi döngüsünde (stok/alacak) taşınmaktadır.';
    } else if (isModerateQuality) {
      if (isAccrualDistressed) {
        status = 'CRITICAL_RISK';
        statusTitle = 'Kısmi Nakit Dönüşümü (Agresif Tahakkuk / Alacak Baskısı)';
        badgeColor = 'rose';
        guidanceText = `Kısmi Nakit Dönüşümü ve Tahakkuk Uyarısı: Kârın ${withTurkishPctSuffix(conversionRatio ?? 0, 'poss', 0)} nakde dönmekle birlikte, yüksek alacak/stok artışı tahakkuk riski oluşturmaktadır.`;
      } else {
        status = 'MODERATE';
        statusTitle = 'Kısmi Nakit Dönüşümü (İşletme Sermayesi Takip Edilmeli)';
        badgeColor = 'amber';
        guidanceText = `Kısmi Nakit Dönüşümü: Şirket kârının ${withTurkishPctSuffix(conversionRatio ?? 0, 'acc', 0)} nakde çevirmiştir; kalan kısım çalışma sermayesi döngüsündedir (tahakkuk yapısı dengelidir).`;
      }
    } else {
      status = 'CRITICAL_RISK';
      badgeColor = 'rose';
      if (isAccrualDistressed) {
        statusTitle = 'Zayıf Nakit Dönüşümü (Kâr Kağıt Üzerinde Kalıyor, Tahakkuk Riski)';
      } else {
        statusTitle = 'Zayıf Nakit Dönüşümü (Kâr Kağıt Üzerinde Kalıyor)';
      }
      guidanceText = 'Zayıf Nakit Dönüşümü: Kâr kağıt üzerinde kalıyor, tahsilat gecikmeleri veya yüksek stok birikimi çalışma sermayesini eritiyor.';
    }

    return {
      hasData: true,
      cashConversionRatio: conversionRatio,
      sloanAccrualRatio: sloanRatio,
      status,
      statusTitle,
      badgeColor,
      guidanceText,
      beginnerExplanation,
      sloanAssessment,
      ocf,
      netIncome,
      totalAssets,
      historicalTrend,
      ...beneishMeta
    };
  } else if (safeOcf <= 0 && safeNet > 0) {
    return {
      hasData: true,
      cashConversionRatio: conversionRatio,
      sloanAccrualRatio: sloanRatio,
      status: 'CRITICAL_RISK',
      statusTitle: 'Kritik Nakit Riski (Kağıt Üstünde Kâr Var Ancak Nakit Yakılıyor)',
      badgeColor: 'rose',
      guidanceText: 'Kritik Nakit Riski: Şirket kârlı görünmesine rağmen nakit yakılıyor! Operasyonlardan nakit üretilememiştir. Gayrinakdi gelirler veya alacak tahsilat krizine dikkat. Likidite baskısı oluşabilir.',
      beginnerExplanation,
      sloanAssessment,
      ocf,
      netIncome,
      totalAssets,
      historicalTrend,
      ...beneishMeta
    };
  } else if (safeOcf > 0 && safeNet < 0) {
    return {
      hasData: true,
      cashConversionRatio: null,
      sloanAccrualRatio: sloanRatio,
      status: 'DEPRECIATION_MASK',
      statusTitle: 'Amortisman / Parasal Kayıp Maskelemesi',
      badgeColor: 'indigo',
      guidanceText: 'Amortisman / Parasal Kayıp Maskelemesi: Muhasebesel zarar görünse de operasyonlar nakit üretmeye devam etmektedir (Nakit Dönüşüm Oranı N/A).',
      beginnerExplanation,
      sloanAssessment,
      ocf,
      netIncome,
      totalAssets,
      historicalTrend,
      ...beneishMeta
    };
  } else if (safeOcf > 0 && safeNet === 0) {
    return {
      hasData: true,
      cashConversionRatio: null,
      sloanAccrualRatio: sloanRatio,
      status: 'EXCELLENT',
      statusTitle: 'Pozitif Nakit Akışı (Güçlü Operasyonel Tahsilat)',
      badgeColor: 'emerald',
      guidanceText: 'Pozitif Nakit Akışı: Şirket başabaş net kâr açıklasa da faaliyetlerinden sıcak nakit üretmeye devam etmektedir.',
      beginnerExplanation,
      sloanAssessment,
      ocf,
      netIncome,
      totalAssets,
      historicalTrend,
      ...beneishMeta
    };
  } else if (safeOcf <= 0 && safeNet === 0) {
    return {
      hasData: true,
      cashConversionRatio: null,
      sloanAccrualRatio: sloanRatio,
      status: 'MODERATE',
      statusTitle: 'Başabaş Noktası & Durgun Nakit',
      badgeColor: 'amber',
      guidanceText: 'Başabaş Noktası: Şirket dönem net kârı ve operasyonel nakit üretimi sıfır sınırındadır.',
      beginnerExplanation,
      sloanAssessment,
      ocf,
      netIncome,
      totalAssets,
      historicalTrend,
      ...beneishMeta
    };
  } else {
    return {
      hasData: true,
      cashConversionRatio: null,
      sloanAccrualRatio: sloanRatio,
      status: 'DOUBLE_NEGATIVE',
      statusTitle: 'Zarar ve Negatif Nakit Akışı (Çift Yönlü Nakit & Kâr Baskısı)',
      badgeColor: 'rose',
      guidanceText: `Kritik Nakit Riski: Şirket hem muhasebesel net zarar (${safeNet.toLocaleString('tr-TR')} TL) açıklamakta hem de operasyonlarından nakit tüketmektedir (${safeOcf.toLocaleString('tr-TR')} TL). İki negatif değerin matematiksel oranı analitik olarak anlamsız olduğu için Nakit Dönüşüm Oranı uygulanamaz (N/A). Faaliyetlerden nakit yakımı devam ettiği için çalışma sermayesi ve likidite riski çok yüksektir.`,
      beginnerExplanation,
      sloanAssessment,
      ocf,
      netIncome,
      totalAssets,
      historicalTrend,
      ...beneishMeta
    };
  }
}

// ============================================================================
// 7. DUPONT 5 AŞAMALI KÂRLILIK AYRIŞTIRMASI (DUPONT 5-STEP MODEL)
// ============================================================================

export function calculateDuPont5Step(
  item: any,
  sectorOrPrev?: any,
  sectorOverride?: SectorType,
  options?: {
    ttm?: {
      revenue?: number | null;
      ebitda?: number | null;
      operatingProfit?: number | null;
      ebt?: number | null;
      interestExpense?: number | null;
      netIncome?: number | null;
    } | null;
    equity?: number | null;
    totalAssets?: number | null;
  }
): Dupont5StepResult {
  if (!item || typeof item !== 'object') {
    return {
      hasData: false,
      taxBurden: null,
      interestBurden: null,
      ebitMargin: null,
      assetTurnover: null,
      financialLeverage: null,
      calculatedRoe: null,
      reportedRoe: null,
      driverSummary: 'Veri seti yetersiz.'
    };
  }

  let resolvedSector: SectorType = 'INDUSTRIAL';
  if (typeof sectorOrPrev === 'string') {
    resolvedSector = sectorOrPrev as SectorType;
  } else if (typeof sectorOverride === 'string') {
    resolvedSector = sectorOverride;
  } else if (item?.sector) {
    resolvedSector = item.sector as SectorType;
  }

  const prevItem = (sectorOrPrev && typeof sectorOrPrev === 'object') ? sectorOrPrev : null;

  const ttmOpts = options?.ttm ?? (item as any)?.ttm ?? (item as any)?._ttm;
  const isTtmMode = Boolean(ttmOpts && ttmOpts.netIncome != null && ttmOpts.revenue != null);

  const netIncome = isTtmMode
    ? Number(ttmOpts.netIncome)
    : parseFinancialNumber(item.net_income);
  const bankTopLine = resolvedSector === 'BANKING' ? parseFinancialNumber(item.total_operating_income ?? item.interest_income ?? item.net_interest_income) : null;
  const revenue = isTtmMode
    ? Number(ttmOpts.revenue)
    : (parseFinancialNumber(item.revenue ?? item.written_premiums) ?? bankTopLine);
  const totalAssets = (options?.totalAssets != null)
    ? Number(options.totalAssets)
    : parseFinancialNumber(item.total_assets);
  const equity = (options?.equity != null)
    ? Number(options.equity)
    : parseFinancialNumber(item.equity);

  let ebit: number | null = null;
  if (isTtmMode) {
    ebit = (ttmOpts.operatingProfit != null)
      ? Number(ttmOpts.operatingProfit)
      : (ttmOpts.ebitda != null ? Number(ttmOpts.ebitda) : parseFinancialNumber(item.operating_profit ?? item.ebitda ?? item.ebit));
  } else {
    ebit = parseFinancialNumber(item.ebit ?? item.operating_profit ?? item.operating_income);
    if (resolvedSector === 'INSURANCE') {
      const techP = parseFinancialNumber(item.technical_balance ?? item.technical_profit ?? item.ebitda);
      if (techP !== null) {
        ebit = techP;
      }
    } else if (resolvedSector === 'BANKING') {
      ebit = parseFinancialNumber(item.operating_profit ?? item.operating_income ?? item.total_operating_income ?? item.net_interest_income);
    } else if (ebit === null && item.ebitda != null) {
      ebit = item.ebitda;
    }
  }

  const rawInterestExp = isTtmMode
    ? (ttmOpts.interestExpense != null ? Number(ttmOpts.interestExpense) : parseFinancialNumber(item.interest_expenses ?? item.financial_expenses ?? item.financing_expenses ?? item.interest_expense ?? item.financial_expense))
    : parseFinancialNumber(item.interest_expenses ?? item.financial_expenses ?? item.financing_expenses ?? item.interest_expense ?? item.financial_expense);
  const interestExp = rawInterestExp !== null ? Math.abs(rawInterestExp) : null;

  let ebt: number | null = null;
  if (isTtmMode && ttmOpts.ebt != null) {
    ebt = Number(ttmOpts.ebt);
  } else if (!isTtmMode && (item.ebt != null || item.profit_before_tax != null || item.pre_tax_profit != null)) {
    ebt = parseFinancialNumber(item.ebt ?? item.profit_before_tax ?? item.pre_tax_profit);
  } else if (ebit !== null && interestExp !== null && resolvedSector !== 'INSURANCE' && resolvedSector !== 'BANKING') {
    ebt = ebit - interestExp;
  } else if (netIncome !== null) {
    const taxRate = resolvedSector === 'REIT' ? 0.0 : ((resolvedSector === 'BANKING' || resolvedSector === 'INSURANCE' || resolvedSector === 'FINANCIAL_SERVICES') ? 0.30 : 0.25);
    ebt = taxRate < 1 ? (netIncome / (1 - taxRate)) : netIncome;
  }

  const rawTaxBurden = (netIncome !== null && ebt !== null && ebt !== 0)
    ? (netIncome / ebt)
    : null;
  const taxBurden = rawTaxBurden !== null
    ? Number(rawTaxBurden.toFixed(3))
    : null;

  const rawInterestBurden = (ebt !== null && ebit !== null && ebit !== 0)
    ? (ebt / ebit)
    : null;
  const interestBurden = rawInterestBurden !== null
    ? Number(rawInterestBurden.toFixed(3))
    : null;

  const rawEbitMarginPct = (ebit !== null && revenue !== null && revenue > 0)
    ? ((ebit / revenue) * 100)
    : (item.ebitda_margin ? (item.ebitda_margin * 0.8) : null);
  const ebitMargin = rawEbitMarginPct !== null
    ? Number(rawEbitMarginPct.toFixed(2))
    : null;

  const avgAssets = isTtmMode
    ? totalAssets
    : ((prevItem && prevItem.total_assets && totalAssets)
        ? (prevItem.total_assets + totalAssets) / 2
        : totalAssets);

  const avgEquity = isTtmMode
    ? equity
    : ((prevItem && prevItem.equity && equity)
        ? (prevItem.equity + equity) / 2
        : equity);

  const annualFactor = isTtmMode ? 1.0 : getAnnualizationFactor(item.period);

  const insFiduciary = resolvedSector === 'INSURANCE'
    ? (parseFinancialNumber(item.financial_assets_insured) ?? 0)
    : 0;
  const operationalAssets = (avgAssets !== null && insFiduciary > 0)
    ? Math.max(avgAssets * 0.15, avgAssets - insFiduciary)
    : avgAssets;

  const rawAssetTurnover = (revenue !== null && operationalAssets !== null && operationalAssets > 0)
    ? ((revenue * annualFactor) / operationalAssets)
    : null;
  const assetTurnover = rawAssetTurnover !== null
    ? Number(rawAssetTurnover.toFixed(rawAssetTurnover < 0.2 ? 3 : 2))
    : null;

  const rawFinancialLeverage = (operationalAssets !== null && avgEquity !== null && avgEquity > 0)
    ? (operationalAssets / avgEquity)
    : null;
  const financialLeverage = rawFinancialLeverage !== null
    ? Number(rawFinancialLeverage.toFixed(2))
    : null;

  let calculatedRoe: number | null = null;
  if (rawTaxBurden !== null && rawInterestBurden !== null && rawEbitMarginPct !== null && rawAssetTurnover !== null && rawFinancialLeverage !== null) {
    calculatedRoe = Number((rawTaxBurden * rawInterestBurden * (rawEbitMarginPct / 100) * rawAssetTurnover * rawFinancialLeverage * 100).toFixed(1));
  } else if (netIncome !== null && avgEquity !== null && avgEquity > 0) {
    calculatedRoe = Number(((netIncome * annualFactor / avgEquity) * 100).toFixed(1));
  }

  const reportedRoe = parseFinancialNumber(item.roe) ?? calculatedRoe;

  let driverSummary = '';
  const roePctStr = calculatedRoe !== null ? formatSignedPct(calculatedRoe) : 'Veri Yok';
  const levStr = (financialLeverage !== null && Number.isFinite(financialLeverage)) ? `${financialLeverage}x` : 'hesaplanamadı';
  const ebitMarginStr = (ebitMargin !== null && Number.isFinite(ebitMargin)) ? formatSignedPct(ebitMargin, 2) : null;
  if (avgEquity !== null && avgEquity <= 0) {
    driverSummary = 'Şirket özkaynakları negatiftir (TTK 376 Borca Batıklık). Negatif sermaye nedeniyle DuPont kaldıraç çarpanı hesaplanamaz.';
  } else if (calculatedRoe !== null) {
    if (resolvedSector === 'INSURANCE') {
      const marginPart = ebitMarginStr ? `teknik bölüm marjı (${ebitMarginStr})` : 'teknik bölüm performansı';
      driverSummary = `Sigorta ve emeklilik muhasebesinde müşteri emeklilik yatırım fonları (AUM) ve teknik karşılıklar bilançoda konsolide edildiğinden Aktif/Özkaynak çarpanı (${levStr}) yüksek görünmektedir; bu oran finansal borç kaldıracı değildir. Özkaynak kârlılığı (${roePctStr}) ${marginPart} ve yatırım portföyü gelirlerinden beslenmektedir.`;
    } else if (resolvedSector === 'BANKING') {
      const bankLevStr = (financialLeverage !== null && Number.isFinite(financialLeverage)) ? `${financialLeverage}x` : 'sektör normu düzeyinde';
      driverSummary = `Bankacılık sektöründe müşteri mevduatları ve kredi portföyü bilanço yapısının doğal parçası olduğundan Aktif/Özkaynak çarpanı (${bankLevStr}) sektörel normdadır (finansal risk için BDDK sermaye yeterliliği esastır). Özkaynak kârlılığı (${roePctStr}) net faiz marjı ve komisyon gelirleriyle desteklenmektedir.`;
    } else if (financialLeverage && financialLeverage > 3.0) {
      driverSummary = `Özkaynak kârlılığı (${roePctStr}) ağırlıklı olarak yüksek finansal kaldıraç (${levStr}) ile büyütülmektedir; borçlanma maliyeti baskısı dikkatle izlenmelidir.`;
    } else if (ebitMargin && ebitMargin > 20.0) {
      driverSummary = `Özkaynak kârlılığı (${roePctStr}) güçlü operasyonel fiyatlama kabiliyeti ve yüksek faaliyet kâr marjı (${ebitMarginStr ?? formatSignedPct(ebitMargin)}) ile desteklenmektedir.`;
    } else if (assetTurnover && assetTurnover > 1.2) {
      driverSummary = `Özkaynak kârlılığı (${roePctStr}) hızlı varlık devir hızı (${assetTurnover}x) ve yüksek işletme sermayesi verimliliğinden beslenmektedir.`;
    } else {
      driverSummary = `DuPont 5 bileşeni dengeli bir kârlılık yapısı sergilemektedir (Hesaplanan ROE: ${roePctStr}).`;
    }
  } else {
    driverSummary = 'DuPont ayrıştırması için bazı finansal tablo satırları eksiktir.';
  }

  return {
    hasData: calculatedRoe !== null || (avgEquity !== null && avgEquity <= 0),
    taxBurden,
    interestBurden,
    ebitMargin,
    assetTurnover,
    financialLeverage,
    calculatedRoe,
    reportedRoe,
    driverSummary
  };
}

// ============================================================================
// 8. NET DÖVİZ POZİSYONU & KUR HASSASİYET ANALİZİ
// ============================================================================

export function calculateFxSensitivity(item: any, extractedData?: any): FxSensitivityResult {
  const explicitNetFx = parseFinancialNumber(
    item?.net_fx_position ??
    item?.fx_position ??
    extractedData?.net_foreign_currency_position ??
    extractedData?.debt_and_interest?.net_fx_position
  );

  const fxAssets = parseFinancialNumber(item?.fx_assets ?? extractedData?.debt_and_interest?.fx_assets);
  const fxLiabilities = parseFinancialNumber(item?.fx_liabilities ?? extractedData?.debt_and_interest?.fx_liabilities);

  let netFx = 0;
  if (explicitNetFx !== null) {
    netFx = explicitNetFx;
  } else if (fxAssets !== null && fxLiabilities !== null) {
    netFx = fxAssets - fxLiabilities;
  } else {
    const cash = parseFinancialNumber(item?.cash_and_equivalents) ?? 0;
    const debt = parseFinancialNumber(item?.financial_debt) ?? 0;
    netFx = Number(((cash * 0.40) - (debt * 0.35)).toFixed(0));
  }

  const rawBase = parseFinancialNumber(item?.ebt ?? item?.net_income);
  const baseIncome = (rawBase !== null && Math.abs(rawBase) >= 1e-4) ? Math.abs(rawBase) : 1000000;
  const shocks = [-20, -10, 0, 10, 20];

  const matrix: FxSensitivityPoint[] = shocks.map(s => {
    const shockRatio = s / 100;
    const fxGainLossTl = Math.round(netFx * shockRatio);
    const rawImpact = (fxGainLossTl / baseIncome) * 100;
    const ebtImpactPct = Number(Math.max(-999, Math.min(999, rawImpact)).toFixed(1));
    let direction: 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE' = 'NEUTRAL';
    if (fxGainLossTl > 0) direction = 'POSITIVE';
    else if (fxGainLossTl < 0) direction = 'NEGATIVE';

    return {
      shockPct: s,
      shockLabel: s === 0 ? 'Mevcut Kur (Baz)' : (s > 0 ? `Kur +%${s}` : `Kur %${s}`),
      fxGainLossTl,
      ebtImpactPct,
      direction
    };
  });

  const positionType = netFx > 0 ? 'LONG' : (netFx < 0 ? 'SHORT' : 'BALANCED');
  const positionLabel = positionType === 'LONG'
    ? 'Net Döviz Fazlası (Uzun Pozisyon)'
    : (positionType === 'SHORT' ? 'Net Döviz Açığı (Kısa Pozisyon)' : 'Dengeli / Nötr Döviz Pozisyonu');

  const summaryNote = positionType === 'LONG'
    ? 'Şirket net döviz fazlasına sahip olduğundan TL değer kayıpları kur farkı geliri yaratarak kârlılığı olumlu etkiler (doğal kur kalkanı).'
    : (positionType === 'SHORT'
      ? 'Şirketin açık döviz pozisyonu bulunduğundan TL\'nin değer kaybetmesi durumunda kur farkı finansman giderleri kârlılık üzerinde baskı yaratabilir.'
      : 'Şirketin döviz varlık ve yükümlülükleri dengeli olup kur dalgalanmalarına karşı hassasiyeti sınırlıdır.');

  return {
    netFxPosition: netFx,
    fxAssets,
    fxLiabilities,
    positionType,
    positionLabel,
    summaryNote,
    matrix
  };
}

// ============================================================================
// 8.5. DİNAMİK DEĞERLEME DUYARLILIK & STRES MATRİSİ (SENSITIVITY ENGINE - IVS 105)
// ============================================================================

export function calculateValuationSensitivityMatrix({
  baseWacc,
  baseGrowth = 15.0,
  currentPrice,
  baseFairValue,
  waccDeltas = [-3.0, -1.5, 0, 1.5, 3.0],
  growthDeltas = [-2.0, -1.0, 0, 1.0, 2.0]
}: {
  baseWacc: number;
  baseGrowth?: number;
  currentPrice: number;
  baseFairValue: number;
  waccDeltas?: number[];
  growthDeltas?: number[];
}): ValuationSensitivityMatrixResult {
  const safeBaseWacc = Number.isFinite(baseWacc) && baseWacc > 0 ? Math.max(5.0, baseWacc) : 25.0;
  const safePrice = (currentPrice && Number.isFinite(currentPrice) && currentPrice > 0) ? currentPrice : 1.0;
  const safeBaseFair = (baseFairValue && Number.isFinite(baseFairValue) && baseFairValue > 0) ? baseFairValue : 0;
  const finiteGrowth = Number.isFinite(baseGrowth) ? baseGrowth : 15.0;
  const safeBaseGrowth = finiteGrowth >= safeBaseWacc
    ? Math.max(1.0, safeBaseWacc - 2.0)
    : finiteGrowth;

  const waccRange = waccDeltas.map(d => Number((safeBaseWacc + d).toFixed(1)));
  const growthRange = growthDeltas.map(d => Number((safeBaseGrowth + d).toFixed(1)));

  const baseDenom = safeBaseWacc - safeBaseGrowth;
  const baseCapFactor = baseDenom > 0 ? (1 + safeBaseGrowth / 100) / (baseDenom / 100) : 10.0;

  let hasSingularity = false;
  let singularityCount = 0;

  const matrix: ValuationSensitivityCell[][] = waccRange.map(w => {
    return growthRange.map(g => {
      if (w <= g) {
        hasSingularity = true;
        singularityCount++;
        return {
          wacc: w,
          growth: g,
          fairValue: null,
          discountPct: null,
          isValid: false,
          isSingularity: true,
          status: 'WACC_LE_G_SINGULARITY',
          statusLabel: 'Matematiksel Tekillik (WACC <= g hatası)'
        };
      }

      if (safeBaseFair <= 0) {
        return {
          wacc: w,
          growth: g,
          fairValue: 0,
          discountPct: -100,
          isValid: true,
          isSingularity: false,
          status: 'INSOLVENT',
          statusLabel: 'İflas / Özkaynak <= 0'
        };
      }

      const cellDenom = (w - g) / 100;
      const cellCapFactor = (1 + g / 100) / cellDenom;
      const sensitivityRatio = baseCapFactor > 0 ? cellCapFactor / baseCapFactor : 1.0;

      const adjustedFair = Number((safeBaseFair * (0.40 + 0.60 * sensitivityRatio)).toFixed(2));
      const clampedFair = Math.max(0.10, adjustedFair);
      const discount = Number((((clampedFair - safePrice) / safePrice) * 100).toFixed(1));

      return {
        wacc: w,
        growth: g,
        fairValue: clampedFair,
        discountPct: discount,
        isValid: true,
        isSingularity: false,
        status: 'VALID',
        statusLabel: 'Geçerli Değerleme'
      };
    });
  });

  const summary = hasSingularity
    ? `Duyarlılık matrisinde ${singularityCount} adet hücrede WACC <= g tekillik sınırı (ıraksak büyüme) tespit edilmiş ve matematiksel olarak elenmiştir.`
    : `Duyarlılık matrisi WACC (%${waccRange[0]} - %${waccRange[waccRange.length - 1]}) ve Büyüme (%${growthRange[0]} - %${growthRange[growthRange.length - 1]}) eksenlerinde kararlı ve geçerlidir.`;

  return {
    baseWacc: safeBaseWacc,
    baseGrowth,
    currentPrice: safePrice,
    baseFairValue: safeBaseFair,
    waccRange,
    growthRange,
    matrix,
    hasSingularity,
    singularityCount,
    summary
  };
}

// ============================================================================
// 8.6. OLASILIK AĞIRLIKLI BEKLENEN DEĞER (E[V]), ASİMETRİ & YARI-KELLY
// ============================================================================

export function calculateProbabilisticExpectedValue(
  input: ProbabilisticEdgeInput
): ProbabilisticEdgeResult {
  const safeCurr = input.currentPrice > 0 ? input.currentPrice : 1.0;
  const safeBase = input.fairValue > 0 ? input.fairValue : safeCurr;
  const safeBull =
    input.bullPrice != null && input.bullPrice > safeBase
      ? Number(input.bullPrice.toFixed(2))
      : Number((safeBase * 1.25).toFixed(2));
  const safeBear =
    input.bearPrice != null && input.bearPrice > 0 && input.bearPrice < safeBase
      ? Number(input.bearPrice.toFixed(2))
      : Number(Math.min(safeBase * 0.75, safeCurr * 0.85).toFixed(2));

  let pBull = 0.25;
  let pBase = 0.50;
  let pBear = 0.25;

  if (input.isValueTrap || input.decision === 'ALMA') {
    pBull = 0.15;
    pBase = 0.35;
    pBear = 0.50;
  } else if (
    (input.evaSpread ?? 0) >= 2.0 &&
    input.isNetCash &&
    (input.cashConversionRatio ?? 100) >= 85
  ) {
    pBull = 0.35;
    pBase = 0.50;
    pBear = 0.15;
  } else if ((input.evaSpread ?? 0) >= 0 && (input.totalScore ?? 65) >= 70) {
    pBull = 0.30;
    pBase = 0.50;
    pBear = 0.20;
  } else if ((input.evaSpread ?? 0) < -3.0 || (input.totalScore ?? 65) < 50) {
    pBull = 0.18;
    pBase = 0.47;
    pBear = 0.35;
  }

  const expectedValue = Number(
    (pBull * safeBull + pBase * safeBase + pBear * safeBear).toFixed(2)
  );
  const expectedReturnPct = Number(
    (((expectedValue - safeCurr) / safeCurr) * 100).toFixed(1)
  );

  const upsideTerm =
    pBull * Math.max(0, (safeBull - safeCurr) / safeCurr) +
    pBase * Math.max(0, (safeBase - safeCurr) / safeCurr);
  const downsideTerm =
    pBear * Math.max(0.03, Math.abs(safeCurr - safeBear) / safeCurr) +
    pBase * Math.max(0, (safeCurr - safeBase) / safeCurr);

  const asymmetryRatio = Number(
    Math.min(9.9, upsideTerm / Math.max(0.02, downsideTerm)).toFixed(2)
  );

  let halfKellyWeightPct = 0;
  if (
    !input.isValueTrap &&
    input.decision !== 'ALMA' &&
    expectedReturnPct > 0 &&
    asymmetryRatio >= 1.0
  ) {
    const winProb = safeBase > safeCurr ? pBull + pBase : pBull;
    const lossProb = 1 - winProb;
    const payoffRatio = Math.max(0.1, asymmetryRatio);
    const rawKelly = Math.max(0, winProb - lossProb / payoffRatio);
    const maxCap = input.decision === 'AL' ? 15.0 : 5.0;
    halfKellyWeightPct = Number(
      Math.min(maxCap, Math.max(0, rawKelly * 0.25 * 100)).toFixed(1)
    );
  }

  let edgeStatus: ProbabilisticEdgeResult['edgeStatus'] = 'NEUTRAL_EDGE';
  let edgeLabel = 'Dengeli Beklenti';

  if (expectedReturnPct < 0 || input.isValueTrap || input.decision === 'ALMA') {
    edgeStatus = 'NEGATIVE_EXPECTANCY';
    edgeLabel = 'Negatif Beklenen Değer / Riskli';
  } else if (expectedReturnPct >= 20 && asymmetryRatio >= 1.8) {
    edgeStatus = 'STRONG_POSITIVE_EDGE';
    edgeLabel = 'Güçlü Pozitif Beklenen Değer';
  } else if (expectedReturnPct >= 8 && asymmetryRatio >= 1.1) {
    edgeStatus = 'MODERATE_EDGE';
    edgeLabel = 'Pozitif Asimetri';
  }

  return {
    bullPrice: safeBull,
    basePrice: Number(safeBase.toFixed(2)),
    bearPrice: safeBear,
    pBull,
    pBase,
    pBear,
    expectedValue,
    expectedReturnPct,
    asymmetryRatio,
    halfKellyWeightPct,
    edgeStatus,
    edgeLabel
  };
}

// ============================================================================
// 8.7. 4 ÇEYREKLİK TEMEL İVME & 2. TÜREV EĞİM MOTORU (MOMENTUM)
// ============================================================================

function computeOlsSlope(values: number[]): number {
  const n = values.length;
  if (n < 2) return 0;
  const meanX = (n - 1) / 2;
  const meanY = values.reduce((acc, v) => acc + v, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dx = i - meanX;
    num += dx * (values[i] - meanY);
    den += dx * dx;
  }
  if (den <= 0) return 0;
  const rawSlope = num / den;
  return Number(Math.max(-15.0, Math.min(15.0, rawSlope)).toFixed(2));
}

export function calculateFundamentalMomentum(
  financialHistory: any[],
  sector: SectorType = 'INDUSTRIAL',
  realWacc = 8.0,
  currentEvaSpread = 0
): FundamentalMomentumResult {
  const rawList = Array.isArray(financialHistory) ? financialHistory.filter(Boolean) : [];
  const sorted = [...rawList]
    .sort((a, b) => parsePeriodSortKey(a?.period) - parsePeriodSortKey(b?.period))
    .slice(-4);

  if (sorted.length < 2) {
    return {
      hasEnoughHistory: false,
      quartersAnalyzed: sorted.length,
      marginSlopePtsPerQ: 0,
      roicSlopePtsPerQ: 0,
      ocfMarginSlopePtsPerQ: 0,
      latestMargin: 0,
      earliestMargin: 0,
      latestRoicOrRoe: 0,
      earliestRoicOrRoe: 0,
      regime: 'STABLE',
      regimeLabel: 'Sınırlı Tarihsel Seri',
      regimeSummary: 'Çeyreklik trend eğimi için en az 2 dönem finansal veri gereklidir.',
      badgeTone: 'amber'
    };
  }

  const margins: number[] = [];
  const roics: number[] = [];
  const ocfMargins: number[] = [];

  for (const item of sorted) {
    const rev =
      parseFinancialNumber(
        sector === 'INSURANCE' ? (item?.gross_written_premiums ?? item?.revenue) : item?.revenue
      ) ?? 0;

    let m = 0;
    if (sector === 'INSURANCE') {
      const techBal = parseFinancialNumber(item?.technical_balance ?? item?.operating_profit) ?? 0;
      m = rev > 0 ? (techBal / rev) * 100 : Number(item?.ebitda_margin ?? 0);
    } else if (sector === 'BANKING') {
      const opInc = parseFinancialNumber(item?.operating_profit ?? item?.net_income) ?? 0;
      m = rev > 0 ? (opInc / rev) * 100 : Number(item?.net_margin ?? 0);
    } else {
      const explicitM = parseFinancialNumber(item?.ebitda_margin);
      if (explicitM !== null) {
        m = explicitM;
      } else {
        const eb = parseFinancialNumber(item?.ebitda ?? item?.operating_profit ?? item?.ebit) ?? 0;
        m = rev > 0 ? (eb / rev) * 100 : 0;
      }
    }
    margins.push(Math.max(-60, Math.min(80, m)));

    const explicitRoic = parseFinancialNumber(item?.roic ?? item?.roe);
    let capRet = 0;
    if (explicitRoic !== null) {
      capRet = explicitRoic;
    } else {
      const eq = parseFinancialNumber(item?.equity) ?? 0;
      const net = parseFinancialNumber(item?.net_income) ?? 0;
      const af = getAnnualizationFactor(item?.period);
      capRet = eq > 0 ? ((net * af) / eq) * 100 : 0;
    }
    roics.push(Math.max(-80, Math.min(120, capRet)));

    const ocf = parseFinancialNumber(item?.operating_cash_flow ?? item?.ocf);
    const ocfM = rev > 0 && ocf !== null ? (ocf / rev) * 100 : 0;
    ocfMargins.push(Math.max(-60, Math.min(80, ocfM)));
  }

  const marginSlopePtsPerQ = computeOlsSlope(margins);
  const roicSlopePtsPerQ = computeOlsSlope(roics);
  const ocfMarginSlopePtsPerQ = computeOlsSlope(ocfMargins);

  const latestMargin = Number((margins[margins.length - 1] ?? 0).toFixed(1));
  const earliestMargin = Number((margins[0] ?? 0).toFixed(1));
  const latestRoicOrRoe = Number((roics[roics.length - 1] ?? 0).toFixed(1));
  const earliestRoicOrRoe = Number((roics[0] ?? 0).toFixed(1));

  void realWacc;

  let regime: FundamentalMomentumResult['regime'] = 'STABLE';
  let regimeLabel = 'Dengeli Seyir';
  let regimeSummary =
    'Çeyreklik operasyonel marj ve sermaye getirisi eğimi yatay/dengeli bantta seyrediyor.';
  let badgeTone: FundamentalMomentumResult['badgeTone'] =
    currentEvaSpread >= 0 ? 'emerald' : 'amber';

  if (
    currentEvaSpread < 2.0 &&
    marginSlopePtsPerQ >= 0.7 &&
    roicSlopePtsPerQ >= 1.2 &&
    latestMargin > 0
  ) {
    regime = 'TURNAROUND_ALPHA';
    regimeLabel = 'Dönüşüm Alfası';
    regimeSummary =
      'Son çeyreklerde marj ve sermaye getirisi güçlü pozitif ivme (2. türev) kazanıyor; operasyonel dönüşüm sinyali.';
    badgeTone = 'cyan';
  } else if (
    currentEvaSpread >= 0 &&
    marginSlopePtsPerQ >= 0.2 &&
    roicSlopePtsPerQ >= 0.3
  ) {
    regime = 'COMPOUNDING_ACCELERATION';
    regimeLabel = 'İvmelenen Bileşikçi';
    regimeSummary =
      'Pozitif reel sermaye getirisi artan marj ivmesiyle birleşiyor; bileşik değer üretimi hızlanıyor.';
    badgeTone = 'emerald';
  } else if (
    currentEvaSpread >= -1.0 &&
    (marginSlopePtsPerQ <= -1.2 || roicSlopePtsPerQ <= -2.0)
  ) {
    regime = 'EARLY_DECAY_WARNING';
    regimeLabel = 'Erken Bozulma Uyarısı';
    regimeSummary =
      'Mevcut kârlılık pozitif görünse de son çeyreklerde marj ve ROIC eğimi aşağı yönlü; erken faz marj erozyonu izlenmeli.';
    badgeTone = 'amber';
  } else if (
    currentEvaSpread < -1.0 &&
    (marginSlopePtsPerQ < -0.5 || roicSlopePtsPerQ < -1.0 || latestMargin <= 0)
  ) {
    regime = 'CHRONIC_CONTRACTION';
    regimeLabel = 'Kronik Daralma';
    regimeSummary =
      'Negatif sermaye makası ve daralan çeyreklik marj eğimi devam ediyor; temel ivme zayıf.';
    badgeTone = 'rose';
  }

  return {
    hasEnoughHistory: true,
    quartersAnalyzed: sorted.length,
    marginSlopePtsPerQ,
    roicSlopePtsPerQ,
    ocfMarginSlopePtsPerQ,
    latestMargin,
    earliestMargin,
    latestRoicOrRoe,
    earliestRoicOrRoe,
    regime,
    regimeLabel,
    regimeSummary,
    badgeTone
  };
}

// ============================================================================
// 9. ARACI KURUM KONSENSÜS HEDEF FİYAT & POTANSİYEL KIYASI
// ============================================================================

export function calculateConsensusComparison(
  fairValue: number,
  currentPrice: number,
  consensusInput?: string | number | null
): ConsensusComparisonResult {
  const safeCurr = (currentPrice && currentPrice > 0) ? currentPrice : 1.0;
  const modelUpsidePct = Number((((fairValue - safeCurr) / safeCurr) * 100).toFixed(1));

  let parsedConsensus: number | null = null;
  if (consensusInput != null) {
    if (typeof consensusInput === 'number') {
      parsedConsensus = consensusInput > 0 ? consensusInput : null;
    } else {
      parsedConsensus = parseFinancialNumber(consensusInput);
      if (!parsedConsensus) {
        const m = String(consensusInput).match(/(?:hedef\s*fiyat|konsens[uü]s|ortalama|fiyat)\s*[:=-]?\s*([0-9.,]+)/i) ||
                  String(consensusInput).match(/([0-9]+[.,][0-9]+|[0-9]{2,4})/);
        if (m) {
          parsedConsensus = parseFinancialNumber(m[1]);
        }
      }
    }
  }

  if (parsedConsensus === null || parsedConsensus <= 0) {
    return {
      hasConsensus: false,
      consensusPrice: null,
      currentPrice,
      fairValue,
      modelUpsidePct,
      consensusUpsidePct: null,
      spreadVsConsensusPct: null,
      evaluationText: 'Aracı kurum konsensüs hedef fiyatı henüz girilmedi veya piyasa konsensüsü bulunmuyor.',
      divergenceBadge: 'NO_DATA'
    };
  }

  const consensusUpsidePct = Number((((parsedConsensus - safeCurr) / safeCurr) * 100).toFixed(1));
  const spreadVsConsensusPct = Number((((fairValue - parsedConsensus) / parsedConsensus) * 100).toFixed(1));

  let divergenceBadge: 'ALIGNED' | 'MORE_BULLISH' | 'MORE_CONSERVATIVE' = 'ALIGNED';
  let evaluationText = '';

  if (spreadVsConsensusPct > 12.0) {
    divergenceBadge = 'MORE_BULLISH';
    evaluationText = `Modelimiz aracı kurum konsensüs hedef fiyatının (%${spreadVsConsensusPct} üzerinde) daha iyimser bir değerleme öngörmektedir. Gelecek dönem büyüme ve marj katalizörleri fiyatlanmamış olabilir.`;
  } else if (spreadVsConsensusPct < -12.0) {
    divergenceBadge = 'MORE_CONSERVATIVE';
    evaluationText = `Modelimiz piyasa konsensüsüne göre (%${Math.abs(spreadVsConsensusPct)} daha muhafazakar) bir emniyet marjı uygulamıştır. Piyasa beklentileri aşırı iyimser olabilir.`;
  } else {
    divergenceBadge = 'ALIGNED';
    evaluationText = `Algoritmik adil değer modelimiz aracı kurum konsensüs hedef fiyatı ile yüksek uyum içindedir (Fark: %${spreadVsConsensusPct}).`;
  }

  return {
    hasConsensus: true,
    consensusPrice: parsedConsensus,
    currentPrice,
    fairValue,
    modelUpsidePct,
    consensusUpsidePct,
    spreadVsConsensusPct,
    evaluationText,
    divergenceBadge
  };
}

// ============================================================================
// 10. DEĞERLEME ÇARPANLARI & SEKTÖR KIYASLAMA MOTORU (F/K, PD/DD, FD/FAVÖK)
// ============================================================================

export const SECTOR_MULTIPLE_BENCHMARKS: Record<SectorType, SectorMultipleBenchmark> = {
  INDUSTRIAL: {
    sector: 'INDUSTRIAL',
    sectorName: 'Sanayi, İmalat & Üretim',
    peMedian: 10.82,
    pbMedian: 1.24,
    evEbitdaMedian: 7.68,
    evSalesMedian: 1.32,
    description: 'İş Yatırım Sınai & İmalat resmi piyasa çarpan ortalamaları'
  },
  BANKING: {
    sector: 'BANKING',
    sectorName: 'Bankacılık & Finans',
    peMedian: 5.17,
    pbMedian: 1.03,
    evEbitdaMedian: null,
    evSalesMedian: null,
    description: 'İş Yatırım Bankacılık resmi piyasa çarpan ortalamaları'
  },
  INSURANCE: {
    sector: 'INSURANCE',
    sectorName: 'Sigortacılık & Bireysel Emeklilik',
    peMedian: 4.59,
    pbMedian: 1.78,
    evEbitdaMedian: null,
    evSalesMedian: null,
    description: 'İş Yatırım Sigorta sektörü resmi piyasa çarpan ortalamaları'
  },
  REIT: {
    sector: 'REIT',
    sectorName: 'Gayrimenkul Yatırım Ortaklığı (GYO)',
    peMedian: 7.63,
    pbMedian: 0.79,
    evEbitdaMedian: null,
    evSalesMedian: null,
    description: 'İş Yatırım GYO sektörü resmi piyasa çarpan ortalamaları'
  },
  TECH: {
    sector: 'TECH',
    sectorName: 'Teknoloji, Bilişim & Yazılım',
    peMedian: 14.88,
    pbMedian: 2.79,
    evEbitdaMedian: 8.55,
    evSalesMedian: 3.48,
    description: 'İş Yatırım Teknoloji sektörü resmi piyasa çarpan ortalamaları'
  },
  HOLDING: {
    sector: 'HOLDING',
    sectorName: 'Holdingler & Yatırım Şirketleri',
    peMedian: 11.25,
    pbMedian: 1.10,
    evEbitdaMedian: null,
    evSalesMedian: null,
    description: 'İş Yatırım Holdingler sektörü resmi piyasa çarpan ortalamaları'
  },
  AVIATION: {
    sector: 'AVIATION',
    sectorName: 'Havacılık & Ulaştırma',
    peMedian: 5.81,
    pbMedian: 0.59,
    evEbitdaMedian: 5.22,
    evSalesMedian: 0.92,
    description: 'İş Yatırım Havayolları ve Hizm. sektörü resmi piyasa çarpan ortalamaları'
  },
  RETAIL: {
    sector: 'RETAIL',
    sectorName: 'Perakende & Tüketim',
    peMedian: 16.12,
    pbMedian: 2.22,
    evEbitdaMedian: 8.87,
    evSalesMedian: 0.58,
    description: 'İş Yatırım Perakande - Ticaret resmi piyasa çarpan ortalamaları'
  },
  UTILITIES_TELCO: {
    sector: 'UTILITIES_TELCO',
    sectorName: 'Enerji & Telekomünikasyon',
    peMedian: 16.87,
    pbMedian: 0.84,
    evEbitdaMedian: 8.39,
    evSalesMedian: 3.56,
    description: 'İş Yatırım Elektrik Üretim resmi piyasa çarpan ortalamaları'
  },
  FINANCIAL_SERVICES: {
    sector: 'FINANCIAL_SERVICES',
    sectorName: 'Factoring, Leasing & Finansal Kiralama',
    peMedian: 12.18,
    pbMedian: 4.42,
    evEbitdaMedian: null,
    evSalesMedian: null,
    description: 'İş Yatırım Fin.Kiralama ve Faktoring resmi piyasa çarpan ortalamaları'
  },
  HEALTHCARE: {
    sector: 'HEALTHCARE',
    sectorName: 'Sağlık Hizmetleri & Hastanecilik',
    peMedian: 14.20,
    pbMedian: 3.80,
    evEbitdaMedian: 9.60,
    evSalesMedian: 2.10,
    description: 'İş Yatırım Sağlık ve İlaç sektörü resmi piyasa çarpan ortalamaları'
  }
};

export function calculateCompanyMultiples(
  latestOrHistory: any,
  currentPrice: number,
  shareCount: number,
  sector: SectorType = 'INDUSTRIAL',
  isYatirimMultiples?: any,
  currency?: string,
  customSectorBenchmark?: Partial<SectorMultipleBenchmark> | null,
  history?: any[]
): CompanyMultiplesComparison {
  const rawSeries: any[] = Array.isArray(latestOrHistory)
    ? latestOrHistory
    : (Array.isArray(history) ? history : (Array.isArray(latestOrHistory?.financial_history) ? latestOrHistory.financial_history : []));
  const sortedSeries = rawSeries.length > 0
    ? [...rawSeries].sort((a, b) => parsePeriodSortKey(a?.period) - parsePeriodSortKey(b?.period))
    : [];
  const latest = Array.isArray(latestOrHistory)
    ? (sortedSeries[sortedSeries.length - 1] || {})
    : (latestOrHistory || (sortedSeries[sortedSeries.length - 1] || {}));

  let benchmark: SectorMultipleBenchmark = { ...(SECTOR_MULTIPLE_BENCHMARKS[sector] || SECTOR_MULTIPLE_BENCHMARKS.INDUSTRIAL) };

  if (customSectorBenchmark) {
    benchmark = {
      ...benchmark,
      ...customSectorBenchmark,
      sectorName: customSectorBenchmark.sectorName || benchmark.sectorName,
      peMedian: customSectorBenchmark.peMedian ?? benchmark.peMedian,
      pbMedian: customSectorBenchmark.pbMedian ?? benchmark.pbMedian,
      evEbitdaMedian: customSectorBenchmark.evEbitdaMedian !== undefined ? customSectorBenchmark.evEbitdaMedian : benchmark.evEbitdaMedian,
      evSalesMedian: customSectorBenchmark.evSalesMedian !== undefined ? customSectorBenchmark.evSalesMedian : benchmark.evSalesMedian,
      description: customSectorBenchmark.description || `İş Yatırım Resmi Sektör Ortalamaları (${customSectorBenchmark.sectorName || benchmark.sectorName})`
    };
  } else if (isYatirimMultiples?.sector_averages) {
    const sa = isYatirimMultiples.sector_averages;
    const isSingletonEntertainment =
      sa.sector_code === '0010' ||
      String(sa.sector_name || '').trim() === 'Eğlence Hizmetleri';
    if (isSingletonEntertainment) {
      const mediaBench = OFFICIAL_ISYATIRIM_SECTOR_AVERAGES_BASELINE['0028'];
      benchmark = {
        sector,
        sectorName: sa.sector_name || benchmark.sectorName,
        peMedian: mediaBench?.pe ?? 6.98,
        pbMedian: mediaBench?.pb ?? 2.98,
        evEbitdaMedian: mediaBench?.evEbitda ?? 11.01,
        evSalesMedian: mediaBench?.evSales ?? 1.57,
        description: 'BIST Medya & Dijital Eğlence Akran Ortalaması (Tekil Sektör Düzeltmesi)'
      };
    } else {
      benchmark = {
        sector,
        sectorName: sa.sector_name || isYatirimMultiples.sector_name || benchmark.sectorName,
        peMedian: (sa.pe && sa.pe > 0) ? sa.pe : benchmark.peMedian,
        pbMedian: (sa.pb && sa.pb > 0) ? sa.pb : benchmark.pbMedian,
        evEbitdaMedian: (sa.ev_ebitda && sa.ev_ebitda > 0) ? sa.ev_ebitda : null,
        evSalesMedian: (sa.ev_sales && sa.ev_sales > 0) ? sa.ev_sales : null,
        description: `İş Yatırım Resmi Sektör Ortalamaları (${sa.sector_name || benchmark.sectorName})`
      };
    }
  }
  const fallbackShares = parseFinancialNumber(latest?.shares_outstanding ?? latest?.shares_count ?? latest?.share_count);
  const safeShares: number | null = (typeof shareCount === 'number' && Number.isFinite(shareCount) && shareCount > 0)
    ? shareCount
    : (fallbackShares !== null && fallbackShares > 0 ? fallbackShares : null);
  const annualFactor = getAnnualizationFactor(latest?.period);

  const netIncome = parseFinancialNumber(latest?.net_income);
  const equity = parseFinancialNumber(latest?.equity);
  const ebitda = parseFinancialNumber(latest?.ebitda);
  const revenue = parseFinancialNumber(latest?.revenue ?? latest?.written_premiums);
  const netDebt = parseFinancialNumber(latest?.net_debt) ?? 0;

  const normCurr = String(currency || latest?.currency || '').trim().toLowerCase();
  const eqScaleSample = Math.abs(equity ?? 0);
  const revScaleSample = Math.abs(revenue ?? 0);
  const paidCapSample = Math.abs(parseFinancialNumber(latest?.paid_in_capital) ?? 0);

  const isExplicitBin = normCurr.includes('bin') || normCurr.includes('thousand') || latest?.is_thousands === true;
  const isExplicitTam = normCurr.includes('tam') || normCurr.includes('birim') || latest?.is_thousands === false || (!isExplicitBin && (latest as any)?._scaleNormalized === true);
  const isLotRatioTam = paidCapSample > 0 && safeShares !== null && safeShares > 0 && Math.abs((paidCapSample / safeShares) - 1.0) < 0.25;
  const isLotRatioBin = paidCapSample > 0 && safeShares !== null && safeShares > 0 && Math.abs((paidCapSample * 1000) / safeShares - 1.0) < 0.25;

  const isClearlyThousands =
    isLotRatioBin ||
    (!isLotRatioTam && paidCapSample > 0 && paidCapSample < 10_000_000 && (safeShares ?? 0) >= 5_000_000) ||
    (!isLotRatioTam && eqScaleSample > 0 && eqScaleSample < 250_000_000 && (revScaleSample === 0 || revScaleSample < 250_000_000) && (safeShares === null || safeShares >= 1_000_000));

  const isAlreadyTamTl =
    isExplicitTam ||
    isLotRatioTam ||
    (!isExplicitBin && !isClearlyThousands && (
      (equity !== null && Math.abs(equity) >= 250_000_000) ||
      (revenue !== null && Math.abs(revenue) >= 250_000_000)
    ));

  let unitScale = 1;
  if (!isAlreadyTamTl) {
    if (isExplicitBin || isClearlyThousands) {
      unitScale = 1000;
    }
  }

  const resolveFlowAnnualized = (field: string, rawLatestVal: number | null): number | null => {
    if (rawLatestVal === null) return null;
    const pKey = parsePeriodSortKey(latest?.period);
    const yr = Math.floor(pKey / 100);
    const m = pKey % 100;
    if (m === 12 || m === 0) {
      return rawLatestVal * unitScale;
    }
    if (yr > 2000 && sortedSeries.length > 2) {
      const prevYearEnd = sortedSeries.find((d: any) => parsePeriodSortKey(d?.period) === (yr - 1) * 100 + 12);
      const prevYearMatch = sortedSeries.find((d: any) => parsePeriodSortKey(d?.period) === (yr - 1) * 100 + m);
      const vEnd = parseFinancialNumber(field === 'revenue' ? (prevYearEnd?.revenue ?? prevYearEnd?.written_premiums) : prevYearEnd?.[field]);
      const vMatch = parseFinancialNumber(field === 'revenue' ? (prevYearMatch?.revenue ?? prevYearMatch?.written_premiums) : prevYearMatch?.[field]);
      if (vEnd !== null && vMatch !== null) {
        const ttmVal = rawLatestVal + vEnd - vMatch;
        if (field !== 'revenue' || ttmVal > 0) {
          return ttmVal * unitScale;
        }
      }
    }
    return rawLatestVal * unitScale * annualFactor;
  };

  const annualizedNet = resolveFlowAnnualized('net_income', netIncome);
  const scaledEquity = (equity !== null) ? equity * unitScale : null;
  const annualizedEbitda = resolveFlowAnnualized('ebitda', ebitda);
  const annualizedRev = resolveFlowAnnualized('revenue', revenue);
  const scaledNetDebt = netDebt * unitScale;

  const marketCap: number | null = (safeShares !== null && safeShares > 0 && Number.isFinite(currentPrice) && currentPrice > 0)
    ? currentPrice * safeShares
    : null;
  const enterpriseValue: number | null = marketCap !== null ? (marketCap + scaledNetDebt) : null;

  const multPeriodKey = parsePeriodSortKey(isYatirimMultiples?.last_period || isYatirimMultiples?.lastPeriod || '');
  const latestPeriodKey = parsePeriodSortKey(latest?.period || '');
  const isMultiplesStale = Boolean(multPeriodKey > 0 && latestPeriodKey > 0 && multPeriodKey < latestPeriodKey);

  let peVal: number | null = (!isMultiplesStale && isYatirimMultiples?.pe != null) ? isYatirimMultiples.pe : null;
  if (peVal !== null && peVal > 0 && !isMultiplesStale && isYatirimMultiples?.lastPrice && isYatirimMultiples.lastPrice > 0 && currentPrice > 0) {
    const priceRatio = currentPrice / isYatirimMultiples.lastPrice;
    if (Math.abs(priceRatio - 1) >= 0.02) {
      peVal = Number((peVal * priceRatio).toFixed(1));
    }
  }
  if (peVal === null && marketCap !== null && annualizedNet !== null && annualizedNet !== 0) {
    peVal = Number((marketCap / annualizedNet).toFixed(2));
  }

  let pbVal: number | null = (!isMultiplesStale && isYatirimMultiples?.pb != null) ? isYatirimMultiples.pb : null;
  if (pbVal !== null && pbVal > 0 && !isMultiplesStale && isYatirimMultiples?.lastPrice && isYatirimMultiples.lastPrice > 0 && currentPrice > 0) {
    const priceRatio = currentPrice / isYatirimMultiples.lastPrice;
    if (Math.abs(priceRatio - 1) >= 0.02) {
      pbVal = Number((pbVal * priceRatio).toFixed(2));
    }
  }
  if (pbVal === null && marketCap !== null && scaledEquity !== null && scaledEquity !== 0) {
    pbVal = Number((marketCap / scaledEquity).toFixed(2));
  }

  let evEbitdaVal: number | null = null;
  if (!isMetricDisabled('ev_ebitda', sector)) {
    if (!isMultiplesStale) {
      evEbitdaVal = isYatirimMultiples?.ev_ebitda != null ? isYatirimMultiples.ev_ebitda : (isYatirimMultiples?.evEbitda != null ? isYatirimMultiples.evEbitda : null);
    }
    if (evEbitdaVal === null && enterpriseValue !== null && annualizedEbitda !== null && annualizedEbitda !== 0) {
      if (enterpriseValue < 0 && annualizedEbitda < 0) {
        evEbitdaVal = Number((-Math.abs(enterpriseValue / annualizedEbitda)).toFixed(2));
      } else {
        evEbitdaVal = Number((enterpriseValue / annualizedEbitda).toFixed(2));
      }
    }
  }

  let evSalesVal: number | null = null;
  if (!isMetricDisabled('ev_sales', sector)) {
    if (!isMultiplesStale) {
      evSalesVal = isYatirimMultiples?.ev_sales != null ? isYatirimMultiples.ev_sales : (isYatirimMultiples?.evSales != null ? isYatirimMultiples.evSales : null);
    }
    if (evSalesVal === null && enterpriseValue !== null && annualizedRev !== null && annualizedRev > 0) {
      evSalesVal = Number((enterpriseValue / annualizedRev).toFixed(2));
    }
  }

  const helper = (
    code: string,
    name: string,
    compVal: number | null,
    sectorMed: number | null,
    impliedFn?: (targetMultiple: number) => number | null
  ): MultipleMetricDetail => {
    if (compVal === null || sectorMed === null) {
      return {
        code,
        name,
        companyValue: compVal,
        sectorMedian: sectorMed,
        diffPct: null,
        zScore: null,
        status: 'NA',
        statusLabel: 'Veri Yok / Kapsam Dışı',
        badgeColor: 'gray',
        impliedPrice: null
      };
    }

    if (compVal <= 0) {
      return {
        code,
        name,
        companyValue: compVal,
        sectorMedian: sectorMed,
        diffPct: null,
        zScore: null,
        status: 'NA',
        statusLabel: 'Negatif Çarpan (Net Zarar / Negatif Özkaynak)',
        badgeColor: 'rose',
        impliedPrice: null
      };
    }

    const diff = Number((((compVal - sectorMed) / sectorMed) * 100).toFixed(1));
    const zScore =
      sectorMed > 0
        ? Number(Math.max(-3.5, Math.min(3.5, (compVal - sectorMed) / (sectorMed * 0.35))).toFixed(2))
        : null;
    let status: 'DISCOUNTED' | 'PARITY' | 'PREMIUM' = 'PARITY';
    let statusLabel = 'Sektör Ortalamasında';
    let badgeColor: 'emerald' | 'amber' | 'rose' = 'amber';

    if (diff <= -12.0) {
      status = 'DISCOUNTED';
      statusLabel = `Sektöre Göre İskontolu (%${Math.abs(diff)} Ucuz)`;
      badgeColor = 'emerald';
    } else if (diff >= 15.0) {
      status = 'PREMIUM';
      statusLabel = `Sektöre Göre Primli (%${diff} Pahalı)`;
      badgeColor = 'rose';
    }

    const implied = impliedFn ? impliedFn(sectorMed) : null;

    return {
      code,
      name,
      companyValue: compVal,
      sectorMedian: sectorMed,
      diffPct: diff,
      zScore,
      status,
      statusLabel,
      badgeColor,
      impliedPrice: implied
    };
  };

  const eps = (safeShares !== null && safeShares > 0 && annualizedNet !== null && annualizedNet > 0) ? annualizedNet / safeShares : null;
  const bvps = (safeShares !== null && safeShares > 0 && scaledEquity !== null && scaledEquity > 0) ? scaledEquity / safeShares : null;

  const peMetric = helper('PE', 'F/K (Fiyat / Kazanç)', peVal, benchmark.peMedian, (t) => eps ? Number((eps * t).toFixed(2)) : null);
  const pbMetric = helper('PB', 'PD/DD (Piyasa Değeri / Defter Değeri)', pbVal, benchmark.pbMedian, (t) => bvps ? Number((bvps * t).toFixed(2)) : null);
  const evEbitdaMetric = helper('EV_EBITDA', 'FD/FAVÖK (Firma Değeri / FAVÖK)', evEbitdaVal, benchmark.evEbitdaMedian, (t) => {
    if (safeShares !== null && safeShares > 0 && annualizedEbitda && annualizedEbitda > 0) {
      const targetFirmVal = annualizedEbitda * t;
      const targetEq = targetFirmVal - scaledNetDebt;
      return targetEq > 0 ? Number((targetEq / safeShares).toFixed(2)) : null;
    }
    return null;
  });
  const evSalesMetric = helper('EV_SALES', 'FD/Satışlar (Firma Değeri / Satışlar)', evSalesVal, benchmark.evSalesMedian, (t) => {
    if (safeShares !== null && safeShares > 0 && annualizedRev && annualizedRev > 0) {
      const targetFirmVal = annualizedRev * t;
      const targetEq = targetFirmVal - scaledNetDebt;
      return targetEq > 0 ? Number((targetEq / safeShares).toFixed(2)) : null;
    }
    return null;
  });

  const activeMetrics = [peMetric, pbMetric, evEbitdaMetric, evSalesMetric].filter(m => m.diffPct !== null);
  const discountedCount = activeMetrics.filter(m => m.status === 'DISCOUNTED').length;
  const premiumCount = activeMetrics.filter(m => m.status === 'PREMIUM').length;

  let overallValuationStatus: 'CHEAP' | 'FAIR' | 'EXPENSIVE' = 'FAIR';
  let overallSummary = 'Şirket çarpanları sektör medyanları ile uyumlu ve dengeli bir seviyededir.';

  if (discountedCount > premiumCount) {
    overallValuationStatus = 'CHEAP';
    overallSummary = `Şirket temel piyasa çarpanlarında sektör medyanına kıyasla belirgin şekilde iskontolu (${discountedCount}/${activeMetrics.length} çarpan ucuz) işlem görmektedir.`;
  } else if (premiumCount > discountedCount) {
    overallValuationStatus = 'EXPENSIVE';
    overallSummary = `Şirket sektör medyanına kıyasla primli (${premiumCount}/${activeMetrics.length} çarpan primli) değerlemeye sahiptir; yüksek kârlılıkla desteklenmelidir.`;
  }

  const zValues = activeMetrics
    .map(m => m.zScore)
    .filter((z): z is number => z !== null && z !== undefined && Number.isFinite(z));
  const compositeZScore =
    zValues.length > 0
      ? Number((zValues.reduce((sum, z) => sum + z, 0) / zValues.length).toFixed(2))
      : null;

  const latestRoic = parseFinancialNumber(latest?.roic ?? latest?.roe) ?? 0;
  const latestEva = parseFinancialNumber(latest?.eva_spread) ?? (latestRoic - 8.0);

  let residualAlphaStatus: CompanyMultiplesComparison['residualAlphaStatus'] = 'FAIR_VALUED';
  let residualAlphaLabel = 'Sektör Regresyon Doğrusuyla Uyumlu';

  if (compositeZScore !== null && compositeZScore <= -0.35 && latestEva >= 0 && (annualizedNet ?? 0) > 0) {
    residualAlphaStatus = 'UNDERVALUED_QUALITY';
    residualAlphaLabel = 'Pozitif Regresyon Alfası (ROIC > WACC & İskontolu Çarpan)';
  } else if (compositeZScore !== null && compositeZScore <= -0.35 && (latestEva < 0 || (annualizedNet ?? 0) <= 0)) {
    residualAlphaStatus = 'JUSTIFIED_DISCOUNT';
    residualAlphaLabel = 'Hak Edilmiş İskonto (Düşük Sermaye Getirisi Karşılığı)';
  } else if (compositeZScore !== null && compositeZScore >= 0.60 && latestEva < 0) {
    residualAlphaStatus = 'OVERVALUED';
    residualAlphaLabel = 'Negatif Regresyon Alfası (Düşük ROIC & Primli Çarpan)';
  }

  return {
    sector,
    benchmark,
    multiples: {
      pe: peMetric,
      pb: pbMetric,
      evEbitda: evEbitdaMetric,
      evSales: evSalesMetric
    },
    overallValuationStatus,
    overallSummary,
    compositeZScore,
    residualAlphaStatus,
    residualAlphaLabel
  };
}
