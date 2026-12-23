import { useMemo, useState } from 'react';
import { AlertTriangle, CornerDownRight } from 'lucide-react';
import {
  buildCornerCouplingGeometry,
  type CornerCouplingMode,
} from '../../extensions/manufacturing/cornerCouplingGeometry';

export interface CornerCouplingConfiguratorProps {
  readonly isDark: boolean;
}

/**
 * Konfigurátor rohů a řadových spojovníků nad `cornerCouplingGeometry.ts`.
 * Odsazení sloupku (`cornerPostOffsetMm`) i šířka spáry (`couplerGapMm`) jsou výchozí `null`
 * (status `missing_catalog_data`).
 */
export function CornerCouplingConfigurator({ isDark }: CornerCouplingConfiguratorProps) {
  const [mode, setMode] = useState<CornerCouplingMode>('corner_post');
  const [wallAngleDeg, setWallAngleDeg] = useState(90);
  const [frameALengthMm, setFrameALengthMm] = useState(1500);
  const [frameBLengthMm, setFrameBLengthMm] = useState(1400);
  const [unitWidthsRaw, setUnitWidthsRaw] = useState('1200, 1200');
  const [cornerPostOffsetMm, setCornerPostOffsetMm] = useState<number | null>(null);
  const [couplerGapMm, setCouplerGapMm] = useState<number | null>(null);

  const unitWidthsMm = useMemo(
    () =>
      unitWidthsRaw
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n > 0),
    [unitWidthsRaw],
  );

  const coupling = useMemo(
    () =>
      buildCornerCouplingGeometry({
        mode,
        wallAngleDeg,
        frameALengthMm,
        frameBLengthMm,
        unitWidthsMm,
        cornerPostOffsetMm,
        couplerGapMm,
      }),
    [cornerPostOffsetMm, couplerGapMm, frameALengthMm, frameBLengthMm, mode, unitWidthsMm, wallAngleDeg],
  );

  const borderCls = isDark ? 'border-[#2c3442]' : 'border-slate-300';
  const mutedCls = isDark ? 'text-slate-400' : 'text-slate-600';
  const cardBg = isDark ? 'bg-[#161c26]' : 'bg-slate-50';
  const inputCls = `w-full rounded border px-2 py-1 text-xs font-mono tabular-nums focus:outline-none focus:ring-1 focus:ring-blue-500 ${
    isDark
      ? 'border-[#334054] bg-[#141922] text-slate-100'
      : 'border-slate-300 bg-white text-slate-900'
  }`;

  // SVG půdorys rohu
  const angleRad = (coupling.wallAngleDeg * Math.PI) / 180;
  const cx = 135;
  const cy = 95;
  const lenA = 80;
  const lenB = 80;
  const ax = cx + lenA;
  const ay = cy;
  const bx = cx + lenB * Math.cos(angleRad);
  const by = cy - lenB * Math.sin(angleRad);

  return (
    <div data-testid="corner-coupling-configurator" className="flex h-full min-h-0 flex-col overflow-y-auto text-xs">
      <div className={`flex items-center justify-between border-b px-3 py-2 ${borderCls}`}>
        <div className="flex items-center gap-2">
          <CornerDownRight className="h-4 w-4 text-blue-400" aria-hidden="true" />
          <span className="font-semibold">Rohy a spojovníky</span>
        </div>
        <span
          data-testid="corner-status-badge"
          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
            coupling.status === 'missing_catalog_data'
              ? 'bg-amber-950/70 text-amber-300'
              : 'bg-emerald-950/70 text-emerald-300'
          }`}
        >
          {coupling.status}
        </span>
      </div>

      <section className={`space-y-2 border-b px-3 py-2.5 ${borderCls}`}>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setMode('direct_mitre')}
            className={`cursor-pointer rounded border px-2 py-1 text-[11px] font-medium ${
              mode === 'direct_mitre' ? 'border-blue-500 bg-blue-950/60 text-blue-200' : `${borderCls} ${cardBg}`
            }`}
          >
            direct_mitre
          </button>
          <button
            type="button"
            onClick={() => setMode('corner_post')}
            className={`cursor-pointer rounded border px-2 py-1 text-[11px] font-medium ${
              mode === 'corner_post' ? 'border-blue-500 bg-blue-950/60 text-blue-200' : `${borderCls} ${cardBg}`
            }`}
          >
            corner_post
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Úhel stěn (°)</span>
            <input type="number" min={30} max={175} value={wallAngleDeg} onChange={(e) => setWallAngleDeg(Number(e.target.value) || 90)} className={inputCls} />
          </label>
          <label className="block">
            <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Odsazení sloupku (mm)</span>
            <input
              type="number"
              min={0}
              placeholder="null — katalog"
              value={cornerPostOffsetMm ?? ''}
              onChange={(e) => setCornerPostOffsetMm(e.target.value.trim() === '' ? null : Number(e.target.value))}
              className={inputCls}
            />
          </label>
          <label className="block">
            <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Délka rámu A (mm)</span>
            <input type="number" min={100} value={frameALengthMm} onChange={(e) => setFrameALengthMm(Number(e.target.value) || 100)} className={inputCls} />
          </label>
          <label className="block">
            <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Délka rámu B (mm)</span>
            <input type="number" min={100} value={frameBLengthMm} onChange={(e) => setFrameBLengthMm(Number(e.target.value) || 100)} className={inputCls} />
          </label>
        </div>

        <label className="block">
          <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Řada jednotek pro spojovníky (mm, oddělené čárkou)</span>
          <input type="text" value={unitWidthsRaw} onChange={(e) => setUnitWidthsRaw(e.target.value)} className={inputCls} />
        </label>
        <label className="block">
          <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Šířka spáry spojovníku (mm)</span>
          <input
            type="number"
            min={0}
            placeholder="null — katalog"
            value={couplerGapMm ?? ''}
            onChange={(e) => setCouplerGapMm(e.target.value.trim() === '' ? null : Number(e.target.value))}
            className={inputCls}
          />
        </label>
      </section>

      {coupling.missingFieldsCs.length > 0 && (
        <div className="mx-3 mt-2 flex items-start gap-1.5 rounded border border-amber-700/60 bg-amber-950/40 px-2 py-1.5 text-[10px] text-amber-300">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>missing_catalog_data: {coupling.missingFieldsCs.join(', ')}.</span>
        </div>
      )}

      {/* 2D půdorys SVG */}
      <section className={`border-b px-3 py-2.5 ${borderCls}`}>
        <div className="mb-1 flex items-center justify-between text-[10px]">
          <span className="font-semibold">2D schéma půdorysu</span>
          <span className={`font-mono ${mutedCls}`}>Úkos: {coupling.mitreAngleDeg}°</span>
        </div>
        <div className={`rounded border p-2 ${borderCls} ${cardBg}`}>
          <svg data-testid="corner-plan-svg" viewBox="0 0 260 130" className="h-32 w-full">
            <line x1={cx} y1={cy} x2={ax} y2={ay} stroke="#60a5fa" strokeWidth={8} strokeLinecap="butt" />
            <line x1={cx} y1={cy} x2={bx} y2={by} stroke="#38bdf8" strokeWidth={8} strokeLinecap="butt" />
            {mode === 'corner_post' && (
              <rect x={cx - 8} y={cy - 8} width={16} height={16} fill="#f59e0b" rx={2} />
            )}
            <text x={ax - 10} y={ay + 18} textAnchor="end" fill="#94a3b8" fontSize={10}>
              A ({coupling.frameALengthMm} mm)
            </text>
            <text x={bx - 8} y={by - 8} textAnchor="middle" fill="#94a3b8" fontSize={10}>
              B ({coupling.frameBLengthMm} mm)
            </text>
            <text x={cx + 22} y={cy - 14} fill="#e2e8f0" fontSize={10}>
              {coupling.wallAngleDeg}°
            </text>
          </svg>
        </div>
      </section>

      <section className="space-y-1 px-3 py-2.5 text-[10px]">
        <div className="flex justify-between">
          <span className={mutedCls}>Počet spojovníků:</span>
          <span className="font-mono">{coupling.couplerCount}</span>
        </div>
        <div className="flex justify-between">
          <span className={mutedCls}>Celková šířka řady:</span>
          <span className="font-mono">
            {coupling.totalRowWidthMm != null ? `${coupling.totalRowWidthMm} mm` : 'missing_catalog_data'}
          </span>
        </div>
      </section>
    </div>
  );
}
