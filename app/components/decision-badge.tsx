import React from 'react';

interface DecisionBadgeProps {
  decision?: string | null;
  size?: 'sm' | 'md';
  className?: string;
}

export default function DecisionBadge({
  decision,
  size = 'sm',
  className = '',
}: DecisionBadgeProps) {
  const norm = String(decision || 'NÖTR').trim().toUpperCase();
  const isAl = norm === 'AL';
  const isAlma = norm === 'ALMA';

  const toneCls = isAl
    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35'
    : isAlma
    ? 'bg-rose-500/15 text-rose-400 border-rose-500/35'
    : 'bg-amber-500/15 text-amber-300 border-amber-500/35';

  const sizeCls = size === 'md' ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-[11px]';

  return (
    <span
      className={`inline-flex items-center justify-center rounded-md font-mono font-bold border leading-none ${sizeCls} ${toneCls} ${className}`.trim()}
    >
      {norm || 'NÖTR'}
    </span>
  );
}
