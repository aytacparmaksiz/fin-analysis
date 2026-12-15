import type { SectorType } from './sectors';

export interface PiotroskiCriterion {
  id: string;
  group: 'Kârlılık' | 'Kaldıraç & Likidite' | 'Verimlilik';
  title: string;
  passed: boolean | null; // null = veri yetersiz veya TMS 29 baz farkı nedeniyle değerlendirilmedi
  detail: string;
}

export interface PiotroskiResult {
  applicable: boolean;
  reason?: string;
  score: number;
  maxScore: number;
  rating: 'GÜÇLÜ' | 'DENGELİ' | 'ZAYIF';
  currPeriod: string | null;
  prevPeriod: string | null;
  tms29Aligned: boolean;
  tms29Note: string;
  groupScores: {
    profitability: { score: number; max: number };
    leverage: { score: number; max: number };
    efficiency: { score: number; max: number };
  };
  criteria: PiotroskiCriterion[];
}

function parseNum(v: any): number | null {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let s = String(v).trim().replace(/\s+/g, '');
  if (!s) return null;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma !== -1 && lastDot !== -1) {
    if (lastComma > lastDot) {
      // TR/EU format: 1.234,56
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      // US format: 1,234.56
      s = s.replace(/,/g, '');
    }
  } else if (lastComma !== -1) {
    // Tek veya birden fazla virgül: 1,234,567 (binlik) vs 12,34 (ondalık)
    const parts = s.split(',');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && parts[0].replace(/^-/, '').length >= 1)) {
      s = s.replace(/,/g, '');
    } else {
      s = s.replace(',', '.');
    }
  } else if (lastDot !== -1) {
    const parts = s.split('.');
    if (parts.length > 2) {
      s = s.replace(/\./g, '');
    }
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function parsePeriod(p: any): { year: number; month: number; key: number } | null {
  const m = String(p || '').match(/(20\d{2})\D*(\d{1,2})?/);
  if (!m) return null;
  const year = parseInt(m[1], 10);
  const month = m[2] ? parseInt(m[2], 10) : 12;
  return { year, month, key: year * 100 + month };
}

/**
 * BIST şirketlerinde TMS 29 (Yüksek Enflasyonlu Ekonomilerde Finansal Raporlama)
 * 2023/12 döneminden itibaren zorunlu olarak uygulanmıştır.
 */
export function isTms29Period(period: any): boolean {
  const parsed = parsePeriod(period);
  if (!parsed) return false;
  return parsed.year > 2023 || (parsed.year === 2023 && parsed.month >= 12);
}

function isFxFunctionalRow(row: any, sectorUpper: string): boolean {
  const currCode = String(row?.currency || row?.reporting_currency || '').toUpperCase();
  return (
    row?.is_foreign_currency === true ||
    currCode === 'USD' ||
    currCode === 'EUR' ||
    currCode === 'GBP' ||
    sectorUpper === 'AVIATION'
  );
}

function isTms29Row(row: any, sectorUpper: string): boolean {
  if (typeof row?.is_tms29 === 'boolean') return row.is_tms29;
  if (isFxFunctionalRow(row, sectorUpper)) return false;
  return isTms29Period(row?.period);
}

/**
 * TMS 29 (Enflasyon Muhasebesi) Uyumlu 9 Kriterli Piotroski F-Skoru Hesaplayıcısı.
 * - Bankacılık ve sigortacılık sektörlerinde standart F-Skoru uygulanmaz (applicable: false).
 * - Yıllık kıyaslamalarda aynı çeyrek (ör. 2026/09 vs 2025/09) eşleştirilir.
 * - TMS 29 baz farkı olan dönemler (enflasyon düzeltmeli vs düzeltmesiz) kıyaslanmaz;
 *   ilgili değişim kriterleri bozuk sinyal üretmemek için N/A (null) bırakılır.
 * - Çift negatif nakit akışı (OCF <= 0 ve Net Zarar) tahakkuk kalitesi puanı kazanamaz.
 */
export function calculatePiotroskiFScore(
  financialHistory: any[] | undefined | null,
  sector?: SectorType | string | null
): PiotroskiResult {
  const emptyResult = (reason: string): PiotroskiResult => ({
    applicable: false,
    reason,
    score: 0,
    maxScore: 0,
    rating: 'DENGELİ',
    currPeriod: null,
    prevPeriod: null,
    tms29Aligned: false,
    tms29Note: reason,
    groupScores: {
      profitability: { score: 0, max: 0 },
      leverage: { score: 0, max: 0 },
      efficiency: { score: 0, max: 0 }
    },
    criteria: []
  });

  const secUpper = String(sector || '').toUpperCase();
  if (secUpper === 'BANKING' || secUpper === 'INSURANCE') {
    return emptyResult('Bankacılık ve sigortacılık bilançolarında standart Piotroski F-Skoru uygulanmaz.');
  }

  if (!Array.isArray(financialHistory) || financialHistory.length === 0) {
    return emptyResult('Yeterli dönemsel bilanço verisi bulunamadı.');
  }

  const sorted = [...financialHistory]
    .map((row) => ({ row, parsed: parsePeriod(row?.period) }))
    .filter((item): item is { row: any; parsed: { year: number; month: number; key: number } } => item.parsed !== null)
    .sort((a, b) => a.parsed.key - b.parsed.key);

  if (sorted.length === 0) {
    return emptyResult('Geçerli finansal dönem bilgisi bulunamadı.');
  }

  const currEntry = sorted[sorted.length - 1];
  const curr = currEntry.row;
  const currP = currEntry.parsed;

  const targetPrevKey = (currP.year - 1) * 100 + currP.month;
  const prevEntry = sorted.find((item) => item.parsed.key === targetPrevKey) || null;
  const prev = prevEntry?.row || null;

  const currIsTms29 = isTms29Row(curr, secUpper);
  const prevIsTms29 = prev ? isTms29Row(prev, secUpper) : false;
  const hasYoY = Boolean(prev);
  const tms29Aligned = !hasYoY || currIsTms29 === prevIsTms29;
  const isFxExempt = !currIsTms29 && isFxFunctionalRow(curr, secUpper);

  const tms29Note = !hasYoY
    ? 'Önceki yıl aynı çeyrek verisi bulunmadığı için yalnızca cari dönem kriterleri değerlendirildi.'
    : tms29Aligned
      ? (currIsTms29
          ? `TMS 29 Eş Bazlı (${prev.period} → ${curr.period})`
          : isFxExempt
            ? `FX Fonksiyonel Eş Bazlı (${prev.period} → ${curr.period})`
            : `Nominal Eş Bazlı (${prev.period} → ${curr.period})`)
      : `TMS 29 Baz Farkı (${prev.period} nominal vs ${curr.period} TMS 29) — YoY değişim kriterleri hariç tutuldu`;

  const currNi = parseNum(curr?.net_income);
  const currAssets = parseNum(curr?.total_assets);
  const currOcf = parseNum(curr?.operating_cash_flow);
  const currRev = parseNum(curr?.revenue);
  const currGp = parseNum(curr?.gross_profit);
  const currCa = parseNum(curr?.current_assets);
  const currCl = parseNum(curr?.current_liabilities);
  const currLtDebt = parseNum(curr?.long_term_debt) ?? parseNum(curr?.financial_debt);
  const currCapital = parseNum(curr?.paid_in_capital);

  const prevNi = prev ? parseNum(prev?.net_income) : null;
  const prevAssets = prev ? parseNum(prev?.total_assets) : null;
  const prevRev = prev ? parseNum(prev?.revenue) : null;
  const prevGp = prev ? parseNum(prev?.gross_profit) : null;
  const prevCa = prev ? parseNum(prev?.current_assets) : null;
  const prevCl = prev ? parseNum(prev?.current_liabilities) : null;
  const prevLtDebt = prev ? (parseNum(prev?.long_term_debt) ?? parseNum(prev?.financial_debt)) : null;
  const prevCapital = prev ? parseNum(prev?.paid_in_capital) : null;

  const currRoa = currNi != null && currAssets != null && currAssets > 0 ? (currNi / currAssets) * 100 : null;
  const prevRoa = prevNi != null && prevAssets != null && prevAssets > 0 ? (prevNi / prevAssets) * 100 : null;

  const currLev = currLtDebt != null && currAssets != null && currAssets > 0 ? (currLtDebt / currAssets) * 100 : null;
  const prevLev = prevLtDebt != null && prevAssets != null && prevAssets > 0 ? (prevLtDebt / prevAssets) * 100 : null;

  const currCr = currCa != null && currCl != null && currCl > 0 ? currCa / currCl : null;
  const prevCr = prevCa != null && prevCl != null && prevCl > 0 ? prevCa / prevCl : null;

  const currGm = currGp != null && currRev != null && currRev > 0 ? (currGp / currRev) * 100 : null;
  const prevGm = prevGp != null && prevRev != null && prevRev > 0 ? (prevGp / prevRev) * 100 : null;

  const currAt = currRev != null && currAssets != null && currAssets > 0 ? currRev / currAssets : null;
  const prevAt = prevRev != null && prevAssets != null && prevAssets > 0 ? prevRev / prevAssets : null;

  const canCompareYoY = hasYoY && tms29Aligned;
  const yoyBlockedReason = !hasYoY
    ? 'Önceki yıl aynı çeyrek verisi yok'
    : 'TMS 29 muhasebe baz farkı nedeniyle kıyaslanmadı';

  const criteria: PiotroskiCriterion[] = [
    {
      id: 'f_roa',
      group: 'Kârlılık',
      title: 'Pozitif Aktif Kârlılığı (ROA > 0)',
      passed: currRoa != null ? currRoa > 0 : null,
      detail: currRoa != null ? `Cari ROA: %${currRoa.toFixed(1)}` : 'Aktif veya net kâr verisi eksik'
    },
    {
      id: 'f_cfo',
      group: 'Kârlılık',
      title: 'Pozitif İşletme Nakit Akışı (OCF > 0)',
      passed: currOcf != null ? currOcf > 0 : null,
      detail: currOcf != null ? (currOcf > 0 ? 'İşletme faaliyetlerinden pozitif nakit üretimi' : 'İşletme faaliyetlerinden nakit çıkışı') : 'OCF verisi eksik'
    },
    {
      id: 'f_delta_roa',
      group: 'Kârlılık',
      title: 'Artan Aktif Kârlılığı (ΔROA > 0)',
      passed: canCompareYoY && currRoa != null && prevRoa != null ? currRoa > prevRoa : null,
      detail: !canCompareYoY
        ? yoyBlockedReason
        : (currRoa != null && prevRoa != null ? `%${prevRoa.toFixed(1)} → %${currRoa.toFixed(1)}` : 'Karşılaştırmalı ROA verisi eksik')
    },
    {
      id: 'f_accrual',
      group: 'Kârlılık',
      title: 'Nakit Kalitesi (OCF > Net Kâr)',
      passed: currOcf != null && currNi != null ? (currOcf > 0 && currOcf > currNi) : null,
      detail: currOcf != null && currNi != null
        ? (currOcf <= 0
            ? 'Negatif işletme nakit akışı (çift negatif koruması aktif)'
            : currOcf > currNi
              ? 'Operasyonel nakit akışı muhasebesel net kârı aşıyor'
              : 'Net kârın tamamı henüz işletme nakdine dönüşmemiş')
        : 'OCF veya net kâr verisi eksik'
    },
    {
      id: 'f_delta_lev',
      group: 'Kaldıraç & Likidite',
      title: 'Azalan Borç Kaldıracı (ΔBorç/Aktif ≤ 0)',
      passed: canCompareYoY && currLev != null && prevLev != null ? currLev <= prevLev + 0.05 : null,
      detail: !canCompareYoY
        ? yoyBlockedReason
        : (currLev != null && prevLev != null ? `%${prevLev.toFixed(1)} → %${currLev.toFixed(1)}` : 'Uzun vadeli borç verisi eksik')
    },
    {
      id: 'f_delta_liq',
      group: 'Kaldıraç & Likidite',
      title: 'Artan Likidite (ΔCari Oran > 0)',
      passed: canCompareYoY && currCr != null && prevCr != null ? currCr > prevCr : null,
      detail: !canCompareYoY
        ? yoyBlockedReason
        : (currCr != null && prevCr != null ? `${prevCr.toFixed(2)}x → ${currCr.toFixed(2)}x` : 'Dönen varlık/kısa vadeli borç verisi eksik')
    },
    {
      id: 'f_no_dilution',
      group: 'Kaldıraç & Likidite',
      title: 'Sermaye Seyreltmeme (Ödenmiş Sermaye Sabit)',
      passed: hasYoY && currCapital != null && prevCapital != null && prevCapital > 0
        ? currCapital <= prevCapital * 1.005
        : null,
      detail: !hasYoY
        ? 'Önceki yıl sermaye verisi yok'
        : (currCapital != null && prevCapital != null && prevCapital > 0
            ? (currCapital <= prevCapital * 1.005
                ? 'Yıllık bazda ödenmiş sermaye artışı / seyrelme yok'
                : 'Ödenmiş sermayede artış var (bedelli/bedelsiz kontrolü gerekir)')
            : 'Ödenmiş sermaye verisi eksik')
    },
    {
      id: 'f_delta_gm',
      group: 'Verimlilik',
      title: 'Genişleyen Brüt Kâr Marjı (ΔBrüt Marj > 0)',
      passed: canCompareYoY && currGm != null && prevGm != null ? currGm > prevGm : null,
      detail: !canCompareYoY
        ? yoyBlockedReason
        : (currGm != null && prevGm != null ? `%${prevGm.toFixed(1)} → %${currGm.toFixed(1)}` : 'Brüt kâr veya hasılat verisi eksik')
    },
    {
      id: 'f_delta_at',
      group: 'Verimlilik',
      title: 'Artan Varlık Devir Hızı (ΔHasılat/Aktif > 0)',
      passed: canCompareYoY && currAt != null && prevAt != null ? currAt > prevAt : null,
      detail: !canCompareYoY
        ? yoyBlockedReason
        : (currAt != null && prevAt != null ? `${prevAt.toFixed(2)}x → ${currAt.toFixed(2)}x` : 'Hasılat veya aktif verisi eksik')
    }
  ];

  const evaluated = criteria.filter((c) => c.passed !== null);
  const score = evaluated.filter((c) => c.passed === true).length;
  const maxScore = evaluated.length;

  if (maxScore < 3) {
    return emptyResult('Piotroski F-Skoru için yeterli bilanço kalemi mevcut değil.');
  }

  const ratio = score / maxScore;
  const rating: PiotroskiResult['rating'] =
    ratio >= 0.72 ? 'GÜÇLÜ' : ratio >= 0.44 ? 'DENGELİ' : 'ZAYIF';

  const groupCalc = (g: PiotroskiCriterion['group']) => {
    const items = criteria.filter((c) => c.group === g && c.passed !== null);
    return {
      score: items.filter((c) => c.passed === true).length,
      max: items.length
    };
  };

  return {
    applicable: true,
    score,
    maxScore,
    rating,
    currPeriod: String(curr?.period || ''),
    prevPeriod: prev ? String(prev?.period || '') : null,
    tms29Aligned,
    tms29Note,
    groupScores: {
      profitability: groupCalc('Kârlılık'),
      leverage: groupCalc('Kaldıraç & Likidite'),
      efficiency: groupCalc('Verimlilik')
    },
    criteria
  };
}
