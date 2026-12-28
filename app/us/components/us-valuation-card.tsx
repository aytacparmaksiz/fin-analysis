'use client';

import React from 'react';
import { Target, SlidersHorizontal } from 'lucide-react';
import type { UsValuationResult, UsWaccBreakdown } from '@/lib/us/types';

interface UsValuationCardProps {
  valuation: UsValuationResult;
  wacc: UsWaccBreakdown;
}

export default function UsValuationCard({ valuation, wacc }: UsValuationCardProps) {
  const { sensitivityMatrix: mat } = valuation;

  return (
    <div className="space-y-4">
      {/* Valuation Model & Band */}
      <div className="rounded-2xl bg-[#131720] border border-[#232936] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Target className="w-4 h-4 text-sky-400" />
              <span>{valuation.modelName}</span>
            </h3>
            <div className="text-[11px] font-mono text-slate-400 mt-0.5">{valuation.formulaDisplay}</div>
          </div>
          {valuation.ruleOf40Pct !== null && (
            <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
              Rule of 40: %{valuation.ruleOf40Pct.toFixed(1)}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: 'Güncel Fiyat', val: `$${valuation.currentPriceUsd.toFixed(2)}`, cls: 'text-white' },
            { label: 'İçsel Değer (PV, t=0)', val: `$${valuation.pvFairValueUsd.toFixed(2)}`, cls: 'text-emerald-300' },
            { label: '12A Hedef Fiyat', val: `$${valuation.targetPrice12mUsd.toFixed(2)}`, cls: 'text-sky-300' },
            { label: 'Ayı / Boğa Bandı', val: `$${valuation.bearPriceUsd.toFixed(2)} - $${valuation.bullPriceUsd.toFixed(2)}`, cls: 'text-slate-200' },
            {
              label: 'Güvenlik Marjı',
              val: `%${valuation.marginOfSafetyPct.toFixed(1)}`,
              cls: valuation.marginOfSafetyPct >= 15 ? 'text-emerald-400' : 'text-amber-300',
            },
          ].map((item) => (
            <div key={item.label} className="rounded-xl bg-[#0e1118] border border-[#1f2533] p-3">
              <div className="text-[10px] text-slate-500">{item.label}</div>
              <div className={`text-sm font-mono font-black mt-1 ${item.cls}`}>{item.val}</div>
            </div>
          ))}
        </div>

        {/* Nominal USD WACC Breakdown */}
        <div className="rounded-xl bg-[#0e1118] border border-[#1f2533] p-4 space-y-2.5">
          <div className="text-xs font-bold text-slate-200">
            Nominal USD Sermaye Maliyeti (WACC: %{wacc.waccPct.toFixed(2)}) — {wacc.damodaranIndustry}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
            <div>
              <div className="text-[10px] text-slate-500">10Y UST (Rf)</div>
              <div className="font-mono font-bold text-white">%{wacc.riskFreeRatePct.toFixed(2)}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">US ERP</div>
              <div className="font-mono font-bold text-white">%{wacc.erpPct.toFixed(2)}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">Blended Beta</div>
              <div className="font-mono font-bold text-sky-300">{wacc.blendedBeta.toFixed(2)}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">Özsermaye (Ke)</div>
              <div className="font-mono font-bold text-white">%{wacc.costOfEquityPct.toFixed(2)}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">Not / Kd (After-Tax)</div>
              <div className="font-mono font-bold text-amber-300">
                {wacc.syntheticRating} (%{wacc.afterTaxCostOfDebtPct.toFixed(2)})
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">Ağırlık (E / D)</div>
              <div className="font-mono font-bold text-slate-300">
                %{wacc.equityWeightPct.toFixed(0)} / %{wacc.debtWeightPct.toFixed(0)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 5x5 Sensitivity Matrix */}
      <div className="rounded-2xl bg-[#131720] border border-[#232936] p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-sky-400" />
            <span>5×5 Duyarlılık Matrisi (Nominal USD WACC × Terminal Büyüme)</span>
          </h3>
          <span className="text-[11px] font-mono text-slate-400">
            Baz: WACC %{mat.baseWaccPct.toFixed(2)} | g %{mat.baseGrowthPct.toFixed(2)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs font-mono border-collapse">
            <thead>
              <tr className="border-b border-[#232936] text-slate-400">
                <th className="p-2 text-left">WACC \ Terminal g</th>
                {mat.growthSteps.map((g) => (
                  <th key={g} className="p-2 text-center">
                    %{g.toFixed(1)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {mat.cells.map((row, rIdx) => (
                <tr key={mat.waccSteps[rIdx]} className="border-b border-[#1c222e]">
                  <td className="p-2 font-bold text-slate-300">%{mat.waccSteps[rIdx].toFixed(2)}</td>
                  {row.map((cell, cIdx) => {
                    const isBase = rIdx === 2 && Math.abs(cell.terminalGrowthPct - mat.baseGrowthPct) < 0.3;
                    const up = cell.upsidePct ?? 0;
                    const cls = cell.isSingularity
                      ? 'bg-slate-900 text-slate-600'
                      : up >= 15
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : up <= -10
                      ? 'bg-rose-500/15 text-rose-300'
                      : 'bg-amber-500/10 text-amber-200';
                    return (
                      <td
                        key={`${rIdx}-${cIdx}`}
                        className={`p-2 text-center rounded ${cls} ${isBase ? 'ring-1 ring-sky-400 font-black' : ''}`}
                      >
                        {cell.isSingularity ? (
                          'WACC≤g'
                        ) : (
                          <div>
                            <div>${cell.fairValueUsd?.toFixed(2)}</div>
                            <div className="text-[10px] opacity-80">
                              {up >= 0 ? '+' : ''}
                              {up.toFixed(0)}%
                            </div>
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
