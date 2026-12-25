import { NextResponse } from 'next/server';
import { getMarketCockpitOverview } from '@/lib/cockpit-service';
import { fetchAllIsYatirimMultiples } from '@/lib/isyatirim-service';
import { fetchLiveBistPrice, fetchAndAnalyzeBistCompany } from '@/lib/bist-service';
import { getSupabaseForAuthorizedWrite, isSupabaseConfigured } from '@/lib/supabase';
import { checkRateLimitAsync, constantTimeEqual, isValidTicker, normalizeTicker } from '@/lib/security';
import { computeSplitAdjustmentForReport, scaleExtractedValuationBySplit } from '@/lib/stock-split';
import {
  parseFinancialNumber,
  parsePeriodSortKey,
  computeSectorValuationAndDrivers,
  generateAlgorithmicReportFallback,
  syncReportTextWithValuation,
} from '@/lib/valuation';
import { detectSector, getSectorDefinition, type SectorType } from '@/lib/sectors';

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

  let multiplesMap: Record<string, any> | null = null;
  if (multiplesRes.status === 'fulfilled' && multiplesRes.value) {
    multiplesMap = multiplesRes.value;
    multiplesCount = Object.keys(multiplesRes.value).length;
  } else if (multiplesRes.status === 'rejected') {
    errors.push(`İş Yatırım çarpan senkronizasyonu başarısız: ${String(multiplesRes.reason?.message || multiplesRes.reason || 'Bilinmeyen hata')}`);
  }

  // 2. Supabase kayıtlı raporları olay tabanlı (yeni bilanço öncelikli) + en eski güncellenmiş 15 hisseyi tazele
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseForAuthorizedWrite();
    if (supabase) {
      try {
        const { data: rows, error: selErr } = await supabase
          .from('valuation_reports')
          .select('id, ticker, sector, period, price, fair_value, decision, score, report, created_at, updated_at, extracted_data')
          .order('updated_at', { ascending: true, nullsFirst: true })
          .limit(60);

        if (selErr) {
          errors.push(`Supabase rapor sorgusu hatası: ${selErr.message}`);
        } else if (Array.isArray(rows) && rows.length > 0) {
          const hasNewerEarnings = (row: any, sym: string): boolean => {
            const multRec = multiplesMap?.[sym];
            if (!multRec || multRec.isBaselineFallback || !multRec.lastPeriod) return false;
            const livePeriodKey = parsePeriodSortKey(String(multRec.lastPeriod));
            const rowPeriodKey = parsePeriodSortKey(String(row?.period || row?.extracted_data?.reporting_period || ''));
            return livePeriodKey > 0 && rowPeriodKey > 0 && livePeriodKey > rowPeriodKey;
          };

          const prioritizedRows = [...rows].sort((a, b) => {
            const symA = normalizeTicker(a?.ticker);
            const symB = normalizeTicker(b?.ticker);
            const newerA = symA && hasNewerEarnings(a, symA) ? 1 : 0;
            const newerB = symB && hasNewerEarnings(b, symB) ? 1 : 0;
            return newerB - newerA;
          });

          const seenTickers = new Set<string>();
          const targetRows: typeof rows = [];
          for (const row of prioritizedRows) {
            const sym = normalizeTicker(row?.ticker);
            if (!sym || !isValidTicker(sym) || seenTickers.has(sym)) continue;
            seenTickers.add(sym);
            targetRows.push(row);
            if (targetRows.length >= 15) break;
          }

          reportsChecked = targetRows.length;
          const nowIso = new Date().toISOString();
          const currentDateStr = new Date().toLocaleDateString('tr-TR', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          });
          let fullReanalyzedCount = 0;

          for (const row of targetRows) {
            const sym = normalizeTicker(row.ticker);
            try {
              if (fullReanalyzedCount < 3 && hasNewerEarnings(row, sym)) {
                fullReanalyzedCount++;
                const fresh = await fetchAndAnalyzeBistCompany(sym);
                if (fresh?.success && fresh.valuation && fresh.valuation.fair_value > 0) {
                  const rowSector: SectorType =
                    (detectSector(sym, fresh.company_name) as SectorType) ||
                    (row.sector as SectorType) ||
                    'INDUSTRIAL';
                  const sectorDef = getSectorDefinition(rowSector);
                  const freshPriceNum = Number(fresh.current_price) || parseFinancialNumber(row.price) || 0;
                  const freshPriceStr = freshPriceNum > 0 ? freshPriceNum.toFixed(2) : String(row.price || '0');
                  const nextDecision =
                    fresh.optimization?.finalDecision ||
                    fresh.valuation.final_decision ||
                    fresh.valuation.decision ||
                    row.decision;
                  const nextScoreStr =
                    fresh.scoreResult?.totalScore != null ? `${fresh.scoreResult.totalScore}/100` : row.score;
                  const fallbackReport = generateAlgorithmicReportFallback({
                    ticker: sym,
                    sector: rowSector,
                    sectorDef,
                    price: freshPriceStr,
                    valuation: fresh.valuation,
                    drivers: fresh.drivers,
                    scoreResult: fresh.scoreResult,
                    optimization: fresh.optimization,
                    currentDateStr,
                    extractedData: fresh,
                    unifiedMetrics: fresh.unified_metrics,
                  });
                  const syncedReport = syncReportTextWithValuation(
                    fallbackReport,
                    fresh.valuation,
                    fresh.scoreResult,
                    fresh.drivers,
                    freshPriceNum > 0 ? freshPriceNum : undefined,
                    fresh
                  );
                  const { error: freshErr } = await supabase
                    .from('valuation_reports')
                    .update({
                      sector: rowSector,
                      period: fresh.reporting_period || row.period,
                      price: freshPriceStr,
                      fair_value: `${fresh.valuation.fair_value.toFixed(2)} TL`,
                      decision: nextDecision,
                      score: nextScoreStr,
                      report: syncedReport,
                      extracted_data: { ...fresh, saved_at: nowIso },
                      updated_at: nowIso,
                    })
                    .eq('id', row.id);
                  if (freshErr) {
                    errors.push(`${sym} yeni bilanço güncelleme hatası: ${freshErr.message}`);
                  } else {
                    reportsUpdated++;
                  }
                  continue;
                }
              }
              const live = await fetchLiveBistPrice(sym);
              if (live && typeof live.price === 'number' && live.price > 0 && !live.isFallback) {
                const nextPriceStr = live.price.toFixed(2);
                const prevExtracted = row.extracted_data && typeof row.extracted_data === 'object' ? row.extracted_data : {};
                const rawReportPrice = parseFinancialNumber(row.price) ?? 0;
                const rawFairValue = parseFinancialNumber(row.fair_value ?? prevExtracted?.valuation?.fair_value) ?? 0;
                const hist = Array.isArray(prevExtracted?.financial_history) ? prevExtracted.financial_history : [];
                const lastHist = hist.length > 0 ? hist[hist.length - 1] : null;
                const reportShareCount = parseFinancialNumber(
                  prevExtracted?.share_count ?? prevExtracted?.shares_outstanding ?? lastHist?.paid_in_capital
                );
                const splitAdj = computeSplitAdjustmentForReport({
                  reportCreatedAt: row.created_at ?? prevExtracted?.saved_at ?? null,
                  reportPrice: rawReportPrice,
                  fairValue: rawFairValue,
                  reportShareCount,
                  livePrice: live.price,
                  splits: live.splits,
                  alreadyAdjustedUntilTs: prevExtracted?.split_adjusted_until ?? null,
                });

                const latestSplitTs =
                  splitAdj.appliedSplits.length > 0
                    ? splitAdj.appliedSplits[splitAdj.appliedSplits.length - 1].timestamp
                    : undefined;
                const scaledExtracted = splitAdj.isSplitAdjusted
                  ? scaleExtractedValuationBySplit(prevExtracted, splitAdj.splitFactor, latestSplitTs)
                  : prevExtracted;

                let nextExtracted: Record<string, any> = {
                  ...scaledExtracted,
                  current_price: live.price,
                  saved_at: nowIso,
                };
                const updatePayload: Record<string, any> = {
                  price: nextPriceStr,
                  updated_at: nowIso,
                  extracted_data: nextExtracted,
                };
                if (splitAdj.isSplitAdjusted && splitAdj.adjustedFairValue > 0) {
                  updatePayload.fair_value = `${splitAdj.adjustedFairValue.toFixed(2)} TL`;
                }

                if (Array.isArray(nextExtracted?.financial_history) && nextExtracted.financial_history.length > 0) {
                  try {
                    const rowSector: SectorType =
                      (row.sector as SectorType) ||
                      (nextExtracted.sector as SectorType) ||
                      detectSector(sym, nextExtracted.company_name) ||
                      'INDUSTRIAL';
                    const recomputed = computeSectorValuationAndDrivers(nextExtracted, nextPriceStr, rowSector);
                    if (recomputed?.valuation && recomputed.valuation.fair_value > 0) {
                      nextExtracted = {
                        ...nextExtracted,
                        valuation: {
                          ...(nextExtracted.valuation || {}),
                          ...recomputed.valuation,
                          final_decision: recomputed.optimization?.finalDecision || recomputed.valuation.final_decision,
                          decision: recomputed.optimization?.finalDecision || recomputed.valuation.decision,
                        },
                        drivers: recomputed.drivers || nextExtracted.drivers,
                        scoreResult: recomputed.scoreResult || nextExtracted.scoreResult,
                        optimization: recomputed.optimization || nextExtracted.optimization,
                      };
                      updatePayload.extracted_data = nextExtracted;
                      updatePayload.fair_value = `${recomputed.valuation.fair_value.toFixed(2)} TL`;
                      if (recomputed.optimization?.finalDecision) {
                        updatePayload.decision = recomputed.optimization.finalDecision;
                      }
                      if (recomputed.scoreResult?.totalScore != null) {
                        updatePayload.score = `${recomputed.scoreResult.totalScore}/100`;
                      }
                      if (typeof row.report === 'string' && row.report.trim().length > 0) {
                        updatePayload.report = syncReportTextWithValuation(
                          row.report,
                          recomputed.valuation,
                          recomputed.scoreResult,
                          recomputed.drivers,
                          live.price,
                          nextExtracted
                        );
                      }
                    }
                  } catch {
                    // Yeniden hesaplama başarısız olursa mevcut fiyat/bölünme güncellemesi korunur
                  }
                }

                const { error: updErr } = await supabase
                  .from('valuation_reports')
                  .update(updatePayload)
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
