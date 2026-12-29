'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  Sun,
  Moon,
  X,
  ArrowRight,
  Bell,
  PlusCircle,
  ExternalLink,
} from 'lucide-react';
import MarketSwitcher from '@/app/components/market-switcher';

export type UsMainView =
  | 'cockpit'
  | 'input'
  | 'feed'
  | 'portfolio'
  | 'favorites'
  | 'themes'
  | 'leaderboard'
  | 'sectors'
  | 'analysis';

export interface UsNotificationItem {
  id: string;
  ticker: string;
  form: string;
  title: string;
  filingDate: string;
  url: string;
  isRisk?: boolean;
}

interface SecSearchItem {
  cik: string;
  ticker: string;
  title: string;
}

interface UsHeaderProps {
  activeView: UsMainView;
  onSelectView: (view: UsMainView) => void;
  onSelectTicker: (ticker: string) => void;
  portfolioCount: number;
  favoritesCount: number;
  savedCount: number;
  hasActiveAnalysis: boolean;
  activeTicker?: string;
  notifications: UsNotificationItem[];
  readNotificationIds: string[];
  onMarkNotificationsRead: (ids: string[]) => void;
  themeMode: 'dark' | 'light';
  onToggleTheme: () => void;
}

function UsFairValueLogo({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <div
      className={`relative flex items-center justify-center rounded-lg bg-slate-950 border border-slate-800 shrink-0 p-1 ${className}`}
    >
      <svg viewBox="0 0 32 32" fill="none" className="w-full h-full" xmlns="http://www.w3.org/2000/svg">
        <path
          d="M5 6H16C17.6569 6 19 7.34315 19 9C19 10.6569 17.6569 12 16 12H10V15H15C16.6569 15 18 16.3431 18 18C18 19.6569 16.6569 21 15 21H10V26H5V6Z"
          fill="#38BDF8"
        />
        <path
          d="M18 12L22.5 25L27 12"
          stroke="#10B981"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="22.5" cy="7.5" r="2.2" fill="#38BDF8" />
      </svg>
    </div>
  );
}

export default function UsHeader({
  activeView,
  onSelectView,
  onSelectTicker,
  portfolioCount,
  favoritesCount,
  savedCount,
  hasActiveAnalysis,
  activeTicker,
  notifications,
  readNotificationIds,
  onMarkNotificationsRead,
  themeMode,
  onToggleTheme,
}: UsHeaderProps) {
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SecSearchItem[]>([]);
  const [loading, setLoading] = useState(false);

  const visibleNotifications = useMemo(() => notifications.slice(0, 8), [notifications]);
  const unreadNotifications = useMemo(
    () => visibleNotifications.filter((n) => !readNotificationIds.includes(n.id)),
    [visibleNotifications, readNotificationIds]
  );
  const hasRiskUnread = useMemo(
    () => unreadNotifications.some((n) => n.isRisk),
    [unreadNotifications]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setIsSearchOpen(false);
        setIsNotificationOpen(false);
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
    }, 200);
    return () => clearTimeout(timer);
  }, [query, isSearchOpen]);

  return (
    <>
      <header className="h-14 border-b border-[#21262d] px-3 sm:px-6 flex items-center justify-between gap-2 bg-[#111418] sticky top-0 z-40 print:hidden">
        {/* Sol: Logo + Yatay Navigasyon Menüsü */}
        <div className="flex items-center gap-2 sm:gap-5 min-w-0">
          <button
            type="button"
            onClick={() => onSelectView('cockpit')}
            title="ABD Ana Sayfa"
            className="flex items-center gap-2 cursor-pointer hover:opacity-90 transition select-none shrink-0"
          >
            <UsFairValueLogo className="w-6 h-6" />
            <span className="text-sm font-black text-white tracking-tight font-sans">
              FAIR <span className="text-sky-400">VALUE</span>
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-1 text-sm font-medium">
            <button
              type="button"
              onClick={() => onSelectView('cockpit')}
              className={`fv-pill px-3 py-1.5 rounded-lg cursor-pointer flex items-center gap-1.5 border transition ${
                activeView === 'cockpit'
                  ? 'text-[#f5c242] font-bold bg-[#1e232d] border-[#f5c242]/30 shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-[#181c24] border-transparent'
              }`}
            >
              <span>Ana Sayfa</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectView('feed')}
              className={`fv-pill px-3 py-1.5 rounded-lg cursor-pointer flex items-center gap-1.5 border transition ${
                activeView === 'feed'
                  ? 'text-sky-300 font-bold bg-[#1e232d] border-sky-400/30 shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-[#181c24] border-transparent'
              }`}
            >
              <span>Akış</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectView('portfolio')}
              className={`fv-pill px-3 py-1.5 rounded-lg cursor-pointer flex items-center gap-1.5 border transition ${
                activeView === 'portfolio'
                  ? 'text-[#f5c242] font-bold bg-[#1e232d] border-[#f5c242]/30 shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-[#181c24] border-transparent'
              }`}
            >
              <span>Portföy</span>
              {portfolioCount > 0 && (
                <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-full bg-[#21262d] text-[#f5c242] font-bold">
                  {portfolioCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onSelectView('favorites')}
              className={`fv-pill px-3 py-1.5 rounded-lg cursor-pointer flex items-center gap-1.5 border transition ${
                activeView === 'favorites'
                  ? 'text-amber-400 font-bold bg-[#1e232d] border-amber-400/30 shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-[#181c24] border-transparent'
              }`}
            >
              <span>Favoriler</span>
              {favoritesCount > 0 && (
                <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-full bg-[#21262d] text-amber-400 font-bold">
                  {favoritesCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onSelectView('themes')}
              className={`fv-pill px-3 py-1.5 rounded-lg cursor-pointer border transition ${
                activeView === 'themes'
                  ? 'text-cyan-400 font-bold bg-[#1e232d] border-cyan-400/30 shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-[#181c24] border-transparent'
              }`}
            >
              <span>Yatırım Temaları</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectView('leaderboard')}
              className={`fv-pill px-3 py-1.5 rounded-lg cursor-pointer flex items-center gap-1.5 border transition ${
                activeView === 'leaderboard'
                  ? 'text-amber-400 font-bold bg-[#1e232d] border-amber-400/30 shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-[#181c24] border-transparent'
              }`}
            >
              <span>Hisse Tarama</span>
              {savedCount > 0 && (
                <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-full bg-[#21262d] text-slate-300 font-bold">
                  {savedCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onSelectView('sectors')}
              className={`fv-pill px-3 py-1.5 rounded-lg cursor-pointer border transition ${
                activeView === 'sectors'
                  ? 'text-sky-400 font-bold bg-[#1e232d] border-sky-400/30 shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-[#181c24] border-transparent'
              }`}
            >
              <span>Sektörler</span>
            </button>

            {hasActiveAnalysis && activeTicker && (
              <button
                type="button"
                onClick={() => onSelectView('analysis')}
                className={`fv-pill px-3 py-1.5 rounded-lg cursor-pointer border font-mono transition ${
                  activeView === 'analysis'
                    ? 'text-emerald-300 font-bold bg-[#1e232d] border-emerald-400/30 shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-[#181c24] border-transparent'
                }`}
              >
                <span>{activeTicker}</span>
              </button>
            )}
          </nav>
        </div>

        {/* Sağ: Piyasa Geçişi + Arama + Bildirim Çanı + Tema + Yeni Analiz */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <MarketSwitcher activeMarket="US" />

          {/* Arama Hapı (Ctrl K yazısı kesinlikle yok) */}
          <button
            type="button"
            onClick={() => setIsSearchOpen(true)}
            className="flex items-center gap-2 bg-[#181b20] hover:bg-[#1f242c] border border-[#2b313d] hover:border-slate-500 py-1.5 px-2.5 sm:px-3 rounded-full text-xs text-slate-400 transition cursor-pointer w-28 sm:w-44 group"
            title="Hızlı ABD Şirket Arama"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-400 group-hover:text-sky-400 transition shrink-0" />
              <span className="text-slate-400 group-hover:text-slate-200 transition truncate">
                Hisse Ara...
              </span>
            </span>
          </button>

          {/* Bildirim Çanı (Tıklanınca tüm aktif bildirimleri okundu işaretler) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                onMarkNotificationsRead(visibleNotifications.map((n) => n.id));
                setIsNotificationOpen((prev) => !prev);
              }}
              className="p-2 rounded-full hover:bg-[#1c2027] text-slate-400 hover:text-white transition cursor-pointer relative"
              title="SEC Bildirimleri & Portföy Uyarıları"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications.length > 0 && (
                <span
                  className={`absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full text-[11px] font-mono font-black flex items-center justify-center ring-2 ring-[#111418] ${
                    hasRiskUnread ? 'bg-rose-500 text-white' : 'bg-sky-500 text-slate-950'
                  }`}
                >
                  {unreadNotifications.length > 9 ? '9+' : unreadNotifications.length}
                </span>
              )}
            </button>

            {isNotificationOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsNotificationOpen(false)}
                />
                <div
                  className="fixed left-3 right-3 top-16 sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96 bg-[#141820] border border-[#2e3440] rounded-2xl shadow-2xl overflow-hidden z-50 text-xs"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between px-3.5 py-2.5 bg-[#101319] border-b border-[#252b36]">
                    <div className="flex items-center gap-2 font-bold text-white">
                      <Bell className="w-3.5 h-3.5 text-sky-400" />
                      <span>SEC Bildirimleri &amp; Portföy Akışı</span>
                    </div>
                    <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-300 border border-sky-500/25">
                      {visibleNotifications.length} Kayıt
                    </span>
                  </div>

                  {visibleNotifications.length === 0 ? (
                    <div className="p-4 text-center space-y-1.5 text-slate-400">
                      <div className="font-semibold text-slate-200">Henüz aktif SEC bildirimi yok</div>
                      <p className="text-xs text-slate-500">
                        ABD şirketlerini analiz ettikçe resmi 10-K, 10-Q ve 8-K bildirimleri burada listelenir.
                      </p>
                    </div>
                  ) : (
                    <div className="max-h-80 overflow-y-auto divide-y divide-[#202632]">
                      {visibleNotifications.map((item) => (
                        <a
                          key={item.id}
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setIsNotificationOpen(false)}
                          className="w-full p-3 text-left hover:bg-[#1a1f29] transition flex items-start justify-between gap-2.5 group"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono font-bold text-white text-xs group-hover:text-sky-400 transition">
                                {item.ticker}
                              </span>
                              <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 font-bold">
                                {item.form}
                              </span>
                              <span className="text-[11px] font-mono text-slate-500">
                                {item.filingDate}
                              </span>
                            </div>
                            <div className="text-xs text-slate-200 font-sans font-medium line-clamp-2 leading-snug">
                              {item.title}
                            </div>
                          </div>
                          <ExternalLink className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-1" />
                        </a>
                      ))}
                    </div>
                  )}

                  <div className="p-2 bg-[#101319] border-t border-[#252b36]">
                    <button
                      type="button"
                      onClick={() => {
                        setIsNotificationOpen(false);
                        onSelectView('feed');
                      }}
                      className="w-full py-1.5 rounded-lg bg-[#191e27] hover:bg-[#222834] text-sky-400 font-bold text-xs flex items-center justify-center gap-1.5 border border-[#2a3140] transition cursor-pointer"
                    >
                      <span>Tüm SEC Bildirim Akışına Git</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Tema Butonu */}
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

          {/* Yeni Analiz Butonu */}
          <button
            type="button"
            onClick={() => onSelectView('input')}
            className="hidden lg:flex items-center gap-1.5 py-1.5 px-3 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-bold transition shadow-sm cursor-pointer ml-1"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Yeni Analiz</span>
          </button>
        </div>
      </header>

      {/* Mobil Yatay Navigasyon Şeridi (md altı ekranlarda hiçbir öğe üst üste binmeden temiz geçiş sağlar) */}
      <div className="md:hidden border-b border-[#21262d] bg-[#111418] px-3 py-1.5 flex items-center gap-1.5 overflow-x-auto print:hidden">
        {(
          [
            { id: 'cockpit', label: 'Ana Sayfa' },
            { id: 'input', label: '+ Yeni Analiz' },
            { id: 'feed', label: 'Akış' },
            { id: 'portfolio', label: `Portföy${portfolioCount ? ` (${portfolioCount})` : ''}` },
            { id: 'favorites', label: `Favoriler${favoritesCount ? ` (${favoritesCount})` : ''}` },
            { id: 'leaderboard', label: 'Hisse Tarama' },
            { id: 'sectors', label: 'Sektörler' },
          ] as { id: UsMainView; label: string }[]
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectView(item.id)}
            className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-medium border transition cursor-pointer ${
              activeView === item.id
                ? 'bg-[#1e232d] text-white font-bold border-sky-400/40'
                : 'text-slate-400 border-transparent hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Spotlight SEC Arama Modalı */}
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
                placeholder="NYSE / NASDAQ sembolü veya şirket adı (Örn: NVDA, AAPL, MSFT, JPM, BRK-B)..."
                className="flex-1 bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setIsSearchOpen(false)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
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
                  className="w-full p-3.5 text-left hover:bg-[#1a202c] flex items-center justify-between text-xs text-sky-300 cursor-pointer"
                >
                  <span>&quot;{query.trim().toUpperCase()}&quot; sembolünü analiz et</span>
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
                  <span className="text-xs font-mono text-slate-500 shrink-0">CIK {item.cik}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
