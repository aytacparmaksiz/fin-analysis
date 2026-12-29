'use client';

import React, { useState, useMemo, useId } from 'react';
import type { UsSnowflakeResult } from '@/lib/us/types';

export interface UsSnowflakeRadarProps {
  axes: UsSnowflakeResult['axes'];
  ticker: string;
  size?: number | string;
  onSelectSection?: (sectionId: string) => void;
  className?: string;
  showLabels?: boolean;
}

interface AxisMeta {
  key: keyof UsSnowflakeResult['axes'];
  labelTr: string;
  sectionId: string;
  centerDeg: number;
  labelX: number;
  labelY: number;
  textAnchor: 'middle' | 'start' | 'end';
}

const AXIS_METAS: AxisMeta[] = [
  {
    key: 'value',
    labelTr: 'DEĞERLEME',
    sectionId: 'sec-adildeger',
    centerDeg: -90,
    labelX: 140,
    labelY: 24,
    textAnchor: 'middle',
  },
  {
    key: 'future',
    labelTr: 'GELECEK',
    sectionId: 'sec-adildeger',
    centerDeg: -18,
    labelX: 248,
    labelY: 104,
    textAnchor: 'start',
  },
  {
    key: 'past',
    labelTr: 'GEÇMİŞ',
    sectionId: 'sec-grafikler',
    centerDeg: 54,
    labelX: 212,
    labelY: 238,
    textAnchor: 'start',
  },
  {
    key: 'health',
    labelTr: 'SAĞLIK',
    sectionId: 'sec-tablolar',
    centerDeg: 126,
    labelX: 68,
    labelY: 238,
    textAnchor: 'end',
  },
  {
    key: 'dividend',
    labelTr: 'TEMETTÜ',
    sectionId: 'sec-temettu',
    centerDeg: 198,
    labelX: 32,
    labelY: 104,
    textAnchor: 'end',
  },
];

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function makeWedgePath(
  cx: number,
  cy: number,
  rIn: number,
  rOut: number,
  startDeg: number,
  endDeg: number
): string {
  const startRad = degToRad(startDeg);
  const endRad = degToRad(endDeg);

  const x1 = cx + rOut * Math.cos(startRad);
  const y1 = cy + rOut * Math.sin(startRad);
  const x2 = cx + rOut * Math.cos(endRad);
  const y2 = cy + rOut * Math.sin(endRad);

  if (rIn <= 0) {
    return `M ${cx} ${cy} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${rOut} ${rOut} 0 0 1 ${x2.toFixed(
      1
    )} ${y2.toFixed(1)} Z`;
  }

  const x3 = cx + rIn * Math.cos(endRad);
  const y3 = cy + rIn * Math.sin(endRad);
  const x4 = cx + rIn * Math.cos(startRad);
  const y4 = cy + rIn * Math.sin(startRad);

  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${rOut} ${rOut} 0 0 1 ${x2.toFixed(
    1
  )} ${y2.toFixed(1)} L ${x3.toFixed(1)} ${y3.toFixed(1)} A ${rIn} ${rIn} 0 0 0 ${x4.toFixed(
    1
  )} ${y4.toFixed(1)} Z`;
}

function buildSmoothClosedPath(points: Array<{ x: number; y: number }>): string {
  const n = points.length;
  if (n < 3) return '';
  const tension = 0.22;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];

    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = p1.y + (p2.y - p0.y) * tension;
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = p2.y - (p3.y - p1.y) * tension;

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(
      1
    )}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return `${d} Z`;
}

export default function UsSnowflakeRadar({
  axes,
  size = 155,
  onSelectSection,
  className = '',
  showLabels = true,
}: UsSnowflakeRadarProps) {
  const [hoveredKey, setHoveredKey] = useState<keyof UsSnowflakeResult['axes'] | null>(null);
  const rawUid = useId();
  const uid = rawUid.replace(/[^a-zA-Z0-9_-]/g, '');
  const gradId = `usSfGrad-${uid}`;

  const cx = 140;
  const cy = 140;
  const maxR = 92;
  const rMid = 61.3;
  const rIn = 30.7;

  const totalScore = useMemo(() => {
    return Object.values(axes || {}).reduce((acc, a) => acc + (a?.score ?? 0), 0);
  }, [axes]);

  const palette = useMemo(() => {
    if (totalScore >= 20) {
      return {
        stop0: '#6ee7b7',
        stop60: '#10b981',
        stop100: '#047857',
        stroke: '#10b981',
        dotFill: '#6ee7b7',
      };
    }
    if (totalScore >= 12) {
      return {
        stop0: '#fde047',
        stop60: '#f5c242',
        stop100: '#d97706',
        stroke: '#f5c242',
        dotFill: '#fde047',
      };
    }
    return {
      stop0: '#fda4af',
      stop60: '#f43f5e',
      stop100: '#be123c',
      stroke: '#f43f5e',
      dotFill: '#fda4af',
    };
  }, [totalScore]);

  const radarPoints = useMemo(() => {
    return AXIS_METAS.map((m) => {
      const score = Math.min(6, Math.max(0, axes?.[m.key]?.score ?? 0));
      const ratio = 0.16 + (score / 6) * 0.84;
      const r = maxR * ratio;
      const rad = degToRad(m.centerDeg);
      return {
        key: m.key,
        score,
        x: cx + r * Math.cos(rad),
        y: cy + r * Math.sin(rad),
      };
    });
  }, [axes]);

  const smoothPath = useMemo(() => buildSmoothClosedPath(radarPoints), [radarPoints]);

  return (
    <div className={`relative flex flex-col items-center justify-center select-none ${className}`}>
      <svg
        viewBox={showLabels ? '-36 0 352 276' : '0 0 280 280'}
        style={{
          width: '100%',
          maxWidth: typeof size === 'number' ? `${size}px` : size,
          height: 'auto',
        }}
        className="max-w-full h-auto"
      >
        <defs>
          <radialGradient id={gradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={palette.stop0} stopOpacity="0.86" />
            <stop offset="60%" stopColor={palette.stop60} stopOpacity="0.74" />
            <stop offset="100%" stopColor={palette.stop100} stopOpacity="0.62" />
          </radialGradient>
        </defs>

        <circle cx={cx} cy={cy} r={maxR} fill="#141821" stroke="#283040" strokeWidth="1.2" />
        <circle cx={cx} cy={cy} r={rMid} fill="none" stroke="#232a38" strokeWidth="1" strokeDasharray="3 3" />
        <circle cx={cx} cy={cy} r={rIn} fill="none" stroke="#232a38" strokeWidth="1" strokeDasharray="2 3" />

        {AXIS_METAS.map((meta) => {
          const startDeg = meta.centerDeg - 36;
          const endDeg = meta.centerDeg + 36;
          const lineRad = degToRad(startDeg);
          const lx = cx + maxR * Math.cos(lineRad);
          const ly = cy + maxR * Math.sin(lineRad);
          const isHovered = hoveredKey === meta.key;

          return (
            <g key={meta.key}>
              <line x1={cx} y1={cy} x2={lx} y2={ly} stroke="#252c3a" strokeWidth="1" />
              <path
                d={makeWedgePath(cx, cy, 0, maxR, startDeg, endDeg)}
                fill={isHovered ? 'rgba(255,255,255,0.07)' : 'transparent'}
                className="cursor-pointer transition-colors"
                onMouseEnter={() => setHoveredKey(meta.key)}
                onMouseLeave={() => setHoveredKey(null)}
                onClick={() => onSelectSection?.(meta.sectionId)}
              />
            </g>
          );
        })}

        {smoothPath && (
          <path
            d={smoothPath}
            fill={`url(#${gradId})`}
            stroke={palette.stroke}
            strokeWidth="2.2"
            pointerEvents="none"
          />
        )}

        {radarPoints.map((pt) => (
          <circle
            key={pt.key}
            cx={pt.x}
            cy={pt.y}
            r="3.2"
            fill={palette.dotFill}
            stroke="#0f131a"
            strokeWidth="1.2"
            pointerEvents="none"
          />
        ))}

        {showLabels &&
          AXIS_METAS.map((meta) => {
            const isHovered = hoveredKey === meta.key;
            const sc = axes?.[meta.key]?.score ?? 0;
            return (
              <text
                key={`lbl-${meta.key}`}
                x={meta.labelX}
                y={meta.labelY}
                textAnchor={meta.textAnchor}
                onClick={() => onSelectSection?.(meta.sectionId)}
                onMouseEnter={() => setHoveredKey(meta.key)}
                onMouseLeave={() => setHoveredKey(null)}
                className="cursor-pointer font-sans font-bold"
                style={{
                  fontSize: '10.5px',
                  fontFamily: 'var(--font-ibm-plex-sans), "IBM Plex Sans", sans-serif',
                  fill: isHovered ? '#ffffff' : '#94a3b8',
                  letterSpacing: '0.03em',
                }}
              >
                {meta.labelTr} ({sc}/6)
              </text>
            );
          })}
      </svg>

      {hoveredKey && axes?.[hoveredKey] && (
        <div className="pointer-events-none absolute bottom-0.5 left-1/2 -translate-x-1/2 z-20 whitespace-nowrap px-2.5 py-1 rounded-lg bg-[#161a23]/95 border border-[#323a4b] text-[11px] text-slate-200 text-center shadow-lg">
          <span className="font-bold text-white">{axes[hoveredKey].label}:</span>{' '}
          <span className="font-mono font-bold text-[#f5c242]">
            {axes[hoveredKey].score}/6
          </span>
        </div>
      )}
    </div>
  );
}
