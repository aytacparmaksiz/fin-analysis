'use client';

import React, { useState } from 'react';
import { Bell, AlertTriangle, Sparkles, ChevronDown } from 'lucide-react';
import type { PortfolioAlertItem } from '@/lib/alert-center';

interface AlertCenterPanelProps {
  alerts: PortfolioAlertItem[];
  onOpenTicker?: (ticker: string) => void;
}

export default function AlertCenterPanel({ alerts, onOpenTicker }: AlertCenterPanelProps) {
  const [expanded, setExpanded] = useState(false);

  if (!alerts || alerts.length === 0) return null;

  const highCount = alerts.filter((a) => a.severity === 'HIGH').length;
  const visibleAlerts = expanded ? alerts : alerts.slice(0, 3);

  return (
    <div className="bg-[#151821] border border-[#2a3140] rounded-2xl p-4 shadow-lg space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <Bell className="w-4 h-4 text-amber-400" />
          <h4 className="text-xs sm:text-sm font-bold text-white font-sans">
            Portföy & Favori Uyarı Merkezi
          </h4>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#101319] border border-[#2d3545] text-slate-300">
            {alerts.length} uyarı
          </span>
          {highCount > 0 && (
            <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-rose-950/70 border border-rose-800/60 text-rose-300">
              {highCount} yüksek öncelik
            </span>
          )}
        </div>
        {alerts.length > 3 && (
          <button
            type="button"
            onClick={() => setExpanded((p) => !p)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-300 hover:text-white cursor-pointer"
          >
            <span>{expanded ? 'Daralt' : `Tümünü Gör (${alerts.length})`}</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {visibleAlerts.map((al) => {
          const cardCls =
            al.severity === 'HIGH'
              ? 'bg-rose-950/20 border-rose-800/45 hover:border-rose-600/60'
              : al.severity === 'MEDIUM'
                ? 'bg-amber-950/20 border-amber-800/45 hover:border-amber-600/60'
                : 'bg-cyan-950/20 border-cyan-800/45 hover:border-cyan-600/60';

          return (
            <button
              key={al.id}
              type="button"
              onClick={() => onOpenTicker?.(al.ticker)}
              className={`text-left rounded-xl border p-3 transition cursor-pointer space-y-1 ${cardCls}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-bold text-xs text-white">{al.ticker}</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#101319] text-slate-400">
                    {al.scope === 'PORTFOLIO' ? 'Portföy' : 'Favori'}
                  </span>
                </div>
                {al.severity === 'HIGH' ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                )}
              </div>
              <div className="text-xs font-semibold text-slate-100">{al.title}</div>
              <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">{al.detail}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
