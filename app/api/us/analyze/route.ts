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
    const rl = await checkRateLimitAsync(req, 'us_analyze', 20, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Çok fazla ABD hisse analizi isteği gönderildi.', retryAfter: rl.retryAfterSec },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
      );
    }

    const auth = await authorizeApiMutationAsync(req);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.reason || 'Yetkisiz istek.' }, { status: auth.status });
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
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey || apiKey === 'your_gemini_api_key_here') {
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
      ruleOf40Pct: bundle.valuation.ruleOf40Pct,
      multiples: bundle.valuation.multiples,
      wacc: bundle.wacc,
      sbcAndYield: bundle.sbcAndYield,
      forensic: {
        roicPct: bundle.forensic.roicPct,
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
      recentFilings: bundle.filings.slice(0, 6).map((f) => ({ form: f.form, filingDate: f.filingDate })),
    };

    const systemInstruction = `Sen Wall Street standartlarında çalışan kıdemli bir ABD Hisse Senedi (NYSE/NASDAQ) Kurumsal Analisti ve Adli Denetçisisin.
Görevin: Verilen SEC EDGAR XBRL (US GAAP), Nominal USD WACC, SBC-Düzeltmeli FCF, Buyback Yield ve 4-Pillar Forensic Matrix verilerine dayanarak Türkçe, soğuk, rakamsal ve kurumsal bir değerleme raporu yazmak.

KESİN KURALLAR:
1. SADECE ABD piyasaları (NYSE/NASDAQ), USD ($), SEC 10-K/10-Q/8-K, US GAAP, 10Y US Treasury ve Nominal USD WACC çerçevesinde yaz.
2. Çıktıda verilen deterministik sayıları, PV İçsel Değeri ($${bundle.valuation.pvFairValueUsd.toFixed(2)}), 12A Hedef Fiyatı ($${bundle.valuation.targetPrice12mUsd.toFixed(2)}), Skoru (${bundle.valuation.score}/100) ve Nihai Kararı (${bundle.valuation.finalDecision}) AYNEN koru; asla değiştirme.
3. "SBC-Düzeltmeli FCF (Owner Earnings)" ile GAAP FCF arasındaki farkı ve "Net Buyback Yield + Temettü Verimi = Total Shareholder Yield" analizini mutlaka derinlemesine yorumla.
4. "4 Boyutlu Adli Stres Matrisi (4-Pillar Forensic Matrix)" başlığı altında 4 boyutu (Kârlılık Trendi, ROIC vs Nominal USD WACC EVA Makası, Nakit Akışı Kaynak Ayrıştırması, Bilanço Sağlığı) rakamlarla denetle.
5. "Kırmızı Takım — Ayı Senaryosu & Değer Tuzağı Riskleri" başlığı altında en az 3 somut, sayısal gerekçe sun.
6. Sıfır göz boyama (no sugarcoating): doğrudan finansal gerçekleri, çelişkileri ve sermaye erozyonu/seyreltme risklerini yaz.`;

    const cacheKey = `us_report_${ticker}_${computeContentHash(JSON.stringify(promptPayload))}`;

    try {
      const llmRes = await generateWithRateLimitAndBackoff({
        ai,
        cacheKey,
        maxAttempts: 3,
        attemptTimeoutMs: 14000,
        baseParams: {
          contents: `Aşağıdaki doğrulanmış US GAAP finansal ve adli veri setini kullanarak kurumsal Türkçe analist raporunu oluştur:\n\n${JSON.stringify(promptPayload)}`,
          config: {
            systemInstruction,
            temperature: 0.2,
          },
        },
      });

      const reportText = (llmRes?.text || '').trim();
      if (reportText.length > 200) {
        return NextResponse.json({
          success: true,
          ticker,
          report: reportText,
          source: llmRes.fromCache ? 'gemini-cache' : 'gemini-us-analyst',
        });
      }
    } catch {
      // Fall back cleanly to deterministic US report
    }

    return NextResponse.json({
      success: true,
      ticker,
      report: fallbackReport,
      source: 'deterministic-us-fallback',
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'US analiz raporu oluşturulamadı.' },
      { status: 500 }
    );
  }
}
