import type { SectorType } from '../sectors.ts';

// ============================================================================
// 1. VERİ OKUMA HATASI & OCR DÜZELTMELERİ (PARSE & VALIDATION)
// ============================================================================

/**
 * Gemini veya API yanıtlarındaki Markdown kod bloklarını (```json ... ```) temizler
 * ve JSON verisini güvenle ayrıştırır. Tarayıcı ve Node.js ortamlarında %100 uyumludur.
 */
export function cleanAndParseJson(text: string): any {
  if (!text) return {};
  let cleaned = String(text).trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  try {
    return JSON.parse(cleaned);
  } catch (err) {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      } catch {}
    }
    const firstBracket = cleaned.indexOf('[');
    const lastBracket = cleaned.lastIndexOf(']');
    if (firstBracket !== -1 && lastBracket !== -1 && lastBracket > firstBracket) {
      try {
        return JSON.parse(cleaned.slice(firstBracket, lastBracket + 1));
      } catch {}
    }
    throw err;
  }
}

/**
 * Bilançolardaki eksi bakiyeleri (parantez içi, sonda tireli, unicode minus vb.),
 * binlik ve ondalık ayraçlarını Türk muhasebe standartlarına ve uluslararası formata göre
 * sıfır hata ile parse eder.
 */
export function parseFinancialNumber(raw: any, options?: { isPercentage?: boolean }): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return isNaN(raw) || !isFinite(raw) ? null : raw;
  }

  const str = String(raw).trim();
  if (
    !str ||
    /^[-—–\s]+$/.test(str) ||
    /^(?:n\/a|null|nil)$/i.test(str)
  ) {
    return null;
  }

  if (/^[+-]?\d+(?:[.,]\d+)?e[+-]?\d+$/i.test(str)) {
    const sciVal = parseFloat(str.replace(',', '.'));
    if (isNaN(sciVal) || !isFinite(sciVal)) return null;
    return sciVal === 0 ? 0 : sciVal;
  }

  const hasParenthesis = /\([^(]*\d+[^(]*\)/.test(str);
  const hasTrailingMinus = /\d[%]?\s*[-−–—]/i.test(str) || /[-−–—]\s*$/i.test(str);
  const hasLeadingMinus = /(?:^|[$₺€£¥\s]|TL|TRY|USD|EUR|GBP|CHF|JPY)\s*[-−–—]\s*\d/i.test(str) || /^[-−–—]/.test(str);

  const isNegative = hasParenthesis || hasTrailingMinus || hasLeadingMinus;

  let cleaned = str
    .replace(/\u00A0/g, ' ')
    .replace(/[()−–—]/g, '')
    .replace(/[%₺$€£¥]/g, '')
    .replace(/\b(?:TL|TRY|USD|EUR|GBP|CHF|JPY|Bin|Milyon|Mn)\b/gi, '')
    .replace(/\s+/g, '')
    .replace(/-/g, '')
    .trim();

  if (!cleaned) return null;

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (hasComma && hasDot) {
    const lastComma = cleaned.lastIndexOf(',');
    const lastDot = cleaned.lastIndexOf('.');
    if (lastComma > lastDot) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    const commaCount = (cleaned.match(/,/g) || []).length;
    if (commaCount > 1) {
      cleaned = cleaned.replace(/,/g, '');
    } else {
      cleaned = cleaned.replace(',', '.');
    }
  } else if (hasDot) {
    const dotCount = (cleaned.match(/\./g) || []).length;
    if (dotCount > 1) {
      cleaned = cleaned.replace(/\./g, '');
    } else {
      const parts = cleaned.split('.');
      if (!options?.isPercentage && parts[1] && parts[1].length === 3 && parseInt(parts[0], 10) > 0) {
        cleaned = cleaned.replace('.', '');
      }
    }
  }

  const parsed = parseFloat(cleaned);
  if (isNaN(parsed) || !isFinite(parsed)) return null;

  if (parsed === 0) return 0;
  return isNegative ? -Math.abs(parsed) : parsed;
}

/**
 * Yüzdelik değişim/oran değerlerini Türkçe işaret kuralına uygun biçimlendirir (`-%12.5`, `+%15.0`, `%25.0`).
 * Asla `+-%` veya `%-` üretmez.
 */
export function formatSignedPct(
  val: number | null | undefined,
  decimals = 1,
  includePlus = false
): string {
  if (val === null || val === undefined || typeof val !== 'number' || !Number.isFinite(val)) {
    return 'Veri Yok';
  }
  const roundedZero = Math.abs(val) < Math.pow(10, -(decimals + 1)) ? 0 : val;
  if (roundedZero < 0) {
    return `-%${Math.abs(roundedZero).toFixed(decimals)}`;
  }
  if (roundedZero > 0) {
    return `${includePlus ? '+' : ''}%${roundedZero.toFixed(decimals)}`;
  }
  return `%${(0).toFixed(decimals)}`;
}

/**
 * Yüzde ifadesine son basamağın Türkçe okunuşuna ve ünlü uyumuna göre ek getirir:
 * örn. 706.7 -> "%706.7'si", 822.8 -> "%822.8'i", 50 -> "%50'si", 60 -> "%60'ı", 100 -> "%100'ü".
 */
export function withTurkishPctSuffix(
  val: number | null | undefined,
  caseType: 'poss' | 'acc' | 'dat' = 'poss',
  decimals = 1
): string {
  if (val === null || val === undefined || typeof val !== 'number' || !Number.isFinite(val)) {
    return 'Veri Yok';
  }
  const rawPct = formatSignedPct(val, decimals, false);
  const displayPct = decimals > 0 ? rawPct.replace(/\.0+$/, '') : rawPct;
  const numericPart = displayPct.replace(/^[-+%]+/, '');

  let possSuffix = "'i";
  if (numericPart.includes('.')) {
    const lastDigit = numericPart.charAt(numericPart.length - 1);
    const digitPossMap: Record<string, string> = {
      '0': "'ı",
      '1': "'i",
      '2': "'si",
      '3': "'ü",
      '4': "'ü",
      '5': "'i",
      '6': "'sı",
      '7': "'si",
      '8': "'i",
      '9': "'u",
    };
    possSuffix = digitPossMap[lastDigit] ?? "'i";
  } else {
    const intNum = Math.abs(parseInt(numericPart, 10) || 0);
    const ones = intNum % 10;
    const tens = Math.floor((intNum % 100) / 10) * 10;
    const hundreds = Math.floor((intNum % 1000) / 100) * 100;
    if (ones !== 0) {
      const onesMap: Record<number, string> = {
        1: "'i", 2: "'si", 3: "'ü", 4: "'ü", 5: "'i", 6: "'sı", 7: "'si", 8: "'i", 9: "'u",
      };
      possSuffix = onesMap[ones] ?? "'i";
    } else if (tens !== 0) {
      const tensMap: Record<number, string> = {
        10: "'u", 20: "'si", 30: "'u", 40: "'ı", 50: "'si", 60: "'ı", 70: "'i", 80: "'i", 90: "'ı",
      };
      possSuffix = tensMap[tens] ?? "'i";
    } else if (hundreds !== 0) {
      possSuffix = "'ü";
    } else if (intNum >= 1000 && intNum % 1000 === 0) {
      possSuffix = "'i";
    } else {
      possSuffix = "'ı";
    }
  }

  if (caseType === 'poss') {
    return `${displayPct}${possSuffix}`;
  }
  const frontVowel = possSuffix.includes('i') || possSuffix.includes('ü');
  if (caseType === 'acc') {
    const accEnd = possSuffix.includes('ü') ? 'nü' : possSuffix.includes('u') ? 'nu' : (frontVowel ? 'ni' : 'nı');
    return `${displayPct}${possSuffix}${accEnd}`;
  }
  const datEnd = frontVowel ? 'ne' : 'na';
  return `${displayPct}${possSuffix}${datEnd}`;
}

/**
 * Parasal büyüklükleri para birimi ve büyüklük ölçeğine göre biçimlendirir;
 * asla küçük tutarlarda `0.00 Milyar TL` üretmez ve `-` işaretini öne alır.
 */
export function formatCompactAmount(
  val: number | null | undefined,
  currency = 'TRY',
  style: 'short' | 'long' = 'long'
): string {
  if (val === null || val === undefined || typeof val !== 'number' || !Number.isFinite(val)) {
    return 'Veri Yok';
  }
  const cleanCurRaw = String(currency || 'TRY').replace(/^(?:tam|bin|birim)\s+/i, '').trim().toUpperCase();
  const curLabel = (!cleanCurRaw || cleanCurRaw === 'TRY' || cleanCurRaw === 'TL' || cleanCurRaw === 'TAM' || cleanCurRaw === 'BIN') ? 'TL' : cleanCurRaw;
  const sign = val < 0 ? '-' : '';
  const abs = Math.abs(val);
  if (abs >= 1e9) {
    return `${sign}${(abs / 1e9).toFixed(2)} ${style === 'long' ? 'Milyar' : 'Mr'} ${curLabel}`;
  }
  if (abs >= 1e6) {
    return `${sign}${(abs / 1e6).toFixed(1)} ${style === 'long' ? 'Milyon' : 'Mn'} ${curLabel}`;
  }
  if (abs >= 1e3) {
    return `${sign}${(abs / 1e3).toFixed(0)} Bin ${curLabel}`;
  }
  return `${sign}${abs.toFixed(0)} ${curLabel}`;
}

// ============================================================================
// 2. MATEMATİKSEL & FİNANSAL MODEL DÜZELTMELERİ (SAFE-CALCULATION & TMS 29)
// ============================================================================

export function safeDivide(
  numerator: number | null | undefined,
  denominator: number | null | undefined,
  fallback: number | null = null
): number | null {
  if (numerator === null || numerator === undefined || isNaN(numerator) || !isFinite(numerator)) return fallback;
  if (denominator === null || denominator === undefined || isNaN(denominator) || !isFinite(denominator)) return fallback;
  if (Math.abs(denominator) < 1e-9) return fallback;
  const result = numerator / denominator;
  return isNaN(result) || !isFinite(result) ? fallback : result;
}

export function safeGrowthRate(
  current: number | null | undefined,
  previous: number | null | undefined
): number | null {
  if (current === null || current === undefined || isNaN(current) || !isFinite(current)) return null;
  if (previous === null || previous === undefined || isNaN(previous) || !isFinite(previous)) return null;
  if (Math.abs(previous) < 1e-9) {
    if (current > 0) return 100.0;
    if (current < 0) return -100.0;
    return 0.0;
  }
  const growth = ((current - previous) / Math.abs(previous)) * 100;
  return isFinite(growth) ? Number(growth.toFixed(1)) : null;
}

export function safeMargin(
  numerator: number | null | undefined,
  revenue: number | null | undefined
): number | null {
  if (numerator === null || numerator === undefined || revenue === null || revenue === undefined) return null;
  if (isNaN(numerator) || !isFinite(numerator) || isNaN(revenue) || !isFinite(revenue)) return null;
  if (revenue <= 1e-9) return null;
  const margin = (numerator / revenue) * 100;
  if (!isFinite(margin) || Math.abs(margin) > 200) return null;
  return Number(margin.toFixed(1));
}

export function safeRoe(
  netIncome: number | null | undefined,
  equity: number | null | undefined,
  annualizationFactor = 1.0
): { roe: number | null; warning?: string; isInsolvent: boolean } {
  if (netIncome === null || netIncome === undefined || equity === null || equity === undefined) {
    return { roe: null, isInsolvent: false };
  }
  if (isNaN(netIncome) || !isFinite(netIncome) || isNaN(equity) || !isFinite(equity)) {
    return { roe: null, isInsolvent: false };
  }
  if (equity <= 0) {
    return {
      roe: null,
      warning: 'Negatif Özkaynak / Borca Batıklık Riski (TTK 376): Özsermaye negatiftir, klasik ROE hesaplanamaz.',
      isInsolvent: true,
    };
  }
  const annualizedProfit = netIncome * annualizationFactor;
  const roe = Number(((annualizedProfit / equity) * 100).toFixed(2));
  return { roe: isFinite(roe) ? roe : null, isInsolvent: false };
}

export function homogenizeTms29Series(
  history: any[],
  sector?: SectorType
): {
  homogenizedHistory: any[];
  hasTms29Adjustment: boolean;
  tms29TransitionPeriod?: string;
  tms29Warnings: string[];
} {
  if (!Array.isArray(history) || history.length === 0) {
    return { homogenizedHistory: [], hasTms29Adjustment: false, tms29Warnings: [] };
  }

  const sorted = [...history].sort((a, b) => parsePeriodSortKey(a?.period) - parsePeriodSortKey(b?.period));

  const isFinancialSector = sector === 'BANKING' || sector === 'INSURANCE' || sector === 'FINANCIAL_SERVICES';
  const warnings: string[] = [];
  let hasTms29 = false;
  let transitionPeriod: string | undefined = undefined;

  const enriched = sorted.map((item) => {
    const copy = { ...item };
    const periodStr = String(copy.period || '');
    const yrMatch = periodStr.match(/(20\d{2})/);
    const yr = yrMatch ? parseInt(yrMatch[1], 10) : 2024;

    const itemTicker = String(copy.ticker || '').toUpperCase();
    const isFxFunctional = ['THYAO', 'PGSUS', 'TAVHL', 'CLEBI', 'DOCO', 'ENKAI'].includes(itemTicker);
    if (copy.is_tms29 === undefined || isFxFunctional) {
      if (isFinancialSector || isFxFunctional) {
        copy.is_tms29 = false;
      } else {
        copy.is_tms29 = yr >= 2024 || (yr === 2023 && (periodStr.includes('12') || periodStr.includes('Q4')));
      }
    }

    if (copy.is_tms29) {
      hasTms29 = true;
      if (!transitionPeriod) transitionPeriod = copy.period;
    }

    return copy;
  });

  for (let i = 1; i < enriched.length; i++) {
    const prev = enriched[i - 1];
    const curr = enriched[i];
    if (!prev.is_tms29 && curr.is_tms29) {
      warnings.push(
        `TMS 29 Homojenizasyon Uyarısı: ${prev.period} (Nominal TFRS) ile ${curr.period} (TMS 29 Düzeltmeli) verileri karşılaştırılırken reel baz etkisi bulunmaktadır. Büyüme oranları enflasyon arındırmasını yansıtır.`
      );
    }
  }

  return {
    homogenizedHistory: enriched,
    hasTms29Adjustment: hasTms29,
    tms29TransitionPeriod: transitionPeriod,
    tms29Warnings: warnings,
  };
}

export function parsePeriodSortKey(period: string | number): number {
  if (!period) return 0;
  const str = String(period).trim();
  const yrMatch = str.match(/(20\d{2})/);
  if (!yrMatch) return 0;
  const year = parseInt(yrMatch[1], 10);

  if (/(?:q1\b|1\.ç|1ç|\b0?3[\/\-]|[\/\-]0?3\b|3a\b)/i.test(str)) return year * 100 + 3;
  if (/(?:q2\b|2\.ç|2ç|\b0?6[\/\-]|[\/\-]0?6\b|6a\b)/i.test(str)) return year * 100 + 6;
  if (/(?:q3\b|3\.ç|3ç|\b0?9[\/\-]|[\/\-]0?9\b|9a\b)/i.test(str)) return year * 100 + 9;
  if (/(?:q4\b|4\.ç|4ç|\b12[\/\-]|[\/\-]12\b|12a\b)/i.test(str)) return year * 100 + 12;

  return year * 100 + 12;
}

export function getLatestReportsPerTicker<T extends { ticker?: string; period?: string; extractedData?: any; updatedAt?: string; createdAt?: string }>(reports: T[]): T[] {
  if (!Array.isArray(reports) || reports.length === 0) return [];
  const map = new Map<string, T>();

  const sorted = [...reports].sort((a, b) => {
    const pA = parsePeriodSortKey(a?.period || a?.extractedData?.reporting_period);
    const pB = parsePeriodSortKey(b?.period || b?.extractedData?.reporting_period);
    if (pB !== pA) return pB - pA;

    const tA = Date.parse(a?.extractedData?.saved_at || a?.updatedAt || a?.createdAt || '') || 0;
    const tB = Date.parse(b?.extractedData?.saved_at || b?.updatedAt || b?.createdAt || '') || 0;
    return tB - tA;
  });

  for (const rep of sorted) {
    const sym = (rep.ticker || '').trim().toUpperCase();
    if (sym && !map.has(sym)) {
      map.set(sym, rep);
    }
  }

  return Array.from(map.values());
}

export function getAnnualizationFactor(period: string | number): number {
  if (!period) return 1.0;
  const str = String(period).toLowerCase().trim();
  if (/(?:q1\b|1\.ç|1ç|\b0?3[\/\-]|[\/\-]0?3\b|3a\b)/i.test(str)) return 4.0;
  if (/(?:q2\b|2\.ç|2ç|\b0?6[\/\-]|[\/\-]0?6\b|6a\b)/i.test(str)) return 2.0;
  if (/(?:q3\b|3\.ç|3ç|\b0?9[\/\-]|[\/\-]0?9\b|9a\b)/i.test(str)) return 12.0 / 9.0;
  return 1.0;
}

export function normalizePeriodName(period: string | number): string {
  if (!period) return '';
  const str = String(period).trim();
  const yrMatch = str.match(/(20\d{2})/);
  if (!yrMatch) return str;
  const year = yrMatch[1];
  if (/(?:q1\b|1\.ç|1ç|\b0?3[\/\-]|[\/\-]0?3\b|3a\b)/i.test(str)) return `${year}/03`;
  if (/(?:q2\b|2\.ç|2ç|\b0?6[\/\-]|[\/\-]0?6\b|6a\b)/i.test(str)) return `${year}/06`;
  if (/(?:q3\b|3\.ç|3ç|\b0?9[\/\-]|[\/\-]0?9\b|9a\b)/i.test(str)) return `${year}/09`;
  if (/(?:q4\b|4\.ç|4ç|\b12[\/\-]|[\/\-]12\b|12a\b)/i.test(str)) return `${year}`;
  return `${year}`;
}

export function computeTtmMetricFromHistory(history: any[], targetItem: any, field: string): number | null {
  if (!targetItem) return null;
  const rawVal = parseFinancialNumber(targetItem[field]);
  if (rawVal === null) return null;

  const pKey = parsePeriodSortKey(targetItem.period);
  const yr = Math.floor(pKey / 100);
  const m = pKey % 100;

  if (m === 12 || m === 0) {
    return rawVal;
  }

  if (yr > 2000 && Array.isArray(history) && history.length > 2) {
    const prevYearEnd = history.find((d: any) => parsePeriodSortKey(d?.period) === (yr - 1) * 100 + 12);
    const prevYearMatch = history.find((d: any) => parsePeriodSortKey(d?.period) === (yr - 1) * 100 + m);

    const vEnd = parseFinancialNumber(prevYearEnd?.[field]);
    const vMatch = parseFinancialNumber(prevYearMatch?.[field]);

    if (vEnd !== null && vMatch !== null) {
      return rawVal + vEnd - vMatch;
    }
  }

  const factor = getAnnualizationFactor(targetItem.period);
  return rawVal * factor;
}

export function computeTtmEbitdaFromHistory(history: any[], targetItem: any): number | null {
  return computeTtmMetricFromHistory(history, targetItem, 'ebitda');
}
