'use client';

import React, { useState, useEffect, useCallback } from 'react';
import UsHeader from './components/us-header';
import UsCockpit from './components/us-cockpit';
import UsAnalysisView from './components/us-analysis-view';
import { generateUsAlgorithmicReportMarkdown } from '@/lib/us/us-valuation';
import type { UsMacroSnapshot, UsSavedReport, UsTickerBundle } from '@/lib/us/types';

const US_STORAGE_KEY = 'fv_us_reports_v1';

interface UsTerminalProps {
  initialTicker?: string;
}

export default function UsTerminalPage({ initialTicker }: UsTerminalProps) {
  const [themeMode, setThemeMode] = useState<'dark' | 'light'>('dark');
  const [view, setView] = useState<'cockpit' | 'saved' | 'analysis'>('cockpit');
  const [macro, setMacro] = useState<UsMacroSnapshot | null>(null);
  const [savedReports, setSavedReports] = useState<UsSavedReport[]>([]);
  const [activeBundle, setActiveBundle] = useState<UsTickerBundle | null>(null);
  const [reportMarkdown, setReportMarkdown] = useState<string>('');
  const [loadingTicker, setLoadingTicker] = useState<string | null>(null);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem('themeMode');
      if (savedTheme === 'light' || savedTheme === 'dark') {
        setThemeMode(savedTheme);
      }
      const rawLocal = localStorage.getItem(US_STORAGE_KEY);
      if (rawLocal) {
        const parsed = JSON.parse(rawLocal);
        if (Array.isArray(parsed)) setSavedReports(parsed);
      }
    } catch {}
  }, []);

  useEffect(() => {
    fetch('/api/us/cockpit')
      .then((r) => r.json())
      .then((json) => {
        if (json?.success && json.macro) setMacro(json.macro);
      })
      .catch(() => {});

    fetch('/api/us/reports')
      .then((r) => r.json())
      .then((json) => {
        if (json?.success && Array.isArray(json.reports) && json.reports.length > 0) {
          setSavedReports(json.reports);
          try {
            localStorage.setItem(US_STORAGE_KEY, JSON.stringify(json.reports));
          } catch {}
        }
      })
      .catch(() => {});
  }, []);

  const handleAnalyzeTicker = useCallback(async (ticker: string) => {
    const clean = ticker.trim().toUpperCase();
    if (!clean) return;
    setLoadingTicker(clean);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/us/ticker?symbol=${encodeURIComponent(clean)}`);
      const json = await res.json();
      if (!res.ok || !json?.success || !json.bundle) {
        setErrorMsg(json?.error || `${clean} verisi alınamadı.`);
        return;
      }
      const bundle = json.bundle as UsTickerBundle;
      setActiveBundle(bundle);
      setReportMarkdown(generateUsAlgorithmicReportMarkdown(bundle));
      setView('analysis');
    } catch (err: any) {
      setErrorMsg(err?.message || 'SEC EDGAR bağlantı hatası.');
    } finally {
      setLoadingTicker(null);
    }
  }, []);

  useEffect(() => {
    if (initialTicker) {
      handleAnalyzeTicker(initialTicker);
    }
  }, [initialTicker, handleAnalyzeTicker]);

  const handleGenerateAiReport = async () => {
    if (!activeBundle) return;
    setIsGeneratingReport(true);
    try {
      const res = await fetch('/api/us/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticker: activeBundle.profile.ticker, bundle: activeBundle }),
      });
      const json = await res.json();
      if (json?.success && json.report) {
        setReportMarkdown(json.report);
      }
    } catch {
      // Keep deterministic report on transient error
    } finally {
      setIsGeneratingReport(false);
    }
  };

  const handleSaveReport = async () => {
    if (!activeBundle) return;
    const nowIso = new Date().toISOString();
    const id = `us_${activeBundle.profile.ticker}_${activeBundle.ttm.endDate}`;
    const newRep: UsSavedReport = {
      id,
      ticker: activeBundle.profile.ticker,
      cik: activeBundle.profile.cik,
      companyName: activeBundle.profile.name,
      exchange: activeBundle.profile.exchange,
      sectorArchetype: activeBundle.profile.archetype,
      sectorLabel: activeBundle.profile.sectorLabel,
      priceUsd: activeBundle.valuation.currentPriceUsd,
      fairValueUsd: activeBundle.valuation.pvFairValueUsd,
      targetPrice12mUsd: activeBundle.valuation.targetPrice12mUsd,
      upsidePct: activeBundle.valuation.upsidePct,
      waccUsdPct: activeBundle.wacc.waccPct,
      roicPct: activeBundle.forensic.roicPct,
      sbcToRevenuePct: activeBundle.sbcAndYield.sbcToRevenuePct,
      totalShareholderYieldPct: activeBundle.sbcAndYield.totalShareholderYieldPct,
      decision: activeBundle.valuation.finalDecision,
      score: activeBundle.valuation.score,
      period: activeBundle.ttm.endDate,
      report: reportMarkdown,
      bundle: activeBundle,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const next = [newRep, ...savedReports.filter((r) => r.id !== id)];
    setSavedReports(next);
    try {
      localStorage.setItem(US_STORAGE_KEY, JSON.stringify(next));
    } catch {}

    fetch('/api/us/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newRep),
    }).catch(() => {});
  };

  const handleDeleteSavedReport = (id: string) => {
    const next = savedReports.filter((r) => r.id !== id);
    setSavedReports(next);
    try {
      localStorage.setItem(US_STORAGE_KEY, JSON.stringify(next));
    } catch {}
    fetch(`/api/us/reports?id=${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
  };

  const handleOpenSavedReport = (rep: UsSavedReport) => {
    setActiveBundle(rep.bundle);
    setReportMarkdown(rep.report || generateUsAlgorithmicReportMarkdown(rep.bundle));
    setView('analysis');
  };

  const toggleTheme = () => {
    const next = themeMode === 'dark' ? 'light' : 'dark';
    setThemeMode(next);
    try {
      localStorage.setItem('themeMode', next);
    } catch {}
  };

  const isCurrentSaved = Boolean(
    activeBundle &&
      savedReports.some(
        (r) => r.ticker === activeBundle.profile.ticker && r.period === activeBundle.ttm.endDate
      )
  );

  return (
    <div
      data-theme={themeMode}
      className="theme-canvas min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans"
    >
      <UsHeader
        activeView={view}
        onSelectView={setView}
        onSelectTicker={handleAnalyzeTicker}
        savedCount={savedReports.length}
        hasActiveAnalysis={Boolean(activeBundle)}
        activeTicker={activeBundle?.profile.ticker}
        themeMode={themeMode}
        onToggleTheme={toggleTheme}
      />

      {errorMsg && (
        <div className="max-w-7xl mx-auto w-full px-3 sm:px-6 pt-4">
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
            isGeneratingReport={isGeneratingReport}
            isSaved={isCurrentSaved}
            onGenerateAiReport={handleGenerateAiReport}
            onSaveReport={handleSaveReport}
            onBackToCockpit={() => setView('cockpit')}
          />
        ) : (
          <UsCockpit
            macro={macro}
            savedReports={savedReports}
            loadingTicker={loadingTicker}
            onAnalyzeTicker={handleAnalyzeTicker}
            onOpenSavedReport={handleOpenSavedReport}
            onDeleteSavedReport={handleDeleteSavedReport}
            viewMode={view === 'saved' ? 'saved' : 'cockpit'}
          />
        )}
      </main>
    </div>
  );
}
