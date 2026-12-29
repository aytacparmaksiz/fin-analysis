'use client';

import React, { useMemo } from 'react';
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
import type {
  UsDividendEvent,
  UsFinancialPeriod,
  UsSbcAndYieldAudit,
} from '@/lib/us/types';

interface UsSbcYieldCardProps {
  sbcAndYield: UsSbcAndYieldAudit;
  annualHistory: UsFinancialPeriod[];
  dividendHistory?: UsDividendEvent[];
}

function fmtUsd(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  return `${sign}$${abs.toFixed(0)}`;
}

export default function UsSbcYieldCard({
  sbcAndYield,
  annualHistory,
  dividendHistory = [],
}: UsSbcYieldCardProps) {
  const fcfChartData = useMemo(
    () =>
      annualHistory.map((p) => ({
        period: p.period,
        gaapFcfB: p.fcf_gaap !== null ? Number((p.fcf_gaap / 1e9).toFixed(2)) : 0,
        sbcAdjFcfB: p.fcf_sbc_adjusted !== null ? Number((p.fcf_sbc_adjusted / 1e9).toFixed(2)) : 0,
        sbcB: p.sbc !== null ? Number((p.sbc / 1e9).toFixed(2)) : 0,
        buybackB: p.share_repurchases !== null ? Number((p.share_repurchases / 1e9).toFixed(2)) : 0,
        dividendB: p.dividends_paid !== null ? Number((p.dividends_paid / 1e9).toFixed(2)) : 0,
      })),
    [annualHistory]
  );

  const annualDividendsPerShare = useMemo(() => {
    const byYear = new Map<number, number>();
    for (const ev of dividendHistory) {
      if (!ev.year || !Number.isFinite(ev.amount)) continue;
      byYear.set(ev.year, (byYear.get(ev.year) || 0) + ev.amount);
    }
    return Array.from(byYear.entries())
      .sort((a, b) => a[0] - b[0])
      .slice(-8)
      .map(([yr, total]) => ({
        year: String(yr),
        dps: Number(total.toFixed(3)),
      }));
  }, [dividendHistory]);

  const totalYield = sbcAndYield.totalShareholderYieldPct ?? 0;
  const yieldStatus =
    totalYield >= 4
      ? {
          label: 'Güçlü Hissedar Getirisi',
          cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
        }
      : totalYield > 0
      ? {
          label: 'Dengeli Dağıtım',
          cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
        }
      : {
          label: 'Sınırlı / Sulandırıcı',
          cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
        };

  const divYieldPos = Math.max(0, sbcAndYield.dividendYieldPct ?? 0);
  const netBuybackPos = Math.max(0, sbcAndYield.netBuybackYieldPct ?? 0);
  const compositionSum = divYieldPos + netBuybackPos;
  const divSharePct = compositionSum > 0 ? Math.round((divYieldPos / compositionSum) * 100) : 0;
  const buybackSharePct = compositionSum > 0 ? 100 - divSharePct : 0;

  return (
    <div className="space-y-5">
      <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#282d37] pb-3">
          <div className="flex items-center gap-2">
            <Coins className="w-4 h-4 text-[#f5c242]" />
            <h3 className="text-base font-bold text-white">
              5.1 Toplam Hissedar Getirisi (Temettü + Net Geri Alım) &amp; SBC Denetimi
            </h3>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`text-xs font-mono font-bold px-2.5 py-1 rounded-full border ${yieldStatus.cls}`}
            >
              {yieldStatus.label}
            </span>
            {sbcAndYield.isDebtFundedBuyback && (
              <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" />
                Borçla Finanse Edilen Geri Alım
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl bg-[#1d222e] border border-[#323a4b] p-3.5">
            <div className="text-xs text-slate-400">Toplam Hissedar Getirisi</div>
            <div
              className={`text-base font-mono font-black mt-1 ${
                (sbcAndYield.totalShareholderYieldPct ?? 0) > 0 ? 'text-emerald-400' : 'text-slate-200'
              }`}
            >
              {sbcAndYield.totalShareholderYieldPct !== null
                ? `%${sbcAndYield.totalShareholderYieldPct.toFixed(2)}`
                : '—'}
            </div>
          </div>

          <div className="rounded-xl bg-[#1d222e] border border-[#323a4b] p-3.5">
            <div className="text-xs text-slate-400">Temettü Verimi / Net Buyback</div>
            <div className="text-base font-mono font-black text-white mt-1">
              %{sbcAndYield.dividendYieldPct?.toFixed(2) ?? '0.00'} / %
              {sbcAndYield.netBuybackYieldPct?.toFixed(2) ?? '0.00'}
            </div>
          </div>

          <div className="rounded-xl bg-[#1d222e] border border-[#323a4b] p-3.5">
            <div className="text-xs text-slate-400">GAAP FCF / SBC-Adj FCF</div>
            <div className="text-base font-mono font-black text-sky-300 mt-1">
              {fmtUsd(sbcAndYield.fcfGaapUsd)} / {fmtUsd(sbcAndYield.fcfSbcAdjustedUsd)}
            </div>
          </div>

          <div className="rounded-xl bg-[#1d222e] border border-[#323a4b] p-3.5">
            <div className="text-xs text-slate-400">Pay Değişimi (YoY / 3Y CAGR)</div>
            <div
              className={`text-base font-mono font-black mt-1 ${
                (sbcAndYield.shareDilutionYoYPct ?? 0) <= 0 ? 'text-emerald-400' : 'text-amber-300'
              }`}
            >
              {sbcAndYield.shareDilutionYoYPct !== null
                ? `${sbcAndYield.shareDilutionYoYPct > 0 ? '+' : ''}%${sbcAndYield.shareDilutionYoYPct.toFixed(2)}`
                : '—'}{' '}
              /{' '}
              {sbcAndYield.shareDilution3YCagrPct !== null
                ? `${sbcAndYield.shareDilution3YCagrPct > 0 ? '+' : ''}%${sbcAndYield.shareDilution3YCagrPct.toFixed(2)}`
                : '—'}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-[#1d222e] border border-[#323a4b] p-3">
            <div className="text-slate-400">Brüt Geri Alım Verimi</div>
            <div className="font-mono font-bold text-white mt-0.5">
              %{sbcAndYield.grossBuybackYieldPct?.toFixed(2) ?? '0.00'}
            </div>
          </div>
          <div className="rounded-xl bg-[#1d222e] border border-[#323a4b] p-3">
            <div className="text-slate-400">SBC / Gelir Oranı</div>
            <div className="font-mono font-bold text-slate-200 mt-0.5">
              {sbcAndYield.sbcToRevenuePct !== null ? `%${sbcAndYield.sbcToRevenuePct.toFixed(1)}` : '—'}
            </div>
          </div>
          <div className="rounded-xl bg-[#1d222e] border border-[#323a4b] p-3">
            <div className="text-slate-400">SBC Sterilizasyon Oranı</div>
            <div className="font-mono font-bold text-amber-300 mt-0.5">
              {sbcAndYield.sbcSterilizationRatioPct !== null
                ? `%${sbcAndYield.sbcSterilizationRatioPct.toFixed(1)}`
                : '—'}
            </div>
          </div>
          <div className="rounded-xl bg-[#1d222e] border border-[#323a4b] p-3">
            <div className="text-slate-400">Net Kâr → FCF Dönüşümü</div>
            <div className="font-mono font-bold text-emerald-300 mt-0.5">
              {sbcAndYield.fcfConversionPct !== null ? `%${sbcAndYield.fcfConversionPct.toFixed(1)}` : '—'}
            </div>
          </div>
        </div>

        {compositionSum > 0 && (
          <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap text-xs font-mono">
              <span className="font-sans font-bold text-white">
                Hissedar Dağıtım Bileşimi (Temettü vs. Net Geri Alım)
              </span>
              <span className="text-slate-300">
                Toplam Pozitif Dağıtım: <strong className="text-emerald-400">%{compositionSum.toFixed(2)}</strong>
              </span>
            </div>
            <div className="w-full h-2.5 bg-[#12161f] rounded-full overflow-hidden flex border border-[#2c3445]">
              {divSharePct > 0 && (
                <div
                  className="h-full bg-[#f5c242]"
                  style={{ width: `${divSharePct}%` }}
                  title={`Nakit Temettü: %${divYieldPos.toFixed(2)}`}
                />
              )}
              {buybackSharePct > 0 && (
                <div
                  className="h-full bg-emerald-500"
                  style={{ width: `${buybackSharePct}%` }}
                  title={`Net Hisse Geri Alımı: %${netBuybackPos.toFixed(2)}`}
                />
              )}
            </div>
            <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] font-mono text-slate-300">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#f5c242] inline-block" />
                Nakit Temettü: %{divYieldPos.toFixed(2)} ({divSharePct}%)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
                Net Hisse Geri Alımı: %{netBuybackPos.toFixed(2)} ({buybackSharePct}%)
              </span>
            </div>
          </div>
        )}

        <div className="space-y-3 pt-1">
          <div className="text-sm sm:text-base font-bold text-white">
            5.2 Nakit Akışı &amp; Dağıtım Grafikleri
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {fcfChartData.length > 0 && (
              <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-4 space-y-2">
                <div className="text-xs font-bold text-white">
                  GAAP FCF vs. SBC-Düzeltmeli FCF ($ Milyar)
                </div>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={fcfChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#283042" vertical={false} />
                      <XAxis dataKey="period" stroke="#94a3b8" fontSize={11} />
                      <YAxis stroke="#94a3b8" fontSize={11} tickFormatter={(v) => `$${v}B`} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#141821',
                          borderColor: '#2a3140',
                          fontSize: '12px',
                          borderRadius: '8px',
                        }}
                        formatter={(value: any) => [`$${Number(value).toFixed(2)}B`, '']}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar dataKey="gaapFcfB" name="GAAP FCF ($B)" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                      <Bar
                        dataKey="sbcAdjFcfB"
                        name="SBC-Adj FCF ($B)"
                        fill="#10b981"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar dataKey="sbcB" name="SBC Gideri ($B)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {annualDividendsPerShare.length > 0 ? (
              <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-4 space-y-2">
                <div className="text-xs font-bold text-white">
                  Yıllık Hisse Başı Nakit Temettü ($ / Pay)
                </div>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={annualDividendsPerShare}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#283042" vertical={false} />
                      <XAxis dataKey="year" stroke="#94a3b8" fontSize={11} />
                      <YAxis stroke="#94a3b8" fontSize={11} tickFormatter={(v) => `$${v}`} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#141821',
                          borderColor: '#2a3140',
                          fontSize: '12px',
                          borderRadius: '8px',
                        }}
                        formatter={(value: any) => [`$${Number(value).toFixed(3)}`, 'Hisse Başı Temettü']}
                      />
                      <Bar dataKey="dps" name="Temettü ($/Pay)" fill="#f5c242" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ) : (
              fcfChartData.length > 0 && (
                <div className="bg-[#1d222e] border border-[#323a4b] rounded-xl p-4 space-y-2">
                  <div className="text-xs font-bold text-white">
                    Yıllık Hisse Geri Alımı &amp; Temettü Dağıtımı ($ Milyar)
                  </div>
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={fcfChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#283042" vertical={false} />
                        <XAxis dataKey="period" stroke="#94a3b8" fontSize={11} />
                        <YAxis stroke="#94a3b8" fontSize={11} tickFormatter={(v) => `$${v}B`} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#141821',
                            borderColor: '#2a3140',
                            fontSize: '12px',
                            borderRadius: '8px',
                          }}
                          formatter={(value: any) => [`$${Number(value).toFixed(2)}B`, '']}
                        />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Bar
                          dataKey="buybackB"
                          name="Geri Alım ($B)"
                          fill="#818cf8"
                          radius={[4, 4, 0, 0]}
                        />
                        <Bar
                          dataKey="dividendB"
                          name="Ödenen Temettü ($B)"
                          fill="#f5c242"
                          radius={[4, 4, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )
            )}
          </div>
        </div>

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
