import { NextResponse } from 'next/server';
import { fetchUsMacroSnapshot } from '@/lib/us/us-macro-service';
import { checkRateLimitAsync } from '@/lib/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const rl = await checkRateLimitAsync(req, 'us_cockpit', 60, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: 'Too many cockpit requests.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
      );
    }

    const macro = await fetchUsMacroSnapshot();
    return NextResponse.json({ success: true, macro });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'US cockpit data failed.' },
      { status: 500 }
    );
  }
}
