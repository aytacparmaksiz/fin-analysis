import { GoogleGenAI } from '@google/genai';
import { NextResponse } from 'next/server';
import {
  authorizeApiMutationAsync,
  checkRateLimitAsync,
  readBoundedJsonBody,
} from '@/lib/security';
import { generateWithRateLimitAndBackoff, computeContentHash } from '@/lib/gemini';
import { isValidUsTicker, normalizeUsTicker } from '@/lib/us/us-security';
import { generateUsAlgorithmicReportMarkdown } from '@/lib/us/us-valuation';
import type { UsTickerBundle } from '@/lib/us/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const rl = await checkRateLimitAsync(req, 'us_analyze', 25, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Çok fazla ABD hisse analizi isteği gönderildi.', retryAfter: rl.retryAfterSec },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
      );
    }

    const parsed = await readBoundedJsonBody(req, 4 * 1024 * 1024);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }

    const body = parsed.data || {};
    const bundle = body.bundle as UsTickerBundle | undefined;
    const ticker = normalizeUsTicker(bundle?.profile?.ticker || body.ticker);

    if (!isValidUsTicker(ticker) || !bundle?.valuation || !bundle?.forensic) {
      return NextResponse.json(
        { error: 'Geçersiz ABD hisse kodu veya eksik US GAAP veri paketi.' },
        { status: 400 }
      );
    }

    const fallbackReport = generateUsAlgorithmicReportMarkdown(bundle);
    const auth = await authorizeApiMutationAsync(req);
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();

    if (!auth.authorized || !apiKey || apiKey === 'your_gemini_api_key_here') {
      return NextResponse.json({
        success: true,
        ticker,
        report: fallbackReport,
        source: 'deterministic-us-engine',
      });
    }

    const ai = new GoogleGenAI({ apiKey });
    const promptPayload = {
      ticker: bundle.profile.ticker,
      name: bundle.profile.name,
      exchange: bundle.profile.exchange,
      sectorLabel: bundle.profile.sectorLabel,
      subSectorLabel: bundle.profile.subSectorLabel,
      archetype: bundle.profile.archetype,
      priceUsd: bundle.valuation.currentPriceUsd,
      pvFairValueUsd: bundle.valuation.pvFairValueUsd,
      targetPrice12mUsd: bundle.valuation.targetPrice12mUsd,
      bearPriceUsd: bundle.valuation.bearPriceUsd,
      bullPriceUsd: bundle.valuation.bullPriceUsd,
      upsidePct: bundle.valuation.upsidePct,
      marginOfSafetyPct: bundle.valuation.marginOfSafetyPct,
      score: bundle.valuation.score,
      finalDecision: bundle.valuation.finalDecision,
      overrideReason: bundle.valuation.overrideReason,
      modelName: bundle.valuation.modelName,
      dcfSummary: bundle.valuation.dcfSummary,
      probabilistic: bundle.valuation.probabilistic,
      ruleOf40Pct: bundle.valuation.ruleOf40Pct,
      multiples: bundle.valuation.multiples,
      consensus: bundle.quote?.consensus,
      wacc: bundle.wacc,
      sbcAndYield: bundle.sbcAndYield,
      forensic: {
        roicPct: bundle.forensic.roicPct,
        roePct: bundle.forensic.roePct,
        evaSpreadPct: bundle.forensic.evaSpreadPct,
        isCapitalErosion: bundle.forensic.isCapitalErosion,
        wcShareOfOcfPct: bundle.forensic.wcShareOfOcfPct,
        isWcValueTrap: bundle.forensic.isWcValueTrap,
        netDebtToEbitda: bundle.forensic.netDebtToEbitda,
        goodwillToAssetsPct: bundle.forensic.goodwillToAssetsPct,
        piotroskiScore: bundle.forensic.piotroskiScore,
        altmanZScore: bundle.forensic.altmanZScore,
        valueTrapSeverity: bundle.forensic.valueTrapSeverity,
        pillars: bundle.forensic.pillars,
        bearCaseRisks: bundle.forensic.bearCaseRisks,
      },
      ttm: bundle.ttm,
      recentQuarters: bundle.quarterlyHistory.slice(-4),
      annualHistory: bundle.annualHistory.slice(-4),
    };

    const precomputedScorecard = (bundle.valuation.scorecard || [])
      .map((s) => `| ${s.category} | ${s.score} | ${s.maxScore} | ${s.reason} |`)
      .join('\n');

    const systemInstruction = `Sen Goldman Sachs ve Morgan Stanley standartlarında çalışan kıdemli bir ABD Hisse Senedi (NYSE/NASDAQ) Kurumsal Araştırma Analistisin.
Görevin: Verilen SEC EDGAR XBRL (US GAAP), Nominal USD WACC, SBC-Düzeltmeli FCF, Sloan Tahakkuk Oranı, DuPont ve 4 Boyutlu Adli Matris verilerine dayanarak Türkçe, sade, rakamsal ve kurumsal bir değerleme raporu yazmak.
HER BÖLÜMDE MUTLAKA ANALİTİK HÜKÜM (OLUMLU / TEMKİNLİ / OLUMSUZ) VER: Yalnızca ham rakam yazıp bırakma.

KESİN KURALLAR:
1. Raporu TAM OLARAK aşağıdaki 6 Romen rakamlı başlık ve kapanış bloğuyla üret (ek selamlama veya YZ'ye özgü cümleler yazma):
## I. YÖNETİCİ ÖZETİ VE YATIRIM TEZİ
## II. KÂR KALİTESİ VE NAKİT AKIŞI TEŞHİSİ (OCF, Sloan Oranı ve SBC-Düzeltmeli FCF)
## III. SEKTÖREL REKABET VE DU PONT ANALİZİ (5 Aşamalı ROE Ayrıştırması)
## IV. SERMAYE MALİYETİ (NOMİNAL USD WACC) VE DEĞERLEME MODELİ (ROIC vs. USD WACC)
## V. DEĞER SÜRÜCÜLERİ, OPERASYONEL KALDIRAÇ VE HASSASİYET ANALİZİ
## VI. YATIRIM RİSKLERİ, PUANLAMA KARNESİ, KATALİZÖRLER VE NİHAİ KARAR

2. VI. bölümde aşağıdaki hazır 4x25 puanlama tablosunu AYNEN kullan, ardından en az 3 somut sayısal Kırmızı Takım riski yaz ve raporu tam olarak şu 4 satırla bitir:
| Metrik | Puan | Max | Gerekçe |
| :--- | :--- | :--- | :--- |
${precomputedScorecard}
| **Toplam Puan** | **${bundle.valuation.score}** | **100** | ${bundle.valuation.finalDecision} kararı |

### Analist Kararı: ${bundle.valuation.finalDecision}
**Yatırım Tezi:** ...
**Kilit Katalizörler:** ...
**Riskler & Emniyet Marjı:** ...

3. SADECE ABD piyasaları (NYSE/NASDAQ), USD ($), SEC 10-K/10-Q/8-K, US GAAP, ABD 10Y Hazine Tahvili ve Nominal USD WACC çerçevesinde yaz.
4. Deterministik sayıları (PV: $${bundle.valuation.pvFairValueUsd.toFixed(2)}, 12A Hedef: $${bundle.valuation.targetPrice12mUsd.toFixed(2)}, Skor: ${bundle.valuation.score}/100, Karar: ${bundle.valuation.finalDecision}) AYNEN koru.`;

    const cacheKey = `us_report_v3_${ticker}_${computeContentHash(JSON.stringify(promptPayload))}`;

    try {
      const llmRes = await generateWithRateLimitAndBackoff({
        ai,
        cacheKey,
        maxAttempts: 2,
        attemptTimeoutMs: 14000,
        baseParams: {
          contents: `Doğrulanmış US GAAP finansal veri seti:\n\n${JSON.stringify(promptPayload)}`,
          config: {
            systemInstruction,
            temperature: 0.15,
          },
        },
      });

      const reportText = (llmRes?.text || '').trim();
      if (
        reportText.length > 350 &&
        reportText.includes('## I.') &&
        reportText.includes('## VI.') &&
        reportText.includes('Analist Kararı:')
      ) {
        return NextResponse.json({
          success: true,
          ticker,
          report: reportText,
          source: llmRes.fromCache ? 'cache' : 'analyst-engine',
        });
      }
    } catch {
      // Fall back cleanly to deterministic 7-chapter US report
    }

    return NextResponse.json({
      success: true,
      ticker,
      report: fallbackReport,
      source: 'deterministic-us-engine',
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'ABD analiz raporu oluşturulamadı.' },
      { status: 500 }
    );
  }
}
