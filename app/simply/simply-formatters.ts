export const SECTOR_MEDIAN_BENCHMARKS: Record<string, { pe: number; pb: number; evEbitda: number | null; evSales: number | null }> = {
  INSURANCE: { pe: 4.59, pb: 1.78, evEbitda: null, evSales: null },
  BANKING: { pe: 5.17, pb: 1.03, evEbitda: null, evSales: null },
  HOLDING: { pe: 6.8, pb: 1.5, evEbitda: 6.0, evSales: 1.6 },
  REIT: { pe: 7.2, pb: 1.1, evEbitda: 8.5, evSales: 4.2 },
  TECH: { pe: 16.5, pb: 4.8, evEbitda: 14.0, evSales: 5.5 },
  AVIATION: { pe: 6.2, pb: 1.4, evEbitda: 5.1, evSales: 1.1 },
  HEALTHCARE: { pe: 14.2, pb: 3.8, evEbitda: 9.6, evSales: 2.1 },
  INDUSTRIAL: { pe: 11.5, pb: 2.4, evEbitda: 8.2, evSales: 1.9 }
};

export function getCleanCompanyName(fullName: string | undefined, ticker: string): string {
  if (!fullName) return ticker;
  let clean = fullName.replace(/\s*\([^)]*\)/g, '').trim();
  clean = clean.replace(/\b(Anonim Şirketi|Anonim Ortaklığı|A\.Ş\.|AŞ|Ticaret ve Sanayi|Sanayi ve Ticaret|Ticaret|Sanayi)\b/gi, '').trim();
  clean = clean.replace(/[,.\-\s]+$/, '').trim();
  return clean || fullName;
}

export function formatTableNumber(val: number | null | undefined): string {
  if (val === null || val === undefined) return '—';
  const num = Number(val);
  if (!Number.isFinite(num)) return '—';
  if (num === 0) return '0';
  const inThousands = num / 1000;
  if (Math.abs(inThousands) >= 10 || Number.isInteger(inThousands)) {
    return Math.round(inThousands).toLocaleString('tr-TR');
  }
  return inThousands.toLocaleString('tr-TR', { maximumFractionDigits: 1 });
}

export function calculateTightMin(minVal: number): number {
  if (minVal >= 0 || !isFinite(minVal)) return 0;
  const abs = Math.abs(minVal);
  const exp = Math.floor(Math.log10(abs));
  const base = Math.pow(10, exp);
  const normalized = abs / base;

  let targetNorm = 10;
  if (normalized <= 1.2) targetNorm = 1.25;
  else if (normalized <= 1.5) targetNorm = 1.5;
  else if (normalized <= 2.0) targetNorm = 2.0;
  else if (normalized <= 2.5) targetNorm = 2.5;
  else if (normalized <= 3.0) targetNorm = 3.0;
  else if (normalized <= 4.0) targetNorm = 4.0;
  else if (normalized <= 5.0) targetNorm = 5.0;
  else if (normalized <= 6.0) targetNorm = 6.0;
  else if (normalized <= 7.5) targetNorm = 7.5;
  else if (normalized <= 8.5) targetNorm = 8.5;
  else targetNorm = 10.0;

  return -(targetNorm * base);
}

export function getZeroAnchoredBarDomain(items: any[], key: string): [number, number] {
  const vals = items
    .map((d) => Number(d?.[key]))
    .filter((v) => Number.isFinite(v));
  if (vals.length === 0) return [0, 100];
  const minVal = Math.min(...vals);
  const maxVal = Math.max(...vals);
  const yMin = minVal < 0 ? calculateTightMin(minVal) : 0;
  const yMax = maxVal > 0 ? maxVal * 1.12 : 0;
  if (yMin === yMax) return [0, 100];
  return [yMin, yMax];
}

export function formatMrTl(val: number | null | undefined, isAxis = false): string {
  if (val === null || val === undefined) return '—';
  const num = Number(val);
  if (!Number.isFinite(num)) return '—';
  if (num === 0) return '0 TL';
  const abs = Math.abs(num);

  if (abs >= 1_000_000_000) {
    const mr = num / 1_000_000_000;
    return isAxis
      ? `${mr.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} Mr`
      : `${mr.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} Mr TL`;
  }
  if (abs >= 1_000_000) {
    const mn = num / 1_000_000;
    return isAxis
      ? `${mn.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} Mn`
      : `${mn.toLocaleString('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 1 })} Mn TL`;
  }
  if (abs >= 1_000) {
    const bin = num / 1_000;
    return isAxis
      ? `${bin.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} Bin`
      : `${bin.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} Bin TL`;
  }
  return isAxis ? `${num.toLocaleString('tr-TR')}` : `${num.toLocaleString('tr-TR')} TL`;
}

export const TURKISH_DATA_KEY_LABELS: Record<string, string> = {
  revenue: 'Hasılat',
  ebitda: 'FAVÖK',
  net_income: 'Net Kâr',
  gross_profit: 'Brüt Kâr',
  operating_income: 'Esas Faaliyet Kârı',
  operating_cash_flow: 'İşletme Nakit Akışı',
  free_cash_flow: 'Serbest Nakit Akışı (FCF)',
  capex: 'Yatırım Harcamaları (CapEx)',
  equity: 'Özkaynaklar',
  cash_and_equivalents: 'Nakit ve Benzerleri',
  financial_debt: 'Finansal Borçlar',
  net_debt: 'Net Borç',
  share_price: 'Hisse Fiyatı',
  AdilDeğer: 'Adil Değer',
  PiyasaFiyatı: 'Piyasa Fiyatı'
};

export interface ParsedVerdictNarrative {
  verdict: 'AL' | 'ALMA' | 'NÖTR';
  verdictTitle: string;
  thesis: string;
  catalysts: string;
  risks: string;
  isStructured: boolean;
}

export function cleanSnippet(text: string, maxLen = 260): string {
  if (!text) return '';
  let s = text
    .replace(/^[\s\*\#\-\>:|]+/, '')
    .replace(/[\s\*\#\-\>:|]+$/, '')
    .replace(/###?\s+[^\n]+/g, ' ')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\|[^\n]+\|/g, ' ')
    .replace(/\|/g, ' ')
    .replace(/\$\$[\s\S]*?\$\$/g, ' ')
    .replace(/\\\([\s\S]*?\\\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  s = s.replace(/^(?:Bölüm Özeti|Yatırım Tezi|Temel Yatırım Tezi|Kilit Katalizörler|Riskler)\s*[:=-|]\s*/i, '').trim();
  s = s.replace(/^[:=| \t]+/, '').trim();

  if (s.replace(/[^a-zA-ZçğıöşüÇĞİÖŞÜ]/g, '').length < 8) {
    return '';
  }

  if (s.length > maxLen) {
    const dotIdx = s.indexOf('.', maxLen - 60);
    if (dotIdx > 0 && dotIdx < maxLen + 40) {
      return s.slice(0, dotIdx + 1).trim();
    }
    return s.slice(0, maxLen).trim() + '...';
  }
  return s;
}

export function parseVerdictNarrative(
  rawText: string,
  fallbackDecision: string = 'AL',
  context?: { ticker?: string; discountPct?: number }
): ParsedVerdictNarrative {
  const ticker = context?.ticker || 'Şirket';
  const discountPct = context?.discountPct ?? 0;

  if (!rawText) {
    return {
      verdict: fallbackDecision === 'AL' ? 'AL' : fallbackDecision === 'ALMA' ? 'ALMA' : 'NÖTR',
      verdictTitle: fallbackDecision === 'AL'
        ? 'Kurumsal Alım & Portföy Ağırlığı Artır'
        : fallbackDecision === 'ALMA'
        ? 'Riskli / Sermaye Kaybı Riski (Yatırım Önerilmez)'
        : 'Dengeli / Endekse Paralel Getiri (Nötr)',
      thesis: fallbackDecision === 'AL'
        ? `${ticker}, modelimizin hesapladığı %${Math.abs(discountPct).toFixed(0)} iskonto payı, güçlü sermaye verimliliği ve sermaye maliyetini aşan ROIC performansı ile model portföyde alım yönünde konumlandırılmaktadır.`
        : fallbackDecision === 'ALMA'
        ? `${ticker}, daralan kâr marjları veya yüksek borçluluk baskısı nedeniyle sermaye kaybı riski taşımakta olup portföye dahil edilmesi önerilmemektedir.`
        : `${ticker}, mevcut piyasa çarpanları ve makro risk dengesi gözetildiğinde içsel değerine yakın işlem görmekte olup endekse paralel getiri sunmaktadır.`,
      catalysts: 'Hasılat büyümesi, operasyonel kâr marjı stabilitesi ve sektördeki pazar payı dinamizmi ana katalizörlerdir.',
      risks: 'Makro faiz oynaklığı, enflasyon muhasebesi marj etkileri ve çalışma sermayesi nakit dönüşüm süreleri temel risk unsurlarıdır.',
      isStructured: false
    };
  }

  let cleaned = rawText.replace(/\*\*(Yatırım\s+Tezi|Temel\s+Yatırım\s+Tezi|Gerekçe|Kilit\s+Katalizörler|Katalizörler|Riskler\s*(?:&|ve)\s*Emniyet\s*(?:Marjı|Sınırları|Sınırı)|Riskler\s*ve\s*Belirsizlikler|Temel\s*Riskler)\s*:\*\*/gi, '$1:');
  cleaned = cleaned.replace(/\[\s*([^\]]+?)\s*\]/g, '$1').trim();

  let verdict: 'AL' | 'ALMA' | 'NÖTR' = 'NÖTR';
  const normFallback = String(fallbackDecision || '').trim().toUpperCase();
  const verdictMatch = rawText.match(/Analist\s+Karar[ıi]\s*[:=-]?\s*\[?\s*\*?\*?\s*(ALMA|SAT|AL|NÖTR|NOTR|TUT)\s*\*?\*?\s*\]?/i);
  if (normFallback === 'AL') {
    verdict = 'AL';
  } else if (normFallback === 'ALMA' || normFallback === 'SAT') {
    verdict = 'ALMA';
  } else if (normFallback === 'NÖTR' || normFallback === 'NOTR' || normFallback === 'TUT') {
    verdict = 'NÖTR';
  } else if (verdictMatch) {
    const val = verdictMatch[1].toUpperCase();
    if (['ALMA', 'SAT'].includes(val)) verdict = 'ALMA';
    else if (val === 'AL') verdict = 'AL';
    else verdict = 'NÖTR';
  } else {
    verdict = 'NÖTR';
  }

  const verdictTitle = verdict === 'AL'
    ? 'Kurumsal Alım & Portföy Ağırlığı Artır'
    : verdict === 'ALMA'
    ? 'Riskli / Sermaye Kaybı Riski (Yatırım Önerilmez)'
    : 'Dengeli / Endekse Paralel Getiri (Nötr)';

  const bodyWithoutVerdict = cleaned.replace(/^(?:#{1,4}\s*)?\*{0,2}Analist\s+Karar[ıi]\s*[:=-]?[^\n:]*(?:\(Yatırım Önerisi\))?\*{0,2}\s*/i, '').trim();

  const thesisMatch = bodyWithoutVerdict.match(/(?:Yatırım\s+Tezi|Temel\s+Yatırım\s+Tezi|Gerekçe)\s*[:=-]?\s*([\s\S]*?)(?=(?:\n\s*\n|\n\s*#{1,3}\s+|\*{0,2}Finansal\s+Sağlık\s+Skoru|Kilit\s+Katalizörler|Katalizörler|Riskler\s*(?:&|ve)\s*Emniyet\s*(?:Marjı|Sınırları|Sınırı)|Riskler\s*ve\s*Belirsizlikler|Temel\s*Riskler|$))/i);
  const unprefixedVerdictMatch = !thesisMatch
    ? cleaned.match(/Analist\s+Karar[ıi]\s*[:=-]?[^\n]*\n+([\s\S]*?)(?=(?:\n\s*#{1,3}\s+|Kilit\s+Katalizörler|Katalizörler|Riskler\s*(?:&|ve)\s*Emniyet\s*(?:Marjı|Sınırları|Sınırı)|Riskler\s*ve\s*Belirsizlikler|Temel\s*Riskler|$))/i)
    : null;
  const catalystMatch = bodyWithoutVerdict.match(/(?:Kilit\s+Katalizörler|Katalizörler)\s*[:=-]?\s*([\s\S]*?)(?=(?:\n\s*#{1,3}\s+|Riskler\s*(?:&|ve)\s*Emniyet\s*(?:Marjı|Sınırları|Sınırı)|Riskler\s*ve\s*Belirsizlikler|Temel\s*Riskler|$))/i);
  const riskMatch = bodyWithoutVerdict.match(/(?:Riskler\s*(?:&|ve)\s*Emniyet\s*(?:Marjı|Sınırları|Sınırı)|Riskler\s*ve\s*Belirsizlikler|Temel\s*Riskler)\s*[:=-]?\s*([\s\S]*?)(?=(?:\n\s*#{1,3}\s+|$))/i);

  const rawThesis = thesisMatch
    ? cleanSnippet(thesisMatch[1], 280)
    : unprefixedVerdictMatch
    ? cleanSnippet(unprefixedVerdictMatch[1], 280)
    : '';
  const rawCatalysts = catalystMatch ? cleanSnippet(catalystMatch[1], 220) : '';
  const rawRisks = riskMatch ? cleanSnippet(riskMatch[1], 220) : '';

  const thesis = rawThesis || (
    verdict === 'AL'
      ? `${ticker}, modelimizin hesapladığı %${Math.abs(discountPct).toFixed(0)} iskonto payı, sermaye maliyetini aşan ROIC performansı ve dengeli bilanço yapısıyla portföy için cazip getiri potansiyeli sunmaktadır.`
      : verdict === 'ALMA'
      ? `${ticker}, daralan kâr marjları, negatif sermaye makası (ROIC < WACC) veya yüksek borç baskısı nedeniyle sermaye kaybı riski taşımakta olup portföye dahil edilmesi önerilmemektedir.`
      : `${ticker}, mevcut piyasa çarpanları ve makro risk dengesi gözetildiğinde adil değerine yakın işlem görmekte olup endekse paralel getiri sunmaktadır.`
  );

  const catalysts = rawCatalysts || '12 aylık ileri projeksiyonlarda hasılat artışı, pazar payı genişlemesi ve operasyonel kâr marjı stabilitesi temel değer katalizörleridir.';
  const risks = rawRisks || 'Makro faiz dalgalanmaları, enflasyon muhasebesi marj etkileri ve çalışma sermayesi nakit tahsilat süreleri temel izleme riskleridir.';

  return { verdict, verdictTitle, thesis, catalysts, risks, isStructured: Boolean(rawThesis || rawCatalysts || rawRisks) };
}

export function cleanMarkdown(text: string, decision?: string, stripTrailingVerdict = true): string {
  if (!text) return '';
  let cleaned = text;

  if (decision === 'AL') {
    const nedenAlBlockRegex = /(?:^|\n)(?:[ \t]*>)+[ \t]*(?:⚠️\s*)?\*{0,2}(?:2\.\s*Adli\s+Gerçekler\s*:\s*)?Neden\s*"AL"\s*Verilmedi\?[\s\S]*?(?=(?:\n[ \t]*\n[ \t]*(?:[ \t]*>[ \t]*\*{0,2}Yönetici|##|#|\*\*))|(?:\n[ \t]*##)|$)/gi;
    cleaned = cleaned.replace(nedenAlBlockRegex, '\n\n');
  }

  cleaned = cleaned.replace(/((?:Analist\s+Karar[ıi]\s*[:=-][^\n]*?))(?=(?:\*{0,2}Yatırım\s+Tezi))/gi, '$1\n\n');
  cleaned = cleaned.replace(/((?:Yatırım\s+Tezi[^\n]*?))(?=(?:\*{0,2}Kilit\s+Katalizörler))/gi, '$1\n\n');
  cleaned = cleaned.replace(/((?:Kilit\s+Katalizörler[^\n]*?))(?=(?:\*{0,2}Riskler\s*(?:&|ve)\s*Emniyet\s*(?:Marjı|Sınırları|Sınırı)))/gi, '$1\n\n');

  cleaned = cleaned.replace(/\*\*\[AL\]\*\*/gi, '**AL**');
  cleaned = cleaned.replace(/\*\*\[ALMA\]\*\*/gi, '**ALMA**');
  cleaned = cleaned.replace(/\*\*\[TUT\]\*\*/gi, '**NÖTR**');
  cleaned = cleaned.replace(/\*\*\[NÖTR\]\*\*/gi, '**NÖTR**');
  cleaned = cleaned.replace(/\[AL\]/g, 'AL');
  cleaned = cleaned.replace(/\[ALMA\]/g, 'ALMA');
  cleaned = cleaned.replace(/\[TUT\]/g, 'NÖTR');
  cleaned = cleaned.replace(/\[NÖTR\]/g, 'NÖTR');
  cleaned = cleaned.replace(/🚨\s*\[KIRMIZI BAYRAK\]\s*ve\s*Yatırım Tezi\s*\(Storytelling\)/gi, '## I. YÖNETİCİ ÖZETİ VE YATIRIM TEZİ');
  cleaned = cleaned.replace(/🚨\s*\[KIRMIZI BAYRAK\]\s*ve\s*Yatırım Tezi/gi, '## I. YÖNETİCİ ÖZETİ VE YATIRIM TEZİ');
  cleaned = cleaned.replace(/\[KIRMIZI BAYRAK\]/gi, 'Kritik Tespit:');
  cleaned = cleaned.replace(/\(\s*Storytelling\s*\)/gi, '');
  cleaned = cleaned.replace(/\bStorytelling\b/gi, 'Temel Yatırım Tezi');
  cleaned = cleaned.replace(/(?:^|\n)\s*(?:Temel\s+Yatırım\s+Tezi|Yatırım\s+Tezi)\s*[:=-]?\s*\n\s*\|[ \t]*(?:\n|$)/gi, '\n');
  cleaned = cleaned.replace(/^\s*\|\s*$/gm, '');
  cleaned = cleaned.replace(/^(?:###|\#)\s*(I{1,3}|IV|V|VI{1,3}|IX|X|[1-9])[\.\:\s\-]+(.*)$/gim, '## $1. $2');
  cleaned = cleaned.replace(/\n\n([1-9])\.\s+([A-ZÇĞİÖŞÜ][^\n.]{8,95})\n(?=\s*(?:[-*|\n]|\$\$|[A-ZÇĞİÖŞÜ]))/g, '\n\n## $2\n');
  cleaned = cleaned.replace(/\\\\\[([\s\S]*?)\\\\\]/g, (_m, g1) => `\n\n$$\n${g1.trim()}\n$$\n\n`);
  cleaned = cleaned.replace(/\$\$([\s\S]*?)\$\$/g, (_match: string, inner: string) => {
    const cleanedInner = inner.split('\n').map((l: string) => l.trim()).filter((l: string) => l.length > 0).join('\n');
    return `\n\n$$\n${cleanedInner}\n$$\n\n`;
  });
  cleaned = cleaned.replace(/(\b\d+(?:[.,]\d+)?\s*(?:milyar|Mr)\s*TL)\s*\(\s*[\d.,]+\s*bin\s*TL\s*\)/gi, '$1');

  cleaned = cleaned.replace(/\s*\(\s*(?:Operating\s+Leverage|Tangible\s+CapEx|CapEx|Combined\s+Ratio|Bear\s+Case(?:\s+Target)?|Bull\s+Case(?:\s+Target)?|Distressed\s+Turnaround(?:\s+Model)?|Valuation|Asset\s+Trap|Peak\s+Margin|Cash\s+Burn|Rule\s+of\s+40|Forensic\s+Red\s+Team|Float)\s*\)/gi, '');
  cleaned = cleaned.replace(/\(\s*SAFE\s*\)/g, '(Güvenli İskonto Marjı)');
  cleaned = cleaned.replace(/\(\s*BORDERLINE\s*\)/g, '(Sınırda Güvenlik Marjı)');
  cleaned = cleaned.replace(/\(\s*UNSAFE\s*\)/g, '(Yetersiz Güvenlik Marjı)');
  cleaned = cleaned.replace(/\(\s*\*\*((?:[^*]*?(?:Olumlu|Olumsuz|Nötr|İzleme|İzlenmeli|Görünüm|görünüm|Risk|Riski|riski|Kritik|Hassasiyet|Emniyet|asimetri|fırsat)[^*]*?))\*\*\s*\)/gi, '**($1)**');

  if (cleaned.includes('Nakit dönüşüm oranı tahsilat kabiliyetine işaret etmektedir.') && !cleaned.includes('Nakit dönüşüm oranı güçlü tahsilat kabiliyetine')) {
    cleaned = cleaned.replace(
      'Nakit dönüşüm oranı tahsilat kabiliyetine işaret etmektedir.',
      'Nakit dönüşüm oranı güçlü tahsilat kabiliyetine işaret etmekte olup operasyonel kârın kasaya girdiğini ve işletme sermayesi riskini minimize ettiğini teyit etmektedir (Likidite ve Finansal Güç Açısından Olumlu).'
    );
  }

  if (cleaned.includes('## V. DEĞER SÜRÜCÜLERİ') && cleaned.includes('Ayı Senaryosu (Taban)') && cleaned.includes('Boğa Senaryosu (Tavan)')) {
    cleaned = cleaned.replace(
      /##\s*V\.\s*DEĞER\s+SÜRÜCÜLERİ[\s\S]*?(?=##\s*VI\.|$)/i,
      (match) => {
        const bearMatch = match.match(/Ayı\s+Senaryosu[^\d]*(\d+(?:[.,]\d+)?\s*TL)/i);
        const bearPrice = bearMatch ? bearMatch[1] : 'Taban Hedef';

        return `## V. DEĞER SÜRÜCÜLERİ VE HASSASİYET ANALİZİ
> Şirketin içsel adil değerini belirleyen operasyonel sürücüler, marj kaldıracı ve senaryo bazlı stres testi duyarlılığı incelenmiştir.

- **1. Hasılat Büyümesi ve Talep Hassasiyeti:** Şirketin 12 aylık ileri büyüme beklentileri, maliyet enflasyonunu satış fiyatlarına yansıtabilme gücü ve pazar payı hakimiyetiyle desteklenmektedir **\\(Operasyonel Büyüme Açısından Olumlu\\)**.
- **2. Operasyonel Marj Kaldıracı:** Kâr marjlarındaki her 100 baz puanlık (%1,0) iyileşme veya daralma, hisse başı kârlılığı ve adil değeri yaklaşık %4-6 oranında kaldıraçlı etkilemektedir **\\(Operasyonel Hassasiyet Açısından Kritik\\)**.
- **3. Sermaye Maliyeti (WACC) ve Finansman Hassasiyeti:** Faiz oranlarında veya sermaye maliyetinde yaşanabilecek 100 baz puanlık oynaklık adil değer üzerinde sınırlı (%2-3) bir esneme yaratmaktadır. Şirketin likidite tamponu faiz şoklarına karşı koruma sağlamaktadır **\\(Yönetilebilir Finansman Riski\\)**.
- **4. Senaryo Bazlı Stres Testi ve Güvenlik Marjı Değerlendirmesi:** Ayı senaryosu taban hedefi (**${bearPrice}**), sektörde operasyonel marjların sert daraldığı ve talep şokunun yaşandığı en ağır kriz koşullarını simüle etmektedir. Mevcut piyasa fiyatının bu tabanın üzerinde seyretmesi, olumsuz makro şoklara karşı yatırımcıya koruyucu bir güvenlik tamponu sunmaktadır **\\(Aşağı Yönlü Risk Emniyeti\\)**.\n\n`;
      }
    );
  }

  cleaned = cleaned.replace(
    /(?:>\s*)?#{0,3}\s*⚠️\s*\*{0,2}2\.\s*Adli\s+Gerçekler\s*:\s*Neden\s*"AL"\s*Verilmedi\?\s*\([^)]*\)\*{0,2}/gi,
    '> ⚠️ **Neden "AL" Verilmedi?**'
  );
  cleaned = cleaned.replace(
    /(?:>\s*)?#{0,3}\s*⚠️\s*\*{0,2}2\.\s*Adli\s+Gerçekler\s*:\s*/gi,
    '> ⚠️ **Neden "AL" Verilmedi?**\n> '
  );
  cleaned = cleaned.replace(
    /(?:>\s*)?#{0,3}\s*⚠️\s*\*{0,2}Adli\s+Denetim\s*&\s*Değer\s+Tuzağı\s+Teşhisi(?:\s*\(Forensic\s+Red\s+Team\))?\s*:?\*{0,2}/gi,
    () => {
      const lower = cleaned.toLowerCase();
      if (lower.includes('gölge holding') || lower.includes('sermaye aktarım') || lower.includes('finansal yatırım')) {
        return '> ⚠️ **Gölge Holdingleşme & Sermaye Tahsisi Riski:**';
      }
      if (lower.includes('tedarikçi borcu') || lower.includes('işletme sermayesi maskeli')) {
        return '> ⚠️ **Tedarikçi Borcuyla Finanse Edilen Nakit Riski:**';
      }
      if (lower.includes('sermaye değer yıkımı') || lower.includes('özkaynak erozyonu') || lower.includes('negatif eva')) {
        return '> ⚠️ **Sermaye Verimliliği & Özkaynak Erozyonu Riski:**';
      }
      if (lower.includes('esas faaliyet zararı') || lower.includes('marj daralması')) {
        return '> ⚠️ **Operasyonel Kârlılık ve Marj Daralması Riski:**';
      }
      if (lower.includes('kaldıraç') || lower.includes('net borç')) {
        return '> ⚠️ **Kritik Borç Yükü ve Kaldıraç Riski:**';
      }
      return '> ⚠️ **Temel Finansal Riskler & Değer Tuzağı Uyarısı:**';
    }
  );

  if (stripTrailingVerdict) {
    cleaned = cleaned.replace(/(?:###?\s*)?\*{0,2}Analist\s+Karar[ıi]\s*[:=-][\s\S]*$/i, '');
  }

  return cleaned.trim();
}

export interface ParsedReportChapter {
  id: string;
  roman: string;
  title: string;
  subtitle: string;
  tag: string;
  body: string;
}

export function parseReportIntoChapters(markdownText: string): ParsedReportChapter[] {
  if (!markdownText || !markdownText.trim()) return [];

  const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  const CHAPTER_META: Record<string, { id: string; subtitle: string; tag: string }> = {
    I: {
      id: 'sec-analist-i',
      subtitle: 'Adil Değer Sentezi, Güvenlik Marjı & Temel Yatırım Tezi',
      tag: 'Yönetici Özeti'
    },
    II: {
      id: 'sec-analist-ii',
      subtitle: 'Operasyonel Nakit Dönüşümü, Sloan Tahakkuk & Serbest Nakit Akışı',
      tag: 'Nakit & Kâr Kalitesi'
    },
    III: {
      id: 'sec-analist-iii',
      subtitle: 'Sektörel Konum, Büyüme Dinamikleri & DuPont 5 Aşamalı Karne',
      tag: 'Rekabet & DuPont'
    },
    IV: {
      id: 'sec-analist-iv',
      subtitle: 'Fisher Reel WACC, EVA Makası & İskontolu Değerleme Modeli',
      tag: 'WACC & Değerleme'
    },
    V: {
      id: 'sec-analist-v',
      subtitle: 'Operasyonel Kaldıraç, Marj Duyarlılığı & Senaryo Stres Testi',
      tag: 'Değer Sürücüleri'
    },
    VI: {
      id: 'sec-analist-vi',
      subtitle: '100 Puanlık Adli Değerleme Matrisi, Riskler & Nihai Karar',
      tag: 'Skor & Riskler'
    }
  };

  const lines = markdownText.split('\n');
  const chapters: ParsedReportChapter[] = [];
  const usedRomans = new Set<string>();
  let introLines: string[] = [];
  let currentHeader: { roman: string; title: string } | null = null;
  let currentBodyLines: string[] = [];

  const flushChapter = () => {
    if (!currentHeader) return;
    let romanKey = currentHeader.roman.toUpperCase();
    if (usedRomans.has(romanKey)) {
      romanKey = ROMAN_NUMERALS[chapters.length] || String(chapters.length + 1);
    }
    usedRomans.add(romanKey);
    const meta = CHAPTER_META[romanKey] || {
      id: `sec-analist-${romanKey.toLowerCase()}`,
      subtitle: 'Kurumsal Finansal ve Adli Değerlendirme',
      tag: `Bölüm ${romanKey}`
    };
    chapters.push({
      id: meta.id,
      roman: romanKey,
      title: currentHeader.title,
      subtitle: meta.subtitle,
      tag: meta.tag,
      body: currentBodyLines.join('\n').trim()
    });
  };

  for (const line of lines) {
    const h2Match = line.match(/^##\s+(?:(I{1,3}|IV|V|VI{1,3}|IX|X|[1-9]|10)[\.\:\-\s]+)?(.+)$/i);
    if (h2Match) {
      if (currentHeader) {
        flushChapter();
      }
      const rawNum = h2Match[1] ? h2Match[1].toUpperCase() : '';
      let roman = '';
      if (rawNum && /^\d+$/.test(rawNum)) {
        const arabicIdx = parseInt(rawNum, 10) - 1;
        roman = ROMAN_NUMERALS[arabicIdx] || rawNum;
      } else if (rawNum) {
        roman = rawNum;
      } else {
        roman = ROMAN_NUMERALS[chapters.length] || String(chapters.length + 1);
      }
      const rawTitle = h2Match[2].trim();
      currentHeader = { roman, title: rawTitle };
      currentBodyLines = [];
      if (introLines.length > 0 && chapters.length === 0) {
        currentBodyLines.push(...introLines, '');
        introLines = [];
      }
    } else {
      if (currentHeader) {
        currentBodyLines.push(line);
      } else {
        introLines.push(line);
      }
    }
  }

  if (currentHeader) {
    flushChapter();
  }

  if (chapters.length === 0) {
    return [
      {
        id: 'sec-analist-i',
        roman: 'I',
        title: 'KURUMSAL ARAŞTIRMA VE DEĞERLEME RAPORU',
        subtitle: 'Detaylı Finansal Tablo, Nakit Akışı ve Adil Değer Analizi',
        tag: 'Tam Rapor',
        body: markdownText.trim()
      }
    ];
  }

  return chapters;
}

export function isMeaningfulKapTargetText(rawText: string): boolean {
  const s = String(rawText || '').trim();
  if (s.length < 35) return false;
  if (/000,00|\bPpt\b/i.test(s)) return false;
  if (/^[\d.,\s%\-–/()]{4,}/.test(s)) return false;
  if (/^\d{1,4}\s+[\d.,]+/.test(s)) return false;
  if (/^[a-zçğıöşü\d.,%\-\s]+/.test(s) && !/^[A-ZÇĞİÖŞÜ]/.test(s)) return false;
  if (/(?:kontrol\s+gücünün\s+olup\s+olmadığını|işbu\s+finansal\s+tablolar|karşılaştırmalı\s+olarak|bilanço\s+sonrası\s+hususlara\s+ilişkin|Girişim\s+Sermayesi\s+Yatırım\s+Ortaklığı|konsolidasyon|TMS\s+\d+|TFRS\s+\d+|IFRS)/i.test(s)) {
    return false;
  }
  const numTokens = s.match(/\b\d+(?:[.,]\d+)?%?\b/g) || [];
  const wordTokens = s.match(/[A-Za-zÇĞİÖŞÜçğıöşü]{3,}/g) || [];
  if (numTokens.length >= 5 && wordTokens.length < numTokens.length * 1.5) return false;
  return true;
}

export function cleanKapExcerptForDisplay(rawExcerpt: string): string {
  let s = String(rawExcerpt || '').replace(/\s+/g, ' ').trim();
  if (/^\.\.\.[a-zçğıöşü]/i.test(s)) {
    const commaOrDot = s.search(/(?:\.\s+|,\s+)(?=[A-ZÇĞİÖŞÜ0-9])/);
    if (commaOrDot > 0 && commaOrDot < 90) {
      s = s.slice(commaOrDot + 2).trim();
    } else {
      s = s.replace(/^\.\.\.\S*\s*/, '').trim();
    }
  }
  s = s
    .replace(/\s+\d+\.\s+(?:Dönem\s+Sonrası|Önemli\s+Gelişmeler|Risk\s+Yönetimi|Sonuç|Giriş|Genel\s+Bilgiler)\b.*$/i, '')
    .replace(/\s+Not\s+\d+\s*[-–:].*$/i, '')
    .replace(/^[\d.,\s•\-–]+(?=[A-ZÇĞİÖŞÜ])/, '')
    .trim();
  if (s && !/[.!?…]$/.test(s) && s.length < 320) {
    s = s.replace(/\.\.\.$/, '').trim();
  }
  return s;
}

export function formatKapFindingForDisplay(f: any) {
  const excerpt = cleanKapExcerptForDisplay(f?.excerpt || '');
  const category = String(f?.category || '');
  const rawImpact = String(f?.impact || '').trim();
  const rawTitle = String(f?.title || '').trim();
  const rawSeverity = String(f?.severity || 'INFO').toUpperCase();

  const capexMatch = excerpt.match(/(\d+(?:[.,]\d+)?\s*(?:milyar|milyon)\s*(?:TL|USD|EUR))\s*(?:tutarında\s*)?(?:yatırım\s+harcama|yatırım)/i);
  const storeMatch = excerpt.match(/(?:net\s*)?(\d+)\s*(?:adet\s*)?(?:yeni\s*)?(mağaza|şube|hastane|tesis|fabrika|merkez)/i);
  const isCleanAuditText = /(?:sınırlı\s+denetimden\s+geçmiş|aykırı\s+bir\s+husus\s+tespit\s+edilmemiş|dikkatimizi\s+çeken\s+bir\s+husus\s+bulunmamaktadır|olumlu\s+görüş|işletmenin\s+sürekliliği\s+esasına\s+göre)/i.test(excerpt);
  const hasRealAuditWarning = /(?:şartlı\s+görüş|olumsuz\s+görüş|görüş\s+bildirmekten\s+kaçınma|sürekliliğine\s+ilişkin\s+önemli\s+belirsizlik)/i.test(excerpt);

  let effectiveSeverity = rawSeverity;
  if (category === 'AUDITOR_OPINION' && isCleanAuditText && !hasRealAuditWarning) {
    effectiveSeverity = 'POSITIVE';
  } else if (effectiveSeverity === 'INFO') {
    if (/(?:yeni\s+(?:mağaza|hastane|tesis|fabrika)|yatırım\s+harcaması|kapasite\s+artışı|artış|büyüme|ihracat|yeni\s+sözleşme)/i.test(excerpt) && !/(?:iptal|gecikme|zarar|düşüş)/i.test(excerpt)) {
      effectiveSeverity = 'POSITIVE';
    } else if (/(?:aleyh|ceza|vergi\s+tarhiyat|rehin|ipotek|kefalet|ortaklardan\s+alacak)/i.test(excerpt)) {
      effectiveSeverity = 'MEDIUM';
    }
  }

  let title = rawTitle;
  if (category === 'GUIDANCE_AND_CAPEX' && (storeMatch || capexMatch)) {
    const parts: string[] = [];
    if (storeMatch) parts.push(`${storeMatch[1]} Yeni ${storeMatch[2].charAt(0).toUpperCase() + storeMatch[2].slice(1)}`);
    if (capexMatch) parts.push(`${capexMatch[1]} Yatırım Harcaması`);
    if (parts.length > 0 && (/Görünümü|Yatırım Harcaması ve Büyüme/i.test(rawTitle) || rawTitle.length < 10)) {
      title = parts.join(' • ');
    }
  } else if (category === 'AUDITOR_OPINION' && isCleanAuditText && !hasRealAuditWarning) {
    title = 'Temiz Bağımsız Denetim / İnceleme Görüşü';
  }

  const isGenericImpact = !rawImpact || /kalitatif\s+dayanağını\s+oluşturur|güvenilirliği\s+ve\s+muhasebe\s+standartlarına|takyidat\s+oranını\s+ve\s+finansal\s+esnekliği|sermaye\s+tahsisi\s+şeffaflığı|karşılık\s+gideri\s+yaratma\s+potansiyeli/i.test(rawImpact);
  let impact = rawImpact;
  if (isGenericImpact) {
    if (category === 'GUIDANCE_AND_CAPEX') {
      const capNote = [storeMatch ? `${storeMatch[1]} yeni ${storeMatch[2]}` : '', capexMatch ? `${capexMatch[1]} yatırım` : ''].filter(Boolean).join(' ve ');
      impact = effectiveSeverity === 'MEDIUM'
        ? 'Olumsuz (Risk) — Operasyonel takvimdeki yavaşlama veya talep daralması önümüzdeki çeyrek ciro ve kârlılık beklentisini baskılayabilir.'
        : `Olumlu (Büyüme Fırsatı) — ${capNote ? `${capNote} adımı` : 'Kapasite ve yatırım genişlemesi'} şirketin satış hacmini büyütür ve orta vadeli ciro artışını destekler; ancak yatırım temposu kısa vadede serbest nakit akışını sınırlayabilir.`;
    } else if (category === 'AUDITOR_OPINION') {
      impact = hasRealAuditWarning
        ? 'Olumsuz (Kritik Risk) — Denetçi raporundaki şerh veya süreklilik belirsizliği bilanço güvenilirliğini doğrudan zedeler ve hisse üzerinde kalıcı iskonto gerektirir.'
        : 'Olumlu — Bağımsız denetim raporunda mali tabloları zedeleyen şerh veya olağandışı uyarı bulunmaması finansal veri güvenilirliğini doğrular.';
    } else if (category === 'LITIGATION_AND_TAX') {
      impact = effectiveSeverity === 'HIGH' || effectiveSeverity === 'MEDIUM'
        ? 'Olumsuz (Risk) — Aleyhte sonuçlanabilecek dava veya vergi cezası ek karşılık ayrılmasına ve bilançodan nakit çıkışına yol açabilir.'
        : 'Olumlu / Sınırlı Risk — Mevcut dava ve ihtilaf kayıtları şirket bilançosunu sarsacak ölçüde kritik bir karşılık baskısı göstermiyor.';
    } else if (category === 'COLLATERAL_AND_OFFBALANCE') {
      impact = effectiveSeverity === 'HIGH' || effectiveSeverity === 'MEDIUM'
        ? 'Dikkat (Bilanço Kısıtı) — Verilen rehin, ipotek ve teminatlar şirket varlıkları üzerinde yük oluşturarak yeni finansman esnekliğini daraltabilir.'
        : 'Dengeli — Bilanço dışı teminat ve rehin taahhütleri olağan ticari faaliyet sınırları içinde görünüyor.';
    } else {
      impact = effectiveSeverity === 'HIGH' || effectiveSeverity === 'MEDIUM'
        ? 'Olumsuz (Yönetişim Riski) — İlişkili taraflara yönelen alacak veya nakit akışı, şirket kaynağının ana faaliyet dışına sızma ihtimalini artırır.'
        : 'İzlenmeli — İlişkili taraf işlemleri olağan ticari çerçevede seyrediyor; vade ve faiz koşulları çeyreklik bilançolarda takip edilmeli.';
    }
  }

  let badgeText = 'OLUMLU • FIRSAT';
  let badgeClass = 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
  let borderLeftClass = 'border-l-emerald-400';
  if (effectiveSeverity === 'HIGH') {
    badgeText = 'OLUMSUZ • TEHLİKE';
    badgeClass = 'bg-rose-500/15 text-rose-300 border-rose-500/35';
    borderLeftClass = 'border-l-rose-500';
  } else if (effectiveSeverity === 'MEDIUM') {
    badgeText = 'DİKKAT • RİSK';
    badgeClass = 'bg-amber-500/15 text-amber-300 border-amber-500/35';
    borderLeftClass = 'border-l-amber-400';
  } else if (effectiveSeverity === 'INFO') {
    badgeText = 'İZLENMELİ • BİLANÇO';
    badgeClass = 'bg-slate-700/40 text-slate-200 border-slate-600/60';
    borderLeftClass = 'border-l-slate-400';
  }

  return {
    title,
    excerpt,
    impact,
    badgeText,
    badgeClass,
    borderLeftClass
  };
}
