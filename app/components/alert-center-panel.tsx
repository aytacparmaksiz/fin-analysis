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
    <div className="bg-[#151821] border border-[#232834] rounded-xl px-4 py-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <Bell className="w-3.5 h-3.5 text-amber-400" />
          <h4 className="text-xs font-semibold text-white font-sans">
            Uyarı Merkezi
          </h4>
          <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[#101319] border border-[#232834] text-slate-300">
            {alerts.length}
          </span>
          {highCount > 0 && (
            <span className="text-[11px] font-mono font-medium px-1.5 py-0.5 rounded bg-[#101319] border border-rose-500/40 text-rose-400">
              {highCount} kritik
            </span>
          )}
        </div>
        {alerts.length > 3 && (
          <button
            type="button"
            onClick={() => setExpanded((p) => !p)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-white cursor-pointer"
          >
            <span>{expanded ? 'Daralt' : `Tümünü Gör (${alerts.length})`}</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        {visibleAlerts.map((al) => {
          const cardCls =
            al.severity === 'HIGH'
              ? 'bg-[#101319] border-[#232834] border-l-2 border-l-rose-400 hover:border-[#3b4458]'
              : al.severity === 'MEDIUM'
                ? 'bg-[#101319] border-[#232834] border-l-2 border-l-amber-400 hover:border-[#3b4458]'
                : 'bg-[#101319] border-[#232834] border-l-2 border-l-cyan-400 hover:border-[#3b4458]';

          return (
            <button
              key={al.id}
              type="button"
              onClick={() => onOpenTicker?.(al.ticker)}
              className={`text-left rounded-lg border px-3 py-2.5 transition cursor-pointer space-y-1 ${cardCls}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-semibold text-xs text-white">{al.ticker}</span>
                  <span className="text-[10px] font-sans text-slate-500">
                    {al.scope === 'PORTFOLIO' ? 'Portföy' : 'Favori'}
                  </span>
                </div>
                {al.severity === 'HIGH' ? (
                  <AlertTriangle className="w-3 h-3 text-rose-400 shrink-0" />
                ) : (
                  <Sparkles className="w-3 h-3 text-amber-400 shrink-0" />
                )}
              </div>
              <div className="text-xs font-medium text-slate-100">{al.title}</div>
              <p className="text-[11px] font-mono text-slate-400 line-clamp-2 leading-snug">{al.detail}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
