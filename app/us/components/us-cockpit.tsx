'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Plus,
  X,
  RefreshCw,
  Search,
  BarChart3,
  ArrowUpRight,
  ArrowRight,
  ArrowUpDown,
  Star,
  Clock,
  Activity,
  FileText,
  ExternalLink,
  Trash2,
  Briefcase,
  Layers,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  YAxis,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import type {
  UsCockpitCardData,
  UsCockpitChartRange,
  UsCockpitOverview,
  UsSavedReport,
  UsSectorArchetype,
} from '@/lib/us/types';
import type { UsMainView } from './us-header';

const US_STORAGE_CARDS_KEY = 'fv_us_cockpit_cards_v1';

const MONOGRAM_PALETTES = [
  'bg-sky-500/15 text-sky-300 border-sky-500/35',
  'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  'bg-amber-500/15 text-amber-300 border-amber-500/35',
  'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
  'bg-indigo-500/15 text-indigo-300 border-indigo-500/35',
];

function getMonogramCls(ticker: string): string {
  const s = (ticker || '').toUpperCase().trim();
  if (!s) return MONOGRAM_PALETTES[0];
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = (hash * 31 + s.charCodeAt(i)) % MONOGRAM_PALETTES.length;
  }
  return MONOGRAM_PALETTES[Math.abs(hash) % MONOGRAM_PALETTES.length];
}

function formatMarketCapUsd(val: number | null | undefined): string {
  if (!val || !Number.isFinite(val) || val <= 0) return '—';
  if (val >= 1e12) return `$${(val / 1e12).toFixed(2)}T`;
  if (val >= 1e9) return `$${(val / 1e9).toFixed(1)}B`;
  if (val >= 1e6) return `$${(val / 1e6).toFixed(1)}M`;
  return `$${val.toFixed(0)}`;
}

function formatPct(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const sign = val > 0 ? '+' : '';
  return `${sign}%${val.toFixed(1)}`;
}

const fmtNum = (val: unknown, decimals = 2): string =>
  typeof val === 'number' && Number.isFinite(val) ? val.toFixed(decimals) : '—';

function UsStockComparisonCard({
  ticker,
  onRemove,
  onOpenTicker,
  refreshToken,
}: {
  ticker: string;
  onRemove: (ticker: string) => void;
  onOpenTicker: (ticker: string) => void;
  refreshToken: number;
}) {
  const [range, setRange] = useState<UsCockpitChartRange>('1G');
  const [card, setCard] = useState<UsCockpitCardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [cardError, setCardError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const loadCard = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setCardError(null);
    try {
      const res = await fetch(
        `/api/us/cockpit/card?ticker=${encodeURIComponent(ticker)}&range=${range}`,
        { cache: 'no-store', signal: controller.signal }
      );
      if (!res.ok) {
        if (!controller.signal.aborted) setCardError('Veri alınamadı');
        return;
      }
      const json = await res.json();
      if (!controller.signal.aborted && json?.success && json?.card) {
        setCard(json.card);
      } else if (!controller.signal.aborted) {
        setCardError('Veri boş');
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' || controller.signal.aborted) return;
      setCardError('Bağlantı hatası');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [ticker, range]);

  useEffect(() => {
    setLoading(true);
    loadCard();
    return () => abortRef.current?.abort();
  }, [loadCard, refreshToken]);

  const hasValidPct = typeof card?.changePct === 'number' && Number.isFinite(card.changePct);
  const isPositive = (hasValidPct ? (card!.changePct as number) : 0) >= 0;
  const strokeColor = isPositive ? '#22c55e' : '#ef4444';

  return (
    <div className="fv-card bg-[#13161b] border border-[#232730] hover:border-[#323846] rounded-lg p-3.5 flex flex-col justify-between gap-3 transition-colors min-w-0">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onOpenTicker(ticker)}
            className="flex items-center gap-2 min-w-0 text-left group cursor-pointer"
            title={`${ticker} tam analizini aç`}
          >
            <span
              className={`fv-monogram w-6 h-6 rounded-md border font-mono text-xs font-bold flex items-center justify-center shrink-0 ${getMonogramCls(
                ticker
              )}`}
            >
              {ticker.slice(0, 2)}
            </span>
            <span className="font-mono font-bold text-sm text-white group-hover:text-[#f5c242] transition shrink-0">
              {ticker}
            </span>
            <span className="font-mono font-semibold text-sm text-slate-100 shrink-0">
              {typeof card?.price === 'number' && Number.isFinite(card.price)
                ? `$${card.price.toFixed(2)}`
                : '—'}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-xs font-mono font-semibold shrink-0 ${
                !hasValidPct
                  ? 'bg-slate-800/60 text-slate-400'
                  : isPositive
                  ? 'bg-emerald-500/10 text-emerald-400'
                  : 'bg-rose-500/10 text-rose-400'
              }`}
            >
              {hasValidPct ? `${isPositive ? '+' : ''}%${fmtNum(card?.changePct)}` : '—'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onRemove(ticker)}
            className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-[#1c2028] transition cursor-pointer shrink-0"
            title="Kartı Kaldır"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs font-mono border-b border-[#20242d] pb-2">
          <div>
            <div className="text-slate-500">Yüksek</div>
            <div className="text-slate-200 font-medium">
              {card?.dayHigh ? `$${fmtNum(card.dayHigh)}` : '—'}
            </div>
          </div>
          <div className="text-center">
            <div className="text-slate-500">Düşük</div>
            <div className="text-slate-200 font-medium">
              {card?.dayLow ? `$${fmtNum(card.dayLow)}` : '—'}
            </div>
          </div>
          <div className="text-right">
            <div className="text-slate-500">Önc. Kap.</div>
            <div className="text-slate-200 font-medium">
              {card?.prevClose ? `$${fmtNum(card.prevClose)}` : '—'}
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1">
            {(['1G', '1H', '1A', '1Y'] as UsCockpitChartRange[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-2 py-0.5 rounded text-xs font-mono font-medium transition cursor-pointer ${
                  range === r
                    ? 'bg-[#222731] text-white border border-[#323948]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onOpenTicker(ticker)}
            className="text-xs font-mono text-slate-400 hover:text-white flex items-center gap-0.5 transition cursor-pointer"
          >
            <span>Analiz</span>
            <ArrowUpRight className="w-3 h-3" />
          </button>
        </div>

        <div className="h-24 w-full bg-[#0e1014] border border-[#1d212a] rounded-md px-1 pt-1">
          {loading && !card ? (
            <div className="h-full flex items-center justify-center text-xs font-mono text-slate-500">
              Yükleniyor...
            </div>
          ) : card && card.points.length > 1 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={card.points} margin={{ top: 4, right: 4, left: 4, bottom: 4 }}>
                <defs>
                  <linearGradient
                    id={`usSpark-${ticker.replace(/[^a-zA-Z0-9_-]/g, '')}`}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="5%" stopColor={strokeColor} stopOpacity={0.28} />
                    <stop offset="95%" stopColor={strokeColor} stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <YAxis domain={['auto', 'auto']} hide />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#161920',
                    border: '1px solid #2b313c',
                    borderRadius: '6px',
                    fontSize: '11px',
                    padding: '4px 8px',
                  }}
                  formatter={(value: any) => [
                    Number.isFinite(Number(value)) ? `$${Number(value).toFixed(2)}` : '—',
                    ticker,
                  ]}
                />
                {range === '1G' &&
                  typeof card.prevClose === 'number' &&
                  Number.isFinite(card.prevClose) &&
                  card.prevClose > 0 && (
                    <ReferenceLine y={card.prevClose} stroke="#3f4654" strokeDasharray="3 3" />
                  )}
                <Area
                  type="monotone"
                  dataKey="v"
                  stroke={strokeColor}
                  strokeWidth={1.8}
                  fill={`url(#usSpark-${ticker.replace(/[^a-zA-Z0-9_-]/g, '')})`}
                  dot={false}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : cardError ? (
            <div className="h-full flex items-center justify-center">
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  loadCard();
                }}
                className="text-xs font-mono text-rose-400 hover:text-rose-300 underline cursor-pointer"
              >
                {cardError} • Tekrar Dene
              </button>
            </div>
          ) : (
            <div className="h-full flex items-center justify-center text-xs font-mono text-slate-500">
              Grafik verisi bekleniyor
            </div>
          )}
        </div>
      </div>

      {/* Temel Çarpanlar */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs font-mono border-t border-[#20242d] pt-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-400">F/K</span>
          <span className="text-slate-100 font-semibold">
            {card?.multiples?.pe ? fmtNum(card.multiples.pe, 1) : '—'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-400">FD/FAVÖK</span>
          <span className="text-slate-100 font-semibold">
            {card?.multiples?.evEbitda ? fmtNum(card.multiples.evEbitda, 1) : '—'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-400">PD/DD</span>
          <span className="text-slate-100 font-semibold">
            {card?.multiples?.pb ? fmtNum(card.multiples.pb, 2) : '—'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-400 whitespace-nowrap">Piy. Değ.</span>
          <span className="text-slate-100 font-semibold whitespace-nowrap">
            {formatMarketCapUsd(card?.multiples?.marketCapUsd)}
          </span>
        </div>
      </div>

      {/* Performans Izgarası */}
      <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-[#20242d] text-xs font-mono">
        {[
          { label: '1H', val: card?.perf?.w1 },
          { label: '1A', val: card?.perf?.m1 },
          { label: '3A', val: card?.perf?.m3 },
          { label: '6A', val: card?.perf?.m6 },
          { label: 'YTD', val: card?.perf?.ytd },
          { label: '1Y', val: card?.perf?.y1 },
        ].map((p) => {
          const isUp = (p.val ?? 0) >= 0;
          return (
            <div
              key={p.label}
              className="flex items-center justify-between gap-1 bg-[#0e1014] px-2 py-1 rounded border border-[#1d212a]"
            >
              <span className="text-slate-500 shrink-0">{p.label}</span>
              <span
                className={`truncate ${
                  p.val == null
                    ? 'text-slate-500'
                    : isUp
                    ? 'text-emerald-400 font-semibold'
                    : 'text-rose-400 font-semibold'
                }`}
              >
                {formatPct(p.val)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface UsCockpitProps {
  activeView: Exclude<UsMainView, 'analysis'>;
  overview: UsCockpitOverview | null;
  loadingOverview: boolean;
  onRefreshOverview: () => void;
  savedReports: UsSavedReport[];
  portfolioTickers: string[];
  favoriteTickers: string[];
  loadingTicker: string | null;
  onTogglePortfolio: (ticker: string) => void;
  onToggleFavorite: (ticker: string) => void;
  onAnalyzeTicker: (ticker: string) => void;
  onOpenSavedReport: (rep: UsSavedReport) => void;
  onDeleteSavedReport: (id: string) => void;
}

const POPULAR_US_COMPANIES = [
  'NVDA',
  'AAPL',
  'MSFT',
  'GOOGL',
  'AMZN',
  'META',
  'JPM',
  'BRK-B',
  'LLY',
  'O',
  'XOM',
];

const ARCHETYPE_LABELS: Record<UsSectorArchetype | 'ALL', string> = {
  ALL: 'Tümü',
  US_TECH: 'Teknoloji',
  US_CORE: 'Sanayi & Tüketici',
  US_BANK: 'Bankacılık',
  US_INSURANCE: 'Sigortacılık',
  US_REIT: 'GYO (REIT)',
  US_ENERGY_UTIL: 'Enerji & Altyapı',
};

export default function UsCockpit({
  activeView,
  overview,
  loadingOverview,
  onRefreshOverview,
  savedReports,
  portfolioTickers,
  favoriteTickers,
  loadingTicker,
  onTogglePortfolio,
  onToggleFavorite,
  onAnalyzeTicker,
  onOpenSavedReport,
  onDeleteSavedReport,
}: UsCockpitProps) {
  const [refreshToken, setRefreshToken] = useState(0);
  const [cardTickers, setCardTickers] = useState<string[]>([]);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addSearchQuery, setAddSearchQuery] = useState('');

  const [leftBottomTab, setLeftBottomTab] = useState<'earnings' | 'macro'>('earnings');
  const [marketTab, setMarketTab] = useState<'sectors' | 'gainers' | 'losers'>('sectors');
  const [feedTab, setFeedTab] = useState<'all' | 'favorites'>('all');
  const [watchlistQuery, setWatchlistQuery] = useState('');
  const [showWatchlistAdd, setShowWatchlistAdd] = useState(false);

  // Yeni Analiz input state
  const [inputTicker, setInputTicker] = useState('');
  const [listDecisionFilter, setListDecisionFilter] = useState<'ALL' | 'AL' | 'NÖTR' | 'ALMA'>('ALL');

  // Hisse Tarama (Leaderboard) state
  const [screenerSearch, setScreenerSearch] = useState('');
  const [screenerDecision, setScreenerDecision] = useState<'ALL' | 'AL' | 'NÖTR' | 'ALMA'>('ALL');
  const [screenerArchetype, setScreenerArchetype] = useState<'ALL' | UsSectorArchetype>('ALL');
  const [screenerSort, setScreenerSort] = useState<{
    key: 'ticker' | 'price' | 'target' | 'upside' | 'score' | 'decision';
    dir: 'asc' | 'desc';
  }>({ key: 'score', dir: 'desc' });

  // Deduplicate latest report per ticker
  const latestUniqueReports = useMemo(() => {
    const map = new Map<string, UsSavedReport>();
    for (const r of savedReports) {
      const prev = map.get(r.ticker);
      if (!prev || r.updatedAt > prev.updatedAt || r.period > prev.period) {
        map.set(r.ticker, r);
      }
    }
    return Array.from(map.values());
  }, [savedReports]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(US_STORAGE_CARDS_KEY);
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setCardTickers(
            parsed.filter((t) => typeof t === 'string' && t.trim().length >= 1).slice(0, 10)
          );
          return;
        }
      }
      // Varsayılan temiz/boş kart başlangıcı
      setCardTickers([]);
    } catch {}
  }, []);

  const persistCardTickers = useCallback((next: string[]) => {
    setCardTickers(next);
    try {
      localStorage.setItem(US_STORAGE_CARDS_KEY, JSON.stringify(next));
    } catch {}
  }, []);

  const addCardTicker = useCallback((rawTicker: string) => {
    const clean = rawTicker.toUpperCase().replace(/\./g, '-').trim();
    if (!clean) return;
    setCardTickers((prev) => {
      if (prev.includes(clean)) return prev;
      const next = [...prev, clean].slice(0, 10);
      try {
        localStorage.setItem(US_STORAGE_CARDS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
    setAddSearchQuery('');
    setIsAddModalOpen(false);
  }, []);

  const removeCardTicker = useCallback(
    (tk: string) => {
      persistCardTickers(cardTickers.filter((c) => c !== tk));
    },
    [cardTickers, persistCardTickers]
  );

  // Aggregate SEC filings across analyzed US stocks
  const allSecFilings = useMemo(() => {
    const items: Array<{
      id: string;
      ticker: string;
      companyName: string;
      form: string;
      filingDate: string;
      reportDate: string;
      description: string;
      url: string;
    }> = [];
    for (const rep of latestUniqueReports) {
      for (const f of (rep.bundle?.filings || []).slice(0, 6)) {
        items.push({
          id: `${rep.ticker}-${f.accessionNumber}`,
          ticker: rep.ticker,
          companyName: rep.companyName,
          form: f.form,
          filingDate: f.filingDate,
          reportDate: f.reportDate,
          description: f.description || f.primaryDocument,
          url: f.url,
        });
      }
    }
    return items.sort((a, b) => b.filingDate.localeCompare(a.filingDate));
  }, [latestUniqueReports]);

  const displayedFilings = useMemo(() => {
    if (feedTab === 'favorites') {
      const favSet = new Set(favoriteTickers.map((t) => t.toUpperCase()));
      return allSecFilings.filter((n) => favSet.has(n.ticker.toUpperCase()));
    }
    return allSecFilings;
  }, [allSecFilings, feedTab, favoriteTickers]);

  const filteredAddCandidates = useMemo(() => {
    const q = addSearchQuery.toUpperCase().trim();
    const list = overview?.allTickers || [];
    if (!q) return list.slice(0, 18);
    return list
      .filter((item) => item.ticker.includes(q) || item.name.toUpperCase().includes(q))
      .slice(0, 18);
  }, [overview?.allTickers, addSearchQuery]);

  const favoriteItems = useMemo(() => {
    const uniq = Array.from(new Set(favoriteTickers.map((t) => t.toUpperCase())));
    return uniq.map((tk) => {
      const q = overview?.quotesMap?.[tk];
      const saved = latestUniqueReports.find((r) => r.ticker === tk);
      return {
        ticker: tk,
        price: q?.price ?? saved?.priceUsd ?? null,
        changePct: q?.changePct ?? saved?.bundle?.quote?.changePct ?? null,
      };
    });
  }, [favoriteTickers, overview?.quotesMap, latestUniqueReports]);

  // =========================================================================
  // 1. YENİ ANALİZ GÖRÜNÜMÜ (TR ile birebir aynı sade kurumsal merkez kartı)
  // =========================================================================
  if (activeView === 'input') {
    return (
      <div className="min-h-[calc(100vh-140px)] flex flex-col justify-center items-center py-6 sm:py-10 px-3 w-full">
        <div className="w-full max-w-2xl bg-[#151821] border border-[#232834] rounded-3xl shadow-2xl overflow-hidden">
          <div className="p-6 sm:p-10 space-y-6 text-center">
            <div className="flex flex-col items-center">
              <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight font-sans">
                Şirket Değerleme &amp; Bilanço Analizi
              </h1>
              <p className="text-slate-400 text-xs sm:text-sm max-w-md mx-auto mt-2 font-sans leading-relaxed">
                NYSE veya NASDAQ hisse kodunu girerek resmi SEC finansal tablolarını ve içsel değer modellerini oluşturun.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (inputTicker.trim()) onAnalyzeTicker(inputTicker.trim().toUpperCase());
              }}
              className="flex flex-col sm:flex-row gap-2.5 max-w-xl mx-auto"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={inputTicker}
                  onChange={(e) => setInputTicker(e.target.value.toUpperCase())}
                  placeholder="Hisse kodu (Örn: NVDA, AAPL, MSFT, JPM, BRK-B)"
                  className="w-full bg-[#0E1015] border border-[#2F3646] focus:border-sky-500 rounded-xl pl-10 pr-9 py-3.5 text-sm text-white placeholder-slate-500 font-mono font-bold tracking-wider focus:outline-none transition shadow-inner"
                />
                {inputTicker && (
                  <button
                    type="button"
                    onClick={() => setInputTicker('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white p-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={Boolean(loadingTicker) || !inputTicker.trim()}
                className="px-7 py-3.5 bg-sky-600 hover:bg-sky-500 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 transition disabled:opacity-40 cursor-pointer shrink-0 shadow-lg"
              >
                {loadingTicker ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Analiz Ediliyor...</span>
                  </>
                ) : (
                  <>
                    <ArrowRight className="w-4 h-4" />
                    <span>Analiz Et</span>
                  </>
                )}
              </button>
            </form>

            <div className="flex items-center justify-center gap-1.5 flex-wrap pt-1">
              <span className="text-slate-500 text-xs font-medium mr-1.5 font-sans">
                Popüler Şirketler:
              </span>
              {POPULAR_US_COMPANIES.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  disabled={Boolean(loadingTicker)}
                  onClick={() => {
                    setInputTicker(sym);
                    onAnalyzeTicker(sym);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-mono font-semibold border transition cursor-pointer ${
                    inputTicker === sym
                      ? 'bg-sky-500/15 text-sky-300 border-sky-500/40 font-bold'
                      : 'bg-[#0E1015] hover:bg-[#1C202B] text-slate-300 border-[#232834]'
                  }`}
                >
                  {sym}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. SEC BİLDİRİM AKIŞI GÖRÜNÜMÜ ('feed')
  // =========================================================================
  if (activeView === 'feed') {
    return (
      <div className="max-w-[1400px] mx-auto w-full p-3 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-sky-400" />
            <h1 className="text-lg sm:text-xl font-bold text-white">SEC EDGAR Resmi Bildirim Akışı</h1>
          </div>
          <span className="text-xs font-mono text-slate-400">
            10-K • 10-Q • 8-K ({allSecFilings.length} Bildirim)
          </span>
        </div>

        {allSecFilings.length === 0 ? (
          <div className="rounded-2xl bg-[#131720] border border-[#232936] p-8 text-center space-y-2">
            <div className="text-sm font-bold text-slate-200">Henüz kayıtlı SEC bildirimi yok</div>
            <p className="text-xs text-slate-400">
              Analiz ettiğiniz ABD şirketlerinin 10-K, 10-Q ve 8-K resmi bildirimleri otomatik olarak bu akışa düşer.
            </p>
          </div>
        ) : (
          <div className="bg-[#111419] border border-[#20242d] rounded-xl divide-y divide-[#1e2430]">
            {allSecFilings.slice(0, 50).map((f) => (
              <div
                key={f.id}
                className="p-3.5 sm:px-5 flex items-center justify-between gap-3 hover:bg-[#161b24] transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => onAnalyzeTicker(f.ticker)}
                    className="font-mono font-bold text-sm text-white hover:text-[#f5c242] shrink-0 cursor-pointer"
                  >
                    {f.ticker}
                  </button>
                  <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 shrink-0">
                    {f.form}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-medium text-slate-200 truncate">
                      {f.description} — <span className="text-slate-400">{f.companyName}</span>
                    </div>
                    <div className="text-xs font-mono text-slate-500">
                      Yayım: {f.filingDate} {f.reportDate ? `• Dönem: ${f.reportDate}` : ''}
                    </div>
                  </div>
                </div>
                <a
                  href={f.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1.5 rounded-lg bg-[#1a202c] hover:bg-[#232b3b] border border-[#2b3344] text-xs font-mono text-slate-200 flex items-center gap-1.5 shrink-0"
                >
                  <span>SEC</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // 3. PORTFÖY & FAVORİLER GÖRÜNÜMÜ ('portfolio' | 'favorites')
  // =========================================================================
  if (activeView === 'portfolio' || activeView === 'favorites') {
    const isPort = activeView === 'portfolio';
    const targetList = isPort ? portfolioTickers : favoriteTickers;
    const title = isPort ? 'ABD Portföyüm' : 'ABD Favori Listem';
    const analyzedInList = targetList
      .map((tk) => latestUniqueReports.find((r) => r.ticker === tk))
      .filter((r): r is UsSavedReport => Boolean(r));
    const avgScore =
      analyzedInList.length > 0
        ? Math.round(analyzedInList.reduce((acc, r) => acc + r.score, 0) / analyzedInList.length)
        : null;
    const avgUpside =
      analyzedInList.length > 0
        ? analyzedInList.reduce((acc, r) => acc + r.upsidePct, 0) / analyzedInList.length
        : null;
    const alCount = analyzedInList.filter((r) => r.decision === 'AL').length;
    const notrCount = analyzedInList.filter((r) => r.decision === 'NÖTR').length;
    const almaCount = analyzedInList.filter((r) => r.decision === 'ALMA').length;
    const filteredList =
      listDecisionFilter === 'ALL'
        ? targetList
        : targetList.filter(
            (tk) => latestUniqueReports.find((r) => r.ticker === tk)?.decision === listDecisionFilter
          );

    return (
      <div className="max-w-[1400px] mx-auto w-full p-3 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            {isPort ? (
              <Briefcase className="w-5 h-5 text-[#f5c242]" />
            ) : (
              <Star className="w-5 h-5 text-amber-400" />
            )}
            <h1 className="text-lg sm:text-xl font-bold text-white">
              {title} ({targetList.length})
            </h1>
          </div>

          {targetList.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {(['ALL', 'AL', 'NÖTR', 'ALMA'] as const).map((dec) => (
                <button
                  key={dec}
                  type="button"
                  onClick={() => setListDecisionFilter(dec)}
                  className={`px-3 py-1 rounded-lg text-xs font-mono font-bold border transition cursor-pointer ${
                    listDecisionFilter === dec
                      ? 'bg-[#f5c242]/20 text-[#f5c242] border-[#f5c242]/40'
                      : 'bg-[#161a23] text-slate-400 hover:text-white border-[#252b38]'
                  }`}
                >
                  {dec === 'ALL' ? 'TÜMÜ' : dec}
                </button>
              ))}
            </div>
          )}
        </div>

        {analyzedInList.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
            <div className="bg-[#131720] border border-[#232936] rounded-xl p-3">
              <div className="text-slate-400 font-sans">Takip / Analiz Edilen</div>
              <div className="text-base font-black text-white mt-0.5">
                {targetList.length} / {analyzedInList.length}
              </div>
            </div>
            <div className="bg-[#131720] border border-[#232936] rounded-xl p-3">
              <div className="text-slate-400 font-sans">Ortalama Skor</div>
              <div className="text-base font-black text-[#f5c242] mt-0.5">
                {avgScore !== null ? `${avgScore}/100` : '—'}
              </div>
            </div>
            <div className="bg-[#131720] border border-[#232936] rounded-xl p-3">
              <div className="text-slate-400 font-sans">Ort. 12A Potansiyel</div>
              <div
                className={`text-base font-black mt-0.5 ${
                  (avgUpside ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {avgUpside !== null ? `${avgUpside >= 0 ? '+' : ''}%${avgUpside.toFixed(1)}` : '—'}
              </div>
            </div>
            <div className="bg-[#131720] border border-[#232936] rounded-xl p-3">
              <div className="text-slate-400 font-sans">Karar Dağılımı</div>
              <div className="text-sm font-bold text-white mt-1">
                <span className="text-emerald-400">{alCount} AL</span> •{' '}
                <span className="text-amber-300">{notrCount} NÖTR</span> •{' '}
                <span className="text-rose-400">{almaCount} ALMA</span>
              </div>
            </div>
          </div>
        )}

        {filteredList.length === 0 ? (
          <div className="rounded-2xl bg-[#131720] border border-[#232936] p-8 text-center space-y-3">
            <div className="text-sm font-bold text-slate-200">
              {targetList.length === 0
                ? isPort
                  ? 'ABD portföyünüzde henüz hisse bulunmuyor'
                  : 'ABD favori listeniz henüz boş'
                : 'Seçili karar filtresine uyan hisse bulunamadı'}
            </div>
            <p className="text-xs text-slate-400">
              Şirket analiz ekranındaki {isPort ? '+ Portföy' : '★ İzle'} butonunu kullanarak hisseleri buraya ekleyebilirsiniz.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredList.map((tk) => {
              const rep = latestUniqueReports.find((r) => r.ticker === tk);
              const q = overview?.quotesMap?.[tk];
              const price = rep?.priceUsd ?? q?.price ?? null;
              const decCls =
                rep?.decision === 'AL'
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : rep?.decision === 'ALMA'
                  ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/30';

              return (
                <div
                  key={tk}
                  onClick={() => (rep ? onOpenSavedReport(rep) : onAnalyzeTicker(tk))}
                  className="rounded-2xl bg-[#131720] hover:bg-[#171c28] border border-[#232936] hover:border-sky-500/40 p-4 transition cursor-pointer flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-black text-base text-white">{tk}</span>
                        {rep && (
                          <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded-full border ${decCls}`}>
                            {rep.decision} ({rep.score})
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400 truncate mt-0.5">
                        {rep?.companyName || q?.name || 'NYSE / NASDAQ'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isPort) onTogglePortfolio(tk);
                        else onToggleFavorite(tk);
                      }}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                      title="Listeden Çıkar"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {rep ? (
                    <div className="grid grid-cols-3 gap-2 text-xs bg-[#0e1118] rounded-xl p-2.5 border border-[#1f2533]">
                      <div>
                        <div className="text-slate-500">Fiyat</div>
                        <div className="font-mono font-bold text-white">${rep.priceUsd.toFixed(2)}</div>
                      </div>
                      <div>
                        <div className="text-slate-500">12A Hedef</div>
                        <div className="font-mono font-bold text-[#f5c242]">
                          ${rep.targetPrice12mUsd.toFixed(2)}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">Potansiyel</div>
                        <div
                          className={`font-mono font-bold ${
                            rep.upsidePct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {rep.upsidePct >= 0 ? '+' : ''}%{rep.upsidePct.toFixed(1)}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between text-xs bg-[#0e1118] rounded-xl p-2.5 border border-[#1f2533]">
                      <span className="font-mono text-white">
                        {price ? `$${price.toFixed(2)}` : 'Canlı Fiyat'}
                      </span>
                      <span className="text-sky-400 font-semibold">Analiz Et →</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // 4. HİSSE TARAMA / LİDERLİK SIRALAMASI GÖRÜNÜMÜ ('leaderboard')
  // =========================================================================
  if (activeView === 'leaderboard') {
    const filtered = latestUniqueReports.filter((r) => {
      const q = screenerSearch.trim().toLowerCase();
      const matchSearch =
        !q ||
        r.ticker.toLowerCase().includes(q) ||
        (r.companyName || '').toLowerCase().includes(q) ||
        (r.sectorLabel || '').toLowerCase().includes(q);
      const matchDec = screenerDecision === 'ALL' || r.decision === screenerDecision;
      const matchArch = screenerArchetype === 'ALL' || r.sectorArchetype === screenerArchetype;
      return matchSearch && matchDec && matchArch;
    });

    const sorted = [...filtered].sort((a, b) => {
      const mult = screenerSort.dir === 'asc' ? 1 : -1;
      if (screenerSort.key === 'ticker') return a.ticker.localeCompare(b.ticker) * mult;
      if (screenerSort.key === 'price') return (a.priceUsd - b.priceUsd) * mult;
      if (screenerSort.key === 'target') return (a.targetPrice12mUsd - b.targetPrice12mUsd) * mult;
      if (screenerSort.key === 'upside') return (a.upsidePct - b.upsidePct) * mult;
      if (screenerSort.key === 'decision') {
        const rank = (d: string) => (d === 'AL' ? 3 : d === 'NÖTR' ? 2 : 1);
        return (rank(a.decision) - rank(b.decision)) * mult;
      }
      return (a.score - b.score) * mult;
    });

    const toggleSort = (key: typeof screenerSort.key) => {
      setScreenerSort((prev) =>
        prev.key === key
          ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' }
          : { key, dir: 'desc' }
      );
    };

    return (
      <div className="max-w-[1500px] mx-auto w-full p-3 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-white">ABD Hisse Tarama &amp; Değerleme Tablosu</h1>
            <p className="text-xs text-slate-400">
              Analiz edilen NYSE ve NASDAQ şirketlerinin karşılaştırmalı içsel değer sıralaması
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={screenerSearch}
                onChange={(e) => setScreenerSearch(e.target.value)}
                placeholder="Sembol veya şirket ara..."
                className="pl-8 pr-3 py-1.5 rounded-lg bg-[#131720] border border-[#262d3d] text-xs text-white focus:outline-none focus:border-sky-500"
              />
            </div>
            <div className="flex items-center gap-1 bg-[#131720] border border-[#262d3d] rounded-lg p-0.5 text-xs">
              {(['ALL', 'AL', 'NÖTR', 'ALMA'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setScreenerDecision(d)}
                  className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${
                    screenerDecision === d
                      ? 'bg-[#242b3a] text-[#f5c242] border border-[#f5c242]/35'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  {d === 'ALL' ? 'Tümü' : d}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {(Object.keys(ARCHETYPE_LABELS) as Array<'ALL' | UsSectorArchetype>).map((arch) => (
            <button
              key={arch}
              type="button"
              onClick={() => setScreenerArchetype(arch)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition cursor-pointer ${
                screenerArchetype === arch
                  ? 'bg-sky-500/15 text-sky-300 border-sky-500/40 font-bold'
                  : 'bg-[#131720] text-slate-400 border-[#232936] hover:text-white'
              }`}
            >
              {ARCHETYPE_LABELS[arch]}
            </button>
          ))}
        </div>

        {(() => {
          const alCount = filtered.filter((r) => r.decision === 'AL').length;
          const notrAlmaCount = filtered.filter((r) => r.decision !== 'AL').length;
          const avgScore =
            filtered.length > 0
              ? Math.round(filtered.reduce((acc, r) => acc + r.score, 0) / filtered.length)
              : 0;
          return (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-[#161a23] border border-[#2a3140] rounded-xl p-3.5">
                <div className="text-xs text-slate-400">Toplam Analiz</div>
                <div className="text-lg font-mono font-black text-white mt-0.5">{filtered.length}</div>
              </div>
              <div className="bg-[#161a23] border border-[#2a3140] rounded-xl p-3.5">
                <div className="text-xs text-slate-400">AL Sayısı</div>
                <div className="text-lg font-mono font-black text-emerald-400 mt-0.5">{alCount}</div>
              </div>
              <div className="bg-[#161a23] border border-[#2a3140] rounded-xl p-3.5">
                <div className="text-xs text-slate-400">NÖTR / ALMA</div>
                <div className="text-lg font-mono font-black text-amber-300 mt-0.5">{notrAlmaCount}</div>
              </div>
              <div className="bg-[#161a23] border border-[#2a3140] rounded-xl p-3.5">
                <div className="text-xs text-slate-400">Ortalama Skor</div>
                <div className="text-lg font-mono font-black text-[#f5c242] mt-0.5">
                  {avgScore}/100
                </div>
              </div>
            </div>
          );
        })()}

        {sorted.length === 0 ? (
          <div className="rounded-2xl bg-[#131720] border border-[#232936] p-8 text-center space-y-2">
            <div className="text-sm font-bold text-slate-200">Eşleşen kayıtlı ABD analizi bulunamadı</div>
            <p className="text-xs text-slate-400">
              Yeni Analiz ekranından hisse inceleyip kaydettiğinizde karşılaştırma tablosuna eklenir.
            </p>
          </div>
        ) : (
          <div className="bg-[#111419] border border-[#20242d] rounded-xl overflow-x-auto">
            <table className="w-full text-xs font-mono border-collapse min-w-[780px]">
              <thead>
                <tr className="border-b border-[#222834] text-slate-400 bg-[#141821]">
                  <th className="p-3 text-left sticky left-0 z-10 bg-[#141821]">
                    <button
                      type="button"
                      onClick={() => toggleSort('ticker')}
                      className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                    >
                      <span>Şirket</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="p-3 text-left">Sektör</th>
                  <th className="p-3 text-center">Dönem</th>
                  <th className="p-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('price')}
                      className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                    >
                      <span>Fiyat</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="p-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('target')}
                      className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                    >
                      <span>12A Hedef</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="p-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('upside')}
                      className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                    >
                      <span>Potansiyel</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="p-3 text-right">ROIC / WACC</th>
                  <th className="p-3 text-center">
                    <button
                      type="button"
                      onClick={() => toggleSort('score')}
                      className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                    >
                      <span>Skor</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="p-3 text-center">
                    <button
                      type="button"
                      onClick={() => toggleSort('decision')}
                      className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                    >
                      <span>Karar</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="p-3 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1c212c]">
                {sorted.map((rep) => {
                  const decCls =
                    rep.decision === 'AL'
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                      : rep.decision === 'ALMA'
                      ? 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                      : 'bg-amber-500/15 text-amber-300 border-amber-500/35';
                  return (
                    <tr
                      key={rep.id}
                      onClick={() => onOpenSavedReport(rep)}
                      className="hover:bg-[#161b24] transition cursor-pointer"
                    >
                      <td className="p-3 sticky left-0 z-[5] bg-[#111419]">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`w-6 h-6 rounded border text-xs font-bold flex items-center justify-center shrink-0 ${getMonogramCls(
                              rep.ticker
                            )}`}
                          >
                            {rep.ticker.slice(0, 2)}
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold text-white">{rep.ticker}</div>
                            <div className="text-xs font-sans text-slate-400 truncate max-w-[190px]">
                              {rep.companyName}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="p-3 font-sans text-slate-300 truncate max-w-[180px]">
                        {rep.sectorLabel}
                      </td>
                      <td className="p-3 text-center text-slate-400">{rep.period}</td>
                      <td className="p-3 text-right font-bold text-white">
                        ${rep.priceUsd.toFixed(2)}
                      </td>
                      <td className="p-3 text-right font-bold text-[#f5c242]">
                        <div>${rep.targetPrice12mUsd.toFixed(2)}</div>
                        {rep.bundle?.valuation?.pvFairValueUsd > 0 && (
                          <div className="text-[11px] font-normal text-emerald-400/90">
                            PV: ${rep.bundle.valuation.pvFairValueUsd.toFixed(2)}
                          </div>
                        )}
                      </td>
                      <td
                        className={`p-3 text-right font-bold ${
                          rep.upsidePct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {rep.upsidePct >= 0 ? '+' : ''}%{rep.upsidePct.toFixed(1)}
                      </td>
                      <td className="p-3 text-right text-slate-300">
                        {rep.roicPct !== null ? `%${rep.roicPct.toFixed(1)}` : '—'} / %
                        {rep.waccUsdPct.toFixed(1)}
                      </td>
                      <td className="p-3 text-center font-bold text-white">{rep.score}/100</td>
                      <td className="p-3 text-center">
                        <span className={`px-2 py-0.5 rounded-md text-xs font-bold border ${decCls}`}>
                          {rep.decision}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteSavedReport(rep.id);
                          }}
                          className="p-1.5 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                          title="Sil"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // 4B. YATIRIM TEMALARI GÖRÜNÜMÜ ('themes')
  // =========================================================================
  if (activeView === 'themes') {
    const usThemes = [
      {
        id: 'ai_semi',
        title: 'Yapay Zeka & Yarı İletken Altyapısı',
        desc: 'Yüksek Ar-Ge yoğunluklu, veri merkezi ve silikon liderleri.',
        curated: ['NVDA', 'AVGO', 'AMD', 'MSFT', 'GOOGL'],
        matched: latestUniqueReports.filter((r) => r.sectorArchetype === 'US_TECH'),
      },
      {
        id: 'wide_moat_roic',
        title: 'Geniş Hendek & Yüksek ROIC Bileşik Büyüme',
        desc: 'ROIC ≥ %20 ve pozitif EVA üreten sermaye verimliliği şampiyonları.',
        curated: ['AAPL', 'MSFT', 'V', 'MA', 'COST'],
        matched: latestUniqueReports.filter((r) => (r.roicPct ?? 0) >= 20),
      },
      {
        id: 'buyback_leaders',
        title: 'Geri Alım & Hissedar Getirisi Liderleri',
        desc: 'SBC seyreltmesini aşan net hisse geri alımı + temettü verimi (≥ %2.5).',
        curated: ['AAPL', 'META', 'JPM', 'XOM', 'CVX'],
        matched: latestUniqueReports.filter((r) => (r.totalShareholderYieldPct ?? 0) >= 2.5),
      },
      {
        id: 'dividend_reit',
        title: 'Nakit İnekleri, Bankalar & US REIT',
        desc: 'Düzenli USD nakit temettü ve bilanço dayanıklılığı odaklı hisseler.',
        curated: ['JPM', 'BRK-B', 'O', 'JNJ', 'PG'],
        matched: latestUniqueReports.filter(
          (r) => r.sectorArchetype === 'US_BANK' || r.sectorArchetype === 'US_REIT' || r.sectorArchetype === 'US_INSURANCE'
        ),
      },
      {
        id: 'value_eva',
        title: 'İskontolu Değer & Pozitif Getiri Potansiyeli',
        desc: '12A hedef fiyata göre ≥ %12 iskonto sunan AL adayı şirketler.',
        curated: ['NVDA', 'JPM', 'XOM', 'UNH', 'AMZN'],
        matched: latestUniqueReports.filter((r) => r.decision === 'AL' || r.upsidePct >= 12),
      },
    ];

    return (
      <div className="max-w-[1400px] mx-auto w-full p-3 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-white">ABD Yatırım Temaları</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              US GAAP, ROIC ve hissedar getirisi profillerine göre tematik ABD şirket grupları.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {usThemes.map((theme) => (
            <div
              key={theme.id}
              className="bg-[#131720] border border-[#232936] rounded-2xl p-5 space-y-3.5"
            >
              <div>
                <h2 className="text-sm sm:text-base font-bold text-white">{theme.title}</h2>
                <p className="text-xs text-slate-400 mt-1">{theme.desc}</p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {theme.curated.map((tk) => (
                  <button
                    key={tk}
                    type="button"
                    onClick={() => onAnalyzeTicker(tk)}
                    className="px-2.5 py-1 rounded-lg bg-[#181e2a] hover:bg-[#212938] border border-[#2a3346] text-xs font-mono font-bold text-sky-300 hover:text-white transition cursor-pointer"
                  >
                    {tk}
                  </button>
                ))}
              </div>

              {theme.matched.length > 0 && (
                <div className="pt-2 border-t border-[#202634] space-y-1.5">
                  <div className="text-[11px] font-mono text-slate-400 uppercase">
                    Analiz Edilen Eşleşmeler ({theme.matched.length})
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {theme.matched.slice(0, 6).map((rep) => (
                      <button
                        key={rep.id}
                        type="button"
                        onClick={() => onOpenSavedReport(rep)}
                        className="px-2.5 py-1 rounded-lg bg-[#0e1118] hover:bg-[#171d29] border border-[#252c3b] text-xs font-mono text-white flex items-center gap-1.5 cursor-pointer"
                      >
                        <span className="font-bold">{rep.ticker}</span>
                        <span className={rep.upsidePct >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                          {rep.upsidePct >= 0 ? '+' : ''}%{rep.upsidePct.toFixed(0)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 5. SEKTÖRLER GÖRÜNÜMÜ ('sectors')
  // =========================================================================
  if (activeView === 'sectors') {
    const sectors = overview?.topSectors || [];
    return (
      <div className="max-w-[1400px] mx-auto w-full p-3 sm:p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Layers className="w-5 h-5 text-sky-400" />
          <h1 className="text-lg sm:text-xl font-bold text-white">ABD Sektör Performansları &amp; Liderler</h1>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {sectors.map((sec) => {
            const isUp = sec.avgChangePct >= 0;
            return (
              <div
                key={sec.sector}
                className="bg-[#131720] border border-[#232936] rounded-2xl p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="text-sm font-bold text-white truncate">{sec.sector}</div>
                  <div className="text-xs font-mono text-slate-400">
                    {sec.stockCount} büyük ölçekli şirket • Lider:{' '}
                    <button
                      type="button"
                      onClick={() => onAnalyzeTicker(sec.leaderTicker)}
                      className="text-sky-300 hover:underline font-bold cursor-pointer"
                    >
                      {sec.leaderTicker}
                    </button>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-lg font-mono text-xs font-bold shrink-0 ${
                    isUp
                      ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                  }`}
                >
                  {isUp ? '+' : ''}%{sec.avgChangePct.toFixed(2)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 6. VARSAYILAN ANA SAYFA: ABD PİYASA KOKPİTİ (TR MarketCockpit ile birebir düzen)
  // =========================================================================
  const stripIndices =
    overview?.indices && overview.indices.length > 0
      ? overview.indices
      : [
          { symbol: '^GSPC', name: 'S&P 500', price: 0, changePct: null, decimals: 2 },
          { symbol: '^NDX', name: 'NASDAQ 100', price: 0, changePct: null, decimals: 2 },
          { symbol: '^DJI', name: 'DOW JONES', price: 0, changePct: null, decimals: 2 },
          { symbol: '^RUT', name: 'RUSSELL 2000', price: 0, changePct: null, decimals: 2 },
          { symbol: '^TNX', name: 'ABD 10Y', price: 4.25, changePct: null, decimals: 2 },
          { symbol: '^VIX', name: 'VIX', price: 0, changePct: null, decimals: 2 },
        ];

  return (
    <div className="px-3 sm:px-4 py-3 w-full space-y-3">
      {/* ÜST ABD ENDEKS VE TAHVİL ŞERİDİ */}
      <div className="bg-[#111419] border border-[#20242d] rounded-lg px-3 sm:px-4 py-2.5 sm:py-2 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3">
        <div className="grid grid-cols-3 gap-x-3 gap-y-2.5 w-full sm:w-auto sm:flex sm:flex-wrap sm:items-center sm:gap-8">
          {stripIndices.map((idx) => {
            const hasChg = typeof idx.changePct === 'number' && Number.isFinite(idx.changePct);
            const hasPrice = typeof idx.price === 'number' && Number.isFinite(idx.price) && idx.price > 0;
            const isUp = (hasChg ? (idx.changePct as number) : 0) >= 0;
            const isYield = idx.symbol === '^TNX';
            return (
              <div key={idx.symbol} className="flex items-baseline gap-2 min-w-0">
                <div className="min-w-0">
                  <div className="text-xs font-mono text-slate-400">{idx.name}</div>
                  <div className="flex items-center gap-1 sm:gap-1.5 flex-wrap">
                    <span className="text-xs sm:text-sm font-mono font-semibold text-white">
                      {hasPrice
                        ? isYield
                          ? `%${idx.price.toFixed(2)}`
                          : idx.price.toLocaleString('en-US', {
                              minimumFractionDigits: idx.decimals ?? 2,
                              maximumFractionDigits: idx.decimals ?? 2,
                            })
                        : '—'}
                    </span>
                    {hasPrice && hasChg && (
                      <span
                        className={`text-xs font-mono font-semibold ${
                          isUp ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {isUp ? '+' : ''}%{fmtNum(idx.changePct)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="w-full sm:w-auto flex items-center justify-between sm:justify-end gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#1d222b]">
          <span className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-400 bg-[#161a21] px-2.5 py-1 rounded border border-[#232730]">
            <Clock className="w-3 h-3 text-slate-400" />
            <span>NYSE / NASDAQ</span>
          </span>
          <button
            type="button"
            onClick={() => {
              onRefreshOverview();
              setRefreshToken((t) => t + 1);
            }}
            className="p-1.5 rounded bg-[#161a21] hover:bg-[#1e222b] text-slate-300 hover:text-white border border-[#232730] transition cursor-pointer"
            title="Piyasa Verilerini Yenile"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingOverview ? 'animate-spin text-slate-200' : ''}`} />
          </button>
        </div>
      </div>

      {/* ANA İKİ SÜTUNLU YERLEŞİM (9 Sütun Sol + 3 Sütun Sağ) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-start">
        {/* SOL & ORTA ALAN (9 Sütun) */}
        <div className="xl:col-span-9 space-y-3 min-w-0">
          {/* KARŞILAŞTIRMA KARTLARI */}
          <div className="bg-[#111419] border border-[#20242d] rounded-lg p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2.5">
                <h2 className="text-sm font-sans font-bold text-white">Kartlar</h2>
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1a1e26] hover:bg-[#222732] text-slate-200 hover:text-white border border-[#2a303c] text-xs font-medium transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ekle</span>
                </button>
                {cardTickers.length > 0 && (
                  <span className="text-xs font-mono text-slate-400">
                    {cardTickers.length}/10 Hisse
                  </span>
                )}
              </div>
              {cardTickers.length > 0 && (
                <button
                  type="button"
                  onClick={() => persistCardTickers([])}
                  className="text-xs font-mono text-slate-400 hover:text-rose-400 transition cursor-pointer"
                >
                  Tümünü Temizle
                </button>
              )}
            </div>

            {isAddModalOpen && (
              <div className="bg-[#151920] border border-[#292f3b] rounded-lg p-3 space-y-2.5">
                <div className="flex items-center gap-2">
                  <Search className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={addSearchQuery}
                    onChange={(e) => setAddSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && addSearchQuery.trim()) {
                        addCardTicker(addSearchQuery);
                      } else if (e.key === 'Escape') {
                        setIsAddModalOpen(false);
                      }
                    }}
                    placeholder="NYSE / NASDAQ hisse kodu veya şirket adı yazın (Örn: NVDA, AAPL, MSFT, LLY)..."
                    autoFocus
                    className="w-full bg-[#0e1014] border border-[#262b36] rounded px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-slate-400"
                  />
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-[#202530] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                  {filteredAddCandidates.map((item) => {
                    const alreadyAdded = cardTickers.includes(item.ticker);
                    return (
                      <button
                        key={item.ticker}
                        type="button"
                        disabled={alreadyAdded}
                        onClick={() => addCardTicker(item.ticker)}
                        className={`px-2.5 py-1 rounded text-xs font-mono border transition flex items-center gap-1.5 ${
                          alreadyAdded
                            ? 'bg-[#1a1f28] text-slate-500 border-[#262c38] opacity-60 cursor-default'
                            : 'bg-[#0e1014] hover:bg-[#1c212a] text-slate-200 hover:text-white border-[#252a35] cursor-pointer'
                        }`}
                      >
                        <span className="font-bold">{item.ticker}</span>
                        {item.price > 0 && (
                          <span className="text-slate-400">${fmtNum(item.price)}</span>
                        )}
                      </button>
                    );
                  })}
                  {addSearchQuery.trim().length >= 1 && filteredAddCandidates.length === 0 && (
                    <button
                      type="button"
                      onClick={() => addCardTicker(addSearchQuery)}
                      className="px-3 py-1.5 rounded text-xs font-mono bg-[#1c212a] text-white border border-[#2f3644] cursor-pointer"
                    >
                      + {addSearchQuery.toUpperCase().trim()} Kodunu Kart Olarak Ekle
                    </button>
                  )}
                </div>
              </div>
            )}

            {cardTickers.length === 0 ? (
              <div className="border border-dashed border-[#262b35] bg-[#0e1014] rounded-lg py-10 px-4 flex flex-col items-center justify-center text-center space-y-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#161a21] border border-[#242934] flex items-center justify-center text-slate-300">
                  <Activity className="w-4 h-4" />
                </div>
                <div className="space-y-1 max-w-md">
                  <div className="text-sm font-sans font-semibold text-white">
                    Karşılaştırma Kartı Alanı Boş
                  </div>
                  <p className="text-xs text-slate-400 font-sans">
                    Fiyat grafiği, temel çarpanlar ve dönemsel getirileri yan yana izlemek için{' '}
                    <strong className="text-slate-200">+ Ekle</strong> butonundan ABD hisseleri ekleyin.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#1a1e26] hover:bg-[#222732] text-slate-100 border border-[#2b313e] text-xs font-medium transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Hisse Kartı Ekle</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
                {cardTickers.map((tk) => (
                  <UsStockComparisonCard
                    key={tk}
                    ticker={tk}
                    onRemove={removeCardTicker}
                    onOpenTicker={onAnalyzeTicker}
                    refreshToken={refreshToken}
                  />
                ))}
              </div>
            )}
          </div>

          {/* ALT İKİ PANEL: SON ANALİZLER / ABD MAKRO & SEKTÖREL / YÜKSELENLER / DÜŞENLER */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {/* SOL PANEL: SON BİLANÇOLAR & ABD SERMAYE MALİYETİ */}
            <div className="bg-[#111419] border border-[#20242d] rounded-lg p-3.5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#20242d] pb-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setLeftBottomTab('earnings')}
                    className={`px-2.5 py-1 rounded text-xs font-sans font-semibold transition cursor-pointer ${
                      leftBottomTab === 'earnings'
                        ? 'bg-[#1d222b] text-white border border-[#2c3340]'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Son Bilançolar
                  </button>
                  <button
                    type="button"
                    onClick={() => setLeftBottomTab('macro')}
                    className={`px-2.5 py-1 rounded text-xs font-sans font-semibold transition cursor-pointer ${
                      leftBottomTab === 'macro'
                        ? 'bg-[#1d222b] text-white border border-[#2c3340]'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    ABD Makro &amp; WACC
                  </button>
                </div>
              </div>

              {leftBottomTab === 'earnings' ? (
                <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                  {latestUniqueReports.length > 0 ? (
                    latestUniqueReports.slice(0, 12).map((rep) => (
                      <button
                        key={rep.id}
                        type="button"
                        onClick={() => onOpenSavedReport(rep)}
                        className="w-full flex items-center justify-between gap-2 bg-[#15181e] hover:bg-[#1b1f27] border border-[#20242d] rounded px-3 py-2 text-xs cursor-pointer text-left transition"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-5 h-5 rounded border font-mono text-xs font-bold flex items-center justify-center shrink-0 ${getMonogramCls(
                              rep.ticker
                            )}`}
                          >
                            {rep.ticker.slice(0, 2)}
                          </span>
                          <span className="font-mono font-bold text-white w-14 shrink-0 truncate">
                            {rep.ticker}
                          </span>
                          <span className="text-slate-400 font-mono shrink-0">{rep.period}</span>
                          <span className="hidden sm:inline-flex items-center gap-1 font-mono text-slate-300 truncate">
                            <span>${rep.priceUsd.toFixed(1)}</span>
                            <span className="text-slate-500">➔</span>
                            <span className="text-[#f5c242] font-semibold">
                              ${rep.targetPrice12mUsd.toFixed(1)}
                            </span>
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 font-mono">
                          <span
                            className={`px-1.5 py-0.5 rounded text-xs font-bold ${
                              rep.upsidePct >= 0
                                ? 'bg-emerald-500/10 text-emerald-400'
                                : 'bg-rose-500/10 text-rose-400'
                            }`}
                          >
                            {rep.upsidePct >= 0 ? `+%${rep.upsidePct.toFixed(1)}` : `-%${Math.abs(rep.upsidePct).toFixed(1)}`}
                          </span>
                          <span className="text-slate-300">{rep.score}/100</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-xs font-bold ${
                              rep.decision === 'AL'
                                ? 'bg-emerald-500/10 text-emerald-400'
                                : rep.decision === 'ALMA'
                                ? 'bg-rose-500/10 text-rose-400'
                                : 'bg-amber-500/10 text-amber-400'
                            }`}
                          >
                            {rep.decision}
                          </span>
                        </div>
                      </button>
                    ))
                  ) : (
                    <div className="py-6 text-center space-y-3">
                      <div className="text-xs font-mono text-slate-400">
                        Henüz kayıtlı ABD bilanço raporu bulunmuyor. Hızlı başlamak için bir şirket seçin:
                      </div>
                      <div className="flex items-center justify-center gap-1.5 flex-wrap">
                        {['NVDA', 'AAPL', 'MSFT', 'GOOGL', 'JPM', 'O'].map((sym) => (
                          <button
                            key={sym}
                            type="button"
                            disabled={Boolean(loadingTicker)}
                            onClick={() => onAnalyzeTicker(sym)}
                            className="px-2.5 py-1 rounded bg-[#161b24] hover:bg-[#1f2633] border border-[#273042] text-xs font-mono font-bold text-white cursor-pointer"
                          >
                            {sym}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="bg-[#15181e] border border-[#20242d] rounded-lg p-3 space-y-1">
                    <div className="text-slate-400">ABD 10Y Hazine Tahvili (Rf)</div>
                    <div className="text-base font-mono font-bold text-white">
                      %{overview?.macro?.riskFreeRatePct.toFixed(2) ?? '4.25'}
                    </div>
                  </div>
                  <div className="bg-[#15181e] border border-[#20242d] rounded-lg p-3 space-y-1">
                    <div className="text-slate-400">ABD Hisse Risk Primi (ERP)</div>
                    <div className="text-base font-mono font-bold text-white">
                      %{overview?.macro?.erpPct.toFixed(2) ?? '4.50'}
                    </div>
                  </div>
                  <div className="bg-[#15181e] border border-[#20242d] rounded-lg p-3 space-y-1">
                    <div className="text-slate-400">Nominal Terminal Büyüme Tavanı</div>
                    <div className="text-base font-mono font-bold text-sky-300">
                      %{overview?.macro?.terminalGrowthCapPct.toFixed(2) ?? '3.25'}
                    </div>
                  </div>
                  <div className="bg-[#15181e] border border-[#20242d] rounded-lg p-3 space-y-1">
                    <div className="text-slate-400">Kurumlar Vergisi Bazı</div>
                    <div className="text-base font-mono font-bold text-slate-200">%21.0 (US GAAP)</div>
                  </div>
                </div>
              )}
            </div>

            {/* SAĞ ALT PANEL: SEKTÖREL & YÜKSELENLER & DÜŞENLER */}
            <div className="bg-[#111419] border border-[#20242d] rounded-lg p-3.5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#20242d] pb-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMarketTab('sectors')}
                    className={`px-2.5 py-1 rounded text-xs font-sans font-semibold transition cursor-pointer ${
                      marketTab === 'sectors'
                        ? 'bg-[#1d222b] text-white border border-[#2c3340]'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Sektörel
                  </button>
                  <button
                    type="button"
                    onClick={() => setMarketTab('gainers')}
                    className={`px-2.5 py-1 rounded text-xs font-sans font-semibold transition cursor-pointer ${
                      marketTab === 'gainers'
                        ? 'bg-[#1d222b] text-white border border-[#2c3340]'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Yükselenler
                  </button>
                  <button
                    type="button"
                    onClick={() => setMarketTab('losers')}
                    className={`px-2.5 py-1 rounded text-xs font-sans font-semibold transition cursor-pointer ${
                      marketTab === 'losers'
                        ? 'bg-[#1d222b] text-white border border-[#2c3340]'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Düşenler
                  </button>
                </div>
                <BarChart3 className="w-4 h-4 text-slate-500" />
              </div>

              {marketTab === 'sectors' ? (
                <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                  {overview?.topSectors && overview.topSectors.length > 0 ? (
                    overview.topSectors.map((sec) => {
                      const isUp = sec.avgChangePct >= 0;
                      return (
                        <div
                          key={sec.sector}
                          className="flex items-center justify-between gap-3 bg-[#15181e] border border-[#20242d] rounded px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="text-slate-200 font-medium truncate">{sec.sector}</div>
                            <div className="text-xs font-mono text-slate-400">
                              {sec.stockCount} hisse • Lider:{' '}
                              <button
                                type="button"
                                onClick={() => onAnalyzeTicker(sec.leaderTicker)}
                                className="text-slate-200 hover:text-white hover:underline cursor-pointer"
                              >
                                {sec.leaderTicker}
                              </button>
                            </div>
                          </div>
                          <span
                            className={`font-mono font-semibold px-2 py-0.5 rounded text-xs shrink-0 ${
                              isUp
                                ? 'bg-emerald-500/10 text-emerald-400'
                                : 'bg-rose-500/10 text-rose-400'
                            }`}
                          >
                            {isUp ? '+' : ''}%{fmtNum(sec.avgChangePct)}
                          </span>
                        </div>
                      );
                    })
                  ) : (
                    <div className="py-8 text-center text-xs font-mono text-slate-400">
                      {loadingOverview ? 'ABD sektör performansları yükleniyor...' : 'Sektör verisi bekleniyor.'}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                  {(() => {
                    const list = marketTab === 'gainers' ? overview?.topGainers : overview?.topLosers;
                    if (list && list.length > 0) {
                      return list.map((st) => {
                        const isUp = st.changePct >= 0;
                        return (
                          <button
                            key={st.ticker}
                            type="button"
                            onClick={() => onAnalyzeTicker(st.ticker)}
                            className="w-full flex items-center justify-between gap-3 bg-[#15181e] hover:bg-[#1b1f27] border border-[#20242d] rounded px-3 py-2 text-xs transition cursor-pointer text-left"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-white shrink-0">
                                  {st.ticker}
                                </span>
                                <span className="text-slate-300 truncate">{st.name}</span>
                              </div>
                              <div className="text-xs text-slate-400 font-mono truncate">{st.sector}</div>
                            </div>
                            <div className="flex items-center gap-2.5 shrink-0 font-mono">
                              <span className="text-slate-100 font-semibold">${fmtNum(st.price)}</span>
                              <span
                                className={`px-1.5 py-0.5 rounded font-semibold text-xs ${
                                  isUp
                                    ? 'bg-emerald-500/10 text-emerald-400'
                                    : 'bg-rose-500/10 text-rose-400'
                                }`}
                              >
                                {isUp ? '+' : ''}%{fmtNum(st.changePct)}
                              </span>
                            </div>
                          </button>
                        );
                      });
                    }
                    return (
                      <div className="py-8 text-center text-xs font-mono text-slate-400">
                        {loadingOverview ? 'ABD hisse verileri yükleniyor...' : 'Hisse verisi bekleniyor.'}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* SAĞ SÜTUN (3 Sütun): FAVORİLER & SEC AKIŞI */}
        <div className="xl:col-span-3 space-y-3 min-w-0">
          {/* FAVORİLER */}
          <div className="bg-[#111419] border border-[#20242d] rounded-lg p-3.5 space-y-2.5">
            <div className="flex items-center justify-between border-b border-[#20242d] pb-2">
              <div className="flex items-center gap-2">
                <Star className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-xs font-sans font-bold text-white">Favoriler</span>
              </div>
              <button
                type="button"
                onClick={() => setShowWatchlistAdd((p) => !p)}
                className="text-xs font-mono text-slate-400 hover:text-white transition cursor-pointer flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ekle</span>
              </button>
            </div>

            {showWatchlistAdd && (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={watchlistQuery}
                  onChange={(e) => setWatchlistQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && watchlistQuery.trim()) {
                      const clean = watchlistQuery.toUpperCase().replace(/\./g, '-').trim();
                      if (clean && !favoriteTickers.includes(clean)) {
                        onToggleFavorite(clean);
                      }
                      setWatchlistQuery('');
                      setShowWatchlistAdd(false);
                    }
                  }}
                  placeholder="Favoriye ekle (Örn: NVDA)"
                  className="w-full bg-[#0e1014] border border-[#262b36] rounded px-2.5 py-1 text-xs text-white focus:outline-none focus:border-slate-400"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (watchlistQuery.trim()) {
                      const clean = watchlistQuery.toUpperCase().replace(/\./g, '-').trim();
                      if (clean && !favoriteTickers.includes(clean)) {
                        onToggleFavorite(clean);
                      }
                      setWatchlistQuery('');
                      setShowWatchlistAdd(false);
                    }
                  }}
                  className="px-2.5 py-1 rounded bg-[#1d222b] text-white border border-[#2d3340] text-xs font-semibold cursor-pointer"
                >
                  Ekle
                </button>
              </div>
            )}

            <div className="grid grid-cols-3 text-xs font-mono text-slate-400 px-2">
              <span>Sembol</span>
              <span className="text-right">Fiyat</span>
              <span className="text-right">Değişim</span>
            </div>

            <div className="divide-y divide-[#1c2029] max-h-72 overflow-y-auto">
              {favoriteItems.length > 0 ? (
                favoriteItems.map((item) => {
                  const isUp = (item.changePct ?? 0) >= 0;
                  return (
                    <div
                      key={item.ticker}
                      onClick={() => onAnalyzeTicker(item.ticker)}
                      className="grid grid-cols-3 items-center py-2 px-2 hover:bg-[#171b22] rounded transition cursor-pointer font-mono text-xs group"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-bold text-white truncate">{item.ticker}</span>
                      </div>
                      <div className="text-right text-slate-200 font-medium">
                        {typeof item.price === 'number' && Number.isFinite(item.price) && item.price > 0
                          ? `$${item.price.toFixed(2)}`
                          : '—'}
                      </div>
                      <div className="text-right flex items-center justify-end gap-1">
                        <span
                          className={`px-1.5 py-0.5 rounded text-xs font-semibold ${
                            typeof item.changePct !== 'number' || !Number.isFinite(item.changePct)
                              ? 'text-slate-500'
                              : isUp
                              ? 'bg-emerald-500/10 text-emerald-400'
                              : 'bg-rose-500/10 text-rose-400'
                          }`}
                        >
                          {typeof item.changePct !== 'number' || !Number.isFinite(item.changePct)
                            ? '—'
                            : `${isUp ? '+' : ''}%${item.changePct.toFixed(2)}`}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFavorite(item.ticker);
                          }}
                          title="Favorilerden Çıkar"
                          className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 text-slate-500 hover:text-rose-400 transition cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="py-6 text-center text-xs text-slate-400 font-sans">
                  Favori listeniz henüz boş. Üstteki <strong className="text-slate-200">+ Ekle</strong> butonundan hisse ekleyebilirsiniz.
                </div>
              )}
            </div>
          </div>

          {/* SEC BİLDİRİM AKIŞI */}
          <div className="bg-[#111419] border border-[#20242d] rounded-lg p-3.5 space-y-2.5">
            <div className="flex items-center justify-between border-b border-[#20242d] pb-2">
              <div className="flex items-center gap-2">
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-xs font-sans font-bold text-white">SEC Akışı</span>
              </div>
              <div className="flex items-center gap-1 bg-[#161a21] p-0.5 rounded border border-[#232730] text-xs font-mono">
                <button
                  type="button"
                  onClick={() => setFeedTab('all')}
                  className={`px-2 py-0.5 rounded transition cursor-pointer ${
                    feedTab === 'all'
                      ? 'bg-[#222732] text-white font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Tümü
                </button>
                <button
                  type="button"
                  onClick={() => setFeedTab('favorites')}
                  className={`px-2 py-0.5 rounded transition cursor-pointer ${
                    feedTab === 'favorites'
                      ? 'bg-[#222732] text-white font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Favoriler
                </button>
              </div>
            </div>

            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {displayedFilings.length > 0 ? (
                displayedFilings.slice(0, 12).map((f) => (
                  <a
                    key={f.id}
                    href={f.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-[#15181e] hover:bg-[#191d24] border border-[#20242d] rounded-lg overflow-hidden flex transition"
                  >
                    <div className="w-1 shrink-0 bg-sky-500" />
                    <div className="flex-1 min-w-0 p-2.5 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs font-mono">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-white font-bold shrink-0">{f.ticker}</span>
                          <span className="text-slate-600">•</span>
                          <span className="text-sky-300 font-semibold">{f.form}</span>
                        </div>
                        <span className="text-slate-500 shrink-0">{f.filingDate}</span>
                      </div>
                      <div className="text-xs font-medium text-slate-200 leading-snug line-clamp-2 font-sans">
                        {f.description}
                      </div>
                    </div>
                  </a>
                ))
              ) : (
                <div className="py-8 text-center text-xs text-slate-400 font-sans">
                  Analiz ettiğiniz ABD şirketlerine ait güncel 10-K, 10-Q ve 8-K SEC bildirimleri burada listelenir.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
