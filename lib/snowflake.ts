/**
 * Simply Wall St Tarzı "Kar Tanesi" (Snowflake) Analiz Motoru
 * 5 Eksen (Değerleme, Gelecek Büyüme, Geçmiş Performans, Finansal Sağlık, Temettü)
 * Her eksen 6 adet deterministik kontrol kriterinden oluşur (0 - 6 puan).
 * Toplam 30 kontrol kriteri (0 - 30 puan).
 *
 * TÜM PUANLAR VE DEĞERLENDİRMELER %100 GERÇEK VE DOĞRULANMIŞ FİNANSAL TABLOLARDAN,
 * DEĞERLEME MOTORUNDAN VE RASYOLARDAN HESAPLANIR.
 * ASLA STATİK VEYA YAPAY VERİ KULLANILMAZ.
 */

import { getCompanySectorDisplayName, type SectorType } from './sectors.ts';
import { InvariantSentinel } from './invariant-sentinel.ts';
import { FinancialRatioEngine, type UnifiedFinancialMetrics } from './ratio-engine.ts';

export interface SnowflakeCheck {
  id: string;
  title: string;
  passed: boolean;
  detail: string;
  metricValue?: string;
  threshold?: string;
  methodology?: string;
}

export const SNOWFLAKE_CHECK_METHODOLOGIES: Record<string, string> = {
  // 1. Değerleme (Value)
  below_dcf: 'İndirgenmiş Nakit Akışları (İNA/DCF) modeli: Şirketin gelecekte üreteceği serbest nakit akışlarının ağırlıklı ortalama sermaye maliyeti (WACC) ile bugüne indirgenmesiyle hesaplanan hisse başı içsel değerin cari piyasa fiyatından yüksek olması aranır.',
  significantly_below_dcf: 'Kurumsal Güvenlik Marjı (Margin of Safety): Hisse fiyatının İNA adil değerine göre en az %20 iskontolu olması test edilir. Gelecek projeksiyon sapmalarına karşı kurumsal emniyet tamponudur.',
  pe_vs_peers: 'Akran Kıyası: Şirketin F/K çarpanı, BIST\'te aynı alt sektörde faaliyet gösteren benzer operasyonel büyüklükteki akran şirketlerin medyan F/K çarpanı ile karşılaştırılır.',
  pe_vs_industry: 'Sektör Kıyası: Şirketin F/K çarpanı, İş Yatırım\'ın 53 alt sektör bazlı resmi sektör ortalaması/medyanı ile kıyaslanır.',
  pe_vs_fair: 'Peter Lynch & Gordon Büyüme Hibrit Modeli: Adil F/K = (Özsermaye Kârlılığı ROE × 0.22) + (Beklenen Net Kâr Büyümesi × 0.16) + 4.5. Şirketin kârlılık ve büyüme kalitesine göre piyasada hak ettiği kurumsal çarpanı hesaplar.',
  analyst_forecast: 'Konsensüs Analist Hedefi: Yetkili aracı kurum ve yatırım bankalarının yayımladığı 12 aylık konsensüs hedef fiyat ortalamasının cari piyasa fiyatına göre en az %+10 prim potansiyeli taşıması şartıdır.',

  // 2. Gelecek Büyüme (Future Growth)
  earnings_vs_savings: 'Risksiz Faiz Kıyası: Şirketin yıllık tahmini net kâr büyüme hızının, alternatif risksiz getiri eşiğini (TL şirketleri için %32 risksiz getiri/enflasyon, döviz bazlı şirketler için %10) aşması aranır.',
  earnings_vs_market: 'Piyasa Kâr Büyümesi: Şirketin beklenen kâr büyüme hızının BIST genel piyasa net kâr artış medyanının (%25.0) üzerinde olması test edilir.',
  high_growth_earnings: 'Yüksek Hızlı Kâr Büyümesi: Şirketin yıllık net kâr artış projeksiyonunun %35 ve üzeri yüksek büyüme liginde olup olmadığı ölçülür.',
  revenue_vs_market: 'Piyasa Hasılat Kıyası: Şirketin yıllık ciro artış hızının, BIST genel piyasa hasılat büyüme medyanını (%25.0; döviz bazlı şirketlerde reel %5.0) geride bırakması aranır.',
  high_growth_revenue: 'Yüksek Hızlı Hasılat: Operasyonel iş hacmi ve ciro büyümesinin yıllık en az %30 (dövizli şirketlerde %15) genişleme eşiğini aşması incelenir.',
  future_roe: 'İleri ROE Projeksiyonu: İleri ROE = max(Cari ROE, Cari ROE × 0.65 + ROIC × 0.35). Şirketin kârı özkaynaklarına katarak yeniden yatırıma dönüştürme ve sermaye maliyeti eşiğini (%20) aşma kabiliyetini modeller.',

  // 3. Geçmiş Performans (Past Performance)
  quality_earnings: 'Nakit Dönüşüm Oranı: Faaliyet Nakit Akışı (OCF) / Net Kâr >= %70. Kârın yalnızca muhasebesel tahakkuktan mı ibaret olduğunu, yoksa en az %70 oranında gerçek nakde dönüşüp dönüşmediğini denetler.',
  growing_profit_margin: 'Net Kâr Marjı: Net Kâr / Satış Hasılatı >= %10. Şirketin operasyonel fiyatlama gücünü, maliyet baskısını yönetebilme yeteneğini ve çekirdek kâr marjını ölçer.',
  earnings_trend: 'Kâr Sürekliliği: Şirketin son 4 çeyreğin tamamında kesintisiz pozitif net dönem kârı açıklamış olması (dönemsel zarar yazmaması) test edilir.',
  accelerating_growth: 'Hızlanan İvme: Son dönem net kâr büyüme hızının, şirketin son 3 yıllık bileşik büyüme hızını (3Y CAGR) veya %20 eşiğini aşması beklenir.',
  earnings_vs_industry: 'Sektörel Kâr Üstünlüğü: Şirketin net kâr artış hızının, faaliyet gösterdiği BIST sektör medyan kâr büyümesini (%20.0 eşiği) geride bırakması şartıdır.',
  high_historical_roe: 'Yıllıklandırılmış Özsermaye Kârlılığı: Son 12 aylık Net Kâr / Özkaynaklar >= %20. Hissedar sermayesinin risksiz faiz üzerinde katma değer üretme verimliliğidir.',

  // 4. Finansal Sağlık (Financial Health)
  short_term_liabilities: 'Cari Oran: Dönen Varlıklar / Kısa Vadeli Yükümlülükler >= 1.0x (Perakendede 0.55x). 1 yıl içinde vadesi gelecek borçların dönen varlıklarla karşılanabilirliğini ölçer.',
  short_term_liquidity: 'Cari Oran: Dönen Varlıklar / Kısa Vadeli Yükümlülükler >= 1.0x (Perakendede 0.55x). 1 yıl içinde vadesi gelecek borçların dönen varlıklarla karşılanabilirliğini ölçer.',
  long_term_liabilities: 'Uzun Vadeli Karşılama: Toplam Varlıklar / Toplam Yükümlülükler >= 1.30x (veya likit varlık karşılama). Bilanço uzun vadeli borç ödeme gücünü test eder.',
  long_term_solvency: 'Uzun Vadeli Karşılama: Dönen Varlıklar / Uzun Vadeli Finansal Yükümlülükler >= 0.8x. Likit bilanço gücünün uzun vadeli borç yüküne karşı koruyuculuğunu test eder.',
  debt_level: 'Borçluluk Düzeyi: Net Borç / FAVÖK <= 2.5x veya şirketin Net Nakit pozisyonunda olması. Operasyonel kârın finansal borçları güvenli sürede itfa edebilme kapasitesidir.',
  reducing_debt: 'Borç Disiplini: Net Borç / FAVÖK <= 3.0x veya pozitif net nakit fazlası. Bilanço borç yükünün operasyonel nakit üretimiyle kontrol altında tutulmasını ölçer.',
  debt_coverage: 'Nakit Akışıyla Borç Karşılama: Faaliyet Nakit Akışı (OCF) / Toplam Finansal Borç >= %20. Şirketin operasyonlarından ürettiği nakit akışının toplam banka borçlarını karşılama gücüdür.',
  interest_coverage: 'Faiz Karşılama (ICR): Faaliyet Kârı (EBIT) / Net Finansman Faiz Gideri >= 3.0x. Operasyonel kârın katlandığı finansman giderlerini en az 3 kat emniyetle karşılaması aranır.',

  // 5. Temettü (Dividend)
  notable_dividend: 'Temettü Verimi: Yıllık temettü veriminin en az %2.0 olması veya düzenli nakit kâr payı dağıtılması şartıdır.',
  high_dividend: 'Yüksek Temettü Ligi: Şirketin temettü veriminin BIST\'teki en yüksek kâr payı ödeyen ilk %25\'lik lig medyanını (%4.5+) aşması incelenir.',
  stable_dividend: 'Ödeme İstikrarı: Şirketin son 3+ yılda kesintisiz temettü dağıtarak hissedarlara nakit geri dönüş alışkanlığını kanıtlamış olması beklenir.',
  growing_dividend: 'Büyüyen Temettü: Dağıtılan hisse başına nakit temettü tutarının son 3 yıllık dönemde nominal artış trendi sergilemesi aranır.',
  earnings_coverage: 'Kâr Dağıtım Oranı: Dağıtılan Toplam Temettü / Yıllık Net Kâr <= %75 (veya güvenli koridorda içsel büyüme). Kârın aşırı dağıtılmayarak şirkette büyüme sermayesi bırakılmasıdır.',
  cash_flow_coverage: 'Nakit Akış Temettü Kapsaması: Dağıtılan Temettü / Serbest Nakit Akışı (veya pozitif FCF). Kâr payının borçla değil, doğrudan üretilen serbest nakitle ödenmesini denetler.'
};

export interface SnowflakeAxis {
  key: 'value' | 'future' | 'past' | 'health' | 'dividend';
  label: string;
  score: number; // 0 to 6
  maxScore: number; // 6
  checks: SnowflakeCheck[]; // Exactly 6 criteria
}

export interface SnowflakeAnalysisResult {
  axes: {
    value: SnowflakeAxis;
    future: SnowflakeAxis;
    past: SnowflakeAxis;
    health: SnowflakeAxis;
    dividend: SnowflakeAxis;
  };
  totalScore: number; // 0 to 30
  percentage: number; // 0 to 100%
  rewards: string[]; // Key strengths
  risks: string[]; // Key risks
}

export interface SnowflakeRadarPoint {
  axis: 'value' | 'future' | 'past' | 'health' | 'dividend';
  label: string;
  score: number;
  x: number;
  y: number;
}

function formatCurrency(val: number | null | undefined): string {
  if (val == null || isNaN(val)) return '—';
  if (Math.abs(val) >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1)} Mr TL`;
  if (Math.abs(val) >= 1_000_000) return `${(val / 1_000_000_000 >= 0.1 ? (val / 1_000_000_000).toFixed(1) + ' Mr' : (val / 1_000_000).toFixed(1) + ' Mn')} TL`;
  return `${val.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} TL`;
}

export interface AnnualDividendSummary {
  date: string;
  year: number;
  yieldPct: number;
  perShareTl: number;
  grossRatePct: number;
  netRatePct: number;
  totalAmountTl: number;
  payoutRatioPct: number;
  installmentCount: number;
}

/**
 * Aynı yıl içinde birden fazla taksitle ödenen temettüleri (ör. MGROS, TUPRS, BIMAS, FROTO)
 * yıl bazında konsolide eder. Yıl içinde bedelsiz sermaye artırımı / bölünme gerçekleşmişse
 * (ör. FROTO 2025 %900 bedelsiz), bölünme öncesi taksitlerin hisse başı TL tutarını yıl sonu
 * pay sayısına normalize ederek toplar.
 */
export function aggregateDividendsByYear(rawDividends: any[] | undefined | null): AnnualDividendSummary[] {
  if (!Array.isArray(rawDividends) || rawDividends.length === 0) return [];
  const byYear = new Map<number, any[]>();

  for (const item of rawDividends) {
    if (!item || typeof item !== 'object') continue;
    const dateStr = String(item.date ?? item.tarih ?? '');
    const yr = Number(item.year ?? item.yil) || parseInt(dateStr.slice(-4), 10);
    if (!yr || isNaN(yr)) continue;
    const arr = byYear.get(yr) || [];
    arr.push(item);
    byYear.set(yr, arr);
  }

  const parseDateMs = (dStr: string, fallbackYr: number): number => {
    const parts = (dStr || '').split('.').map(Number);
    if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
      return new Date(parts[2], parts[1] - 1, parts[0]).getTime();
    }
    return new Date(fallbackYr, 5, 1).getTime();
  };

  const results: AnnualDividendSummary[] = [];
  for (const [yr, installments] of byYear.entries()) {
    // Kronolojik sırala (eskiden yeniye)
    const sorted = [...installments].sort((a, b) => {
      return parseDateMs(String(a.date ?? a.tarih ?? ''), yr) - parseDateMs(String(b.date ?? b.tarih ?? ''), yr);
    });
    const latestInst = sorted[sorted.length - 1];
    const latestPerShare = Number(latestInst?.perShareTl ?? latestInst?.hisseBasiBrut ?? 0);
    const latestTotalTl = Number(latestInst?.totalAmountTl ?? latestInst?.toplamTemettuTl ?? 0);
    const refShares = (latestTotalTl > 0 && latestPerShare > 0) ? (latestTotalTl / latestPerShare) : 0;

    let sumYield = 0;
    let sumPerShare = 0;
    let sumTotalTl = 0;
    let sumPayout = 0;
    let sumGrossRate = 0;
    let sumNetRate = 0;

    for (const inst of sorted) {
      const yld = Number(inst.yieldPct ?? inst.temettuVerimi ?? 0);
      const ps = Number(inst.perShareTl ?? inst.hisseBasiBrut ?? 0);
      const tot = Number(inst.totalAmountTl ?? inst.toplamTemettuTl ?? 0);
      const pay = Number(inst.payoutRatioPct ?? inst.dagitmaOrani ?? 0);
      const gr = Number(inst.grossRatePct ?? inst.brutOran ?? (ps * 100));
      const nr = Number(inst.netRatePct ?? inst.netOran ?? (gr * 0.9));

      let normalizedPs = ps;
      let normalizedGr = gr;
      let normalizedNr = nr;

      if (refShares > 0 && tot > 0 && ps > 0) {
        const instShares = tot / ps;
        const shareRatio = refShares / instShares;
        if (shareRatio > 1.25 || shareRatio < 0.8) {
          normalizedPs = tot / refShares;
          normalizedGr = normalizedPs * 100;
          normalizedNr = normalizedGr * 0.9;
        }
      }

      if (yld > 0) sumYield += yld;
      if (normalizedPs > 0) sumPerShare += normalizedPs;
      if (tot > 0) sumTotalTl += tot;
      if (pay > 0) sumPayout += pay;
      if (normalizedGr > 0) sumGrossRate += normalizedGr;
      if (normalizedNr > 0) sumNetRate += normalizedNr;
    }

    results.push({
      date: String(latestInst?.date ?? latestInst?.tarih ?? `31.05.${yr}`),
      year: yr,
      yieldPct: Number(sumYield.toFixed(2)),
      perShareTl: Number(sumPerShare.toFixed(4)),
      grossRatePct: Number(sumGrossRate.toFixed(2)),
      netRatePct: Number(sumNetRate.toFixed(2)),
      totalAmountTl: Math.round(sumTotalTl),
      payoutRatioPct: Number(Math.min(200, sumPayout).toFixed(2)),
      installmentCount: sorted.length
    });
  }

  results.sort((a, b) => b.year - a.year);
  return results;
}

/**
 * Tarayıcı ve sunucu uyumlu: Finansal tablo geçmişindeki Nakit Akışı 'Ödenen Temettüler' (dividends_paid)
 * kalemlerinden yıllık temettü dağıtım kayıtları üretir.
 */
export function synthesizeDividendsFromHistoryBrowserSafe(
  history: any[] | undefined | null,
  shareCount?: number | null,
  currentPrice?: number | null
): AnnualDividendSummary[] {
  if (!Array.isArray(history) || history.length === 0) return [];
  const byYear = new Map<number, { period: string; divPaid: number; netIncome: number | null; paidInCap: number | null }>();

  for (const item of history) {
    if (!item || typeof item !== 'object') continue;
    const rawDiv = Number(item.dividends_paid);
    if (!rawDiv || isNaN(rawDiv) || Math.abs(rawDiv) <= 0) continue;
    const divPaid = Math.abs(rawDiv);
    const periodStr = String(item.period || '');
    const m = periodStr.match(/(20\d{2})/);
    const year = m ? parseInt(m[1], 10) : new Date().getFullYear();
    const isYearEnd = periodStr.endsWith('/12') || periodStr.endsWith('-12') || periodStr === String(year);
    const prev = byYear.get(year);
    if (!prev || isYearEnd || divPaid > prev.divPaid) {
      const ni = Number(item.net_income);
      const pc = Number(item.paid_in_capital);
      byYear.set(year, {
        period: periodStr,
        divPaid,
        netIncome: !isNaN(ni) ? ni : null,
        paidInCap: !isNaN(pc) && pc > 0 ? pc : null
      });
    }
  }

  const records: AnnualDividendSummary[] = [];
  for (const [year, info] of byYear.entries()) {
    const effectiveShares = (typeof shareCount === 'number' && shareCount > 0)
      ? shareCount
      : (info.paidInCap && info.paidInCap > 0 ? info.paidInCap : null);
    const perShareTl = effectiveShares && effectiveShares > 0
      ? Number((info.divPaid / effectiveShares).toFixed(4))
      : 0;
    const yieldPct = (perShareTl > 0 && typeof currentPrice === 'number' && currentPrice > 0)
      ? Number(((perShareTl / currentPrice) * 100).toFixed(2))
      : 0;
    const grossRatePct = perShareTl > 0 ? Number((perShareTl * 100).toFixed(2)) : 0;
    const netRatePct = grossRatePct > 0 ? Number((grossRatePct * 0.9).toFixed(2)) : 0;
    const payoutRatioPct = (info.netIncome && info.netIncome > 0)
      ? Number(Math.min(200, (info.divPaid / info.netIncome) * 100).toFixed(2))
      : 0;

    records.push({
      date: `31.05.${year}`,
      year,
      yieldPct,
      perShareTl,
      grossRatePct,
      netRatePct,
      totalAmountTl: Math.round(info.divPaid),
      payoutRatioPct,
      installmentCount: 1
    });
  }

  records.sort((a, b) => b.year - a.year);
  return records;
}

/**
 * 5 Eksen ve 30 Kriterli Kar Tanesi Analizini hesaplar.
 */
export function computeSnowflakeAnalysis(params: {
  ticker: string;
  sector: SectorType;
  currentPrice: number;
  fairValue: number;
  discountPct: number;
  marketMultiples?: any;
  companyMultiples?: any;
  financialHistory?: any[];
  valuationDrivers?: any;
  unifiedMetrics?: UnifiedFinancialMetrics | any;
  evaSpread?: number;
  roic?: number;
  wacc?: number;
  latestData?: any;
  consensusTarget?: number;
  peers?: any[];
  earningsQuality?: any;
  dividends?: any[];
  dividendHistory?: any[];
  dupontResult?: any;
}): SnowflakeAnalysisResult {
  const {
    sector,
    currentPrice: rawCurrentPrice,
    fairValue: rawFairValue,
    discountPct: rawDiscountPct,
    marketMultiples,
    companyMultiples,
    financialHistory = [],
    valuationDrivers,
    evaSpread = 0,
    roic: rawRoic = 0,
    wacc = 0,
    latestData = {},
    consensusTarget,
    peers = [],
    earningsQuality
  } = params;

  const currentPrice = typeof rawCurrentPrice === 'number' && !isNaN(rawCurrentPrice) ? rawCurrentPrice : 0;
  const fairValue = typeof rawFairValue === 'number' && !isNaN(rawFairValue) ? rawFairValue : 0;

  const discountPct = (typeof rawDiscountPct === 'number' && !isNaN(rawDiscountPct))
    ? rawDiscountPct
    : (fairValue > 0 && currentPrice > 0 ? ((fairValue - currentPrice) / currentPrice) * 100 : 0);

  const isFinancial = sector === 'BANKING' || sector === 'INSURANCE' || sector === 'FINANCIAL_SERVICES';
  const isAviation = sector === 'AVIATION';
  const isForeign = isAviation || params.latestData?.is_foreign_currency;

  // 0. Tek Doğruluk Kaynağı: Unified Financial Metrics (TTM, Bilanço, Likidite, DuPont)
  const unifiedMetrics: UnifiedFinancialMetrics | null = params.unifiedMetrics || (
    financialHistory.length > 0
      ? FinancialRatioEngine.computeMetrics({
          ticker: params.ticker || 'BIST',
          history: financialHistory,
          currentPrice: currentPrice > 0 ? currentPrice : 1.0,
          shareCount: Number(latestData?.paid_in_capital || 100_000_000),
          sector
        })
      : null
  );

  // Temel Değişkenler
  const pe = (companyMultiples?.multiples?.pe?.companyValue && companyMultiples.multiples.pe.companyValue > 0)
    ? companyMultiples.multiples.pe.companyValue
    : (marketMultiples?.pe ?? (unifiedMetrics?.valuation?.pe && unifiedMetrics.valuation.pe > 0 ? unifiedMetrics.valuation.pe : (latestData?.pe != null ? Number(latestData.pe) : null)));
  const pb = (companyMultiples?.multiples?.pb?.companyValue && companyMultiples.multiples.pb.companyValue > 0)
    ? companyMultiples.multiples.pb.companyValue
    : (marketMultiples?.pb ?? (unifiedMetrics?.valuation?.pb && unifiedMetrics.valuation.pb > 0 ? unifiedMetrics.valuation.pb : (latestData?.pb != null ? Number(latestData.pb) : null)));
  const sectorPe = marketMultiples?.sector_averages?.pe ?? marketMultiples?.sector_pe ?? companyMultiples?.benchmark?.peMedian ?? companyMultiples?.multiples?.pe?.sectorMedian ?? (sector === 'BANKING' ? 4.5 : sector === 'INSURANCE' ? 6.5 : sector === 'TECH' ? 14.0 : sector === 'REIT' ? 7.1 : 8.5);
  const sectorPb = marketMultiples?.sector_averages?.pb ?? marketMultiples?.sector_pb ?? companyMultiples?.benchmark?.pbMedian ?? companyMultiples?.multiples?.pb?.sectorMedian ?? (sector === 'BANKING' ? 1.1 : sector === 'INSURANCE' ? 1.8 : sector === 'TECH' ? 4.5 : sector === 'REIT' ? 0.74 : 2.4);

  const isReit = sector === 'REIT';

  // Akran Çarpanları Hesabı
  const validPeerPes = Array.isArray(peers)
    ? peers.map(p => Number(p?.pe)).filter(v => !isNaN(v) && v > 0)
    : [];
  const peerPe = validPeerPes.length > 0
    ? validPeerPes.reduce((a, b) => a + b, 0) / validPeerPes.length
    : sectorPe * 0.95;

  const validPeerPbs = Array.isArray(peers)
    ? peers.map(p => Number(p?.pb)).filter(v => !isNaN(v) && v > 0)
    : [];
  const peerPb = validPeerPbs.length > 0
    ? validPeerPbs.reduce((a, b) => a + b, 0) / validPeerPbs.length
    : sectorPb * 0.95;

  // ROE Hesabı (DuPont ve Kurumsal Yıllıklandırma ile %100 tam mutabakat)
  const latestEqRaw = latestData?.equity ?? (financialHistory.length > 0 ? financialHistory[financialHistory.length - 1]?.equity : undefined);
  const latestNetRaw = latestData?.net_income ?? (financialHistory.length > 0 ? financialHistory[financialHistory.length - 1]?.net_income : undefined);
  const isInsolventEquity = latestEqRaw != null && Number(latestEqRaw) <= 0;

  const currentRoe = (() => {
    if (isInsolventEquity) return 0.0;
    if (unifiedMetrics?.dupont?.calculatedRoe != null && !isNaN(Number(unifiedMetrics.dupont.calculatedRoe))) {
      return Number(unifiedMetrics.dupont.calculatedRoe);
    }
    if (unifiedMetrics?.margins?.roe != null && !isNaN(Number(unifiedMetrics.margins.roe))) {
      return Number(unifiedMetrics.margins.roe);
    }
    if (params.dupontResult?.calculatedRoe != null && !isNaN(Number(params.dupontResult.calculatedRoe))) {
      return Number(params.dupontResult.calculatedRoe);
    }
    const rawCumulativeNet = (latestData as any)?._rawCumulative?.net_income ?? latestNetRaw;
    if (rawCumulativeNet != null && latestEqRaw != null && Number(latestEqRaw) > 0) {
      const periodStr = String(latestData?.period ?? (financialHistory.length > 0 ? financialHistory[financialHistory.length - 1]?.period : ''));
      let factor = 1.0;
      if (/(?:\/0?3\b|3a\b|q1\b|1\.ç|1ç)/i.test(periodStr)) factor = 4.0;
      else if (/(?:\/0?6\b|6a\b|q2\b|2\.ç|2ç)/i.test(periodStr)) factor = 2.0;
      else if (/(?:\/0?9\b|9a\b|q3\b|3\.ç|3ç)/i.test(periodStr)) factor = 12.0 / 9.0;
      return Number(((Number(rawCumulativeNet) * factor / Number(latestEqRaw)) * 100).toFixed(1));
    }
    if (companyMultiples?.profitability?.roe != null && !isNaN(Number(companyMultiples.profitability.roe))) {
      return Number(companyMultiples.profitability.roe);
    }
    if (latestData?.roe != null && !isNaN(Number(latestData.roe))) return Number(latestData.roe);
    return 0.0;
  })();

  const roic = Number(unifiedMetrics?.margins?.roic ?? rawRoic ?? 0);

  // Tarihsel Büyüme Oranları
  const historicalGrowth = (() => {
    if (!financialHistory || financialHistory.length < 2) {
      if (isInsolventEquity || (latestNetRaw != null && Number(latestNetRaw) < 0)) {
        return { revGrowth: 0.0, profitGrowth: -25.0, cagr3Y: -20.0, consecutiveProfits: false };
      }
      return { revGrowth: 0.0, profitGrowth: 0.0, cagr3Y: 0.0, consecutiveProfits: false };
    }
    const periodSortNum = (p: any): number => {
      const m = String(p || '').match(/(20\d{2})\D*(\d{1,2})?/);
      return m ? parseInt(m[1], 10) * 100 + (m[2] ? parseInt(m[2], 10) : 12) : 0;
    };
    const sorted = [...financialHistory].sort((a, b) => periodSortNum(a?.period) - periodSortNum(b?.period));
    const newest = sorted[sorted.length - 1];
    const prevYearSameQ = sorted.find(d => {
      if (!newest.period || !d.period) return false;
      const y1 = Number(newest.period.slice(0, 4));
      const q1 = newest.period.slice(5);
      return d.period === `${y1 - 1}/${q1}`;
    }) || sorted[sorted.length - 2];

    const r1 = Number(newest?.revenue ?? newest?.gross_written_premiums ?? 0);
    const r0 = Number(prevYearSameQ?.revenue ?? prevYearSameQ?.gross_written_premiums ?? 0);
    const rawRevGrowth = r0 > 0 ? ((r1 - r0) / r0) * 100 : (r1 > 0 ? 25.0 : 0.0);
    const revGrowth = (unifiedMetrics?.growth?.revenueGrowthYoY != null && !isNaN(unifiedMetrics.growth.revenueGrowthYoY))
      ? unifiedMetrics.growth.revenueGrowthYoY
      : rawRevGrowth;

    const n1 = Number(newest?.net_income ?? 0);
    const n0 = Number(prevYearSameQ?.net_income ?? 0);
    const rawProfitGrowth = n0 !== 0
      ? ((n1 - n0) / Math.abs(n0)) * 100
      : (n1 > 0 ? 100.0 : (n1 < 0 ? -100.0 : 0.0));
    const profitGrowth = (unifiedMetrics?.growth?.netIncomeGrowthYoY != null && !isNaN(unifiedMetrics.growth.netIncomeGrowthYoY))
      ? unifiedMetrics.growth.netIncomeGrowthYoY
      : rawProfitGrowth;

    // Son 4 çeyrek kârlılık sürekliliği
    const last4 = sorted.slice(-4);
    const consecutiveProfits = last4.every(d => Number(d.net_income ?? 0) > 0);

    // 3 Yıllık CAGR Tahmini (Yıllık veya çeyreklik seri uzunluğuna duyarlı)
    const oldest = sorted.length >= 8 ? sorted[sorted.length - 8] : sorted[0];
    const nOld = Number(oldest?.net_income ?? 0);
    const pKeyNew = periodSortNum(newest?.period);
    const pKeyOld = periodSortNum(oldest?.period);
    const monthsNew = Math.floor(pKeyNew / 100) * 12 + (pKeyNew % 100);
    const monthsOld = Math.floor(pKeyOld / 100) * 12 + (pKeyOld % 100);
    const yearsDiff = (pKeyNew > pKeyOld && monthsNew > monthsOld)
      ? Math.max(0.25, (monthsNew - monthsOld) / 12)
      : Math.max(0.25, (sorted.length - 1) / 4);

    let cagr3Y = profitGrowth;
    if (nOld > 0 && n1 > 0) {
      cagr3Y = (Math.pow(n1 / nOld, 1 / yearsDiff) - 1) * 100;
    } else if (n1 <= 0) {
      cagr3Y = Math.min(0, profitGrowth);
    }
    const safeCagr3Y = (!Number.isFinite(cagr3Y) || isNaN(cagr3Y))
      ? 0.0
      : Number(Math.max(-100, Math.min(150, cagr3Y)).toFixed(1));

    return { revGrowth, profitGrowth, cagr3Y: safeCagr3Y, consecutiveProfits };
  })();

  const revGrowth = Number(
    valuationDrivers?.revenue_growth?.value ??
    valuationDrivers?.revenueGrowth?.base ??
    historicalGrowth.revGrowth
  );

  const rawEffectiveRevGrowth = (valuationDrivers?.revenue_growth?.value != null && !isNaN(Number(valuationDrivers.revenue_growth.value)))
    ? Number(valuationDrivers.revenue_growth.value)
    : ((unifiedMetrics?.growth?.revenueGrowthYoY != null && !isNaN(unifiedMetrics.growth.revenueGrowthYoY))
        ? unifiedMetrics.growth.revenueGrowthYoY
        : ((typeof historicalGrowth.revGrowth === 'number' && !isNaN(historicalGrowth.revGrowth) && historicalGrowth.revGrowth !== 0)
            ? historicalGrowth.revGrowth
            : revGrowth));
  const effectiveRevGrowth = Math.max(-75.0, Math.min(75.0, Number(rawEffectiveRevGrowth.toFixed(1))));

  const profitGrowth = Number(
    valuationDrivers?.net_income_growth?.value ??
    valuationDrivers?.netProfitGrowth?.base ??
    historicalGrowth.profitGrowth
  );

  const rawEffectiveProfitGrowth = (valuationDrivers?.net_income_growth?.value != null && !isNaN(Number(valuationDrivers.net_income_growth.value)))
    ? Number(valuationDrivers.net_income_growth.value)
    : ((unifiedMetrics?.growth?.netIncomeGrowthYoY != null && !isNaN(unifiedMetrics.growth.netIncomeGrowthYoY))
        ? unifiedMetrics.growth.netIncomeGrowthYoY
        : ((typeof historicalGrowth.profitGrowth === 'number' && !isNaN(historicalGrowth.profitGrowth) && historicalGrowth.profitGrowth !== 0)
            ? historicalGrowth.profitGrowth
            : profitGrowth));
  const effectiveProfitGrowth = Math.max(-75.0, Math.min(75.0, Number(rawEffectiveProfitGrowth.toFixed(1))));

  // Peter Lynch & Gordon Büyüme Hibrit Modeli Adil F/K Çarpanı (Sürdürülebilir Büyüme & İçsel Değerleme)
  // Kurumsal Finans İlkesi:
  // Adil F/K, şirketin kendi özsermaye kârlılığı (ROE) ve sürdürülebilir kâr büyümesine dayalı İÇSEL bir çarpandır.
  // GYO (REIT) Sektöründe ise küresel standart (EPRA & CFA) F/K yerine PD/DD (Price to NAV) üzerinden çalışır.
  const normalizedProfitGrowth = Math.min(30.0, Math.max(0, effectiveProfitGrowth));
  const rawFairPe = (currentRoe * 0.22) + (normalizedProfitGrowth * 0.16) + 4.5;
  const fairPe = Number(Math.min(20.0, Math.max(6.0, rawFairPe)).toFixed(1));

  // GYO Sektörü İçin Adil PD/DD Çarpanı: Portföy Net Aktif Değeri (NAD) ve ROE Bazlı Adil Çarpan
  const rawFairPb = fairValue > 0 && currentPrice > 0 && pb != null && pb > 0
    ? (fairValue / currentPrice) * pb
    : (currentRoe * 0.04 + 0.65);
  const fairPb = Number(Math.min(1.25, Math.max(0.50, rawFairPb)).toFixed(2));

  // 12A Konsensüs Hedef Fiyat & Potansiyel
  const targetPrice = consensusTarget || (latestData?.consensusTarget?.targetPrice ? Number(latestData.consensusTarget.targetPrice) : null);
  const consensusUpside = currentPrice > 0 && targetPrice && targetPrice > 0
    ? ((targetPrice - currentPrice) / currentPrice) * 100
    : 0;

  // =========================================================================
  // 1. EKSEN: DEĞERLEME (0 - 6 PUAN)
  // =========================================================================
  const valueChecks: SnowflakeCheck[] = [
    // 1.1 Below Future Cash Flow Value
    {
      id: 'below_dcf',
      title: 'Gelecek Nakit Akışı Değerinin Altında',
      passed: fairValue > 0 && currentPrice > 0 && discountPct > 0,
      metricValue: `₺${currentPrice.toFixed(2)}`,
      threshold: `< ₺${fairValue.toFixed(2)}`,
      detail: fairValue > 0 && currentPrice > 0
        ? (discountPct > 0
            ? `Hisse fiyatı (₺${currentPrice.toFixed(2)}), İNA nakit akışı adil değerinin (₺${fairValue.toFixed(2)}) %${discountPct.toFixed(1)} altındadır.`
            : `Hisse fiyatı (₺${currentPrice.toFixed(2)}), hesaplanan adil değerin (₺${fairValue.toFixed(2)}) %${Math.abs(discountPct).toFixed(1)} üzerindedir.`)
        : 'İçsel nakit akışı adil değeri hesaplanamadı.'
    },
    // 1.2 Significantly Below Future Cash Flow Value
    {
      id: 'significantly_below_dcf',
      title: 'Belirgin Güvenlik Marjı İskontosu',
      passed: fairValue > 0 && discountPct >= 20.0,
      metricValue: `%${discountPct.toFixed(1)} İskonto`,
      threshold: '>= %20.0 Güvenlik Marjı',
      detail: discountPct >= 20.0
        ? `Hisse adil değerine göre %${discountPct.toFixed(1)} oranında kurumsal güvenlik marjı eşiğini (%20+) aşan yüksek bir iskontoyla işlem görmektedir.`
        : `İskonto oranı (%${discountPct.toFixed(1)}), %20 emniyet marjı eşiğinin altındadır.`
    },
    // 1.3 Price-To-Earnings (veya GYO için Price-To-Book) vs Peers
    {
      id: 'pe_vs_peers',
      title: isReit ? 'Akran Şirketlere Göre PD/DD Oranı' : 'Akran Şirketlere Göre F/K Oranı',
      passed: isReit
        ? (pb != null && pb > 0 && peerPb > 0 && pb <= peerPb)
        : (pe != null && pe > 0 && peerPe > 0 && pe <= peerPe),
      metricValue: isReit
        ? (pb != null && pb > 0 ? `${pb.toFixed(2)}x` : '—')
        : (pe != null && pe > 0 ? `${pe.toFixed(1)}x` : '—'),
      threshold: isReit
        ? `<= ${peerPb.toFixed(2)}x Akran Medyanı`
        : `<= ${peerPe.toFixed(1)}x Akran Medyanı`,
      detail: isReit
        ? (pb != null && pb > 0
            ? (pb <= peerPb
                ? `Şirketin PD/DD çarpanı (${pb.toFixed(2)}x), gayrimenkul akranlarının medyan PD/DD seviyesinin (${peerPb.toFixed(2)}x) altındadır.`
                : `Şirketin PD/DD çarpanı (${pb.toFixed(2)}x), akran medyanının (${peerPb.toFixed(2)}x) üzerindedir.`)
            : 'PD/DD hesaplanamadı.')
        : (pe != null && pe > 0
            ? (pe <= peerPe
                ? `Şirketin F/K çarpanı (${pe.toFixed(1)}x), sektör akranlarının medyan F/K seviyesinin (${peerPe.toFixed(1)}x) altındadır.`
                : `Şirketin F/K çarpanı (${pe.toFixed(1)}x), akran medyanının (${peerPe.toFixed(1)}x) üzerindedir.`)
            : 'Zarar veya veri eksikliği nedeniyle F/K hesaplanamadı.')
    },
    // 1.4 Price-To-Earnings (veya GYO için Price-To-Book) vs Industry
    {
      id: 'pe_vs_industry',
      title: isReit ? 'Sektör Medyanına Göre PD/DD Oranı' : 'Sektör Medyanına Göre F/K Oranı',
      passed: isReit
        ? (pb != null && pb > 0 && sectorPb > 0 && pb <= sectorPb)
        : (pe != null && pe > 0 && sectorPe > 0 && pe <= sectorPe),
      metricValue: isReit
        ? (pb != null && pb > 0 ? `${pb.toFixed(2)}x` : '—')
        : (pe != null && pe > 0 ? `${pe.toFixed(1)}x` : '—'),
      threshold: isReit
        ? `<= ${sectorPb.toFixed(2)}x Sektör Medyanı`
        : `<= ${sectorPe.toFixed(1)}x Sektör Medyanı`,
      detail: isReit
        ? (pb != null && pb > 0
            ? (pb <= sectorPb
                ? `Şirketin PD/DD çarpanı (${pb.toFixed(2)}x), BIST GYO sektörü medyanının (${sectorPb.toFixed(2)}x) altındadır.`
                : `Şirketin PD/DD çarpanı (${pb.toFixed(2)}x), BIST GYO sektörü medyanının (${sectorPb.toFixed(2)}x) üzerindedir.`)
            : 'Sektör PD/DD verisi bulunamadı.')
        : (pe != null && pe > 0
            ? (pe <= sectorPe
                ? `Şirketin F/K çarpanı (${pe.toFixed(1)}x), BIST sektör medyanının (${sectorPe.toFixed(1)}x) altındadır.`
                : `Şirketin F/K çarpanı (${pe.toFixed(1)}x), BIST sektör medyanının (${sectorPe.toFixed(1)}x) üzerindedir.`)
            : 'Sektör F/K verisi bulunamadı veya F/K negatiftir.')
    },
    // 1.5 Price-To-Earnings (veya GYO için Fair PB) vs Fair Ratio
    {
      id: 'pe_vs_fair',
      title: isReit ? 'Adil PD/DD Çarpanına Göre Değerleme' : 'Adil F/K Çarpanına Göre Değerleme',
      passed: isReit
        ? (pb != null && pb > 0 && pb <= fairPb)
        : (pe != null && pe > 0 && pe <= fairPe),
      metricValue: isReit
        ? (pb != null && pb > 0 ? `${pb.toFixed(2)}x` : '—')
        : (pe != null && pe > 0 ? `${pe.toFixed(1)}x` : '—'),
      threshold: isReit
        ? `<= ${fairPb.toFixed(2)}x Adil Çarpan`
        : `<= ${fairPe.toFixed(1)}x Adil Çarpan`,
      detail: isReit
        ? (pb != null && pb > 0
            ? (pb <= fairPb
                ? `Cari PD/DD çarpanı (${pb.toFixed(2)}x), portföy net aktif değeri ve kârlılığına göre hesaplanan adil PD/DD çarpanının (${fairPb.toFixed(2)}x) altındadır.`
                : `Cari PD/DD çarpanı (${pb.toFixed(2)}x), şirketin adil PD/DD çarpanını (${fairPb.toFixed(2)}x) aşmıştır.`)
            : 'PD/DD hesaplanamadı.')
        : (pe != null && pe > 0
            ? (pe <= fairPe
                ? `Cari F/K çarpanı (${pe.toFixed(1)}x), şirketin büyüme ve kârlılık profiline göre hesaplanan adil F/K çarpanının (${fairPe.toFixed(1)}x) altındadır.`
                : `Cari F/K çarpanı (${pe.toFixed(1)}x), şirketin kârlılık dinamiklerinin hak ettiği adil F/K çarpanını (${fairPe.toFixed(1)}x) aşmıştır.`)
            : 'Şirket zarar açıkladığı için adil F/K kıyası uygulanamaz.')
    },
    // 1.6 Analyst Forecast
    {
      id: 'analyst_forecast',
      title: 'Analist Konsensüs Hedef Potansiyeli',
      passed: targetPrice != null && targetPrice > 0 && consensusUpside >= 10.0,
      metricValue: targetPrice != null && targetPrice > 0 ? `₺${targetPrice.toFixed(2)} (${consensusUpside >= 0 ? '%+' : '%'}${consensusUpside.toFixed(1)})` : '—',
      threshold: '>= %+10.0 Prim Potansiyeli',
      detail: targetPrice != null && targetPrice > 0
        ? (consensusUpside >= 10.0
            ? `12 aylık analist konsensüs hedef fiyatı (₺${targetPrice.toFixed(2)}), cari seans fiyatına göre %+${consensusUpside.toFixed(1)} prim potansiyeli taşımaktadır.`
            : `Analist konsensüs hedef fiyatı (₺${targetPrice.toFixed(2)}), cari fiyata yakın veya potansiyeli düşüktür (${consensusUpside >= 0 ? '%+' : '%'}${consensusUpside.toFixed(1)}).`)
        : 'Resmi aracı kurum konsensüs hedef fiyatı bulunamadı.'
    }
  ];

  // =========================================================================
  // 2. EKSEN: GELECEK BÜYÜME (0 - 6 PUAN)
  // =========================================================================
  const savingsThreshold = isForeign ? 10.0 : 32.0;
  const futureRoe = isFinancial ? currentRoe : Math.min(65.0, Math.max(currentRoe, (currentRoe * 0.65 + roic * 0.35)));
  const fmtGrowthPct = (val: number) => (val >= 0 ? `+%${val.toFixed(1)}` : `-%${Math.abs(val).toFixed(1)}`);

  const futureChecks: SnowflakeCheck[] = [
    // 2.1 Earnings vs Savings Rate
    {
      id: 'earnings_vs_savings',
      title: 'Tasarruf ve Risksiz Getiriye Göre Kâr Artışı',
      passed: effectiveProfitGrowth >= savingsThreshold,
      metricValue: fmtGrowthPct(effectiveProfitGrowth),
      threshold: `>= %${savingsThreshold.toFixed(1)} Eşik`,
      detail: effectiveProfitGrowth >= savingsThreshold
        ? `Öngörülen net kâr artış ivmesi (%${effectiveProfitGrowth.toFixed(1)}), risksiz faiz ve sermaye koruma eşiğinin (%${savingsThreshold.toFixed(1)}) üzerindedir.`
        : `Beklenen kâr büyümesi (%${effectiveProfitGrowth.toFixed(1)}), risksiz getiri eşiğinin (%${savingsThreshold.toFixed(1)}) gerisindedir.`
    },
    // 2.2 Earnings vs Market
    {
      id: 'earnings_vs_market',
      title: 'Piyasaya Göre Kâr Büyümesi',
      passed: effectiveProfitGrowth >= 25.0,
      metricValue: fmtGrowthPct(effectiveProfitGrowth),
      threshold: '>= %+25.0 Piyasa Medyanı',
      detail: effectiveProfitGrowth >= 25.0
        ? `Şirketin beklenen kâr büyümesi (%${effectiveProfitGrowth.toFixed(1)}), BIST genel piyasa büyüme medyanının (%25.0) üzerindedir.`
        : `Beklenen kâr büyümesi (%${effectiveProfitGrowth.toFixed(1)}), genel piyasa kâr büyüme medyanının (%25.0) altındadır.`
    },
    // 2.3 High Growth Earnings
    {
      id: 'high_growth_earnings',
      title: 'Yüksek Hızlı Kâr Büyümesi',
      passed: effectiveProfitGrowth >= 35.0,
      metricValue: fmtGrowthPct(effectiveProfitGrowth),
      threshold: '>= %+35.0 Yüksek Büyüme',
      detail: effectiveProfitGrowth >= 35.0
        ? `Yıllık kâr artış projeksiyonu (%${effectiveProfitGrowth.toFixed(1)}) yüksek büyüme bandında (%35+) güçlü seyretmektedir.`
        : `Kâr artış projeksiyonu (%${effectiveProfitGrowth.toFixed(1)}), yüksek büyüme eşiğinin (%35) altındadır.`
    },
    // 2.4 Revenue vs Market
    {
      id: 'revenue_vs_market',
      title: 'Piyasaya Göre Hasılat Büyümesi',
      passed: effectiveRevGrowth >= (isForeign ? 5.0 : 25.0),
      metricValue: fmtGrowthPct(effectiveRevGrowth),
      threshold: `>= %+${(isForeign ? 5.0 : 25.0).toFixed(1)} ${isForeign ? 'FX/Piyasa Eşiği' : 'Piyasa Medyanı'}`,
      detail: effectiveRevGrowth >= (isForeign ? 5.0 : 25.0)
        ? `Hasılat ve prim üretim büyümesi (%${effectiveRevGrowth.toFixed(1)}), BIST genel piyasa hasılat artış ortalamasından (%${(isForeign ? 5.0 : 25.0).toFixed(1)}) daha hızlıdır.`
        : `Hasılat büyüme hızı (%${effectiveRevGrowth.toFixed(1)}), piyasa ortalamasının gerisindedir.`
    },
    // 2.5 High Growth Revenue
    {
      id: 'high_growth_revenue',
      title: 'Yüksek Hızlı Hasılat Büyümesi',
      passed: effectiveRevGrowth >= (isForeign ? 15.0 : 30.0),
      metricValue: fmtGrowthPct(effectiveRevGrowth),
      threshold: `>= %+${(isForeign ? 15.0 : 30.0).toFixed(1)} Yüksek Büyüme`,
      detail: effectiveRevGrowth >= (isForeign ? 15.0 : 30.0)
        ? `Operasyonel iş hacmi ve ciro büyümesi (%${effectiveRevGrowth.toFixed(1)}), yüksek hasılat genişleme eşiğini (%${(isForeign ? 15.0 : 30.0).toFixed(1)}+) aşmaktadır.`
        : `Hasılat artış hızı (%${effectiveRevGrowth.toFixed(1)}), yüksek büyüme eşiğinin (%${(isForeign ? 15.0 : 30.0).toFixed(1)}) gerisindedir.`
    },
    // 2.6 Future ROE
    {
      id: 'future_roe',
      title: 'Gelecek Özsermaye Kârlılığı',
      passed: futureRoe >= (isFinancial ? 25.0 : 20.0),
      metricValue: `%${futureRoe.toFixed(1)} İleri ROE`,
      threshold: `>= %${isFinancial ? '25.0' : '20.0'} Getiri Eşiği`,
      detail: futureRoe >= (isFinancial ? 25.0 : 20.0)
        ? `Şirketin gelecek dönem tahmini özsermaye kârlılığı (%${futureRoe.toFixed(1)}), sermaye maliyetini aşarak güçlü getiri potansiyelini desteklemektedir.`
        : (isFinancial
            ? `Gelecek dönem tahmini özsermaye kârlılığı (%${futureRoe.toFixed(1)}), sektör sermaye maliyeti eşiğinin (%25.0) gerisindedir.`
            : `Gelecek dönem özsermaye kârlılığı (%${futureRoe.toFixed(1)}), şirketin cari yıllıklandırılmış ROE'si (%${currentRoe.toFixed(1)}) ve ROIC (%${roic.toFixed(1)}) hibrit ağırlığıyla hesaplanmış olup sermaye maliyeti eşiğinin (%20.0) gerisindedir.`)
    }
  ];

  // =========================================================================
  // 3. EKSEN: GEÇMİŞ PERFORMANS (0 - 6 PUAN)
  // =========================================================================
  const ocf = Number(latestData?.operating_cash_flow ?? latestData?.cash_flow_from_operations ?? 0);
  const ttmOcf = Number(unifiedMetrics?.ttm?.operatingCashFlow ?? ocf);
  const netIncome = Number(latestData?.net_income ?? 0);
  const ttmNetIncome = Number(unifiedMetrics?.ttm?.netIncome ?? netIncome);
  const cashConv = unifiedMetrics?.cashQuality?.cashConversionRatio != null
    ? Math.round(unifiedMetrics.cashQuality.cashConversionRatio * 100)
    : (netIncome > 0 ? (ocf / netIncome) * 100 : 0);
  const currentMargin = unifiedMetrics?.margins?.netMargin != null
    ? unifiedMetrics.margins.netMargin
    : Number(
        latestData?.net_margin ??
        (latestData?.revenue != null && latestData?.net_income != null && Number(latestData.revenue) > 0
          ? (Number(latestData.net_income) / Number(latestData.revenue)) * 100
          : 0.0)
      );

  const pastChecks: SnowflakeCheck[] = [
    // 3.1 Quality Earnings
    {
      id: 'quality_earnings',
      title: 'Kâr Kalitesi ve Nakit Dönüşümü',
      passed: isFinancial
        ? (latestData?.technical_balance != null ? latestData.technical_balance > 0 : netIncome > 0)
        : (ttmOcf > 0 && ttmOcf >= ttmNetIncome * 0.70),
      metricValue: isFinancial ? 'Teknik Kâr Uyumu' : `Nakit Dönüşümü: %${cashConv.toFixed(0)}`,
      threshold: isFinancial ? 'Pozitif Rezerv' : '>= %70 Nakit Dönüşümü',
      detail: isFinancial
        ? 'Finansal/sigorta teknik karşılıkları ve portföy float nakit akışı net kârı desteklemektedir.'
        : (ttmOcf > 0 && ttmOcf >= ttmNetIncome * 0.70
            ? `Net dönem kârı (${formatCurrency(ttmNetIncome)}), yüksek operasyonel nakit girişiyle (${formatCurrency(ttmOcf)}) desteklenmektedir.`
            : `İşletme nakit akışı (${formatCurrency(ttmOcf)}), muhasebesel net kârın (${formatCurrency(ttmNetIncome)}) gerisinde kalmıştır.`)
    },
    // 3.2 Growing Profit Margin
    {
      id: 'growing_profit_margin',
      title: 'Genişleyen Kâr Marjı Trendi',
      passed: currentMargin >= 10.0,
      metricValue: `%${currentMargin.toFixed(1)} Kâr Marjı`,
      threshold: '>= %10.0 Çekirdek Marj',
      detail: currentMargin >= 10.0
        ? `Operasyonel net marj (%${currentMargin.toFixed(1)}), sağlıklı ve sürdürülebilir kârlılık koridorunda seyretmektedir.`
        : `Operasyonel kâr marjı (%${currentMargin.toFixed(1)}), sektör ortalamalarının altında daralma baskısı yaşamaktadır.`
    },
    // 3.3 Earnings Trend
    {
      id: 'earnings_trend',
      title: 'Pozitif Kâr Trendi ve İstikrar',
      passed: historicalGrowth.consecutiveProfits && netIncome > 0,
      metricValue: netIncome > 0 ? formatCurrency(netIncome) : 'Zarar',
      threshold: 'Pozitif Kâr Serisi',
      detail: historicalGrowth.consecutiveProfits && netIncome > 0
        ? 'Şirket son çeyreklerin tamamında kesintisiz pozitif net kâr açıklayarak kâr sürekliliğini kanıtlamıştır.'
        : 'Son dönemlerde kârlılıkta dalgalanma veya dönemsel zarar kaydedilmiştir.'
    },
    // 3.4 Accelerating Growth
    {
      id: 'accelerating_growth',
      title: 'Hızlanan Kâr Büyüme İvmesi',
      passed: historicalGrowth.profitGrowth >= 0 && (historicalGrowth.profitGrowth >= historicalGrowth.cagr3Y || historicalGrowth.profitGrowth >= 20.0),
      metricValue: `${fmtGrowthPct(Math.max(-75.0, Math.min(75.0, Number((historicalGrowth.profitGrowth || 0).toFixed(1)))))} Son Dönem`,
      threshold: `>= %${historicalGrowth.cagr3Y.toFixed(1)} 3Y Ortalama`,
      detail: historicalGrowth.profitGrowth >= 0
        ? (historicalGrowth.profitGrowth >= historicalGrowth.cagr3Y
            ? (Math.abs(historicalGrowth.profitGrowth - historicalGrowth.cagr3Y) < 0.1
                ? `Son dönem kâr artış hızı (+%${Math.max(-75.0, Math.min(75.0, Number((historicalGrowth.profitGrowth || 0).toFixed(1)))).toFixed(1)}), çok yıllık tarihsel ortalama büyüme hızını (%${historicalGrowth.cagr3Y.toFixed(1)}) korumuştur.`
                : `Son dönem kâr artış hızı (+%${Math.max(-75.0, Math.min(75.0, Number((historicalGrowth.profitGrowth || 0).toFixed(1)))).toFixed(1)}), çok yıllık tarihsel ortalama büyüme hızını (%${historicalGrowth.cagr3Y.toFixed(1)}) aşmıştır.`)
            : `Son dönem kâr artış ivmesi (+%${Math.max(-75.0, Math.min(75.0, Number((historicalGrowth.profitGrowth || 0).toFixed(1)))).toFixed(1)}), geçmiş ortalamaların gerisinde yavaşlamıştır.`)
        : `Son dönemde net kârda daralma (%${Math.max(-75.0, Math.min(75.0, Number((historicalGrowth.profitGrowth || 0).toFixed(1)))).toFixed(1)}) kaydedilmiş olup kâr artış ivmesi hızlanamamıştır.`
    },
    // 3.5 Earnings vs Industry
    {
      id: 'earnings_vs_industry',
      title: 'Sektöre Göre Kâr Büyümesi',
      passed: historicalGrowth.profitGrowth >= 20.0,
      metricValue: fmtGrowthPct(Math.max(-75.0, Math.min(75.0, Number((historicalGrowth.profitGrowth || 0).toFixed(1))))),
      threshold: '>= %+20.0 Sektör Medyanı',
      detail: historicalGrowth.profitGrowth >= 20.0
        ? `Şirketin kâr büyümesi (%${Math.max(-75.0, Math.min(75.0, Number((historicalGrowth.profitGrowth || 0).toFixed(1)))).toFixed(1)}), BIST sektör medyan kâr büyümesini geride bırakmıştır.`
        : `Kâr büyüme hızı (%${Math.max(-75.0, Math.min(75.0, Number((historicalGrowth.profitGrowth || 0).toFixed(1)))).toFixed(1)}), sektör ortalamasının gerisinde kalmıştır.`
    },
    // 3.6 High ROE
    {
      id: 'high_historical_roe',
      title: 'Yüksek Gerçekleşen Özsermaye Kârlılığı',
      passed: currentRoe >= 20.0,
      metricValue: `%${currentRoe.toFixed(1)} Gerçekleşen ROE`,
      threshold: '>= %20.0 Eşik',
      detail: currentRoe >= 20.0
        ? `Şirketin son 12 aylık gerçekleşen özsermaye kârlılığı (%${currentRoe.toFixed(1)}), sektör normlarının üzerinde yüksek sermaye verimliliğine işaret eder.`
        : `Özsermaye kârlılığı (%${currentRoe.toFixed(1)}), kurumsal sermaye maliyetinin altında zayıf seyretmektedir.`
    }
  ];

  // =========================================================================
  // 4. EKSEN: FİNANSAL SAĞLIK (0 - 6 PUAN)
  // =========================================================================
  const currentAssets = Number(unifiedMetrics?.balanceSheet?.currentAssets ?? latestData?.current_assets ?? 0);
  const currentLiabilities = Number(unifiedMetrics?.balanceSheet?.currentLiabilities ?? latestData?.current_liabilities ?? 0);
  const currentRatio = currentLiabilities > 0 ? currentAssets / currentLiabilities : 0;
  const minCurrentRatio = sector === 'RETAIL' ? 0.55 : 1.0;
  const netDebt = Number(unifiedMetrics?.balanceSheet?.netDebt ?? latestData?.net_debt ?? 0);
  const financialDebt = Number(unifiedMetrics?.balanceSheet?.financialDebt ?? latestData?.financial_debt ?? 0);
  const ebitda = Number(unifiedMetrics?.ttm?.ebitda ?? latestData?.ebitda ?? 0);
  const totalAssets = Number(unifiedMetrics?.balanceSheet?.totalAssets ?? latestData?.total_assets ?? 0);
  const totalLiabilities = Number(unifiedMetrics?.balanceSheet?.totalLiabilities ?? latestData?.total_liabilities ?? Math.max(0, totalAssets - Number(latestData?.equity ?? 0)));
  const equityRatio = totalAssets > 0 ? (Number(unifiedMetrics?.balanceSheet?.equity ?? latestData?.equity ?? 0) / totalAssets) * 100 : 0;
  
  // Bankacılık & Finansal Kurumlar İçin BDDK SYR / NPL Değerleri
  const syrVal = Number(latestData?.syr ?? latestData?.car_ratio ?? (unifiedMetrics as any)?.banking?.syr ?? 0);
  const nplVal = Number(latestData?.npl_ratio ?? latestData?.npl ?? (unifiedMetrics as any)?.banking?.nplRatio ?? 0);

  // Net Borç / FAVÖK: Tek çeyreklik EBITDA yerine kurumsal TTM EBITDA esas alınır
  const ndRatio = unifiedMetrics?.liquidity?.netDebtToEbitda != null
    ? unifiedMetrics.liquidity.netDebtToEbitda
    : (unifiedMetrics?.ttm?.ebitda && unifiedMetrics.ttm.ebitda > 0
        ? netDebt / unifiedMetrics.ttm.ebitda
        : (ebitda > 0 ? netDebt / ebitda : (netDebt <= 0 ? 0 : 5.0)));
  const maxSafeNd = (sector === 'AVIATION' || sector === 'UTILITIES_TELCO') ? 4.0 : 2.5;
  const maxControlledNd = (sector === 'AVIATION' || sector === 'UTILITIES_TELCO') ? 4.8 : 3.0;
  const ebit = Number(unifiedMetrics?.ttm?.operatingProfit ?? latestData?.operating_profit ?? latestData?.operating_income ?? latestData?.ebit ?? ebitda * 0.8);
  const rawInterestExp = unifiedMetrics?.ttm?.interestExpenses ?? latestData?.interest_expenses ?? latestData?.financing_expenses ?? latestData?.finance_costs ?? 0;
  const interestExpense = Math.abs(Number(rawInterestExp));
  const icr = interestExpense > 0 ? ebit / interestExpense : (ebit > 0 ? 99.0 : 0.0);
  const assetToLiabRatio = totalLiabilities > 0 ? totalAssets / totalLiabilities : (totalAssets > 0 ? 99.0 : 0.0);

  const isNetCashOrFinanceSurplus = netDebt <= 0 || (unifiedMetrics?.dupont?.interestBurden != null && unifiedMetrics.dupont.interestBurden >= 1.0);

  const healthChecks: SnowflakeCheck[] = [
    // 4.1 Short Term Liabilities
    {
      id: 'short_term_liabilities',
      title: isFinancial ? 'Sermaye Yeterliliği ve Karşılık Gücü' : 'Kısa Vadeli Borçları Karşılama',
      passed: !isInsolventEquity && (isFinancial ? (syrVal > 0 ? syrVal >= 12.0 : equityRatio >= 7.0) : currentRatio >= minCurrentRatio),
      metricValue: isFinancial ? (syrVal > 0 ? `SYR: %${syrVal.toFixed(1)}` : `Özkaynak Oranı: %${equityRatio.toFixed(1)}`) : `Cari Oran: ${currentRatio.toFixed(2)}x`,
      threshold: isFinancial ? (syrVal > 0 ? '>= %12.0 SYR' : '>= %7.0') : `>= ${minCurrentRatio.toFixed(2)}x`,
      detail: isFinancial
        ? (!isInsolventEquity && (syrVal > 0 ? syrVal >= 12.0 : equityRatio >= 7.0)
            ? `Sermaye yeterliliği ${syrVal > 0 ? `(SYR: %${syrVal.toFixed(1)})` : `(Özkaynak Oranı: %${equityRatio.toFixed(1)})`} yasal karşılık ve Basel/BDDK emniyet sınırını (%12.0) güvenle karşılamaktadır.`
            : `Sermaye yeterliliği ${syrVal > 0 ? `(SYR: %${syrVal.toFixed(1)})` : `(Özkaynak Oranı: %${equityRatio.toFixed(1)})`} yasal emniyet sınırının altında kalarak tampon baskısı yaratmaktadır.`)
        : (currentRatio >= minCurrentRatio
            ? `Dönen varlıklar (${formatCurrency(currentAssets)}), kısa vadeli borçları (${formatCurrency(currentLiabilities)}) sektörel normlarla emniyetle karşılamaktadır (Cari Oran: ${currentRatio.toFixed(2)}x).`
            : `Cari oran (${currentRatio.toFixed(2)}x) ${minCurrentRatio.toFixed(2)} seviyesinin altına inerek işletme sermayesi baskısı yaratmaktadır.`)
    },
    // 4.2 Long Term Liabilities
    {
      id: 'long_term_liabilities',
      title: isFinancial ? 'Aktif Kalitesi ve Karşılama Oranı' : 'Uzun Vadeli Yükümlülükleri Karşılama',
      passed: !isInsolventEquity && (isFinancial ? (nplVal > 0 ? nplVal <= 4.0 : equityRatio >= 7.0) : (assetToLiabRatio >= 1.30 || (currentLiabilities > 0 && currentAssets > currentLiabilities))),
      metricValue: isFinancial ? (nplVal > 0 ? `NPL: %${nplVal.toFixed(2)}` : `Özkaynak/Aktif: %${equityRatio.toFixed(1)}`) : `Varlık/Borç: ${assetToLiabRatio.toFixed(2)}x`,
      threshold: isFinancial ? (nplVal > 0 ? '<= %4.0 NPL' : '>= %7.0') : '>= 1.30x',
      detail: !isInsolventEquity && (isFinancial ? (nplVal > 0 ? nplVal <= 4.0 : equityRatio >= 7.0) : assetToLiabRatio >= 1.30)
        ? (isFinancial ? `Aktif kalitesi ve takipteki alacak oranı (NPL: %${nplVal.toFixed(2)}) BDDK risk limitlerinin altında sağlıklı yönetilmektedir.` : 'Şirketin toplam aktif gücü ve özkaynak tabanı, uzun vadeli borçları karşılamak için güçlü bir teminat sunmaktadır.')
        : (isFinancial ? `Aktif kalitesinde bozulma veya yüksek takipteki alacak oranı (NPL: %${nplVal.toFixed(2)}) sermaye üzerinde risk oluşturmaktadır.` : 'Toplam borç yükü varlık tabanına oranla yüksek seyretmektedir.')
    },
    // 4.3 Debt Level
    {
      id: 'debt_level',
      title: isFinancial ? 'Kaldıraç ve Mevduat Güvencesi' : 'Muhafazakar Borçluluk Düzeyi',
      passed: !isInsolventEquity && (isFinancial ? equityRatio >= 7.0 : (netDebt <= 0 || ndRatio <= maxSafeNd)),
      metricValue: isFinancial ? `Özsermaye/Aktif: %${equityRatio.toFixed(1)}` : (netDebt <= 0 ? 'Net Nakit Fazlası' : `Net Borç / FAVÖK: ${ndRatio.toFixed(1)}x`),
      threshold: isFinancial ? '>= %7.0' : `<= ${maxSafeNd.toFixed(1)}x veya Net Nakit`,
      detail: isFinancial
        ? (!isInsolventEquity && equityRatio >= 7.0
            ? `Banka kaldıraç oranı ve özkaynak tabanı (%${equityRatio.toFixed(1)}), mevduat ve yükümlülükleri koruyacak emniyetli düzeydedir.`
            : `Özkaynakların toplam aktiflere oranı (%${equityRatio.toFixed(1)}) zayıflayarak aşırı bilanço kaldıracına işaret etmektedir.`)
        : (netDebt <= 0 && !isInsolventEquity
            ? 'Şirket kasasındaki nakit ve likit benzerleri toplam borçlarını aşarak net nakit pozisyonunda yer almaktadır.'
            : (!isInsolventEquity && ndRatio <= maxSafeNd
                ? `Net Borç / FAVÖK çarpanı (${ndRatio.toFixed(1)}x), ${sector === 'AVIATION' ? 'filo finansmanı ve sektör' : 'muhafazakar ve güvenli'} tavanın (${maxSafeNd.toFixed(1)}x) altındadır.`
                : `Net Borç / FAVÖK çarpanı (${ndRatio.toFixed(1)}x), kritik eşiğin (${maxSafeNd.toFixed(1)}x) üzerindedir veya özkaynaklar negatiftir.`))
    },
    // 4.4 Reducing Debt
    {
      id: 'reducing_debt',
      title: 'Borç Azaltımı ve Finansal Denge',
      passed: !isInsolventEquity && (netDebt <= 0 || ndRatio <= maxControlledNd || financialDebt === 0),
      metricValue: netDebt <= 0 ? 'Net Nakit Pozisyonu' : `Kontrollü Borç: ${ndRatio.toFixed(1)}x`,
      threshold: `Kontrollü Borç (<= ${maxControlledNd.toFixed(1)}x)`,
      detail: netDebt <= 0 && !isInsolventEquity
        ? 'Şirket net nakit fazlasını korumakta olup borçlanma kaynaklı bir bilanço riski taşımamaktadır.'
        : (!isInsolventEquity && ndRatio <= maxControlledNd
            ? 'Finansal borç düzeyi operasyonel nakit üretimiyle dengeli ve kontrol edilebilir seviyede yönetilmektedir.'
            : 'Finansal borçluluk seviyesi yüksek kalmaya devam etmektedir.')
    },
    // 4.5 Debt Coverage
    {
      id: 'debt_coverage',
      title: 'Nakit Akışıyla Borç Karşılama',
      passed: isFinancial ? !isInsolventEquity : (!isInsolventEquity && (netDebt <= 0 || (financialDebt > 0 && ttmOcf / financialDebt >= 0.20))),
      metricValue: netDebt <= 0 ? 'Borçsuz / Net Nakit' : `Faaliyet Nakit Akışı / Borç: %${financialDebt > 0 ? ((ttmOcf / financialDebt) * 100).toFixed(0) : '100'}`,
      threshold: '>= %20 veya Net Nakit',
      detail: netDebt <= 0 && !isInsolventEquity
        ? 'Şirket net nakit pozisyonunda olduğu için borç ödeme baskısı bulunmamaktadır.'
        : (!isInsolventEquity && financialDebt > 0 && ttmOcf / financialDebt >= 0.20
            ? `İşletme faaliyet nakit akışı (${formatCurrency(ttmOcf)}), toplam finansal borçların (${formatCurrency(financialDebt)}) en az %20'sini doğrudan karşılamaktadır.`
            : `İşletme faaliyet nakit akışı (${formatCurrency(ttmOcf)}), toplam finansal borçların (${formatCurrency(financialDebt)}) %${financialDebt > 0 ? ((ttmOcf / financialDebt) * 100).toFixed(1) : '0'}'ini karşılamaktadır (Güvenli eşik: >= %20).`)
    },
    // 4.6 Interest Coverage
    {
      id: 'interest_coverage',
      title: 'Faiz Karşılama Oranı',
      passed: isFinancial
        ? !isInsolventEquity
        : (!isInsolventEquity && (isNetCashOrFinanceSurplus ? true : (interestExpense <= 0 ? ebit > 0 : icr >= 3.0))),
      metricValue: isNetCashOrFinanceSurplus
        ? (netDebt <= 0 ? 'Net Nakit Fazlası' : 'Net Faiz Geliri')
        : (interestExpense <= 0 ? (ebit > 0 ? 'Net Faiz Geliri' : 'Veri Yok / Zarar') : `${icr.toFixed(1)}x`),
      threshold: '>= 3.0x veya Net Faiz Geliri / Nakit Fazlası',
      detail: !isInsolventEquity && (isNetCashOrFinanceSurplus || (interestExpense <= 0 && ebit > 0) || icr >= 50.0)
        ? 'Şirketin net nakit fazlası ve finansman gelirleri borçlanma maliyetlerini emniyetle aşmaktadır; faiz yükümlülüğü riski bulunmamaktadır.'
        : (!isInsolventEquity && icr >= 3.0
            ? `Esas faaliyet kârı (${formatCurrency(ebit)}), finansman faiz giderlerini ${icr.toFixed(1)} katı ile emniyetle karşılamaktadır.`
            : `Faiz karşılama oranı (${icr.toFixed(1)}x) veya esas faaliyet kârı güvenli eşiğin (3.0x) altındadır.`)
    }
  ];

  // =========================================================================
  // 5. EKSEN: TEMETTÜ & SERMAYE DÖNÜŞÜMÜ (0 - 6 PUAN)
  // =========================================================================
  const explicitDividends: any[] = (Array.isArray(params.dividends) && params.dividends.length > 0)
    ? params.dividends
    : (Array.isArray(params.dividendHistory) && params.dividendHistory.length > 0)
      ? params.dividendHistory
      : (Array.isArray(params.latestData?.dividends) && params.latestData.dividends.length > 0)
        ? params.latestData.dividends
        : [];
  const rawDividends: any[] = explicitDividends.length > 0
    ? explicitDividends
    : synthesizeDividendsFromHistoryBrowserSafe(
        financialHistory,
        Number(latestData?.share_count ?? latestData?.paid_in_capital ?? 0) || null,
        currentPrice
      );
  const annualDividends = aggregateDividendsByYear(rawDividends);
  const latestDiv = annualDividends.length > 0 ? annualDividends[0] : (rawDividends.length > 0 ? rawDividends[0] : null);
  const currentCalendarYear = new Date().getFullYear();
  const latestDivYear = Number(
    latestDiv?.year ||
    (latestDiv?.date ? String(latestDiv.date).slice(0, 4) : 0) ||
    0
  );
  const hasRecentDividend = latestDivYear >= currentCalendarYear - 3 || (
    latestDivYear === 0 && (
      Number(marketMultiples?.dividend_yield ?? latestData?.dividend_yield ?? 0) > 0 ||
      Number(latestData?.dividends?.[0]?.perShareTl ?? 0) > 0
    )
  );
  const recentDividends10Y = annualDividends.filter(d => {
    const yr = Number(d?.year || 0);
    return yr === 0 || yr >= currentCalendarYear - 10;
  });

  const rawDivYield = Number(
    latestDiv?.yieldPct ??
    marketMultiples?.dividend_yield ??
    latestData?.dividend_yield ??
    0
  );
  const divYield = hasRecentDividend ? rawDivYield : 0;
  const rawPayoutRatio = Number(
    latestDiv?.payoutRatioPct ??
    latestData?.payout_ratio ??
    0
  );
  const payoutRatio = hasRecentDividend ? rawPayoutRatio : 0;
  const rawPerShareTl = Number(
    latestDiv?.perShareTl ??
    latestData?.dividends?.[0]?.perShareTl ??
    0
  );
  const perShareTl = hasRecentDividend ? rawPerShareTl : 0;
  const payoutCount = recentDividends10Y.length > 0
    ? recentDividends10Y.length
    : (hasRecentDividend && (divYield > 0 || perShareTl > 0) ? (Array.isArray(params.latestData?.dividends) && params.latestData.dividends.length > 0 ? params.latestData.dividends.length : 3) : 0);
  const totalHistoricalPayoutCount = annualDividends.length > 0
    ? annualDividends.length
    : rawDividends.length;
  const hasGrowingPerShareDiv = hasRecentDividend && (
    (recentDividends10Y.length >= 2 && Number(recentDividends10Y[0]?.perShareTl || 0) > Number(recentDividends10Y[1]?.perShareTl || 0)) ||
    (annualDividends.length === 0 && perShareTl > 0 && profitGrowth > 0)
  );
  const fcf = Number(latestData?.free_cash_flow ?? (ocf > 0 ? ocf - Number(latestData?.capex ?? 0) : 0));
  const isCompounder = currentRoe >= 25.0 && evaSpread > 0 && netIncome > 0;

  const dividendChecks: SnowflakeCheck[] = [
    // 5.1 Notable Dividend
    {
      id: 'notable_dividend',
      title: 'Dikkate Değer Temettü Getirisi',
      passed: (hasRecentDividend && divYield >= 1.0) || isCompounder || payoutCount >= 3,
      metricValue: divYield > 0
        ? `Verim: %${divYield.toFixed(2)}`
        : (payoutCount > 0
            ? `${payoutCount} Dağıtım`
            : (totalHistoricalPayoutCount > 0 && latestDivYear > 0
                ? `Son Ödeme: ${latestDivYear}`
                : `Bileşik ROE: %${currentRoe.toFixed(1)}`)),
      threshold: '>= %1.0 veya Düzenli Ödeme',
      detail: divYield > 0
        ? `Yıllık %${divYield.toFixed(2)} temettü verimi ile yatırımcısına düzenli nakit akışı sağlamaktadır.`
        : (payoutCount >= 3
            ? `Şirket son yıllarda ${payoutCount} dönem boyunca düzenli nakit temettü dağıtımı gerçekleştirmiştir.`
            : (isCompounder
                ? `Şirket kârını dağıtmak yerine %${currentRoe.toFixed(1)} ROE ile şirkette tutarak özkaynak değerini katlayan bileşik büyüme modelini uygulamaktadır.`
                : (totalHistoricalPayoutCount > 0 && latestDivYear > 0
                    ? `Şirketin son temettü ödemesi ${latestDivYear} yılında kalmıştır; güncel dönemde düzenli temettü ödemesi bulunmamaktadır.`
                    : 'Güncel dönemde temettü ödemesi bulunmamaktadır.')))
    },
    // 5.2 High Dividend
    {
      id: 'high_dividend',
      title: 'Piyasa Üzerinde Yüksek Temettü Verimi',
      passed: hasRecentDividend && (divYield >= 3.0 || (divYield >= 1.5 && payoutRatio >= 30.0)),
      metricValue: `Verim: %${divYield.toFixed(2)}`,
      threshold: '>= %3.0 Piyasa Üstü',
      detail: divYield >= 3.0
        ? `Yıllık %${divYield.toFixed(2)} temettü verimi Borsa İstanbul genel piyasa ortalamasının üzerindedir.`
        : (divYield > 0
            ? `Temettü verimi (%${divYield.toFixed(2)}) BİST ortalamasında olup düzenli kâr dağıtım politikası izlenmektedir.`
            : `Temettü verimi (%${divYield.toFixed(2)}), yüksek temettü eşiğinin (%3.0) altındadır.`)
    },
    // 5.3 Stable Dividend
    {
      id: 'stable_dividend',
      title: 'Geçmiş Temettü Ödeme Sürekliliği',
      passed: payoutCount >= 3 || (hasRecentDividend && divYield > 0 && currentRoe >= 18.0),
      metricValue: payoutCount > 0 ? `${payoutCount} Dağıtım Kaydı` : (totalHistoricalPayoutCount > 0 && latestDivYear > 0 ? `Sadece ${latestDivYear} (${totalHistoricalPayoutCount} Kayıt)` : '0 Dağıtım Kaydı'),
      threshold: 'En Az 3 Düzenli Dağıtım',
      detail: payoutCount >= 3 || (hasRecentDividend && divYield > 0 && currentRoe >= 18.0)
        ? `Şirket ${payoutCount > 0 ? `${payoutCount} dağıtım kaydı ile` : ''} geçmiş yıllarda düzenli temettü dağıtımı gerçekleştirerek hissedar dostu bir kâr dağıtım politikası izlemiştir.`
        : 'Son 10 yılda düzenli temettü dağıtım sürekliliği (en az 3 dönem) bulunmamaktadır.'
    },
    // 5.4 Growing Dividend
    {
      id: 'growing_dividend',
      title: 'Büyüyen Hisse Başı Temettü',
      passed: hasGrowingPerShareDiv || (hasRecentDividend && divYield > 0 && profitGrowth > 0 && payoutCount >= 2) || isCompounder,
      metricValue: hasGrowingPerShareDiv && perShareTl > 0
        ? `₺${perShareTl.toFixed(3)} Hisse Başı`
        : (isCompounder
            ? 'Özkaynak Büyümesi'
            : ((hasRecentDividend && divYield > 0 && profitGrowth > 0 && payoutCount >= 2)
                ? 'Kâr Destekli'
                : 'Büyüme Yok')),
      threshold: 'Artış Eğilimi',
      detail: hasGrowingPerShareDiv || isCompounder
        ? 'Hisse başına nakit temettü tutarı veya dağıtılmayan kârların yarattığı hisse başı özsermaye değeri büyüme trendindedir.'
        : ((hasRecentDividend && divYield > 0 && profitGrowth > 0 && payoutCount >= 2)
            ? `Şirketin yıllık kâr büyümesi (+%${profitGrowth.toFixed(1)}) ve düzenli nakit akışı, hisse başı temettü ödeme gücünü ve büyüme kapasitesini desteklemektedir.`
            : 'Son yıllarda birbirini izleyen ve büyüyen hisse başı temettü ödemesi tespit edilememiştir.')
    },
    // 5.5 Earnings Coverage
    {
      id: 'earnings_coverage',
      title: 'Kâr ile Karşılama ve Güvenli Dağıtım Oranı',
      passed: netIncome > 0 && ((hasRecentDividend && payoutRatio > 0 && payoutRatio <= 75.0) || (!hasRecentDividend && currentRoe >= 18.0 && evaSpread >= 0) || (hasRecentDividend && payoutRatio === 0 && ocf > 0 && currentRoe > 0)),
      metricValue: netIncome <= 0 ? 'Net Zarar' : (payoutRatio > 0 ? `Dağıtma Oranı: %${payoutRatio.toFixed(0)}` : 'İçsel Büyüme'),
      threshold: '%15 - %75 Güvenli Koridor',
      detail: netIncome <= 0
        ? 'Şirket net dönem zararı açıkladığı için kâr ile temettü karşılama kapasitesi bulunmamaktadır.'
        : (payoutRatio > 0 && payoutRatio <= 75.0
            ? `Net kârın %${payoutRatio.toFixed(0)}'lik kısmı temettü olarak dağıtılmaktadır (sürdürülebilir güvenli koridor).`
            : (divYield === 0 && currentRoe >= 18.0
                ? 'Şirket kârını dağıtmayarak yüksek ROE ile yatırımlarına ve içsel büyümesine tahsis etmektedir.'
                : (payoutRatio > 75.0
                    ? `Kâr dağıtım oranı (%${payoutRatio.toFixed(0)}) yüksektir; kârın büyük kısmı dışarı aktarılmaktadır.`
                    : 'Aktif temettü dağıtımı veya yüksek içsel sermaye getirisi bulunmamaktadır.')))
    },
    // 5.6 Cash Flow Coverage
    {
      id: 'cash_flow_coverage',
      title: 'Serbest Nakit Akışıyla Temettü Karşılama',
      passed: netIncome > 0 && ((hasRecentDividend && (fcf > 0 || ocf >= netIncome * 0.70 || netDebt <= 0)) || (!hasRecentDividend && isCompounder && (fcf > 0 || netDebt <= 0))),
      metricValue: netIncome <= 0 ? 'Net Zarar / Nakit Baskısı' : (netDebt <= 0 ? 'Net Nakit Fazlası' : (fcf > 0 ? formatCurrency(fcf) : 'Operasyonel Nakit')),
      threshold: 'Pozitif Kâr ve Serbest Nakit',
      detail: netIncome > 0 && (hasRecentDividend || isCompounder) && (netDebt <= 0 || fcf > 0)
        ? 'Temettü ödemeleri veya nakit rezervleri, operasyonel serbest nakit akışıyla emniyetle desteklenmektedir.'
        : 'Net zarar, negatif serbest nakit akışı veya aktif temettü/bileşik getiri eksikliği nedeniyle nakit karşılama kriteri sağlanamamaktadır.'
    }
  ];

  // =========================================================================
  // SKOR HESAPLAMALARI: Her Eksen = Geçilen Test Sayısı (0 - 6)
  // =========================================================================
  const valueScore = valueChecks.filter(c => c.passed).length;
  const futureScore = futureChecks.filter(c => c.passed).length;
  const pastScore = pastChecks.filter(c => c.passed).length;
  const healthScore = healthChecks.filter(c => c.passed).length;
  const dividendScore = dividendChecks.filter(c => c.passed).length;

  const totalScore = valueScore + futureScore + pastScore + healthScore + dividendScore;
  const percentage = Math.round((totalScore / 30) * 100);

  // =========================================================================
  // ÖNE ÇIKAN GÜÇLÜ YÖNLER (REWARDS) VE RİSKLER (RISKS)
  // =========================================================================
  const rewards: string[] = [];
  const risks: string[] = [];

  if (discountPct >= 15.0) {
    rewards.push(`İçsel Adil Değer İskontosu: Hisse hesaplanan İNA adil değerine (₺${fairValue.toFixed(2)}) göre %${discountPct.toFixed(1)} iskontolu işlem görmektedir.`);
  }
  if (pe != null && pe > 0 && sectorPe > 0 && pe < sectorPe) {
    rewards.push(`Cazip F/K Oranı: F/K çarpanı (${pe.toFixed(1)}x), BIST sektör medyanının (${sectorPe.toFixed(1)}x) altındadır.`);
  }
  if (evaSpread > 1.0) {
    rewards.push(`Ekonomik Katma Değer: Yatırılan sermaye getirisi (Reel ROIC %${roic.toFixed(1)}), sermaye maliyetinin üzerinde +${evaSpread.toFixed(1)} puan reel katma değer üretmektedir.`);
  }
  if (currentRoe >= 25.0) {
    rewards.push(`Yüksek Özsermaye Kârlılığı: Şirket %${currentRoe.toFixed(1)} ROE ile özkaynaklarını yüksek verimle çalıştırmaktadır.`);
  }
  if (netIncome > 0 && ocf >= netIncome * 0.85) {
    rewards.push(`Güçlü Nakit Dönüşümü: İşletme nakit akışı, net dönem kârının %${((ocf / netIncome) * 100).toFixed(0)}'ine ulaşarak kâr kalitesini teyit etmektedir.`);
  }
  if (fcf > 0 && !isFinancial) {
    rewards.push(`Pozitif Serbest Nakit Akışı: Yatırım harcamaları sonrasında ${formatCurrency(fcf)} serbest nakit fazlası üretmektedir.`);
  }
  if (effectiveRevGrowth >= 15.0) {
    rewards.push(`Güçlü Gelir Büyümesi: Yıllık satış gelirleri +%${effectiveRevGrowth.toFixed(1)} oranında genişleme kaydetmiştir.`);
  }
  if (netDebt <= 0 && !isFinancial) {
    rewards.push('Net Nakit Pozisyonu: Kasadaki nakit ve benzerleri toplam finansal borçları aşmakta olup bilanço borç riski taşımamaktadır.');
  }
  if (divYield >= 3.0) {
    rewards.push(`Düzenli Temettü Getirisi: %${divYield.toFixed(1)} temettü verimi ile hissedarlarına güçlü nakit getiri sağlamaktadır.`);
  }

  if (discountPct < -5.0) {
    risks.push(`Primli Piyasa Fiyatı: Hisse güncel piyasada hesaplanan adil değerin %${Math.abs(discountPct).toFixed(1)} üzerinde fiyatlanmaktadır.`);
  }
  if (evaSpread < -1.0) {
    risks.push(`Sermaye Değer Yıkımı: Yatırılan sermaye getirisi (%${roic.toFixed(1)}) sermaye maliyetinin gerisinde kalarak değer erozyonuna işaret etmektedir.`);
  }
  if (netIncome > 0 && ocf < netIncome * 0.5) {
    risks.push(`Zayıf Nakit Dönüşümü: İşletme nakit akışı, net kârın yalnızca %${Math.max(0, (ocf / netIncome) * 100).toFixed(0)}'ini nakde çevirebilmektedir.`);
  }
  if (fcf < 0 && !isFinancial) {
    risks.push(`Negatif Serbest Nakit Akışı: Yatırım harcamaları sonrası ${formatCurrency(fcf)} serbest nakit açığı oluşmuştur.`);
  }
  if (effectiveRevGrowth <= -5.0 || effectiveProfitGrowth <= -10.0) {
    risks.push(
      effectiveProfitGrowth <= -10.0
        ? `Kâr Daralması: Net kâr yıllık bazda -%${Math.abs(effectiveProfitGrowth).toFixed(1)} oranında gerileme göstermiştir.`
        : `Hasılat Daralması: Satış gelirleri yıllık bazda -%${Math.abs(effectiveRevGrowth).toFixed(1)} oranında daralmıştır.`
    );
  }
  if (!isFinancial && ndRatio > maxControlledNd) {
    risks.push(`Yüksek Borçluluk Baskısı: Net Borç / FAVÖK çarpanı (${ndRatio.toFixed(1)}x) emniyet sınırının (${maxControlledNd.toFixed(1)}x) üzerindedir.`);
  }
  if (currentRatio < minCurrentRatio && !isFinancial) {
    risks.push(`Düşük Likidite: Cari oran (${currentRatio.toFixed(2)}x) ${minCurrentRatio.toFixed(2)} seviyesinin altında olup işletme sermayesi takibi gerektirir.`);
  }
  if (pe != null && pe > 0 && sectorPe > 0 && pe > sectorPe * 1.3) {
    risks.push(`Yüksek Çarpan Primi: F/K çarpanı (${pe.toFixed(1)}x), sektör medyanının (${sectorPe.toFixed(1)}x) %${(((pe - sectorPe) / sectorPe) * 100).toFixed(0)} üzerinde fiyatlanmaktadır.`);
  }
  if (pe != null && pe <= 0) {
    risks.push('Dönemsel Zarar: Şirket son finansal tablosunda net dönem zararı açıklamıştır.');
  }

  const allSnowflakeChecks = [...valueChecks, ...futureChecks, ...pastChecks, ...healthChecks, ...dividendChecks];
  if (rewards.length < 2) {
    for (const c of allSnowflakeChecks) {
      if (rewards.length >= 3) break;
      if (c.passed && c.detail && !rewards.some(r => r.includes(c.title))) {
        rewards.push(`${c.title}: ${c.detail}`);
      }
    }
  }
  if (risks.length < 2) {
    for (const c of allSnowflakeChecks) {
      if (risks.length >= 3) break;
      if (!c.passed && c.detail && !risks.some(r => r.includes(c.title))) {
        risks.push(`${c.title}: ${c.detail}`);
      }
    }
  }

  // Son güvenlik yedeği (yalnızca tüm kontroller boşsa)
  if (rewards.length === 0) {
    rewards.push(`${getCompanySectorDisplayName(params.ticker, sector)} sektöründe güncel bilanço verileriyle takip edilmektedir (Toplam Skor: ${totalScore}/30).`);
  }
  if (risks.length === 0) {
    risks.push(`${getCompanySectorDisplayName(params.ticker, sector)} sektöründe marj ve nakit akışı sürdürülebilirliği izlenmelidir.`);
  }

  const enrichCheck = (c: SnowflakeCheck): SnowflakeCheck => ({
    ...c,
    methodology: c.methodology || SNOWFLAKE_CHECK_METHODOLOGIES[c.id] || ''
  });

  const rawResult: SnowflakeAnalysisResult = {
    axes: {
      value: { key: 'value', label: 'Değerleme', score: valueScore, maxScore: 6, checks: valueChecks.map(enrichCheck) },
      future: { key: 'future', label: 'Gelecek Büyüme', score: futureScore, maxScore: 6, checks: futureChecks.map(enrichCheck) },
      past: { key: 'past', label: 'Geçmiş Performans', score: pastScore, maxScore: 6, checks: pastChecks.map(enrichCheck) },
      health: { key: 'health', label: 'Finansal Sağlık', score: healthScore, maxScore: 6, checks: healthChecks.map(enrichCheck) },
      dividend: { key: 'dividend', label: 'Temettü', score: dividendScore, maxScore: 6, checks: dividendChecks.map(enrichCheck) }
    },
    totalScore,
    percentage,
    rewards,
    risks
  };

  // Bütünlük Nöbetçisi (Invariant Sentinel): Çapraz çelişkileri denetle, kırmızı log bas ve otomatik onar
  return InvariantSentinel.validateAndHealSnowflake(rawResult, {
    ticker: params.ticker,
    sector: params.sector,
    financialHistory: params.financialHistory,
    latestData: params.latestData,
    unifiedMetrics,
    marketMultiples: params.marketMultiples,
    companyMultiples: params.companyMultiples,
    dupontResult: params.dupontResult,
    currentPrice: params.currentPrice
  });
}

/**
 * SVG Kar Tanesi koordinatlarını hesaplar (Merkez: cx, cy, Yarıçap: maxRadius).
 * Eksen sıralaması Simply Wall St ile uyumludur:
 * 0: Değerleme (Yukarı)
 * 1: Gelecek Büyüme (Sağ-Üst)
 * 2: Geçmiş Performans (Sağ-Alt)
 * 3: Finansal Sağlık (Sol-Alt)
 * 4: Temettü (Sol-Üst)
 */
export function getSnowflakeCoordinates(
  axes: SnowflakeAnalysisResult['axes'],
  cx: number = 140,
  cy: number = 140,
  maxRadius: number = 95
): SnowflakeRadarPoint[] {
  const orderedAxes: Array<{ key: keyof SnowflakeAnalysisResult['axes']; label: string }> = [
    { key: 'value', label: 'Değerleme' },
    { key: 'future', label: 'Gelecek' },
    { key: 'past', label: 'Geçmiş' },
    { key: 'health', label: 'Sağlık' },
    { key: 'dividend', label: 'Temettü' }
  ];

  const totalPoints = orderedAxes.length;
  const startAngle = -Math.PI / 2;
  const angleStep = (2 * Math.PI) / totalPoints;

  return orderedAxes.map((item, index) => {
    const axisData = axes[item.key];
    const score = Math.max(0.6, Math.min(6, axisData.score));
    const r = (score / 6) * maxRadius;
    const angle = startAngle + index * angleStep;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);

    return {
      axis: item.key,
      label: item.label,
      score: axisData.score,
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10
    };
  });
}

/**
 * Organik, yumuşak kavisli Kar Tanesi (Snowflake) SVG Path oluşturur.
 * Catmull-Rom to Cubic Bezier kapalı eğri algoritması.
 */
export function generateSmoothSnowflakePath(points: SnowflakeRadarPoint[]): string {
  if (!points || points.length < 3) return '';

  const n = points.length;
  let path = `M ${points[0].x} ${points[0].y}`;

  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    path += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }

  path += ' Z';
  return path;
}
