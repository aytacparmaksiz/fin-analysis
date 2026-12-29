'use client';

import React from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  SlidersHorizontal,
  Building2,
} from 'lucide-react';
import type {
  UsConsensusSnapshot,
  UsForensic4PillarAudit,
  UsValuationResult,
  UsWaccBreakdown,
} from '@/lib/us/types';

interface UsValuationCardProps {
  valuation: UsValuationResult;
  wacc: UsWaccBreakdown;
  forensic?: UsForensic4PillarAudit;
  consensus?: UsConsensusSnapshot | null;
}

export default function UsValuationCard({
  valuation,
  wacc,
  forensic,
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
              {wacc.isCostOfEquityModel
                ? `USD Ke %${wacc.costOfEquityPct.toFixed(2)}`
                : `Nominal USD WACC %${wacc.waccPct.toFixed(2)}`}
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
              <span
                className="underline decoration-dotted decoration-slate-500 cursor-help"
                title="Graham Emniyet Marjı: (PV - Fiyat) / PV formülüyle içsel değer iskontosunu; parantez içindeki oran ise bugünkü fiyata göre PV getiri potansiyelini ((PV - Fiyat) / Fiyat) gösterir."
              >
                PV Emniyet Marjı
              </span>
              :{' '}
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

      {/* 4.2 Wall Street Analist Hedef Fiyatları */}
      {(() => {
        const hasConsensus = Boolean(
          consensus && (consensus.targetAvg !== null || consensus.targetMedian !== null)
        );

        if (!hasConsensus || !consensus) {
          return (
            <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 sm:p-6 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-[#282d37] pb-3">
                <span className="font-sans text-base sm:text-lg font-bold text-white">
                  4.2 Wall Street Analist Hedef Fiyatları
                </span>
              </div>
              <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-5 text-center space-y-2">
                <div className="w-9 h-9 rounded-full bg-slate-800/80 border border-slate-700/60 flex items-center justify-center mx-auto text-slate-400">
                  <Building2 className="w-4 h-4 text-slate-400" />
                </div>
                <h4 className="text-sm font-bold text-slate-200 font-sans">
                  Aktif Wall Street Konsensüs Hedefi Bulunmuyor
                </h4>
              </div>
            </div>
          );
        }

        const primaryTarget = consensus.targetAvg ?? consensus.targetMedian ?? 0;
        const consensusUpsidePct =
          valuation.currentPriceUsd > 0 && primaryTarget > 0
            ? ((primaryTarget - valuation.currentPriceUsd) / valuation.currentPriceUsd) * 100
            : 0;
        const recUpper = (consensus.recommendationLabel || '').toUpperCase();
        const isBuy =
          recUpper.includes('AL') || recUpper.includes('BUY') || recUpper.includes('GÜÇLÜ');
        const isSell = recUpper.includes('SAT') || recUpper.includes('SELL');

        const rangeLow = consensus.targetLow ?? Number((primaryTarget * 0.85).toFixed(2));
        const rangeHigh = consensus.targetHigh ?? Number((primaryTarget * 1.15).toFixed(2));
        const span = rangeHigh > rangeLow ? rangeHigh - rangeLow : 0;
        const clampPct = (val: number) =>
          span > 0 ? Math.min(98, Math.max(2, ((val - rangeLow) / span) * 100)) : 50;
        const currentPosPct =
          valuation.currentPriceUsd > 0 ? clampPct(valuation.currentPriceUsd) : null;
        const modelPosPct =
          valuation.targetPrice12mUsd > 0 ? clampPct(valuation.targetPrice12mUsd) : null;

        return (
          <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 sm:p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between gap-2 flex-wrap border-b border-[#282d37] pb-3">
              <span className="font-sans text-base sm:text-lg font-bold text-white">
                4.2 Wall Street Analist Hedef Fiyatları
              </span>
              <span className="text-xs font-mono text-slate-400">
                12 Aylık Kurumsal Konsensüs Dağılımı
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-4 space-y-1">
                <div className="text-xs text-slate-400">Güncel Piyasa Fiyatı</div>
                <div className="text-2xl font-black font-mono text-white">
                  {valuation.currentPriceUsd > 0 ? `$${valuation.currentPriceUsd.toFixed(2)}` : '—'}
                </div>
              </div>

              <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-4 space-y-1">
                <div className="text-xs text-slate-400">12A Wall Street Konsensüs Hedefi</div>
                <div className="text-2xl font-black font-mono text-[#f5c242]">
                  {primaryTarget > 0 ? `$${primaryTarget.toFixed(2)}` : '—'}
                </div>
                <div
                  className={`text-[11px] font-semibold font-mono ${
                    consensusUpsidePct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {primaryTarget > 0
                    ? `${consensusUpsidePct >= 0 ? '+' : ''}%${consensusUpsidePct.toFixed(1)} Potansiyel Getiri`
                    : '—'}
                </div>
              </div>

              <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-4 space-y-1">
                <div className="text-xs text-slate-400">Modelimiz İçsel Adil Değeri</div>
                <div className="text-2xl font-black font-mono text-emerald-400">
                  {valuation.targetPrice12mUsd > 0
                    ? `$${valuation.targetPrice12mUsd.toFixed(2)}`
                    : '—'}
                </div>
              </div>

              <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-4 space-y-1">
                <div className="text-xs text-slate-400">Analist Konsensüs Tavsiyesi</div>
                <div
                  className={`text-lg font-black font-mono px-2.5 py-0.5 rounded w-fit mt-0.5 ${
                    isBuy
                      ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                      : isSell
                      ? 'bg-rose-950 text-rose-400 border border-rose-800'
                      : 'bg-amber-950 text-amber-400 border border-amber-800'
                  }`}
                >
                  {consensus.recommendationLabel || 'NÖTR'}
                </div>
              </div>
            </div>

            <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#282d37] pb-2 text-xs font-mono flex-wrap gap-2">
                <span className="text-slate-300 font-bold uppercase tracking-wider">
                  WALL STREET ANALİST HEDEF DAĞILIMI
                </span>
                <span className="text-slate-400">
                  {consensus.targetMedian
                    ? `Medyan Hedef: $${consensus.targetMedian.toFixed(2)}`
                    : `Konsensüs Ortalama: $${primaryTarget.toFixed(2)}`}
                </span>
              </div>

              <div className="space-y-2.5 pt-1">
                <div className="relative h-2.5 w-full bg-[#242a38] rounded-full border border-[#384152]">
                  <div className="absolute inset-0 bg-gradient-to-r from-rose-500/50 via-[#f5c242]/70 to-emerald-500/80 rounded-full" />
                  {span > 0 && currentPosPct !== null && (
                    <span
                      title={`Güncel Fiyat: $${valuation.currentPriceUsd.toFixed(2)}`}
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-[#161a23] shadow"
                      style={{ left: `${currentPosPct}%` }}
                    />
                  )}
                  {span > 0 && modelPosPct !== null && (
                    <span
                      title={`Model Hedefi: $${valuation.targetPrice12mUsd.toFixed(2)}`}
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[#f5c242] border-2 border-[#161a23] shadow"
                      style={{ left: `${modelPosPct}%` }}
                    />
                  )}
                </div>

                <div className="flex items-center justify-between text-xs font-mono pt-0.5 flex-wrap gap-2">
                  <div>
                    <span className="text-slate-500 mr-1.5">En Düşük Hedef:</span>
                    <span className="text-white font-bold">${rangeLow.toFixed(2)}</span>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-slate-400">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-white inline-block" />
                      Güncel
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#f5c242] inline-block" />
                      Model
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-500 mr-1.5">En Yüksek Hedef:</span>
                    <span className="text-emerald-400 font-bold">${rangeHigh.toFixed(2)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 4.3 Nominal USD Sermaye Maliyeti & 5x5 Duyarlılık Matrisi */}
      <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 sm:p-6 shadow-xl space-y-5">
        <div className="flex items-center justify-between gap-2 flex-wrap border-b border-[#282d37] pb-3">
          <span className="font-sans text-base sm:text-lg font-bold text-white">
            4.3 Nominal USD Sermaye Maliyeti (
            {wacc.isCostOfEquityModel
              ? `Ke: %${wacc.costOfEquityPct.toFixed(2)}`
              : `WACC: %${wacc.waccPct.toFixed(2)}`}
            ) &amp; Duyarlılık Matrisi
          </span>
          <span className="text-xs font-mono text-slate-400">
            Damodaran Endüstri: {wacc.damodaranIndustry}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-3">
            <div className="text-slate-400">ABD 10Y Tahvil (Rf)</div>
            <div className="text-sm font-mono font-bold text-white mt-1">
              %{wacc.riskFreeRatePct.toFixed(2)}
            </div>
          </div>
          <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-3">
            <div className="text-slate-400">ABD Risk Primi (ERP)</div>
            <div className="text-sm font-mono font-bold text-white mt-1">
              %{wacc.erpPct.toFixed(2)}
            </div>
          </div>
          <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-3">
            <div className="text-slate-400">Blended Beta</div>
            <div className="text-sm font-mono font-bold text-sky-300 mt-1">
              {wacc.blendedBeta.toFixed(2)}
            </div>
          </div>
          <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-3">
            <div className="text-slate-400">Özsermaye (Ke)</div>
            <div className="text-sm font-mono font-bold text-white mt-1">
              %{wacc.costOfEquityPct.toFixed(2)}
            </div>
          </div>
          <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-3">
            <div className="text-slate-400">Kredi Notu / Kd</div>
            <div className="text-sm font-mono font-bold text-amber-300 mt-1">
              {wacc.syntheticRating} (%{wacc.afterTaxCostOfDebtPct.toFixed(2)})
            </div>
          </div>
          <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-3">
            <div className="text-slate-400">Sermaye Yapısı (E / D)</div>
            <div className="text-sm font-mono font-bold text-slate-200 mt-1">
              %{wacc.equityWeightPct.toFixed(0)} / %{wacc.debtWeightPct.toFixed(0)}
            </div>
          </div>
        </div>

        <div className="border-t border-[#242a36] pt-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-sky-400" />
              <span>5×5 Duyarlılık Matrisi (Nominal USD WACC × Terminal Büyüme)</span>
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

      {/* 4.4 Gelecek Büyüme & Değer Sürücüleri */}
      {valuation.drivers && (
        <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap border-b border-[#282d37] pb-3">
            <h3 className="text-base font-bold text-white">
              4.4 Gelecek Büyüme &amp; Değer Sürücüleri
            </h3>
            <span className="text-xs font-mono text-slate-400">US GAAP Baz Model Varsayımları</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-4 space-y-1.5">
              <div className="text-slate-400">Açık Dönem Gelir Büyümesi</div>
              <div className="text-lg font-mono font-black text-sky-300">
                %{valuation.drivers.revenueGrowth.valuePct.toFixed(1)}
              </div>
              <div className="font-mono text-slate-400">
                Ayı: %{valuation.drivers.revenueGrowth.bearPct.toFixed(1)} | Boğa: %
                {valuation.drivers.revenueGrowth.bullPct.toFixed(1)}
              </div>
              <p className="text-slate-400 leading-relaxed pt-1">
                {valuation.drivers.revenueGrowth.note}
              </p>
            </div>
            <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-4 space-y-1.5">
              <div className="text-slate-400">Faaliyet Marjı &amp; Sahip FCF Marjı</div>
              <div className="text-lg font-mono font-black text-emerald-400">
                %{valuation.drivers.operatingMargin.valuePct.toFixed(1)}
              </div>
              <div className="font-mono text-slate-400">
                Sahip FCF Marjı:{' '}
                {valuation.drivers.operatingMargin.ownerFcfMarginPct !== null
                  ? `%${valuation.drivers.operatingMargin.ownerFcfMarginPct.toFixed(1)}`
                  : '—'}
              </div>
              <p className="text-slate-400 leading-relaxed pt-1">
                {valuation.drivers.operatingMargin.note}
              </p>
            </div>
            <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-4 space-y-1.5">
              <div className="text-slate-400">Sermaye Maliyeti &amp; Hedef Çarpan</div>
              <div className="text-lg font-mono font-black text-[#f5c242]">
                %{valuation.drivers.capitalAndMultiple.waccPct.toFixed(2)} USD WACC
              </div>
              <div className="font-mono text-slate-300">
                {valuation.drivers.capitalAndMultiple.targetMultipleLabel}
              </div>
              <p className="text-slate-400 leading-relaxed pt-1">
                {valuation.drivers.capitalAndMultiple.note}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 4.5 Kâr Kalitesi, Nakit Dönüşümü ve Sloan Tahakkuk Denetimi */}
      {forensic?.earningsQuality && (
        <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap border-b border-[#282d37] pb-3">
            <h3 className="text-base font-bold text-white">
              4.5 Kâr Kalitesi, Nakit Dönüşümü &amp; Sloan Tahakkuk Oranı
            </h3>
            <span
              className={`text-xs font-mono font-bold px-2.5 py-0.5 rounded-full border ${
                forensic.earningsQuality.verdictLabel === 'OLUMLU'
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                  : forensic.earningsQuality.verdictLabel === 'OLUMSUZ'
                  ? 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
              }`}
            >
              {forensic.earningsQuality.verdictLabel}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
            <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-3.5">
              <div className="text-slate-400 font-sans">Nakit Dönüşüm Oranı (OCF / Net Kâr)</div>
              <div className="text-base font-black text-white mt-1">
                {forensic.earningsQuality.ocfToNetIncomePct !== null
                  ? `%${forensic.earningsQuality.ocfToNetIncomePct.toFixed(1)}`
                  : '—'}
              </div>
            </div>
            <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-3.5">
              <div className="text-slate-400 font-sans">Sloan Tahakkuk Oranı</div>
              <div
                className={`text-base font-black mt-1 ${
                  forensic.earningsQuality.sloanStatus === 'CASH_BACKED'
                    ? 'text-emerald-400'
                    : forensic.earningsQuality.sloanStatus === 'ACCRUAL_RISK'
                    ? 'text-rose-400'
                    : 'text-sky-300'
                }`}
              >
                {forensic.earningsQuality.sloanAccrualRatioPct !== null
                  ? `%${forensic.earningsQuality.sloanAccrualRatioPct.toFixed(2)}`
                  : '—'}
              </div>
            </div>
            <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-3.5">
              <div className="text-slate-400 font-sans">SBC-Adj FCF Dönüşümü</div>
              <div className="text-base font-black text-amber-300 mt-1">
                {forensic.earningsQuality.ownerFcfToNetIncomePct !== null
                  ? `%${forensic.earningsQuality.ownerFcfToNetIncomePct.toFixed(1)}`
                  : '—'}
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">{forensic.earningsQuality.summary}</p>
        </div>
      )}

      {/* 4.6 DuPont 5 Aşamalı ROE Ayrıştırması & US GAAP Piotroski F-Skoru */}
      {(valuation.duPont || forensic?.piotroskiBreakdown) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {valuation.duPont && (
            <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#282d37] pb-2.5">
                <h3 className="text-sm sm:text-base font-bold text-white">
                  4.6 DuPont 5 Aşamalı ROE Ayrıştırması
                </h3>
                <span className="text-xs font-mono font-bold text-[#f5c242]">
                  ROE: {valuation.duPont.roePct !== null ? `%${valuation.duPont.roePct.toFixed(1)}` : '—'}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs font-mono">
                <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-3">
                  <div className="text-slate-400 font-sans">EBIT Marjı</div>
                  <div className="text-sm font-bold text-white mt-0.5">
                    {valuation.duPont.ebitMarginPct !== null
                      ? `%${valuation.duPont.ebitMarginPct.toFixed(1)}`
                      : '—'}
                  </div>
                </div>
                <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-3">
                  <div className="text-slate-400 font-sans">Net Kâr Marjı</div>
                  <div className="text-sm font-bold text-emerald-300 mt-0.5">
                    {valuation.duPont.netProfitMarginPct !== null
                      ? `%${valuation.duPont.netProfitMarginPct.toFixed(1)}`
                      : '—'}
                  </div>
                </div>
                <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-3">
                  <div className="text-slate-400 font-sans">Aktif Devir Hızı</div>
                  <div className="text-sm font-bold text-sky-300 mt-0.5">
                    {valuation.duPont.assetTurnover !== null
                      ? `${valuation.duPont.assetTurnover.toFixed(2)}x`
                      : '—'}
                  </div>
                </div>
                <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-3">
                  <div className="text-slate-400 font-sans">Finansal Kaldıraç</div>
                  <div className="text-sm font-bold text-amber-300 mt-0.5">
                    {valuation.duPont.equityMultiplier !== null
                      ? `${valuation.duPont.equityMultiplier.toFixed(2)}x`
                      : '—'}
                  </div>
                </div>
                <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-3">
                  <div className="text-slate-400 font-sans">Vergi / Faiz Yükü</div>
                  <div className="text-sm font-bold text-slate-200 mt-0.5">
                    {valuation.duPont.taxBurden !== null ? `${valuation.duPont.taxBurden.toFixed(2)}` : '—'} /{' '}
                    {valuation.duPont.interestBurden !== null
                      ? `${valuation.duPont.interestBurden.toFixed(2)}`
                      : '—'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {forensic?.piotroskiBreakdown && forensic.piotroskiBreakdown.total !== null && (() => {
            const pTotal = forensic.piotroskiBreakdown.total;
            const pBadgeCls =
              pTotal >= 7
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : pTotal >= 4
                ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                : 'bg-rose-500/15 text-rose-300 border-rose-500/30';
            return (
              <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-[#282d37] pb-2.5">
                  <h3 className="text-sm sm:text-base font-bold text-white">
                    4.6B Piotroski F-Skoru (US GAAP)
                  </h3>
                  <span className={`text-xs font-mono font-black px-2.5 py-0.5 rounded border ${pBadgeCls}`}>
                    {pTotal}/9
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs font-mono">
                  <div className="bg-[#1d222e] border border-[#323a4b] rounded-lg p-2.5 text-center">
                    <div className="text-slate-400 font-sans">Kârlılık</div>
                    <div className="text-sm font-bold text-white mt-0.5">
                      {forensic.piotroskiBreakdown.profitability}/4
                    </div>
                  </div>
                  <div className="bg-[#1d222e] border border-[#323a4b] rounded-lg p-2.5 text-center">
                    <div className="text-slate-400 font-sans">Kaldıraç</div>
                    <div className="text-sm font-bold text-white mt-0.5">
                      {forensic.piotroskiBreakdown.leverageLiquidity}/3
                    </div>
                  </div>
                  <div className="bg-[#1d222e] border border-[#323a4b] rounded-lg p-2.5 text-center">
                    <div className="text-slate-400 font-sans">Verimlilik</div>
                    <div className="text-sm font-bold text-white mt-0.5">
                      {forensic.piotroskiBreakdown.efficiency}/2
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                  {forensic.piotroskiBreakdown.checks.map((c) => (
                    <div key={c.label} className="flex items-center gap-1.5 text-slate-300 truncate">
                      {c.passed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      )}
                      <span className="truncate" title={c.label}>
                        {c.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* 4.7 Bilanço & Büyüme Yapısal Bütünlüğü (5 Çapraz Kontrol) */}
      {forensic?.structuralChecks && forensic.structuralChecks.length > 0 && (
        <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 sm:p-6 space-y-3">
          <div className="flex items-center justify-between border-b border-[#282d37] pb-2.5">
            <h3 className="text-base font-bold text-white">
              4.7 Bilanço &amp; Büyüme Yapısal Bütünlüğü (5 Çapraz Kontrol)
            </h3>
            <span className="text-xs font-mono text-slate-400">
              {forensic.structuralChecks.filter((c) => c.status === 'PASS').length}/
              {forensic.structuralChecks.length} Başarılı
            </span>
          </div>
          <div className="divide-y divide-[#222836]">
            {forensic.structuralChecks.map((chk) => (
              <div key={chk.id} className="py-2.5 flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2.5 min-w-0">
                  {chk.status === 'PASS' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : chk.status === 'WARN' ? (
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white">{chk.title}</div>
                    <div className="text-xs text-slate-400 truncate">{chk.detail}</div>
                  </div>
                </div>
                <span className="text-xs font-mono font-bold text-slate-200 shrink-0">
                  {chk.metricValue}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4.8 100 Puanlık Değerleme Karnesi (4x25) */}
      {valuation.scorecard && valuation.scorecard.length > 0 && (
        <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 sm:p-6 space-y-3">
          <div className="flex items-center justify-between border-b border-[#282d37] pb-2.5">
            <h3 className="text-base font-bold text-white">4.8 Kurumsal Puanlama Karnesi (4×25)</h3>
            <span className="text-xs font-mono font-black text-[#f5c242]">
              Toplam: {valuation.score}/100
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {valuation.scorecard.map((item) => {
              const pct = Math.round((item.score / item.maxScore) * 100);
              const barColor =
                pct >= 70 ? '#10b981' : pct >= 45 ? '#f5c242' : '#f43f5e';
              return (
                <div
                  key={item.category}
                  className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-white">{item.category}</span>
                    <span className="font-mono font-black text-[#f5c242]">
                      {item.score}/{item.maxScore}
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-[#12161f] rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, backgroundColor: barColor }}
                    />
                  </div>
                  <div className="text-xs text-slate-400">{item.reason}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
