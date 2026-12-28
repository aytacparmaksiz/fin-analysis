'use client';

import React, { useState } from 'react';
import { Search, TrendingUp, ShieldAlert, ArrowRight, Sparkles, Trash2 } from 'lucide-react';
import type { UsMacroSnapshot, UsSavedReport } from '@/lib/us/types';

interface UsCockpitProps {
  macro: UsMacroSnapshot | null;
  savedReports: UsSavedReport[];
  loadingTicker: string | null;
  onAnalyzeTicker: (ticker: string) => void;
  onOpenSavedReport: (rep: UsSavedReport) => void;
  onDeleteSavedReport: (id: string) => void;
  viewMode: 'cockpit' | 'saved';
}

const FEATURED_US_ARCHETYPES: { ticker: string; label: string; tag: string }[] = [
  { ticker: 'AAPL', label: 'Apple', tag: 'Buyback & Tech' },
  { ticker: 'MSFT', label: 'Microsoft', tag: 'Cloud / AI' },
  { ticker: 'NVDA', label: 'NVIDIA', tag: 'Semiconductor' },
  { ticker: 'GOOGL', label: 'Alphabet', tag: 'Digital Ads' },
  { ticker: 'META', label: 'Meta', tag: 'SBC & FCF' },
  { ticker: 'JPM', label: 'JPMorgan', tag: 'US Bank (P/TBV)' },
  { ticker: 'BRK-B', label: 'Berkshire', tag: 'Diversified' },
  { ticker: 'O', label: 'Realty Income', tag: 'US REIT (P/FFO)' },
  { ticker: 'XOM', label: 'Exxon Mobil', tag: 'Energy' },
];

export default function UsCockpit({
  macro,
  savedReports,
  loadingTicker,
  onAnalyzeTicker,
  onOpenSavedReport,
  onDeleteSavedReport,
  viewMode,
}: UsCockpitProps) {
  const [inputTicker, setInputTicker] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inputTicker.trim().toUpperCase();
    if (cleaned) {
      onAnalyzeTicker(cleaned);
    }
  };

  return (
    <div className="max-w-7xl mx-auto w-full px-3 sm:px-6 py-6 space-y-6">
      {/* Live US Macro Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: 'S&P 500 (^GSPC)',
            val: macro?.sp500 ? macro.sp500.price.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '—',
            chg: macro?.sp500?.changePct ?? null,
          },
          {
            label: 'Nasdaq 100 (^NDX)',
            val: macro?.nasdaq100 ? macro.nasdaq100.price.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '—',
            chg: macro?.nasdaq100?.changePct ?? null,
          },
          {
            label: '10Y US Treasury (Rf)',
            val: macro ? `%${macro.riskFreeRatePct.toFixed(2)}` : '%4.25',
            chg: macro?.tenYearYield?.changePct ?? null,
            sub: `US ERP: %${macro?.erpPct.toFixed(2) ?? '4.50'}`,
          },
          {
            label: 'CBOE VIX',
            val: macro?.vix ? macro.vix.price.toFixed(2) : '—',
            chg: macro?.vix?.changePct ?? null,
            sub: `Nominal g Tavan: %${macro?.terminalGrowthCapPct.toFixed(2) ?? '3.25'}`,
          },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl bg-[#131720] border border-[#232936] p-4 flex flex-col justify-between"
          >
            <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
              {card.label}
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-xl font-black font-mono text-white">{card.val}</span>
              {card.chg !== null && (
                <span
                  className={`text-xs font-mono font-bold ${
                    card.chg >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {card.chg >= 0 ? '+' : ''}
                  {card.chg.toFixed(2)}%
                </span>
              )}
            </div>
            {card.sub && <div className="text-[10px] font-mono text-slate-500 mt-1">{card.sub}</div>}
          </div>
        ))}
      </div>

      {viewMode === 'cockpit' && (
        <div className="rounded-2xl bg-gradient-to-br from-[#141a26] via-[#12161f] to-[#111418] border border-sky-500/20 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold text-sky-300 bg-sky-500/10 border border-sky-500/25 px-2.5 py-0.5 rounded-full mb-2">
                <Sparkles className="w-3 h-3" />
                <span>SEC EDGAR XBRL + US GAAP + NOMİNAL USD WACC</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                ABD Hisse Senedi (NYSE / NASDAQ) Temel Değerleme &amp; Adli Denetim
              </h1>
              <p className="text-xs sm:text-sm text-slate-400 mt-1">
                SBC-düzeltmeli gerçek FCF, Net Buyback Yield, Nominal USD WACC ve 4 Boyutlu Adli Stres Matrisi.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={inputTicker}
                onChange={(e) => setInputTicker(e.target.value.toUpperCase())}
                placeholder="NYSE veya NASDAQ hisse kodu girin (Örn: AAPL, NVDA, MSFT, JPM, O, BRK-B)"
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#0d1016] border border-[#2a3140] focus:border-sky-500 text-sm text-white placeholder-slate-500 font-mono focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={!inputTicker.trim() || Boolean(loadingTicker)}
              className="px-6 py-3 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-black text-sm flex items-center justify-center gap-2 transition cursor-pointer shrink-0"
            >
              <span>{loadingTicker ? `${loadingTicker} Yükleniyor...` : 'SEC EDGAR Analizi Başlat'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            {FEATURED_US_ARCHETYPES.map((chip) => (
              <button
                key={chip.ticker}
                type="button"
                disabled={Boolean(loadingTicker)}
                onClick={() => onAnalyzeTicker(chip.ticker)}
                className="px-3 py-1.5 rounded-xl bg-[#181d27] hover:bg-[#202736] border border-[#283040] hover:border-sky-500/40 text-xs transition cursor-pointer flex items-center gap-2"
              >
                <span className="font-mono font-bold text-white">{chip.ticker}</span>
                <span className="text-slate-400">{chip.label}</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-300">
                  {chip.tag}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Saved US Analyses */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-sky-400" />
            <span>Kayıtlı ABD (NYSE/NASDAQ) Analizleri ({savedReports.length})</span>
          </h2>
        </div>

        {savedReports.length === 0 ? (
          <div className="rounded-2xl bg-[#131720] border border-[#232936] p-8 text-center space-y-2">
            <ShieldAlert className="w-8 h-8 text-slate-500 mx-auto" />
            <div className="text-sm font-bold text-slate-200">Henüz kayıtlı ABD analizi bulunmuyor</div>
            <p className="text-xs text-slate-400">
              Yukarıdan bir NYSE veya NASDAQ hissesi seçerek SEC EDGAR XBRL &amp; US GAAP değerlemesi oluşturabilirsiniz.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {savedReports.map((rep) => {
              const decCls =
                rep.decision === 'AL'
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : rep.decision === 'ALMA'
                  ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/30';
              return (
                <div
                  key={rep.id}
                  onClick={() => onOpenSavedReport(rep)}
                  className="rounded-2xl bg-[#131720] hover:bg-[#171c28] border border-[#232936] hover:border-sky-500/40 p-4 transition cursor-pointer flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-black text-base text-white">{rep.ticker}</span>
                        <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${decCls}`}>
                          {rep.decision} ({rep.score})
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 truncate mt-0.5">{rep.companyName}</div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSavedReport(rep.id);
                      }}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                      title="Analizi Sil"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs bg-[#0e1118] rounded-xl p-2.5 border border-[#1f2533]">
                    <div>
                      <div className="text-[10px] text-slate-500">Fiyat</div>
                      <div className="font-mono font-bold text-white">${rep.priceUsd.toFixed(2)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">12A Hedef</div>
                      <div className="font-mono font-bold text-sky-300">${rep.targetPrice12mUsd.toFixed(2)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Potansiyel</div>
                      <div
                        className={`font-mono font-bold ${
                          rep.upsidePct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {rep.upsidePct >= 0 ? '+' : ''}
                        {rep.upsidePct.toFixed(1)}%
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                    <span>WACC: %{rep.waccUsdPct.toFixed(2)}</span>
                    <span>
                      Shareholder Yield:{' '}
                      {rep.totalShareholderYieldPct !== null ? `%${rep.totalShareholderYieldPct.toFixed(2)}` : 'N/A'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
