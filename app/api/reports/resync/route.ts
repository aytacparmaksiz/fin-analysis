import { NextResponse } from 'next/server';
import { getSupabaseForAuthorizedWrite, isSupabaseConfigured } from '@/lib/supabase';
import {
  authorizeApiMutationAsync,
  checkRateLimitAsync,
  isValidTicker,
  normalizeTicker,
  readBoundedJsonBody,
} from '@/lib/security';
import {
  computeSectorValuationAndDrivers,
  enrichAndSanitizeFinancialHistory,
  parseFinancialNumber,
  syncReportTextWithValuation,
} from '@/lib/valuation';
import { detectSector, type SectorType } from '@/lib/sectors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store',
};

export async function POST(req: Request) {
  try {
    const rl = await checkRateLimitAsync(req, 'reports_resync', 20, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: 'Toplu hizalama hız sınırına ulaşıldı. Lütfen kısa süre bekleyin.',
          retryAfter: rl.retryAfterSec,
        },
        { status: 429, headers: { ...NO_STORE_HEADERS, 'Retry-After': String(rl.retryAfterSec) } }
      );
    }

    const auth = await authorizeApiMutationAsync(req, { isBulkAction: true });
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, error: auth.reason || 'Yetkisiz işlem.' },
        { status: auth.status, headers: NO_STORE_HEADERS }
      );
    }

    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { success: false, error: 'Supabase veritabanı yapılandırılmamış.' },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    const supabase = getSupabaseForAuthorizedWrite();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: 'Veritabanı yazma istemcisi başlatılamadı.' },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    const bodyResult = await readBoundedJsonBody(req, 128 * 1024);
    const body = bodyResult.ok && bodyResult.data && typeof bodyResult.data === 'object' ? bodyResult.data : {};

    const rawLimit = Number(body.limit ?? 30);
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(80, Math.floor(rawLimit))) : 30;
    const rawOffset = Number(body.offset ?? 0);
    const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.floor(rawOffset)) : 0;

    const targetTickers: string[] = Array.isArray(body.tickers)
      ? Array.from(
          new Set(
            body.tickers
              .map((t: unknown) => normalizeTicker(typeof t === 'string' ? t : ''))
              .filter((t: string) => Boolean(t && isValidTicker(t)))
          )
        )
      : [];

    let query = supabase
      .from('valuation_reports')
      .select('id, ticker, sector, price, fair_value, decision, score, report, created_at, updated_at, extracted_data')
      .order('updated_at', { ascending: true, nullsFirst: true });

    if (targetTickers.length > 0) {
      query = query.in('ticker', targetTickers).limit(limit);
    } else {
      query = query.range(offset, offset + limit - 1);
    }

    const { data: rows, error: selErr } = await query;
    if (selErr) {
      return NextResponse.json(
        { success: false, error: `Raporlar sorgulanamadı: ${selErr.message}` },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const list = Array.isArray(rows) ? rows : [];
    let scanned = 0;
    let updated = 0;
    let unchanged = 0;
    const errors: string[] = [];
    const nowIso = new Date().toISOString();

    for (const row of list) {
      scanned++;
      const sym = normalizeTicker(row?.ticker);
      if (!sym) {
        unchanged++;
        continue;
      }

      const prevExt = row.extracted_data && typeof row.extracted_data === 'object' ? row.extracted_data : {};
      if (!Array.isArray(prevExt.financial_history) || prevExt.financial_history.length === 0) {
        unchanged++;
        continue;
      }

      try {
        const rowSector: SectorType =
          (row.sector as SectorType) ||
          (prevExt.sector as SectorType) ||
          detectSector(sym, prevExt.company_name) ||
          'INDUSTRIAL';

        const sanitized = enrichAndSanitizeFinancialHistory({
          ...prevExt,
          sector: rowSector,
          currency: prevExt.currency || 'TRY',
        });

        const nextExtBase: Record<string, any> = {
          ...prevExt,
          sector: rowSector,
          financial_history: Array.isArray(sanitized?.financial_history)
            ? sanitized.financial_history
            : prevExt.financial_history,
        };

        const priceNum = parseFinancialNumber(row.price ?? prevExt.current_price) ?? 0;
        const priceStr = priceNum > 0 ? priceNum.toFixed(2) : String(row.price || '0');
        const recomputed = computeSectorValuationAndDrivers(nextExtBase, priceStr, rowSector);

        const nextFairValueStr =
          recomputed?.valuation?.fair_value > 0
            ? `${recomputed.valuation.fair_value.toFixed(2)} TL`
            : row.fair_value;
        const nextDecision =
          recomputed?.optimization?.finalDecision ||
          recomputed?.valuation?.final_decision ||
          row.decision;
        const nextScoreStr =
          recomputed?.scoreResult?.totalScore != null
            ? `${recomputed.scoreResult.totalScore}/100`
            : row.score;

        const nextReportText =
          typeof row.report === 'string' && row.report.trim().length > 0
            ? syncReportTextWithValuation(
                row.report,
                recomputed.valuation,
                recomputed.scoreResult,
                recomputed.drivers,
                priceNum > 0 ? priceNum : undefined,
                nextExtBase
              )
            : row.report;

        const hasChanges =
          nextFairValueStr !== row.fair_value ||
          nextDecision !== row.decision ||
          nextScoreStr !== row.score ||
          nextReportText !== row.report ||
          rowSector !== row.sector;

        if (!hasChanges) {
          unchanged++;
          continue;
        }

        const nextExt = {
          ...nextExtBase,
          valuation: {
            ...(prevExt.valuation || {}),
            ...recomputed.valuation,
            final_decision: nextDecision,
            decision: nextDecision,
          },
          drivers: recomputed.drivers || prevExt.drivers,
          scoreResult: recomputed.scoreResult || prevExt.scoreResult,
          optimization: recomputed.optimization || prevExt.optimization,
          saved_at: nowIso,
        };

        const { error: updErr } = await supabase
          .from('valuation_reports')
          .update({
            sector: rowSector,
            fair_value: nextFairValueStr,
            decision: nextDecision,
            score: nextScoreStr,
            report: nextReportText,
            extracted_data: nextExt,
            updated_at: nowIso,
          })
          .eq('id', row.id);

        if (updErr) {
          errors.push(`${sym}: ${updErr.message}`);
        } else {
          updated++;
        }
      } catch (err: any) {
        errors.push(`${sym}: ${String(err?.message || err || 'hata')}`);
      }
    }

    return NextResponse.json(
      {
        ok: true,
        scanned,
        updated,
        unchanged,
        errors,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error('[ReportsResync] Hata:', err);
    return NextResponse.json(
      { success: false, error: 'Toplu motor hizalama sırasında beklenmeyen bir hata oluştu.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
