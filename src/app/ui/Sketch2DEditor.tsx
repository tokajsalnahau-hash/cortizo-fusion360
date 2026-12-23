import { useMemo, useRef, useState } from 'react';
import { Check, Circle, Minus, PenTool, Ruler, Scissors, Square } from 'lucide-react';
import type { BooleanCsgOperation } from '../../engine/BooleanEngine';
import { solveSketch2D } from '../../extensions/constraintSolver2d';
import type {
  SketchConstraint2D,
  SketchDofStatus,
  SketchLine2D,
  SketchPoint2D,
} from '../../extensions/contracts';

export type SketchPlaneId = 'XY' | 'XZ' | 'YZ';
export type SketchToolId = 'line' | 'rectangle' | 'circle' | 'arc' | 'trim' | 'dimension';
export type SketchFinishOperation = 'extrude' | 'revolve';

export interface FinishedSketchProfile {
  readonly plane: SketchPlaneId;
  readonly operation: SketchFinishOperation;
  readonly csgOperation?: BooleanCsgOperation;
  readonly depthOrAngle: number;
  readonly points: readonly SketchPoint2D[];
  readonly lines: readonly SketchLine2D[];
  readonly constraints: readonly SketchConstraint2D[];
  readonly dofStatus: SketchDofStatus;
}

export interface Sketch2DEditorProps {
  readonly isDark: boolean;
  readonly targetPartLabel?: string | null;
  readonly onFinishSketch?: (profile: FinishedSketchProfile) => void;
}

const INITIAL_POINTS: SketchPoint2D[] = [
  { id: 'p1', x: 50, y: 40, fixed: true },
  { id: 'p2', x: 210, y: 40 },
  { id: 'p3', x: 210, y: 140 },
  { id: 'p4', x: 50, y: 140 },
];

const INITIAL_LINES: SketchLine2D[] = [
  { id: 'l1', p1: 'p1', p2: 'p2' },
  { id: 'l2', p1: 'p2', p2: 'p3' },
  { id: 'l3', p1: 'p3', p2: 'p4' },
  { id: 'l4', p1: 'p4', p2: 'p1' },
];

const INITIAL_CONSTRAINTS: SketchConstraint2D[] = [
  { id: 'c_w', kind: 'distance', p1: 'p1', p2: 'p2', targetDistance: 160 },
  { id: 'c_h', kind: 'distance', p1: 'p2', p2: 'p3', targetDistance: 100 },
  { id: 'c_par', kind: 'parallel', lineA: 'l1', lineB: 'l3' },
  { id: 'c_perp', kind: 'perpendicular', lineA: 'l1', lineB: 'l2' },
];

/**
 * Interaktivní 2D skicář nad `src/extensions/constraintSolver2d.ts`.
 * Podporuje volbu roviny (XY/XZ/YZ), nástroje Line (L), Rectangle (R), Circle (C),
 * Arc, Trim, Dimension (D), živé tažení bodů s řešením vazeb coincident/parallel/
 * perpendicular/distance, indikátor stupňů volnosti a předání do Extrude/Revolve.
 */
export function Sketch2DEditor({ isDark, targetPartLabel, onFinishSketch }: Sketch2DEditorProps) {
  const [plane, setPlane] = useState<SketchPlaneId>('XY');
  const [tool, setTool] = useState<SketchToolId>('line');
  const [points, setPoints] = useState<SketchPoint2D[]>(INITIAL_POINTS);
  const [lines, setLines] = useState<SketchLine2D[]>(INITIAL_LINES);
  const [constraints, setConstraints] = useState<SketchConstraint2D[]>(INITIAL_CONSTRAINTS);
  const [dimValue, setDimValue] = useState(160);
  const [operation, setOperation] = useState<SketchFinishOperation>('extrude');
  const [csgOperation, setCsgOperation] = useState<BooleanCsgOperation>('join');
  const [depthOrAngle, setDepthOrAngle] = useState(40);
  const [circles, setCircles] = useState<ReadonlyArray<{ id: string; cx: number; cy: number; r: number }>>([]);
  const [arcs, setArcs] = useState<ReadonlyArray<{ id: string; x1: number; y1: number; x2: number; y2: number }>>([]);
  const dragPointIdRef = useRef<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const solveResult = useMemo(
    () => solveSketch2D({ points, lines, constraints }),
    [constraints, lines, points],
  );

  const dofStatus: SketchDofStatus = solveResult.dofStatus ?? 'under_constrained';
  const dofLabelCs =
    dofStatus === 'under_constrained'
      ? 'Podurčená'
      : dofStatus === 'over_constrained'
        ? 'Přeurčená'
        : 'Plně určená';

  const handleApplyDimension = () => {
    setConstraints((prev) =>
      prev.map((c) => (c.id === 'c_w' && c.kind === 'distance' ? { ...c, targetDistance: dimValue } : c)),
    );
  };

  const toggleConstraint = (kind: 'coincident' | 'parallel' | 'perpendicular') => {
    setConstraints((prev) => {
      const existing = prev.find((c) => c.kind === kind);
      if (existing) {
        return prev.filter((c) => c.id !== existing.id);
      }
      if (kind === 'coincident' && points.length >= 2) {
        const a = points[points.length - 1]!;
        const b = points[0]!;
        return [...prev, { id: `c_coinc_${Date.now()}`, kind: 'coincident', p1: a.id, p2: b.id }];
      }
      if (kind === 'parallel' && lines.length >= 3) {
        return [...prev, { id: `c_par_${Date.now()}`, kind: 'parallel', lineA: lines[0]!.id, lineB: lines[2]!.id }];
      }
      if (kind === 'perpendicular' && lines.length >= 2) {
        return [...prev, { id: `c_perp_${Date.now()}`, kind: 'perpendicular', lineA: lines[0]!.id, lineB: lines[1]!.id }];
      }
      return prev;
    });
  };

  const handleToolClick = (id: SketchToolId) => {
    setTool(id);
    if (id === 'line') {
      const nextIdx = points.length + 1;
      const prevPt = points[points.length - 1];
      if (!prevPt) return;
      const newPt: SketchPoint2D = {
        id: `p${nextIdx}`,
        x: Math.min(260, prevPt.x + 28),
        y: Math.max(20, prevPt.y - 22),
      };
      setPoints((p) => [...p, newPt]);
      setLines((l) => [...l, { id: `l${l.length + 1}`, p1: prevPt.id, p2: newPt.id }]);
    } else if (id === 'rectangle') {
      setPoints(INITIAL_POINTS);
      setLines(INITIAL_LINES);
      setConstraints(INITIAL_CONSTRAINTS);
      setCircles([]);
      setArcs([]);
    } else if (id === 'circle') {
      setCircles((prev) => [...prev, { id: `cir${prev.length + 1}`, cx: 130, cy: 90, r: 28 }]);
    } else if (id === 'arc') {
      setArcs((prev) => [...prev, { id: `arc${prev.length + 1}`, x1: 80, y1: 110, x2: 180, y2: 110 }]);
    } else if (id === 'trim') {
      if (lines.length > 1) setLines((l) => l.slice(0, -1));
      else if (circles.length > 0) setCircles((c) => c.slice(0, -1));
      else if (arcs.length > 0) setArcs((a) => a.slice(0, -1));
    }
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const id = dragPointIdRef.current;
    if (!id || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = Math.max(8, Math.min(272, ((e.clientX - rect.left) / rect.width) * 280));
    const y = Math.max(8, Math.min(172, ((e.clientY - rect.top) / rect.height) * 180));
    setPoints((prev) => prev.map((pt) => (pt.id === id && !pt.fixed ? { ...pt, x, y } : pt)));
  };

  const resolvedMap = solveResult.solvedPoints ?? {};
  const borderCls = isDark ? 'border-[#2c3442]' : 'border-slate-300';
  const mutedCls = isDark ? 'text-slate-400' : 'text-slate-600';
  const cardBg = isDark ? 'bg-[#161c26]' : 'bg-slate-50';

  const tools: ReadonlyArray<{ id: SketchToolId; label: string; icon: typeof Minus }> = [
    { id: 'line', label: 'Line (L)', icon: Minus },
    { id: 'rectangle', label: 'Rect (R)', icon: Square },
    { id: 'circle', label: 'Circle (C)', icon: Circle },
    { id: 'arc', label: 'Arc', icon: PenTool },
    { id: 'trim', label: 'Trim', icon: Scissors },
    { id: 'dimension', label: 'Dim (D)', icon: Ruler },
  ];

  const hasCoincident = constraints.some((c) => c.kind === 'coincident');
  const hasParallel = constraints.some((c) => c.kind === 'parallel');
  const hasPerpendicular = constraints.some((c) => c.kind === 'perpendicular');

  return (
    <div data-testid="sketch-2d-editor" className="flex h-full min-h-0 flex-col overflow-y-auto text-xs">
      <div className={`flex items-center justify-between border-b px-3 py-2 ${borderCls}`}>
        <span className="font-semibold">2D Skicář</span>
        <span
          data-testid="sketch-dof-status"
          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
            dofStatus === 'fully_constrained'
              ? 'bg-emerald-950/70 text-emerald-300'
              : dofStatus === 'over_constrained'
                ? 'bg-rose-950/70 text-rose-300'
                : 'bg-amber-950/70 text-amber-300'
          }`}
        >
          {dofLabelCs} ({solveResult.dofRemaining ?? 0} DOF)
        </span>
      </div>

      {/* Rovina a nástroje */}
      <section className={`space-y-2 border-b px-3 py-2 ${borderCls}`}>
        <div className="flex items-center gap-1">
          <span className={`mr-1 text-[10px] ${mutedCls}`}>Rovina:</span>
          {(['XY', 'XZ', 'YZ'] as const).map((pl) => (
            <button
              key={pl}
              type="button"
              onClick={() => setPlane(pl)}
              className={`cursor-pointer rounded border px-2 py-0.5 text-[10px] font-mono ${
                plane === pl ? 'border-blue-500 bg-blue-950/60 text-blue-200' : borderCls
              }`}
            >
              {pl}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-1">
          {tools.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => handleToolClick(id)}
              className={`inline-flex cursor-pointer items-center justify-center gap-1 rounded border px-1.5 py-1 text-[10px] ${
                tool === id ? 'border-blue-500 bg-blue-950/60 text-blue-200' : `${borderCls} ${cardBg}`
              }`}
            >
              <Icon className="h-3 w-3" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* Plátno SVG s živým tažením bodů */}
      <section className={`border-b px-3 py-2 ${borderCls}`}>
        <div className={`rounded border p-1 ${borderCls} ${cardBg}`}>
          <svg
            ref={svgRef}
            viewBox="0 0 280 180"
            className="h-44 w-full touch-none select-none"
            onPointerMove={handleSvgPointerMove}
            onPointerUp={() => {
              dragPointIdRef.current = null;
            }}
            onPointerLeave={() => {
              dragPointIdRef.current = null;
            }}
          >
            {lines.map((line) => {
              const a = resolvedMap[line.p1];
              const b = resolvedMap[line.p2];
              if (!a || !b) return null;
              return (
                <line
                  key={line.id}
                  x1={a[0]}
                  y1={a[1]}
                  x2={b[0]}
                  y2={b[1]}
                  stroke="#60a5fa"
                  strokeWidth={2.5}
                />
              );
            })}
            {circles.map((c) => (
              <circle
                key={c.id}
                cx={c.cx}
                cy={c.cy}
                r={c.r}
                fill="none"
                stroke="#38bdf8"
                strokeWidth={2}
              />
            ))}
            {arcs.map((a) => (
              <path
                key={a.id}
                d={`M ${a.x1} ${a.y1} A 50 50 0 0 1 ${a.x2} ${a.y2}`}
                fill="none"
                stroke="#a78bfa"
                strokeWidth={2}
              />
            ))}
            {points.map((pt) => {
              const coords = resolvedMap[pt.id] ?? [pt.x, pt.y];
              return (
                <circle
                  key={pt.id}
                  cx={coords[0]}
                  cy={coords[1]}
                  r={pt.fixed ? 4.5 : 5.5}
                  fill={pt.fixed ? '#10b981' : '#f59e0b'}
                  className={pt.fixed ? 'cursor-default' : 'cursor-grab'}
                  onPointerDown={(e) => {
                    if (pt.fixed) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    dragPointIdRef.current = pt.id;
                  }}
                />
              );
            })}
          </svg>
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => toggleConstraint('coincident')}
            className={`cursor-pointer rounded border px-1.5 py-0.5 text-[10px] ${
              hasCoincident ? 'border-emerald-500 bg-emerald-950/60 text-emerald-200' : borderCls
            }`}
          >
            Coincident
          </button>
          <button
            type="button"
            onClick={() => toggleConstraint('parallel')}
            className={`cursor-pointer rounded border px-1.5 py-0.5 text-[10px] ${
              hasParallel ? 'border-emerald-500 bg-emerald-950/60 text-emerald-200' : borderCls
            }`}
          >
            Parallel
          </button>
          <button
            type="button"
            onClick={() => toggleConstraint('perpendicular')}
            className={`cursor-pointer rounded border px-1.5 py-0.5 text-[10px] ${
              hasPerpendicular ? 'border-emerald-500 bg-emerald-950/60 text-emerald-200' : borderCls
            }`}
          >
            Perpendicular
          </button>
        </div>
        <p className={`mt-1 text-[10px] ${mutedCls}`}>
          Tažením oranžových bodů se vazby řeší živě · {solveResult.converged ? 'konvergoval' : 'nekonvergoval'} ({solveResult.iterations} iter.)
        </p>
      </section>

      {/* Kóta */}
      <section className={`flex items-end gap-1.5 border-b px-3 py-2 ${borderCls}`}>
        <label className="flex-1">
          <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Délka l1 (mm)</span>
          <input
            type="number"
            min={20}
            max={240}
            value={dimValue}
            onChange={(e) => setDimValue(Number(e.target.value) || 20)}
            className={`w-full rounded border px-2 py-1 font-mono text-xs ${
              isDark ? 'border-[#334054] bg-[#141922] text-slate-100' : 'border-slate-300 bg-white'
            }`}
          />
        </label>
        <button
          type="button"
          onClick={handleApplyDimension}
          className="cursor-pointer rounded bg-slate-700 px-2.5 py-1 text-[11px] text-white hover:bg-slate-600"
        >
          Použít
        </button>
      </section>

      {/* Operace po dokončení skici (CSG Boolean Join / Cut) */}
      <section className="space-y-2 px-3 py-2.5">
        {targetPartLabel && (
          <div
            className={`flex items-center justify-between rounded border px-2 py-1 text-[10px] ${
              isDark
                ? 'border-[#2c3442] bg-[#141922] text-slate-300'
                : 'border-slate-300 bg-slate-100 text-slate-700'
            }`}
          >
            <span className={mutedCls}>Cílový 3D díl:</span>
            <span className="max-w-[160px] truncate font-mono font-semibold text-[#38bdf8]">
              {targetPartLabel}
            </span>
          </div>
        )}
        <div className="grid grid-cols-2 gap-1.5">
          <select
            aria-label="Operace pro dokončení skici"
            value={operation}
            onChange={(e) => setOperation(e.target.value as SketchFinishOperation)}
            className={`rounded border px-1.5 py-1 text-[11px] ${
              isDark ? 'border-[#334054] bg-[#141922] text-slate-100' : 'border-slate-300 bg-white'
            }`}
          >
            <option value="extrude">Extrude (mm)</option>
            <option value="revolve">Revolve (°)</option>
          </select>
          <input
            type="number"
            min={1}
            max={operation === 'extrude' ? 2000 : 360}
            value={depthOrAngle}
            onChange={(e) => setDepthOrAngle(Number(e.target.value) || 1)}
            className={`rounded border px-2 py-1 font-mono text-xs ${
              isDark ? 'border-[#334054] bg-[#141922] text-slate-100' : 'border-slate-300 bg-white'
            }`}
          />
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            data-testid="sketch-csg-join-btn"
            onClick={() => setCsgOperation('join')}
            className={`cursor-pointer rounded border px-2 py-1 text-[10.5px] font-semibold transition-colors ${
              csgOperation === 'join'
                ? 'border-emerald-500 bg-emerald-950/70 text-emerald-200'
                : `${borderCls} ${cardBg} ${mutedCls}`
            }`}
          >
            Join (+ Přidat)
          </button>
          <button
            type="button"
            data-testid="sketch-csg-cut-btn"
            onClick={() => setCsgOperation('cut')}
            className={`cursor-pointer rounded border px-2 py-1 text-[10.5px] font-semibold transition-colors ${
              csgOperation === 'cut'
                ? 'border-rose-500 bg-rose-950/70 text-rose-200'
                : `${borderCls} ${cardBg} ${mutedCls}`
            }`}
          >
            Cut (− Odebrat)
          </button>
        </div>
        <button
          type="button"
          data-testid="finish-sketch-btn"
          onClick={() =>
            onFinishSketch?.({
              plane,
              operation,
              csgOperation,
              depthOrAngle,
              points,
              lines,
              constraints,
              dofStatus,
            })
          }
          className={`inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium text-white ${
            csgOperation === 'cut'
              ? 'bg-rose-600 hover:bg-rose-500'
              : 'bg-emerald-600 hover:bg-emerald-500'
          }`}
        >
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          Finish Sketch (
          {operation === 'extrude'
            ? `Extrude ${csgOperation === 'cut' ? 'Cut' : 'Join'} ${depthOrAngle} mm`
            : `Revolve ${csgOperation === 'cut' ? 'Cut' : 'Join'} ${depthOrAngle}°`}
          )
        </button>
      </section>
    </div>
  );
}
