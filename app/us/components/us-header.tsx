'use client';

import React, { useState, useEffect } from 'react';
import { Search, Sun, Moon, X, TrendingUp, BarChart3, Bookmark, ArrowRight } from 'lucide-react';
import MarketSwitcher from '@/app/components/market-switcher';

interface SecSearchItem {
  cik: string;
  ticker: string;
  title: string;
}

interface UsHeaderProps {
  activeView: 'cockpit' | 'saved' | 'analysis';
  onSelectView: (view: 'cockpit' | 'saved' | 'analysis') => void;
  onSelectTicker: (ticker: string) => void;
  savedCount: number;
  hasActiveAnalysis: boolean;
  activeTicker?: string;
  themeMode: 'dark' | 'light';
  onToggleTheme: () => void;
}

export default function UsHeader({
  activeView,
  onSelectView,
  onSelectTicker,
  savedCount,
  hasActiveAnalysis,
  activeTicker,
  themeMode,
  onToggleTheme,
}: UsHeaderProps) {
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SecSearchItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setIsSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!isSearchOpen) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/us/search?q=${encodeURIComponent(trimmed)}`);
        const json = await res.json();
        if (json?.success && Array.isArray(json.results)) {
          setResults(json.results);
        }
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [query, isSearchOpen]);

  return (
    <>
      <header className="h-14 border-b border-[#21262d] px-3 sm:px-6 flex items-center justify-between gap-2 bg-[#111418] sticky top-0 z-40 print:hidden">
        <div className="flex items-center gap-2 sm:gap-5 min-w-0">
          <button
            type="button"
            onClick={() => onSelectView('cockpit')}
            className="flex items-center gap-2 cursor-pointer hover:opacity-90 transition select-none shrink-0"
          >
            <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center text-white font-black text-xs shadow">
              US
            </div>
            <span className="text-sm font-black text-white tracking-tight font-sans">
              FAIR <span className="text-sky-400">VALUE</span>
              <span className="ml-1.5 text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                NYSE/NASDAQ
              </span>
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-1 text-sm font-medium">
            <button
              type="button"
              onClick={() => onSelectView('cockpit')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer flex items-center gap-1.5 border transition ${
                activeView === 'cockpit'
                  ? 'text-sky-300 font-bold bg-[#1e232d] border-sky-400/30 shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-[#181c24] border-transparent'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>US Kokpit</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectView('saved')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer flex items-center gap-1.5 border transition ${
                activeView === 'saved'
                  ? 'text-amber-300 font-bold bg-[#1e232d] border-amber-400/30 shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-[#181c24] border-transparent'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>Kayıtlı US Analizleri</span>
              {savedCount > 0 && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-[#21262d] text-sky-300 font-bold">
                  {savedCount}
                </span>
              )}
            </button>

            {hasActiveAnalysis && (
              <button
                type="button"
                onClick={() => onSelectView('analysis')}
                className={`px-3 py-1.5 rounded-lg cursor-pointer flex items-center gap-1.5 border transition ${
                  activeView === 'analysis'
                    ? 'text-indigo-300 font-bold bg-[#1e232d] border-indigo-400/30 shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-[#181c24] border-transparent'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>{activeTicker || 'Hisse Analizi'}</span>
              </button>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <MarketSwitcher activeMarket="US" />

          <button
            type="button"
            onClick={() => setIsSearchOpen(true)}
            className="flex items-center gap-2 bg-[#181b20] hover:bg-[#1f242c] border border-[#2b313d] hover:border-sky-500/50 py-1.5 px-3 rounded-full text-xs text-slate-400 transition cursor-pointer w-32 sm:w-44 group"
            title="ABD Hissesi Ara"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-400 group-hover:text-sky-400 transition shrink-0" />
              <span className="text-slate-400 group-hover:text-slate-200 truncate">US Ticker Ara...</span>
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="p-2 rounded-full hover:bg-[#1c2027] text-slate-400 hover:text-white transition cursor-pointer"
            title={themeMode === 'dark' ? 'Açık Temaya Geç' : 'Koyu Temaya Geç'}
          >
            {themeMode === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-slate-400" />
            )}
          </button>
        </div>
      </header>

      {isSearchOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-start justify-center pt-20 px-4"
          onClick={() => setIsSearchOpen(false)}
        >
          <div
            className="w-full max-w-xl bg-[#141820] border border-[#2e3440] rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 px-4 py-3 border-b border-[#252b36]">
              <Search className="w-4 h-4 text-sky-400 shrink-0" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && query.trim()) {
                    const target = results[0]?.ticker || query.trim().toUpperCase();
                    setIsSearchOpen(false);
                    setQuery('');
                    onSelectTicker(target);
                  }
                }}
                placeholder="NYSE / NASDAQ ticker veya şirket adı (Örn: AAPL, NVDA, MSFT, BRK-B)..."
                className="flex-1 bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setIsSearchOpen(false)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-[#1f2430]">
              {loading && (
                <div className="p-4 text-xs text-slate-400 text-center">SEC EDGAR dizininde aranıyor...</div>
              )}
              {!loading && results.length === 0 && query.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    const t = query.trim().toUpperCase();
                    setIsSearchOpen(false);
                    setQuery('');
                    onSelectTicker(t);
                  }}
                  className="w-full p-3.5 text-left hover:bg-[#1a202c] flex items-center justify-between text-xs text-sky-300"
                >
                  <span>&quot;{query.trim().toUpperCase()}&quot; kodunu doğrudan SEC EDGAR&apos;dan analiz et</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              {results.map((item) => (
                <button
                  key={`${item.cik}-${item.ticker}`}
                  type="button"
                  onClick={() => {
                    setIsSearchOpen(false);
                    setQuery('');
                    onSelectTicker(item.ticker);
                  }}
                  className="w-full px-4 py-3 text-left hover:bg-[#1a202c] flex items-center justify-between gap-3 transition cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-bold text-sm text-white">{item.ticker}</div>
                    <div className="text-xs text-slate-400 truncate">{item.title}</div>
                  </div>
                  <span className="text-[10px] font-mono text-slate-500 shrink-0">CIK {item.cik}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
