import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#0b0e14] text-slate-100 flex items-center justify-center p-4">
      <div className="max-w-lg w-full bg-[#151821] border border-[#232834] rounded-2xl p-6 sm:p-8 shadow-2xl space-y-5 text-center">
        <div className="inline-flex items-center justify-center px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-300 font-mono text-xs font-semibold">
          404 • BULUNAMADI
        </div>

        <h1 className="text-xl sm:text-2xl font-bold text-white">
          Sayfa veya Hisse Raporu Bulunamadı
        </h1>

        <p className="text-sm text-slate-300 leading-relaxed">
          Aradığınız hisse senedi adresi veya sayfa mevcut değil ya da taşınmış olabilir. Ana terminalden BIST hisselerini arayıp analiz başlatabilirsiniz.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/"
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors"
          >
            Ana Terminale Dön
          </Link>
          <Link
            href="/simply"
            className="px-4 py-2.5 rounded-xl bg-[#1d222e] hover:bg-[#252c3b] border border-[#2e3545] text-slate-200 text-sm font-medium transition-colors"
          >
            Radar Görünümü
          </Link>
        </div>
      </div>
    </div>
  );
}
