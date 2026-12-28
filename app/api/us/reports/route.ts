import { NextResponse } from 'next/server';
import { getSupabase, getSupabaseForAuthorizedWrite, isSupabaseConfigured } from '@/lib/supabase';
import {
  authorizeApiMutationAsync,
  checkRateLimitAsync,
  isValidReportId,
  readBoundedJsonBody,
} from '@/lib/security';
import { isValidUsTicker, normalizeUsTicker } from '@/lib/us/us-security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store' };

function isMissingTableError(err: any): boolean {
  const code = String(err?.code || '');
  const msg = String(err?.message || '').toLowerCase();
  return code === '42P01' || code === 'PGRST205' || msg.includes('us_valuation_reports');
}

function mapRow(row: any) {
  return {
    id: row.id,
    ticker: row.ticker,
    cik: row.cik,
    companyName: row.company_name,
    exchange: row.exchange,
    sectorArchetype: row.sector_archetype,
    sectorLabel: row.sector_label,
    priceUsd: Number(row.price_usd),
    fairValueUsd: Number(row.fair_value_usd),
    targetPrice12mUsd: Number(row.target_price_12m_usd),
    upsidePct: row.upside_pct !== null ? Number(row.upside_pct) : 0,
    waccUsdPct: row.wacc_usd_pct !== null ? Number(row.wacc_usd_pct) : 0,
    roicPct: row.roic_pct !== null ? Number(row.roic_pct) : null,
    sbcToRevenuePct: row.sbc_to_revenue_pct !== null ? Number(row.sbc_to_revenue_pct) : null,
    totalShareholderYieldPct:
      row.total_shareholder_yield_pct !== null ? Number(row.total_shareholder_yield_pct) : null,
    decision: row.decision,
    score: Number(row.score),
    period: row.period,
    report: row.report,
    bundle: row.extracted_data,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function GET(req: Request) {
  try {
    const rl = await checkRateLimitAsync(req, 'us_reports_get', 100, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, message: 'Çok fazla istek.' },
        { status: 429, headers: { ...NO_STORE_HEADERS, 'Retry-After': String(rl.retryAfterSec) } }
      );
    }

    const supabase = getSupabase();
    if (!supabase || !isSupabaseConfigured()) {
      return NextResponse.json(
        { success: true, reports: [], isCloudConfigured: false },
        { headers: NO_STORE_HEADERS }
      );
    }

    const url = new URL(req.url);
    const rawTicker = url.searchParams.get('ticker');
    let query = supabase
      .from('us_valuation_reports')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(200);

    if (rawTicker) {
      const clean = normalizeUsTicker(rawTicker);
      if (!isValidUsTicker(clean)) {
        return NextResponse.json(
          { success: false, message: 'Geçersiz ABD hisse kodu.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      query = query.eq('ticker', clean);
    }

    const { data, error } = await query;
    if (error) {
      if (isMissingTableError(error)) {
        return NextResponse.json(
          { success: true, reports: [], isCloudConfigured: false },
          { headers: NO_STORE_HEADERS }
        );
      }
      return NextResponse.json(
        { success: false, message: error.message },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        reports: (data || []).map(mapRow),
        isCloudConfigured: true,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || 'US raporları yüklenemedi.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: Request) {
  try {
    const rl = await checkRateLimitAsync(req, 'us_reports_post', 40, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, message: 'Çok fazla kayıt isteği.' },
        { status: 429, headers: { ...NO_STORE_HEADERS, 'Retry-After': String(rl.retryAfterSec) } }
      );
    }

    const auth = await authorizeApiMutationAsync(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, message: auth.reason || 'Yetkisiz istek.' },
        { status: auth.status, headers: NO_STORE_HEADERS }
      );
    }

    const parsed = await readBoundedJsonBody(req, 4 * 1024 * 1024);
    if (!parsed.ok) {
      return NextResponse.json(
        { success: false, message: parsed.error },
        { status: parsed.status, headers: NO_STORE_HEADERS }
      );
    }

    const body = parsed.data || {};
    const ticker = normalizeUsTicker(body.ticker);
    if (!isValidUsTicker(ticker) || !isValidReportId(body.id)) {
      return NextResponse.json(
        { success: false, message: 'Geçersiz ABD hisse kodu veya rapor ID.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const supabase = getSupabaseForAuthorizedWrite();
    if (!supabase || !isSupabaseConfigured()) {
      return NextResponse.json(
        { success: true, savedLocallyOnly: true, isCloudConfigured: false },
        { headers: NO_STORE_HEADERS }
      );
    }

    const nowIso = new Date().toISOString();
    const row = {
      id: body.id,
      ticker,
      cik: String(body.cik || ''),
      company_name: String(body.companyName || ticker),
      exchange: String(body.exchange || 'NYSE/NASDAQ'),
      sector_archetype: String(body.sectorArchetype || 'US_CORE'),
      sector_label: String(body.sectorLabel || ''),
      price_usd: Number(body.priceUsd || 0),
      fair_value_usd: Number(body.fairValueUsd || 0),
      target_price_12m_usd: Number(body.targetPrice12mUsd || 0),
      upside_pct: Number(body.upsidePct || 0),
      wacc_usd_pct: Number(body.waccUsdPct || 0),
      roic_pct: body.roicPct ?? null,
      sbc_to_revenue_pct: body.sbcToRevenuePct ?? null,
      total_shareholder_yield_pct: body.totalShareholderYieldPct ?? null,
      decision: String(body.decision || 'NÖTR'),
      score: Math.round(Number(body.score || 50)),
      period: String(body.period || 'TTM'),
      report: String(body.report || ''),
      extracted_data: body.bundle || {},
      updated_at: nowIso,
    };

    const { error } = await supabase.from('us_valuation_reports').upsert(row, { onConflict: 'id' });
    if (error) {
      if (isMissingTableError(error)) {
        return NextResponse.json(
          { success: true, savedLocallyOnly: true, isCloudConfigured: false },
          { headers: NO_STORE_HEADERS }
        );
      }
      return NextResponse.json(
        { success: false, message: error.message },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: true, isCloudConfigured: true, updatedAt: nowIso },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || 'Kayıt başarısız.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const auth = await authorizeApiMutationAsync(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, message: auth.reason || 'Yetkisiz silme isteği.' },
        { status: auth.status, headers: NO_STORE_HEADERS }
      );
    }

    const url = new URL(req.url);
    const id = (url.searchParams.get('id') || '').trim();
    if (!isValidReportId(id)) {
      return NextResponse.json(
        { success: false, message: 'Geçersiz rapor ID.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const supabase = getSupabaseForAuthorizedWrite();
    if (!supabase || !isSupabaseConfigured()) {
      return NextResponse.json(
        { success: true, isCloudConfigured: false },
        { headers: NO_STORE_HEADERS }
      );
    }

    const { error } = await supabase.from('us_valuation_reports').delete().eq('id', id);
    if (error && !isMissingTableError(error)) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: true, isCloudConfigured: true },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || 'Silme başarısız.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
