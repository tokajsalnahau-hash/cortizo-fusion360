import { useEffect, useRef } from 'react';
import {
  AlertTriangle,
  Compass,
  Copy,
  Cpu,
  Download,
  Eye,
  EyeOff,
  Magnet,
  Pentagon,
  Pin,
  Play,
  Ruler,
  ShieldCheck,
  Sliders,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import type { MultiAxisCollisionReport } from '../../extensions/manufacturing/multiAxisDigitalTwinGuard';
import {
  measureAngleDeg,
  measureDeltasMm,
  measureDistanceMm,
  measurePolygonAreaMm2,
  type MeasureSnapKind,
  type Vec3Mm,
} from '../../render/measureTools';
import type { ProjectedScreenPoint } from '../../render/types';
import type { PinnedMeasurementRecord } from '../featureTimelineStore';
import type { ContextMenuCategory, ResolvedViewportContextMenu } from '../viewportContextMenu';
import type { ViewportPickedProfileInspection } from '../viewportEventCoordinator';

export interface MeasureHistoryEntry {
  readonly id: string;
  readonly kind: 'distance' | 'angle' | 'area';
  readonly valueLabel: string;
  readonly detailLabel: string;
}

export interface MeasureScreenLabels {
  readonly pointA: ProjectedScreenPoint | null;
  readonly pointB: ProjectedScreenPoint | null;
  readonly pointC: ProjectedScreenPoint | null;
  readonly valueAnchor: ProjectedScreenPoint | null;
}

export interface PinnedScreenLabel {
  readonly id: string;
  readonly kind: 'distance' | 'angle' | 'area';
  readonly label: string;
  readonly pos: ProjectedScreenPoint;
}

export interface ViewportContextMenuOverlayProps {
  readonly isOpen: boolean;
  readonly isDark: boolean;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly menu: ResolvedViewportContextMenu;
  readonly onSelectAction: (actionId: string) => void;
  readonly onClose: () => void;
  readonly collisionReport: MultiAxisCollisionReport | null;
  readonly onDismissReport: () => void;
  readonly profileInspection?: ViewportPickedProfileInspection | null;
  readonly onDismissInspection?: () => void;
  readonly measureModeActive?: boolean;
  readonly measureToolKind?: 'distance' | 'angle' | 'area';
  readonly measurePointA?: Vec3Mm | null;
  readonly measurePointB?: Vec3Mm | null;
  readonly measurePointC?: Vec3Mm | null;
  readonly measureAreaPoints?: readonly Vec3Mm[];
  readonly measureSnapEnabled?: boolean;
  readonly measureHoverSnapKind?: MeasureSnapKind | null;
  readonly measureScreenLabels?: MeasureScreenLabels | null;
  readonly pinnedScreenLabels?: readonly PinnedScreenLabel[];
  readonly pinnedMeasurements?: readonly PinnedMeasurementRecord[];
  readonly measureHistory?: readonly MeasureHistoryEntry[];
  readonly onChangeMeasureToolKind?: (kind: 'distance' | 'angle' | 'area') => void;
  readonly onToggleMeasureSnap?: () => void;
  readonly onCopyMeasurement?: (text: string) => void;
  readonly onFinishAreaMeasurement?: () => void;
  readonly onPinCurrentMeasurement?: () => void;
  readonly onTogglePinVisibility?: (id: string) => void;
  readonly onDeletePin?: (id: string) => void;
  readonly onClearAllPins?: () => void;
  readonly onExportPins?: () => void;
  readonly onImportPins?: (jsonText: string) => void;
  readonly onClearMeasurement?: () => void;
  readonly onExitMeasureMode?: () => void;
}

function renderCategoryIcon(category: ContextMenuCategory) {
  switch (category) {
    case 'parametric':
      return <Sliders className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />;
    case 'cam':
      return <Wrench className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />;
    case 'collision':
      return <ShieldCheck className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />;
    case 'simulation':
      return <Cpu className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />;
    case 'measure':
      return <Ruler className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />;
    case 'view':
    default:
      return <Play className="h-3 w-3 opacity-70" aria-hidden="true" />;
  }
}

/**
 * Fusion-style plovoucí kontextová nabídka vázaná na pravé tlačítko myši
 * uvnitř 3D viewportu + přehledný kompaktní report multi-osé kontroly kolizí.
 */
export function ViewportContextMenuOverlay({
  isOpen,
  isDark,
  anchorX,
  anchorY,
  menu,
  onSelectAction,
  onClose,
  collisionReport,
  onDismissReport,
  profileInspection = null,
  onDismissInspection,
  measureModeActive = false,
  measureToolKind = 'distance',
  measurePointA = null,
  measurePointB = null,
  measurePointC = null,
  measureAreaPoints = [],
  measureSnapEnabled = true,
  measureHoverSnapKind = null,
  measureScreenLabels = null,
  pinnedScreenLabels = [],
  pinnedMeasurements = [],
  measureHistory = [],
  onChangeMeasureToolKind,
  onToggleMeasureSnap,
  onCopyMeasurement,
  onFinishAreaMeasurement,
  onPinCurrentMeasurement,
  onTogglePinVisibility,
  onDeletePin,
  onClearAllPins,
  onExportPins,
  onImportPins,
  onClearMeasurement,
  onExitMeasureMode,
}: ViewportContextMenuOverlayProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const pinFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (evt: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(evt.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (evt: KeyboardEvent) => {
      if (evt.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  const panelSurface = isDark
    ? 'border-[#334054] bg-[#1a202b]/95 text-slate-100'
    : 'border-slate-300 bg-white/95 text-slate-900';
  const dividerCls = isDark ? 'border-[#2c3442]' : 'border-slate-200';
  const mutedCls = isDark ? 'text-slate-400' : 'text-slate-500';

  return (
    <>
      {isOpen && (
        <div
          ref={menuRef}
          role="menu"
          data-testid="viewport-context-menu"
          aria-label="Kontextová nabídka viewportu"
          style={{
            left: `${Math.max(12, anchorX)}px`,
            top: `${Math.max(12, anchorY)}px`,
          }}
          className={`absolute z-40 w-72 rounded-md border shadow-xl backdrop-blur-sm ${panelSurface}`}
        >
          <div className={`border-b px-3 py-2 ${dividerCls}`}>
            <p className="truncate text-xs font-semibold">{menu.headerTitle}</p>
            <p className={`truncate text-[10px] font-mono tabular-nums ${mutedCls}`}>
              {menu.subtitle}
            </p>
          </div>

          <div className="max-h-[62vh] overflow-y-auto py-1">
            {menu.groups.map((group, idx) => (
              <div
                key={group.id}
                className={idx > 0 ? `mt-1 border-t pt-1 ${dividerCls}` : ''}
              >
                <p className={`px-3 py-0.5 text-[10px] font-medium ${mutedCls}`}>
                  {group.title}
                </p>
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    disabled={item.disabled}
                    data-testid={`ctx-action-${item.id}`}
                    onClick={() => {
                      onSelectAction(item.id);
                      onClose();
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-1.5 text-left text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                      isDark ? 'hover:bg-blue-600/30' : 'hover:bg-blue-50'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {renderCategoryIcon(item.category)}
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.shortcutHint && (
                      <span className={`shrink-0 font-mono text-[10px] ${mutedCls}`}>
                        {item.shortcutHint}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {collisionReport && (
        <div
          data-testid="collision-guard-banner"
          className={`absolute top-12 left-3 z-30 w-80 rounded-md border p-2.5 text-xs shadow-lg backdrop-blur-sm ${panelSurface}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold">
              {collisionReport.safeToRun ? (
                <ShieldCheck className="h-4 w-4 text-emerald-500" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-amber-500" aria-hidden="true" />
              )}
              <span>
                {collisionReport.safeToRun
                  ? 'Digitální dvojče: bez kolizí'
                  : 'Varování digitálního dvojčete'}
              </span>
            </div>
            <button
              type="button"
              onClick={onDismissReport}
              aria-label="Zavřít hlášení kolizí"
              className={`cursor-pointer rounded px-1.5 py-0.5 text-[10px] ${
                isDark ? 'hover:bg-slate-700' : 'hover:bg-slate-200'
              }`}
            >
              Zavřít
            </button>
          </div>
          <p className={`mt-1 text-[11px] leading-snug ${mutedCls}`}>
            {collisionReport.summary_cs}
          </p>
          <p className={`mt-1 font-mono text-[10px] tabular-nums ${mutedCls}`}>
            Kroků: {collisionReport.checkedSteps} · Podvzorků: {collisionReport.checkedSubSamples} · Min. vůle:{' '}
            {collisionReport.minObservedClearanceMm} mm
          </p>
          {collisionReport.hazards.length > 0 && (
            <ul className="mt-1.5 max-h-28 space-y-1 overflow-y-auto border-t pt-1.5 text-[10px] leading-snug border-slate-500/30">
              {collisionReport.hazards.slice(0, 4).map((h) => (
                <li
                  key={h.id}
                  className={
                    h.severity === 'error'
                      ? isDark
                        ? 'text-rose-300'
                        : 'text-rose-700'
                      : isDark
                        ? 'text-amber-300'
                        : 'text-amber-800'
                  }
                >
                  • {h.message_cs}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {profileInspection && (
        <div
          data-testid="profile-integrity-hud"
          className={`absolute right-3 bottom-14 z-30 w-80 rounded-md border p-2.5 text-xs shadow-lg backdrop-blur-sm ${panelSurface}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold">
              <Cpu className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <span className="truncate">
                Inspekce {profileInspection.partName} ({profileInspection.profileCode})
              </span>
            </div>
            {onDismissInspection && (
              <button
                type="button"
                onClick={onDismissInspection}
                aria-label="Zavřít inspekci profilu"
                className={`cursor-pointer rounded px-1.5 py-0.5 text-[10px] ${
                  isDark ? 'hover:bg-slate-700' : 'hover:bg-slate-200'
                }`}
              >
                Zavřít
              </button>
            )}
          </div>
          <div className={`mt-1.5 grid grid-cols-2 gap-x-2 gap-y-1 font-mono text-[10px] tabular-nums ${mutedCls}`}>
            <span>von Mises: {profileInspection.vonMisesStressMPa} MPa</span>
            <span>Mez kluzu: {profileInspection.yieldStrengthMPa} MPa</span>
            <span>Dilatace ΔL: {profileInspection.thermalExpansionMm} mm</span>
            <span>Bezpečnost SF: {profileInspection.safetyFactor}×</span>
          </div>
          <p className={`mt-1 truncate font-mono text-[10px] ${mutedCls}`}>
            Bod [{profileInspection.worldPointMm.join(', ')}] · rev #{profileInspection.revisionHash}
          </p>
        </div>
      )}

      {/* Trvalé 3D štítky připnutých měření */}
      {pinnedScreenLabels.length > 0 && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          {pinnedScreenLabels.map((pin) =>
            pin.pos.visible ? (
              <div
                key={pin.id}
                data-testid={`pinned-measure-badge-${pin.id}`}
                style={{ left: `${pin.pos.x}px`, top: `${pin.pos.y}px` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold shadow ${
                  pin.kind === 'angle'
                    ? 'border-amber-400/70 bg-slate-950/85 text-amber-300'
                    : pin.kind === 'area'
                      ? 'border-emerald-400/70 bg-slate-950/85 text-emerald-300'
                      : 'border-cyan-400/70 bg-slate-950/85 text-cyan-300'
                }`}
              >
                {pin.label}
              </div>
            ) : null,
          )}
        </div>
      )}

      {/* 3D-projekční plovoucí štítky přímo nad modelem */}
      {measureScreenLabels && (measurePointA || measurePointB || measurePointC || measureAreaPoints.length > 0) && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
        >
          {measurePointA && measureScreenLabels.pointA?.visible && (
            <div
              style={{
                left: `${measureScreenLabels.pointA.x}px`,
                top: `${measureScreenLabels.pointA.y - 18}px`,
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded bg-cyan-600/95 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white shadow"
            >
              A
            </div>
          )}
          {measurePointB && measureScreenLabels.pointB?.visible && (
            <div
              style={{
                left: `${measureScreenLabels.pointB.x}px`,
                top: `${measureScreenLabels.pointB.y - 18}px`,
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded bg-amber-500/95 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-950 shadow"
            >
              {measureToolKind === 'angle' ? 'B (vrchol)' : 'B'}
            </div>
          )}
          {measurePointC && measureScreenLabels.pointC?.visible && (
            <div
              style={{
                left: `${measureScreenLabels.pointC.x}px`,
                top: `${measureScreenLabels.pointC.y - 18}px`,
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded bg-emerald-500/95 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-950 shadow"
            >
              C
            </div>
          )}
          {measureScreenLabels.valueAnchor?.visible &&
            measureToolKind === 'distance' &&
            measurePointA &&
            measurePointB && (
              <div
                data-testid="viewport-measure-3d-badge"
                style={{
                  left: `${measureScreenLabels.valueAnchor.x}px`,
                  top: `${measureScreenLabels.valueAnchor.y}px`,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 rounded border border-cyan-400/80 bg-slate-950/90 px-2 py-0.5 font-mono text-[11px] font-semibold text-cyan-300 shadow-lg"
              >
                {measureDistanceMm(measurePointA, measurePointB).formattedCs}
              </div>
            )}
          {measureScreenLabels.valueAnchor?.visible &&
            measureToolKind === 'angle' &&
            measurePointA &&
            measurePointB &&
            measurePointC && (
              <div
                data-testid="viewport-measure-3d-badge"
                style={{
                  left: `${measureScreenLabels.valueAnchor.x}px`,
                  top: `${measureScreenLabels.valueAnchor.y}px`,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 rounded border border-amber-400/80 bg-slate-950/90 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-300 shadow-lg"
              >
                {measureAngleDeg(measurePointA, measurePointB, measurePointC).formattedCs}
              </div>
            )}
          {measureScreenLabels.valueAnchor?.visible &&
            measureToolKind === 'area' &&
            measureAreaPoints.length >= 3 && (
              <div
                data-testid="viewport-measure-3d-badge"
                style={{
                  left: `${measureScreenLabels.valueAnchor.x}px`,
                  top: `${measureScreenLabels.valueAnchor.y}px`,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 rounded border border-emerald-400/80 bg-slate-950/90 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300 shadow-lg"
              >
                {measurePolygonAreaMm2(measureAreaPoints).formattedCs}
              </div>
            )}
        </div>
      )}

      {(measureModeActive || measurePointA || measureAreaPoints.length > 0 || pinnedMeasurements.length > 0) && (() => {
        const snapLabels: Record<MeasureSnapKind, string> = {
          vertex: 'vrchol',
          midpoint: 'střed hrany',
          edge: 'hrana',
          face: 'plocha',
        };
        const isDistReady = measureToolKind === 'distance' && measurePointA && measurePointB;
        const isAngleReady =
          measureToolKind === 'angle' && measurePointA && measurePointB && measurePointC;
        const isAreaReady = measureToolKind === 'area' && measureAreaPoints.length >= 3;
        const distDeltas = isDistReady ? measureDeltasMm(measurePointA, measurePointB) : null;
        const angleRes = isAngleReady
          ? measureAngleDeg(measurePointA, measurePointB, measurePointC)
          : null;
        const areaRes = isAreaReady ? measurePolygonAreaMm2(measureAreaPoints) : null;
        const areaPerimeterMm = isAreaReady
          ? measureAreaPoints.reduce((acc, pt, idx) => {
              const next = measureAreaPoints[(idx + 1) % measureAreaPoints.length]!;
              return acc + measureDistanceMm(pt, next).value;
            }, 0)
          : 0;
        const legAB =
          measurePointA && measurePointB ? measureDistanceMm(measurePointA, measurePointB) : null;
        const legBC =
          measurePointB && measurePointC ? measureDistanceMm(measurePointB, measurePointC) : null;
        const copyText = distDeltas
          ? `${distDeltas.total.toFixed(2)} mm (ΔX ${distDeltas.dx.toFixed(2)}, ΔY ${distDeltas.dy.toFixed(2)}, ΔZ ${distDeltas.dz.toFixed(2)})`
          : angleRes
            ? `${angleRes.value.toFixed(2)}° (doplněk ${(180 - angleRes.value).toFixed(2)}°)`
            : areaRes
              ? `${areaRes.formattedCs} (obvod ${areaPerimeterMm.toFixed(1)} mm, ${measureAreaPoints.length} bodů)`
              : null;

        return (
          <div
            data-testid="viewport-measurement-hud"
            className={`absolute top-3 left-1/2 z-30 w-[360px] max-w-[94vw] -translate-x-1/2 rounded-md border p-2.5 text-xs shadow-xl ${panelSurface}`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold text-cyan-400">
                {measureToolKind === 'angle' ? (
                  <Compass className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                ) : measureToolKind === 'area' ? (
                  <Pentagon className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Ruler className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {measureToolKind === 'angle'
                    ? 'Měření úhlu'
                    : measureToolKind === 'area'
                      ? 'Měření plochy'
                      : 'Měření vzdálenosti'}
                </span>
              </div>
              <div className="flex items-center gap-1">
                {onToggleMeasureSnap && (
                  <button
                    type="button"
                    data-testid="measure-snap-toggle"
                    onClick={onToggleMeasureSnap}
                    title="Přichytávat na vrcholy a středy hran"
                    className={`inline-flex cursor-pointer items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      measureSnapEnabled
                        ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/50'
                        : isDark
                          ? 'text-slate-400 hover:bg-slate-700'
                          : 'text-slate-500 hover:bg-slate-200'
                    }`}
                  >
                    <Magnet className="h-2.5 w-2.5" aria-hidden="true" />
                    Snap
                  </button>
                )}
                {(measurePointA || measureAreaPoints.length > 0) && onClearMeasurement && (
                  <button
                    type="button"
                    data-testid="measure-clear-btn"
                    onClick={onClearMeasurement}
                    className={`cursor-pointer rounded px-1.5 py-0.5 text-[10px] ${
                      isDark ? 'hover:bg-slate-700' : 'hover:bg-slate-200'
                    }`}
                  >
                    Vymazat
                  </button>
                )}
                {measureModeActive && onExitMeasureMode && (
                  <button
                    type="button"
                    data-testid="measure-done-btn"
                    onClick={onExitMeasureMode}
                    className="cursor-pointer rounded bg-cyan-600 px-1.5 py-0.5 text-[10px] font-medium text-white hover:bg-cyan-500"
                  >
                    Hotovo
                  </button>
                )}
              </div>
            </div>

            {onChangeMeasureToolKind && (
              <div className="mt-2 grid grid-cols-3 gap-1">
                <button
                  type="button"
                  data-testid="measure-mode-distance"
                  onClick={() => onChangeMeasureToolKind('distance')}
                  className={`inline-flex cursor-pointer items-center justify-center gap-1 rounded border py-1 text-[10px] font-medium transition-colors ${
                    measureToolKind === 'distance'
                      ? 'border-cyan-500 bg-cyan-950/60 text-cyan-200'
                      : isDark
                        ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                        : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Ruler className="h-3 w-3" aria-hidden="true" />
                  Vzdálenost
                </button>
                <button
                  type="button"
                  data-testid="measure-mode-angle"
                  onClick={() => onChangeMeasureToolKind('angle')}
                  className={`inline-flex cursor-pointer items-center justify-center gap-1 rounded border py-1 text-[10px] font-medium transition-colors ${
                    measureToolKind === 'angle'
                      ? 'border-amber-500 bg-amber-950/60 text-amber-200'
                      : isDark
                        ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                        : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Compass className="h-3 w-3" aria-hidden="true" />
                  Úhel
                </button>
                <button
                  type="button"
                  data-testid="measure-mode-area"
                  onClick={() => onChangeMeasureToolKind('area')}
                  className={`inline-flex cursor-pointer items-center justify-center gap-1 rounded border py-1 text-[10px] font-medium transition-colors ${
                    measureToolKind === 'area'
                      ? 'border-emerald-500 bg-emerald-950/60 text-emerald-200'
                      : isDark
                        ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                        : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Pentagon className="h-3 w-3" aria-hidden="true" />
                  Plocha
                </button>
              </div>
            )}

            {/* Pokyny podle kroku výběru */}
            {measureModeActive && measureToolKind !== 'area' && !measurePointA && (
              <p className={`mt-1.5 text-[11px] ${mutedCls}`}>
                Klikněte na první bod (A) na 3D geometrii nebo hraně.
              </p>
            )}
            {measureToolKind !== 'area' && measurePointA && !measurePointB && (
              <p className={`mt-1.5 font-mono text-[10px] ${mutedCls}`}>
                A [{measurePointA.map((v) => Math.round(v)).join(', ')}] mm → klikněte na{' '}
                {measureToolKind === 'angle' ? 'vrchol úhlu (B).' : 'druhý bod (B).'}
              </p>
            )}
            {measureToolKind === 'angle' && measurePointA && measurePointB && !measurePointC && (
              <p className={`mt-1.5 font-mono text-[10px] ${mutedCls}`}>
                Vrchol B [{measurePointB.map((v) => Math.round(v)).join(', ')}] mm → klikněte na bod C.
              </p>
            )}
            {measureToolKind === 'area' && (
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px]">
                <span className={mutedCls}>
                  {measureAreaPoints.length < 3
                    ? `Vybráno ${measureAreaPoints.length} bodů — vyberte alespoň 3 body pro plochu.`
                    : `Polygon: ${measureAreaPoints.length} bodů.`}
                </span>
                {measureModeActive && measureAreaPoints.length >= 3 && onFinishAreaMeasurement && (
                  <button
                    type="button"
                    data-testid="measure-finish-area-btn"
                    onClick={onFinishAreaMeasurement}
                    className="cursor-pointer rounded bg-emerald-600 px-1.5 py-0.5 font-medium text-white hover:bg-emerald-500"
                  >
                    Dokončit plochu
                  </button>
                )}
              </div>
            )}

            {measureModeActive && measureHoverSnapKind && (
              <div className="mt-1 flex items-center gap-1 text-[10px] text-amber-300">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400" />
                Přichyceno na: {snapLabels[measureHoverSnapKind]}
              </div>
            )}

            {/* Výsledek měření vzdálenosti */}
            {distDeltas && (
              <div
                data-testid="measure-distance-result"
                className="mt-2 space-y-1 rounded border border-cyan-500/30 bg-cyan-950/25 p-2 font-mono text-[10px] tabular-nums"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-sm font-semibold text-cyan-300">
                    {distDeltas.total.toFixed(2)} mm
                  </span>
                  <div className="flex items-center gap-1">
                    {onPinCurrentMeasurement && (
                      <button
                        type="button"
                        data-testid="measure-pin-btn"
                        onClick={onPinCurrentMeasurement}
                        title="Připnout měření do 3D projektu"
                        className="inline-flex cursor-pointer items-center gap-0.5 rounded bg-cyan-700/70 px-1.5 py-0.5 text-[10px] font-medium text-white hover:bg-cyan-600"
                      >
                        <Pin className="h-2.5 w-2.5" aria-hidden="true" />
                        Připnout
                      </button>
                    )}
                    {copyText && onCopyMeasurement && (
                      <button
                        type="button"
                        onClick={() => onCopyMeasurement(copyText)}
                        title="Kopírovat měření"
                        className="inline-flex cursor-pointer items-center gap-0.5 rounded px-1 py-0.5 text-[10px] text-slate-300 hover:bg-slate-700"
                      >
                        <Copy className="h-2.5 w-2.5" aria-hidden="true" />
                        Kopírovat
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex justify-between">
                  <span className="text-rose-400">ΔX: {distDeltas.dx.toFixed(1)} mm</span>
                  <span className="text-emerald-400">ΔY: {distDeltas.dy.toFixed(1)} mm</span>
                  <span className="text-blue-400">ΔZ: {distDeltas.dz.toFixed(1)} mm</span>
                </div>
              </div>
            )}

            {/* Výsledek měření úhlu */}
            {angleRes && (
              <div
                data-testid="measure-angle-result"
                className="mt-2 space-y-1 rounded border border-amber-500/30 bg-amber-950/25 p-2 font-mono text-[10px] tabular-nums"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-sm font-semibold text-amber-300">
                    ∠ABC: {angleRes.formattedCs}
                  </span>
                  <div className="flex items-center gap-1">
                    {onPinCurrentMeasurement && (
                      <button
                        type="button"
                        data-testid="measure-pin-btn"
                        onClick={onPinCurrentMeasurement}
                        title="Připnout měření do 3D projektu"
                        className="inline-flex cursor-pointer items-center gap-0.5 rounded bg-amber-600/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-950 hover:bg-amber-500"
                      >
                        <Pin className="h-2.5 w-2.5" aria-hidden="true" />
                        Připnout
                      </button>
                    )}
                    {copyText && onCopyMeasurement && (
                      <button
                        type="button"
                        onClick={() => onCopyMeasurement(copyText)}
                        title="Kopírovat měření"
                        className="inline-flex cursor-pointer items-center gap-0.5 rounded px-1 py-0.5 text-[10px] text-slate-300 hover:bg-slate-700"
                      >
                        <Copy className="h-2.5 w-2.5" aria-hidden="true" />
                        Kopírovat
                      </button>
                    )}
                  </div>
                </div>
                <div className={`flex justify-between ${mutedCls}`}>
                  <span>Doplněk: {(180 - angleRes.value).toFixed(2)}°</span>
                  {legAB && <span>AB: {legAB.value.toFixed(1)} mm</span>}
                  {legBC && <span>BC: {legBC.value.toFixed(1)} mm</span>}
                </div>
              </div>
            )}

            {/* Výsledek měření plochy */}
            {areaRes && (
              <div
                data-testid="measure-area-result"
                className="mt-2 space-y-1 rounded border border-emerald-500/30 bg-emerald-950/25 p-2 font-mono text-[10px] tabular-nums"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-sm font-semibold text-emerald-300">
                    {areaRes.formattedCs}
                  </span>
                  <div className="flex items-center gap-1">
                    {onPinCurrentMeasurement && (
                      <button
                        type="button"
                        data-testid="measure-pin-btn"
                        onClick={onPinCurrentMeasurement}
                        title="Připnout měření do 3D projektu"
                        className="inline-flex cursor-pointer items-center gap-0.5 rounded bg-emerald-600/85 px-1.5 py-0.5 text-[10px] font-medium text-white hover:bg-emerald-500"
                      >
                        <Pin className="h-2.5 w-2.5" aria-hidden="true" />
                        Připnout
                      </button>
                    )}
                    {copyText && onCopyMeasurement && (
                      <button
                        type="button"
                        onClick={() => onCopyMeasurement(copyText)}
                        title="Kopírovat měření"
                        className="inline-flex cursor-pointer items-center gap-0.5 rounded px-1 py-0.5 text-[10px] text-slate-300 hover:bg-slate-700"
                      >
                        <Copy className="h-2.5 w-2.5" aria-hidden="true" />
                        Kopírovat
                      </button>
                    )}
                  </div>
                </div>
                <div className={`flex justify-between ${mutedCls}`}>
                  <span>Obvod: {areaPerimeterMm.toFixed(1)} mm</span>
                  <span>{(areaRes.value / 1_000_000).toFixed(4)} m²</span>
                </div>
              </div>
            )}

            {/* Připnutá měření uložená v projektu */}
            {(pinnedMeasurements.length > 0 || onExportPins || onImportPins) && (
              <div className={`mt-2 border-t pt-1.5 ${isDark ? 'border-slate-700/70' : 'border-slate-200'}`}>
                <div className="mb-1 flex items-center justify-between gap-1">
                  <span className={`text-[9px] font-semibold uppercase tracking-wide ${mutedCls}`}>
                    Připnuté značky ({pinnedMeasurements.length})
                  </span>
                  <div className="flex items-center gap-1">
                    {onImportPins && (
                      <>
                        <input
                          ref={pinFileInputRef}
                          type="file"
                          accept="application/json,.json"
                          className="hidden"
                          onChange={(evt) => {
                            const file = evt.target.files?.[0];
                            if (!file) return;
                            const reader = new FileReader();
                            reader.onload = () => {
                              if (typeof reader.result === 'string') {
                                onImportPins(reader.result);
                              }
                            };
                            reader.readAsText(file);
                            evt.target.value = '';
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => pinFileInputRef.current?.click()}
                          title="Importovat značky (JSON)"
                          className="cursor-pointer rounded p-0.5 opacity-75 hover:bg-slate-700/50 hover:opacity-100"
                        >
                          <Upload className="h-2.5 w-2.5" aria-hidden="true" />
                        </button>
                      </>
                    )}
                    {onExportPins && pinnedMeasurements.length > 0 && (
                      <button
                        type="button"
                        onClick={onExportPins}
                        title="Exportovat značky (JSON)"
                        className="cursor-pointer rounded p-0.5 opacity-75 hover:bg-slate-700/50 hover:opacity-100"
                      >
                        <Download className="h-2.5 w-2.5" aria-hidden="true" />
                      </button>
                    )}
                    {onClearAllPins && pinnedMeasurements.length > 0 && (
                      <button
                        type="button"
                        data-testid="measure-clear-pins-btn"
                        onClick={onClearAllPins}
                        title="Smazat všechny značky"
                        className="cursor-pointer rounded px-1 py-0.5 text-[9px] text-rose-400 hover:bg-rose-950/50"
                      >
                        Smazat vše
                      </button>
                    )}
                  </div>
                </div>
                {pinnedMeasurements.length > 0 && (
                  <div className="max-h-24 space-y-0.5 overflow-y-auto font-mono text-[10px] tabular-nums">
                    {pinnedMeasurements.map((pin) => (
                      <div key={pin.id} className="flex items-center justify-between gap-1.5">
                        <span
                          className={`truncate ${
                            pin.kind === 'angle'
                              ? 'text-amber-300'
                              : pin.kind === 'area'
                                ? 'text-emerald-300'
                                : 'text-cyan-300'
                          } ${pin.visible ? '' : 'opacity-40 line-through'}`}
                        >
                          {pin.label}
                        </span>
                        <span className={`min-w-0 flex-1 truncate text-[9px] ${mutedCls}`}>
                          {pin.detail}
                        </span>
                        <div className="flex shrink-0 items-center gap-0.5">
                          {onTogglePinVisibility && (
                            <button
                              type="button"
                              aria-label={pin.visible ? 'Skrýt značku' : 'Zobrazit značku'}
                              onClick={() => onTogglePinVisibility(pin.id)}
                              className="cursor-pointer rounded p-0.5 opacity-75 hover:bg-slate-700/50 hover:opacity-100"
                            >
                              {pin.visible ? (
                                <Eye className="h-2.5 w-2.5 text-emerald-400" aria-hidden="true" />
                              ) : (
                                <EyeOff className="h-2.5 w-2.5 text-slate-400" aria-hidden="true" />
                              )}
                            </button>
                          )}
                          {onDeletePin && (
                            <button
                              type="button"
                              aria-label="Smazat značku"
                              onClick={() => onDeletePin(pin.id)}
                              className="cursor-pointer rounded p-0.5 text-rose-400 opacity-75 hover:bg-rose-950/50 hover:opacity-100"
                            >
                              <Trash2 className="h-2.5 w-2.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Poslední naměřené hodnoty */}
            {measureHistory.length > 0 && (
              <div className={`mt-2 border-t pt-1.5 ${isDark ? 'border-slate-700/70' : 'border-slate-200'}`}>
                <div className={`mb-1 text-[9px] font-semibold uppercase tracking-wide ${mutedCls}`}>
                  Historie měření ({measureHistory.length})
                </div>
                <div className="max-h-20 space-y-0.5 overflow-y-auto font-mono text-[10px] tabular-nums">
                  {measureHistory.slice(0, 5).map((entry) => (
                    <div key={entry.id} className="flex items-center justify-between gap-2">
                      <span
                        className={
                          entry.kind === 'angle'
                            ? 'text-amber-300'
                            : entry.kind === 'area'
                              ? 'text-emerald-300'
                              : 'text-cyan-300'
                        }
                      >
                        {entry.valueLabel}
                      </span>
                      <span className={`truncate ${mutedCls}`}>{entry.detailLabel}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })()}
    </>
  );
}
