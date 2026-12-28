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

    const systemInstruction = `Sen Wall Street standartlarında çalışan kıdemli bir ABD Hisse Senedi (NYSE/NASDAQ) Kurumsal Analistisin.
Görevin: Verilen SEC EDGAR XBRL (US GAAP), Nominal USD WACC, SBC-Düzeltmeli FCF, Hissedar Getirisi (Buyback + Temettü) ve 4 Boyutlu Adli Matris verilerine dayanarak Türkçe, sade, rakamsal ve kurumsal bir değerleme raporu yazmak.

KESİN KURALLAR:
1. Raporu TAM OLARAK aşağıdaki 7 Romen rakamlı başlıkla üret (ek giriş/çıkış cümlesi veya selamlama yazma):
## I. Yönetici Özeti ve Değerleme Kararı
## II. Gelir Tablosu, Marj Dinamikleri ve Büyüme Kalitesi
## III. Sermaye Verimliliği, Nominal USD WACC ve EVA Analizi
## IV. Nakit Akışı Ayrıştırması ve SBC (Hisse Bazlı Ödeme) Denetimi
## V. Bilanço Sağlığı, Kaldıraç ve Likidite Yapısı
## VI. İçsel Değerleme Modeli, Çarpanlar ve Senaryo Analizi
## VII. Kırmızı Takım — Ayı Senaryosu ve Tezi Bozan Riskler
2. SADECE ABD piyasaları (NYSE/NASDAQ), USD ($), SEC 10-K/10-Q/8-K, US GAAP, ABD 10Y Hazine Tahvili ve Nominal USD WACC çerçevesinde yaz.
3. Çıktıda verilen deterministik sayıları, PV İçsel Değeri ($${bundle.valuation.pvFairValueUsd.toFixed(2)}), 12A Hedef Fiyatı ($${bundle.valuation.targetPrice12mUsd.toFixed(2)}), Skoru (${bundle.valuation.score}/100) ve Nihai Kararı (${bundle.valuation.finalDecision}) AYNEN koru; asla değiştirme.
4. "VII. Kırmızı Takım" altında en az 3 somut, sayısal ayı senaryosu gerekçesi sun.
5. Asla kendinden bahsetme, gereksiz sıfat veya süslü laf kalabalığı yapma; doğrudan soğuk finansal analiz sun.`;

    const cacheKey = `us_report_v2_${ticker}_${computeContentHash(JSON.stringify(promptPayload))}`;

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
      if (reportText.length > 350 && reportText.includes('## I.') && reportText.includes('## VII.')) {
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
