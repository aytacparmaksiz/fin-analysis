'use client';

import React from 'react';
import { SlidersHorizontal } from 'lucide-react';
import type {
  UsConsensusSnapshot,
  UsValuationResult,
  UsWaccBreakdown,
} from '@/lib/us/types';

interface UsValuationCardProps {
  valuation: UsValuationResult;
  wacc: UsWaccBreakdown;
  consensus?: UsConsensusSnapshot | null;
}

export default function UsValuationCard({
  valuation,
  wacc,
  consensus,
}: UsValuationCardProps) {
  const { sensitivityMatrix: mat, dcfSummary: dcf, probabilistic: prob } = valuation;
  const pvUpside =
    valuation.currentPriceUsd > 0
      ? ((valuation.pvFairValueUsd - valuation.currentPriceUsd) / valuation.currentPriceUsd) * 100
      : 0;

  return (
    <div className="space-y-6">
      {/* Üst 3'lü Kurumsal Değerleme Ayrımı: 12A Hedef Fiyat vs Bugünkü İçsel Değer (PV) vs İNA Çıktısı */}
      <div className="bg-[#151821] border border-[#232834] rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-[#232834] bg-[#101319] flex items-center justify-between gap-2 flex-wrap">
          <span className="font-sans text-xs sm:text-sm font-semibold text-white">
            12A Hedef Fiyat &amp; Bugünkü İçsel Değer (PV / İNA) — {valuation.modelName}
          </span>
          <div className="flex items-center gap-2 flex-wrap">
            {valuation.ruleOf40Pct !== null && (
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                Rule of 40: %{valuation.ruleOf40Pct.toFixed(1)}
              </span>
            )}
            <span className="text-xs font-mono text-slate-400">
              {wacc.isCostOfEquityModel ? `USD Ke %${wacc.costOfEquityPct.toFixed(2)}` : `Nominal USD WACC %${wacc.waccPct.toFixed(2)}`}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#232834] tabular-nums">
          <div className="p-4 space-y-1">
            <div className="text-xs text-slate-400 font-sans">12 Aylık Hedef Fiyat (t+1)</div>
            <div className="text-lg sm:text-xl font-bold font-mono text-[#f5c242]">
              ${valuation.targetPrice12mUsd.toFixed(2)}
            </div>
            <div className="text-xs font-mono text-slate-400">
              12A Beklenen Getiri:{' '}
              <span
                className={
                  valuation.upsidePct >= 0
                    ? 'text-emerald-400 font-semibold'
                    : 'text-rose-400 font-semibold'
                }
              >
                {valuation.upsidePct >= 0 ? '+' : ''}%{valuation.upsidePct.toFixed(1)}
              </span>
            </div>
          </div>

          <div className="p-4 space-y-1">
            <div className="text-xs text-slate-400 font-sans">Bugünkü İçsel Değer (PV, t=0)</div>
            <div className="text-lg sm:text-xl font-bold font-mono text-white">
              ${valuation.pvFairValueUsd.toFixed(2)}
            </div>
            <div className="text-xs font-mono text-slate-400">
              PV Emniyet Marjı:{' '}
              <span
                className={
                  valuation.marginOfSafetyPct >= 0
                    ? 'text-emerald-400 font-semibold'
                    : 'text-rose-400 font-semibold'
                }
              >
                {valuation.marginOfSafetyPct >= 0 ? '+' : ''}%{valuation.marginOfSafetyPct.toFixed(1)}
              </span>
              <span className="text-slate-500">
                {' '}
                ({pvUpside >= 0 ? '+' : ''}%{pvUpside.toFixed(1)})
              </span>
            </div>
          </div>

          <div className="p-4 space-y-1">
            <div className="text-xs text-slate-400 font-sans">
              {dcf ? '10 Yıllık SBC-Adj FCFF İNA Çıktısı' : 'Sektörel İçsel Model'}
            </div>
            <div className="text-lg sm:text-xl font-bold font-mono text-white">
              {dcf?.dcfFairValuePerShareUsd
                ? `$${dcf.dcfFairValuePerShareUsd.toFixed(2)}`
                : `$${valuation.pvFairValueUsd.toFixed(2)}`}
            </div>
            <div className="text-xs font-mono text-slate-400 truncate" title={valuation.formulaDisplay}>
              {dcf
                ? `Büyüme: %${dcf.explicitGrowthStartPct} → %${dcf.terminalGrowthPct}${
                    dcf.isCapexCycleNormalized ? ' • CapEx Norm.' : ''
                  }`
                : valuation.formulaDisplay}
            </div>
          </div>
        </div>
      </div>

      {/* Wall Street Analist Konsensüsü Kıyaslaması */}
      {consensus && (consensus.targetAvg !== null || consensus.targetMedian !== null) && (
        <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap border-b border-[#282d37] pb-2.5">
            <span className="font-sans text-sm sm:text-base font-bold text-white">
              Wall Street Analist Konsensüsü Kıyaslaması
            </span>
            <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
              Konsensüs Eğilimi: {consensus.recommendationLabel}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
            <div className="bg-[#11141c] border border-[#252b38] rounded-xl p-3">
              <div className="text-slate-400 font-sans">En Düşük Hedef</div>
              <div className="text-sm font-bold text-slate-200 mt-1">
                {consensus.targetLow ? `$${consensus.targetLow.toFixed(2)}` : '—'}
              </div>
            </div>
            <div className="bg-[#11141c] border border-[#252b38] rounded-xl p-3">
              <div className="text-slate-400 font-sans">Konsensüs Ortalama</div>
              <div className="text-sm font-bold text-sky-300 mt-1">
                {consensus.targetAvg ? `$${consensus.targetAvg.toFixed(2)}` : '—'}
              </div>
            </div>
            <div className="bg-[#11141c] border border-[#252b38] rounded-xl p-3">
              <div className="text-slate-400 font-sans">Konsensüs Medyan</div>
              <div className="text-sm font-bold text-white mt-1">
                {consensus.targetMedian ? `$${consensus.targetMedian.toFixed(2)}` : '—'}
              </div>
            </div>
            <div className="bg-[#11141c] border border-[#252b38] rounded-xl p-3">
              <div className="text-slate-400 font-sans">En Yüksek Hedef</div>
              <div className="text-sm font-bold text-emerald-300 mt-1">
                {consensus.targetHigh ? `$${consensus.targetHigh.toFixed(2)}` : '—'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4.1 Değerleme Senaryoları & Olasılık Ağırlıklı E[V] */}
      <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 sm:p-6 shadow-xl space-y-4">
        <div className="flex items-center gap-2 border-b border-[#282d37] pb-3">
          <span className="font-sans text-base sm:text-lg font-bold text-white">
            4.1 Değerleme Senaryoları
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-rose-400">Ayı Senaryosu</span>
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-rose-950/50 text-rose-300 border border-rose-800/40">
                Olasılık: %{Math.round((prob?.pBear ?? 0.25) * 100)}
              </span>
            </div>
            <div className="text-2xl font-black font-mono text-white">
              ${valuation.bearPriceUsd.toFixed(2)}
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              ABD 10Y tahvil faizinde yükseliş, marj daralması ve muhafazakâr terminal çarpan varsayımı.
            </p>
          </div>

          <div className="bg-[#1d222e] border-2 border-[#f5c242]/70 rounded-xl p-5 shadow-2xl space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#f5c242]">Baz Senaryo (12A Hedef)</span>
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-amber-950/50 text-[#f5c242] border border-[#f5c242]/35">
                Olasılık: %{Math.round((prob?.pBase ?? 0.5) * 100)}
              </span>
            </div>
            <div className="text-2xl sm:text-3xl font-black font-mono text-[#f5c242]">
              ${valuation.targetPrice12mUsd.toFixed(2)}
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Mevcut sermaye verimliliği (ROIC/ROE), SBC-düzeltmeli nakit üretimi ve sektör katsayıları.
            </p>
          </div>

          <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-emerald-400">Boğa Senaryosu</span>
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-emerald-950/50 text-emerald-300 border border-emerald-800/40">
                Olasılık: %{Math.round((prob?.pBull ?? 0.25) * 100)}
              </span>
            </div>
            <div className="text-2xl font-black font-mono text-white">
              ${valuation.bullPriceUsd.toFixed(2)}
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Operasyonel kaldıraçla marj genişlemesi, güçlü geri alım katkısı ve iskonto oranında gevşeme.
            </p>
          </div>
        </div>

        {prob && (
          <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-[#161a23] border border-[#2a3140] rounded-lg p-3 flex flex-col justify-between space-y-1">
              <div className="text-xs text-slate-400 font-sans">Olasılık Ağırlıklı E[V]</div>
              <div className="text-sm sm:text-base font-black font-mono text-white">
                ${prob.expectedValueUsd.toFixed(2)}{' '}
                <span
                  className={`text-xs font-bold ${
                    prob.expectedReturnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  ({prob.expectedReturnPct >= 0 ? '+' : ''}%{prob.expectedReturnPct.toFixed(1)})
                </span>
              </div>
            </div>

            <div className="bg-[#161a23] border border-[#2a3140] rounded-lg p-3 flex flex-col justify-between space-y-1">
              <div className="text-xs text-slate-400 font-sans">Asimetri Oranı (Ödül/Risk)</div>
              <div className="text-sm sm:text-base font-black font-mono">
                <span
                  className={
                    prob.edgeStatus === 'STRONG_POSITIVE_EDGE'
                      ? 'text-emerald-400'
                      : prob.edgeStatus === 'MODERATE_EDGE'
                      ? 'text-cyan-400'
                      : prob.edgeStatus === 'NEGATIVE_EXPECTANCY'
                      ? 'text-rose-400'
                      : 'text-amber-300'
                  }
                >
                  {prob.asymmetryRatio.toFixed(2)}x
                </span>{' '}
                <span className="text-xs font-sans font-semibold text-slate-300">
                  • {prob.edgeLabel}
                </span>
              </div>
            </div>

            <div className="bg-[#161a23] border border-[#2a3140] rounded-lg p-3 flex flex-col justify-between space-y-1">
              <div className="text-xs text-slate-400 font-sans">
                Optimal Portföy Ağırlığı (Yarı-Kelly)
              </div>
              <div
                className={`text-sm sm:text-base font-black font-mono ${
                  prob.halfKellyWeightPct > 0 ? 'text-[#f5c242]' : 'text-rose-400'
                }`}
              >
                {prob.halfKellyWeightPct > 0
                  ? `%${prob.halfKellyWeightPct.toFixed(1)}`
                  : '%0.0 (Pozisyon Önerilmez)'}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 4.2 Nominal USD Sermaye Maliyeti (WACC) Bileşenleri */}
      <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap border-b border-[#282d37] pb-3">
          <span className="font-sans text-base sm:text-lg font-bold text-white">
            4.2 Nominal USD Sermaye Maliyeti ({wacc.isCostOfEquityModel ? `Ke: %${wacc.costOfEquityPct.toFixed(2)}` : `WACC: %${wacc.waccPct.toFixed(2)}`})
          </span>
          <span className="text-xs font-mono text-slate-400">
            Damodaran Endüstri: {wacc.damodaranIndustry}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div className="bg-[#11141c] border border-[#252b38] rounded-xl p-3">
            <div className="text-slate-400">ABD 10Y Tahvil (Rf)</div>
            <div className="text-sm font-mono font-bold text-white mt-1">
              %{wacc.riskFreeRatePct.toFixed(2)}
            </div>
          </div>
          <div className="bg-[#11141c] border border-[#252b38] rounded-xl p-3">
            <div className="text-slate-400">ABD Risk Primi (ERP)</div>
            <div className="text-sm font-mono font-bold text-white mt-1">
              %{wacc.erpPct.toFixed(2)}
            </div>
          </div>
          <div className="bg-[#11141c] border border-[#252b38] rounded-xl p-3">
            <div className="text-slate-400">Blended Beta</div>
            <div className="text-sm font-mono font-bold text-sky-300 mt-1">
              {wacc.blendedBeta.toFixed(2)}
            </div>
          </div>
          <div className="bg-[#11141c] border border-[#252b38] rounded-xl p-3">
            <div className="text-slate-400">Özsermaye (Ke)</div>
            <div className="text-sm font-mono font-bold text-white mt-1">
              %{wacc.costOfEquityPct.toFixed(2)}
            </div>
          </div>
          <div className="bg-[#11141c] border border-[#252b38] rounded-xl p-3">
            <div className="text-slate-400">Kredi Notu / Kd</div>
            <div className="text-sm font-mono font-bold text-amber-300 mt-1">
              {wacc.syntheticRating} (%{wacc.afterTaxCostOfDebtPct.toFixed(2)})
            </div>
          </div>
          <div className="bg-[#11141c] border border-[#252b38] rounded-xl p-3">
            <div className="text-slate-400">Sermaye Yapısı (E / D)</div>
            <div className="text-sm font-mono font-bold text-slate-200 mt-1">
              %{wacc.equityWeightPct.toFixed(0)} / %{wacc.debtWeightPct.toFixed(0)}
            </div>
          </div>
        </div>
      </div>

      {/* 4.3 5x5 Duyarlılık Matrisi */}
      <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 sm:p-6 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap border-b border-[#282d37] pb-3">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-sky-400" />
            <span>4.3 Duyarlılık Matrisi (Nominal USD WACC × Terminal Büyüme)</span>
          </h3>
          <span className="text-xs font-mono text-slate-400">
            Baz: WACC %{mat.baseWaccPct.toFixed(2)} | g %{mat.baseGrowthPct.toFixed(2)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs font-mono border-collapse min-w-[540px]">
            <thead>
              <tr className="border-b border-[#232936] text-slate-400">
                <th className="p-2.5 text-left">WACC \ Terminal g</th>
                {mat.growthSteps.map((g) => (
                  <th key={g} className="p-2.5 text-center">
                    %{g.toFixed(1)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {mat.cells.map((row, rIdx) => (
                <tr key={mat.waccSteps[rIdx]} className="border-b border-[#1c222e]">
                  <td className="p-2.5 font-bold text-slate-300">
                    %{mat.waccSteps[rIdx].toFixed(2)}
                  </td>
                  {row.map((cell, cIdx) => {
                    const isBase =
                      rIdx === 2 && Math.abs(cell.terminalGrowthPct - mat.baseGrowthPct) < 0.3;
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
                        className={`p-2 text-center rounded ${cls} ${
                          isBase ? 'ring-1 ring-[#f5c242] font-black' : ''
                        }`}
                      >
                        {cell.isSingularity ? (
                          'WACC≤g'
                        ) : (
                          <div>
                            <div>${cell.fairValueUsd?.toFixed(2)}</div>
                            <div className="opacity-80">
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
