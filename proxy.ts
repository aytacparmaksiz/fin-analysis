import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

function hasMalformedPercentEncoding(pathname: string): boolean {
  for (const segment of pathname.split('/')) {
    if (!segment) continue;
    try {
      decodeURIComponent(segment);
    } catch {
      return true;
    }
  }
  return false;
}

export function proxy(request: NextRequest) {
  let rawPathname = '';
  try {
    rawPathname = new URL(request.url).pathname;
  } catch {
    return NextResponse.json(
      { success: false, error: 'Geçersiz URL yapısı.' },
      { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
    );
  }

  if (hasMalformedPercentEncoding(rawPathname) || hasMalformedPercentEncoding(request.nextUrl.pathname)) {
    if (rawPathname.startsWith('/api/')) {
      return NextResponse.json(
        { success: false, error: 'Geçersiz URL kodlaması.' },
        { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }
    return NextResponse.rewrite(new URL('/__invalid_route_404', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon\\.ico).*)'],
};
