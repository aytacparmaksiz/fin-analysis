'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  ArrowLeft,
  ArrowUp,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  Compass,
  Copy,
  Download,
  ExternalLink,
  FileText,
  History,
  Layers,
  Percent,
  PieChart,
  Printer,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Target,
  TrendingDown,
  TrendingUp,
  AlertTriangle,
  BarChart2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  ComposedChart,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Legend,
} from 'recharts';
import type {
  UsFinancialPeriod,
  UsSavedReport,
  UsTickerBundle,
} from '@/lib/us/types';
import { computeUsSnowflake } from '@/lib/us/us-snowflake';
import { synthesizeUsInvestmentThesis } from '@/lib/us/us-thesis';
import UsSnowflakeRadar from './us-snowflake-radar';
import UsValuationCard from './us-valuation-card';
import UsSbcYieldCard from './us-sbc-yield-card';
import UsForensicCard from './us-forensic-card';

export type UsReportSectionId =
  | 'sec-ozet'
  | 'sec-grafikler'
  | 'sec-tablolar'
  | 'sec-carpanlar'
  | 'sec-adildeger'
  | 'sec-temettu'
  | 'sec-rehberlik'
  | 'sec-yatirim-tezi'
  | 'sec-analist'
  | 'sec-gecmis';

interface UsAnalysisViewProps {
  bundle: UsTickerBundle;
  reportMarkdown: string;
  savedReports: UsSavedReport[];
  portfolioTickers: string[];
  favoriteTickers: string[];
  isRefreshing: boolean;
  isSaved: boolean;
  onRefreshAnalysis: () => void;
  onSaveReport: () => void;
  onTogglePortfolio: (ticker: string) => void;
  onToggleFavorite: (ticker: string) => void;
  onSelectPeerTicker: (ticker: string) => void;
  onBackToCockpit: () => void;
}

const NAVIGATION_ITEMS: Array<{
  id: UsReportSectionId;
  num?: string;
  label: string;
  icon: any;
}> = [
  { id: 'sec-ozet', label: 'Özet', icon: PieChart },
  { id: 'sec-grafikler', num: '1', label: 'Grafikler', icon: BarChart2 },
  { id: 'sec-tablolar', num: '2', label: 'Finansal Tablolar', icon: Layers },
  { id: 'sec-carpanlar', num: '3', label: 'Çarpanlar', icon: Percent },
  { id: 'sec-adildeger', num: '4', label: 'Değerleme', icon: Target },
  { id: 'sec-temettu', num: '5', label: 'Temettü & Geri Alım', icon: Coins },
  { id: 'sec-rehberlik', num: '6', label: 'Sermaye Tahsisi', icon: ShieldCheck },
  { id: 'sec-yatirim-tezi', num: '7', label: 'Yatırım Tezi', icon: Compass },
  { id: 'sec-analist', num: '8', label: 'Analiz Raporu', icon: FileText },
  { id: 'sec-gecmis', num: '9', label: 'SEC Bildirimleri', icon: History },
];

function fmtUsdCompact(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs >= 1e12) return `${sign}$${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  return `${sign}$${abs.toFixed(0)}`;
}

function getScorePalette(score: number): { text: string; border: string } {
  if (score >= 65) return { text: 'text-emerald-400', border: 'border-emerald-500/40' };
  if (score >= 45) return { text: 'text-[#f5c242]', border: 'border-[#f5c242]/40' };
  return { text: 'text-rose-400', border: 'border-rose-500/40' };
}

function renderUsFinancialBar(props: any) {
  const { x, y, width, height, value } = props;
  if (width == null || height == null || Number.isNaN(x) || Number.isNaN(y)) return null;
  const numVal = Number(value);
  const isNegative = Number.isFinite(numVal) && numVal < 0;
  const isZero = !Number.isFinite(numVal) || numVal === 0;

  const minBarHeight = isZero ? 2 : 10;
  const rawAbsHeight = Math.abs(height);
  const safeHeight = Math.max(rawAbsHeight, minBarHeight);
  const baselineY = isNegative ? y : y + rawAbsHeight;
  const renderY = isNegative ? baselineY : baselineY - safeHeight;

  if (isNegative) {
    return (
      <g>
        <rect x={x} y={renderY} width={width} height={safeHeight} fill="#3e1d23" fillOpacity={0.88} rx={2} />
        <line
          x1={x}
          y1={renderY + safeHeight}
          x2={x + width}
          y2={renderY + safeHeight}
          stroke="#ef4444"
          strokeWidth={2.5}
        />
      </g>
    );
  }

  return (
    <g>
      <rect x={x} y={renderY} width={width} height={safeHeight} fill="#1d3557" fillOpacity={0.88} rx={2} />
      <line x1={x} y1={renderY} x2={x + width} y2={renderY} stroke="#38bdf8" strokeWidth={2.5} />
    </g>
  );
}

interface ParsedChapter {
  id: string;
  roman: string;
  title: string;
  shortTag: string;
  body: string;
}

function extractChildrenText(node: React.ReactNode): string {
  if (node == null) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractChildrenText).join('');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractChildrenText(node.props.children);
  }
  return '';
}

function enrichUsReportText(text: string, keyPrefix: string): React.ReactNode {
  const tokenRe = /([+-]?\$[\d.,]+(?:[BMTK])?|[+-]?%\s*[+-]?\d+(?:[.,]\d+)?|\b\d+(?:\.\d+)?x\b)/gi;
  const parts = text.split(tokenRe);
  if (parts.length <= 1) return text;
  return parts.map((part, idx) => {
    if (!part) return null;
    if (/^[+-]?\$[\d.,]+(?:[BMTK])?$/i.test(part)) {
      return (
        <span key={`${keyPrefix}-usd-${idx}`} className="text-[#f5c242] font-mono font-semibold">
          {part}
        </span>
      );
    }
    if (/^[+-]?%\s*[+-]?\d+(?:[.,]\d+)?$/.test(part)) {
      const isNeg = /^-|%\s*-/.test(part);
      return (
        <span
          key={`${keyPrefix}-pct-${idx}`}
          className={`font-mono font-semibold ${isNeg ? 'text-rose-400' : 'text-emerald-400'}`}
        >
          {part}
        </span>
      );
    }
    if (/^\d+(?:\.\d+)?x$/i.test(part)) {
      return (
        <span key={`${keyPrefix}-mul-${idx}`} className="text-sky-300 font-mono font-semibold">
          {part}
        </span>
      );
    }
    return part;
  });
}

function enrichUsReportNode(node: React.ReactNode, keyPrefix: string): React.ReactNode {
  if (typeof node === 'string') return enrichUsReportText(node, keyPrefix);
  if (Array.isArray(node)) {
    return node.map((child, idx) => enrichUsReportNode(child, `${keyPrefix}-${idx}`));
  }
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    const tag = typeof node.type === 'string' ? node.type : '';
    if (tag === 'code' || tag === 'pre' || tag === 'a') return node;
    if (node.props && node.props.children !== undefined) {
      return React.cloneElement(node, {
        ...node.props,
        children: enrichUsReportNode(node.props.children, `${keyPrefix}-el`),
      });
    }
  }
  return node;
}

function parseMarkdownChapters(md: string): ParsedChapter[] {
  if (!md) return [];
  const regex = /^##\s+([IVX]+)\.\s+(.+)$/gm;
  const matches: Array<{ index: number; roman: string; title: string; fullMatchLen: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = regex.exec(md)) !== null) {
    matches.push({
      index: m.index,
      roman: m[1],
      title: m[2].trim(),
      fullMatchLen: m[0].length,
    });
  }

  if (matches.length === 0) {
    return [
      {
        id: 'us-ch-1',
        roman: 'I',
        title: 'Kurumsal Değerleme Raporu',
        shortTag: 'Rapor Özeti',
        body: md,
      },
    ];
  }

  return matches.map((cur, idx) => {
    const start = cur.index + cur.fullMatchLen;
    const end = idx + 1 < matches.length ? matches[idx + 1].index : md.length;
    const shortTag = cur.title.split(/[,—-]/)[0].trim().slice(0, 28);
    return {
      id: `us-ch-${idx + 1}`,
      roman: cur.roman,
      title: cur.title,
      shortTag,
      body: md.slice(start, end).trim(),
    };
  });
}

export default function UsAnalysisView({
  bundle,
  reportMarkdown,
  savedReports,
  portfolioTickers,
  favoriteTickers,
  isRefreshing,
  isSaved,
  onRefreshAnalysis,
  onSaveReport,
  onTogglePortfolio,
  onToggleFavorite,
  onSelectPeerTicker,
  onBackToCockpit,
}: UsAnalysisViewProps) {
  const { profile, quote, ttm, annualHistory, quarterlyHistory, wacc, sbcAndYield, forensic, valuation } = bundle;
  const isBankOrIns = profile.archetype === 'US_BANK' || profile.archetype === 'US_INSURANCE';
  const isReit = profile.archetype === 'US_REIT';

  const [activeSection, setActiveSection] = useState<UsReportSectionId>('sec-ozet');
  const [chartMode, setChartMode] = useState<'quarterly' | 'annual'>('quarterly');
  const [tableTab, setTableTab] = useState<'bs' | 'is' | 'cf' | 'ratios'>('is');
  const [tablePeriodMode, setTablePeriodMode] = useState<'annual' | 'quarterly'>('annual');
  const [collapsedTableSecs, setCollapsedTableSecs] = useState<Record<string, boolean>>({});
  const [expandedThesisItems, setExpandedThesisItems] = useState<Record<string, boolean>>({});
  const [collapsedChapters, setCollapsedChapters] = useState<Record<string, boolean>>({});
  const [copiedReport, setCopiedReport] = useState(false);
  const [showSnowflakeChecklist, setShowSnowflakeChecklist] = useState(false);
  const [selectedSnowflakeFilter, setSelectedSnowflakeFilter] = useState<
    'all' | 'value' | 'future' | 'past' | 'health' | 'dividend'
  >('all');

  const snowflake = useMemo(
    () =>
      bundle.snowflake ||
      computeUsSnowflake({
        archetype: profile.archetype,
        ttm,
        annualHistory,
        quarterlyHistory,
        wacc,
        sbcAndYield,
        forensic,
        valuation,
        quote,
      }),
    [bundle.snowflake, profile.archetype, ttm, annualHistory, quarterlyHistory, wacc, sbcAndYield, forensic, valuation, quote]
  );

  const thesis = useMemo(
    () =>
      bundle.thesis ||
      synthesizeUsInvestmentThesis({
        profile,
        ttm,
        wacc,
        sbcAndYield,
        forensic,
        valuation,
      }),
    [bundle.thesis, profile, ttm, wacc, sbcAndYield, forensic, valuation]
  );

  const breachedBreakers = useMemo(
    () => thesis.thesisBreakers.filter((b) => b.status === 'breached'),
    [thesis.thesisBreakers]
  );

  const chapters = useMemo(() => parseMarkdownChapters(reportMarkdown), [reportMarkdown]);

  const isInPortfolio = portfolioTickers.includes(profile.ticker);
  const isFavorite = favoriteTickers.includes(profile.ticker);

  const scrollToSection = useCallback((id: UsReportSectionId) => {
    setActiveSection(id);
    const el = document.getElementById(id);
    if (el && typeof window !== 'undefined') {
      const yOffset = window.innerWidth < 1024 ? -112 : -76;
      const y = el.getBoundingClientRect().top + window.scrollY + yOffset;
      window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
    }
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const offset = 150;
      let current: UsReportSectionId = 'sec-ozet';
      for (const item of NAVIGATION_ITEMS) {
        const el = document.getElementById(item.id);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= offset) {
            current = item.id;
          }
        }
      }
      setActiveSection(current);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Price vs Fair Value trend data (last 12 monthly points or annual fallback)
  const priceTrendData = useMemo(() => {
    const pts = quote?.monthlyPrices || [];
    if (pts.length >= 3) {
      return pts.slice(-16).map((p) => ({
        period: p.date.slice(0, 7),
        PiyasaFiyati: p.price,
        HedefDeger: valuation.targetPrice12mUsd,
      }));
    }
    return [
      { period: 'Önceki', PiyasaFiyati: quote?.previousCloseUsd || valuation.currentPriceUsd, HedefDeger: valuation.pvFairValueUsd },
      { period: 'Güncel', PiyasaFiyati: valuation.currentPriceUsd, HedefDeger: valuation.targetPrice12mUsd },
    ];
  }, [quote?.monthlyPrices, quote?.previousCloseUsd, valuation.currentPriceUsd, valuation.targetPrice12mUsd, valuation.pvFairValueUsd]);

  // Active series for Section 1 charts
  const activeFlowSeries = useMemo(() => {
    const base =
      chartMode === 'quarterly' && quarterlyHistory.length >= 3
        ? quarterlyHistory.slice(-8)
        : annualHistory;
    return base.map((p) => ({
      period: p.period,
      revenueB: p.revenue !== null ? Number((p.revenue / 1e9).toFixed(2)) : 0,
      ebitdaB:
        (p.ebitda ?? p.operating_income) !== null
          ? Number((((p.ebitda ?? p.operating_income) as number) / 1e9).toFixed(2))
          : 0,
      netIncomeB: p.net_income !== null ? Number((p.net_income / 1e9).toFixed(2)) : 0,
      cashB: Number(
        (
          ((p.total_cash_and_investments ??
            (p.cash_and_equivalents ?? 0) +
              (p.short_term_investments ?? 0) +
              (p.long_term_investments ?? 0)) as number) / 1e9
        ).toFixed(2)
      ),
      debtB: p.total_debt !== null ? Number((p.total_debt / 1e9).toFixed(2)) : 0,
      grossMargin:
        p.revenue && p.gross_profit !== null ? Number(((p.gross_profit / p.revenue) * 100).toFixed(1)) : null,
      opMargin:
        p.revenue && p.operating_income !== null
          ? Number(((p.operating_income / p.revenue) * 100).toFixed(1))
          : null,
      nonGaapOpMargin:
        p.revenue && p.operating_income !== null
          ? Number((((p.operating_income + (p.sbc ?? 0)) / p.revenue) * 100).toFixed(1))
          : null,
      netMargin:
        p.revenue && p.net_income !== null ? Number(((p.net_income / p.revenue) * 100).toFixed(1)) : null,
      roe:
        p.total_equity && p.total_equity > 0 && p.net_income !== null
          ? Number(((p.net_income / p.total_equity) * 100).toFixed(1))
          : null,
      sbcPct:
        p.revenue && p.sbc !== null ? Number(((p.sbc / p.revenue) * 100).toFixed(1)) : null,
    }));
  }, [chartMode, quarterlyHistory, annualHistory]);

  // Reverse-chronological periods for Section 2 Financial Tables (TTM first, then latest 5 periods)
  const tableColumns: UsFinancialPeriod[] = useMemo(() => {
    const src =
      tablePeriodMode === 'quarterly' && quarterlyHistory.length > 0
        ? [...quarterlyHistory].reverse().slice(0, 5)
        : [...annualHistory].reverse().slice(0, 5);
    return [ttm, ...src];
  }, [tablePeriodMode, quarterlyHistory, annualHistory, ttm]);

  const handleExportCsv = () => {
    const keys: Array<{ label: string; key: keyof UsFinancialPeriod }> = [
      { label: 'Revenue (USD)', key: 'revenue' },
      { label: 'Gross Profit (USD)', key: 'gross_profit' },
      { label: 'Operating Income (USD)', key: 'operating_income' },
      { label: 'Net Income (USD)', key: 'net_income' },
      { label: 'Operating Cash Flow (USD)', key: 'operating_cash_flow' },
      { label: 'CapEx (USD)', key: 'capex' },
      { label: 'SBC (USD)', key: 'sbc' },
      { label: 'GAAP FCF (USD)', key: 'fcf_gaap' },
      { label: 'SBC-Adjusted FCF (USD)', key: 'fcf_sbc_adjusted' },
      { label: 'Total Cash & Investments (USD)', key: 'total_cash_and_investments' },
      { label: 'Total Debt (USD)', key: 'total_debt' },
      { label: 'Total Assets (USD)', key: 'total_assets' },
      { label: 'Total Equity (USD)', key: 'total_equity' },
    ];
    const header = ['Kalem', ...tableColumns.map((c) => c.period)].join(',');
    const rows = keys.map((r) =>
      [
        `"${r.label}"`,
        ...tableColumns.map((c) => (c[r.key] !== null && c[r.key] !== undefined ? String(c[r.key]) : '')),
      ].join(',')
    );
    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${profile.ticker}_US_GAAP_${tablePeriodMode}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadMarkdown = () => {
    const blob = new Blob([reportMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${profile.ticker}_US_Degerleme_Raporu.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyReport = async () => {
    try {
      await navigator.clipboard.writeText(reportMarkdown);
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2200);
    } catch {}
  };

  // Analyzed peers in same archetype
  const analyzedPeers = useMemo(() => {
    const map = new Map<string, UsSavedReport>();
    for (const r of savedReports) {
      if (r.ticker === profile.ticker) continue;
      if (r.sectorArchetype === profile.archetype && !map.has(r.ticker)) {
        map.set(r.ticker, r);
      }
    }
    return Array.from(map.values()).slice(0, 6);
  }, [savedReports, profile.ticker, profile.archetype]);

  const tickerSnapshots = useMemo(
    () => savedReports.filter((r) => r.ticker === profile.ticker),
    [savedReports, profile.ticker]
  );

  const trueDiscountPct =
    valuation.targetPrice12mUsd > 0
      ? ((valuation.targetPrice12mUsd - valuation.currentPriceUsd) / valuation.targetPrice12mUsd) * 100
      : 0;
  const isNearFair = Math.abs(valuation.upsidePct) < 1.5;
  const scoreStyle = getScorePalette(valuation.score);

  const decisionBadgeCls =
    valuation.finalDecision === 'AL'
      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35'
      : valuation.finalDecision === 'ALMA'
      ? 'bg-rose-500/15 text-rose-400 border-rose-500/35'
      : 'bg-amber-500/15 text-amber-300 border-amber-500/35';

  return (
    <div className="max-w-[1600px] mx-auto w-full p-3 sm:p-6 space-y-5">
      {/* ÜST ARAÇ ÇUBUĞU */}
      <div className="flex items-center justify-between gap-3 pb-1 flex-wrap sm:flex-nowrap print:hidden">
        <button
          type="button"
          onClick={onBackToCockpit}
          className="fv-pill inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white bg-[#181b20] hover:bg-[#222731] border border-[#2b313d] rounded-lg cursor-pointer shadow-sm shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Geri Dön</span>
        </button>

        {tickerSnapshots.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto max-w-[55vw] py-1">
            {tickerSnapshots.map((snap) => (
              <span
                key={snap.id}
                className={`px-2.5 py-1 text-xs font-mono rounded-lg whitespace-nowrap border ${
                  snap.period === ttm.endDate
                    ? 'bg-[#f5c242]/15 text-[#f5c242] border-[#f5c242]/50 font-bold'
                    : 'bg-[#181b20] text-slate-400 border-[#2b313d]'
                }`}
              >
                {snap.period} • ${snap.targetPrice12mUsd.toFixed(2)}
              </span>
            ))}
          </div>
        )}

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => typeof window !== 'undefined' && window.print()}
            className="px-3 py-1.5 rounded-lg bg-[#181b20] hover:bg-[#222731] border border-[#2b313d] text-xs font-semibold text-slate-200 flex items-center gap-1.5 transition cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>PDF / Yazdır</span>
          </button>

          <button
            type="button"
            onClick={onRefreshAnalysis}
            disabled={isRefreshing}
            className="px-3 py-1.5 rounded-lg bg-[#181b20] hover:bg-[#222731] border border-[#2b313d] text-xs font-semibold text-slate-200 flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-sky-400' : ''}`} />
            <span>{isRefreshing ? 'Güncelleniyor...' : 'Yenile'}</span>
          </button>

          <button
            type="button"
            onClick={onSaveReport}
            className={`px-3.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              isSaved
                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                : 'bg-[#f5c242] hover:bg-[#e5b332] border-[#f5c242] text-slate-950'
            }`}
          >
            {isSaved ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
            <span>{isSaved ? 'Kaydedildi' : 'Kaydet'}</span>
          </button>
        </div>
      </div>

      {/* MOBİL YATAY BÖLÜM SEKMELERİ (lg altı ekranlar) */}
      <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto pb-1.5 sticky top-14 z-30 bg-[#0e1015]/95 backdrop-blur-md py-2 -mx-3 px-3 border-b border-[#21262d]">
        {NAVIGATION_ITEMS.map((item) => {
          const isActive = activeSection === item.id;
          const IconComp = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => scrollToSection(item.id)}
              className={`fv-pill shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs cursor-pointer select-none ${
                isActive
                  ? 'bg-[#f5c242] text-slate-950 font-bold shadow-sm'
                  : 'bg-[#181b20] text-slate-400 hover:text-white border border-[#282d37]'
              }`}
            >
              {IconComp && <IconComp className="w-3.5 h-3.5 shrink-0 opacity-80" />}
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* 2 SÜTUNLU DÜZEN: SOL FREEZE PANE SABİT PANEL + SAĞ İÇERİK AKIŞI */}
      <div className="flex items-start gap-6 lg:gap-8 relative min-h-screen">
        {/* ========================================================================= */}
        {/* SOL YÖNLENDİRİCİ PANEL (TR SimplyView ile birebir Freeze Pane Sidebar)     */}
        {/* ========================================================================= */}
        <aside className="w-60 xl:w-64 shrink-0 hidden lg:block sticky top-16 self-start z-20 pl-1">
          <div className="flex flex-col space-y-3.5 select-none px-1">
            <div className="flex flex-col items-center justify-center pt-0.5 w-full">
              <UsSnowflakeRadar
                axes={snowflake.axes}
                ticker={profile.ticker}
                size={150}
                onSelectSection={(secId) => scrollToSection(secId as UsReportSectionId)}
                showLabels={true}
              />

              <div className="text-center mt-2 space-y-0.5 w-full">
                <h3
                  className="font-sans text-[15px] font-bold text-white tracking-tight truncate"
                  title={profile.name}
                >
                  {profile.name}
                </h3>
                <div className="text-xs text-slate-400 font-sans">
                  Piyasa Değeri: {fmtUsdCompact(valuation.marketCapUsd)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 pb-1 w-full">
              <button
                type="button"
                onClick={() => onTogglePortfolio(profile.ticker)}
                className={`fv-pill py-1.5 px-2 text-xs font-bold rounded-md flex items-center justify-center gap-1.5 cursor-pointer shadow-sm w-full ${
                  isInPortfolio
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                    : 'bg-[#f5c242] hover:bg-[#e5b332] text-slate-950'
                }`}
              >
                <span>{isInPortfolio ? '✓' : '+'}</span>
                <span>Portföy</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleFavorite(profile.ticker)}
                className={`fv-pill py-1.5 px-2 text-xs font-semibold rounded-md border cursor-pointer flex items-center justify-center gap-1.5 w-full ${
                  isFavorite
                    ? 'bg-amber-400/20 text-amber-300 border-amber-400/50'
                    : 'bg-[#1e2229] hover:bg-[#282e38] text-slate-400 hover:text-white border-[#2e3440]'
                }`}
              >
                <span className={isFavorite ? 'text-amber-400 font-bold' : ''}>★</span>
                <span>{isFavorite ? 'İzleniyor' : 'İzle'}</span>
              </button>
            </div>

            <nav className="space-y-1 pt-1 border-t border-[#282d37]/40 w-full">
              {NAVIGATION_ITEMS.map((item) => {
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => scrollToSection(item.id)}
                    className={`w-full flex items-center gap-2.5 py-1.5 px-3 rounded-md text-[13.5px] transition cursor-pointer text-left ${
                      isActive
                        ? 'bg-white/[0.06] text-white font-bold border-l-2 border-[#f5c242] pl-2.5 shadow-sm'
                        : 'text-slate-400 hover:text-white hover:bg-white/[0.04] font-medium'
                    }`}
                  >
                    {item.num && (
                      <span className="font-mono text-xs text-slate-400 w-3.5 text-left shrink-0">
                        {item.num}
                      </span>
                    )}
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* ========================================================================= */}
        {/* SAĞ ANA İÇERİK AKIŞI (10 BÖLÜM)                                           */}
        {/* ========================================================================= */}
        <div className="flex-1 min-w-0 space-y-8">
          {/* STICKY ŞİRKET BAĞLAM ŞERİDİ */}
          <div
            className={`${
              activeSection !== 'sec-ozet' ? 'hidden lg:flex' : 'hidden'
            } sticky top-14 z-30 items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-[#12161f]/95 backdrop-blur-md border border-[#2b3242] shadow-xl`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="font-mono text-xs font-black text-[#f5c242] bg-[#1b202b] px-2 py-0.5 rounded border border-[#2e3545] shrink-0">
                {profile.ticker}
              </span>
              <span className="text-xs font-bold text-white truncate max-w-[200px]" title={profile.name}>
                {profile.name}
              </span>
              <span className="text-xs font-mono text-slate-400 hidden xl:inline shrink-0">
                • {ttm.endDate}
              </span>
            </div>

            <div className="flex items-center gap-3 font-mono text-xs shrink-0">
              <div className="flex items-center gap-1">
                <span className="text-slate-400">Fiyat:</span>
                <span className="font-bold text-white">${valuation.currentPriceUsd.toFixed(2)}</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="text-slate-400">12A Hedef:</span>
                <span className="font-bold text-[#f5c242]">
                  ${valuation.targetPrice12mUsd.toFixed(2)}
                </span>
              </div>
              <span
                className={`px-2 py-0.5 rounded-md text-xs font-bold border ${
                  valuation.upsidePct >= 0
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35'
                    : 'bg-rose-500/15 text-rose-400 border-rose-500/35'
                }`}
              >
                {valuation.upsidePct >= 0 ? '+' : ''}%{valuation.upsidePct.toFixed(1)}
              </span>
              <span className={`px-2 py-0.5 rounded-md text-xs font-bold bg-[#171b24] border border-[#2b3242] ${scoreStyle.text}`}>
                {valuation.score}/100
              </span>
              <span className={`px-2 py-0.5 rounded-md text-xs font-bold border ${decisionBadgeCls}`}>
                {valuation.finalDecision}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => scrollToSection('sec-ozet')}
                className="fv-pill px-2.5 py-1 rounded-lg bg-[#1a1f28] hover:bg-[#232936] text-slate-300 hover:text-white border border-[#2e3545] text-xs font-sans font-semibold flex items-center gap-1 cursor-pointer"
              >
                <ArrowUp className="w-3 h-3" />
                <span>Özet</span>
              </button>
            </div>
          </div>

          {/* ----------------------------------------------------------------------- */}
          {/* BÖLÜM 0: GENEL BAKIŞ & ÖZET (#sec-ozet)                                 */}
          {/* ----------------------------------------------------------------------- */}
          <section
            id="sec-ozet"
            className="scroll-mt-28 rounded-2xl border border-[#232A38] bg-[#12161F] p-4 sm:p-7 shadow-xl space-y-6"
          >
            {/* Mobil Snowflake Radarı */}
            <div className="lg:hidden bg-[#161a23] border border-[#2a3140] rounded-xl p-4 shadow-md flex flex-col items-center text-center space-y-3">
              <UsSnowflakeRadar
                axes={snowflake.axes}
                ticker={profile.ticker}
                size={140}
                onSelectSection={(secId) => scrollToSection(secId as UsReportSectionId)}
                showLabels={true}
              />
              <div className="space-y-0.5">
                <h2 className="font-sans text-base font-bold text-white tracking-tight truncate max-w-full">
                  {profile.name}
                </h2>
                <div className="text-xs text-slate-400 font-sans">
                  Piyasa Değeri: {fmtUsdCompact(valuation.marketCapUsd)}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 w-full pt-1">
                <button
                  type="button"
                  onClick={() => onTogglePortfolio(profile.ticker)}
                  className={`fv-pill py-2 px-3 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer w-full ${
                    isInPortfolio ? 'bg-emerald-500 text-slate-950' : 'bg-[#f5c242] text-slate-950'
                  }`}
                >
                  <span>{isInPortfolio ? '✓ Portföyde' : '+ Portföy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleFavorite(profile.ticker)}
                  className={`fv-pill py-2 px-3 text-xs font-semibold rounded-lg border cursor-pointer flex items-center justify-center gap-1.5 w-full ${
                    isFavorite
                      ? 'bg-amber-400/20 text-amber-300 border-amber-400/50'
                      : 'bg-[#1e2229] text-slate-300 border-[#2e3440]'
                  }`}
                >
                  <span>★ {isFavorite ? 'İzleniyor' : 'İzle'}</span>
                </button>
              </div>
            </div>

            {/* Üst Şirket Bilgi ve Fiyat Özeti Kartı */}
            <div className="bg-[#161a23] border border-[#2a3140] rounded-xl p-4 sm:p-7 shadow-md space-y-6">
              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-5 pb-6 border-b border-[#282d37]">
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-mono text-slate-300 flex-wrap">
                    <span className="text-[#f5c242] font-bold">
                      {profile.exchange}:{profile.ticker}
                    </span>
                    <span>•</span>
                    <span>{ttm.endDate} (TTM) Bilanço Dönemi</span>
                    <span>•</span>
                    <span className="text-slate-400">CIK {profile.cik}</span>
                  </div>
                  <h1
                    className="font-sans text-2xl sm:text-3xl font-black text-white tracking-tight truncate"
                    title={profile.name}
                  >
                    {profile.name}
                  </h1>
                  <div className="flex items-center gap-2.5 pt-1 flex-wrap">
                    <span className="px-3 py-1 rounded-full text-xs sm:text-sm font-semibold bg-[#21262d] text-slate-200 border border-[#2e3440]">
                      {profile.sectorLabel}
                    </span>
                    {profile.subSectorLabel && (
                      <span className="text-xs sm:text-sm text-slate-400">
                        {profile.subSectorLabel}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 sm:gap-6 shrink-0">
                  <div>
                    <div className="text-xs text-slate-400 uppercase font-semibold">Piyasa Fiyatı</div>
                    <div className="text-2xl sm:text-3xl font-black font-mono text-white mt-0.5 whitespace-nowrap">
                      ${valuation.currentPriceUsd.toFixed(2)}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs text-slate-400 uppercase font-semibold">
                      Adil Değer (PV)
                    </div>
                    <div className="text-2xl sm:text-3xl font-black font-mono text-emerald-400 mt-0.5 whitespace-nowrap">
                      ${valuation.pvFairValueUsd.toFixed(2)}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">Bugünkü değer (t=0)</div>
                  </div>

                  <div>
                    <div className="text-xs text-slate-400 uppercase font-semibold">
                      12A Hedef Fiyat
                    </div>
                    <div className="text-2xl sm:text-3xl font-black font-mono text-[#f5c242] mt-0.5 whitespace-nowrap">
                      ${valuation.targetPrice12mUsd.toFixed(2)}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">12 ay projeksiyon</div>
                  </div>

                  <div className="flex flex-col items-start sm:items-end gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {forensic.isValueTrap && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl font-sans text-xs font-bold border border-rose-500/40 bg-rose-500/15 text-rose-300">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Değer Tuzağı Riski</span>
                        </span>
                      )}

                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-mono text-xs sm:text-sm font-bold border whitespace-nowrap shadow-sm ${
                          valuation.upsidePct > 0 && !isNearFair
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                            : isNearFair
                            ? 'bg-slate-800/80 border-slate-700/80 text-slate-300'
                            : 'bg-rose-500/15 border-rose-500/40 text-rose-400'
                        }`}
                      >
                        {valuation.upsidePct > 0 && !isNearFair ? (
                          <>
                            <TrendingUp className="w-4 h-4 shrink-0 text-emerald-400" />
                            <span>+%{Math.abs(valuation.upsidePct).toFixed(1)} Potansiyel</span>
                            <span className="text-xs font-normal text-emerald-400/80 border-l border-emerald-500/30 pl-1.5">
                              %{Math.abs(trueDiscountPct).toFixed(0)} İskonto
                            </span>
                          </>
                        ) : isNearFair ? (
                          <span>Adil Değerinde ({valuation.upsidePct >= 0 ? '+' : ''}%{valuation.upsidePct.toFixed(1)})</span>
                        ) : (
                          <>
                            <TrendingDown className="w-4 h-4 shrink-0 text-rose-400" />
                            <span>-%{Math.abs(valuation.upsidePct).toFixed(1)} Potansiyel</span>
                            <span className="text-xs font-normal text-rose-400/80 border-l border-rose-500/30 pl-1.5">
                              +%{Math.abs(trueDiscountPct).toFixed(0)} Prim
                            </span>
                          </>
                        )}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold border ${decisionBadgeCls}`}>
                        Karar: {valuation.finalDecision}
                      </span>
                      <div
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/90 border text-xs font-mono font-bold shadow-sm ${scoreStyle.border}`}
                      >
                        <span className="text-slate-400 uppercase font-semibold">Skor:</span>
                        <span className={scoreStyle.text}>{valuation.score}/100</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {valuation.overrideApplied && valuation.overrideReason && (
                <div className="text-xs px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{valuation.overrideReason}</span>
                </div>
              )}

              {/* Fiyat ve Adil Değer Trendi + Getiri Performansı */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                <div className="md:col-span-2 bg-[#1d222e] border border-[#323a4b] rounded-xl p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-bold text-white text-sm sm:text-[15px]">
                      Piyasa Fiyatı vs. 12A Hedef Adil Değer Trendi (USD)
                    </span>
                    <span className="text-xs font-mono text-slate-400">
                      PV (t=0): ${valuation.pvFairValueUsd.toFixed(2)}
                    </span>
                  </div>
                  <div className="h-36 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={priceTrendData} margin={{ top: 5, right: 10, left: -12, bottom: 0 }}>
                        <defs>
                          <linearGradient id="usPriceGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#2b313d" vertical={false} />
                        <XAxis dataKey="period" stroke="#6b7280" tick={{ fontSize: 11, fill: '#9ca3af' }} />
                        <YAxis
                          stroke="#6b7280"
                          tick={{ fontSize: 11, fill: '#9ca3af' }}
                          domain={['auto', 'auto']}
                          tickFormatter={(v) => `$${v}`}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#161a23',
                            borderColor: '#2d3546',
                            fontSize: '12px',
                            borderRadius: '8px',
                          }}
                          formatter={(val: any, name: any) => [`$${Number(val).toFixed(2)}`, name]}
                        />
                        <Area
                          type="monotone"
                          dataKey="PiyasaFiyati"
                          name="Piyasa Fiyatı"
                          stroke="#38bdf8"
                          strokeWidth={2}
                          fill="url(#usPriceGrad)"
                        />
                        <Line
                          type="monotone"
                          dataKey="HedefDeger"
                          name="12A Hedef Değer"
                          stroke="#f5c242"
                          strokeWidth={2}
                          strokeDasharray="5 4"
                          dot={false}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-4 sm:p-5 flex flex-col justify-between space-y-3">
                  <div>
                    <div className="text-sm sm:text-[15px] font-bold text-white">Getiri Performansı</div>
                    <div className="text-xs text-slate-400 mt-0.5">NYSE / NASDAQ Piyasa Verileri</div>
                  </div>
                  <div className="space-y-2 text-xs sm:text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-300">7 Günlük:</span>
                      <span
                        className={`font-mono font-bold ${
                          quote?.perf?.w1 == null
                            ? 'text-slate-400'
                            : quote.perf.w1 >= 0
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {quote?.perf?.w1 != null
                          ? `${quote.perf.w1 >= 0 ? '+' : ''}%${quote.perf.w1.toFixed(1)}`
                          : '—'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-300">1 Yıllık:</span>
                      <span
                        className={`font-mono font-bold ${
                          quote?.perf?.y1 == null
                            ? 'text-slate-400'
                            : quote.perf.y1 >= 0
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {quote?.perf?.y1 != null
                          ? `${quote.perf.y1 >= 0 ? '+' : ''}%${quote.perf.y1.toFixed(1)}`
                          : '—'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-300">F/K (TTM / İleri):</span>
                      <span className="font-mono font-bold text-white">
                        {valuation.multiples.peTtm ? `${valuation.multiples.peTtm}x` : '—'} /{' '}
                        {valuation.multiples.forwardPe ? `${valuation.multiples.forwardPe}x` : '—'}
                      </span>
                    </div>
                  </div>
                  <div className="text-xs text-slate-400 border-t border-[#2e3440] pt-2.5 flex items-center justify-between">
                    <span>52H: ${quote?.fiftyTwoWeekLow?.toFixed(0) ?? '—'}–${quote?.fiftyTwoWeekHigh?.toFixed(0) ?? '—'}</span>
                    {quote?.perf?.ytd != null && (
                      <span className="font-mono text-slate-300">
                        YTD:{' '}
                        <strong className={quote.perf.ytd >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                          {quote.perf.ytd >= 0 ? '+' : ''}%{quote.perf.ytd.toFixed(1)}
                        </strong>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Tez İhlal Uyarısı */}
            {breachedBreakers.length > 0 && (
              <div className="bg-rose-950/35 border border-rose-500/50 rounded-2xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg">
                <div className="flex items-start sm:items-center gap-2.5">
                  <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5 sm:mt-0" />
                  <div className="text-xs sm:text-sm text-rose-100 leading-relaxed">
                    <span className="font-bold text-rose-300">Takip Kriteri Uyarısı:</span> Yatırım tezi içindeki{' '}
                    <span className="font-mono font-bold text-white">{breachedBreakers.length}</span> kritik eşik güncel verilerde aşıldı (
                    {breachedBreakers
                      .map((b) => `${b.category}${b.actualLabel ? `: ${b.actualLabel}` : ''}`)
                      .join(' • ')}
                    ).
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => scrollToSection('sec-yatirim-tezi')}
                  className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-xs font-mono font-bold shrink-0 transition cursor-pointer"
                >
                  Kriterlere Git →
                </button>
              </div>
            )}

            {/* Temel Finansal Özet (4 Boyutlu Adli Stres Matrisi) */}
            <div
              data-testid="us-forensic-4pillar"
              className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 sm:p-6 shadow-xl space-y-4"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap border-b border-[#282d37] pb-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#f5c242]" />
                  <h3 className="font-sans text-base sm:text-lg font-bold text-white">
                    Temel Finansal Özet
                  </h3>
                </div>
                <span className="text-xs font-mono text-slate-400">
                  Kârlılık • EVA Makası • Nakit &amp; SBC • Bilanço
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                {forensic.pillars.map((p) => {
                  const toneCls =
                    p.status === 'STRONG'
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                      : p.status === 'CRITICAL'
                      ? 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                      : p.status === 'WARNING'
                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                      : 'bg-slate-500/15 text-slate-300 border-slate-500/35';
                  const statusTr =
                    p.status === 'STRONG'
                      ? 'SAĞLAM'
                      : p.status === 'CRITICAL'
                      ? 'ZAYIF'
                      : p.status === 'WARNING'
                      ? 'UYARI'
                      : 'DENGELİ';

                  const topBorderCls =
                    p.status === 'STRONG'
                      ? 'border-t-emerald-500/70'
                      : p.status === 'CRITICAL'
                      ? 'border-t-rose-500/70'
                      : p.status === 'WARNING'
                      ? 'border-t-amber-500/70'
                      : 'border-t-slate-500/60';

                  return (
                    <div
                      key={p.id}
                      className={`p-3.5 rounded-xl bg-[#1d222e] border border-[#323a4b] border-t-2 ${topBorderCls} flex flex-col justify-between gap-2 min-w-0`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-mono font-bold text-slate-400 truncate">
                          {p.title}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-xs font-mono font-bold border shrink-0 ${toneCls}`}>
                          {statusTr}
                        </span>
                      </div>
                      <div className="font-mono text-xs sm:text-sm font-bold text-white truncate">
                        {p.metrics[0]?.label}: {p.metrics[0]?.value}
                      </div>
                      <div className="flex items-center justify-between text-xs font-mono text-slate-400 pt-1.5 border-t border-[#2c3445] gap-2">
                        <span className="truncate">{p.metrics[1]?.label}:</span>
                        <span className="font-bold text-slate-200 shrink-0">
                          {p.metrics[1]?.value}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Sub-Card 2: Snowflake Analizi (5 Eksen + 30 Kriter Kontrol Listesi) */}
            {(() => {
              const sfAxesList = [
                { key: 'value' as const, axis: snowflake.axes.value, secId: 'sec-adildeger' as UsReportSectionId },
                { key: 'future' as const, axis: snowflake.axes.future, secId: 'sec-adildeger' as UsReportSectionId },
                { key: 'past' as const, axis: snowflake.axes.past, secId: 'sec-grafikler' as UsReportSectionId },
                { key: 'health' as const, axis: snowflake.axes.health, secId: 'sec-tablolar' as UsReportSectionId },
                { key: 'dividend' as const, axis: snowflake.axes.dividend, secId: 'sec-temettu' as UsReportSectionId },
              ];
              const sfPct = Math.round((snowflake.totalScore / 30) * 100);
              const sfColor =
                sfPct >= 65 ? '#10b981' : sfPct >= 45 ? '#f5c242' : '#ef4444';
              const sfStatusLabel =
                sfPct >= 65
                  ? 'Güçlü Profil'
                  : sfPct >= 45
                  ? 'Dengeli Profil'
                  : 'Riskli Profil';
              const allChecks = sfAxesList.flatMap((a) =>
                a.axis.checks.map((chk) => ({
                  axisKey: a.key,
                  axisLabel: a.axis.label,
                  check: chk,
                }))
              );
              const filteredChecks =
                selectedSnowflakeFilter === 'all'
                  ? allChecks
                  : allChecks.filter((c) => c.axisKey === selectedSnowflakeFilter);

              return (
                <div className="bg-[#161a23] border border-[#2a3140] rounded-xl p-5 sm:p-7 shadow-md space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#282d37] pb-4">
                    <h3 className="font-sans text-xl sm:text-2xl font-bold text-white">
                      Snowflake Analizi
                    </h3>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setShowSnowflakeChecklist((prev) => !prev)}
                        className="px-3.5 py-1.5 rounded-xl border border-[#3b4354] hover:border-amber-500/50 bg-[#1f242e] hover:bg-[#252c38] text-xs sm:text-sm font-medium text-slate-200 transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer"
                      >
                        {showSnowflakeChecklist ? (
                          <>
                            <ChevronUp className="w-4 h-4 text-amber-400" />
                            <span>Kriter Kontrol Listesini Gizle</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-4 h-4 text-amber-400" />
                            <span>Kriter Kontrol Listesini Göster</span>
                          </>
                        )}
                      </button>

                      <div className="px-3.5 py-1.5 rounded-xl border border-[#2e3545] bg-[#1b202b] text-xs sm:text-sm font-mono font-bold flex items-center gap-2 shadow-sm text-white">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: sfColor }} />
                        <span>{sfStatusLabel}</span>
                        <span className="text-white/50">•</span>
                        <span>%{sfPct}</span>
                      </div>

                      <div className="text-right pl-3 border-l border-[#2b313d]">
                        <div className="text-2xl font-black font-mono" style={{ color: sfColor }}>
                          {snowflake.totalScore}/30
                        </div>
                        <span className="text-xs font-bold text-slate-400 uppercase font-mono tracking-wider">
                          Toplam Skor
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                    <div className="lg:col-span-6 p-3 sm:p-6 bg-[#1d222e] rounded-2xl border border-[#323a4b] relative min-h-[260px] sm:min-h-[340px] flex flex-col items-center justify-center">
                      <UsSnowflakeRadar
                        axes={snowflake.axes}
                        ticker={profile.ticker}
                        size={350}
                        onSelectSection={(secId) => scrollToSection(secId as UsReportSectionId)}
                        showLabels={true}
                      />
                    </div>

                    <div className="lg:col-span-6 flex flex-col justify-between gap-2.5">
                      {sfAxesList.map((item) => {
                        const pct = Math.round((item.axis.score / item.axis.maxScore) * 100);
                        const axisTier =
                          item.axis.score >= 5
                            ? { label: 'Mükemmel', dotClass: 'bg-emerald-400', textClass: 'text-emerald-400', barColor: '#10b981' }
                            : item.axis.score >= 3
                            ? { label: 'Dengeli', dotClass: 'bg-amber-400', textClass: 'text-amber-400', barColor: '#f5c242' }
                            : { label: 'Riskli', dotClass: 'bg-rose-400', textClass: 'text-rose-400', barColor: '#f43f5e' };
                        const topCheck = item.axis.checks[0];
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => {
                              setSelectedSnowflakeFilter(item.key);
                              setShowSnowflakeChecklist(true);
                            }}
                            className="w-full text-left bg-[#1d222e] hover:bg-[#242b3a] border border-[#323a4b] rounded-xl p-3 space-y-1.5 transition cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs font-mono">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className={`w-2 h-2 rounded-full shrink-0 ${axisTier.dotClass}`} />
                                <span className="font-sans font-bold text-white truncate">{item.axis.label}</span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className={`text-[11px] font-bold ${axisTier.textClass}`}>
                                  {axisTier.label}
                                </span>
                                <span className="font-bold text-slate-200">
                                  {item.axis.score}/{item.axis.maxScore}
                                </span>
                              </div>
                            </div>
                            <div className="w-full h-1.5 bg-[#12161f] rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{ width: `${pct}%`, backgroundColor: axisTier.barColor }}
                              />
                            </div>
                            {topCheck && (
                              <div className="text-[11px] text-slate-400 truncate">
                                <span className={topCheck.passed ? 'text-emerald-400 font-bold mr-1' : 'text-rose-400 font-bold mr-1'}>
                                  {topCheck.passed ? '✓' : '✗'}
                                </span>
                                {topCheck.detail}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {showSnowflakeChecklist && (
                    <div className="p-4 sm:p-5 bg-[#14171e] rounded-xl border border-[#2b3240] space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#242a36] pb-3">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-white uppercase tracking-wider font-mono">
                            Kriter Kontrol Listesi
                          </span>
                          <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 font-mono border border-slate-700">
                            {snowflake.totalScore} Başarılı / 30 Kriter
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {[
                            { id: 'all', label: 'Tüm Kriterler' },
                            { id: 'value', label: 'Değerleme' },
                            { id: 'future', label: 'Gelecek Büyüme' },
                            { id: 'past', label: 'Geçmiş Performans' },
                            { id: 'health', label: 'Finansal Sağlık' },
                            { id: 'dividend', label: 'Temettü & Geri Alım' },
                          ].map((btn) => (
                            <button
                              key={btn.id}
                              type="button"
                              onClick={() => setSelectedSnowflakeFilter(btn.id as any)}
                              className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors font-mono cursor-pointer ${
                                selectedSnowflakeFilter === btn.id
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                                  : 'bg-[#1b2029] text-slate-400 hover:text-slate-200 border border-[#2a313d]'
                              }`}
                            >
                              {btn.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {filteredChecks.map(({ axisLabel, check }) => (
                          <div
                            key={check.id}
                            className={`p-3.5 rounded-xl border transition-all ${
                              check.passed
                                ? 'bg-[#121c17] border-emerald-900/40'
                                : 'bg-[#1c1517] border-rose-950/40'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2 mb-1.5">
                              <span className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
                                {axisLabel}
                              </span>
                              <span
                                className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded border ${
                                  check.passed
                                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                                    : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                                }`}
                              >
                                {check.passed ? '✓ Geçti' : '✗ Geçmedi'}
                              </span>
                            </div>
                            <div className="text-xs font-bold text-white mb-1">{check.label}</div>
                            <div className="text-xs text-slate-400 leading-relaxed">{check.detail}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {(() => {
                    const topStrengths = (
                      thesis?.strengths?.length
                        ? thesis.strengths
                        : allChecks.filter((c) => c.check.passed).map((c) => `${c.axisLabel}: ${c.check.detail}`)
                    ).slice(0, 3);
                    const topRisks = (
                      thesis?.bearCaseRisks?.length
                        ? thesis.bearCaseRisks
                        : allChecks.filter((c) => !c.check.passed).map((c) => `${c.axisLabel}: ${c.check.detail}`)
                    ).slice(0, 3);
                    return (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                        <div className="p-4 rounded-xl bg-[#111c17] border border-emerald-500/25 space-y-2.5">
                          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider font-mono text-emerald-400">
                            <span className="w-2 h-2 rounded-full bg-emerald-400" />
                            Öne Çıkan Güçlü Yönler
                          </div>
                          <ul className="space-y-1.5 text-xs text-slate-300 leading-relaxed">
                            {topStrengths.map((item, idx) => (
                              <li key={idx} className="flex items-start gap-2">
                                <span className="text-emerald-400 font-bold mt-0.5">✓</span>
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="p-4 rounded-xl bg-[#1c1811] border border-amber-500/25 space-y-2.5">
                          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider font-mono text-amber-400">
                            <span className="w-2 h-2 rounded-full bg-amber-400" />
                            Dikkat Edilmesi Gereken Riskler
                          </div>
                          <ul className="space-y-1.5 text-xs text-slate-300 leading-relaxed">
                            {topRisks.map((item, idx) => (
                              <li key={idx} className="flex items-start gap-2">
                                <span className="text-amber-400 font-bold mt-0.5">!</span>
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })()}
          </section>

          {/* ----------------------------------------------------------------------- */}
          {/* BÖLÜM 1: GRAFİKLER (#sec-grafikler)                                     */}
          {/* ----------------------------------------------------------------------- */}
          <section
            id="sec-grafikler"
            className="scroll-mt-28 rounded-2xl border border-[#232A38] bg-[#12161F] p-4 sm:p-7 shadow-xl space-y-6"
          >
            <div className="flex items-center justify-between gap-3 flex-wrap border-b border-[#282d37] pb-3">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-[#21262d] border border-[#2e3440] flex items-center justify-center font-mono text-sm text-[#f5c242] font-bold">
                  1
                </span>
                <h2 className="font-sans text-xl sm:text-2xl font-bold text-white">Grafikler</h2>
              </div>

              <div className="flex items-center gap-1 bg-[#161a23] border border-[#2a3140] rounded-lg p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setChartMode('quarterly')}
                  className={`px-3 py-1 rounded-md transition cursor-pointer ${
                    chartMode === 'quarterly'
                      ? 'bg-[#242b3a] text-[#f5c242] border border-[#f5c242]/35'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  Çeyreklik
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('annual')}
                  className={`px-3 py-1 rounded-md transition cursor-pointer ${
                    chartMode === 'annual'
                      ? 'bg-[#242b3a] text-[#f5c242] border border-[#f5c242]/35'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  Yıllık (FY)
                </button>
              </div>
            </div>

            {/* 1.1 Üçlü Temel Çubuk Grafik */}
            <div className="space-y-3">
              <div className="text-base font-bold text-white">1.1 Temel Büyüklükler</div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                { key: 'revenueB', title: chartMode === 'quarterly' ? 'Çeyreklik Satışlar ($B)' : 'Yıllık Satışlar ($B)' },
                {
                  key: 'ebitdaB',
                  title: isBankOrIns
                    ? 'Vergi Öncesi Kâr ($B)'
                    : chartMode === 'quarterly'
                    ? 'Çeyreklik FAVÖK ($B)'
                    : 'Yıllık FAVÖK ($B)',
                },
                { key: 'netIncomeB', title: chartMode === 'quarterly' ? 'Çeyreklik Net Kâr ($B)' : 'Yıllık Net Kâr ($B)' },
              ].map((cfg) => (
                <div
                  key={cfg.key}
                  className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 shadow-xl space-y-3"
                >
                  <div className="text-sm sm:text-[15px] font-bold text-slate-100">{cfg.title}</div>
                  <div className="h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={activeFlowSeries} margin={{ top: 10, right: 6, left: 6, bottom: 4 }}>
                        <ReferenceLine y={0} stroke="#252a36" strokeWidth={1} />
                        <XAxis
                          dataKey="period"
                          stroke="#64748b"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 11, fill: '#94a3b8' }}
                        />
                        <YAxis hide domain={['auto', 'auto']} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#161a23',
                            borderColor: '#2d3546',
                            fontSize: '12px',
                            borderRadius: '8px',
                          }}
                          formatter={(val: any) => [`$${Number(val).toFixed(2)}B`, cfg.title]}
                        />
                        <Bar dataKey={cfg.key} shape={renderUsFinancialBar} barSize={28} maxBarSize={36} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              ))}
              </div>
            </div>

            {/* 1.2 Kârlılık ve Marj Trendleri (6'lı Sparkline) */}
            <div className="space-y-3">
              <div className="text-base font-bold text-white">1.2 Kârlılık ve Marj Trendleri</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {[
                  { key: 'grossMargin', title: 'Brüt Kâr Marjı (%)' },
                  { key: 'opMargin', title: 'Faaliyet Marjı — GAAP (%)' },
                  { key: 'nonGaapOpMargin', title: 'Faaliyet Marjı — Non-GAAP (%)' },
                  { key: 'netMargin', title: 'Net Kâr Marjı (%)' },
                  { key: 'roe', title: 'Özkaynak Kârlılığı — ROE (%)' },
                  { key: 'sbcPct', title: 'SBC / Gelir Oranı (%)', invertGood: true },
                ].map((m) => {
                  const vals = activeFlowSeries
                    .map((d) => (d as any)[m.key])
                    .filter((v): v is number => v !== null && Number.isFinite(v));
                  const latest = vals.length > 0 ? vals[vals.length - 1] : null;
                  const first = vals.length > 0 ? vals[0] : null;
                  const delta =
                    latest !== null && first !== null && vals.length >= 2 ? latest - first : null;
                  const isGood =
                    latest !== null && first !== null
                      ? m.invertGood
                        ? latest <= first
                        : latest >= first
                      : true;
                  const color = vals.length === 0 ? '#94a3b8' : isGood ? '#10b981' : '#f87171';

                  return (
                    <div
                      key={m.key}
                      className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-4 shadow-xl space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-white truncate">{m.title}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {delta !== null && (
                            <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[#1d222e] border border-[#323a4b] text-slate-300">
                              {delta >= 0 ? '+' : ''}
                              {delta.toFixed(1)}p
                            </span>
                          )}
                          <span className="font-mono text-sm font-bold" style={{ color }}>
                            {latest !== null ? `%${latest.toFixed(1)}` : '—'}
                          </span>
                        </div>
                      </div>
                      <div className="h-24 w-full">
                        {vals.length > 0 ? (
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={activeFlowSeries}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#232936" vertical={false} />
                              <XAxis dataKey="period" stroke="#6b7280" tick={{ fontSize: 10, fill: '#9ca3af' }} />
                              <YAxis hide domain={['auto', 'auto']} />
                              <Tooltip
                                contentStyle={{
                                  backgroundColor: '#161a23',
                                  borderColor: '#2d3546',
                                  fontSize: '11px',
                                  borderRadius: '6px',
                                }}
                                formatter={(v: any) => [`%${Number(v).toFixed(1)}`, m.title]}
                              />
                              <Line
                                type="monotone"
                                dataKey={m.key}
                                stroke={color}
                                strokeWidth={2}
                                dot={{ r: 2.5, fill: color }}
                                connectNulls
                              />
                            </LineChart>
                          </ResponsiveContainer>
                        ) : (
                          <div className="h-full flex items-center justify-center text-xs font-mono text-slate-500">
                            Veri Yok
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 1.3 & 1.4 Satış-Kâr & Bilanço Nakit-Borç Grafikleri */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 space-y-3">
                <div className="text-sm sm:text-base font-bold text-white border-b border-[#252b38] pb-2.5">
                  1.3 Satış Gelirleri ve Net Kâr Seyri ($ Milyar)
                </div>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={activeFlowSeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#222834" vertical={false} />
                      <XAxis dataKey="period" stroke="#94a3b8" fontSize={11} />
                      <YAxis stroke="#94a3b8" fontSize={11} tickFormatter={(v) => `$${v}B`} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#141821',
                          borderColor: '#2a3140',
                          fontSize: '12px',
                          borderRadius: '8px',
                        }}
                        formatter={(v: any, n: any) => [`$${Number(v).toFixed(2)}B`, n]}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar dataKey="revenueB" name="Satış Gelirleri ($B)" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                      <Line
                        type="monotone"
                        dataKey="netIncomeB"
                        name="Net Kâr ($B)"
                        stroke="#10b981"
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 space-y-3">
                <div className="text-sm sm:text-base font-bold text-white border-b border-[#252b38] pb-2.5">
                  1.4 Nakit &amp; Menkul Kıymetler vs. Finansal Borç ($ Milyar)
                </div>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={activeFlowSeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#222834" vertical={false} />
                      <XAxis dataKey="period" stroke="#94a3b8" fontSize={11} />
                      <YAxis stroke="#94a3b8" fontSize={11} tickFormatter={(v) => `$${v}B`} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#141821',
                          borderColor: '#2a3140',
                          fontSize: '12px',
                          borderRadius: '8px',
                        }}
                        formatter={(v: any, n: any) => [`$${Number(v).toFixed(2)}B`, n]}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar dataKey="cashB" name="Toplam Nakit & Yatırım ($B)" fill="#10b981" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="debtB" name="Toplam Borç ($B)" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </section>

          {/* ----------------------------------------------------------------------- */}
          {/* BÖLÜM 2: FİNANSAL TABLOLAR (#sec-tablolar)                              */}
          {/* ----------------------------------------------------------------------- */}
          <section
            id="sec-tablolar"
            className="scroll-mt-28 rounded-2xl border border-[#232A38] bg-[#12161F] p-4 sm:p-7 shadow-xl space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#282d37] pb-3.5">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-[#21262d] border border-[#2e3440] flex items-center justify-center font-mono text-sm text-[#f5c242] font-bold">
                  2
                </span>
                <div>
                  <h2 className="font-sans text-xl sm:text-2xl font-bold text-white">
                    Finansal Tablolar (US GAAP • USD)
                  </h2>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1 bg-[#161a23] border border-[#2a3140] rounded-lg p-0.5 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setTablePeriodMode('annual')}
                    className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                      tablePeriodMode === 'annual'
                        ? 'bg-[#242b3a] text-[#f5c242] border border-[#f5c242]/35'
                        : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                  >
                    Yıllık (10-K)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTablePeriodMode('quarterly')}
                    className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                      tablePeriodMode === 'quarterly'
                        ? 'bg-[#242b3a] text-[#f5c242] border border-[#f5c242]/35'
                        : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                  >
                    Çeyreklik (10-Q)
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="px-3 py-1.5 rounded-lg bg-[#161a23] hover:bg-[#1e2431] border border-[#2a3140] text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: 'is', label: 'Gelir Tablosu' },
                  { id: 'bs', label: 'Bilanço' },
                  { id: 'cf', label: 'Nakit Akışı' },
                  { id: 'ratios', label: 'Finansal Rasyolar' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTableTab(t.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    tableTab === t.id
                      ? 'bg-[#f5c242] text-slate-950 border-[#f5c242]'
                      : 'bg-[#161a23] text-slate-300 border-[#2a3140] hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl overflow-x-auto">
              {tableTab !== 'ratios' ? (
                <table className="w-full text-xs font-mono border-collapse min-w-[680px]">
                  <thead>
                    <tr className="border-b border-[#252b38] bg-[#131720] text-slate-400">
                      <th className="p-3 text-left font-sans font-semibold sticky left-0 z-10 bg-[#131720]">
                        Kalem (USD)
                      </th>
                      {tableColumns.map((col, idx) => (
                        <th
                          key={`${col.period}-${idx}`}
                          className={`p-3 text-right ${idx === 0 ? 'text-[#f5c242] font-bold' : ''}`}
                        >
                          {col.period}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(tableTab === 'is'
                      ? [
                          {
                            secId: 'is_top',
                            title: 'Hasılat & Brüt Kârlılık',
                            rows: [
                              { label: 'Satış Gelirleri (Revenue)', key: 'revenue', bold: true },
                              { label: 'Satışların Maliyeti (-)', key: 'cost_of_revenue' },
                              { label: 'Brüt Kâr (Gross Profit)', key: 'gross_profit', bold: true },
                            ],
                          },
                          {
                            secId: 'is_op',
                            title: 'Faaliyet Giderleri & Esas Faaliyet Kârı',
                            rows: [
                              { label: 'Ar-Ge Giderleri (R&D)', key: 'rd_expense' },
                              { label: 'Satış, Pazarlama & Genel Yönetim (SG&A)', key: 'sga_expense' },
                              { label: 'Esas Faaliyet Kârı (EBIT)', key: 'operating_income', bold: true },
                              { label: 'Amortisman ve İtfa (D&A)', key: 'depreciation_amortization' },
                              { label: 'FAVÖK (EBITDA)', key: 'ebitda', bold: true },
                            ],
                          },
                          {
                            secId: 'is_bottom',
                            title: 'Vergi Öncesi, Net Kâr & Hisse Başı Kazanç',
                            rows: [
                              { label: 'Faiz Giderleri', key: 'interest_expense' },
                              { label: 'Vergi Öncesi Kâr (EBT)', key: 'pretax_income' },
                              { label: 'Kurumlar Vergisi Gideri', key: 'income_tax_expense' },
                              { label: 'Net Dönem Kârı (Net Income)', key: 'net_income', bold: true },
                              { label: 'Seyreltilmiş EPS ($)', key: 'eps_diluted', isEps: true },
                            ],
                          },
                        ]
                      : tableTab === 'bs'
                      ? [
                          {
                            secId: 'bs_assets',
                            title: 'Varlıklar (Aktifler)',
                            rows: [
                              { label: 'Nakit ve Nakit Benzerleri', key: 'cash_and_equivalents' },
                              { label: 'Kısa Vadeli Menkul Kıymetler', key: 'short_term_investments' },
                              { label: 'Uzun Vadeli Menkul Kıymetler', key: 'long_term_investments' },
                              { label: 'Toplam Nakit & Finansal Yatırımlar', key: 'total_cash_and_investments', bold: true },
                              { label: 'Ticari Alacaklar', key: 'accounts_receivable' },
                              { label: 'Stoklar', key: 'inventory' },
                              { label: 'Toplam Dönen Varlıklar', key: 'current_assets', bold: true },
                              { label: 'Maddi Duran Varlıklar (PP&E / Gayrimenkul)', key: 'ppe_net' },
                              { label: 'Şerefiye (Goodwill)', key: 'goodwill' },
                              { label: 'Maddi Olmayan Duran Varlıklar', key: 'intangible_assets' },
                              { label: 'TOPLAM VARLIKLAR', key: 'total_assets', bold: true },
                            ],
                          },
                          {
                            secId: 'bs_liab',
                            title: 'Yükümlülükler & Özkaynaklar',
                            rows: [
                              { label: 'Ticari Borçlar', key: 'accounts_payable' },
                              { label: 'Ertelenmiş Gelirler (Deferred Revenue)', key: 'deferred_revenue' },
                              { label: 'Kısa Vadeli Finansal Borçlar', key: 'short_term_debt' },
                              { label: 'Toplam Kısa Vadeli Yükümlülükler', key: 'current_liabilities', bold: true },
                              { label: 'Uzun Vadeli Finansal Borçlar', key: 'long_term_debt' },
                              { label: 'Toplam Finansal Borç', key: 'total_debt', bold: true },
                              { label: 'Net Borç / (Net Nakit)', key: 'net_debt', bold: true },
                              { label: 'TOPLAM YÜKÜMLÜLÜKLER', key: 'total_liabilities', bold: true },
                              { label: 'Geçmiş Yıl Kârları (Retained Earnings)', key: 'retained_earnings' },
                              { label: 'Maddi Özkaynaklar (Tangible Book Value)', key: 'tangible_book_value' },
                              { label: 'TOPLAM ÖZKAYNAKLAR', key: 'total_equity', bold: true },
                            ],
                          },
                        ]
                      : [
                          {
                            secId: 'cf_op',
                            title: 'İşletme & Yatırım Nakit Akışları',
                            rows: [
                              { label: 'Net Dönem Kârı', key: 'net_income' },
                              { label: 'Amortisman ve İtfa (D&A)', key: 'depreciation_amortization' },
                              { label: 'Hisse Bazlı Ödemeler (SBC)', key: 'sbc' },
                              { label: 'İşletme Sermayesi Değişimi', key: 'working_capital_change' },
                              { label: 'Net İşletme Nakit Akışı (OCF)', key: 'operating_cash_flow', bold: true },
                              { label: 'Yatırım Harcamaları (CapEx)', key: 'capex' },
                              { label: 'GAAP Serbest Nakit Akışı (OCF - CapEx)', key: 'fcf_gaap', bold: true },
                              { label: 'SBC-Düzeltmeli Sahip FCF (OCF - CapEx - SBC)', key: 'fcf_sbc_adjusted', bold: true },
                            ],
                          },
                          {
                            secId: 'cf_fin',
                            title: 'Sermaye Dağıtımı & Finansman',
                            rows: [
                              { label: 'Hisse Geri Alımları (Share Repurchases)', key: 'share_repurchases', bold: true },
                              { label: 'Ödenen Nakit Temettüler', key: 'dividends_paid', bold: true },
                              { label: 'Hisse İhracı Girişleri', key: 'share_issuance' },
                              ...(isReit ? [{ label: 'FFO (Funds From Operations)', key: 'ffo', bold: true }] : []),
                            ],
                          },
                        ]
                    ).map((sec) => {
                      const isCollapsed = Boolean(collapsedTableSecs[sec.secId]);
                      return (
                        <React.Fragment key={sec.secId}>
                          <tr
                            onClick={() =>
                              setCollapsedTableSecs((prev) => ({
                                ...prev,
                                [sec.secId]: !prev[sec.secId],
                              }))
                            }
                            className="bg-[#1b2130] hover:bg-[#21283a] cursor-pointer border-y border-[#2a3244]"
                          >
                            <td
                              colSpan={tableColumns.length + 1}
                              className="px-3 py-2 font-sans text-xs font-bold text-sky-300 flex items-center gap-1.5"
                            >
                              <ChevronDown
                                className={`w-3.5 h-3.5 transition-transform ${
                                  isCollapsed ? '-rotate-90' : ''
                                }`}
                              />
                              <span>{sec.title}</span>
                            </td>
                          </tr>
                          {!isCollapsed &&
                            sec.rows.map((row: any) => (
                              <tr
                                key={row.key}
                                className={`border-b border-[#1f2533] hover:bg-[#1a202d] ${
                                  row.bold ? 'bg-[#141923]' : ''
                                }`}
                              >
                                <td
                                  className={`p-3 font-sans sticky left-0 z-[5] ${
                                    row.bold ? 'font-bold text-white bg-[#141923]' : 'text-slate-300 bg-[#161a23]'
                                  }`}
                                >
                                  {row.label}
                                </td>
                                {tableColumns.map((col, idx) => {
                                  const val = (col as any)[row.key] as number | null | undefined;
                                  const formatted = row.isEps
                                    ? val != null && Number.isFinite(val)
                                      ? `$${val.toFixed(2)}`
                                      : '—'
                                    : fmtUsdCompact(val);
                                  const isNeg = typeof val === 'number' && val < 0;
                                  return (
                                    <td
                                      key={`${col.period}-${idx}-${row.key}`}
                                      className={`p-3 text-right ${
                                        row.bold ? 'font-bold' : ''
                                      } ${
                                        isNeg
                                          ? 'text-rose-300'
                                          : idx === 0
                                          ? 'text-[#f5c242]'
                                          : 'text-slate-200'
                                      }`}
                                    >
                                      {formatted}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-xs font-mono border-collapse min-w-[680px]">
                  <thead>
                    <tr className="border-b border-[#252b38] bg-[#131720] text-slate-400">
                      <th className="p-3 text-left font-sans font-semibold">Rasyo</th>
                      {tableColumns.map((col, idx) => (
                        <th
                          key={`${col.period}-${idx}`}
                          className={`p-3 text-right ${idx === 0 ? 'text-[#f5c242] font-bold' : ''}`}
                        >
                          {col.period}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1f2533]">
                    {[
                      {
                        label: 'Brüt Kâr Marjı',
                        fn: (c: UsFinancialPeriod) =>
                          c.revenue && c.gross_profit !== null
                            ? `%${((c.gross_profit / c.revenue) * 100).toFixed(1)}`
                            : '—',
                      },
                      {
                        label: 'Faaliyet Marjı (GAAP)',
                        fn: (c: UsFinancialPeriod) =>
                          c.revenue && c.operating_income !== null
                            ? `%${((c.operating_income / c.revenue) * 100).toFixed(1)}`
                            : '—',
                      },
                      {
                        label: 'SBC-Adj Faaliyet Marjı',
                        fn: (c: UsFinancialPeriod) =>
                          c.revenue && c.operating_income !== null
                            ? `%${(((c.operating_income - (c.sbc ?? 0)) / c.revenue) * 100).toFixed(1)}`
                            : '—',
                      },
                      {
                        label: 'Net Kâr Marjı',
                        fn: (c: UsFinancialPeriod) =>
                          c.revenue && c.net_income !== null
                            ? `%${((c.net_income / c.revenue) * 100).toFixed(1)}`
                            : '—',
                      },
                      {
                        label: 'Özkaynak Kârlılığı (ROE)',
                        fn: (c: UsFinancialPeriod) =>
                          c.total_equity && c.total_equity > 0 && c.net_income !== null
                            ? `%${((c.net_income / c.total_equity) * 100).toFixed(1)}`
                            : '—',
                      },
                      {
                        label: 'Cari Oran',
                        fn: (c: UsFinancialPeriod) =>
                          c.current_assets && c.current_liabilities && c.current_liabilities > 0
                            ? `${(c.current_assets / c.current_liabilities).toFixed(2)}x`
                            : '—',
                      },
                      {
                        label: 'Net Borç / EBITDA',
                        fn: (c: UsFinancialPeriod) => {
                          if (isBankOrIns) return 'Finansal Kurum';
                          const nd = c.net_debt ?? (c.total_debt ?? 0) - (c.total_cash_and_investments ?? 0);
                          if (nd <= 0) return 'Net Nakit';
                          return c.ebitda && c.ebitda > 0 ? `${(nd / c.ebitda).toFixed(2)}x` : '—';
                        },
                      },
                      {
                        label: 'SBC / Gelir Oranı',
                        fn: (c: UsFinancialPeriod) =>
                          c.revenue && c.sbc !== null
                            ? `%${((c.sbc / c.revenue) * 100).toFixed(1)}`
                            : '—',
                      },
                    ].map((r) => (
                      <tr key={r.label} className="hover:bg-[#1a202d]">
                        <td className="p-3 font-sans font-semibold text-slate-200">{r.label}</td>
                        {tableColumns.map((col, idx) => (
                          <td
                            key={`${col.period}-${idx}-${r.label}`}
                            className={`p-3 text-right ${
                              idx === 0 ? 'font-bold text-[#f5c242]' : 'text-slate-200'
                            }`}
                          >
                            {r.fn(col)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>

          {/* ----------------------------------------------------------------------- */}
          {/* BÖLÜM 3: ÇARPANLAR & SEKTÖREL KIYASLAMA (#sec-carpanlar)                */}
          {/* ----------------------------------------------------------------------- */}
          <section
            id="sec-carpanlar"
            className="scroll-mt-28 rounded-2xl border border-[#232A38] bg-[#12161F] p-4 sm:p-7 shadow-xl space-y-5"
          >
            <div className="flex items-center gap-2.5 border-b border-[#282d37] pb-3">
              <span className="w-7 h-7 rounded-lg bg-[#21262d] border border-[#2e3440] flex items-center justify-center font-mono text-sm text-[#f5c242] font-bold">
                3
              </span>
              <h2 className="font-sans text-xl sm:text-2xl font-bold text-white">
                Değerleme Çarpanları &amp; Sektör Kıyaslaması
              </h2>
            </div>

            <div className="space-y-3">
              <div className="text-base font-bold text-white">3.1 Temel Değerleme Çarpanları</div>
              {(() => {
                const getMultipleBadge = (
                  actual: number | null | undefined,
                  bench: number | null | undefined
                ) => {
                  if (!actual || actual <= 0 || !bench || bench <= 0) return null;
                  if (actual <= bench * 0.9) {
                    return {
                      text: 'İskontolu',
                      cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
                    };
                  }
                  if (actual >= bench * 1.15) {
                    return {
                      text: 'Primli',
                      cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
                    };
                  }
                  return {
                    text: 'Sektöre Yakın',
                    cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
                  };
                };

                const bankRoe = valuation.duPont?.roePct ?? null;
                const multipleCards = [
                  {
                    label: 'F/K (TTM)',
                    val: valuation.multiples.peTtm ? `${valuation.multiples.peTtm}x` : '—',
                    sub:
                      valuation.multiples.benchmarkPe > 0
                        ? `Sektör: ${valuation.multiples.benchmarkPe}x`
                        : '—',
                    badge: getMultipleBadge(
                      valuation.multiples.peTtm,
                      valuation.multiples.benchmarkPe
                    ),
                  },
                  {
                    label: 'İleri F/K (Fwd)',
                    val: valuation.multiples.forwardPe ? `${valuation.multiples.forwardPe}x` : '—',
                    sub: 'Gelecek 12A EPS',
                    badge: null,
                  },
                  isBankOrIns
                    ? {
                        label: 'Özsermaye Kârlılığı (ROE)',
                        val: bankRoe !== null ? `%${bankRoe.toFixed(1)}` : '—',
                        sub: `Sermaye Maliyeti (Ke): %${wacc.costOfEquityPct.toFixed(1)}`,
                        badge:
                          bankRoe !== null
                            ? bankRoe >= wacc.costOfEquityPct
                              ? {
                                  text: 'Değer Yaratıyor',
                                  cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
                                }
                              : {
                                  text: 'Ke Altında',
                                  cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
                                }
                            : null,
                      }
                    : {
                        label: 'FD/FAVÖK',
                        val: valuation.multiples.evToEbitda
                          ? `${valuation.multiples.evToEbitda}x`
                          : '—',
                        sub: `Sektör: ${valuation.multiples.benchmarkEvToEbitda}x`,
                        badge: getMultipleBadge(
                          valuation.multiples.evToEbitda,
                          valuation.multiples.benchmarkEvToEbitda
                        ),
                      },
                  {
                    label: isReit ? 'P/FFO' : 'FD / Satışlar',
                    val: isReit
                      ? valuation.multiples.pToFfo
                        ? `${valuation.multiples.pToFfo}x`
                        : '—'
                      : valuation.multiples.evToSales
                      ? `${valuation.multiples.evToSales}x`
                      : '—',
                    sub: isReit
                      ? `Sektör: ${valuation.multiples.benchmarkPFfo ?? 16}x`
                      : 'EV / Revenue',
                    badge: isReit
                      ? getMultipleBadge(
                          valuation.multiples.pToFfo,
                          valuation.multiples.benchmarkPFfo ?? 16
                        )
                      : null,
                  },
                  {
                    label: 'PD / DD (P/B)',
                    val: valuation.multiples.pb ? `${valuation.multiples.pb}x` : '—',
                    sub: `Sektör: ${valuation.multiples.benchmarkPb ?? '—'}x`,
                    badge: getMultipleBadge(
                      valuation.multiples.pb,
                      valuation.multiples.benchmarkPb
                    ),
                  },
                  {
                    label: 'SBC-Adj FCF Verimi',
                    val:
                      valuation.multiples.sbcAdjFcfYieldPct !== null
                        ? `%${valuation.multiples.sbcAdjFcfYieldPct.toFixed(2)}`
                        : '—',
                    sub: `ABD 10Y: %${wacc.riskFreeRatePct.toFixed(2)}`,
                    badge: null,
                  },
                ];

                return (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    {multipleCards.map((card) => (
                      <div
                        key={card.label}
                        className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-4 space-y-1.5 min-w-0 flex flex-col justify-between"
                      >
                        <div className="text-xs text-slate-400 truncate">{card.label}</div>
                        <div className="text-base sm:text-lg font-mono font-black text-white">
                          {card.val}
                        </div>
                        <div className="flex items-center justify-between gap-1.5 flex-wrap">
                          <span className="text-[11px] font-mono text-slate-400 truncate">
                            {card.sub}
                          </span>
                          {card.badge && (
                            <span
                              className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border shrink-0 ${card.badge.cls}`}
                            >
                              {card.badge.text}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>

            {analyzedPeers.length > 0 && (
              <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 space-y-3 overflow-x-auto">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="text-sm sm:text-base font-bold text-white">
                    3.2 Sektör İçi Akran Karşılaştırma Matrisi ({profile.sectorLabel})
                  </div>
                  <span className="text-xs font-mono text-slate-400">
                    {analyzedPeers.length + 1} Şirket Kıyaslaması
                  </span>
                </div>
                <table className="w-full text-xs font-mono border-collapse min-w-[740px]">
                  <thead>
                    <tr className="border-b border-[#252b38] text-slate-400">
                      <th className="p-2.5 text-left">Sembol</th>
                      <th className="p-2.5 text-right">Fiyat</th>
                      <th className="p-2.5 text-right">12A Hedef</th>
                      <th className="p-2.5 text-right">Potansiyel</th>
                      <th className="p-2.5 text-right">ROIC / WACC</th>
                      <th className="p-2.5 text-right">SBC / Gelir</th>
                      <th className="p-2.5 text-right">Hissedar Getirisi</th>
                      <th className="p-2.5 text-center">Skor &amp; Karar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1e2432]">
                    <tr className="bg-[#1b2232]/80">
                      <td className="p-2.5 font-black text-[#f5c242]">{profile.ticker} (Mevcut)</td>
                      <td className="p-2.5 text-right text-white">${valuation.currentPriceUsd.toFixed(2)}</td>
                      <td className="p-2.5 text-right text-[#f5c242]">
                        ${valuation.targetPrice12mUsd.toFixed(2)}
                      </td>
                      <td
                        className={`p-2.5 text-right font-bold ${
                          valuation.upsidePct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {valuation.upsidePct >= 0 ? '+' : ''}%{valuation.upsidePct.toFixed(1)}
                      </td>
                      <td className="p-2.5 text-right text-slate-200">
                        {forensic.roicPct !== null ? `%${forensic.roicPct.toFixed(1)}` : '—'} / %
                        {wacc.waccPct.toFixed(1)}
                      </td>
                      <td className="p-2.5 text-right text-slate-200">
                        {sbcAndYield.sbcToRevenuePct !== null ? `%${sbcAndYield.sbcToRevenuePct.toFixed(1)}` : '—'}
                      </td>
                      <td className="p-2.5 text-right text-sky-300">
                        {sbcAndYield.totalShareholderYieldPct !== null
                          ? `%${sbcAndYield.totalShareholderYieldPct.toFixed(2)}`
                          : '—'}
                      </td>
                      <td className="p-2.5 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded border text-[11px] font-bold ${
                            valuation.finalDecision === 'AL'
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : valuation.finalDecision === 'ALMA'
                              ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                              : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                          }`}
                        >
                          {valuation.finalDecision} ({valuation.score})
                        </span>
                      </td>
                    </tr>
                    {analyzedPeers.map((peer) => (
                      <tr
                        key={peer.id}
                        onClick={() => onSelectPeerTicker(peer.ticker)}
                        className="hover:bg-[#1c2231] cursor-pointer"
                      >
                        <td className="p-2.5 font-bold text-white">{peer.ticker}</td>
                        <td className="p-2.5 text-right text-slate-200">${peer.priceUsd.toFixed(2)}</td>
                        <td className="p-2.5 text-right text-[#f5c242]">
                          ${peer.targetPrice12mUsd.toFixed(2)}
                        </td>
                        <td
                          className={`p-2.5 text-right font-bold ${
                            peer.upsidePct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {peer.upsidePct >= 0 ? '+' : ''}%{peer.upsidePct.toFixed(1)}
                        </td>
                        <td className="p-2.5 text-right text-slate-300">
                          {peer.roicPct !== null ? `%${peer.roicPct.toFixed(1)}` : '—'} / %
                          {peer.waccUsdPct.toFixed(1)}
                        </td>
                        <td className="p-2.5 text-right text-slate-300">
                          {peer.sbcToRevenuePct !== null ? `%${peer.sbcToRevenuePct.toFixed(1)}` : '—'}
                        </td>
                        <td className="p-2.5 text-right text-sky-300">
                          {peer.totalShareholderYieldPct !== null
                            ? `%${peer.totalShareholderYieldPct.toFixed(2)}`
                            : '—'}
                        </td>
                        <td className="p-2.5 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded border text-[11px] font-bold ${
                              peer.decision === 'AL'
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                : peer.decision === 'ALMA'
                                ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                                : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            }`}
                          >
                            {peer.decision} ({peer.score})
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* ----------------------------------------------------------------------- */}
          {/* BÖLÜM 4: DEĞERLEME (#sec-adildeger)                                     */}
          {/* ----------------------------------------------------------------------- */}
          <section
            id="sec-adildeger"
            className="scroll-mt-28 rounded-2xl border border-[#232A38] bg-[#12161F] p-4 sm:p-7 shadow-xl space-y-6"
          >
            <div className="flex items-center gap-2.5 border-b border-[#282d37] pb-3">
              <span className="w-7 h-7 rounded-lg bg-[#21262d] border border-[#2e3440] flex items-center justify-center font-mono text-sm text-[#f5c242] font-bold">
                4
              </span>
              <h2 className="font-sans text-xl sm:text-2xl font-bold text-white">Değerleme</h2>
            </div>

            <UsValuationCard
              valuation={valuation}
              wacc={wacc}
              forensic={forensic}
              consensus={quote?.consensus}
            />
          </section>

          {/* ----------------------------------------------------------------------- */}
          {/* BÖLÜM 5: TEMETTÜ & HİSSE GERİ ALIMI (#sec-temettu)                      */}
          {/* ----------------------------------------------------------------------- */}
          <section
            id="sec-temettu"
            className="scroll-mt-28 rounded-2xl border border-[#232A38] bg-[#12161F] p-4 sm:p-7 shadow-xl space-y-6"
          >
            <div className="flex items-center gap-2.5 border-b border-[#282d37] pb-3">
              <span className="w-7 h-7 rounded-lg bg-[#21262d] border border-[#2e3440] flex items-center justify-center font-mono text-sm text-[#f5c242] font-bold">
                5
              </span>
              <h2 className="font-sans text-xl sm:text-2xl font-bold text-white">
                Temettü &amp; Hisse Geri Alımı (Shareholder Yield)
              </h2>
            </div>

            <UsSbcYieldCard
              sbcAndYield={sbcAndYield}
              annualHistory={annualHistory}
              dividendHistory={quote?.dividendHistory}
            />
          </section>

          {/* ----------------------------------------------------------------------- */}
          {/* BÖLÜM 6: SERMAYE TAHSİSİ & ADLİ DENETİM (#sec-rehberlik)                */}
          {/* ----------------------------------------------------------------------- */}
          <section
            id="sec-rehberlik"
            className="scroll-mt-28 rounded-2xl border border-[#232A38] bg-[#12161F] p-4 sm:p-7 shadow-xl space-y-6"
          >
            <div className="flex items-center gap-2.5 border-b border-[#282d37] pb-3">
              <span className="w-7 h-7 rounded-lg bg-[#21262d] border border-[#2e3440] flex items-center justify-center font-mono text-sm text-[#f5c242] font-bold">
                6
              </span>
              <h2 className="font-sans text-xl sm:text-2xl font-bold text-white">
                Sermaye Tahsisi &amp; 4 Boyutlu Adli Denetim
              </h2>
            </div>

            <UsForensicCard forensic={forensic} ttm={ttm} sbcAndYield={sbcAndYield} />
          </section>

          {/* ----------------------------------------------------------------------- */}
          {/* BÖLÜM 7: YATIRIM TEZİ (#sec-yatirim-tezi)                               */}
          {/* ----------------------------------------------------------------------- */}
          <section
            id="sec-yatirim-tezi"
            className="scroll-mt-28 rounded-2xl border border-[#232A38] bg-[#12161F] p-4 sm:p-7 shadow-xl space-y-6"
          >
            <div className="flex items-center gap-2.5 border-b border-[#282d37] pb-3">
              <span className="w-7 h-7 rounded-lg bg-[#21262d] border border-[#2e3440] flex items-center justify-center font-mono text-sm text-[#f5c242] font-bold">
                7
              </span>
              <h2 className="font-sans text-xl sm:text-2xl font-bold text-white">Yatırım Tezi</h2>
            </div>

            {/* 7.1 Karar Özeti */}
            <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 sm:p-6 space-y-2.5">
              <div className="text-base font-bold text-white">{thesis.verdictTitle}</div>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {thesis.executiveSummary}
              </p>
            </div>

            {/* 7.2 Güçlü Yönler & 7.3 Ayı Senaryosu */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 space-y-3">
                <div className="flex items-center gap-2 border-b border-[#282d37] pb-2.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-sm sm:text-base font-bold text-white">
                    7.2 Rekabet Güçleri &amp; Değer Sürücüleri
                  </span>
                </div>
                <ul className="space-y-2.5">
                  {thesis.strengths.map((s, idx) => (
                    <li
                      key={idx}
                      className="font-sans text-sm text-slate-200 bg-[#1d222e] border border-[#323a4b] rounded-xl p-3.5 leading-[1.7] flex items-start gap-2.5"
                    >
                      <span className="font-mono font-bold text-emerald-400 shrink-0">+</span>
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="bg-[#161a23] border border-rose-500/30 rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-[#282d37] pb-2.5">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span className="text-sm sm:text-base font-bold text-white">
                      7.3 Ayı Senaryosu &amp; Değer Tuzağı Riskleri
                    </span>
                  </div>
                  <span className="text-xs font-mono px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30">
                    {forensic.valueTrapSeverity}
                  </span>
                </div>
                <ul className="space-y-2.5">
                  {thesis.bearCaseRisks.map((r, idx) => (
                    <li
                      key={idx}
                      className="font-sans text-sm text-slate-200 bg-[#1e151a] border border-rose-500/25 rounded-xl p-3.5 leading-[1.7] flex items-start gap-2.5"
                    >
                      <span className="font-mono font-bold text-rose-400 shrink-0">0{idx + 1}</span>
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* 7.4 Katalizörler & Tezi Bozan Eşik Kriterleri */}
            <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="text-sm sm:text-base font-bold text-white border-b border-[#282d37] pb-2.5">
                7.4 İzleme Katalizörleri &amp; Tezi Bozan Eşik Kriterleri
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-4 space-y-3">
                  <div className="text-xs sm:text-sm font-bold text-cyan-300">
                    Pozitif Katalizörler
                  </div>
                  <ul className="space-y-2.5">
                    {thesis.catalysts.map((item) => {
                      const isExp = Boolean(expandedThesisItems[item.id]);
                      return (
                        <li
                          key={item.id}
                          onClick={() =>
                            setExpandedThesisItems((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                          }
                          className="bg-[#242a38] hover:bg-[#293040] p-3.5 rounded-xl border border-[#384152] space-y-1.5 cursor-pointer transition"
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-xs font-bold text-white">{item.category}</span>
                            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                              {item.threshold}
                            </span>
                          </div>
                          <p className={`text-xs text-slate-200 leading-relaxed ${isExp ? '' : 'line-clamp-2'}`}>
                            {item.text}
                          </p>
                          <div className="flex items-center justify-between text-xs font-mono text-slate-400 pt-0.5">
                            <span>{item.period}</span>
                            <span className="text-cyan-300">{isExp ? 'Küçült' : 'Detay'}</span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-bold text-rose-300">
                      Tezi Bozan Risk Eşikleri
                    </span>
                    {breachedBreakers.length > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40">
                        {breachedBreakers.length} Eşik Aşıldı
                      </span>
                    )}
                  </div>
                  <ul className="space-y-2.5">
                    {thesis.thesisBreakers.map((item) => {
                      const isExp = Boolean(expandedThesisItems[item.id]);
                      const isBreached = item.status === 'breached';
                      return (
                        <li
                          key={item.id}
                          onClick={() =>
                            setExpandedThesisItems((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                          }
                          className={`p-3.5 rounded-xl border space-y-1.5 cursor-pointer transition ${
                            isBreached
                              ? 'bg-rose-950/30 border-rose-500/60'
                              : 'bg-[#242a38] hover:bg-[#293040] border-[#384152]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-xs font-bold text-white">{item.category}</span>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {isBreached && (
                                <span className="text-xs font-mono font-black px-2 py-0.5 rounded bg-rose-500 text-white">
                                  EŞİK AŞILDI{item.actualLabel ? ` (${item.actualLabel})` : ''}
                                </span>
                              )}
                              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30">
                                {item.threshold}
                              </span>
                            </div>
                          </div>
                          <p className={`text-xs text-slate-200 leading-relaxed ${isExp ? '' : 'line-clamp-2'}`}>
                            {item.text}
                          </p>
                          <div className="flex items-center justify-between text-xs font-mono text-slate-400 pt-0.5">
                            <span>{item.actualLabel ? `Güncel: ${item.actualLabel}` : item.period}</span>
                            <span className="text-rose-300">{isExp ? 'Küçült' : 'Detay'}</span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            </div>

            {/* 7.5 SEC 10-K / 10-Q / 8-K Resmi Bildirim Bulguları */}
            {bundle.filings.length > 0 && (
              <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 sm:p-6 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap border-b border-[#282d37] pb-2.5">
                  <span className="text-sm sm:text-base font-bold text-white">
                    7.5 SEC EDGAR Faaliyet Raporu ve Resmi Bildirimler (10-K / 10-Q / 8-K)
                  </span>
                  <button
                    type="button"
                    onClick={() => scrollToSection('sec-gecmis')}
                    className="text-xs font-mono text-sky-300 hover:text-white cursor-pointer"
                  >
                    Tüm Bildirimler ({bundle.filings.length}) →
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {bundle.filings.slice(0, 4).map((f) => (
                    <a
                      key={f.accessionNumber}
                      href={f.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3 rounded-xl bg-[#11141c] hover:bg-[#19202e] border border-[#252b38] flex items-center justify-between gap-2 transition"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                            {f.form}
                          </span>
                          <span className="text-xs font-mono text-slate-400">{f.filingDate}</span>
                        </div>
                        <div className="text-xs text-slate-200 truncate mt-1">
                          {f.description || f.primaryDocument}
                        </div>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* ----------------------------------------------------------------------- */}
          {/* BÖLÜM 8: ANALİZ RAPORU (#sec-analist — Romen Rakamlı Kartlar)           */}
          {/* ----------------------------------------------------------------------- */}
          <section
            id="sec-analist"
            className="scroll-mt-28 rounded-2xl border border-[#232A38] bg-[#12161F] p-4 sm:p-7 shadow-xl space-y-5"
          >
            <div className="flex items-center justify-between border-b border-[#282d37] pb-3.5 flex-wrap gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-[#21262d] border border-[#2e3440] flex items-center justify-center font-mono text-sm text-[#f5c242] font-bold">
                  8
                </span>
                <h2 className="font-sans text-xl sm:text-2xl font-bold text-white">Analiz Raporu</h2>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {chapters.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const anyOpen = chapters.some((c) => !collapsedChapters[c.id]);
                      if (anyOpen) {
                        const next: Record<string, boolean> = {};
                        chapters.forEach((c) => {
                          next[c.id] = true;
                        });
                        setCollapsedChapters(next);
                      } else {
                        setCollapsedChapters({});
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-mono font-semibold bg-[#161a23] hover:bg-[#212634] text-[#f5c242] border border-[#2a3140] cursor-pointer"
                  >
                    {chapters.some((c) => !collapsedChapters[c.id])
                      ? 'Bölümleri Daralt'
                      : 'Tüm Bölümleri Aç'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleCopyReport}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#161a23] hover:bg-[#212634] text-slate-200 border border-[#2a3140] flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedReport ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedReport ? 'Kopyalandı' : 'Kopyala'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadMarkdown}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#161a23] hover:bg-[#212634] text-slate-200 border border-[#2a3140] flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Markdown İndir</span>
                </button>

                <button
                  type="button"
                  onClick={() => typeof window !== 'undefined' && window.print()}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#161a23] hover:bg-[#212634] text-slate-200 border border-[#2a3140] flex items-center gap-1.5 cursor-pointer print:hidden"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>PDF / Yazdır</span>
                </button>
              </div>
            </div>

            {/* Hızlı Bölüm Atlama Hapları */}
            {chapters.length > 1 && (
              <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-4 flex items-center gap-2 flex-wrap">
                {chapters.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      setCollapsedChapters((prev) => ({ ...prev, [ch.id]: false }));
                      const el = document.getElementById(ch.id);
                      if (el) {
                        const y = el.getBoundingClientRect().top + window.scrollY - 96;
                        window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-[#1d222e] hover:bg-[#242a38] text-slate-200 hover:text-[#f5c242] border border-[#323a4b] transition cursor-pointer"
                  >
                    <span className="font-mono font-bold text-[#f5c242]">{ch.roman}.</span>
                    <span>{ch.shortTag}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-5">
              {chapters.map((ch) => {
                const isCollapsed = Boolean(collapsedChapters[ch.id]);
                return (
                  <div
                    key={ch.id}
                    id={ch.id}
                    className="scroll-mt-28 bg-[#161a23] border border-[#2a3140] rounded-2xl shadow-xl overflow-hidden transition-all"
                  >
                    <div
                      onClick={() =>
                        setCollapsedChapters((prev) => ({ ...prev, [ch.id]: !prev[ch.id] }))
                      }
                      className="bg-[#1d222e] hover:bg-[#242a38] border-b border-[#2b3242] px-5 sm:px-6 py-4 flex items-center justify-between gap-3 cursor-pointer select-none transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-[#f5c242]/15 border border-[#f5c242]/35 flex items-center justify-center font-mono text-sm font-black text-[#f5c242] shrink-0 shadow-sm">
                          {ch.roman}
                        </span>
                        <h3 className="font-sans text-base sm:text-lg font-bold text-white tracking-wide truncate">
                          {ch.title}
                        </h3>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                          isCollapsed ? '-rotate-90' : 'rotate-0 text-[#f5c242]'
                        }`}
                      />
                    </div>

                    {!isCollapsed && (
                      <div className="p-5 sm:p-7 bg-[#131720] space-y-5">
                        <div className="prose prose-invert prose-sm max-w-none font-sans text-sm leading-[1.8] text-slate-200">
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm, remarkMath]}
                            rehypePlugins={[rehypeKatex]}
                            components={{
                              h1: ({ ...props }) => (
                                <h1
                                  className="font-sans text-lg sm:text-xl font-bold text-[#f5c242] border-b border-[#2e3440] pb-2 mt-4 mb-3"
                                  {...props}
                                />
                              ),
                              h2: ({ children, ...props }: any) => (
                                <div className="mt-5 mb-2.5 pt-3.5 border-t border-[#262c38] first:mt-0 first:pt-0 first:border-0">
                                  <div className="flex items-center gap-2">
                                    <span className="w-1.5 h-4 bg-[#f5c242] rounded-full inline-block" />
                                    <h2
                                      className="font-sans text-sm sm:text-base font-bold text-white tracking-wide m-0"
                                      {...props}
                                    >
                                      {children}
                                    </h2>
                                  </div>
                                </div>
                              ),
                              h3: ({ children, ...props }: any) => {
                                const text = extractChildrenText(children);
                                let badgeColor = 'text-[#f5c242] bg-[#f5c242]/10 border-[#f5c242]/30';
                                let icon = '📌';
                                if (/karar|tez|fırsat/i.test(text)) {
                                  badgeColor = 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30';
                                  icon = '🎯';
                                } else if (/katalizör/i.test(text)) {
                                  badgeColor = 'text-cyan-400 bg-cyan-500/10 border-cyan-500/30';
                                  icon = '⚡';
                                } else if (/risk|kırmızı/i.test(text)) {
                                  badgeColor = 'text-rose-400 bg-rose-500/10 border-rose-500/30';
                                  icon = '⚠️';
                                } else if (/değerleme|fiyat|hedef|çarpan/i.test(text)) {
                                  badgeColor = 'text-[#f5c242] bg-[#f5c242]/10 border-[#f5c242]/30';
                                  icon = '💎';
                                }
                                return (
                                  <div className="mt-4 mb-2.5 pt-1">
                                    <div
                                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-sans font-bold ${badgeColor} shadow-sm`}
                                    >
                                      <span>{icon}</span>
                                      <h3 className="m-0 font-sans text-xs sm:text-sm font-bold text-white" {...props}>
                                        {children}
                                      </h3>
                                    </div>
                                  </div>
                                );
                              },
                              p: ({ children, ...props }: any) => (
                                <p className="text-sm leading-[1.8] mb-3 text-slate-200 font-sans" {...props}>
                                  {enrichUsReportNode(children, 'p')}
                                </p>
                              ),
                              ul: ({ ...props }) => (
                                <ul className="space-y-2 my-3 text-slate-200 pl-1 list-none" {...props} />
                              ),
                              ol: ({ ...props }) => (
                                <ol className="space-y-2 my-3 text-slate-200 pl-1 list-none" {...props} />
                              ),
                              li: ({ children, ...props }: any) => (
                                <li
                                  className="border-l-2 border-[#2e3646] hover:border-[#f5c242]/80 pl-3.5 py-1 flex items-start gap-2.5 text-sm leading-[1.8] transition-colors"
                                  {...props}
                                >
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#f5c242]/85 mt-2.5 shrink-0" />
                                  <div className="flex-1 min-w-0">{enrichUsReportNode(children, 'li')}</div>
                                </li>
                              ),
                              strong: ({ children, ...props }: any) => {
                                const text = extractChildrenText(children).trim();
                                if (/^(AL|GÜÇLÜ AL)$/i.test(text)) {
                                  return (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-black font-mono bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 mx-1 align-middle">
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                                      {text}
                                    </span>
                                  );
                                }
                                if (/^(ALMA|OLUMSUZ)$/i.test(text)) {
                                  return (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-black font-mono bg-rose-500/20 text-rose-300 border border-rose-500/40 mx-1 align-middle">
                                      <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                                      {text}
                                    </span>
                                  );
                                }
                                if (/^(NÖTR|TEMKİNLİ)$/i.test(text)) {
                                  return (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-black font-mono bg-amber-500/20 text-amber-300 border border-amber-500/40 mx-1 align-middle">
                                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                                      {text}
                                    </span>
                                  );
                                }
                                if (/^OLUMLU/i.test(text)) {
                                  return (
                                    <span className="text-emerald-400 font-semibold" {...props}>
                                      {children}
                                    </span>
                                  );
                                }
                                if (/^[+-]?\$\d[\d.,]*[BMTK]?$/i.test(text)) {
                                  return (
                                    <span className="text-[#f5c242] font-mono font-semibold" {...props}>
                                      {children}
                                    </span>
                                  );
                                }
                                if (/^[+-]?%\s*[+-]?\d/.test(text)) {
                                  const isNeg = /^-|%\s*-/.test(text);
                                  return (
                                    <span
                                      className={`font-mono font-semibold ${
                                        isNeg ? 'text-rose-400' : 'text-emerald-400'
                                      }`}
                                      {...props}
                                    >
                                      {children}
                                    </span>
                                  );
                                }
                                if (/^\d+(?:\.\d+)?x$/i.test(text)) {
                                  return (
                                    <span className="text-sky-300 font-mono font-semibold" {...props}>
                                      {children}
                                    </span>
                                  );
                                }
                                return (
                                  <strong className="text-white font-semibold" {...props}>
                                    {children}
                                  </strong>
                                );
                              },
                              table: ({ children, ...props }: any) => (
                                <div className="overflow-x-auto my-4 rounded-xl border border-[#252c3a] bg-[#0f131b]">
                                  <table className="w-full text-xs font-mono border-collapse" {...props}>
                                    {children}
                                  </table>
                                </div>
                              ),
                              thead: ({ ...props }: any) => (
                                <thead className="bg-[#181d29] border-b border-[#283040] text-slate-300" {...props} />
                              ),
                              th: ({ ...props }: any) => (
                                <th className="px-3.5 py-2.5 font-sans font-bold text-left" {...props} />
                              ),
                              td: ({ children, ...props }: any) => (
                                <td className="px-3.5 py-2.5 border-t border-[#1e2432] text-slate-200" {...props}>
                                  {enrichUsReportNode(children, 'td')}
                                </td>
                              ),
                            }}
                          >
                            {ch.body}
                          </ReactMarkdown>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* 8.2 Nihai Analist Hükmü & Portföy Konumlandırma Özeti Kartı */}
            <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 sm:p-6 shadow-xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#282d37] pb-3.5">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center font-mono font-black text-xs border ${decisionBadgeCls}`}
                  >
                    {valuation.finalDecision}
                  </div>
                  <span className="font-sans text-base sm:text-lg font-bold text-white block leading-snug">
                    8.2 Karar ve Portföy Özeti
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-[#1d222e] border border-[#323a4b] rounded-xl p-3">
                <div className="bg-[#161a23] border border-[#2a3140] rounded-lg p-3.5 space-y-1">
                  <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">Genel Skor</div>
                  <div className="text-sm font-mono font-bold text-white">{valuation.score}/100</div>
                  <div className="text-xs text-slate-300">
                    {valuation.finalDecision === 'AL'
                      ? 'Temel Kalite Onaylı'
                      : valuation.finalDecision === 'ALMA'
                      ? 'Sermaye Koruma Freni'
                      : 'Koşullu İzleme'}
                  </div>
                </div>
                <div className="bg-[#161a23] border border-[#2a3140] rounded-lg p-3.5 space-y-1">
                  <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
                    Portföy Stratejisi
                  </div>
                  <div
                    className={`text-xs sm:text-sm font-bold leading-snug ${
                      valuation.finalDecision === 'AL'
                        ? 'text-emerald-400'
                        : valuation.finalDecision === 'ALMA'
                        ? 'text-rose-400'
                        : 'text-amber-300'
                    }`}
                  >
                    {valuation.finalDecision === 'AL'
                      ? 'Kademeli Alım & Çekirdek Portföyde Taşı'
                      : valuation.finalDecision === 'ALMA'
                      ? 'Nakit Koruma & Portföy Dışı Tut'
                      : 'Mevcut Pozisyonu Koru / Teyit Bekle'}
                  </div>
                </div>
                <div className="bg-[#161a23] border border-[#2a3140] rounded-lg p-3.5 space-y-1">
                  <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
                    12A Hedef &amp; Stres Tabanı
                  </div>
                  <div className="text-xs sm:text-sm font-mono font-bold text-white">
                    <div>
                      Hedef: <span className="text-[#f5c242]">${valuation.targetPrice12mUsd.toFixed(2)}</span>
                    </div>
                    <div className="text-slate-300">
                      Taban: <span className="text-rose-300">${valuation.bearPriceUsd.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
                <div className="bg-[#161a23] border border-[#2a3140] rounded-lg p-3.5 space-y-1">
                  <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
                    EVA &amp; Sahip FCF
                  </div>
                  <div className="text-xs sm:text-sm font-mono font-bold text-white">
                    <div>
                      EVA:{' '}
                      <span
                        className={
                          (forensic.evaSpreadPct ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }
                      >
                        {forensic.evaSpreadPct !== null
                          ? `${forensic.evaSpreadPct >= 0 ? '+' : ''}${forensic.evaSpreadPct.toFixed(1)} puan`
                          : '—'}
                      </span>
                    </div>
                    <div className="text-slate-300">
                      Sahip FCF: {fmtUsdCompact(sbcAndYield.fcfSbcAdjustedUsd)}
                    </div>
                  </div>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {valuation.finalDecision === 'AL'
                  ? `${profile.ticker} hissesinde güncel $${valuation.currentPriceUsd.toFixed(
                      2
                    )} seviyesi ile $${valuation.bearPriceUsd.toFixed(
                      2
                    )} stres tabanı arasındaki bölge kademeli biriktirme alanıdır. 12 aylık $${valuation.targetPrice12mUsd.toFixed(
                      2
                    )} hedef değere yakınsama sürecinde çeyreklik 10-Q bilançolarında SBC-düzeltmeli sahip nakit akışı korundukça pozisyon taşınmalıdır.`
                  : valuation.finalDecision === 'ALMA'
                  ? `${profile.ticker} için değerleme primi ve/veya adli denetim bulguları (EVA: ${
                      forensic.evaSpreadPct?.toFixed(1) ?? '—'
                    } puan) nedeniyle sermaye koruma disiplini önceliklidir; fiyat emniyet marjı bölgesine çekilene kadar temkinli kalınmalıdır.`
                  : `${profile.ticker} hissesinde yeni agresif alım yerine mevcut ağırlığın korunması ve izleme listesinde tutulması uygundur; pozisyon artışı için fiyatın $${valuation.bearPriceUsd.toFixed(
                      2
                    )} tabanına yaklaşması veya FCF dönüşümünün hızlanması beklenmelidir.`}
              </p>
            </div>
          </section>

          {/* ----------------------------------------------------------------------- */}
          {/* BÖLÜM 9: SEC EDGAR BİLDİRİMLERİ & GEÇMİŞ (#sec-gecmis)                  */}
          {/* ----------------------------------------------------------------------- */}
          <section
            id="sec-gecmis"
            className="scroll-mt-28 rounded-2xl border border-[#232A38] bg-[#12161F] p-4 sm:p-7 shadow-xl space-y-5"
          >
            <div className="flex items-center gap-2.5 border-b border-[#282d37] pb-3">
              <span className="w-7 h-7 rounded-lg bg-[#21262d] border border-[#2e3440] flex items-center justify-center font-mono text-sm text-[#f5c242] font-bold">
                9
              </span>
              <h2 className="font-sans text-xl sm:text-2xl font-bold text-white">
                SEC EDGAR Resmi Bildirimleri &amp; Analiz Geçmişi
              </h2>
            </div>

            <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 space-y-3">
              <div className="text-sm font-bold text-white">
                Resmi SEC Bildirimleri (10-K / 10-Q / 8-K)
              </div>
              {bundle.filings.length === 0 ? (
                <div className="text-xs text-slate-400">Kayıtlı SEC bildirimi bulunamadı.</div>
              ) : (
                <div className="divide-y divide-[#222836]">
                  {bundle.filings.map((f) => (
                    <a
                      key={f.accessionNumber}
                      href={f.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-3 px-2 flex items-center justify-between gap-3 hover:bg-[#1c2230] rounded-lg transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 shrink-0">
                          {f.form}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            {f.description || f.primaryDocument}
                          </div>
                          <div className="text-xs font-mono text-slate-500">
                            Yayım: {f.filingDate} {f.reportDate ? `• Dönem: ${f.reportDate}` : ''}
                          </div>
                        </div>
                      </div>
                      <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
                    </a>
                  ))}
                </div>
              )}
            </div>

            {tickerSnapshots.length > 0 && (
              <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 space-y-3">
                <div className="text-sm font-bold text-white">
                  {profile.ticker} Kayıtlı Değerleme Geçmişi
                </div>
                <div className="divide-y divide-[#222836] text-xs font-mono">
                  {tickerSnapshots.map((snap) => (
                    <div key={snap.id} className="py-2.5 flex items-center justify-between gap-3 flex-wrap">
                      <span className="text-slate-300">{snap.period}</span>
                      <span className="text-white">
                        Fiyat: ${snap.priceUsd.toFixed(2)} ➔ 12A Hedef: ${snap.targetPrice12mUsd.toFixed(2)}
                      </span>
                      <span className="font-bold text-[#f5c242]">
                        {snap.decision} ({snap.score}/100)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
