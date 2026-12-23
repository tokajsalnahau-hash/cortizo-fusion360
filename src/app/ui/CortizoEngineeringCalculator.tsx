import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Box,
  Calculator,
  CheckCircle2,
  Code2,
  Download,
  FileSpreadsheet,
  Grid,
  Layers,
  RefreshCw,
  Wrench,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  CORTIZO_PURPOSE_LABELS_CS,
  getCortizoSystemSpec,
  getCortizoSystemsByPurpose,
  type CortizoProfileSystemId,
  type CortizoSystemPurpose,
} from '../../data/cortizo/cortizoSystemDatabase';
import {
  solveCortizoTrigonometry,
  type CortizoOpeningKind,
  type CortizoWindowShapeKind,
} from '../../extensions/manufacturing/cortizoTrigonometricCore';
import {
  buildCortizoAutoBom,
  exportCortizoBomToCsv,
  generateFusion360CortizoScript,
  type CortizoBomCategory,
} from '../../extensions/manufacturing/cortizoAutoBomEngine';
import {
  parseCortizoPartsCsvDatabase,
  solveCortizoFacadeGrid,
  solveCortizoMultiBodyDoorOrSliding,
  type DoorOpeningConfig,
  type ExcelPartsCsvMapping,
} from '../../extensions/manufacturing/cortizoFacadeAndDoorSolver';
import {
  buildShapedFrameGeometry,
  type ShapedFrameGeometryResult,
} from '../../extensions/manufacturing/shapedFrameGeometry';

import type {
  DispatchedCommandCategory,
  SyncedModuleTarget,
} from '../cortizoCommandDispatcher';

export interface CortizoEngineeringCalculatorProps {
  readonly isDark: boolean;
  readonly syncedWidthMm?: number;
  readonly syncedHeightMm?: number;
  readonly syncedSystemCode?: string;
  readonly syncedGlazingThicknessMm?: number;
  readonly syncedWallThicknessMm?: number;
  readonly onSyncAssemblyParams?: (patch: {
    readonly widthMm?: number;
    readonly heightMm?: number;
    readonly systemCode?: string;
    readonly glazingThicknessMm?: number;
    readonly wallThicknessMm?: number;
  }) => void;
  readonly onLogDispatchedAction?: (
    commandId: string,
    labelCs: string,
    category: DispatchedCommandCategory,
    targets: readonly SyncedModuleTarget[],
    messageCs: string,
  ) => void;
  readonly onNotifyStatus?: (message: string) => void;
  readonly onShowShapedFrameIn3D?: (
    geometry: ShapedFrameGeometryResult,
    profileCode: string | null,
    visibleWidthMm: number | null,
  ) => Promise<unknown>;
}

function mapAppSystemCodeToDatabaseId(code?: string): CortizoProfileSystemId | null {
  if (!code) return null;
  const upper = code.toUpperCase();
  if (upper.includes('TP-52') || upper.includes('TP 52') || upper.includes('TP52')) return 'COR-TP-52';
  if (upper.includes('2000-ROOF') || upper.includes('ROOF') || upper.includes('STRECH')) return 'COR-2000-ROOF';
  if (upper.includes('MILLENNIUM') && upper.includes('80')) return 'MILLENNIUM-PLUS-80';
  if (upper.includes('MILLENNIUM')) return 'MILLENNIUM-PLUS-70';
  if (upper.includes('4600')) return 'COR-4600';
  if (upper.includes('VISION')) return 'COR-VISION';
  if (upper.includes('2200') || upper.includes('CORREDERA')) return 'COR-2200';
  if (upper.includes('4200')) return 'COR-4200';
  if (upper.includes('80')) return 'COR-80-IND';
  if (upper.includes('HO')) return 'COR-70-HO';
  if (upper.includes('70')) return 'COR-70-IND';
  if (upper.includes('60')) return 'COR-60';
  if (upper.includes('2000')) return 'COR-2000';
  return null;
}

type CalcModeTab = 'window_slope' | 'facade_grid' | 'door_sliding' | 'bom_python';

const CATEGORY_LABELS_CS: Readonly<Record<CortizoBomCategory, string>> = {
  profily: 'Profily',
  sklo: 'Sklo',
  rohovniky: 'Rohovníky',
  tesneni: 'Těsnění',
  kovani: 'Kování',
  spotrebni_material: 'Spotřební materiál',
};

function downloadTextFile(filename: string, content: string, mime: string): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Komplexní inženýrský kalkulátor Cortizo:
 * - Modul 1: Datový model systémů (hloubky, PTM, tloušťky skel, limity pily)
 * - Modul 2: Goniometrické výpočetní jádro (W, H, šikmina/štít, rastr, více těl posuvu/dveří)
 * - Modul 3: Automatický kusovník BOM (rohovníky, těsnění, kování, spotřební materiál + Excel CSV + Fusion Python API)
 */
export function CortizoEngineeringCalculator({
  isDark,
  syncedWidthMm,
  syncedHeightMm,
  syncedSystemCode,
  syncedGlazingThicknessMm,
  syncedWallThicknessMm,
  onSyncAssemblyParams,
  onLogDispatchedAction,
  onNotifyStatus,
  onShowShapedFrameIn3D,
}: CortizoEngineeringCalculatorProps) {
  const [subTab, setSubTab] = useState<CalcModeTab>('window_slope');
  const [purposeFilter, setPurposeFilter] = useState<'all' | CortizoSystemPurpose>('all');
  const [systemId, setSystemId] = useState<CortizoProfileSystemId>(
    () => mapAppSystemCodeToDatabaseId(syncedSystemCode) ?? 'COR-70-IND',
  );
  const [shapeKind, setShapeKind] = useState<CortizoWindowShapeKind>('trapezoid_slope');
  const [openingKind, setOpeningKind] = useState<CortizoOpeningKind>('turn_tilt');
  const [widthMm, setWidthMm] = useState(syncedWidthMm ?? 1400);
  const [heightMm, setHeightMm] = useState(syncedHeightMm ?? 1500);
  const [leftHeightMm, setLeftHeightMm] = useState(950);
  const [glassThicknessMm, setGlassThicknessMm] = useState(syncedGlazingThicknessMm ?? 44);
  const [glassUg, setGlassUg] = useState(0.6);
  const [wallThicknessMm, setWallThicknessMm] = useState(syncedWallThicknessMm ?? 2.2);
  const [sawPreset, setSawPreset] = useState<'double_45' | 'precision_42' | 'cnc_48'>('precision_42');
  const [diagramZoom, setDiagramZoom] = useState<1 | 1.5 | 2>(1);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  // Rastr fasád / střech
  const [gridCols, setGridCols] = useState(3);
  const [gridRows, setGridRows] = useState(2);
  const [roofPitchDeg, setRoofPitchDeg] = useState(15);

  // Dveře / posuvy (více těl + dynamické kování)
  const [doorConfig, setDoorConfig] = useState<DoorOpeningConfig>('door_right_inward');

  // Filtr BOM + délka tyče (6000/6500 mm) + Excel CSV + náhled Fusion Python API
  const [bomFilter, setBomFilter] = useState<'all' | CortizoBomCategory>('all');
  const [stockBarLengthMm, setStockBarLengthMm] = useState<6000 | 6500>(6000);
  const [customPartsCsv, setCustomPartsCsv] = useState('');
  const [showPythonPreview, setShowPythonPreview] = useState(false);

  // Přenos stavových změn ze zbytku aplikace (Sestava, Parametry, Křídla)
  useEffect(() => {
    if (typeof syncedWidthMm === 'number' && syncedWidthMm >= 300) {
      setWidthMm(syncedWidthMm);
    }
  }, [syncedWidthMm]);

  useEffect(() => {
    if (typeof syncedHeightMm === 'number' && syncedHeightMm >= 300) {
      setHeightMm(syncedHeightMm);
    }
  }, [syncedHeightMm]);

  useEffect(() => {
    const mapped = mapAppSystemCodeToDatabaseId(syncedSystemCode);
    if (mapped) {
      setSystemId(mapped);
    }
  }, [syncedSystemCode]);

  useEffect(() => {
    if (typeof syncedGlazingThicknessMm === 'number' && syncedGlazingThicknessMm >= 6) {
      setGlassThicknessMm(syncedGlazingThicknessMm);
    }
  }, [syncedGlazingThicknessMm]);

  useEffect(() => {
    if (typeof syncedWallThicknessMm === 'number' && syncedWallThicknessMm >= 1) {
      setWallThicknessMm(syncedWallThicknessMm);
    }
  }, [syncedWallThicknessMm]);

  const spec = useMemo(() => getCortizoSystemSpec(systemId), [systemId]);
  const sawKerfMm = sawPreset === 'double_45' ? 4.5 : sawPreset === 'cnc_48' ? 4.8 : 4.2;

  const trigResult = useMemo(
    () =>
      solveCortizoTrigonometry({
        systemId,
        shapeKind,
        openingKind,
        widthMm,
        heightMm,
        leftHeightMm,
        glassThicknessMm,
        glassUgWPerM2K: glassUg,
        wallThicknessMm,
      }),
    [
      glassThicknessMm,
      glassUg,
      heightMm,
      leftHeightMm,
      openingKind,
      shapeKind,
      systemId,
      wallThicknessMm,
      widthMm,
    ],
  );

  const bomReport = useMemo(
    () => buildCortizoAutoBom(trigResult, { stockBarLengthMm, sawKerfMm }),
    [sawKerfMm, stockBarLengthMm, trigResult],
  );

  const facadeResult = useMemo(
    () =>
      solveCortizoFacadeGrid({
        systemId,
        totalWidthMm: widthMm,
        totalHeightMm: heightMm,
        columns: gridCols,
        rows: gridRows,
        roofPitchDeg,
        mullionWidthMm: spec.frameVisibleWidthMm,
        transomWidthMm: spec.frameVisibleWidthMm,
        glassThicknessMm,
      }),
    [glassThicknessMm, gridCols, gridRows, heightMm, roofPitchDeg, spec.frameVisibleWidthMm, systemId, widthMm],
  );

  const doorResult = useMemo(
    () =>
      solveCortizoMultiBodyDoorOrSliding({
        systemId,
        config: doorConfig,
        widthMm: Math.max(900, widthMm),
        heightMm: Math.max(2050, heightMm),
        glassThicknessMm,
      }),
    [doorConfig, glassThicknessMm, heightMm, systemId, widthMm],
  );

  const reportUiAction = (
    commandId: string,
    labelCs: string,
    category: DispatchedCommandCategory,
    targets: readonly SyncedModuleTarget[],
    messageCs: string,
  ) => {
    setActionFeedback(messageCs);
    onNotifyStatus?.(messageCs);
    onLogDispatchedAction?.(commandId, labelCs, category, targets, messageCs);
  };

  const customMappings: readonly ExcelPartsCsvMapping[] = useMemo(
    () => parseCortizoPartsCsvDatabase(customPartsCsv),
    [customPartsCsv],
  );

  const borderCls = isDark ? 'border-[#2c3442]' : 'border-slate-300';
  const mutedCls = isDark ? 'text-slate-400' : 'text-slate-600';
  const cardBg = isDark ? 'bg-[#161c26]' : 'bg-slate-50';
  const inputCls = `w-full rounded border px-2 py-1 text-xs font-mono tabular-nums focus:outline-none focus:ring-1 focus:ring-blue-500 ${
    isDark
      ? 'border-[#334054] bg-[#141922] text-slate-100'
      : 'border-slate-300 bg-white text-slate-900'
  }`;

  const filteredBomLines =
    bomFilter === 'all'
      ? bomReport.lines
      : bomReport.lines.filter((l) => l.category === bomFilter);

  const pad = 40;
  const maxX = Math.max(...trigResult.outerPolygon.map((p) => p.x), 300);
  const maxY = Math.max(...trigResult.outerPolygon.map((p) => p.y), 300);

  return (
    <div
      data-testid="cortizo-engineering-calculator"
      className="flex h-full min-h-0 flex-col overflow-y-auto text-xs"
    >
      {/* Záhlaví + výběr systému (Modul 1) */}
      <div className={`border-b px-3 py-2 ${borderCls}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-semibold">
            <Calculator className="h-4 w-4 text-blue-400" aria-hidden="true" />
            <span>Inženýrský kalkulátor & BOM</span>
          </div>
          <span className="rounded bg-blue-950/60 px-1.5 py-0.5 font-mono text-[10px] text-blue-300">
            Uw = {trigResult.thermal.uwWPerM2K} W/m²K
          </span>
        </div>

        <div className="mt-2 flex flex-wrap gap-1">
          {(
            [
              ['all', 'Vše'],
              ['window', 'Okna'],
              ['door', 'Dveře'],
              ['sliding', 'Posuvy'],
              ['facade_roof', 'Fasády / Střechy'],
            ] as const
          ).map(([purposeKey, label]) => (
            <button
              key={purposeKey}
              type="button"
              data-testid={`calc-purpose-${purposeKey}`}
              onClick={() => {
                setPurposeFilter(purposeKey);
                const list = getCortizoSystemsByPurpose(purposeKey);
                if (list.length > 0 && !list.some((item) => item.id === systemId)) {
                  const first = list[0]!;
                  setSystemId(first.id);
                  setGlassThicknessMm(first.glazing.defaultGlassMm);
                  setGlassUg(first.glazing.defaultUgWPerM2K);
                  if (first.purpose === 'sliding') {
                    setDoorConfig('sliding_2_track');
                  } else if (first.purpose === 'door') {
                    setDoorConfig('door_right_inward');
                  }
                  onSyncAssemblyParams?.({
                    systemCode: first.id,
                    glazingThicknessMm: first.glazing.defaultGlassMm,
                  });
                  reportUiAction(
                    `calc-filter-${purposeKey}`,
                    `Kategorie: ${label}`,
                    'sestava',
                    ['3D geometrie', '2D náhled', 'Kusovník BOM'],
                    `Kategorie ${label}: vybrán systém ${first.name} (${first.frameDepthMm} mm).`,
                  );
                }
              }}
              className={`cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                purposeFilter === purposeKey
                  ? 'bg-blue-600 text-white'
                  : isDark
                    ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mt-1.5 grid grid-cols-2 gap-2">
          <label className="block">
            <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>
              1. Systém Cortizo ({CORTIZO_PURPOSE_LABELS_CS[spec.purpose]})
            </span>
            <select
              data-testid="calc-system-select"
              value={systemId}
              onChange={(e) => {
                const nextId = e.target.value as CortizoProfileSystemId;
                const nextSpec = getCortizoSystemSpec(nextId);
                setSystemId(nextId);
                setGlassThicknessMm(nextSpec.glazing.defaultGlassMm);
                setGlassUg(nextSpec.glazing.defaultUgWPerM2K);
                if (nextSpec.purpose === 'sliding') {
                  setDoorConfig('sliding_2_track');
                } else if (nextSpec.purpose === 'door') {
                  setDoorConfig('door_right_inward');
                }
                onSyncAssemblyParams?.({
                  systemCode: nextId,
                  glazingThicknessMm: nextSpec.glazing.defaultGlassMm,
                });
                reportUiAction(
                  'calc-system-change',
                  `Systém ${nextSpec.name}`,
                  'sestava',
                  ['3D geometrie', '2D náhled', 'Kusovník BOM'],
                  `Přepnuto na ${nextSpec.name} (${CORTIZO_PURPOSE_LABELS_CS[nextSpec.purpose]}, sklo ${nextSpec.glazing.defaultGlassMm} mm).`,
                );
              }}
              className={`${inputCls} font-sans`}
            >
              {getCortizoSystemsByPurpose(purposeFilter).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.frameDepthMm} mm)
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>
              Zvolená pila (prořez kerf)
            </span>
            <select
              data-testid="calc-saw-select"
              value={sawPreset}
              onChange={(e) => {
                const next = e.target.value as 'double_45' | 'precision_42' | 'cnc_48';
                setSawPreset(next);
                const label =
                  next === 'double_45'
                    ? 'Dvouhlavá 45° (4,5 mm)'
                    : next === 'cnc_48'
                      ? 'CNC centrum (4,8 mm)'
                      : 'Přesný kotouč (4,2 mm)';
                reportUiAction(
                  'calc-saw-change',
                  `Pila: ${label}`,
                  'parametry',
                  ['Kusovník BOM', 'CAM / Výroba'],
                  `Zvolena pila ${label} — nářezový plán 6000/6500 mm přepočítán.`,
                );
              }}
              className={`${inputCls} font-sans`}
            >
              <option value="precision_42">Přesný kotouč (4,2 mm)</option>
              <option value="double_45">Dvouhlavá 45° (4,5 mm)</option>
              <option value="cnc_48">CNC pila 5-osá (4,8 mm)</option>
            </select>
          </label>
        </div>

        <div className={`mt-1.5 grid grid-cols-3 gap-1 rounded border p-1.5 font-mono text-[10px] ${borderCls} ${cardBg}`}>
          <span>Rám: {spec.frameDepthMm} mm</span>
          <span>Křídlo: {spec.sashDepthMm} mm</span>
          <span>PTM: {spec.ptmMm} mm</span>
          <span>Sklo: {spec.glazing.minGlassMm}–{spec.glazing.maxGlassMm}</span>
          <span>Úhel ≥ {spec.cutLimits.minCutAngleDeg}°</span>
          <span>Kerf: {sawKerfMm} mm</span>
          <span>Max {spec.sashLimits.maxSashWidthMm}×{spec.sashLimits.maxSashHeightMm}</span>
          <span>Rw ≤ {spec.sashLimits.acousticMaxDb} dB</span>
          <span>
            {spec.facadeRoofLimits.supportsRoofGlazing
              ? `Střecha ${spec.facadeRoofLimits.minRoofPitchDeg}°–${spec.facadeRoofLimits.maxRoofPitchDeg}°`
              : spec.polyamide.hasThermalBreak
                ? 'PA66 GF25'
                : 'Bez PTM'}
          </span>
        </div>

        {actionFeedback && (
          <div
            data-testid="calc-action-feedback"
            className="mt-1.5 flex items-center gap-1.5 rounded border border-emerald-600/50 bg-emerald-950/35 px-2 py-1 text-[10px] text-emerald-200"
          >
            <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" aria-hidden="true" />
            <span className="truncate">{actionFeedback}</span>
          </div>
        )}
      </div>

      {/* Přepínač modulů */}
      <div className={`grid grid-cols-4 gap-1 border-b px-2 py-1.5 ${borderCls}`}>
        {(
          [
            ['window_slope', 'Šikmina / Řezy', Calculator],
            ['facade_grid', 'Rastr / Střecha', Grid],
            ['door_sliding', 'Dveře / Posuv', Wrench],
            ['bom_python', 'BOM & Python', Layers],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            data-testid={`calc-tab-${id}`}
            onClick={() => setSubTab(id)}
            className={`inline-flex cursor-pointer items-center justify-center gap-1 rounded px-1.5 py-1 text-[10px] font-medium transition-colors ${
              subTab === id
                ? 'bg-blue-600 text-white'
                : isDark
                  ? 'text-slate-300 hover:bg-slate-800'
                  : 'text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      {/* Společné vstupy W, H, sklo + tlačítko přepočtu */}
      <section className={`space-y-2 border-b px-3 py-2 ${borderCls}`}>
        <div className="grid grid-cols-3 gap-2">
          <label className="block">
            <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Šířka W (mm)</span>
            <input
              type="number"
              min={300}
              value={widthMm}
              onChange={(e) => {
                const next = Math.max(300, Number(e.target.value) || 300);
                setWidthMm(next);
                onSyncAssemblyParams?.({ widthMm: next });
              }}
              className={inputCls}
            />
          </label>
          <label className="block">
            <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Výška H (mm)</span>
            <input
              type="number"
              min={300}
              value={heightMm}
              onChange={(e) => {
                const next = Math.max(300, Number(e.target.value) || 300);
                setHeightMm(next);
                onSyncAssemblyParams?.({ heightMm: next });
              }}
              className={inputCls}
            />
          </label>
          <label className="block">
            <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Sklo (mm)</span>
            <input
              type="number"
              min={4}
              max={80}
              value={glassThicknessMm}
              onChange={(e) => {
                const next = Math.max(4, Number(e.target.value) || 24);
                setGlassThicknessMm(next);
                onSyncAssemblyParams?.({ glazingThicknessMm: next });
              }}
              className={inputCls}
            />
          </label>
        </div>
        <button
          type="button"
          data-testid="calc-recalculate-sync"
          onClick={() => {
            onSyncAssemblyParams?.({
              widthMm,
              heightMm,
              systemCode: systemId,
              glazingThicknessMm: glassThicknessMm,
              wallThicknessMm,
            });
            reportUiAction(
              'calc-recalculate',
              'Přepočítat řezy, 2D a BOM',
              'parametry',
              ['3D geometrie', '2D náhled', 'Kusovník BOM'],
              `Přepočítáno: ${spec.name} ${widthMm}×${heightMm} mm · Uw ${trigResult.thermal.uwWPerM2K} W/m²K · ${bomReport.barPlan6000.bars.length} tyčí (${stockBarLengthMm} mm).`,
            );
          }}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded border border-blue-500/50 bg-blue-600/20 px-2 py-1 text-[10px] font-semibold text-blue-200 hover:bg-blue-600/35"
        >
          <RefreshCw className="h-3 w-3" aria-hidden="true" />
          Přepočítat geometrii, 2D náhled & BOM
        </button>
      </section>

      {/* Validace limitů */}
      {trigResult.issues.length > 0 && (
        <section className={`space-y-1 border-b px-3 py-2 ${borderCls}`}>
          {trigResult.issues.map((iss, idx) => (
            <div
              key={`${iss.code}-${idx}`}
              className={`flex items-start gap-1.5 rounded border px-2 py-1 text-[10px] ${
                iss.severity === 'error'
                  ? 'border-rose-700/60 bg-rose-950/40 text-rose-300'
                  : 'border-amber-700/60 bg-amber-950/40 text-amber-300'
              }`}
            >
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{iss.messageCs}</span>
            </div>
          ))}
        </section>
      )}

      {/* TAB 1: Goniometrické jádro W / H / Šikmina */}
      {subTab === 'window_slope' && (
        <div className="space-y-2.5 p-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Geometrie</span>
              <select
                value={shapeKind}
                onChange={(e) => setShapeKind(e.target.value as CortizoWindowShapeKind)}
                className={`${inputCls} font-sans`}
              >
                <option value="rectangle">Pravoúhlé (90°)</option>
                <option value="trapezoid_slope">Šikmina (lichoběžník)</option>
                <option value="gable">Štít (5-úhelník)</option>
              </select>
            </label>
            <label className="block">
              <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Funkce prvku</span>
              <select
                value={openingKind}
                onChange={(e) => setOpeningKind(e.target.value as CortizoOpeningKind)}
                className={`${inputCls} font-sans`}
              >
                <option value="fixed">Fixní zasklení</option>
                <option value="turn_tilt">Otevíravě-sklopné</option>
              </select>
            </label>
          </div>

          {shapeKind !== 'rectangle' && (
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>
                  {shapeKind === 'gable' ? 'Výška náběhu (mm)' : 'Nižší levá výška H_L (mm)'}
                </span>
                <input
                  type="number"
                  min={200}
                  value={leftHeightMm}
                  onChange={(e) => setLeftHeightMm(Number(e.target.value) || 200)}
                  className={inputCls}
                />
              </label>
              <label className="block">
                <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Síla stěny Al (mm)</span>
                <input
                  type="number"
                  step={0.1}
                  min={1.2}
                  max={5}
                  value={wallThicknessMm}
                  onChange={(e) => setWallThicknessMm(Number(e.target.value) || 2.2)}
                  className={inputCls}
                />
              </label>
            </div>
          )}

          {/* SVG goniometrický náčrt rámu + skla s lupou */}
          <div className={`rounded border p-2 ${borderCls} ${cardBg}`}>
            <div className="mb-1 flex items-center justify-between text-[10px]">
              <span className="font-semibold">2D náhled rámu a skla</span>
              <div className="flex items-center gap-1">
                <span className="font-mono text-cyan-400">Sklon {trigResult.slopeAngleDeg}°</span>
                <button
                  type="button"
                  title="Oddálit 2D náhled"
                  onClick={() => setDiagramZoom((z) => (z === 2 ? 1.5 : 1))}
                  className="cursor-pointer rounded border border-slate-600/60 p-0.5 hover:bg-slate-700"
                >
                  <ZoomOut className="h-3 w-3" aria-hidden="true" />
                </button>
                <span className="font-mono text-[9px]">{Math.round(diagramZoom * 100)}%</span>
                <button
                  type="button"
                  title="Přiblížit 2D náhled"
                  onClick={() => setDiagramZoom((z) => (z === 1 ? 1.5 : 2))}
                  className="cursor-pointer rounded border border-slate-600/60 p-0.5 hover:bg-slate-700"
                >
                  <ZoomIn className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="overflow-auto rounded border border-slate-700/40 bg-slate-950/30">
              <svg
                viewBox={`${-pad} ${-pad} ${maxX + pad * 2} ${maxY + pad * 2}`}
                className="w-full transition-all"
                style={{
                  height: `${Math.round(160 * diagramZoom)}px`,
                  transform: 'scaleY(-1)',
                }}
              >
                <polygon
                  points={trigResult.outerPolygon.map((p) => `${p.x},${p.y}`).join(' ')}
                  fill="rgba(59,130,246,0.18)"
                  stroke="#60a5fa"
                  strokeWidth={Math.max(8, maxX * 0.012)}
                />
                {trigResult.glass.polygonPoints.length >= 3 && (
                  <polygon
                    points={trigResult.glass.polygonPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                    fill="rgba(16,185,129,0.24)"
                    stroke="#34d399"
                    strokeWidth={Math.max(5, maxX * 0.008)}
                    strokeDasharray="18 10"
                  />
                )}
              </svg>
            </div>
            <div className={`mt-1 flex justify-between font-mono text-[9px] ${mutedCls}`}>
              <span>W = {widthMm} mm</span>
              <span>Sklo {trigResult.glass.boundingWidthMm}×{trigResult.glass.boundingHeightMm} mm</span>
              <span>H = {heightMm} mm</span>
            </div>
          </div>

          {/* Výsledek rozměrů skla */}
          <div className={`rounded border p-2 font-mono text-[10px] ${borderCls} ${cardBg}`}>
            <div className="mb-1 font-sans font-semibold text-emerald-400">
              Čisté rozměry skla ({trigResult.glass.thicknessMm} mm)
            </div>
            <div className="grid grid-cols-2 gap-1">
              <span>Opsaný obdélník: {trigResult.glass.boundingWidthMm}×{trigResult.glass.boundingHeightMm} mm</span>
              <span>Šikmá hrana: {trigResult.glass.topSlopeEdgeMm} mm</span>
              <span>Plocha: {trigResult.glass.areaM2} m²</span>
              <span>Hmotnost skla: {trigResult.glass.weightKg} kg</span>
            </div>
          </div>

          {/* Tabulka goniometrických řezů */}
          <div className={`overflow-x-auto rounded border ${borderCls}`}>
            <table className="w-full text-left text-[10px]">
              <thead className={cardBg}>
                <tr className={`border-b ${borderCls}`}>
                  <th className="px-2 py-1">Prut rámu</th>
                  <th className="px-2 py-1 text-right">Vnější / Drážka</th>
                  <th className="px-2 py-1 text-right">Pila (°)</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${borderCls}`}>
                {trigResult.framePieces.map((p) => (
                  <tr key={p.id}>
                    <td className="px-2 py-1">
                      {p.labelCs}
                      <span className={`block font-mono text-[9px] ${mutedCls}`}>
                        {p.profileCode} · θ={p.startMitreHalfDeg}°/{p.endMitreHalfDeg}°
                      </span>
                    </td>
                    <td className="px-2 py-1 text-right font-mono tabular-nums">
                      {p.outerLengthMm}
                      <span className={`block text-[9px] ${mutedCls}`}>{p.innerLengthMm} mm</span>
                    </td>
                    <td className="px-2 py-1 text-right font-mono tabular-nums">
                      {p.startSawTiltDeg}° / {p.endSawTiltDeg}°
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {onShowShapedFrameIn3D && (
            <button
              type="button"
              data-testid="calc-show-3d-btn"
              onClick={() => {
                const shape =
                  shapeKind === 'gable'
                    ? 'gable'
                    : shapeKind === 'trapezoid_slope'
                      ? 'trapezoid'
                      : 'trapezoid';
                const geo = buildShapedFrameGeometry({
                  shape,
                  widthMm,
                  heightMm,
                  leftHeightMm: shapeKind === 'rectangle' ? heightMm : leftHeightMm,
                  springHeightMm: leftHeightMm,
                  profileVisibleWidthMm: spec.frameVisibleWidthMm,
                  minBendRadiusMm: null,
                });
                void onShowShapedFrameIn3D(
                  geo,
                  spec.bom.frameProfileCode,
                  spec.frameVisibleWidthMm,
                );
              }}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
            >
              <Box className="h-3.5 w-3.5" aria-hidden="true" />
              Promítnout pokosový rám do 3D (OpenCascade)
            </button>
          )}
        </div>
      )}

      {/* TAB 2: Rastr fasád a střešního zasklení */}
      {subTab === 'facade_grid' && (
        <div className="space-y-2.5 p-3">
          <div className="grid grid-cols-3 gap-2">
            <label className="block">
              <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Polí (sloupce)</span>
              <input
                type="number"
                min={1}
                max={12}
                value={gridCols}
                onChange={(e) => setGridCols(Number(e.target.value) || 1)}
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Patra (příčle)</span>
              <input
                type="number"
                min={1}
                max={10}
                value={gridRows}
                onChange={(e) => setGridRows(Number(e.target.value) || 1)}
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Sklon střechy (°)</span>
              <input
                type="number"
                min={0}
                max={75}
                value={roofPitchDeg}
                onChange={(e) => setRoofPitchDeg(Number(e.target.value) || 0)}
                className={inputCls}
              />
            </label>
          </div>

          <div className={`grid grid-cols-2 gap-1.5 rounded border p-2 font-mono text-[10px] ${borderCls} ${cardBg}`}>
            <span>Výplňových polí: {facadeResult.fields.length} ks</span>
            <span>Celková plocha: {facadeResult.totalFieldsAreaM2} m²</span>
            <span>T-spojovníků: {facadeResult.teeJointCount} ks</span>
            <span>Křížení těsnění: {facadeResult.crossGasketPatchCount} ks</span>
            <span>Těsnění EPDM: {facadeResult.totalGasketMeters} m</span>
            <span>Faktor šikminy: {facadeResult.rafterSlopeFactor}×</span>
          </div>

          {facadeResult.roofValidationIssues.length > 0 && (
            <div className="space-y-1">
              {facadeResult.roofValidationIssues.map((msg, idx) => (
                <div
                  key={`roof-iss-${idx}`}
                  className="flex items-start gap-1.5 rounded border border-amber-700/60 bg-amber-950/40 px-2 py-1 text-[10px] text-amber-300"
                >
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{msg}</span>
                </div>
              ))}
            </div>
          )}

          <div className={`max-h-56 overflow-y-auto rounded border ${borderCls}`}>
            <table className="w-full text-left text-[10px]">
              <thead className={cardBg}>
                <tr className={`border-b ${borderCls}`}>
                  <th className="px-2 py-1">Pole</th>
                  <th className="px-2 py-1 text-right">Světlost (mm)</th>
                  <th className="px-2 py-1 text-right">Sklo (mm)</th>
                  <th className="px-2 py-1 text-right">Plocha</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${borderCls}`}>
                {facadeResult.fields.map((f) => (
                  <tr key={f.id}>
                    <td className="px-2 py-1 font-mono">R{f.row}·S{f.col}</td>
                    <td className="px-2 py-1 text-right font-mono">{f.clearWidthMm}×{f.roofSlopeHeightMm}</td>
                    <td className="px-2 py-1 text-right font-mono">{f.glassWidthMm}×{f.glassHeightMm}</td>
                    <td className="px-2 py-1 text-right font-mono">{f.areaM2} m²</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: Posuvy (více těl) & Dveře (dynamické pozice kování) */}
      {subTab === 'door_sliding' && (
        <div className="space-y-2.5 p-3">
          <label className="block">
            <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Konfigurace těles a otevírání</span>
            <select
              value={doorConfig}
              onChange={(e) => setDoorConfig(e.target.value as DoorOpeningConfig)}
              className={`${inputCls} font-sans`}
            >
              <option value="door_right_inward">Dveře jednokřídlé pravé (dovnitř)</option>
              <option value="door_left_inward">Dveře jednokřídlé levé (dovnitř)</option>
              <option value="door_outward">Dveře ven otvíravé</option>
              <option value="double_door">Dveře dvoukřídlé se štulpem</option>
              <option value="sliding_2_track">Posuv 2-kolejnicový (rám + 2 křídla)</option>
              <option value="sliding_3_track">Posuv 3-kolejnicový (rám + 3 křídla)</option>
            </select>
          </label>

          <div className={`grid grid-cols-2 gap-1 rounded border p-2 font-mono text-[10px] ${borderCls} ${cardBg}`}>
            <span>Generovaných těl: {doorResult.bodies.length}</span>
            <span>Panty / Vozíky: {doorResult.hingeCount || doorResult.carriageCount} ks</span>
            <span>Rohovníky: {doorResult.cornerCleats} ks</span>
            <span>Těsnění celkem: {doorResult.gasketMeters} m</span>
          </div>

          <div className={`rounded border p-2 ${borderCls}`}>
            <div className="mb-1 font-semibold">Generovaná 3D tělesa (kolejnice / křídla)</div>
            <ul className="space-y-1 text-[10px]">
              {doorResult.bodies.map((b) => (
                <li key={b.id} className="flex items-center justify-between font-mono">
                  <span className="font-sans">{b.labelCs}</span>
                  <span>
                    {b.widthMm}×{b.heightMm} · Z={b.offsetZmm} mm ({b.estimatedWeightKg} kg)
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className={`max-h-48 overflow-y-auto rounded border ${borderCls}`}>
            <table className="w-full text-left text-[10px]">
              <thead className={cardBg}>
                <tr className={`border-b ${borderCls}`}>
                  <th className="px-2 py-1">Prvek kování</th>
                  <th className="px-2 py-1 text-right">Pozice X / Y (mm)</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${borderCls}`}>
                {doorResult.hardwarePlacements.map((hw) => (
                  <tr key={hw.id}>
                    <td className="px-2 py-1">
                      {hw.componentCs}
                      <span className={`block text-[9px] ${mutedCls}`}>
                        {hw.sideCs} · {hw.code}
                      </span>
                    </td>
                    <td className="px-2 py-1 text-right font-mono tabular-nums">
                      X {hw.xMm} / Y {hw.yMm}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: Automatický kusovník BOM + Excel CSV + Fusion Python API */}
      {subTab === 'bom_python' && (
        <div className="space-y-2.5 p-3">
          <div className="grid grid-cols-3 gap-1.5 rounded border border-emerald-700/40 bg-emerald-950/20 p-2 font-mono text-[10px]">
            <div>
              <span className={`block font-sans text-[9px] ${mutedCls}`}>Hliník / Celkem</span>
              <span>{bomReport.totalAluminumWeightKg} / {bomReport.totalElementWeightKg} kg</span>
            </div>
            <div>
              <span className={`block font-sans text-[9px] ${mutedCls}`}>Tyče {stockBarLengthMm} mm (FFD)</span>
              <span>
                {bomReport.barPlan6000.bars.length} ks (odpad{' '}
                {Math.max(0, 100 - bomReport.barPlan6000.utilizationPct).toFixed(1)} %)
              </span>
            </div>
            <div>
              <span className={`block font-sans text-[9px] ${mutedCls}`}>Těsnění / Rohovníky</span>
              <span>{bomReport.gasketMetersTotal} m · {bomReport.cleatCountTotal} ks</span>
            </div>
          </div>

          <div className={`rounded border p-2 ${borderCls}`}>
            <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px]">
              <span className="font-semibold">Optimalizace nářezu tyčí (First-Fit Decreasing)</span>
              <div className="flex items-center gap-1">
                {([6000, 6500] as const).map((len) => (
                  <button
                    key={len}
                    type="button"
                    data-testid={`calc-bar-length-${len}`}
                    onClick={() => {
                      setStockBarLengthMm(len);
                      reportUiAction(
                        `calc-bar-${len}`,
                        `Tyč ${len} mm`,
                        'parametry',
                        ['Kusovník BOM'],
                        `Optimalizace nářezu přepnuta na skladové tyče ${len} mm (FFD).`,
                      );
                    }}
                    className={`cursor-pointer rounded px-1.5 py-0.5 font-mono text-[10px] ${
                      stockBarLengthMm === len
                        ? 'bg-emerald-600 text-white'
                        : isDark
                          ? 'bg-slate-800 text-slate-300'
                          : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {len} mm
                  </button>
                ))}
              </div>
            </div>
            <div className="max-h-32 space-y-1.5 overflow-y-auto pr-0.5">
              {bomReport.barPlan6000.bars.map((bar) => (
                <div key={bar.barIndex} className="text-[9px]">
                  <div className="mb-0.5 flex items-center justify-between font-mono">
                    <span>
                      Tyč #{bar.barIndex} ({bar.profileCode})
                    </span>
                    <span className={mutedCls}>
                      využito {Math.round(bar.usedPiecesLengthMm)} / {bar.barLengthMm} mm · zbytek{' '}
                      {Math.round(bar.remnantMm)} mm{bar.reusableRemnant ? ' (použitelný)' : ''}
                    </span>
                  </div>
                  <div
                    className={`flex h-2.5 w-full overflow-hidden rounded border ${borderCls} ${
                      isDark ? 'bg-slate-900' : 'bg-slate-200'
                    }`}
                  >
                    {bar.pieces.map((p, idx) => (
                      <div
                        key={`${bar.barIndex}_${p.id}_${idx}`}
                        title={`${p.lengthMm.toFixed(0)} mm`}
                        style={{ width: `${Math.max(2, (p.lengthMm / bar.barLengthMm) * 100)}%` }}
                        className={`h-full border-r border-slate-950/60 ${
                          idx % 2 === 0 ? 'bg-blue-500' : 'bg-cyan-500'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-1">
            {(['all', 'profily', 'sklo', 'rohovniky', 'tesneni', 'kovani', 'spotrebni_material'] as const).map(
              (cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setBomFilter(cat)}
                  className={`cursor-pointer rounded px-1.5 py-0.5 text-[10px] ${
                    bomFilter === cat
                      ? 'bg-blue-600 text-white'
                      : isDark
                        ? 'bg-slate-800 text-slate-300'
                        : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {cat === 'all' ? 'Vše' : CATEGORY_LABELS_CS[cat]}
                </button>
              ),
            )}
          </div>

          <div className={`max-h-52 overflow-y-auto rounded border ${borderCls}`}>
            <table className="w-full text-left text-[10px]">
              <thead className={cardBg}>
                <tr className={`border-b ${borderCls}`}>
                  <th className="px-2 py-1">Položka / Kód</th>
                  <th className="px-2 py-1 text-right">Množství</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${borderCls}`}>
                {filteredBomLines.map((line) => (
                  <tr key={line.id}>
                    <td className="px-2 py-1">
                      <span className="font-medium">{line.nameCs}</span>
                      <span className={`block font-mono text-[9px] ${mutedCls}`}>
                        {line.code} · {line.detailCs}
                      </span>
                    </td>
                    <td className="px-2 py-1 text-right font-mono font-semibold tabular-nums">
                      {line.quantity} {line.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Excel CSV databáze dílů (párování řez -> rohovník -> těsnění) */}
          <div className={`rounded border p-2 ${borderCls}`}>
            <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold">
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              <span>Excel CSV mapování dílů (profil;rohovník;těsnění)</span>
            </div>
            <textarea
              rows={2}
              placeholder="4300;439001-ROHOVNIK-RAM;261115-EPDM-VNEJSI;Rám COR 70"
              value={customPartsCsv}
              onChange={(e) => setCustomPartsCsv(e.target.value)}
              className={`${inputCls} resize-y text-[10px]`}
            />
            {customMappings.length > 0 && (
              <div className="mt-1 flex items-center gap-1 text-[10px] text-emerald-400">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                Načteno {customMappings.length} pravidel párování z Excel CSV.
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="calc-export-bom-csv"
              onClick={() => {
                const csv = exportCortizoBomToCsv(trigResult, bomReport);
                downloadTextFile(
                  `cortizo-${systemId}-bom.csv`,
                  csv,
                  'text/csv;charset=utf-8',
                );
                reportUiAction(
                  'calc-export-bom-csv',
                  'Export BOM (CSV)',
                  'export',
                  ['Kusovník BOM', 'Soubor / Export'],
                  `Exportován kompletní BOM a řezný plán (${bomReport.lines.length} položek, ${bomReport.barPlan6000.bars.length} tyčí ${stockBarLengthMm} mm) do CSV.`,
                );
              }}
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded bg-blue-600 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-blue-500"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export BOM (CSV)
            </button>
            <button
              type="button"
              data-testid="calc-export-fusion-py"
              onClick={() => {
                const py = generateFusion360CortizoScript(trigResult, bomReport);
                downloadTextFile(
                  `cortizo_${systemId.toLowerCase()}_fusion360.py`,
                  py,
                  'text/x-python;charset=utf-8',
                );
                reportUiAction(
                  'calc-export-fusion-py',
                  'Fusion Python (.py)',
                  'export',
                  ['Soubor / Export', '3D geometrie'],
                  `Vygenerován a stažen modulární Fusion 360 Python API skript (.py) pro ${spec.name}.`,
                );
              }}
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded bg-amber-600 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-amber-500"
            >
              <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
              Fusion Python (.py)
            </button>
          </div>

          <div className={`rounded border p-2 ${borderCls}`}>
            <button
              type="button"
              data-testid="calc-toggle-python-preview"
              onClick={() => setShowPythonPreview((prev) => !prev)}
              className="flex w-full cursor-pointer items-center justify-between text-[10px] font-semibold"
            >
              <span className="inline-flex items-center gap-1.5">
                <Code2 className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                Náhled Python API skriptu (Fusion 360: addSimple + offset PTM + pokos)
              </span>
              <span className={mutedCls}>{showPythonPreview ? 'Skrýt' : 'Zobrazit'}</span>
            </button>
            {showPythonPreview && (
              <pre
                data-testid="calc-python-preview-code"
                className={`mt-2 max-h-56 overflow-auto rounded p-2 font-mono text-[9px] leading-relaxed ${
                  isDark ? 'bg-slate-950 text-amber-100' : 'bg-slate-900 text-amber-100'
                }`}
              >
                {generateFusion360CortizoScript(trigResult, bomReport)}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
