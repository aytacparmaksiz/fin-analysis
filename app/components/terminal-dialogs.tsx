'use client';

import React from 'react';

export function DeleteReportModal({
  pendingDeleteReport,
  onCancel,
  onConfirm,
}: {
  pendingDeleteReport: { id: string; ticker: string; period?: string } | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!pendingDeleteReport) return null;
  return (
    <div
      className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <div
        className="max-w-md w-full bg-[#151821] border border-[#2a3140] rounded-2xl p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-base sm:text-lg font-bold text-white">Raporu Silmeyi Onayla</h3>
        <p className="text-sm text-slate-300 leading-relaxed">
          <span className="font-mono font-semibold text-white">
            {pendingDeleteReport.ticker}
            {pendingDeleteReport.period}
          </span>{' '}
          hissesine ait değerleme raporunu silmek istediğinize emin misiniz?
        </p>
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-xl bg-[#1d222e] hover:bg-[#252c3b] border border-[#2e3545] text-slate-300 text-sm font-medium transition-colors cursor-pointer"
          >
            İptal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Raporu Sil
          </button>
        </div>
      </div>
    </div>
  );
}

export function UiToastBanner({
  toast,
  onDismiss,
}: {
  toast: { message: string; type: 'success' | 'error' | 'info' } | null;
  onDismiss: () => void;
}) {
  if (!toast) return null;
  return (
    <div
      role="status"
      className={`fixed bottom-20 md:bottom-6 right-4 z-[130] max-w-sm px-4 py-3 rounded-xl border shadow-2xl flex items-center gap-3 text-sm font-medium transition-all ${
        toast.type === 'success'
          ? 'bg-emerald-950/95 border-emerald-500/40 text-emerald-200'
          : toast.type === 'error'
          ? 'bg-rose-950/95 border-rose-500/40 text-rose-200'
          : 'bg-[#151821]/95 border-[#2e3545] text-slate-200'
      }`}
    >
      <span className="flex-1">{toast.message}</span>
      <button
        type="button"
        onClick={onDismiss}
        className="text-xs opacity-70 hover:opacity-100 cursor-pointer"
        aria-label="Bildirimi kapat"
      >
        ✕
      </button>
    </div>
  );
}
