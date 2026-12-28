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
} from '@/lib/us/gaap-taxonomy';
import { fetchUsYahooChartQuote } from '@/lib/us/yahoo-service';
import { fetchUsMacroSnapshot } from '@/lib/us/us-macro-service';
import { resolveUsSectorProfile } from '@/lib/us/us-sectors';
import { computeUsNominalWacc } from '@/lib/us/us-wacc';
import { computeUsSbcAndYieldAudit } from '@/lib/us/us-fcf-sbc';
import { computeUsForensic4PillarAudit } from '@/lib/us/us-forensic';
import { computeUsValuation } from '@/lib/us/us-valuation';
import type { UsCompanyProfile, UsTickerBundle } from '@/lib/us/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 45;

export async function GET(req: Request) {
  try {
    const rl = await checkRateLimitAsync(req, 'us_ticker', 40, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: 'Too many US ticker requests.' },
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

    const [companyFacts, submissions, yahooQuote, macro] = await Promise.all([
      fetchSecCompanyFacts(secEntry.cik),
      fetchSecSubmissions(secEntry.cik),
      fetchUsYahooChartQuote(symbol),
      fetchUsMacroSnapshot(),
    ]);

    if (!companyFacts) {
      return NextResponse.json(
        { success: false, error: `${symbol} için SEC XBRL finansal verisi alınamadı.` },
        { status: 502 }
      );
    }

    const { annualHistory, quarterlyHistory } = extractUsFinancialHistoryFromCompanyFacts(companyFacts);
    const ttm = computeUsTtmFromHistory(annualHistory, quarterlyHistory);

    const priceUsd = yahooQuote?.priceUsd && yahooQuote.priceUsd > 0 ? yahooQuote.priceUsd : 100;
    const shares = Math.max(1, ttm.diluted_shares ?? 1);
    const marketCapUsd =
      yahooQuote?.marketCapUsd && yahooQuote.marketCapUsd > 0
        ? yahooQuote.marketCapUsd
        : priceUsd * shares;

    const sectorProfile = resolveUsSectorProfile(
      submissions?.sic,
      submissions?.sicDescription,
      submissions?.name || secEntry.title
    );

    const profile: UsCompanyProfile = {
      ticker: symbol,
      cik: secEntry.cik,
      name: submissions?.name || secEntry.title || symbol,
      exchange: submissions?.exchange || yahooQuote?.exchangeName || 'NYSE/NASDAQ',
      sic: submissions?.sic || '',
      sicDescription: submissions?.sicDescription || '',
      sectorLabel: sectorProfile.sectorLabel,
      archetype: sectorProfile.archetype,
      fiscalYearEnd: submissions?.fiscalYearEnd || '1231',
      website: submissions?.website,
    };

    const wacc = computeUsNominalWacc({
      ttm,
      macro,
      damodaranIndustry: sectorProfile.damodaranIndustry,
      marketCapUsd,
      marketBeta: yahooQuote?.beta ?? null,
    });

    const sbcAndYield = computeUsSbcAndYieldAudit(ttm, annualHistory, marketCapUsd);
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
      forwardPe: yahooQuote?.forwardPe ?? null,
    });

    const bundle: UsTickerBundle = {
      profile,
      quote: yahooQuote || {
        ticker: symbol,
        priceUsd,
        previousCloseUsd: null,
        changePct: null,
        fiftyTwoWeekHigh: null,
        fiftyTwoWeekLow: null,
        marketCapUsd,
        trailingDividendPerShareUsd: null,
        beta: null,
        forwardPe: null,
        analystTargetPriceUsd: null,
        currency: 'USD',
        exchangeName: profile.exchange,
        fetchedAt: new Date().toISOString(),
      },
      macro,
      ttm,
      annualHistory,
      quarterlyHistory,
      wacc,
      sbcAndYield,
      forensic,
      valuation,
      filings: submissions?.filings || [],
      fetchedAt: new Date().toISOString(),
    };

    return NextResponse.json({ success: true, bundle });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'US ticker verisi işlenemedi.' },
      { status: 500 }
    );
  }
}
