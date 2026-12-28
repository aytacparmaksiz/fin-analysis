import { NextResponse } from 'next/server';
import { checkRateLimitAsync } from '@/lib/security';
import { isValidUsTicker, normalizeUsTicker } from '@/lib/us/us-security';
import {
  resolveCikForTicker,
  fetchSecCompanyFacts,
  fetchSecSubmissions,
} from '@/lib/us/edgar-service';
import {
  extractUsFinancialHistoryFromCompanyFacts,
  computeUsTtmFromHistory,
  normalizeUsHistoryForSplitsAndShares,
} from '@/lib/us/gaap-taxonomy';
import { fetchUsYahooChartQuote } from '@/lib/us/yahoo-service';
import { fetchUsTradingViewSnapshot } from '@/lib/us/us-market-service';
import { fetchUsMacroSnapshot } from '@/lib/us/us-macro-service';
import { resolveUsSectorProfile } from '@/lib/us/us-sectors';
import { computeUsNominalWacc } from '@/lib/us/us-wacc';
import { computeUsSbcAndYieldAudit } from '@/lib/us/us-fcf-sbc';
import { computeUsForensic4PillarAudit } from '@/lib/us/us-forensic';
import { computeUsValuation } from '@/lib/us/us-valuation';
import { computeUsSnowflake } from '@/lib/us/us-snowflake';
import { synthesizeUsInvestmentThesis } from '@/lib/us/us-thesis';
import type { UsCompanyProfile, UsTickerBundle, UsYahooQuoteData } from '@/lib/us/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 45;

export async function GET(req: Request) {
  try {
    const rl = await checkRateLimitAsync(req, 'us_ticker', 50, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: 'Çok fazla ABD hisse sorgusu gönderildi.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
      );
    }

    const url = new URL(req.url);
    const rawSymbol = url.searchParams.get('symbol') || '';
    const symbol = normalizeUsTicker(rawSymbol);

    if (!isValidUsTicker(symbol)) {
      return NextResponse.json(
        { success: false, error: 'Geçersiz ABD hisse kodu formatı (Örn: AAPL, NVDA, BRK-B).' },
        { status: 400 }
      );
    }

    const secEntry = await resolveCikForTicker(symbol);
    if (!secEntry) {
      return NextResponse.json(
        { success: false, error: `${symbol} için SEC EDGAR kaydı (CIK) bulunamadı.` },
        { status: 404 }
      );
    }

    const [companyFacts, submissions, yahooQuote, tvSnap, macro] = await Promise.all([
      fetchSecCompanyFacts(secEntry.cik),
      fetchSecSubmissions(secEntry.cik),
      fetchUsYahooChartQuote(symbol),
      fetchUsTradingViewSnapshot(symbol),
      fetchUsMacroSnapshot(),
    ]);

    if (!companyFacts) {
      return NextResponse.json(
        { success: false, error: `${symbol} için SEC XBRL finansal verisi alınamadı.` },
        { status: 502 }
      );
    }

    const rawExtracted = extractUsFinancialHistoryFromCompanyFacts(companyFacts);
    const rawTtm = computeUsTtmFromHistory(
      rawExtracted.annualHistory,
      rawExtracted.quarterlyHistory
    );

    const priceUsd =
      yahooQuote?.priceUsd && yahooQuote.priceUsd > 0
        ? yahooQuote.priceUsd
        : tvSnap?.priceUsd && tvSnap.priceUsd > 0
        ? tvSnap.priceUsd
        : 100;

    // Normalize pre-split historical shares & reconcile dual-class / ADR shares (e.g. BRK-B, GOOGL)
    const { ttm, annualHistory, quarterlyHistory } = normalizeUsHistoryForSplitsAndShares({
      ttm: rawTtm,
      annualHistory: rawExtracted.annualHistory,
      quarterlyHistory: rawExtracted.quarterlyHistory,
      splits: yahooQuote?.splits || [],
      priceUsd,
      marketCapUsd: tvSnap?.marketCapUsd ?? yahooQuote?.marketCapUsd ?? null,
      marketSharesOutstanding: tvSnap?.sharesOutstanding ?? null,
    });

    const shares = Math.max(1, ttm.diluted_shares ?? tvSnap?.sharesOutstanding ?? 1);
    const marketCapUsd =
      tvSnap?.marketCapUsd && tvSnap.marketCapUsd > 0
        ? tvSnap.marketCapUsd
        : yahooQuote?.marketCapUsd && yahooQuote.marketCapUsd > 0
        ? yahooQuote.marketCapUsd
        : priceUsd * shares;

    const sectorProfile = resolveUsSectorProfile(
      submissions?.sic,
      submissions?.sicDescription,
      submissions?.name || secEntry.title
    );

    const exchangeDisplay =
      tvSnap?.exchange || submissions?.exchange || yahooQuote?.exchangeName || 'NYSE/NASDAQ';

    const profile: UsCompanyProfile = {
      ticker: symbol,
      cik: secEntry.cik,
      name: submissions?.name || tvSnap?.name || secEntry.title || symbol,
      exchange: exchangeDisplay,
      sic: submissions?.sic || '',
      sicDescription: submissions?.sicDescription || '',
      sectorLabel: sectorProfile.sectorLabel,
      subSectorLabel: sectorProfile.subSectorLabel,
      archetype: sectorProfile.archetype,
      fiscalYearEnd: submissions?.fiscalYearEnd || '1231',
      website: submissions?.website,
    };

    const mergedQuote: UsYahooQuoteData = {
      ticker: symbol,
      priceUsd,
      previousCloseUsd: yahooQuote?.previousCloseUsd ?? null,
      changePct: tvSnap?.changePct ?? yahooQuote?.changePct ?? null,
      dayHigh: yahooQuote?.dayHigh ?? null,
      dayLow: yahooQuote?.dayLow ?? null,
      fiftyTwoWeekHigh: yahooQuote?.fiftyTwoWeekHigh ?? null,
      fiftyTwoWeekLow: yahooQuote?.fiftyTwoWeekLow ?? null,
      marketCapUsd,
      sharesOutstanding: tvSnap?.sharesOutstanding ?? shares,
      trailingDividendPerShareUsd: yahooQuote?.trailingDividendPerShareUsd ?? null,
      dividendYieldPct: tvSnap?.dividendYieldPct ?? null,
      beta: tvSnap?.beta1Y ?? yahooQuote?.beta ?? null,
      peTtmMarket: tvSnap?.peTtm ?? null,
      evEbitdaMarket: tvSnap?.evEbitdaTtm ?? null,
      pbMarket: tvSnap?.pbFq ?? null,
      forwardPe: tvSnap?.forwardPe ?? yahooQuote?.forwardPe ?? null,
      epsTtmMarket: tvSnap?.epsDilutedTtm ?? null,
      epsForwardNextFy: tvSnap?.epsForecastNextFy ?? null,
      analystTargetPriceUsd: tvSnap?.consensus?.targetAvg ?? yahooQuote?.analystTargetPriceUsd ?? null,
      consensus: tvSnap?.consensus ?? null,
      perf: tvSnap?.perf ?? null,
      splits: yahooQuote?.splits || [],
      dividendHistory: yahooQuote?.dividendHistory || [],
      monthlyPrices: yahooQuote?.monthlyPrices || [],
      currency: 'USD',
      exchangeName: exchangeDisplay,
      fetchedAt: new Date().toISOString(),
    };

    const wacc = computeUsNominalWacc({
      ttm,
      macro,
      damodaranIndustry: sectorProfile.damodaranIndustry,
      marketCapUsd,
      marketBeta: mergedQuote.beta,
      archetype: sectorProfile.archetype,
    });

    const sbcAndYield = computeUsSbcAndYieldAudit(
      ttm,
      annualHistory,
      marketCapUsd,
      sectorProfile.archetype
    );

    const forensic = computeUsForensic4PillarAudit(
      ttm,
      annualHistory,
      quarterlyHistory,
      wacc,
      sbcAndYield,
      sectorProfile.archetype,
      marketCapUsd
    );

    const valuation = computeUsValuation({
      priceUsd,
      ttm,
      annualHistory,
      sectorProfile,
      macro,
      wacc,
      sbcAudit: sbcAndYield,
      forensic,
      forwardPe: mergedQuote.forwardPe,
      marketCapOverrideUsd: marketCapUsd,
    });

    const snowflake = computeUsSnowflake({
      archetype: sectorProfile.archetype,
      ttm,
      annualHistory,
      quarterlyHistory,
      wacc,
      sbcAndYield,
      forensic,
      valuation,
      quote: mergedQuote,
    });

    const thesis = synthesizeUsInvestmentThesis({
      profile,
      ttm,
      wacc,
      sbcAndYield,
      forensic,
      valuation,
    });

    const bundle: UsTickerBundle = {
      profile,
      quote: mergedQuote,
      macro,
      ttm,
      annualHistory,
      quarterlyHistory,
      wacc,
      sbcAndYield,
      forensic,
      valuation,
      snowflake,
      thesis,
      filings: submissions?.filings || [],
      fetchedAt: new Date().toISOString(),
    };

    return NextResponse.json({ success: true, bundle });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'ABD hisse verisi işlenemedi.' },
      { status: 500 }
    );
  }
}
