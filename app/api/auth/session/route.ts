import { NextResponse } from 'next/server';
import { verifySupabaseAccessToken } from '@/lib/supabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store',
};

export async function GET(req: Request) {
  const authHeader = (req.headers.get('authorization') || '').trim();
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';

  if (!bearerToken) {
    return NextResponse.json(
      { authenticated: false, user: null },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  const verified = await verifySupabaseAccessToken(bearerToken);
  if (!verified.valid) {
    return NextResponse.json(
      { authenticated: false, user: null },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    {
      authenticated: true,
      user: {
        id: verified.userId,
        email: verified.email,
        role: verified.role || 'investor',
      },
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
