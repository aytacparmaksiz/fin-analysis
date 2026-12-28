'use client';

import React from 'react';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import type {
  UsFinancialPeriod,
  UsForensic4PillarAudit,
  UsSbcAndYieldAudit,
} from '@/lib/us/types';

interface UsForensicCardProps {
  forensic: UsForensic4PillarAudit;
  ttm?: UsFinancialPeriod;
  sbcAndYield?: UsSbcAndYieldAudit;
}

const STATUS_BADGE: Record<string, { cls: string; label: string }> = {
  STRONG: { cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30', label: 'SAĞLAM' },
  NEUTRAL: { cls: 'bg-slate-500/15 text-slate-300 border-slate-500/30', label: 'DENGELİ' },
  WARNING: { cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30', label: 'UYARI' },
  CRITICAL: { cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30', label: 'KRİTİK' },
};

function fmtUsd(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  return `${sign}$${abs.toFixed(0)}`;
}

export default function UsForensicCard({
  forensic,
  ttm,
  sbcAndYield,
}: UsForensicCardProps) {
  return (
    <div className="space-y-5">
      {/* Sahip Kazancı (Owner Earnings) Köprüsü & Bilanço Skorları */}
      {ttm && sbcAndYield && sbcAndYield.fcfGaapUsd !== null && (
        <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap border-b border-[#282d37] pb-2.5">
            <span className="text-sm sm:text-base font-bold text-white">
              Sahip Nakit Akışı (Owner Earnings) Ayrıştırma Köprüsü
            </span>
            <span className="text-xs font-mono text-slate-400">
              Piotroski: {forensic.piotroskiScore ?? '—'}/9
              {forensic.altmanZScore !== null ? ` • Altman Z: ${forensic.altmanZScore.toFixed(2)}` : ''}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
            <div className="bg-[#11141c] border border-[#252b38] rounded-xl p-3">
              <div className="text-slate-400 font-sans">1. İşletme Nakit Akışı (OCF)</div>
              <div className="text-sm font-bold text-white mt-1">
                {fmtUsd(ttm.operating_cash_flow)}
              </div>
            </div>
            <div className="bg-[#11141c] border border-[#252b38] rounded-xl p-3">
              <div className="text-slate-400 font-sans">2. Yatırım Harcaması (-CapEx)</div>
              <div className="text-sm font-bold text-amber-300 mt-1">
                -{fmtUsd(ttm.capex ?? 0)}
              </div>
            </div>
            <div className="bg-[#11141c] border border-[#252b38] rounded-xl p-3">
              <div className="text-slate-400 font-sans">3. Hisse Bazlı Ödeme (-SBC)</div>
              <div className="text-sm font-bold text-rose-300 mt-1">
                -{fmtUsd(ttm.sbc ?? 0)}
              </div>
            </div>
            <div className="bg-[#11141c] border border-[#252b38] rounded-xl p-3">
              <div className="text-slate-400 font-sans">4. Gerçek Sahip FCF</div>
              <div
                className={`text-sm font-bold mt-1 ${
                  (sbcAndYield.fcfSbcAdjustedUsd ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {fmtUsd(sbcAndYield.fcfSbcAdjustedUsd)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4 Boyutlu Adli Stres Matrisi */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {forensic.pillars.map((pillar) => {
          const badge = STATUS_BADGE[pillar.status] || STATUS_BADGE.NEUTRAL;
          return (
            <div
              key={pillar.id}
              className="rounded-2xl bg-[#161a23] border border-[#2a3140] p-5 space-y-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-white flex items-center gap-2 min-w-0">
                  {pillar.status === 'STRONG' ? (
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                  <span className="truncate">{pillar.title}</span>
                </h4>
                <span
                  className={`text-xs font-mono font-bold px-2.5 py-0.5 rounded-full border shrink-0 ${badge.cls}`}
                >
                  {badge.label}
                </span>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">{pillar.summary}</p>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                {pillar.metrics.map((m) => (
                  <div
                    key={m.label}
                    className="rounded-xl bg-[#11141c] border border-[#252b38] p-2.5 min-w-0"
                  >
                    <div className="text-xs text-slate-400 truncate" title={m.label}>
                      {m.label}
                    </div>
                    <div className="text-xs sm:text-sm font-mono font-bold text-white mt-0.5 truncate">
                      {m.value}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
