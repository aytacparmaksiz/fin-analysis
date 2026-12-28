'use client';

import React from 'react';
import { ShieldAlert, ShieldCheck, AlertTriangle } from 'lucide-react';
import type { UsForensic4PillarAudit } from '@/lib/us/types';

interface UsForensicCardProps {
  forensic: UsForensic4PillarAudit;
}

const STATUS_BADGE: Record<string, string> = {
  STRONG: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  NEUTRAL: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  WARNING: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  CRITICAL: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
};

export default function UsForensicCard({ forensic }: UsForensicCardProps) {
  return (
    <div className="space-y-4">
      {/* 4-Pillar Forensic Matrix */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {forensic.pillars.map((pillar) => (
          <div
            key={pillar.id}
            className="rounded-2xl bg-[#131720] border border-[#232936] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                {pillar.status === 'STRONG' ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                )}
                <span>{pillar.title}</span>
              </h4>
              <span
                className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                  STATUS_BADGE[pillar.status] || STATUS_BADGE.NEUTRAL
                }`}
              >
                {pillar.status}
              </span>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">{pillar.summary}</p>

            <div className="grid grid-cols-2 gap-2 pt-1">
              {pillar.metrics.map((m) => (
                <div key={m.label} className="rounded-lg bg-[#0e1118] border border-[#1f2533] p-2">
                  <div className="text-[10px] text-slate-500 truncate">{m.label}</div>
                  <div className="text-xs font-mono font-bold text-white mt-0.5">{m.value}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Mandatory Red Team Bear Case */}
      <div className="rounded-2xl bg-rose-950/20 border border-rose-500/30 p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-black text-rose-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400" />
            <span>Kırmızı Takım — Ayı Senaryosu &amp; Değer Tuzağı Riskleri</span>
          </h3>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30">
            Risk Seviyesi: {forensic.valueTrapSeverity}
          </span>
        </div>

        <ul className="space-y-2">
          {forensic.bearCaseRisks.map((risk, idx) => (
            <li
              key={idx}
              className="text-xs text-rose-100/90 bg-[#160f14] border border-rose-500/20 rounded-xl p-3 flex items-start gap-2.5"
            >
              <span className="font-mono font-black text-rose-400 shrink-0">0{idx + 1}</span>
              <span>{risk}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
