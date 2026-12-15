'use client';

import Link from 'next/link';
import { useEffect } from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Terminal boundary error:', error);
  }, [error]);

  return (
    <div className="min-h-screen bg-[#0b0e14] text-slate-100 flex items-center justify-center p-4">
      <div className="max-w-lg w-full bg-[#151821] border border-[#232834] rounded-2xl p-6 sm:p-8 shadow-2xl space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 font-bold text-lg">
            !
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-white">Beklenmeyen Bir Hata Oluştu</h1>
            <p className="text-xs text-slate-400">Finansal Terminal Güvenlik Sınırı</p>
          </div>
        </div>

        <p className="text-sm text-slate-300 leading-relaxed">
          Sayfa işlenirken geçici bir teknik aksaklık meydana geldi. Verileriniz güvendedir; işlemi yeniden deneyebilir veya ana terminale dönebilirsiniz.
        </p>

        {error?.digest && (
          <div className="px-3 py-2 rounded-lg bg-[#0b0e14] border border-[#232834] font-mono text-xs text-slate-400">
            Hata Kodu: <span className="text-slate-200">{error.digest}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Tekrar Dene
          </button>
          <Link
            href="/"
            className="px-4 py-2.5 rounded-xl bg-[#1d222e] hover:bg-[#252c3b] border border-[#2e3545] text-slate-200 text-sm font-medium transition-colors"
          >
            Ana Ekrana Dön
          </Link>
        </div>
      </div>
    </div>
  );
}
