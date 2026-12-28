import { NextResponse } from 'next/server';
import { checkRateLimitAsync } from '@/lib/security';
import { isValidUsTicker, normalizeUsTicker } from '@/lib/us/us-security';
import { fetchUsCockpitCardData } from '@/lib/us/us-market-service';
import type { UsCockpitChartRange } from '@/lib/us/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_RANGES = new Set<UsCockpitChartRange>(['1G', '1H', '1A', '1Y']);

export async function GET(req: Request) {
  try {
    const rl = await checkRateLimitAsync(req, 'us_cockpit_card', 90, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: 'Çok fazla grafik kartı isteği.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
      );
    }

    const url = new URL(req.url);
    const ticker = normalizeUsTicker(url.searchParams.get('ticker') || '');
    if (!isValidUsTicker(ticker)) {
      return NextResponse.json(
        { success: false, error: 'Geçersiz ABD hisse kodu.' },
        { status: 400 }
      );
    }

    const rawRange = (url.searchParams.get('range') || '1G').toUpperCase() as UsCockpitChartRange;
    const range: UsCockpitChartRange = VALID_RANGES.has(rawRange) ? rawRange : '1G';

    const card = await fetchUsCockpitCardData(ticker, range);
    if (!card) {
      return NextResponse.json(
        { success: false, error: `${ticker} için fiyat verisi alınamadı.` },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, card });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Kart verisi alınamadı.' },
      { status: 500 }
    );
  }
}
