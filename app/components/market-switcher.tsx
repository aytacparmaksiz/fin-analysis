'use client';

import React from 'react';
import Link from 'next/link';

interface MarketSwitcherProps {
  activeMarket: 'TR' | 'US';
}

export default function MarketSwitcher({ activeMarket }: MarketSwitcherProps) {
  return (
    <div
      role="group"
      aria-label="Piyasa Seçimi"
      className="inline-flex items-center rounded-full bg-[#181b20] border border-[#2b313d] p-0.5 text-[11px] font-bold shrink-0 shadow-inner"
    >
      <Link
        href="/"
        title="Borsa İstanbul (TR)"
        className={`px-2.5 py-1 rounded-full transition-all flex items-center gap-1 select-none ${
          activeMarket === 'TR'
            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm'
            : 'text-slate-400 hover:text-white border border-transparent'
        }`}
      >
        <span className="font-mono tracking-wide">TR</span>
      </Link>
      <Link
        href="/us"
        title="ABD Borsaları (NYSE / NASDAQ)"
        className={`px-2.5 py-1 rounded-full transition-all flex items-center gap-1 select-none ${
          activeMarket === 'US'
            ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40 shadow-sm'
            : 'text-slate-400 hover:text-white border border-transparent'
        }`}
      >
        <span className="font-mono tracking-wide">US</span>
      </Link>
    </div>
  );
}
