'use client';

import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Users } from 'lucide-react';
import type { PeerComparisonMatrix, PeerComparisonRow } from '@/lib/peer-comparison';

interface PeerComparisonCardProps {
  matrix: PeerComparisonMatrix;
  onSelectTicker?: (ticker: string) => void;
}

type SortKey = 'score' | 'roicPct' | 'evaSpreadPct' | 'evEbitda' | 'pe' | 'upsidePct';

export default function PeerComparisonCard({ matrix, onSelectTicker }: PeerComparisonCardProps) {
  const [sortKey, setSortKey] = useState<SortKey>('score');
  const [sortAsc, setSortAsc] = useState(false);

  const sortedRows = useMemo(() => {
    const copy = [...matrix.rows];
    copy.sort((a, b) => {
      if (a.isCurrent && sortKey === 'score' && !sortAsc) return -1;
      if (b.isCurrent && sortKey === 'score' && !sortAsc) return 1;
      const va = a[sortKey];
      const vb = b[sortKey];
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      return sortAsc ? va - vb : vb - va;
    });
    return copy;
  }, [matrix.rows, sortKey, sortAsc]);

  if (!matrix.rows || matrix.rows.length < 2) return null;

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((p) => !p);
    else {
      setSortKey(key);
      setSortAsc(key === 'evEbitda' || key === 'pe');
    }
  };

  return (
    <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 sm:p-6 shadow-xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#282d37] pb-3">
        <div className="flex items-center gap-2 flex-wrap">
          <Users className="w-4 h-4 text-cyan-400" />
          <h3 className="text-base sm:text-lg font-sans font-bold text-white">
            4.6D Sektör İçi Akran Karşılaştırması
          </h3>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-cyan-950/50 border border-cyan-800/50 text-cyan-300">
            {matrix.sectorGroupName} ({matrix.rows.length} hisse)
          </span>
        </div>
        <span className="text-[11px] text-slate-400 font-sans">
          Sütun başlıklarına tıklayarak sıralayabilirsiniz
        </span>
      </div>

      <div className="overflow-x-auto -mx-2 px-2">
        <table className="w-full text-left border-collapse text-xs tabular-nums min-w-[740px]">
          <thead>
            <tr className="border-b border-[#282d37] text-[11px] font-mono text-slate-400">
              <th className="py-2.5 pr-3">Hisse</th>
              <th className="py-2.5 px-2 text-right">
                <button type="button" onClick={() => toggleSort('roicPct')} className="inline-flex items-center gap-1 hover:text-white cursor-pointer">
                  ROIC <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-2.5 px-2 text-right">
                <button type="button" onClick={() => toggleSort('evaSpreadPct')} className="inline-flex items-center gap-1 hover:text-white cursor-pointer">
                  Reel EVA <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-2.5 px-2 text-right">
                <button type="button" onClick={() => toggleSort('evEbitda')} className="inline-flex items-center gap-1 hover:text-white cursor-pointer">
                  FD/FAVÖK <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-2.5 px-2 text-right">
                <button type="button" onClick={() => toggleSort('pe')} className="inline-flex items-center gap-1 hover:text-white cursor-pointer">
                  F/K <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-2.5 px-2 text-center">4.6C</th>
              <th className="py-2.5 px-2 text-right">
                <button type="button" onClick={() => toggleSort('score')} className="inline-flex items-center gap-1 hover:text-white cursor-pointer">
                  Skor <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-2.5 px-2 text-right">
                <button type="button" onClick={() => toggleSort('upsidePct')} className="inline-flex items-center gap-1 hover:text-white cursor-pointer">
                  Potansiyel <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-2.5 pl-2 text-right">Karar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#232936]">
            {sortedRows.map((row: PeerComparisonRow) => {
              const decCls =
                row.decision === 'AL'
                  ? 'bg-emerald-950/70 border-emerald-800/60 text-emerald-400'
                  : row.decision === 'ALMA'
                    ? 'bg-rose-950/70 border-rose-800/60 text-rose-400'
                    : 'bg-amber-950/70 border-amber-800/60 text-amber-300';
              const s46cCls =
                row.structuralRating === 'SAĞLAM'
                  ? 'text-emerald-400'
                  : row.structuralRating === 'KIRILGAN'
                    ? 'text-rose-400'
                    : 'text-amber-300';

              return (
                <tr
                  key={row.ticker}
                  onClick={() => !row.isCurrent && onSelectTicker?.(row.ticker)}
                  className={`${
                    row.isCurrent
                      ? 'bg-cyan-950/20'
                      : onSelectTicker
                        ? 'hover:bg-[#1d222e] cursor-pointer'
                        : ''
                  } transition-colors`}
                >
                  <td className="py-2.5 pr-3">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-white">{row.ticker}</span>
                      {row.isCurrent && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-500/40 text-cyan-300">
                          İncelenen
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono text-slate-200">
                    {row.roicPct != null ? `%${row.roicPct.toFixed(1)}` : '—'}
                  </td>
                  <td
                    className={`py-2.5 px-2 text-right font-mono ${
                      row.evaSpreadPct == null
                        ? 'text-slate-500'
                        : row.evaSpreadPct >= 0
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                    }`}
                  >
                    {row.evaSpreadPct != null
                      ? `${row.evaSpreadPct >= 0 ? '+' : ''}${row.evaSpreadPct.toFixed(1)}`
                      : '—'}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono text-slate-300">
                    {row.evEbitda != null ? `${row.evEbitda.toFixed(1)}x` : '—'}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono text-slate-300">
                    {row.pe != null ? `${row.pe.toFixed(1)}x` : '—'}
                  </td>
                  <td className={`py-2.5 px-2 text-center font-mono text-[11px] font-semibold ${s46cCls}`}>
                    {row.structuralRating || '—'}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono font-semibold text-white">
                    {row.score != null ? `${row.score}` : '—'}
                  </td>
                  <td
                    className={`py-2.5 px-2 text-right font-mono font-semibold ${
                      row.upsidePct == null
                        ? 'text-slate-500'
                        : row.upsidePct >= 20
                          ? 'text-emerald-400'
                          : row.upsidePct < 0
                            ? 'text-rose-400'
                            : 'text-amber-300'
                    }`}
                  >
                    {row.upsidePct != null
                      ? `${row.upsidePct >= 0 ? '+' : '-'}%${Math.abs(row.upsidePct).toFixed(1)}`
                      : '—'}
                  </td>
                  <td className="py-2.5 pl-2 text-right">
                    <span className={`px-2 py-0.5 rounded border text-[10.5px] font-mono font-bold ${decCls}`}>
                      {row.decision}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
