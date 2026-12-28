import { NextResponse } from 'next/server';
import { fetchUsCockpitOverview } from '@/lib/us/us-market-service';
import { checkRateLimitAsync } from '@/lib/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const rl = await checkRateLimitAsync(req, 'us_cockpit', 60, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: 'Çok fazla kokpit isteği gönderildi.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
      );
    }

    const url = new URL(req.url);
    const force = url.searchParams.get('refresh') === 'true';
    const overview = await fetchUsCockpitOverview(force);

    return NextResponse.json({
      success: true,
      ...overview,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'ABD piyasa verileri alınamadı.' },
      { status: 500 }
    );
  }
}
