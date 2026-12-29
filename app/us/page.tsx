'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { RefreshCw } from 'lucide-react';
import UsHeader, { type UsMainView, type UsNotificationItem } from './components/us-header';
import UsCockpit from './components/us-cockpit';
import UsAnalysisView from './components/us-analysis-view';
import {
  generateUsAlgorithmicReportMarkdown,
  reconcileUsSavedReport,
} from '@/lib/us/us-valuation';
import { getSupabaseBrowser } from '@/lib/supabase';
import type {
  UsCockpitOverview,
  UsSavedReport,
  UsTickerBundle,
} from '@/lib/us/types';

const US_STORAGE_REPORTS_KEY = 'fv_us_reports_v1';
const US_STORAGE_PORTFOLIO_KEY = 'fv_us_portfolio_v1';
const US_STORAGE_FAVORITES_KEY = 'fv_us_favorites_v1';
const US_STORAGE_READ_NOTIF_KEY = 'fv_us_read_notifications_v1';

interface UsTerminalProps {
  initialTicker?: string;
}

export default function UsTerminalPage({ initialTicker }: UsTerminalProps) {
  const [themeMode, setThemeMode] = useState<'dark' | 'light'>('dark');
  const [view, setView] = useState<UsMainView>('cockpit');
  const [overview, setOverview] = useState<UsCockpitOverview | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);

  const [savedReports, setSavedReports] = useState<UsSavedReport[]>([]);
  const [portfolioTickers, setPortfolioTickers] = useState<string[]>([]);
  const [favoriteTickers, setFavoriteTickers] = useState<string[]>([]);
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>([]);

  const [activeBundle, setActiveBundle] = useState<UsTickerBundle | null>(null);
  const [reportMarkdown, setReportMarkdown] = useState<string>('');
  const [loadingTicker, setLoadingTicker] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const accessTokenRef = useRef<string | null>(null);

  const getMutationHeaders = useCallback(
    (extra: Record<string, string> = {}): Record<string, string> => {
      const headers: Record<string, string> = {
        'X-Requested-With': 'fin-analiz-client',
        ...extra,
      };
      if (accessTokenRef.current) {
        headers.Authorization = `Bearer ${accessTokenRef.current}`;
      }
      return headers;
    },
    []
  );

  // Hydrate isolated US local state + optional Supabase session token
  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem('themeMode');
      if (savedTheme === 'light' || savedTheme === 'dark') {
        setThemeMode(savedTheme);
      }

      const rawReports = localStorage.getItem(US_STORAGE_REPORTS_KEY);
      if (rawReports) {
        const parsed = JSON.parse(rawReports);
        if (Array.isArray(parsed)) {
          setSavedReports(parsed.map(reconcileUsSavedReport));
        }
      }

      const rawPort = localStorage.getItem(US_STORAGE_PORTFOLIO_KEY);
      if (rawPort) {
        const parsed = JSON.parse(rawPort);
        if (Array.isArray(parsed)) {
          setPortfolioTickers(
            parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          );
        }
      }

      const rawFav = localStorage.getItem(US_STORAGE_FAVORITES_KEY);
      if (rawFav) {
        const parsed = JSON.parse(rawFav);
        if (Array.isArray(parsed)) {
          setFavoriteTickers(
            parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          );
        }
      }

      const rawRead = localStorage.getItem(US_STORAGE_READ_NOTIF_KEY);
      if (rawRead) {
        const parsed = JSON.parse(rawRead);
        if (Array.isArray(parsed)) {
          setReadNotificationIds(parsed.filter((x): x is string => typeof x === 'string'));
        }
      }

      const rawSession =
        localStorage.getItem('fair_value_user') || sessionStorage.getItem('fair_value_user');
      if (rawSession) {
        const parsedSession = JSON.parse(rawSession);
        if (typeof parsedSession?.accessToken === 'string' && parsedSession.accessToken) {
          accessTokenRef.current = parsedSession.accessToken;
        }
      }

      const supabase = getSupabaseBrowser();
      if (supabase) {
        supabase.auth
          .getSession()
          .then(({ data }) => {
            if (data?.session?.access_token) {
              accessTokenRef.current = data.session.access_token;
            }
          })
          .catch(() => {});
      }
    } catch {}
  }, []);

  const loadCockpitOverview = useCallback(async (force = false) => {
    setLoadingOverview(true);
    try {
      const url = force ? '/api/us/cockpit?refresh=true' : '/api/us/cockpit';
      const res = await fetch(url, { cache: 'no-store' });
      const json = await res.json();
      if (json?.success) {
        setOverview(json as UsCockpitOverview);
      }
    } catch {
      // Keep previous snapshot on transient failure
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  useEffect(() => {
    loadCockpitOverview(false);

    fetch('/api/us/reports', { cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => {
        if (json?.success && Array.isArray(json.reports) && json.reports.length > 0) {
          const reconciled: UsSavedReport[] = json.reports.map(reconcileUsSavedReport);
          setSavedReports((prev) => {
            const mergedMap = new Map<string, UsSavedReport>();
            for (const item of [...reconciled, ...prev]) {
              const ex = mergedMap.get(item.id);
              if (!ex || item.updatedAt >= ex.updatedAt) {
                mergedMap.set(item.id, item);
              }
            }
            const merged = Array.from(mergedMap.values()).sort((a, b) =>
              b.updatedAt.localeCompare(a.updatedAt)
            );
            try {
              localStorage.setItem(US_STORAGE_REPORTS_KEY, JSON.stringify(merged));
            } catch {}
            return merged;
          });
        }
      })
      .catch(() => {});
  }, [loadCockpitOverview]);

  const persistUsReport = useCallback(
    (targetBundle: UsTickerBundle, markdown: string) => {
      const nowIso = new Date().toISOString();
      const id = `us_${targetBundle.profile.ticker}_${targetBundle.ttm.endDate}`;
      const newRep: UsSavedReport = {
        id,
        ticker: targetBundle.profile.ticker,
        cik: targetBundle.profile.cik,
        companyName: targetBundle.profile.name,
        exchange: targetBundle.profile.exchange,
        sectorArchetype: targetBundle.profile.archetype,
        sectorLabel: targetBundle.profile.sectorLabel,
        priceUsd: targetBundle.valuation.currentPriceUsd,
        fairValueUsd: targetBundle.valuation.pvFairValueUsd,
        targetPrice12mUsd: targetBundle.valuation.targetPrice12mUsd,
        upsidePct: targetBundle.valuation.upsidePct,
        waccUsdPct: targetBundle.wacc.waccPct,
        roicPct: targetBundle.forensic.roicPct,
        sbcToRevenuePct: targetBundle.sbcAndYield.sbcToRevenuePct,
        totalShareholderYieldPct: targetBundle.sbcAndYield.totalShareholderYieldPct,
        decision: targetBundle.valuation.finalDecision,
        score: targetBundle.valuation.score,
        period: targetBundle.ttm.endDate,
        report: markdown,
        bundle: targetBundle,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      setSavedReports((prev) => {
        const next = [newRep, ...prev.filter((r) => r.id !== id)];
        try {
          localStorage.setItem(US_STORAGE_REPORTS_KEY, JSON.stringify(next));
        } catch {}
        return next;
      });

      fetch('/api/us/reports', {
        method: 'POST',
        headers: getMutationHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(newRep),
      }).catch(() => {});
    },
    [getMutationHeaders]
  );

  const handleAnalyzeTicker = useCallback(async (rawTicker: string) => {
    const clean = rawTicker.trim().toUpperCase().replace(/\./g, '-');
    if (!clean) return;
    setLoadingTicker(clean);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/us/ticker?symbol=${encodeURIComponent(clean)}`, {
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok || !json?.success || !json.bundle) {
        setErrorMsg(json?.error || `${clean} verisi alınamadı.`);
        return;
      }
      const bundle = json.bundle as UsTickerBundle;
      const generatedMd = generateUsAlgorithmicReportMarkdown(bundle);
      setActiveBundle(bundle);
      setReportMarkdown(generatedMd);
      persistUsReport(bundle, generatedMd);
      setView('analysis');
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'SEC EDGAR bağlantı hatası.');
    } finally {
      setLoadingTicker(null);
    }
  }, [persistUsReport]);

  useEffect(() => {
    if (initialTicker) {
      handleAnalyzeTicker(initialTicker);
    }
  }, [initialTicker, handleAnalyzeTicker]);

  const handleTogglePortfolio = useCallback((rawTicker: string) => {
    const clean = rawTicker.trim().toUpperCase().replace(/\./g, '-');
    if (!clean) return;
    setPortfolioTickers((prev) => {
      const next = prev.includes(clean) ? prev.filter((t) => t !== clean) : [clean, ...prev];
      try {
        localStorage.setItem(US_STORAGE_PORTFOLIO_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const handleToggleFavorite = useCallback((rawTicker: string) => {
    const clean = rawTicker.trim().toUpperCase().replace(/\./g, '-');
    if (!clean) return;
    setFavoriteTickers((prev) => {
      const next = prev.includes(clean) ? prev.filter((t) => t !== clean) : [clean, ...prev];
      try {
        localStorage.setItem(US_STORAGE_FAVORITES_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const handleMarkNotificationsRead = useCallback((ids: string[]) => {
    if (!ids.length) return;
    setReadNotificationIds((prev) => {
      const next = Array.from(new Set([...prev, ...ids])).slice(-250);
      try {
        localStorage.setItem(US_STORAGE_READ_NOTIF_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const notifications = useMemo<UsNotificationItem[]>(() => {
    const portSet = new Set(portfolioTickers.map((t) => t.toUpperCase()));
    const favSet = new Set(favoriteTickers.map((t) => t.toUpperCase()));

    const latestByTicker = new Map<string, UsSavedReport>();
    for (const r of savedReports) {
      const prev = latestByTicker.get(r.ticker);
      if (!prev || r.updatedAt > prev.updatedAt) {
        latestByTicker.set(r.ticker, r);
      }
    }

    const items: Array<UsNotificationItem & { priority: number }> = [];
    for (const rep of latestByTicker.values()) {
      const priority = portSet.has(rep.ticker) ? 2 : favSet.has(rep.ticker) ? 1 : 0;
      const isTrap = Boolean(rep.bundle?.forensic?.isValueTrap);
      for (const f of (rep.bundle?.filings || []).slice(0, 3)) {
        items.push({
          id: `us_sec_${rep.ticker}_${f.accessionNumber}`,
          ticker: rep.ticker,
          form: f.form,
          title: `${rep.companyName} — ${f.description || f.primaryDocument}`,
          filingDate: f.filingDate,
          url: f.url,
          isRisk: isTrap || f.form === '8-K',
          priority,
        });
      }
    }

    return items
      .sort((a, b) => {
        if (b.priority !== a.priority) return b.priority - a.priority;
        return b.filingDate.localeCompare(a.filingDate);
      })
      .slice(0, 12);
  }, [savedReports, portfolioTickers, favoriteTickers]);

  const handleSaveReport = useCallback(() => {
    if (!activeBundle) return;
    persistUsReport(activeBundle, reportMarkdown);
  }, [activeBundle, reportMarkdown, persistUsReport]);

  const handleDeleteSavedReport = useCallback(
    (id: string) => {
      setSavedReports((prev) => {
        const next = prev.filter((r) => r.id !== id);
        try {
          localStorage.setItem(US_STORAGE_REPORTS_KEY, JSON.stringify(next));
        } catch {}
        return next;
      });
      fetch(`/api/us/reports?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: getMutationHeaders(),
      }).catch(() => {});
    },
    [getMutationHeaders]
  );

  const handleOpenSavedReport = useCallback((rep: UsSavedReport) => {
    const reconciled = reconcileUsSavedReport(rep);
    setActiveBundle(reconciled.bundle);
    setReportMarkdown(
      reconciled.report || generateUsAlgorithmicReportMarkdown(reconciled.bundle)
    );
    setView('analysis');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeMode((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('themeMode', next);
      } catch {}
      return next;
    });
  }, []);

  const uniqueSavedCount = useMemo(() => {
    return new Set(savedReports.map((r) => r.ticker)).size;
  }, [savedReports]);

  const isCurrentSaved = Boolean(
    activeBundle &&
      savedReports.some(
        (r) =>
          r.ticker === activeBundle.profile.ticker &&
          r.period === activeBundle.ttm.endDate
      )
  );

  return (
    <div
      data-theme={themeMode}
      className="theme-canvas min-h-screen bg-[#0E1015] text-slate-100 flex flex-col font-sans"
    >
      <UsHeader
        activeView={view}
        onSelectView={setView}
        onSelectTicker={handleAnalyzeTicker}
        portfolioCount={portfolioTickers.length}
        favoritesCount={favoriteTickers.length}
        savedCount={uniqueSavedCount}
        hasActiveAnalysis={Boolean(activeBundle)}
        activeTicker={activeBundle?.profile.ticker}
        notifications={notifications}
        readNotificationIds={readNotificationIds}
        onMarkNotificationsRead={handleMarkNotificationsRead}
        themeMode={themeMode}
        onToggleTheme={toggleTheme}
      />

      {loadingTicker && (
        <div className="max-w-7xl mx-auto w-full px-3 sm:px-6 pt-3 print:hidden">
          <div className="rounded-xl bg-sky-500/10 border border-sky-500/30 px-4 py-2.5 text-xs text-sky-200 flex items-center gap-2.5">
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-400 shrink-0" />
            <span className="font-mono font-bold text-white">{loadingTicker}</span>
            <span>SEC EDGAR XBRL tabloları ve piyasa verileri hesaplanıyor...</span>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="max-w-7xl mx-auto w-full px-3 sm:px-6 pt-3 print:hidden">
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/35 px-4 py-3 text-xs text-rose-200 flex items-center justify-between">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-rose-300 font-bold ml-4 cursor-pointer"
            >
              Kapat
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {view === 'analysis' && activeBundle ? (
          <UsAnalysisView
            bundle={activeBundle}
            reportMarkdown={reportMarkdown}
            savedReports={savedReports}
            portfolioTickers={portfolioTickers}
            favoriteTickers={favoriteTickers}
            isRefreshing={loadingTicker === activeBundle.profile.ticker}
            isSaved={isCurrentSaved}
            onRefreshAnalysis={() => handleAnalyzeTicker(activeBundle.profile.ticker)}
            onSaveReport={handleSaveReport}
            onTogglePortfolio={handleTogglePortfolio}
            onToggleFavorite={handleToggleFavorite}
            onSelectPeerTicker={handleAnalyzeTicker}
            onBackToCockpit={() => setView('cockpit')}
          />
        ) : (
          <UsCockpit
            activeView={view === 'analysis' ? 'cockpit' : view}
            overview={overview}
            loadingOverview={loadingOverview}
            onRefreshOverview={() => loadCockpitOverview(true)}
            savedReports={savedReports}
            portfolioTickers={portfolioTickers}
            favoriteTickers={favoriteTickers}
            loadingTicker={loadingTicker}
            onTogglePortfolio={handleTogglePortfolio}
            onToggleFavorite={handleToggleFavorite}
            onAnalyzeTicker={handleAnalyzeTicker}
            onOpenSavedReport={handleOpenSavedReport}
            onDeleteSavedReport={handleDeleteSavedReport}
          />
        )}
      </main>
    </div>
  );
}
