export default function Loading() {
  return (
    <div className="min-h-screen bg-[#0b0e14] text-slate-100 flex items-center justify-center p-4">
      <div className="flex flex-col items-center gap-4 bg-[#151821] border border-[#232834] rounded-2xl px-8 py-6 shadow-xl">
        <div className="w-8 h-8 rounded-full border-2 border-indigo-500/30 border-t-indigo-400 animate-spin" />
        <p className="text-sm font-medium text-slate-300">Finansal terminal verileri hazırlanıyor...</p>
      </div>
    </div>
  );
}
