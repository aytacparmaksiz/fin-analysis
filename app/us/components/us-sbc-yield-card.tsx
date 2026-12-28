'use client';

import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { AlertTriangle, Coins } from 'lucide-react';
import type { UsFinancialPeriod, UsSbcAndYieldAudit } from '@/lib/us/types';

interface UsSbcYieldCardProps {
  sbcAndYield: UsSbcAndYieldAudit;
  annualHistory: UsFinancialPeriod[];
}

function fmtUsd(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return 'N/A';
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  return `${sign}$${abs.toFixed(0)}`;
}

export default function UsSbcYieldCard({ sbcAndYield, annualHistory }: UsSbcYieldCardProps) {
  const chartData = annualHistory.map((p) => ({
    period: p.period,
    gaapFcfM: p.fcf_gaap !== null ? Number((p.fcf_gaap / 1e6).toFixed(1)) : 0,
    sbcAdjFcfM: p.fcf_sbc_adjusted !== null ? Number((p.fcf_sbc_adjusted / 1e6).toFixed(1)) : 0,
    sbcM: p.sbc !== null ? Number((p.sbc / 1e6).toFixed(1)) : 0,
  }));

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-[#131720] border border-[#232936] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Coins className="w-4 h-4 text-sky-400" />
            <h3 className="text-sm font-bold text-white">
              SBC-Düzeltmeli Serbest Nakit Akışı (Owner Earnings) &amp; Buyback Yield
            </h3>
          </div>
          {sbcAndYield.isDebtFundedBuyback && (
            <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" />
              Borçla Finanse Edilen Geri Alım
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'GAAP FCF (TTM)', val: fmtUsd(sbcAndYield.fcfGaapUsd), cls: 'text-white' },
            {
              label: 'SBC-Düzeltmeli FCF',
              val: fmtUsd(sbcAndYield.fcfSbcAdjustedUsd),
              cls:
                sbcAndYield.fcfSbcAdjustedUsd !== null && sbcAndYield.fcfSbcAdjustedUsd > 0
                  ? 'text-emerald-400'
                  : 'text-rose-400',
            },
            {
              label: 'SBC / Gelir & SBC / OCF',
              val: `${sbcAndYield.sbcToRevenuePct !== null ? `%${sbcAndYield.sbcToRevenuePct.toFixed(1)}` : 'N/A'} | ${
                sbcAndYield.sbcToOcfPct !== null ? `%${sbcAndYield.sbcToOcfPct.toFixed(1)}` : 'N/A'
              }`,
              cls: (sbcAndYield.sbcToRevenuePct ?? 0) >= 10 ? 'text-amber-300' : 'text-slate-200',
            },
            {
              label: 'Net Buyback + Temettü',
              val:
                sbcAndYield.totalShareholderYieldPct !== null
                  ? `%${sbcAndYield.totalShareholderYieldPct.toFixed(2)}`
                  : 'N/A',
              cls: (sbcAndYield.totalShareholderYieldPct ?? 0) > 0 ? 'text-sky-300' : 'text-slate-300',
            },
          ].map((k) => (
            <div key={k.label} className="rounded-xl bg-[#0e1118] border border-[#1f2533] p-3">
              <div className="text-[10px] text-slate-500">{k.label}</div>
              <div className={`text-sm font-mono font-black mt-1 ${k.cls}`}>{k.val}</div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-[#0e1118] border border-[#1f2533] p-3">
            <div className="text-[10px] text-slate-500">Temettü Verimi</div>
            <div className="font-mono font-bold text-white mt-0.5">
              %{sbcAndYield.dividendYieldPct?.toFixed(2) ?? '0.00'}
            </div>
          </div>
          <div className="rounded-xl bg-[#0e1118] border border-[#1f2533] p-3">
            <div className="text-[10px] text-slate-500">Brüt / Net Buyback Yield</div>
            <div className="font-mono font-bold text-sky-300 mt-0.5">
              %{sbcAndYield.grossBuybackYieldPct?.toFixed(2) ?? '0.00'} / %
              {sbcAndYield.netBuybackYieldPct?.toFixed(2) ?? '0.00'}
            </div>
          </div>
          <div className="rounded-xl bg-[#0e1118] border border-[#1f2533] p-3">
            <div className="text-[10px] text-slate-500">SBC Sterilizasyon Oranı</div>
            <div className="font-mono font-bold text-amber-300 mt-0.5">
              {sbcAndYield.sbcSterilizationRatioPct !== null
                ? `%${sbcAndYield.sbcSterilizationRatioPct.toFixed(1)}`
                : 'N/A'}
            </div>
          </div>
          <div className="rounded-xl bg-[#0e1118] border border-[#1f2533] p-3">
            <div className="text-[10px] text-slate-500">Pay Seyreltmesi (YoY / 3Y)</div>
            <div className="font-mono font-bold text-slate-200 mt-0.5">
              {sbcAndYield.shareDilutionYoYPct !== null ? `%${sbcAndYield.shareDilutionYoYPct.toFixed(2)}` : 'N/A'} /{' '}
              {sbcAndYield.shareDilution3YCagrPct !== null ? `%${sbcAndYield.shareDilution3YCagrPct.toFixed(2)}` : 'N/A'}
            </div>
          </div>
        </div>

        {chartData.length > 0 && (
          <div className="h-64 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f2633" />
                <XAxis dataKey="period" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} tickFormatter={(v) => `$${v}M`} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f131a', borderColor: '#2a3140', fontSize: '12px' }}
                  formatter={(value: any) => [`$${Number(value).toFixed(1)}M`, '']}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="gaapFcfM" name="GAAP FCF ($M)" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="sbcAdjFcfM" name="SBC-Adj FCF ($M)" fill="#34d399" radius={[4, 4, 0, 0]} />
                <Bar dataKey="sbcM" name="SBC Gideri ($M)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {sbcAndYield.flags.length > 0 && (
          <div className="space-y-1.5 pt-1">
            {sbcAndYield.flags.map((f) => (
              <div
                key={f}
                className="text-xs px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-200 flex items-center gap-2"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>{f}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
