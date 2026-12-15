import type { SectorType } from './sectors.ts';
import { isTms29Period } from './piotroski.ts';

export type StructuralCheckStatus = 'HEALTHY' | 'CAUTION' | 'WARNING' | 'NA';

export interface StructuralMetricBar {
  label: string;
  valueText: string;
  numericPct?: number | null;
  tone: 'emerald' | 'amber' | 'rose' | 'cyan' | 'slate';
}

export interface StructuralCheckItem {
  id:
    | 'sales_vs_equity'
    | 'sales_vs_debt'
    | 'clean_surplus'
    | 'equity_vs_debt'
    | 'profit_capex_renewal';
  index: string;
  title: string;
  subtitle: string;
  status: StructuralCheckStatus;
  statusLabel: string;
  primaryBar: StructuralMetricBar;
  secondaryBar: StructuralMetricBar;
  headlineMetric: string;
  diagnosis: string;
  footnote?: string;
}

export interface StructuralIntegrityResult {
  applicable: boolean;
  reason?: string;
  currPeriod: string | null;
  prevPeriod: string | null;
  tms29Aligned: boolean;
  tms29Note: string;
  healthyCount: number;
  cautionCount: number;
  warningCount: number;
  evaluatedCount: number;
  overallRating: 'SAĞLAM' | 'DENGELİ' | 'KIRILGAN';
  storySummary: string;
  checks: StructuralCheckItem[];
}

const EXCLUDED_FINANCIAL_SECTORS = new Set<string>([
  'BANKING',
  'INSURANCE',
  'FACTORING',
  'LEASING',
]);

function parseNum(v: any): number | null {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let s = String(v).trim().replace(/\s+/g, '');
  if (!s) return null;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma !== -1 && lastDot !== -1) {
    if (lastComma > lastDot) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (lastComma !== -1) {
    const parts = s.split(',');
    if (
      parts.length > 2 ||
      (parts.length === 2 && parts[1].length === 3 && parts[0].replace(/^-/, '').length >= 1)
    ) {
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
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) return null;
  return { year, month, key: year * 100 + month };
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

function getRowEquity(row: any): number | null {
  return parseNum(row?.parent_equity ?? row?.equity ?? row?.total_equity);
}

function getRowDebt(row: any): number | null {
  const st = parseNum(row?.short_term_debt);
  const lt = parseNum(row?.long_term_debt);
  if (st !== null || lt !== null) {
    return Math.max(0, st ?? 0) + Math.max(0, lt ?? 0);
  }
  const fd = parseNum(row?.financial_debt);
  return fd !== null ? Math.max(0, fd) : null;
}

function getRowDepreciation(row: any): number | null {
  const dep = parseNum(row?.depreciation ?? row?.amortization);
  if (dep !== null) return Math.abs(dep);
  const ebitda = parseNum(row?.ebitda);
  const ebit = parseNum(row?.operating_profit);
  if (ebitda !== null && ebit !== null && ebitda >= ebit) {
    return ebitda - ebit;
  }
  return null;
}

function getRowCapex(row: any): number | null {
  const cap = parseNum(row?.capex ?? row?.tangible_capex);
  if (cap !== null) return Math.abs(cap);
  const invCf = parseNum(row?.investing_cash_flow);
  if (invCf !== null && invCf < 0) return Math.abs(invCf);
  return null;
}

function getRowDividends(row: any): number | null {
  const div = parseNum(row?.dividends_paid);
  if (div !== null) return Math.abs(div);
  return null;
}

/**
 * Kümülatif (3/6/9/12 aylık) veya çeyreklik kalemden TTM (Son 12 Ay) akış değeri türetir.
 * Aynı yıl içinde ardışık 4 çeyrek veya kümülatif seri desteklenir.
 */
function computeTtmFlow(
  sortedRows: Array<{ row: any; p: { year: number; month: number; key: number } }>,
  extractor: (row: any) => number | null
): number | null {
  if (sortedRows.length === 0) return null;
  const latest = sortedRows[sortedRows.length - 1];
  const latestVal = extractor(latest.row);
  if (latestVal === null) return null;

  if (latest.p.month === 12) {
    // 12 aylık dönem zaten tam yıl (kümülatif veya yıllık) olabilir; son 4 çeyrek ayrı ayrı küçükse topla
    const sameYearRows = sortedRows.filter((x) => x.p.year === latest.p.year);
    if (sameYearRows.length === 4) {
      const qVals = sameYearRows.map((x) => extractor(x.row));
      if (qVals.every((v) => v !== null)) {
        const q1 = qVals[0]!;
        const q4 = qVals[3]!;
        // Kümülatif BIST formatında genellikle |q4| >= |q1| ve yıllık toplam q4'tür;
        // İzole çeyrek serisinde ise 4 çeyreğin toplamı TTM'dir.
        const sum4 = qVals.reduce((acc, v) => acc! + v!, 0)!;
        const looksIsolated =
          Math.abs(q4) < Math.abs(sum4) * 0.45 ||
          (q1 > 0 && q4 > 0 && Math.abs(q4 - q1) / Math.max(Math.abs(q1), 1) < 0.65);
        if (looksIsolated) return sum4;
      }
    }
    return latestVal;
  }

  // Ara dönem (03, 06, 09): Kümülatif BIST serisinde TTM = YTD(curr) + FY(prevYear) - YTD(prevYearSameMonth)
  const prevFy = sortedRows.find((x) => x.p.year === latest.p.year - 1 && x.p.month === 12);
  const prevYtd = sortedRows.find(
    (x) => x.p.year === latest.p.year - 1 && x.p.month === latest.p.month
  );
  if (prevFy && prevYtd) {
    const fyVal = extractor(prevFy.row);
    const pyVal = extractor(prevYtd.row);
    if (fyVal !== null && pyVal !== null) {
      // Kümülatif mi izole çeyrek mi kontrol et:
      const last4 = sortedRows.slice(-4);
      if (last4.length === 4) {
        const vals4 = last4.map((x) => extractor(x.row));
        if (vals4.every((v) => v !== null)) {
          const allPositive = vals4.every((v) => v! >= 0);
          const monotonic =
            allPositive &&
            fyVal >= pyVal * 0.95 &&
            (latest.p.month >= 6 ? latestVal >= 0 : true);
          if (!monotonic && Math.abs(fyVal) < Math.abs(vals4.reduce((a, b) => a! + b!, 0)!) * 0.45) {
            return vals4.reduce((a, b) => a! + b!, 0)!;
          }
        }
      }
      return latestVal + fyVal - pyVal;
    }
  }

  // Son 4 çeyrek varsa doğrudan topla (izole çeyreklik seri) veya yıllıklandır
  const last4 = sortedRows.slice(-4);
  if (last4.length === 4) {
    const vals = last4.map((x) => extractor(x.row));
    if (vals.every((v) => v !== null)) {
      return vals.reduce((a, b) => a! + b!, 0)!;
    }
  }

  // Son çare: kümülatif ara dönem yıllıklandırması
  return latestVal * (12 / latest.p.month);
}

function fmtSignedPct(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '—';
  const sign = v > 0 ? '+' : v < 0 ? '-' : '';
  return `${sign}%${Math.abs(v).toFixed(1)}`;
}

function fmtRatioX(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '—';
  return `${v.toFixed(2)}x`;
}

function fmtCompactTry(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '—';
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)} Mr`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(1)} Mn`;
  if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(0)} Bin`;
  return `${sign}${abs.toFixed(0)}`;
}

function clampBarPct(v: number | null, maxScale = 100): number {
  if (v === null || !Number.isFinite(v)) return 0;
  return Math.max(4, Math.min(100, Math.round((Math.abs(v) / maxScale) * 100)));
}

function calcGrowthPct(curr: number | null, prev: number | null): number | null {
  if (curr === null || prev === null || !Number.isFinite(curr) || !Number.isFinite(prev)) return null;
  if (prev <= 0) return null;
  return ((curr - prev) / prev) * 100;
}

function statusMeta(status: StructuralCheckStatus): { label: string } {
  switch (status) {
    case 'HEALTHY':
      return { label: 'Sağlıklı' };
    case 'CAUTION':
      return { label: 'Dikkat' };
    case 'WARNING':
      return { label: 'Uyarı' };
    default:
      return { label: 'Veri Yok' };
  }
}

export function calculateStructuralIntegrity(
  financialHistory: any[],
  sector?: SectorType | string
): StructuralIntegrityResult {
  const sectorUpper = String(sector || '').trim().toUpperCase();
  if (EXCLUDED_FINANCIAL_SECTORS.has(sectorUpper)) {
    return {
      applicable: false,
      reason: 'Bankacılık, sigorta ve finansal kiralama sektörlerinde bilanço büyüme mutabakatı ayrı regülatif çerçevede değerlendirilir.',
      currPeriod: null,
      prevPeriod: null,
      tms29Aligned: true,
      tms29Note: '',
      healthyCount: 0,
      cautionCount: 0,
      warningCount: 0,
      evaluatedCount: 0,
      overallRating: 'DENGELİ',
      storySummary: '',
      checks: [],
    };
  }

  const parsedRows = (Array.isArray(financialHistory) ? financialHistory : [])
    .map((row) => ({ row, p: parsePeriod(row?.period) }))
    .filter((item): item is { row: any; p: { year: number; month: number; key: number } } => item.p !== null)
    .sort((a, b) => a.p.key - b.p.key);

  if (parsedRows.length < 2) {
    return {
      applicable: false,
      reason: 'Bilanço & büyüme bütünlüğü testi için en az 2 dönem finansal veri gereklidir.',
      currPeriod: parsedRows[0]?.row?.period ?? null,
      prevPeriod: null,
      tms29Aligned: true,
      tms29Note: '',
      healthyCount: 0,
      cautionCount: 0,
      warningCount: 0,
      evaluatedCount: 0,
      overallRating: 'DENGELİ',
      storySummary: '',
      checks: [],
    };
  }

  const currEntry = parsedRows[parsedRows.length - 1];
  // Tercihen tam 1 yıl önceki aynı çeyrek (YoY)
  let prevEntry = parsedRows.find(
    (x) => x.p.year === currEntry.p.year - 1 && x.p.month === currEntry.p.month
  );
  if (!prevEntry) {
    // Yedek: 2-5 çeyrek önceki en yakın dönem
    for (let i = parsedRows.length - 2; i >= 0; i--) {
      const cand = parsedRows[i];
      if (currEntry.p.key - cand.p.key >= 90) {
        prevEntry = cand;
        break;
      }
    }
  }
  if (!prevEntry) {
    prevEntry = parsedRows[0];
  }

  const curr = currEntry.row;
  const prev = prevEntry.row;
  const currPeriod = String(curr.period || `${currEntry.p.year}/${String(currEntry.p.month).padStart(2, '0')}`);
  const prevPeriod = String(prev.period || `${prevEntry.p.year}/${String(prevEntry.p.month).padStart(2, '0')}`);

  const isFxCurr = isFxFunctionalRow(curr, sectorUpper);
  const isFxPrev = isFxFunctionalRow(prev, sectorUpper);
  const tms29Aligned =
    (isFxCurr && isFxPrev) || isTms29Period(currPeriod) === isTms29Period(prevPeriod);
  const tms29Note = tms29Aligned
    ? isFxCurr
      ? 'Yabancı Para Bazlı Uyumlu'
      : isTms29Period(currPeriod)
        ? 'TMS 29 Bazı Uyumlu'
        : 'Tarihsel Maliyet Uyumlu'
    : 'TMS 29 Geçiş Farkı (Dikkat)';

  // Temel stok & akış değerleri
  const currRev = parseNum(curr.revenue);
  const prevRev = parseNum(prev.revenue);
  const salesGrowthPct = calcGrowthPct(currRev, prevRev);

  const currEq = getRowEquity(curr);
  const prevEq = getRowEquity(prev);
  const equityGrowthPct = calcGrowthPct(currEq, prevEq);

  const currDebt = getRowDebt(curr);
  const prevDebt = getRowDebt(prev);
  const debtGrowthPct = calcGrowthPct(currDebt, prevDebt);

  const ttmNetIncome = computeTtmFlow(parsedRows, (r) => parseNum(r?.net_income));
  const ttmDividends = computeTtmFlow(parsedRows, getRowDividends) ?? 0;
  const ttmCapex = computeTtmFlow(parsedRows, getRowCapex);
  const ttmDepreciation = computeTtmFlow(parsedRows, getRowDepreciation);

  const currTangible = parseNum(curr.tangible_assets);
  const prevTangible = parseNum(prev.tangible_assets);
  const tangibleGrowthPct = calcGrowthPct(currTangible, prevTangible);

  const currPaidCap = parseNum(curr.paid_in_capital);
  const prevPaidCap = parseNum(prev.paid_in_capital);
  const hasCapitalInjection =
    currPaidCap !== null &&
    prevPaidCap !== null &&
    prevPaidCap > 0 &&
    (currPaidCap - prevPaidCap) / prevPaidCap > 0.05;

  const payoutRatioPct =
    ttmNetIncome !== null && ttmNetIncome > 0 && ttmDividends > 0
      ? (ttmDividends / ttmNetIncome) * 100
      : 0;

  // 1. Satış Büyümesi vs Özkaynak Büyümesi
  let c1Status: StructuralCheckStatus = 'NA';
  let c1Diagnosis = 'Satış veya özkaynak verisi eksik olduğu için değerlendirilemedi.';
  let c1Headline = 'Veri Yok';
  if (salesGrowthPct !== null && currEq !== null && prevEq !== null) {
    if (currEq <= 0 || equityGrowthPct === null) {
      c1Status = 'WARNING';
      c1Headline = 'Negatif Özkaynak';
      c1Diagnosis = 'Özkaynak tabanı sıfır veya negatife inmiş durumda; büyüme sermaye birikimine dönüşmüyor.';
    } else {
      const gapPts = salesGrowthPct - equityGrowthPct;
      c1Headline = `Makas: ${fmtSignedPct(equityGrowthPct - salesGrowthPct)}`;
      if (equityGrowthPct < 0 && salesGrowthPct > 5) {
        c1Status = payoutRatioPct >= 60 ? 'CAUTION' : 'WARNING';
        c1Diagnosis =
          payoutRatioPct >= 60
            ? `Satışlar ${fmtSignedPct(salesGrowthPct)} artarken özkaynak yüksek temettü dağıtımı (%${payoutRatioPct.toFixed(0)}) nedeniyle ${fmtSignedPct(equityGrowthPct)} daraldı.`
            : `Satışlar ${fmtSignedPct(salesGrowthPct)} büyürken özkaynak ${fmtSignedPct(equityGrowthPct)} eridi; büyüme hissedar değeri üretmiyor.`;
      } else if (gapPts > 18) {
        if (payoutRatioPct >= 45 && ttmNetIncome !== null && ttmNetIncome > 0) {
          c1Status = 'HEALTHY';
          c1Diagnosis = `Özkaynak büyümesi (${fmtSignedPct(equityGrowthPct)}) satışların gerisinde kalsa da kârın %${payoutRatioPct.toFixed(0)}’i temettü olarak dağıtıldığı için sağlıklıdır.`;
        } else {
          c1Status = 'CAUTION';
          c1Diagnosis = `Satış büyümesi (${fmtSignedPct(salesGrowthPct)}) özkaynak artışını (${fmtSignedPct(equityGrowthPct)}) belirgin aşıyor; kâr marjı veya sermaye verimliliği izlenmeli.`;
        }
      } else if (equityGrowthPct >= 0 || salesGrowthPct <= 0) {
        c1Status = equityGrowthPct < -5 ? 'CAUTION' : 'HEALTHY';
        c1Diagnosis =
          equityGrowthPct >= salesGrowthPct
            ? `Özkaynak (${fmtSignedPct(equityGrowthPct)}) satışlarla (${fmtSignedPct(salesGrowthPct)}) uyumlu veya daha hızlı büyüyerek içsel değer biriktiriyor.`
            : `Satış (${fmtSignedPct(salesGrowthPct)}) ve özkaynak (${fmtSignedPct(equityGrowthPct)}) dengeli bir seyir izliyor.`;
      }
    }
  }

  // 2. Satış Büyümesi vs Finansal Borç Büyümesi
  let c2Status: StructuralCheckStatus = 'NA';
  let c2Diagnosis = 'Satış veya finansal borç verisi yetersiz.';
  let c2Headline = 'Veri Yok';
  const maxBar2 = Math.max(25, Math.abs(salesGrowthPct ?? 0), Math.abs(debtGrowthPct ?? 0));
  if (salesGrowthPct !== null && currDebt !== null && prevDebt !== null) {
    const revScale = Math.max(Math.abs(currRev ?? 0), 1);
    const debtNegligible = currDebt < revScale * 0.03 && prevDebt < revScale * 0.03;
    if (debtNegligible || currDebt === 0) {
      c2Status = 'HEALTHY';
      c2Headline = 'Borçsuz Büyüme';
      c2Diagnosis = 'Finansal borç yok veya ciroya oranla ihmal edilebilir düzeyde; büyüme öz kaynaklarla finanse ediliyor.';
    } else if (debtGrowthPct === null && prevDebt === 0 && currDebt > 0) {
      c2Status = 'CAUTION';
      c2Headline = 'Yeni Borçlanma';
      c2Diagnosis = `Önceki dönemde borç yokken ${fmtCompactTry(currDebt)} finansal borç eklendi; nakit akışı karşılama gücü izlenmeli.`;
    } else if (debtGrowthPct !== null) {
      const debtExcess = debtGrowthPct - salesGrowthPct;
      c2Headline = `Borç Farkı: ${fmtSignedPct(debtExcess)}`;
      if (debtExcess > 25 && debtGrowthPct > 15) {
        c2Status = 'WARNING';
        c2Diagnosis = `Finansal borç (${fmtSignedPct(debtGrowthPct)}) satışlardan (${fmtSignedPct(salesGrowthPct)}) çok daha hızlı artıyor; büyüme ağırlıklı borçla finanse ediliyor.`;
      } else if (debtExcess > 10 && debtGrowthPct > 10) {
        c2Status = 'CAUTION';
        c2Diagnosis = `Borç artışı (${fmtSignedPct(debtGrowthPct)}) ciro artışının (${fmtSignedPct(salesGrowthPct)}) üzerinde; kaldıraç disiplini takip edilmeli.`;
      } else {
        c2Status = 'HEALTHY';
        c2Diagnosis =
          debtGrowthPct <= 0
            ? `Finansal borç ${fmtSignedPct(debtGrowthPct)} gerilerken ciro ${fmtSignedPct(salesGrowthPct)} seyretti; bilanço kaldıraç yükü hafifliyor.`
            : `Satış büyümesi (${fmtSignedPct(salesGrowthPct)}) borç artışını (${fmtSignedPct(debtGrowthPct)}) karşılıyor; finansman dengesi sağlıklı.`;
      }
    }
  }

  // 3. Net Kâr + Temettü <-> Özkaynak Mutabakatı (Clean Surplus Testi)
  let c3Status: StructuralCheckStatus = 'NA';
  let c3Diagnosis = 'Net kâr veya özkaynak serisi eksik.';
  let c3Headline = 'Veri Yok';
  let c3Footnote: string | undefined;
  let actualEqDelta: number | null = null;
  let expectedEqDelta: number | null = null;
  if (currEq !== null && prevEq !== null && ttmNetIncome !== null && Math.abs(prevEq) > 0) {
    actualEqDelta = currEq - prevEq;
    expectedEqDelta = ttmNetIncome - ttmDividends;
    const expectedEq = prevEq + expectedEqDelta;
    const surplusGap = currEq - expectedEq;
    const gapPct = (surplusGap / Math.abs(prevEq)) * 100;
    c3Headline = `Sapma: ${fmtSignedPct(gapPct)}`;

    if (Math.abs(gapPct) <= 12) {
      c3Status = 'HEALTHY';
      c3Diagnosis = `Özkaynak değişimi (${fmtCompactTry(actualEqDelta)}) net kâr − temettü (${fmtCompactTry(expectedEqDelta)}) ile yüksek tutarlılık gösteriyor; kâr doğrudan bilançoya yansımış.`;
    } else if (gapPct < -12) {
      c3Status = gapPct < -25 ? 'WARNING' : 'CAUTION';
      c3Diagnosis = `Özkaynak artışı (${fmtCompactTry(actualEqDelta)}), net kâr − temettü beklentisinin (${fmtCompactTry(expectedEqDelta)}) ${fmtSignedPct(gapPct)} gerisinde; kâra yansımayan özkaynak giderleri (kur/değerleme farkı vb.) mevcut olabilir.`;
    } else {
      c3Status = hasCapitalInjection ? 'HEALTHY' : 'CAUTION';
      c3Diagnosis = hasCapitalInjection
        ? `Özkaynak artışı (${fmtCompactTry(actualEqDelta)}), nakit/sermaye artırımı katkısıyla net kâr − temettü beklentisini (${fmtCompactTry(expectedEqDelta)}) aştı.`
        : `Özkaynak beklentinin %${gapPct.toFixed(1)} üzerinde büyüdü; yeniden değerleme veya kapsamlı gelir kalemleri özkaynağı desteklemiş olabilir.`;
    }

    if (!tms29Aligned) {
      c3Footnote = 'Not: Dönemler arası TMS 29 geçiş farkı mutabakat sapmasını büyütebilir.';
    }
  }

  // 4. Özkaynak Büyümesi vs Borç Büyümesi (Sermaye Yapısı Yönü)
  let c4Status: StructuralCheckStatus = 'NA';
  let c4Diagnosis = 'Sermaye yapısı yönü için özkaynak veya borç verisi yetersiz.';
  let c4Headline = 'Veri Yok';
  const currDE = currEq && currEq > 0 && currDebt !== null ? currDebt / currEq : null;
  const prevDE = prevEq && prevEq > 0 && prevDebt !== null ? prevDebt / prevEq : null;
  if (currEq !== null && prevEq !== null && currDebt !== null && prevDebt !== null) {
    if (currEq <= 0) {
      c4Status = 'WARNING';
      c4Headline = 'Özkaynak Erozyonu';
      c4Diagnosis = 'Negatif özkaynak altında tüm sermaye yapısı borç yüküyle taşınıyor.';
    } else if (equityGrowthPct !== null && debtGrowthPct !== null) {
      const deNote =
        prevDE !== null && currDE !== null
          ? `Borç/Özkaynak: ${fmtRatioX(prevDE)} → ${fmtRatioX(currDE)}`
          : `Fark: ${fmtSignedPct(equityGrowthPct - debtGrowthPct)}`;
      c4Headline = deNote;
      if (equityGrowthPct < 0 && debtGrowthPct > 10) {
        c4Status = 'WARNING';
        c4Diagnosis = `Özkaynak ${fmtSignedPct(equityGrowthPct)} erirken finansal borç ${fmtSignedPct(debtGrowthPct)} arttı; sermaye yapısı bozuluyor.`;
      } else if (debtGrowthPct - equityGrowthPct > 20 && (currDE ?? 0) > 0.5) {
        c4Status = 'CAUTION';
        c4Diagnosis = `Borç (${fmtSignedPct(debtGrowthPct)}) özkaynaktan (${fmtSignedPct(equityGrowthPct)}) hızlı büyüyerek kaldıracı yükseltiyor.`;
      } else {
        c4Status = 'HEALTHY';
        c4Diagnosis =
          debtGrowthPct <= equityGrowthPct
            ? `Özkaynak (${fmtSignedPct(equityGrowthPct)}) borçtan (${fmtSignedPct(debtGrowthPct)}) hızlı büyüyerek sermaye yapısını güçlendiriyor.`
            : `Borç/Özkaynak oranı (${fmtRatioX(currDE)}) kontrollü sınırlar içinde dengeleniyor.`;
      }
    } else if (currDebt === 0) {
      c4Status = 'HEALTHY';
      c4Headline = 'Borç/Özkaynak: 0.00x';
      c4Diagnosis = `Özkaynak ${fmtSignedPct(equityGrowthPct)} değişirken şirket finansal borçsuz yapısını koruyor.`;
    }
  }

  // 5. Kâr ve Amortisman vs Yatırım Harcaması (CapEx Yenilenme Testi)
  let c5Status: StructuralCheckStatus = 'NA';
  let c5Diagnosis = 'Amortisman veya yatırım harcaması verisi bulunamadı.';
  let c5Headline = 'Veri Yok';
  let c5Footnote: string | undefined;
  const capexToDa =
    ttmCapex !== null && ttmDepreciation !== null && ttmDepreciation > 0
      ? ttmCapex / ttmDepreciation
      : null;
  const capexToNiPct =
    ttmCapex !== null && ttmNetIncome !== null && ttmNetIncome > 0
      ? (ttmCapex / ttmNetIncome) * 100
      : null;

  if (capexToDa !== null && ttmCapex !== null && ttmDepreciation !== null) {
    c5Headline = `Yatırım / Amortisman: ${capexToDa.toFixed(2)}x`;
    if (capexToDa < 0.5 && (tangibleGrowthPct === null || tangibleGrowthPct < 0)) {
      c5Status = 'WARNING';
      c5Diagnosis = `Yatırım harcamaları amortismanın yalnızca ${capexToDa.toFixed(2)}x’i düzeyinde ve maddi duran varlıklar (${fmtSignedPct(tangibleGrowthPct)}) küçülüyor; ertelenmiş yatırım riski birikebilir.`;
    } else if (capexToDa < 0.75) {
      c5Status = 'CAUTION';
      c5Diagnosis = `Yatırımlar (${fmtCompactTry(ttmCapex)}) amortisman (${fmtCompactTry(ttmDepreciation)}) hızının gerisinde; varlık tabanının yenilenme hızı yakından izlenmeli.`;
    } else if (capexToDa > 3.5 && ttmNetIncome !== null && ttmCapex > Math.max(ttmNetIncome * 1.8, ttmDepreciation * 3.5)) {
      c5Status = 'CAUTION';
      c5Diagnosis = `Agresif yatırım döngüsü (CapEx/Amortisman: ${capexToDa.toFixed(2)}x); yatırımlar net kârın üzerinde olduğu için serbest nakit akışı baskılanabilir.`;
    } else {
      c5Status = 'HEALTHY';
      c5Diagnosis = `Şirket amortismanının ${capexToDa.toFixed(2)}x’i kadar yatırım yaparak varlık tabanını kârıyla sağlıklı biçimde yeniliyor.`;
    }
    if (tangibleGrowthPct !== null || capexToNiPct !== null) {
      const parts: string[] = [];
      if (tangibleGrowthPct !== null) parts.push(`Maddi Duran Varlık: ${fmtSignedPct(tangibleGrowthPct)}`);
      if (capexToNiPct !== null) parts.push(`Yatırım / Net Kâr: %${capexToNiPct.toFixed(0)}`);
      c5Footnote = parts.join(' • ');
    }
  } else if (tangibleGrowthPct !== null && ttmNetIncome !== null) {
    c5Status = tangibleGrowthPct < -5 ? 'CAUTION' : 'HEALTHY';
    c5Headline = `Maddi Duran Varlık: ${fmtSignedPct(tangibleGrowthPct)}`;
    c5Diagnosis =
      tangibleGrowthPct >= 0
        ? `Maddi duran varlık tabanı ${fmtSignedPct(tangibleGrowthPct)} büyüyerek üretim kapasitesini koruyor.`
        : `Maddi duran varlık tabanı ${fmtSignedPct(tangibleGrowthPct)} daraldı; yenileme yatırımı izlenmeli.`;
  }

  const maxBar1 = Math.max(25, Math.abs(salesGrowthPct ?? 0), Math.abs(equityGrowthPct ?? 0));
  const maxBar3 = Math.max(1, Math.abs(actualEqDelta ?? 0), Math.abs(expectedEqDelta ?? 0));
  const maxBar4 = Math.max(25, Math.abs(equityGrowthPct ?? 0), Math.abs(debtGrowthPct ?? 0));
  const maxBar5 = Math.max(1, Math.abs(ttmCapex ?? 0), Math.abs(ttmDepreciation ?? 0));

  const checks: StructuralCheckItem[] = [
    {
      id: 'sales_vs_equity',
      index: '01',
      title: 'Satış vs Özkaynak Büyümesi',
      subtitle: 'Büyüme öz sermaye biriktiriyor mu?',
      status: c1Status,
      statusLabel: statusMeta(c1Status).label,
      primaryBar: {
        label: 'Satış Büyümesi (YoY)',
        valueText: fmtSignedPct(salesGrowthPct),
        numericPct: clampBarPct(salesGrowthPct, maxBar1),
        tone: (salesGrowthPct ?? 0) >= 0 ? 'cyan' : 'rose',
      },
      secondaryBar: {
        label: 'Özkaynak Büyümesi (YoY)',
        valueText: fmtSignedPct(equityGrowthPct),
        numericPct: clampBarPct(equityGrowthPct, maxBar1),
        tone: c1Status === 'WARNING' ? 'rose' : c1Status === 'CAUTION' ? 'amber' : 'emerald',
      },
      headlineMetric: c1Headline,
      diagnosis: c1Diagnosis,
      footnote: payoutRatioPct > 0 ? `Temettü Dağıtım Oranı: %${payoutRatioPct.toFixed(0)}` : undefined,
    },
    {
      id: 'sales_vs_debt',
      index: '02',
      title: 'Satış vs Finansal Borç Büyümesi',
      subtitle: 'Büyüme borçla mı finanse ediliyor?',
      status: c2Status,
      statusLabel: statusMeta(c2Status).label,
      primaryBar: {
        label: 'Satış Büyümesi (YoY)',
        valueText: fmtSignedPct(salesGrowthPct),
        numericPct: clampBarPct(salesGrowthPct, maxBar2),
        tone: (salesGrowthPct ?? 0) >= 0 ? 'cyan' : 'rose',
      },
      secondaryBar: {
        label: 'Finansal Borç Büyümesi',
        valueText: currDebt === 0 ? '%0 (Borçsuz)' : fmtSignedPct(debtGrowthPct),
        numericPct: currDebt === 0 ? 4 : clampBarPct(debtGrowthPct, maxBar2),
        tone: c2Status === 'WARNING' ? 'rose' : c2Status === 'CAUTION' ? 'amber' : 'emerald',
      },
      headlineMetric: c2Headline,
      diagnosis: c2Diagnosis,
    },
    {
      id: 'clean_surplus',
      index: '03',
      title: 'Net Kâr, Temettü & Özkaynak Uyumu',
      subtitle: 'Kârın gerçekliği (Temiz Artık Testi)',
      status: c3Status,
      statusLabel: statusMeta(c3Status).label,
      primaryBar: {
        label: 'Net Kâr − Temettü (TTM)',
        valueText: fmtCompactTry(expectedEqDelta),
        numericPct: clampBarPct(expectedEqDelta, maxBar3),
        tone: (expectedEqDelta ?? 0) >= 0 ? 'cyan' : 'rose',
      },
      secondaryBar: {
        label: 'Gerçekleşen Özkaynak Değişimi',
        valueText: fmtCompactTry(actualEqDelta),
        numericPct: clampBarPct(actualEqDelta, maxBar3),
        tone: c3Status === 'WARNING' ? 'rose' : c3Status === 'CAUTION' ? 'amber' : 'emerald',
      },
      headlineMetric: c3Headline,
      diagnosis: c3Diagnosis,
      footnote: c3Footnote,
    },
    {
      id: 'equity_vs_debt',
      index: '04',
      title: 'Özkaynak vs Borç Büyümesi',
      subtitle: 'Sermaye yapısının yönü ne tarafa?',
      status: c4Status,
      statusLabel: statusMeta(c4Status).label,
      primaryBar: {
        label: 'Özkaynak Büyümesi',
        valueText: fmtSignedPct(equityGrowthPct),
        numericPct: clampBarPct(equityGrowthPct, maxBar4),
        tone: (equityGrowthPct ?? 0) >= 0 ? 'emerald' : 'rose',
      },
      secondaryBar: {
        label: 'Finansal Borç Büyümesi',
        valueText: currDebt === 0 ? '%0 (Borçsuz)' : fmtSignedPct(debtGrowthPct),
        numericPct: currDebt === 0 ? 4 : clampBarPct(debtGrowthPct, maxBar4),
        tone: c4Status === 'WARNING' ? 'rose' : c4Status === 'CAUTION' ? 'amber' : 'cyan',
      },
      headlineMetric: c4Headline,
      diagnosis: c4Diagnosis,
    },
    {
      id: 'profit_capex_renewal',
      index: '05',
      title: 'Kâr, Amortisman & Yatırım Dengesi',
      subtitle: 'Şirket kendini yenileyebiliyor mu?',
      status: c5Status,
      statusLabel: statusMeta(c5Status).label,
      primaryBar: {
        label: 'Yatırım Harcaması (CapEx TTM)',
        valueText: fmtCompactTry(ttmCapex),
        numericPct: clampBarPct(ttmCapex, maxBar5),
        tone: c5Status === 'WARNING' ? 'rose' : c5Status === 'CAUTION' ? 'amber' : 'emerald',
      },
      secondaryBar: {
        label: 'Amortisman & İtfa (TTM)',
        valueText: fmtCompactTry(ttmDepreciation),
        numericPct: clampBarPct(ttmDepreciation, maxBar5),
        tone: 'slate',
      },
      headlineMetric: c5Headline,
      diagnosis: c5Diagnosis,
      footnote: c5Footnote,
    },
  ];

  const evaluated = checks.filter((c) => c.status !== 'NA');
  const healthyCount = evaluated.filter((c) => c.status === 'HEALTHY').length;
  const cautionCount = evaluated.filter((c) => c.status === 'CAUTION').length;
  const warningCount = evaluated.filter((c) => c.status === 'WARNING').length;
  const evaluatedCount = evaluated.length;

  let overallRating: 'SAĞLAM' | 'DENGELİ' | 'KIRILGAN' = 'DENGELİ';
  if (evaluatedCount > 0) {
    if (warningCount >= 2 || (warningCount >= 1 && healthyCount <= 1)) {
      overallRating = 'KIRILGAN';
    } else if (warningCount === 0 && healthyCount >= Math.max(3, evaluatedCount - 1)) {
      overallRating = 'SAĞLAM';
    }
  }

  const warningTitles = checks.filter((c) => c.status === 'WARNING').map((c) => c.title);
  const cautionTitles = checks.filter((c) => c.status === 'CAUTION').map((c) => c.title);
  let storySummary = '';
  if (evaluatedCount === 0) {
    storySummary = 'Bu dönem için karşılaştırmalı büyüme ve sermaye mutabakatı verisi sınırlı.';
  } else if (overallRating === 'SAĞLAM') {
    storySummary = `Beş yapısal testin ${healthyCount}/${evaluatedCount}’i sağlıklı: satış büyümesi özkaynak birikimiyle destekleniyor, kaldıraç kontrollü ve kâr-yatırım döngüsü tutarlı bir hikaye anlatıyor.`;
  } else if (overallRating === 'KIRILGAN') {
    storySummary = `Yapısal uyarı sinyalleri mevcut (${warningTitles.join(', ')}): büyüme kalitesi, borçlanma hızı veya bilanço mutabakatında yakından izlenmesi gereken çelişkiler var.`;
  } else {
    const flagged = [...warningTitles, ...cautionTitles];
    storySummary =
      flagged.length > 0
        ? `Beş testin ${healthyCount}/${evaluatedCount}’i sağlıklı; ancak ${flagged.slice(0, 2).join(' ve ')} başlıklarında dikkat gerektiren sinyaller görülüyor.`
        : `Beş testin ${healthyCount}/${evaluatedCount}’i sağlıklı ve genel bilanço yapısı dengeli seyrediyor.`;
  }

  return {
    applicable: true,
    currPeriod,
    prevPeriod,
    tms29Aligned,
    tms29Note,
    healthyCount,
    cautionCount,
    warningCount,
    evaluatedCount,
    overallRating,
    storySummary,
    checks,
  };
}
