import { useMemo, useState } from 'react';
import { AlertTriangle, Box, Download, Loader2, Triangle } from 'lucide-react';
import {
  SHAPED_FRAME_LABELS_CS,
  buildShapedFrameGeometry,
  type ShapedFrameGeometryResult,
  type ShapedFrameKind,
} from '../../extensions/manufacturing/shapedFrameGeometry';
import {
  cuttingListFromShapedArch,
  cuttingListFromShapedPolygon,
  exportShapedCuttingListToCsv,
} from '../../extensions/cam/shapedCuttingList';

export interface ShapedFrame3DBuildSummary {
  readonly memberCount: number;
  readonly approximate: boolean;
  readonly warningLabelCs: string | null;
}

export interface ShapedFrameEditorProps {
  readonly isDark: boolean;
  readonly onNotifyStatus?: (message: string) => void;
  readonly onShowIn3D?: (
    geometry: ShapedFrameGeometryResult,
    profileCode: string | null,
    visibleWidthMm: number | null,
  ) => Promise<ShapedFrame3DBuildSummary>;
}

const SHAPE_OPTIONS: readonly ShapedFrameKind[] = [
  'trapezoid',
  'gable',
  'regular_polygon',
  'segment_arch',
  'semicircle',
  'circle',
];

function downloadCsv(filename: string, content: string): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Editor atypického okna/dveří nad `shapedFrameGeometry.ts`.
 * - Výchozí hodnoty `profileVisibleWidthMm` a `minBendRadiusMm` jsou striktně `null`.
 * - Zobrazuje 2D SVG náhled vnějšího i vnitřního obrysu, tabulku prutů a varování `W_BEND_RADIUS_UNKNOWN`.
 * - Výstup přes `cuttingListFromShapedPolygon` / `cuttingListFromShapedArch` + export CSV.
 */
export function ShapedFrameEditor({
  isDark,
  onNotifyStatus,
  onShowIn3D,
}: ShapedFrameEditorProps) {
  const [shape, setShape] = useState<ShapedFrameKind>('trapezoid');
  const [widthMm, setWidthMm] = useState(1400);
  const [heightMm, setHeightMm] = useState(1200);
  const [leftHeightMm, setLeftHeightMm] = useState(800);
  const [springHeightMm, setSpringHeightMm] = useState(750);
  const [sides, setSides] = useState(6);
  const [profileCode, setProfileCode] = useState<string>('');
  const [visibleWidthMm, setVisibleWidthMm] = useState<number | null>(null);
  const [minBendRadiusMm, setMinBendRadiusMm] = useState<number | null>(null);
  const [isBuilding3D, setIsBuilding3D] = useState(false);
  const [build3DError, setBuild3DError] = useState<string | null>(null);
  const [last3DSummary, setLast3DSummary] = useState<ShapedFrame3DBuildSummary | null>(null);

  const geometry = useMemo(
    () =>
      buildShapedFrameGeometry({
        shape,
        widthMm,
        heightMm,
        leftHeightMm,
        springHeightMm,
        sides,
        profileVisibleWidthMm: visibleWidthMm,
        minBendRadiusMm,
      }),
    [heightMm, leftHeightMm, minBendRadiusMm, shape, sides, springHeightMm, visibleWidthMm, widthMm],
  );

  const cuttingList = useMemo(
    () =>
      geometry.isArchShape
        ? cuttingListFromShapedArch(geometry, { profileCode: profileCode.trim() || null })
        : cuttingListFromShapedPolygon(geometry, { profileCode: profileCode.trim() || null }),
    [geometry, profileCode],
  );

  const pad = Math.max(geometry.boundingBox.width, geometry.boundingBox.height) * 0.08;
  const vbX = geometry.boundingBox.minX - pad;
  const vbY = geometry.boundingBox.minY - pad;
  const vbW = Math.max(100, geometry.boundingBox.width + pad * 2);
  const vbH = Math.max(100, geometry.boundingBox.height + pad * 2);

  const borderCls = isDark ? 'border-[#2c3442]' : 'border-slate-300';
  const mutedCls = isDark ? 'text-slate-400' : 'text-slate-600';
  const cardBg = isDark ? 'bg-[#161c26]' : 'bg-slate-50';
  const inputCls = `w-full rounded border px-2 py-1 text-xs font-mono tabular-nums focus:outline-none focus:ring-1 focus:ring-blue-500 ${
    isDark
      ? 'border-[#334054] bg-[#141922] text-slate-100'
      : 'border-slate-300 bg-white text-slate-900'
  }`;

  return (
    <div data-testid="shaped-frame-editor" className="flex h-full min-h-0 flex-col overflow-y-auto text-xs">
      <div className={`flex items-center gap-2 border-b px-3 py-2 ${borderCls}`}>
        <Triangle className="h-4 w-4 text-blue-400" aria-hidden="true" />
        <span className="font-semibold">Atypické okno / dveře</span>
      </div>

      {/* Výběr tvaru a parametry */}
      <section className={`space-y-2 border-b px-3 py-2.5 ${borderCls}`}>
        <label className="block">
          <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Tvar rámu</span>
          <select
            data-testid="shaped-shape-select"
            value={shape}
            onChange={(e) => setShape(e.target.value as ShapedFrameKind)}
            className={`${inputCls} font-sans`}
          >
            {SHAPE_OPTIONS.map((k) => (
              <option key={k} value={k}>
                {SHAPED_FRAME_LABELS_CS[k]}
              </option>
            ))}
          </select>
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>
              {shape === 'circle' ? 'Průměr (mm)' : 'Šířka (mm)'}
            </span>
            <input
              type="number"
              min={150}
              value={widthMm}
              onChange={(e) => setWidthMm(Number(e.target.value) || 150)}
              className={inputCls}
            />
          </label>
          {shape !== 'circle' && shape !== 'semicircle' && (
            <label className="block">
              <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Výška (mm)</span>
              <input
                type="number"
                min={150}
                value={heightMm}
                onChange={(e) => setHeightMm(Number(e.target.value) || 150)}
                className={inputCls}
              />
            </label>
          )}
          {shape === 'trapezoid' && (
            <label className="block">
              <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Levá výška (mm)</span>
              <input
                type="number"
                min={50}
                value={leftHeightMm}
                onChange={(e) => setLeftHeightMm(Number(e.target.value) || 50)}
                className={inputCls}
              />
            </label>
          )}
          {(shape === 'gable' || shape === 'segment_arch') && (
            <label className="block">
              <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Výška náběhu (mm)</span>
              <input
                type="number"
                min={50}
                value={springHeightMm}
                onChange={(e) => setSpringHeightMm(Number(e.target.value) || 50)}
                className={inputCls}
              />
            </label>
          )}
          {shape === 'regular_polygon' && (
            <label className="block">
              <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Počet stran (n)</span>
              <input
                type="number"
                min={3}
                max={12}
                value={sides}
                onChange={(e) => setSides(Number(e.target.value) || 6)}
                className={inputCls}
              />
            </label>
          )}
        </div>

        {/* Katalogové vstupy (výchozí null) */}
        <div className="space-y-1.5 pt-1">
          <label className="block">
            <span className="mb-0.5 flex items-center justify-between text-[10px]">
              <span className={mutedCls}>Kód profilu</span>
              {!profileCode.trim() && (
                <span className="rounded bg-amber-950/70 px-1 py-0.5 text-[9px] text-amber-300">
                  doplnit z katalogu
                </span>
              )}
            </span>
            <input
              type="text"
              placeholder="null — doplnit z katalogu"
              value={profileCode}
              onChange={(e) => setProfileCode(e.target.value)}
              className={`${inputCls} font-sans`}
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Viditelná šířka (mm)</span>
              <input
                type="number"
                min={1}
                placeholder="null"
                data-testid="shaped-visible-width-input"
                value={visibleWidthMm ?? ''}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  setVisibleWidthMm(raw === '' ? null : Number(raw));
                }}
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Min. poloměr ohybu (mm)</span>
              <input
                type="number"
                min={1}
                placeholder="null"
                data-testid="shaped-bend-radius-input"
                value={minBendRadiusMm ?? ''}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  setMinBendRadiusMm(raw === '' ? null : Number(raw));
                }}
                className={inputCls}
              />
            </label>
          </div>
        </div>
      </section>

      {/* Varování */}
      {geometry.warnings.length > 0 && (
        <section className={`space-y-1 border-b px-3 py-2 ${borderCls}`}>
          {geometry.warnings.map((w, idx) => (
            <div
              key={`${w.code}-${idx}`}
              data-testid={`shaped-warning-${w.code}`}
              className={`flex items-start gap-1.5 rounded border px-2 py-1 text-[10px] ${
                w.severity === 'error'
                  ? 'border-rose-700/60 bg-rose-950/40 text-rose-300'
                  : 'border-amber-700/60 bg-amber-950/40 text-amber-300'
              }`}
            >
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
              <span>
                <strong>{w.code}:</strong> {w.messageCs}
              </span>
            </div>
          ))}
        </section>
      )}

      {/* 2D SVG náhled */}
      <section className={`border-b px-3 py-2.5 ${borderCls}`}>
        <div className="mb-1 flex items-center justify-between text-[10px]">
          <span className="font-semibold">2D náhled obrysů</span>
          <span className={mutedCls}>
            {geometry.innerSvgPath ? 'Vnější + vnitřní' : 'Pouze vnější obrys'}
          </span>
        </div>
        <div className={`rounded border p-2 ${borderCls} ${cardBg}`}>
          <svg
            data-testid="shaped-svg-preview"
            viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
            className="h-44 w-full"
            style={{ transform: 'scaleY(-1)' }}
          >
            <path
              d={geometry.outerSvgPath}
              fill="rgba(59, 130, 246, 0.16)"
              stroke="#60a5fa"
              strokeWidth={Math.max(4, vbW * 0.012)}
            />
            {geometry.innerSvgPath && (
              <path
                d={geometry.innerSvgPath}
                fill={isDark ? '#141922' : '#ffffff'}
                stroke="#f59e0b"
                strokeWidth={Math.max(3, vbW * 0.008)}
                strokeDasharray={`${vbW * 0.02} ${vbW * 0.012}`}
              />
            )}
          </svg>
        </div>
      </section>

      {/* Tabulka prutů */}
      <section className={`space-y-1.5 border-b px-3 py-2.5 ${borderCls}`}>
        <div className="flex items-center justify-between">
          <span className="font-semibold">Tabulka prutů</span>
          <span className={`font-mono text-[10px] tabular-nums ${mutedCls}`}>
            {geometry.segments.length} členů
          </span>
        </div>
        <div className={`overflow-x-auto rounded border ${borderCls}`}>
          <table className="w-full text-left text-[10px]">
            <thead className={cardBg}>
              <tr className={`border-b ${borderCls}`}>
                <th className="px-2 py-1">Prut</th>
                <th className="px-2 py-1 text-right">Délka</th>
                <th className="px-2 py-1 text-right">Úhly řezu</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${borderCls}`}>
              {geometry.segments.map((seg) => (
                <tr key={seg.id}>
                  <td className="px-2 py-1">
                    {seg.labelCs}
                    {seg.radiusMm != null && (
                      <span className={`block font-mono ${mutedCls}`}>R={seg.radiusMm} mm</span>
                    )}
                  </td>
                  <td className="px-2 py-1 text-right font-mono tabular-nums">{seg.lengthMm} mm</td>
                  <td className="px-2 py-1 text-right font-mono tabular-nums">
                    {seg.startCutAngleDeg}° / {seg.endCutAngleDeg}°
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Náhled ve 3D a Export CSV */}
      <section className="space-y-2 px-3 py-2.5">
        <div
          data-testid="shaped-fallback-banner"
          className="flex items-start gap-1.5 rounded border border-amber-600/70 bg-amber-950/50 px-2 py-1.5 text-[10px] font-semibold text-amber-300"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>NÁHRADNÍ PRŮŘEZ, NEJDE O SKUTEČNÝ TVAR PROFILU</span>
        </div>

        {onShowIn3D && (
          <button
            type="button"
            disabled={isBuilding3D}
            data-testid="shaped-show-3d-btn"
            onClick={async () => {
              setBuild3DError(null);
              setIsBuilding3D(true);
              try {
                const summary = await onShowIn3D(
                  geometry,
                  profileCode.trim() || null,
                  visibleWidthMm,
                );
                setLast3DSummary(summary);
              } catch (err) {
                const msg = err instanceof Error ? err.message : 'Chyba při stavbě 3D modelu.';
                setBuild3DError(msg);
                onNotifyStatus?.(msg);
              } finally {
                setIsBuilding3D(false);
              }
            }}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isBuilding3D ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Box className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isBuilding3D ? 'Počítám 3D OpenCascade…' : 'Zobrazit ve 3D (OpenCascade)'}
          </button>
        )}

        {build3DError && (
          <p className="rounded border border-rose-700/60 bg-rose-950/40 px-2 py-1 text-[10px] text-rose-300">
            {build3DError}
          </p>
        )}

        {last3DSummary && (
          <div className={`rounded border px-2 py-1 font-mono text-[10px] ${borderCls} ${cardBg}`}>
            Vykresleno prutů ve 3D: {last3DSummary.memberCount}
            {last3DSummary.warningLabelCs && (
              <span className="mt-0.5 block font-sans font-semibold text-amber-300">
                {last3DSummary.warningLabelCs}
              </span>
            )}
          </div>
        )}

        <button
          type="button"
          data-testid="shaped-export-csv"
          onClick={() => {
            downloadCsv(
              `atyp-${shape}-rezny-list.csv`,
              exportShapedCuttingListToCsv(cuttingList),
            );
            onNotifyStatus?.(`Exportován řezný list atypu (${SHAPED_FRAME_LABELS_CS[shape]}).`);
          }}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Export řezného listu (CSV)
        </button>
      </section>
    </div>
  );
}
