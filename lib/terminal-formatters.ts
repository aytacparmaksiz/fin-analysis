import { computeFinancialChange, type FinancialMetricSemantics } from './ratio-engine.ts';
import { parseNumericScore } from './report-resolver.ts';
import { syncReportTextWithValuation, parsePeriodSortKey } from './valuation.ts';

export interface ChangeResult {
  value: number;
  text: string;
  isPositive: boolean;
  isNegative: boolean;
  isZero: boolean;
  isPoint?: boolean;
  color?: 'emerald' | 'rose' | 'slate';
  isStatusText?: boolean;
}

export interface ParsedVerdictNarrative {
  thesis: string;
  catalysts: string;
  risks: string;
  isStructured: boolean;
}

export function formatAmount(
  val: number | null | undefined,
  unitMode: 'bin' | 'milyon' | 'tam' = 'bin',
  isRatioOrPercent = false,
  prefix = '',
  suffix = '',
  currency = 'TRY'
): string {
  if (val === null || val === undefined || isNaN(val)) return '—';

  if (isRatioOrPercent) {
    const formatted = val.toLocaleString('tr-TR', { maximumFractionDigits: 2 });
    return `${prefix}${formatted}${suffix}`;
  }

  const normCurrency = (currency || '').trim().toLowerCase();
  let isRawInThousands = false;

  if (Math.abs(val) >= 1_000_000_000) {
    isRawInThousands = false;
  } else if (normCurrency.includes('bin') || normCurrency.includes('thousand')) {
    isRawInThousands = true;
  } else if (normCurrency.includes('milyon') || normCurrency.includes('million')) {
    isRawInThousands = false;
  } else if (normCurrency === 'tl' || normCurrency === 'try' || normCurrency.includes('tam')) {
    isRawInThousands = false;
  } else if (!currency) {
    isRawInThousands = false;
  }

  if (unitMode === 'bin') {
    const finalVal = isRawInThousands ? Math.round(val) : Math.round(val / 1000);
    return `${prefix}${finalVal.toLocaleString('tr-TR')}${suffix}`;
  } else if (unitMode === 'milyon') {
    const finalVal = isRawInThousands ? Number((val / 1000).toFixed(1)) : Number((val / 1000000).toFixed(1));
    return `${prefix}${finalVal.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} Mn${suffix}`;
  } else {
    const finalVal = isRawInThousands ? Math.round(val * 1000) : Math.round(val);
    return `${prefix}${finalVal.toLocaleString('tr-TR')}${suffix}`;
  }
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export function calculateYoYChange(
  current: number | null | undefined,
  previous: number | null | undefined,
  isMargin = false,
  semantics?: FinancialMetricSemantics
): ChangeResult | null {
  if (current === null || current === undefined || isNaN(current)) return null;
  if (previous === null || previous === undefined || isNaN(previous)) return null;

  const resolvedSemantics: FinancialMetricSemantics = semantics ?? (isMargin ? 'MARGIN' : 'PROFIT');
  const res = computeFinancialChange(current, previous, resolvedSemantics, isMargin);

  return {
    value: res.percentChange ?? 0,
    text: res.formattedLabel,
    isPositive: res.badgeColor === 'green',
    isNegative: res.badgeColor === 'red',
    isZero: res.badgeColor === 'neutral',
    isPoint: isMargin,
    color: res.badgeColor === 'green' ? 'emerald' : (res.badgeColor === 'red' ? 'rose' : 'slate'),
    isStatusText: res.isTextStatus
  };
}

export function formatFinancialScale(
  val: number | null | undefined,
  currency: string = 'Bin TRY',
  isAxis = false,
  isPct = false
): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  if (isPct) return `%${val.toLocaleString('tr-TR', { maximumFractionDigits: 1 })}`;

  const norm = (currency || '').trim().toLowerCase();
  let nominalTL = val;

  if (norm.includes('bin') || norm.includes('thousand')) {
    nominalTL = val * 1000;
  } else if (norm.includes('milyon') || norm.includes('million')) {
    nominalTL = val * 1_000_000;
  } else if (norm === 'tl' || norm === 'try' || norm.includes('tam')) {
    nominalTL = val;
  } else {
    nominalTL = Math.abs(val) < 10_000_000_000 ? val * 1000 : val;
  }

  const abs = Math.abs(nominalTL);

  if (abs >= 1_000_000_000) {
    const mr = nominalTL / 1_000_000_000;
    return isAxis
      ? `${mr.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} Mr`
      : `${mr.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} Mr TL`;
  }
  if (abs >= 1_000_000) {
    const mn = nominalTL / 1_000_000;
    return isAxis
      ? `${mn.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} Mn`
      : `${mn.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} Mn TL`;
  }
  if (abs >= 1_000) {
    const bin = nominalTL / 1_000;
    return isAxis
      ? `${bin.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} Bin`
      : `${bin.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} Bin TL`;
  }

  return isAxis ? `${nominalTL.toLocaleString('tr-TR')}` : `${nominalTL.toLocaleString('tr-TR')} TL`;
}

export const chartYAxisFormatter = (v: number) => formatFinancialScale(v, 'Bin TRY', true, false);

export function formatChartMetric(val: number | null | undefined, isPct = false, currency = 'Bin TRY'): string {
  return formatFinancialScale(val, currency, false, isPct);
}

export const CUMULATIVE_FIELDS = [
  'revenue', 'gross_profit', 'operating_income', 'operating_profit', 'ebitda', 'net_income',
  'gross_written_premiums', 'written_premiums', 'earned_premiums', 'technical_balance', 'technical_profit', 'investment_income',
  'net_monetary_position', 'operating_cash_flow', 'free_cash_flow', 'capex'
];

export function parseYearAndQuarter(p: string): { year: number; q: number } | null {
  const yrMatch = String(p || '').match(/(20\d{2})/);
  if (!yrMatch) return null;
  const year = parseInt(yrMatch[1], 10);
  let q = 0;
  if (/(?:q1|1\.ç|1ç|\/0?3\b|3a\b)/i.test(p)) q = 1;
  else if (/(?:q2|2\.ç|2ç|\/0?6\b|6a\b)/i.test(p)) q = 2;
  else if (/(?:q3|3\.ç|3ç|\/0?9\b|9a\b)/i.test(p)) q = 3;
  else if (/(?:q4|4\.ç|4ç|\/12\b|12a\b)/i.test(p)) q = 4;
  else if (/^\s*20\d{2}\s*$/.test(p)) q = 4;
  return { year, q };
}

export function computeIncrementalQuarterlyData(rawData: any[], parseSortKey: (p: string | number) => number = parsePeriodSortKey): any[] {
  if (!rawData || rawData.length === 0) return rawData;
  const sorted = [...rawData].sort((a, b) => parseSortKey(a.period) - parseSortKey(b.period));

  return sorted.map((item) => {
    const period = item.period || '';
    const info = parseYearAndQuarter(period);
    if (!info) return { ...item };

    const priorInYear = sorted
      .filter(d => {
        const dInfo = parseYearAndQuarter(d.period);
        return dInfo && dInfo.year === info.year && dInfo.q < info.q;
      })
      .sort((a, b) => (parseYearAndQuarter(b.period)?.q || 0) - (parseYearAndQuarter(a.period)?.q || 0));

    const prevItem = priorInYear[0];

    if (!prevItem) {
      if (info.q <= 1) {
        return { ...item };
      }
      if (info.q === 2) {
        const result: any = { ...item, _isAnnualScaled: true, _rawCumulative: { ...item } };
        for (const field of CUMULATIVE_FIELDS) {
          if (typeof item[field] === 'number') result[field] = Math.round(item[field] / 2);
        }
        return result;
      }
      if (info.q === 3) {
        const result: any = { ...item, _isAnnualScaled: true, _rawCumulative: { ...item } };
        for (const field of CUMULATIVE_FIELDS) {
          if (typeof item[field] === 'number') result[field] = Math.round(item[field] / 3);
        }
        return result;
      }
      if (info.q === 4 || info.q === 0) {
        const result: any = { ...item, _isAnnualScaled: true, _rawCumulative: { ...item } };
        for (const field of CUMULATIVE_FIELDS) {
          if (typeof item[field] === 'number') result[field] = Math.round(item[field] / 4);
        }
        return result;
      }
      return { ...item };
    }

    const prevInfo = parseYearAndQuarter(prevItem.period);
    const quarterSpan = Math.max(1, (prevInfo ? info.q - prevInfo.q : 1));

    const result: any = { ...item, _rawCumulative: { ...item } };
    for (const field of CUMULATIVE_FIELDS) {
      if (item[field] != null && prevItem[field] != null) {
        const diff = item[field] - prevItem[field];
        const normDiff = quarterSpan > 1 ? Math.round(diff / quarterSpan) : diff;

        if ((field === 'revenue' || field === 'gross_written_premiums') && normDiff <= 0) {
          result[field] = Math.max(0, Math.round(item[field] / Math.max(1, info.q)));
        } else {
          result[field] = normDiff;
        }
      }
    }
    return result;
  });
}

export function computeTtmChartData(quarterlyData: any[], _rawData?: any[]): any[] {
  if (!quarterlyData || quarterlyData.length === 0) return quarterlyData;

  const hasSubYearQuarters = quarterlyData.some(d => {
    const info = parseYearAndQuarter(d.period);
    return info && info.q >= 1 && info.q <= 3;
  });
  if (!hasSubYearQuarters) {
    return quarterlyData.map(d => (d._isAnnualScaled && d._rawCumulative ? { ...d, ...d._rawCumulative } : d));
  }

  return quarterlyData.map((item, idx) => {
    if (item._isAnnualScaled && item._rawCumulative) {
      const res: any = { ...item };
      for (const field of CUMULATIVE_FIELDS) {
        if (item._rawCumulative[field] != null) {
          res[field] = item._rawCumulative[field];
        }
      }
      return res;
    }

    const result: any = { ...item };
    const sliceStart = Math.max(0, idx - 3);
    const window = quarterlyData.slice(sliceStart, idx + 1);

    for (const field of CUMULATIVE_FIELDS) {
      if (item[field] != null) {
        let sum = 0;
        let valid = 0;
        for (const w of window) {
          if (w[field] != null && !isNaN(w[field])) {
            sum += w[field];
            valid++;
          }
        }
        if (valid === 4) {
          result[field] = sum;
        } else if (valid > 0) {
          result[field] = Math.round((sum / valid) * 4);
        }
      }
    }
    return result;
  });
}

export function exportTableToCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][], onError?: (msg: string) => void): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  try {
    const safeFilename = (filename || 'Rapor').replace(/[/\\?%*:|"<>]/g, '_').trim();
    const csvContent = '\uFEFF' + [
      (headers || []).map(h => {
        const str = String(h ?? '').replace(/"/g, '""');
        return str.includes(';') || str.includes('\n') || str.includes('\r') || str.includes('"') ? `"${str}"` : str;
      }).join(';'),
      ...(rows || []).map(r => (r || []).map(cell => {
        if (cell === null || cell === undefined) return '';
        const str = String(cell).replace(/"/g, '""');
        return str.includes(';') || str.includes('\n') || str.includes('\r') || str.includes('"') ? `"${str}"` : str;
      }).join(';'))
    ].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `${safeFilename}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  } catch (e) {
    console.error('CSV dışa aktarım hatası:', e);
    onError?.('CSV dışa aktarımında hata oluştu.');
  }
}

export function parseVerdictNarrative(rawBody: string): ParsedVerdictNarrative {
  if (!rawBody) {
    return { thesis: '', catalysts: '', risks: '', isStructured: false };
  }

  let cleaned = rawBody.replace(/\*\*(Yatırım\s+Tezi|Temel\s+Yatırım\s+Tezi|Gerekçe|Kilit\s+Katalizörler|Katalizörler|Riskler\s*(?:&|ve)\s*Emniyet\s*Marjı|Riskler\s*ve\s*Belirsizlikler|Temel\s*Riskler)\s*:\*\*/gi, '$1:');
  cleaned = cleaned.replace(/\[\s*([^\]]+?)\s*\]/g, '$1').trim();

  const thesisMatch = cleaned.match(/(?:Yatırım\s+Tezi|Temel\s+Yatırım\s+Tezi|Gerekçe)\s*:\s*([\s\S]*?)(?=(?:Kilit\s+Katalizörler|Katalizörler|Riskler\s*(?:&|ve)\s*Emniyet\s*Marjı|Riskler\s*ve\s*Belirsizlikler|Temel\s*Riskler|$))/i);
  const catalystMatch = cleaned.match(/(?:Kilit\s+Katalizörler|Katalizörler)\s*:\s*([\s\S]*?)(?=(?:Riskler\s*(?:&|ve)\s*Emniyet\s*Marjı|Riskler\s*ve\s*Belirsizlikler|Temel\s*Riskler|$))/i);
  const riskMatch = cleaned.match(/(?:Riskler\s*(?:&|ve)\s*Emniyet\s*Marjı|Riskler\s*ve\s*Belirsizlikler|Temel\s*Riskler)\s*:\s*([\s\S]*?)$/i);

  let thesis = (thesisMatch ? thesisMatch[1] : (!catalystMatch && !riskMatch ? cleaned : '')).trim();
  let catalysts = (catalystMatch ? catalystMatch[1] : '').trim();
  let risks = (riskMatch ? riskMatch[1] : '').trim();

  thesis = thesis.replace(/^(?:Yatırım\s+Tezi|Temel\s+Yatırım\s+Tezi|Gerekçe)\s*[:=-|]\s*/i, '').trim();
  thesis = thesis.replace(/^[:=| \t]+/, '').trim();
  if (thesis.replace(/[^a-zA-ZçğıöşüÇĞİÖŞÜ]/g, '').length < 8) {
    thesis = '';
  }

  catalysts = catalysts.replace(/^(?:Kilit\s+Katalizörler|Katalizörler)\s*[:=-|]\s*/i, '').trim();
  catalysts = catalysts.replace(/^[:=| \t]+/, '').trim();
  if (catalysts.replace(/[^a-zA-ZçğıöşüÇĞİÖŞÜ]/g, '').length < 8) {
    catalysts = '';
  }

  risks = risks.replace(/^(?:Riskler\s*(?:&|ve)\s*Emniyet\s*Marjı|Temel\s*Riskler)\s*[:=-|]\s*/i, '').trim();
  risks = risks.replace(/^[:=| \t]+/, '').trim();
  if (risks.replace(/[^a-zA-ZçğıöşüÇĞİÖŞÜ]/g, '').length < 8) {
    risks = '';
  }

  const isStructured = Boolean((thesisMatch && catalystMatch) || (thesisMatch && riskMatch) || (catalystMatch && riskMatch));

  return { thesis, catalysts, risks, isStructured };
}

export function preprocessReportMarkdown(text: string, valuation?: any): string {
  if (!text) return '';

  let cleaned = text;

  if (valuation) {
    cleaned = syncReportTextWithValuation(cleaned, valuation);
  }

  cleaned = cleaned.replace(/🚨\s*\[KIRMIZI BAYRAK\]\s*ve\s*Yatırım Tezi\s*\(Storytelling\)/gi, '## I. YÖNETİCİ ÖZETİ VE YATIRIM TEZİ');
  cleaned = cleaned.replace(/🚨\s*\[KIRMIZI BAYRAK\]\s*ve\s*Yatırım Tezi/gi, '## I. YÖNETİCİ ÖZETİ VE YATIRIM TEZİ');
  cleaned = cleaned.replace(/\[KIRMIZI BAYRAK\]/gi, 'Kritik Tespit:');
  cleaned = cleaned.replace(/\(\s*Storytelling\s*\)/gi, '');
  cleaned = cleaned.replace(/\bStorytelling\b/gi, 'Temel Yatırım Tezi');
  cleaned = cleaned.replace(/(?:^|\n)\s*(?:Temel\s+Yatırım\s+Tezi|Yatırım\s+Tezi)\s*[:=-]?\s*\n\s*\|[ \t]*(?:\n|$)/gi, '\n');
  cleaned = cleaned.replace(/^\s*\|\s*$/gm, '');
  cleaned = cleaned.replace(/\(\s*Filme Bakış\s*:?\s*[^)]*\)/gi, '(Çok Yıllı Dönemsel Eğilim)');
  cleaned = cleaned.replace(/\bbancassurance\b/gi, 'banka sigortacılığı');
  cleaned = cleaned.replace(/\bVAFÖK\b/g, 'FAVÖK');
  cleaned = cleaned.replace(/iskont[\u10DD\u043E\u03BF]/gi, 'iskonto');
  cleaned = cleaned.replace(/[\u10DD]/g, 'o');

  cleaned = cleaned.replace(/^(?:###|\#)\s*(I{1,3}|IV|V|VI{1,3}|IX|X)[\.\:\s\-]+(.*)$/gim, '## $1. $2');

  cleaned = cleaned.replace(/\\\\\[([\s\S]*?)\\\\\]/g, (_m, g1) => `\n\n$$\n${g1.trim()}\n$$\n\n`);
  cleaned = cleaned.replace(/\\\[([\s\S]*?)\\\]/g, (_m, g1) => `\n\n$$\n${g1.trim()}\n$$\n\n`);

  cleaned = cleaned.replace(/(?:^|\n)\s*(?:[-*]\s*)?(?:->\s*|>\s*)?\$\s*(?=\r?\n|$)/g, () => '\n$$');

  cleaned = cleaned.replace(/(?:->\s*|>\s*)?\$(?!\$)\s*([^\n$]*\\[a-zA-Z]+[^\n$]*?)\s*\$/g, (_m, g1) => {
    return `\n\n$$\n${g1.trim()}\n$$\n\n`;
  });

  cleaned = cleaned.replace(/\$\$([\s\S]*?)\$\$/g, (_match: string, inner: string) => {
    const cleanedInner = inner
      .split('\n')
      .map((line: string) => line.trim())
      .filter((line: string) => line.length > 0)
      .join('\n');
    return `\n\n$$\n${cleanedInner}\n$$\n\n`;
  });

  cleaned = cleaned.replace(/\\\((\s*\\text\{.*?\}\s*)\\\)/g, (_m, g1) => `\n\n$$${g1}$$\n\n`);
  cleaned = cleaned.replace(/\\\((\s*\\frac\{.*?\}\{.*?\}\s*)\\\)/g, (_m, g1) => `\n\n$$${g1}$$\n\n`);
  cleaned = cleaned.replace(/\\\((.*?)\\\)/g, '$1');

  cleaned = cleaned.replace(/\n{3,}\$\$/g, () => '\n\n$$');
  cleaned = cleaned.replace(/\$\$\n{3,}/g, () => '$$\n\n');

  const sectionViIdx = cleaned.search(/(?:##\s*(?:VI\b|6\b|Vİ\b)|###\s*(?:VI\b|6\b|Vİ\b)|##\s*Nihai\s+Değerleme)/i);
  if (sectionViIdx !== -1) {
    const beforeSectionVi = cleaned.slice(0, sectionViIdx);
    const afterSectionVi = cleaned.slice(sectionViIdx);
    const sanitizedBefore = beforeSectionVi.replace(
      /(?:^|\n)\s*(?:#{1,4}\s*)?(?:\*{1,2})?(?:Analist\s+Karar[ıi]|Nihai\s+Karar)(?:\*{1,2})?\s*[:=-]?\s*/gi,
      '\n> **Ön Değerlendirme:** '
    );
    cleaned = sanitizedBefore + afterSectionVi;
  }

  const verdictHeadingRegex = /(?:^|\n)\s*(?:#{1,4}\s*)?(?:\*{1,2})?Analist\s+Karar[ıi](?:\*{1,2})?\s*[:=-]/gi;
  const verdictMatches = Array.from(cleaned.matchAll(verdictHeadingRegex));
  if (verdictMatches.length > 1) {
    let seen = 0;
    cleaned = cleaned.replace(verdictHeadingRegex, (match) => {
      seen++;
      if (seen < verdictMatches.length) {
        return '\n> **Ön Değerlendirme:**';
      }
      return match;
    });
  }

  cleaned = cleaned.replace(
    /((?:^|\n)\s*(?:#{1,4}\s*)?(?:\*{1,2})?Analist\s+Karar[ıi](?:\*{1,2})?\s*[:=-][^\n]*)\n{2,}((?:\*{1,2})?Yatırım\s+Tezi)/gi,
    '$1\n$2'
  );
  cleaned = cleaned.replace(
    /((?:\*{1,2})?Yatırım\s+Tezi[^\n]*)\n{2,}((?:\*{1,2})?Kilit\s+Katalizörler)/gi,
    '$1\n$2'
  );
  cleaned = cleaned.replace(
    /((?:\*{1,2})?Kilit\s+Katalizörler[^\n]*)\n{2,}((?:\*{1,2})?Riskler\s*(?:&|ve)\s*Emniyet\s*Marjı)/gi,
    '$1\n$2'
  );

  cleaned = cleaned.replace(/\n{3,}/g, '\n\n');

  return cleaned.trim();
}

export function getSpreadInfo(spread: number | null) {
  if (spread === null || isNaN(spread)) {
    return {
      label: '—',
      badgeText: 'Hesaplanamadı',
      colorClass: 'text-slate-400',
      badgeClass: 'bg-slate-800 text-slate-400 border border-slate-700',
    };
  }

  const sign = spread > 0 ? '+' : '';
  const spreadStr = `${sign}${spread.toFixed(1)} puan`;

  if (spread >= 5.0) {
    return {
      label: spreadStr,
      badgeText: 'Güçlü Değer Üretimi (Geniş Makas)',
      colorClass: 'text-emerald-400',
      badgeClass: 'bg-emerald-950 text-emerald-400 border border-emerald-800 shadow-sm shadow-emerald-950/50',
    };
  } else if (spread > 0) {
    return {
      label: spreadStr,
      badgeText: 'Pozitif Değer Üretimi (ROIC > WACC)',
      colorClass: 'text-emerald-300',
      badgeClass: 'bg-emerald-950/80 text-emerald-300 border border-emerald-800',
    };
  } else if (spread >= -3.0) {
    return {
      label: spreadStr,
      badgeText: 'Hafif Sermaye Erozyonu (Başabaş Yakını)',
      colorClass: 'text-amber-400',
      badgeClass: 'bg-amber-950 text-amber-400 border border-amber-800',
    };
  } else {
    return {
      label: spreadStr,
      badgeText: 'Ciddi Sermaye İmhası (ROIC << WACC)',
      colorClass: 'text-rose-400',
      badgeClass: 'bg-rose-950 text-rose-400 border border-rose-800 shadow-sm shadow-rose-950/50',
    };
  }
}

export function formatScore(score: any): string {
  const num = parseNumericScore(score);
  if (num === null || !Number.isFinite(num)) return '—';
  return `${num}/100`;
}
