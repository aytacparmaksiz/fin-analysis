'use client';

import React from 'react';
import { Award, X } from 'lucide-react';
import type { ModelBacktestScorecard } from '@/lib/backtest-engine';

interface BacktestScorecardProps {
  scorecard: ModelBacktestScorecard;
  onClose?: () => void;
  onOpenTicker?: (ticker: string) => void;
}

export default function BacktestScorecardPanel({
  scorecard,
  onClose,
  onOpenTicker,
}: BacktestScorecardProps) {
  const bucketList = [
    { label: 'AL Çağrıları', data: scorecard.buckets.AL, cls: 'border-emerald-800/60 bg-emerald-950/20 text-emerald-300' },
    { label: 'NÖTR Çağrıları', data: scorecard.buckets.NOTR, cls: 'border-amber-800/60 bg-amber-950/20 text-amber-300' },
    { label: 'ALMA Çağrıları', data: scorecard.buckets.ALMA, cls: 'border-rose-800/60 bg-rose-950/20 text-rose-300' },
  ];

  return (
    <div className="bg-[#151821] border border-[#2a3140] rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262d3b] pb-3">
        <div className="flex items-center gap-2 flex-wrap">
          <Award className="w-4 h-4 text-[#f5c242]" />
          <h3 className="text-sm sm:text-base font-bold text-white font-sans">
            Model Performans & Gerçekleşen Alfa Karnesi
          </h3>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#101319] border border-[#2e3545] text-slate-300">
            {scorecard.totalEvaluated} geçmiş çağrı
          </span>
          {scorecard.alphaSpreadAlMinusAlma !== null && (
            <span
              className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded border ${
                scorecard.alphaSpreadAlMinusAlma >= 0
                  ? 'bg-emerald-950/70 border-emerald-800/60 text-emerald-300'
                  : 'bg-rose-950/70 border-rose-800/60 text-rose-300'
              }`}
            >
              AL − ALMA Makası: {scorecard.alphaSpreadAlMinusAlma >= 0 ? '+' : ''}
              %{scorecard.alphaSpreadAlMinusAlma.toFixed(1)}
            </span>
          )}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-[#212633] cursor-pointer"
            aria-label="Model karnesini kapat"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {scorecard.totalEvaluated === 0 ? (
        <div className="text-xs text-slate-400 py-3">
          Henüz en az 7 günlük geçmiş karar anlık görüntüsü (analysis_history) birikmedi; raporlar güncellendikçe gerçekleşen alfa metrikleri otomatik dolacaktır.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {bucketList.map((b) => (
              <div key={b.label} className={`rounded-xl border p-3.5 space-y-1.5 ${b.cls}`}>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>{b.label}</span>
                  <span className="font-mono">{b.data.count} adet</span>
                </div>
                <div className="flex items-baseline justify-between font-mono">
                  <span className="text-[11px] text-slate-400">Ort. Getiri:</span>
                  <span className="text-sm font-bold">
                    {b.data.avgReturnPct !== null
                      ? `${b.data.avgReturnPct >= 0 ? '+' : '-'}%${Math.abs(b.data.avgReturnPct).toFixed(1)}`
                      : '—'}
                  </span>
                </div>
                <div className="flex items-baseline justify-between font-mono">
                  <span className="text-[11px] text-slate-400">İsabet Oranı:</span>
                  <span className="text-xs font-semibold">
                    {b.data.hitRatePct !== null ? `%${b.data.hitRatePct.toFixed(1)}` : '—'}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {scorecard.topCalls.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs font-mono tabular-nums min-w-[540px]">
                <thead>
                  <tr className="border-b border-[#252c39] text-[11px] text-slate-400">
                    <th className="py-2 pr-3">Hisse</th>
                    <th className="py-2 px-2">Karar</th>
                    <th className="py-2 px-2">Tarih</th>
                    <th className="py-2 px-2 text-right">Giriş</th>
                    <th className="py-2 px-2 text-right">Güncel</th>
                    <th className="py-2 pl-2 text-right">Gerçekleşen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#202633]">
                  {scorecard.topCalls.map((c, idx) => (
                    <tr
                      key={`${c.ticker}_${c.entryDate}_${idx}`}
                      onClick={() => onOpenTicker?.(c.ticker)}
                      className={onOpenTicker ? 'hover:bg-[#1b202b] cursor-pointer' : ''}
                    >
                      <td className="py-2 pr-3 font-bold text-white">{c.ticker}</td>
                      <td className="py-2 px-2 text-slate-300">{c.decision}</td>
                      <td className="py-2 px-2 text-slate-400">{c.entryDate}</td>
                      <td className="py-2 px-2 text-right text-slate-300">₺{c.entryPrice.toFixed(2)}</td>
                      <td className="py-2 px-2 text-right text-white">₺{c.currentPrice.toFixed(2)}</td>
                      <td
                        className={`py-2 pl-2 text-right font-bold ${
                          c.realizedReturnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {c.realizedReturnPct >= 0 ? '+' : '-'}%{Math.abs(c.realizedReturnPct).toFixed(1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
