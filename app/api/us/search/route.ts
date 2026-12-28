import { NextResponse } from 'next/server';
import { searchSecTickers } from '@/lib/us/edgar-service';
import { checkRateLimitAsync } from '@/lib/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const rl = await checkRateLimitAsync(req, 'us_search', 60, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: 'Too many search requests.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
      );
    }

    const url = new URL(req.url);
    const q = (url.searchParams.get('q') || '').trim();
    if (!q) {
      return NextResponse.json({ success: true, results: [] });
    }

    const results = await searchSecTickers(q.slice(0, 40), 15);
    return NextResponse.json({ success: true, results });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'US ticker search failed.' },
      { status: 500 }
    );
  }
}
