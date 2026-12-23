import { useState } from 'react';
import { Ruler, Scissors } from 'lucide-react';
import {
  measureAngleDeg,
  measureDistanceMm,
  measurePolygonAreaMm2,
  type Vec3Mm,
} from '../../render/measureTools';

export interface SectionMeasurePanelProps {
  readonly isDark: boolean;
  readonly onSectionCutChange?: (axis: 'off' | 'x' | 'y' | 'z', ratio: number) => void;
  readonly onDisplayStyleChange?: (style: 'shaded' | 'wireframe' | 'shaded_edges') => void;
  readonly onLookAtSelected?: () => void;
  readonly onToggleProjection?: () => void;
  readonly onGizmoModeChange?: (mode: 'off' | 'translate' | 'rotate') => void;
}

/**
 * Panel řezové roviny (Section Analysis), stylu zobrazení, gizma a měření (vzdálenost, úhel, plocha v mm).
 */
export function SectionMeasurePanel({
  isDark,
  onSectionCutChange,
  onDisplayStyleChange,
  onLookAtSelected,
  onToggleProjection,
  onGizmoModeChange,
}: SectionMeasurePanelProps) {
  const [axis, setAxis] = useState<'off' | 'x' | 'y' | 'z'>('off');
  const [ratio, setRatio] = useState(0.5);
  const [pA, setPA] = useState<Vec3Mm>([0, 0, 0]);
  const [pB, setPB] = useState<Vec3Mm>([1200, 0, 0]);
  const [pC, setPC] = useState<Vec3Mm>([1200, 1500, 0]);

  const distRes = measureDistanceMm(pA, pB);
  const angleRes = measureAngleDeg(pA, pB, pC);
  const areaRes = measurePolygonAreaMm2([pA, pB, pC]);

  const borderCls = isDark ? 'border-[#2c3442]' : 'border-slate-300';
  const mutedCls = isDark ? 'text-slate-400' : 'text-slate-600';
  const inputCls = isDark
    ? 'border-[#334054] bg-[#141922] text-slate-100'
    : 'border-slate-300 bg-white text-slate-900';

  const updatePoint = (
    setter: (v: Vec3Mm) => void,
    current: Vec3Mm,
    idx: 0 | 1 | 2,
    val: string,
  ) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return;
    const next: [number, number, number] = [current[0], current[1], current[2]];
    next[idx] = n;
    setter(next);
  };

  return (
    <div data-testid="section-measure-panel" className="flex h-full min-h-0 flex-col overflow-y-auto text-xs">
      {/* Řezová rovina */}
      <section className={`space-y-2 border-b px-3 py-2.5 ${borderCls}`}>
        <div className="flex items-center gap-1.5 font-semibold">
          <Scissors className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
          Section Analysis (řez)
        </div>
        <div className="grid grid-cols-4 gap-1">
          {(['off', 'x', 'y', 'z'] as const).map((ax) => (
            <button
              key={ax}
              type="button"
              onClick={() => {
                setAxis(ax);
                onSectionCutChange?.(ax, ratio);
              }}
              className={`cursor-pointer rounded border py-1 font-mono text-[10px] uppercase ${
                axis === ax ? 'border-amber-500 bg-amber-950/60 text-amber-200' : borderCls
              }`}
            >
              {ax === 'off' ? 'Vyp' : ax.toUpperCase()}
            </button>
          ))}
        </div>
        <label className="block">
          <span className={`mb-0.5 flex justify-between text-[10px] ${mutedCls}`}>
            <span>Posuv roviny</span>
            <span className="font-mono">{Math.round(ratio * 100)} %</span>
          </span>
          <input
            type="range"
            min={0.05}
            max={0.95}
            step={0.01}
            value={ratio}
            onChange={(e) => {
              const next = Number(e.target.value);
              setRatio(next);
              if (axis !== 'off') onSectionCutChange?.(axis, next);
            }}
            className="w-full accent-amber-500"
          />
        </label>
      </section>

      {/* Zobrazení & Gizmo */}
      <section className={`space-y-2 border-b px-3 py-2.5 ${borderCls}`}>
        <div className="font-semibold">Styl zobrazení a TransformControls</div>
        <div className="grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => onDisplayStyleChange?.('shaded')}
            className={`cursor-pointer rounded border px-1.5 py-1 text-[10px] ${borderCls}`}
          >
            Shaded
          </button>
          <button
            type="button"
            onClick={() => onDisplayStyleChange?.('wireframe')}
            className={`cursor-pointer rounded border px-1.5 py-1 text-[10px] ${borderCls}`}
          >
            Wireframe
          </button>
          <button
            type="button"
            onClick={() => onDisplayStyleChange?.('shaded_edges')}
            className={`cursor-pointer rounded border px-1.5 py-1 text-[10px] ${borderCls}`}
          >
            + Hrany
          </button>
        </div>
        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => onLookAtSelected?.()}
            className={`cursor-pointer rounded border px-2 py-1 text-[10px] ${borderCls}`}
          >
            Look at výběr
          </button>
          <button
            type="button"
            onClick={() => onToggleProjection?.()}
            className={`cursor-pointer rounded border px-2 py-1 text-[10px] ${borderCls}`}
          >
            Persp / Ortho (P)
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => onGizmoModeChange?.('translate')}
            className={`cursor-pointer rounded border px-1.5 py-1 text-[10px] ${borderCls}`}
          >
            Move (M)
          </button>
          <button
            type="button"
            onClick={() => onGizmoModeChange?.('rotate')}
            className={`cursor-pointer rounded border px-1.5 py-1 text-[10px] ${borderCls}`}
          >
            Rotate (R)
          </button>
          <button
            type="button"
            onClick={() => onGizmoModeChange?.('off')}
            className={`cursor-pointer rounded border px-1.5 py-1 text-[10px] ${borderCls}`}
          >
            Gizmo vyp
          </button>
        </div>
      </section>

      {/* Měření vzdálenost, úhel, plocha */}
      <section className="space-y-2 px-3 py-2.5">
        <div className="flex items-center gap-1.5 font-semibold">
          <Ruler className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
          Measure (mm / ° / mm²)
        </div>
        {(
          [
            ['Bod A', pA, setPA],
            ['Bod B (vrchol)', pB, setPB],
            ['Bod C', pC, setPC],
          ] as const
        ).map(([label, pt, setter]) => (
          <div key={label} className="space-y-0.5">
            <span className={`text-[10px] ${mutedCls}`}>{label} (X, Y, Z mm)</span>
            <div className="grid grid-cols-3 gap-1">
              {([0, 1, 2] as const).map((idx) => (
                <input
                  key={idx}
                  type="number"
                  value={pt[idx]}
                  onChange={(e) => updatePoint(setter, pt, idx, e.target.value)}
                  className={`rounded border px-1.5 py-1 font-mono text-[11px] ${inputCls}`}
                />
              ))}
            </div>
          </div>
        ))}
        <div className={`space-y-1 rounded border p-2 font-mono text-[11px] ${borderCls}`}>
          <div className="flex justify-between">
            <span className={mutedCls}>Vzdálenost A–B:</span>
            <span className="text-cyan-300">{distRes.formattedCs}</span>
          </div>
          <div className="flex justify-between">
            <span className={mutedCls}>Úhel A–B–C:</span>
            <span className="text-emerald-300">{angleRes.formattedCs}</span>
          </div>
          <div className="flex justify-between">
            <span className={mutedCls}>Plocha △ABC:</span>
            <span className="text-amber-300">{areaRes.formattedCs}</span>
          </div>
        </div>
      </section>
    </div>
  );
}
