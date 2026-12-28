'use client';

import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  ArrowLeft,
  Bookmark,
  Download,
  ExternalLink,
  FileText,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import type { UsTickerBundle } from '@/lib/us/types';
import UsValuationCard from './us-valuation-card';
import UsSbcYieldCard from './us-sbc-yield-card';
import UsForensicCard from './us-forensic-card';

interface UsAnalysisViewProps {
  bundle: UsTickerBundle;
  reportMarkdown: string;
  isGeneratingReport: boolean;
  isSaved: boolean;
  onGenerateAiReport: () => void;
  onSaveReport: () => void;
  onBackToCockpit: () => void;
}

type UsAnalysisTab = 'valuation' | 'sbc' | 'forensic' | 'tables' | 'filings' | 'report';

function fmtUsdCompact(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '—';
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  return `${sign}$${abs.toFixed(0)}`;
}

export default function UsAnalysisView({
  bundle,
  reportMarkdown,
  isGeneratingReport,
  isSaved,
  onGenerateAiReport,
  onSaveReport,
  onBackToCockpit,
}: UsAnalysisViewProps) {
  const [tab, setTab] = useState<UsAnalysisTab>('valuation');
  const { profile, valuation, forensic, sbcAndYield, wacc } = bundle;

  const decisionBadgeCls =
    valuation.finalDecision === 'AL'
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
      : valuation.finalDecision === 'ALMA'
      ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
      : 'bg-amber-500/20 text-amber-300 border-amber-500/40';

  const handleDownloadMarkdown = () => {
    const blob = new Blob([reportMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${profile.ticker}_US_GAAP_Report.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-7xl mx-auto w-full px-3 sm:px-6 py-5 space-y-5">
      {/* Top Action Bar & Executive Summary */}
      <div className="rounded-2xl bg-[#131720] border border-[#232936] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToCockpit}
              className="p-2 rounded-xl bg-[#1a202c] hover:bg-[#232b3b] text-slate-300 hover:text-white transition cursor-pointer"
              title="US Kokpite Dön"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-black font-mono text-white">{profile.ticker}</h1>
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                  {profile.exchange} • CIK {profile.cik}
                </span>
                <span className={`text-xs font-mono font-black px-2.5 py-0.5 rounded-full border ${decisionBadgeCls}`}>
                  {valuation.finalDecision} ({valuation.score}/100)
                </span>
              </div>
              <div className="text-xs sm:text-sm text-slate-400 mt-0.5">
                {profile.name} — {profile.sectorLabel}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={onGenerateAiReport}
              disabled={isGeneratingReport}
              className="px-3.5 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-indigo-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isGeneratingReport ? 'Rapor Yazılıyor...' : 'AI Analist Raporu Üret'}</span>
            </button>

            <button
              type="button"
              onClick={onSaveReport}
              className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                isSaved
                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                  : 'bg-sky-500 hover:bg-sky-400 border-sky-400 text-slate-950'
              }`}
            >
              {isSaved ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
              <span>{isSaved ? 'US Analizlere Kaydedildi' : 'Analizi Kaydet'}</span>
            </button>
          </div>
        </div>

        {valuation.overrideApplied && valuation.overrideReason && (
          <div className="text-xs px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{valuation.overrideReason}</span>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
          {[
            { label: 'Güncel Fiyat', val: `$${valuation.currentPriceUsd.toFixed(2)}` },
            { label: '12A Hedef Fiyat', val: `$${valuation.targetPrice12mUsd.toFixed(2)}` },
            {
              label: 'Getiri Potansiyeli',
              val: `${valuation.upsidePct >= 0 ? '+' : ''}${valuation.upsidePct.toFixed(1)}%`,
            },
            { label: 'Nominal USD WACC', val: `%${wacc.waccPct.toFixed(2)}` },
            {
              label: 'ROIC / EVA',
              val:
                forensic.roicPct !== null
                  ? `%${forensic.roicPct.toFixed(1)} (${forensic.evaSpreadPct !== null && forensic.evaSpreadPct >= 0 ? '+' : ''}${forensic.evaSpreadPct?.toFixed(1)}%)`
                  : 'N/A',
            },
            {
              label: 'Shareholder Yield',
              val:
                sbcAndYield.totalShareholderYieldPct !== null
                  ? `%${sbcAndYield.totalShareholderYieldPct.toFixed(2)}`
                  : 'N/A',
            },
          ].map((m) => (
            <div key={m.label} className="rounded-xl bg-[#0e1118] border border-[#1f2533] p-2.5">
              <div className="text-[10px] text-slate-500">{m.label}</div>
              <div className="text-xs sm:text-sm font-mono font-black text-white mt-0.5">{m.val}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[#21262d] pb-2">
        {(
          [
            { id: 'valuation', label: 'Özet & Değerleme' },
            { id: 'sbc', label: 'SBC & Buyback Yield' },
            { id: 'forensic', label: 'Adli Denetim (4-Pillar)' },
            { id: 'tables', label: 'US GAAP Tablolar' },
            { id: 'filings', label: `SEC Filings (${bundle.filings.length})` },
            { id: 'report', label: 'Analist Raporu' },
          ] as { id: UsAnalysisTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              tab === t.id
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                : 'text-slate-400 hover:text-white hover:bg-[#181c24] border border-transparent'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'valuation' && <UsValuationCard valuation={valuation} wacc={wacc} />}
      {tab === 'sbc' && (
        <UsSbcYieldCard sbcAndYield={sbcAndYield} annualHistory={bundle.annualHistory} />
      )}
      {tab === 'forensic' && <UsForensicCard forensic={forensic} />}

      {tab === 'tables' && (
        <div className="rounded-2xl bg-[#131720] border border-[#232936] p-5 space-y-4 overflow-x-auto">
          <h3 className="text-sm font-bold text-white">US GAAP Yıllık &amp; TTM Finansal Tablo Özeti (USD)</h3>
          <table className="w-full text-xs font-mono border-collapse">
            <thead>
              <tr className="border-b border-[#252b36] text-slate-400">
                <th className="p-2 text-left">Kalem (USD)</th>
                {bundle.annualHistory.map((p) => (
                  <th key={p.period} className="p-2 text-right">
                    {p.period}
                  </th>
                ))}
                <th className="p-2 text-right text-sky-300">TTM</th>
              </tr>
            </thead>
            <tbody>
              {[
                { label: 'Gelir (Revenue)', key: 'revenue' },
                { label: 'Brüt Kâr', key: 'gross_profit' },
                { label: 'Faaliyet Kârı (EBIT)', key: 'operating_income' },
                { label: 'Net Kâr', key: 'net_income' },
                { label: 'Faaliyet Nakit Akışı (OCF)', key: 'operating_cash_flow' },
                { label: 'CapEx', key: 'capex' },
                { label: 'SBC Gideri', key: 'sbc' },
                { label: 'GAAP FCF', key: 'fcf_gaap' },
                { label: 'SBC-Düzeltmeli FCF', key: 'fcf_sbc_adjusted' },
                { label: 'Hisse Geri Alımı (Buyback)', key: 'share_repurchases' },
                { label: 'Toplam Borç', key: 'total_debt' },
                { label: 'Nakit & Kısa Vadeli Yat.', key: 'cash_and_equivalents' },
              ].map((row) => (
                <tr key={row.key} className="border-b border-[#1c222e] hover:bg-[#181d29]">
                  <td className="p-2 font-sans font-medium text-slate-200">{row.label}</td>
                  {bundle.annualHistory.map((p) => (
                    <td key={p.period} className="p-2 text-right text-slate-300">
                      {fmtUsdCompact((p as any)[row.key])}
                    </td>
                  ))}
                  <td className="p-2 text-right font-bold text-sky-300">
                    {fmtUsdCompact((bundle.ttm as any)[row.key])}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'filings' && (
        <div className="rounded-2xl bg-[#131720] border border-[#232936] p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <FileText className="w-4 h-4 text-sky-400" />
            <span>SEC EDGAR Resmi Bildirimleri (10-K / 10-Q / 8-K)</span>
          </h3>
          <div className="divide-y divide-[#1f2533]">
            {bundle.filings.map((f) => (
              <a
                key={f.accessionNumber}
                href={f.url}
                target="_blank"
                rel="noopener noreferrer"
                className="py-3 flex items-center justify-between gap-3 hover:bg-[#181d29] px-2 rounded-lg transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 shrink-0">
                    {f.form}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">{f.description || f.primaryDocument}</div>
                    <div className="text-[11px] font-mono text-slate-500">
                      Dosya: {f.filingDate} • Dönem: {f.reportDate || '—'}
                    </div>
                  </div>
                </div>
                <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
              </a>
            ))}
          </div>
        </div>
      )}

      {tab === 'report' && (
        <div className="rounded-2xl bg-[#131720] border border-[#232936] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#232936] pb-3">
            <h3 className="text-sm font-bold text-white">Kurumsal US GAAP Analist Raporu</h3>
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="px-3 py-1.5 rounded-xl bg-[#1a202c] hover:bg-[#232b3b] border border-[#2e3646] text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Markdown İndir</span>
            </button>
          </div>
          <div className="prose prose-invert prose-sm max-w-none">
            <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
              {reportMarkdown}
            </ReactMarkdown>
          </div>
        </div>
      )}
    </div>
  );
}
