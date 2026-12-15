'use client';

import React from 'react';
import { Info, CheckCircle2, AlertTriangle, ShieldAlert, MinusCircle } from 'lucide-react';
import type {
  StructuralIntegrityResult,
  StructuralCheckStatus,
  StructuralMetricBar,
} from '@/lib/structural-integrity';

interface StructuralIntegrityCardProps {
  result: StructuralIntegrityResult;
  isInfoOpen: boolean;
  onToggleInfo: () => void;
  onCloseInfo: () => void;
}

const BAR_TONE_CLASS: Record<StructuralMetricBar['tone'], string> = {
  emerald: 'bg-emerald-400',
  amber: 'bg-amber-400',
  rose: 'bg-rose-400',
  cyan: 'bg-cyan-400',
  slate: 'bg-slate-400',
};

const TEXT_TONE_CLASS: Record<StructuralMetricBar['tone'], string> = {
  emerald: 'text-emerald-300',
  amber: 'text-amber-300',
  rose: 'text-rose-300',
  cyan: 'text-cyan-300',
  slate: 'text-slate-300',
};

function getStatusStyles(status: StructuralCheckStatus) {
  switch (status) {
    case 'HEALTHY':
      return {
        card: 'bg-[#1a1f2b]/90 border-[#2b3446] border-l-emerald-500/80',
        pill: 'bg-emerald-950/70 border-emerald-800/60 text-emerald-300',
        Icon: CheckCircle2,
        iconCls: 'text-emerald-400',
      };
    case 'CAUTION':
      return {
        card: 'bg-[#1a1f2b]/90 border-[#383329] border-l-amber-400/80',
        pill: 'bg-amber-950/70 border-amber-800/60 text-amber-300',
        Icon: AlertTriangle,
        iconCls: 'text-amber-400',
      };
    case 'WARNING':
      return {
        card: 'bg-[#1e1920]/90 border-[#422731] border-l-rose-500/90',
        pill: 'bg-rose-950/70 border-rose-800/60 text-rose-300',
        Icon: ShieldAlert,
        iconCls: 'text-rose-400',
      };
    default:
      return {
        card: 'bg-[#181c26] border-[#29303f] border-l-slate-600 opacity-75',
        pill: 'bg-slate-900 border-slate-700 text-slate-400',
        Icon: MinusCircle,
        iconCls: 'text-slate-500',
      };
  }
}

function MetricBarRow({ bar }: { bar: StructuralMetricBar }) {
  const pct =
    bar.numericPct != null && Number.isFinite(bar.numericPct)
      ? Math.max(4, Math.min(100, bar.numericPct))
      : 0;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-slate-400 truncate">{bar.label}</span>
        <span className={`font-mono font-semibold tabular-nums shrink-0 ${TEXT_TONE_CLASS[bar.tone]}`}>
          {bar.valueText}
        </span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-[#0f131b] overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${BAR_TONE_CLASS[bar.tone]}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export default function StructuralIntegrityCard({
  result,
  isInfoOpen,
  onToggleInfo,
  onCloseInfo,
}: StructuralIntegrityCardProps) {
  if (!result.applicable || result.checks.length === 0) return null;

  const ratingStyle =
    result.overallRating === 'SAĞLAM'
      ? {
          badge: 'bg-emerald-950/70 border-emerald-800/60 text-emerald-400',
          banner: 'bg-emerald-950/20 border-emerald-800/40 text-emerald-200',
        }
      : result.overallRating === 'KIRILGAN'
        ? {
            badge: 'bg-rose-950/70 border-rose-800/60 text-rose-400',
            banner: 'bg-rose-950/25 border-rose-800/45 text-rose-200',
          }
        : {
            badge: 'bg-amber-950/70 border-amber-800/60 text-amber-300',
            banner: 'bg-amber-950/20 border-amber-800/40 text-amber-100',
          };

  return (
    <div className="bg-[#161a23] border border-[#2a3140] rounded-2xl p-5 sm:p-6 shadow-xl space-y-4">
      {/* Başlık ve Özet Rozetler */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#282d37] pb-3 relative">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="text-base sm:text-lg font-sans font-bold text-white">
            4.6C Bilanço & Büyüme Bütünlüğü
          </h3>
          <button
            type="button"
            onClick={onToggleInfo}
            aria-label="Bilanço ve büyüme bütünlüğü açıklaması"
            className="w-6 h-6 rounded-full bg-[#1d222e] hover:bg-[#2a3142] border border-[#323a4b] text-slate-300 hover:text-[#f5c242] flex items-center justify-center transition cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" />
          </button>
          <span className={`text-xs sm:text-sm font-mono font-bold px-2.5 py-0.5 rounded border ${ratingStyle.badge}`}>
            {result.healthyCount}/{result.evaluatedCount} Sağlıklı • {result.overallRating}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {result.prevPeriod && result.currPeriod && (
            <span className="text-[11px] font-mono px-2 py-0.5 rounded border bg-[#101319] border-[#2b3242] text-slate-300">
              {result.prevPeriod} → {result.currPeriod}
            </span>
          )}
          <span
            className={`text-[11px] font-mono px-2 py-0.5 rounded border ${
              result.tms29Aligned
                ? 'bg-cyan-950/50 border-cyan-800/50 text-cyan-300'
                : 'bg-amber-950/50 border-amber-800/50 text-amber-300'
            }`}
          >
            {result.tms29Note}
          </span>
        </div>

        {isInfoOpen && (
          <>
            <div className="sm:hidden fixed inset-0 bg-black/50 z-[55]" onClick={onCloseInfo} />
            <div className="max-sm:fixed max-sm:left-3 max-sm:right-3 max-sm:bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] max-sm:top-auto max-sm:w-auto max-sm:z-[60] sm:absolute sm:left-0 sm:top-full sm:mt-2 sm:w-[30rem] z-40 rounded-xl bg-[#11151e] border border-[#384152] p-3.5 shadow-2xl text-xs font-sans text-slate-200 leading-relaxed space-y-2">
              <div className="font-bold text-[#f5c242] flex items-center justify-between">
                <span>5 Boyutlu Bilanço & Büyüme Mutabakatı</span>
                <button type="button" onClick={onCloseInfo} className="text-slate-400 hover:text-white cursor-pointer">
                  ✕
                </button>
              </div>
              <p>
                Tek başına nakit akışı tablosunun ötesinde; gelir tablosu, bilanço ve yatırım harcamalarının aynı hikayeyi anlatıp anlatmadığını 5 çapraz testle sınar:
              </p>
              <div className="text-[11px] text-slate-300 space-y-1 pt-1 border-t border-[#232936]">
                <div><span className="text-cyan-300 font-semibold">01 Satış vs Özkaynak:</span> Ciro büyümesi özkaynak birikimine dönüşüyor mu?</div>
                <div><span className="text-cyan-300 font-semibold">02 Satış vs Borç:</span> Büyüme finansal borçla mı finanse ediliyor?</div>
                <div><span className="text-cyan-300 font-semibold">03 Temiz Artık Testi:</span> Özkaynak artışı ≈ Net Kâr − Temettü dengesini tutuyor mu?</div>
                <div><span className="text-cyan-300 font-semibold">04 Özkaynak vs Borç:</span> Sermaye yapısı güçleniyor mu, borca mı kayıyor?</div>
                <div><span className="text-cyan-300 font-semibold">05 Kâr & Yatırım:</span> CapEx amortismanı karşılayarak varlık tabanını yeniliyor mu?</div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Bütüncül Hikaye Özeti */}
      <div className={`rounded-xl border px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed ${ratingStyle.banner}`}>
        {result.storySummary}
      </div>

      {/* 5 Kartlı Dengeli Bento Grid (Üst sıra 3 kart, alt sıra 2 geniş kart) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-3.5">
        {result.checks.map((item, idx) => {
          const st = getStatusStyles(item.status);
          const StatusIcon = st.Icon;
          const colSpanCls = idx < 3 ? 'lg:col-span-2' : 'lg:col-span-3';
          return (
            <div
              key={item.id}
              className={`rounded-xl border border-l-2 p-4 flex flex-col justify-between gap-3 transition-colors ${st.card} ${colSpanCls}`}
            >
              <div className="space-y-3">
                {/* Kart Üst Başlık */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#101319] border border-[#2c3444] text-slate-300">
                        {item.index}
                      </span>
                      <h4 className="text-xs sm:text-[13px] font-semibold text-white truncate">
                        {item.title}
                      </h4>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">{item.subtitle}</p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10.5px] font-mono font-semibold shrink-0 ${st.pill}`}
                  >
                    <StatusIcon className={`w-3 h-3 ${st.iconCls}`} />
                    {item.statusLabel}
                  </span>
                </div>

                {/* Karşılaştırmalı Çubuklar */}
                <div className="space-y-2 bg-[#121620] border border-[#242a38] rounded-lg p-2.5">
                  <MetricBarRow bar={item.primaryBar} />
                  <MetricBarRow bar={item.secondaryBar} />
                </div>
              </div>

              {/* Teşhis & Özet Rozet */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono font-semibold text-slate-200 bg-[#101319] border border-[#293142] px-2 py-0.5 rounded">
                    {item.headlineMetric}
                  </span>
                </div>
                <p className="text-[11.5px] text-slate-300 leading-relaxed">{item.diagnosis}</p>
                {item.footnote && (
                  <p className="text-[10.5px] font-mono text-slate-400 pt-0.5">{item.footnote}</p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
