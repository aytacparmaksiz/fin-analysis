import { NextResponse } from 'next/server';
import { getMarketCockpitOverview } from '@/lib/cockpit-service';
import { fetchAllIsYatirimMultiples } from '@/lib/isyatirim-service';
import { fetchLiveBistPrice } from '@/lib/bist-service';
import { getSupabaseForAuthorizedWrite, isSupabaseConfigured } from '@/lib/supabase';
import { checkRateLimitAsync, constantTimeEqual, isValidTicker, normalizeTicker } from '@/lib/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store',
};

function authorizeCronRequest(req: Request): { authorized: boolean; status: number; reason?: string } {
  const cronSecret = (process.env.CRON_SECRET || '').trim();
  const apiSecret = (process.env.API_SECRET_KEY || process.env.ADMIN_API_TOKEN || '').trim();

  const authHeader = (req.headers.get('authorization') || '').trim();
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
  const apiKeyHeader = (req.headers.get('x-api-key') || '').trim();
  const presented = bearerToken || apiKeyHeader;

  if (!cronSecret && !apiSecret) {
    return {
      authorized: false,
      status: 401,
      reason: 'CRON_SECRET veya API_SECRET_KEY sunucu ortamında yapılandırılmamış.',
    };
  }

  if (presented) {
    if (cronSecret && constantTimeEqual(presented, cronSecret)) {
      return { authorized: true, status: 200 };
    }
    if (apiSecret && constantTimeEqual(presented, apiSecret)) {
      return { authorized: true, status: 200 };
    }
  }

  return {
    authorized: false,
    status: 401,
    reason: 'Yetkisiz zamanlanmış görev çağrısı.',
  };
}

async function runMarketSync(req: Request) {
  const rl = await checkRateLimitAsync(req, 'cron_sync_market', 12, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Cron hız sınırına ulaşıldı.', retryAfter: rl.retryAfterSec },
      { status: 429, headers: { ...NO_STORE_HEADERS, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const auth = authorizeCronRequest(req);
  if (!auth.authorized) {
    return NextResponse.json(
      { ok: false, error: auth.reason || 'Yetkisiz istek.' },
      { status: auth.status, headers: NO_STORE_HEADERS }
    );
  }

  const errors: string[] = [];
  let indicesRefreshed = 0;
  let multiplesCount = 0;
  let reportsChecked = 0;
  let reportsUpdated = 0;

  // 1. Piyasa endeksleri (XU100, XU30, XAU, XAG) ve İş Yatırım çarpan tablosunu paralel tazele
  const [cockpitRes, multiplesRes] = await Promise.allSettled([
    getMarketCockpitOverview(true),
    fetchAllIsYatirimMultiples(),
  ]);

  if (cockpitRes.status === 'fulfilled') {
    indicesRefreshed = Array.isArray(cockpitRes.value?.indices) ? cockpitRes.value.indices.length : 0;
  } else {
    errors.push(`Kokpit endeks senkronizasyonu başarısız: ${String(cockpitRes.reason?.message || cockpitRes.reason || 'Bilinmeyen hata')}`);
  }

  if (multiplesRes.status === 'fulfilled' && multiplesRes.value) {
    multiplesCount = Object.keys(multiplesRes.value).length;
  } else if (multiplesRes.status === 'rejected') {
    errors.push(`İş Yatırım çarpan senkronizasyonu başarısız: ${String(multiplesRes.reason?.message || multiplesRes.reason || 'Bilinmeyen hata')}`);
  }

  // 2. Supabase kayıtlı en eski güncellenmiş en fazla 5 hissenin canlı fiyatını güncelle
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseForAuthorizedWrite();
    if (supabase) {
      try {
        const { data: rows, error: selErr } = await supabase
          .from('valuation_reports')
          .select('id, ticker, price, updated_at, extracted_data')
          .order('updated_at', { ascending: true, nullsFirst: true })
          .limit(20);

        if (selErr) {
          errors.push(`Supabase rapor sorgusu hatası: ${selErr.message}`);
        } else if (Array.isArray(rows) && rows.length > 0) {
          const seenTickers = new Set<string>();
          const targetRows: typeof rows = [];
          for (const row of rows) {
            const sym = normalizeTicker(row?.ticker);
            if (!sym || !isValidTicker(sym) || seenTickers.has(sym)) continue;
            seenTickers.add(sym);
            targetRows.push(row);
            if (targetRows.length >= 5) break;
          }

          reportsChecked = targetRows.length;
          const nowIso = new Date().toISOString();

          for (const row of targetRows) {
            const sym = normalizeTicker(row.ticker);
            try {
              const live = await fetchLiveBistPrice(sym);
              if (live && typeof live.price === 'number' && live.price > 0 && !live.isFallback) {
                const nextPriceStr = live.price.toFixed(2);
                const prevExtracted = row.extracted_data && typeof row.extracted_data === 'object' ? row.extracted_data : {};
                const nextExtracted = {
                  ...prevExtracted,
                  current_price: live.price,
                  saved_at: nowIso,
                };
                const { error: updErr } = await supabase
                  .from('valuation_reports')
                  .update({
                    price: nextPriceStr,
                    updated_at: nowIso,
                    extracted_data: nextExtracted,
                  })
                  .eq('id', row.id);

                if (updErr) {
                  errors.push(`${sym} fiyat güncelleme hatası: ${updErr.message}`);
                } else {
                  reportsUpdated++;
                }
              }
            } catch (tickerErr: any) {
              errors.push(`${sym} canlı fiyat çekilemedi: ${String(tickerErr?.message || tickerErr || 'hata')}`);
            }
          }
        }
      } catch (dbErr: any) {
        errors.push(`Veritabanı senkronizasyon hatası: ${String(dbErr?.message || dbErr || 'hata')}`);
      }
    }
  }

  return NextResponse.json(
    {
      ok: true,
      syncedAt: new Date().toISOString(),
      indicesRefreshed,
      multiplesCount,
      reportsChecked,
      reportsUpdated,
      errors,
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}

export async function GET(req: Request) {
  return runMarketSync(req);
}

export async function POST(req: Request) {
  return runMarketSync(req);
}
