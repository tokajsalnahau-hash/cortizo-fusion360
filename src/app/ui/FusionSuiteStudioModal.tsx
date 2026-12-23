import { useMemo, useState, type ChangeEvent } from 'react';
import {
  CheckCircle2,
  Cpu,
  Download,
  Flame,
  Play,
  Scissors,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type { DisplayStyle, WinterGardenParams } from '../../render/FusionSceneManager';
import {
  buildPcbSmartControllerSpec,
  generateGenerativeDesignOutcomes,
  runMultiPhysicsSimulation,
  type FusionSimulationStudyType,
} from '../fusionWorkspacesEngine';
import { validateCamAndMrpIntegrity } from '../cortizoDagProductionBridge';
import {
  parseEagleLbrLibrary,
  parseExternal3dFile,
  parseFusionCpsPostprocessor,
  parseFusionToolsLibrary,
  type ParsedCpsPostprocessor,
  type ParsedEagleLbrLibrary,
  type ParsedExternal3dSummary,
  type ParsedToolLibrary,
} from '../externalFileImporters';
import { ChangeParametersPanel } from './ChangeParametersPanel';

export type FusionStudioMode =
  | 'parameters'
  | 'simulation'
  | 'generative'
  | 'electronics'
  | 'design-tool';

export type FusionDesignSubTool =
  | 'form'
  | 'sheet-metal'
  | 'mesh'
  | 'surface'
  | 'assemble'
  | 'manufacture-cam'
  | 'configurations'
  | 'autocad-2d';

export interface FusionSuiteStudioModalProps {
  readonly isOpen: boolean;
  readonly mode: FusionStudioMode;
  readonly subTool?: FusionDesignSubTool;
  readonly params: WinterGardenParams;
  readonly heatmapMode: 'none' | 'stress' | 'thermal' | 'modal';
  readonly displayStyle: DisplayStyle;
  readonly onClose: () => void;
  readonly onChangeMode: (mode: FusionStudioMode) => void;
  readonly onChangeSubTool: (sub: FusionDesignSubTool) => void;
  readonly onApplyParams: (nextParams: Partial<WinterGardenParams>) => void;
  readonly onUpdateKinematics: (kin: {
    readonly houseContext?: boolean;
    readonly sliderOpenRatio?: number;
    readonly ventOpenRatio?: number;
    readonly screenBlindRatio?: number;
    readonly ledLightsOn?: boolean;
  }) => void;
  readonly onChangeHeatmapMode: (mode: 'none' | 'stress' | 'thermal' | 'modal') => void;
  readonly onChangeDisplayStyle: (style: DisplayStyle) => void;
  readonly onOpenCncModal: (tab?: 'saw' | 'milling' | 'dxf' | 'python') => void;
  readonly onOpenMrpModal: () => void;
  readonly onOpenHardwareModal: () => void;
  readonly onExecuteDagAction: (action: string) => void;
}

const SIMULATION_STUDIES: readonly {
  readonly id: FusionSimulationStudyType;
  readonly label: string;
  readonly short: string;
}[] = [
  { id: 'static-stress', label: 'Static Stress (Von Mises)', short: 'Statika' },
  { id: 'modal', label: 'Modal Frequencies', short: 'Modální' },
  { id: 'thermal', label: 'Thermal & Thermal Stress', short: 'Teplo' },
  { id: 'buckling', label: 'Structural Buckling', short: 'Vzpěr' },
  { id: 'nonlinear', label: 'Nonlinear EPDM & Kontakt', short: 'Nelineární' },
  { id: 'shape-opt', label: 'Shape Optimization', short: 'Topologie' },
  { id: 'injection-molding', label: 'Injection Molding (PA66)', short: 'Vstřikování' },
];

const JOINT_TYPES = [
  { id: 'rigid', label: 'Rigid (Pevná vazba)', part: 'Pozednice <-> Krokev (COR Roof)', status: '0 DOF' },
  { id: 'slider', label: 'Slider (Posuvný pojezd)', part: 'Křídlo COR 4200 <-> Kolejnice', status: '1 DOF (X)' },
  { id: 'revolute', label: 'Revolute (Otočný čep)', part: 'Ventilační světlík Hautau FL 190', status: '1 DOF (Rx)' },
  { id: 'cylindrical', label: 'Cylindrical (Navíjecí hřídel)', part: 'Box ZIP screenové rolety', status: '2 DOF' },
  { id: 'pin-slot', label: 'Pin-Slot (Kulisa zámku)', part: 'Rozvorový zámek Cortizo 301052', status: '2 DOF' },
  { id: 'planar', label: 'Planar (Rovinné uložení)', part: 'Kotevní patka <-> Terasa', status: '3 DOF' },
  { id: 'ball', label: 'Ball (Kulový kloub)', part: 'Kloubový adaptér sklonu krokví', status: '3 DOF (R)' },
] as const;

const CAM_STRATEGIES = [
  {
    id: 'setup-wcs',
    group: 'Setup & Stock',
    name: 'WCS G54 & Polotovar 6500 mm',
    detail: 'Nulový bod levý čelní roh profilu, přídavek prořezu pily 4.5 mm, upnutí svěráky Pressta Eisele.',
    tool: 'D450 TCT Saw Blade · 3800 RPM',
  },
  {
    id: '2d-adaptive',
    group: '2D Milling',
    name: '2D Adaptive / Pocket / Contour / Bore',
    detail: 'Hrubování kapsy pro převodovku zámku 301052, odvodňovací drážky 5×25 mm a sražení hran 45°.',
    tool: 'T1 Ø8mm 1-břitá Al fréza · 18 000 RPM',
  },
  {
    id: '3d-scallop',
    group: '3D Milling',
    name: '3D Adaptive / Parallel / Scallop',
    detail: 'Obrábění tvarovaných koncových krytek okapového žlabu a rohových spojek s konstantním krokem 0.15 mm.',
    tool: 'T3 Ø6mm Kulová fréza · 22 000 RPM',
  },
  {
    id: '5axis-swarf',
    group: 'Multi-Axis',
    name: '3+2 Polohování & 5-Axis Swarf',
    detail: 'Simultánní 5osé sražení krokve pod úhlem sklonu střechy a průchodky pro LED kabeláž.',
    tool: 'T4 Ø10mm Toroidní fréza · 5X TCPM',
  },
  {
    id: 'turning-laser-am',
    group: 'Turning / Laser / Additive',
    name: 'Soustružení čepů · Laser plech · Additive',
    detail: 'Nerezové pojezdové rolny (Turning), řezání nerezových výztuh S355 laserem (Cutting) a 3D tisk PA66 záslepek.',
    tool: 'Postprocesory: Fanuc / Emmegi / DXF / 3MF',
  },
] as const;

export function FusionSuiteStudioModal({
  isOpen,
  mode,
  subTool = 'form',
  params,
  heatmapMode,
  displayStyle,
  onClose,
  onChangeMode,
  onChangeSubTool,
  onApplyParams,
  onUpdateKinematics,
  onChangeHeatmapMode,
  onChangeDisplayStyle,
  onOpenCncModal,
  onOpenMrpModal,
  onOpenHardwareModal,
  onExecuteDagAction,
}: FusionSuiteStudioModalProps) {
  // Simulation state
  const [studyType, setStudyType] = useState<FusionSimulationStudyType>('static-stress');
  const [materialId, setMaterialId] = useState<'aw-6060' | 's355' | 'ti-6al4v' | 'epdm'>('aw-6060');

  // Generative state
  const [mfgMethod, setMfgMethod] = useState<'extrusion-cnc' | '5-axis-milling' | 'additive-hybrid'>(
    'extrusion-cnc',
  );
  const [optimizeFor, setOptimizeFor] = useState<'weight' | 'stiffness' | 'cost'>('stiffness');
  const [preserveMounts, setPreserveMounts] = useState(true);

  // Electronics state
  const [pcbTab, setPcbTab] = useState<'schematic' | 'pcb' | 'spice'>('schematic');

  // Design sub-tools state
  const [sheetThicknessMm, setSheetThicknessMm] = useState<2 | 3>(2);
  const [kFactor, setKFactor] = useState(0.41);
  const [bendRadiusMm, setBendRadiusMm] = useState(2.5);
  const [selectedJoint, setSelectedJoint] = useState<string>('slider');
  const [selectedCamId, setSelectedCamId] = useState<string>('2d-adaptive');
  const [importedMeshInfo, setImportedMeshInfo] = useState<ParsedExternal3dSummary | null>(null);
  const [importedCps, setImportedCps] = useState<ParsedCpsPostprocessor | null>(null);
  const [importedToolsLib, setImportedToolsLib] = useState<ParsedToolLibrary | null>(null);
  const [importedLbr, setImportedLbr] = useState<ParsedEagleLbrLibrary | null>(null);
  const [meshPlaneCutMm, setMeshPlaneCutMm] = useState(1200);
  const [interferenceSummary, setInterferenceSummary] = useState<string | null>(null);

  // Configurations + Canvas Calibrate state
  const [configRows, setConfigRows] = useState<
    Array<{
      readonly id: string;
      readonly name: string;
      readonly params: Partial<WinterGardenParams>;
      readonly note: string;
    }>
  >([
    {
      id: 'cfg-classic',
      name: 'Klasik Terasa 4.2m',
      params: { widthMm: 4200, depthMm: 3000, frontHeightMm: 2400, ridgeHeightMm: 3100, rafterCount: 8, finish: 'ral-7016', footprintShape: 'rectangle' },
      note: 'Bestseller RAL 7016 · 3-sklo',
    },
    {
      id: 'cfg-alpine',
      name: 'Horská IV 5.0×3.5m',
      params: { widthMm: 5000, depthMm: 3500, frontHeightMm: 2400, ridgeHeightMm: 3350, rafterCount: 10, finish: 'ral-7016', glassType: 'triple-vsg', snowZone: 'IV' },
      note: 'Zesílené krokve pro sníh',
    },
    {
      id: 'cfg-lshape',
      name: 'Atrium L-Tvar 5.2m',
      params: { widthMm: 5200, depthMm: 3200, footprintShape: 'l-shape', wingWidthMm: 2400, wingDepthMm: 2000, rafterCount: 10 },
      note: 'Rohový půdorys do L',
    },
    {
      id: 'cfg-elox',
      name: 'Kompakt Elox 3.0m',
      params: { widthMm: 3000, depthMm: 2500, frontHeightMm: 2300, ridgeHeightMm: 2850, rafterCount: 6, finish: 'anodized', footprintShape: 'rectangle' },
      note: 'Přírodní stříbrný elox',
    },
  ]);
  const [canvasPreviewUrl, setCanvasPreviewUrl] = useState<string | null>(null);
  const [calibrateRefMm, setCalibrateRefMm] = useState(4200);

  // AutoCAD 2D Layers & Command line state
  const [acadLayers, setAcadLayers] = useState({
    wall: true,
    profiles: true,
    glass: true,
    elec: true,
    dims: true,
  });
  const [acadCommand, setAcadCommand] = useState('');
  const [acadLog, setAcadLog] = useState('AutoCAD 2D Půdorys připraven. Příkazy: LAYER ALL, DOOR FLIP, DXF');
  const [acadDoorFlip, setAcadDoorFlip] = useState(false);

  const simResult = useMemo(
    () => runMultiPhysicsSimulation(studyType, params, materialId),
    [studyType, params, materialId],
  );

  const genOutcomes = useMemo(
    () =>
      generateGenerativeDesignOutcomes(params, {
        mfgMethod,
        preserveMounts,
        optimizeFor,
      }),
    [params, mfgMethod, preserveMounts, optimizeFor],
  );

  const pcbSpec = useMemo(() => buildPcbSmartControllerSpec(params), [params]);

  if (!isOpen) return null;

  const handleMeshFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        setImportedMeshInfo(parseExternal3dFile(file.name, reader.result));
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleCpsFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportedCps(parseFusionCpsPostprocessor(file.name, reader.result));
      }
    };
    reader.readAsText(file);
  };

  const handleToolsFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportedToolsLib(parseFusionToolsLibrary(file.name, reader.result));
      }
    };
    reader.readAsText(file);
  };

  const handleLbrFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportedLbr(parseEagleLbrLibrary(file.name, reader.result));
      }
    };
    reader.readAsText(file);
  };

  const handleDownloadNetlist = () => {
    const payload = JSON.stringify(pcbSpec, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${pcbSpec.boardName}-netlist.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const kFactorBendAllowanceMm = Math.round(
    (Math.PI / 2) * (bendRadiusMm + kFactor * sheetThicknessMm) * 100,
  ) / 100;

  return (
    <div
      data-testid="fusion-suite-studio-modal"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 font-sans select-none"
    >
      <div className="flex h-[88vh] w-[95vw] max-w-6xl flex-col border border-[#2d3340] bg-[#14161c] text-[#cbd5e1] shadow-2xl">
        {/* Horní lišta */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2d3340] bg-[#181b22] px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <Cpu className="h-4 w-4 text-[#0098ff]" />
            <span className="text-xs font-bold uppercase tracking-wider text-[#f1f5f9]">
              Fusion 360 Engineering Studio
            </span>
            <span className="border border-[#2d3340] bg-[#1c2027] px-2 py-0.5 font-mono text-[10px] text-[#0098ff]">
              {params.widthMm} × {params.depthMm} mm · {params.rafterCount} krokví
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'parameters', label: 'Parametry (fx)' },
                { id: 'design-tool', label: 'T-Splines / Plech / Sítě / CAM' },
                { id: 'simulation', label: 'Simulation (MKP)' },
                { id: 'generative', label: 'Generative Design' },
                { id: 'electronics', label: 'Electronics (PCB)' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeMode(tab.id)}
                className={`cursor-pointer border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  mode === tab.id
                    ? 'border-[#0098ff] bg-[#0098ff] text-white'
                    : 'border-[#2d3340] bg-[#1c2027] text-[#94a3b8] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
            <button
              type="button"
              onClick={onClose}
              aria-label="Zavřít Fusion Studio"
              className="ml-2 cursor-pointer border border-[#2d3340] bg-[#1c2027] p-1 text-[#94a3b8] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tělo dle režimu */}
        <div className="flex-1 overflow-y-auto p-4">
          {/* 1. CHANGE PARAMETERS (fx) */}
          {mode === 'parameters' && (
            <div className="grid h-full grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="border border-[#2d3340] bg-[#181b22] lg:col-span-2">
                <ChangeParametersPanel
                  isDark={true}
                  onApplyParameterValues={(vals) => {
                    const next: Partial<WinterGardenParams> = {};
                    const updates: Partial<WinterGardenParams> = {
                      ...(vals.sirka_ramu ? { widthMm: Math.min(8000, Math.max(1800, Math.round(vals.sirka_ramu))) } : {}),
                      ...(vals.vyska_ramu ? { frontHeightMm: Math.min(3500, Math.max(1800, Math.round(vals.vyska_ramu))) } : {}),
                    };
                    Object.assign(next, updates);
                    if (Object.keys(next).length > 0) {
                      onApplyParams(next);
                    }
                  }}
                />
              </div>

              <div className="flex flex-col gap-3 border border-[#2d3340] bg-[#181b22] p-4 text-xs">
                <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[#0098ff]">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Asociativní vazby Cortizo</span>
                </div>
                <p className="text-[11px] leading-relaxed text-[#94a3b8]">
                  Matematické výrazy jsou vyhodnocovány bezpečným AST parserem bez eval(). Změna{' '}
                  <code className="text-[#f1f5f9]">sirka_ramu</code> nebo{' '}
                  <code className="text-[#f1f5f9]">vyska_ramu</code> automaticky přepočítá 3D sestavu,
                  nářezový plán tyčí 6500 mm i hmotnost skel.
                </p>

                <div className="space-y-1.5 border border-[#2d3340] bg-[#14161c] p-3 font-mono text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-[#94a3b8]">Aktuální šířka W:</span>
                    <span className="text-[#f1f5f9]">{params.widthMm} mm</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#94a3b8]">Hloubka D:</span>
                    <span className="text-[#f1f5f9]">{params.depthMm} mm</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#94a3b8]">Výška okapu H1:</span>
                    <span className="text-[#f1f5f9]">{params.frontHeightMm} mm</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#94a3b8]">Výška hřebene H2:</span>
                    <span className="text-[#f1f5f9]">{params.ridgeHeightMm} mm</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#94a3b8]">Rozteč krokví:</span>
                    <span className="text-[#0098ff]">
                      {Math.round(params.widthMm / Math.max(1, params.rafterCount - 1))} mm
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onApplyParams({ rafterCount: Math.max(5, Math.ceil(params.widthMm / 650) + 1) })}
                  className="cursor-pointer border border-[#0098ff] bg-[#1c2536] px-3 py-2 font-semibold text-[#0098ff] hover:bg-[#0098ff] hover:text-white"
                >
                  Auto-vzorec krokví (šířka / 650 mm + 1)
                </button>
              </div>
            </div>
          )}

          {/* 2. SIMULATION (7 MKP / FEA STUDIÍ + LIVE WEBGL HEATMAP) */}
          {mode === 'simulation' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border border-[#2d3340] bg-[#181b22] p-3">
                <div className="flex flex-wrap gap-1.5">
                  {SIMULATION_STUDIES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setStudyType(s.id);
                        const next = runMultiPhysicsSimulation(s.id, params, materialId);
                        onChangeHeatmapMode(next.heatmapMode);
                      }}
                      className={`cursor-pointer border px-2.5 py-1 text-[11px] font-semibold ${
                        studyType === s.id
                          ? 'border-[#0098ff] bg-[#0098ff] text-white'
                          : 'border-[#2d3340] bg-[#1c2027] text-[#cbd5e1] hover:border-[#0098ff]'
                      }`}
                    >
                      {s.short}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[#94a3b8]">Materiál:</span>
                  <select
                    value={materialId}
                    onChange={(e) =>
                      setMaterialId(e.target.value as 'aw-6060' | 's355' | 'ti-6al4v' | 'epdm')
                    }
                    className="border border-[#2d3340] bg-[#14161c] px-2 py-1 text-xs text-[#f1f5f9]"
                  >
                    <option value="aw-6060">Al EN AW-6060 T66 (Cortizo Std)</option>
                    <option value="s355">Ocelová výztuha S355J2</option>
                    <option value="ti-6al4v">Titan Ti-6Al-4V (Spec. konzoly)</option>
                    <option value="epdm">Pryž EPDM / PA66 GF25</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div className="space-y-3 border border-[#2d3340] bg-[#181b22] p-4 lg:col-span-2">
                  <div className="flex items-center justify-between border-b border-[#2d3340] pb-2">
                    <div>
                      <div className="text-[10px] font-mono uppercase tracking-wider text-[#0098ff]">
                        {simResult.solverBadge}
                      </div>
                      <h3 className="text-sm font-bold text-[#f1f5f9]">{simResult.studyNameCs}</h3>
                    </div>
                    <span
                      className={`flex items-center gap-1 border px-2 py-0.5 text-[11px] font-bold ${
                        simResult.isCompliant
                          ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-300'
                          : 'border-rose-500/50 bg-rose-950/50 text-rose-300'
                      }`}
                    >
                      {simResult.isCompliant ? (
                        <ShieldCheck className="h-3.5 w-3.5" />
                      ) : (
                        <ShieldAlert className="h-3.5 w-3.5" />
                      )}
                      {simResult.isCompliant ? 'NORMA VYHOVUJE' : 'NUTNÉ ZESÍLENÍ'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="border border-[#2d3340] bg-[#14161c] p-3">
                      <div className="text-[10px] uppercase text-[#94a3b8]">
                        {simResult.primaryMetricLabel}
                      </div>
                      <div className="mt-1 font-mono text-base font-bold text-[#0098ff]">
                        {simResult.primaryMetricValue}
                      </div>
                    </div>
                    <div className="border border-[#2d3340] bg-[#14161c] p-3">
                      <div className="text-[10px] uppercase text-[#94a3b8]">
                        {simResult.secondaryMetricLabel}
                      </div>
                      <div className="mt-1 font-mono text-sm font-bold text-[#f1f5f9]">
                        {simResult.secondaryMetricValue}
                      </div>
                    </div>
                    <div className="border border-[#2d3340] bg-[#14161c] p-3">
                      <div className="text-[10px] uppercase text-[#94a3b8]">
                        Faktor bezpečnosti (SF)
                      </div>
                      <div
                        className={`mt-1 font-mono text-base font-bold ${
                          simResult.safetyFactor >= 1.25 ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {simResult.safetyFactor}×
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5 border border-[#2d3340] bg-[#14161c] p-3 text-xs">
                    <div className="text-[10px] font-bold uppercase text-[#94a3b8]">
                      Technický závěr řešiče ({simResult.nodesCount.toLocaleString('cs-CZ')} uzlů /{' '}
                      {simResult.elementsCount.toLocaleString('cs-CZ')} tetraedrů)
                    </div>
                    {simResult.insightsCs.map((line, i) => (
                      <div key={i} className="flex items-start gap-2 text-[#cbd5e1]">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0098ff]" />
                        <span>{line}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Live 3D WebGL Mapa napětí */}
                <div className="flex flex-col justify-between border border-[#2d3340] bg-[#181b22] p-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#f1f5f9]">
                      <Flame className="h-4 w-4 text-[#0098ff]" />
                      <span>3D WebGL Teplotní / MKP Mapa</span>
                    </div>
                    <p className="text-[11px] text-[#94a3b8]">
                      Aktivujte živé barevné mapování napětí, tepelných zón nebo modálního kmitání
                      přímo na 3D modelu zimní zahrady.
                    </p>

                    <div className="space-y-1.5">
                      {(
                        [
                          { id: 'stress', label: 'Napětí Von Mises (Modrá -> Červená)' },
                          { id: 'thermal', label: 'Tepelné izotermy (Exteriér -> Interiér)' },
                          { id: 'modal', label: 'Modální uzly kmitání krokví' },
                          { id: 'none', label: 'Vypnout MKP mapu (Standardní RAL povrch)' },
                        ] as const
                      ).map((hm) => (
                        <button
                          key={hm.id}
                          type="button"
                          onClick={() => onChangeHeatmapMode(hm.id)}
                          className={`flex w-full cursor-pointer items-center justify-between border px-3 py-2 text-left text-[11px] font-medium ${
                            heatmapMode === hm.id
                              ? 'border-[#0098ff] bg-[#1c2536] text-[#0098ff]'
                              : 'border-[#2d3340] bg-[#14161c] text-[#cbd5e1] hover:border-[#0098ff]'
                          }`}
                        >
                          <span>{hm.label}</span>
                          {heatmapMode === hm.id && <span>AKTIVNÍ</span>}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Legenda škály */}
                  <div className="mt-4 border border-[#2d3340] bg-[#14161c] p-2.5 text-[10px]">
                    <div className="mb-1 flex justify-between font-mono text-[#94a3b8]">
                      <span>MIN (Bezpečné)</span>
                      <span>STŘED</span>
                      <span>MAX (Špička)</span>
                    </div>
                    <div className="h-2.5 w-full bg-gradient-to-r from-[#2563eb] via-[#22c55e] to-[#ef4444]" />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 3. GENERATIVE DESIGN */}
          {mode === 'generative' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 border border-[#2d3340] bg-[#181b22] p-3 md:grid-cols-3">
                <label className="space-y-1 text-xs">
                  <span className="text-[10px] font-bold uppercase text-[#94a3b8]">
                    Výrobní technologie (Constraints)
                  </span>
                  <select
                    value={mfgMethod}
                    onChange={(e) =>
                      setMfgMethod(
                        e.target.value as 'extrusion-cnc' | '5-axis-milling' | 'additive-hybrid',
                      )
                    }
                    className="w-full border border-[#2d3340] bg-[#14161c] px-2.5 py-1.5 text-xs text-[#f1f5f9]"
                  >
                    <option value="extrusion-cnc">CNC dělení profilů + Lisování (Std)</option>
                    <option value="5-axis-milling">5-osé frézování uzlů a patek</option>
                    <option value="additive-hybrid">Aditivní bionické styčníky + Extruze</option>
                  </select>
                </label>

                <label className="space-y-1 text-xs">
                  <span className="text-[10px] font-bold uppercase text-[#94a3b8]">
                    Cíl optimalizace (Pareto Priority)
                  </span>
                  <select
                    value={optimizeFor}
                    onChange={(e) =>
                      setOptimizeFor(e.target.value as 'weight' | 'stiffness' | 'cost')
                    }
                    className="w-full border border-[#2d3340] bg-[#14161c] px-2.5 py-1.5 text-xs text-[#f1f5f9]"
                  >
                    <option value="stiffness">Maximální tuhost / Bezpečnost sněhu</option>
                    <option value="weight">Minimální hmotnost hliníku (kg)</option>
                    <option value="cost">Nejnižší výrobní náklady (CZK)</option>
                  </select>
                </label>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => setPreserveMounts((v) => !v)}
                    className={`flex w-full cursor-pointer items-center justify-between border px-3 py-1.5 text-xs font-semibold ${
                      preserveMounts
                        ? 'border-[#0098ff] bg-[#1c2536] text-[#0098ff]'
                        : 'border-[#2d3340] bg-[#14161c] text-[#94a3b8]'
                    }`}
                  >
                    <span>Zachovat kotevní zóny (Preserve Geometry)</span>
                    <span>{preserveMounts ? 'ZAP' : 'VYP'}</span>
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto border border-[#2d3340] bg-[#181b22]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-[#2d3340] bg-[#1c2027] text-[10px] uppercase text-[#94a3b8]">
                    <tr>
                      <th className="px-3 py-2">Konstrukční řešení (Outcome)</th>
                      <th className="px-3 py-2">Materiál &amp; Technologie</th>
                      <th className="px-3 py-2 text-right">Hmotnost Al</th>
                      <th className="px-3 py-2 text-right">Průhyb</th>
                      <th className="px-3 py-2 text-right">Bezpečnost</th>
                      <th className="px-3 py-2 text-right">Odhad ceny</th>
                      <th className="px-3 py-2 text-right">Akce</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#242934]">
                    {genOutcomes.map((out) => (
                      <tr key={out.id} className="hover:bg-[#1c2027]">
                        <td className="px-3 py-2.5 font-semibold text-[#f1f5f9]">
                          <div className="flex items-center gap-1.5">
                            <Sparkles className="h-3.5 w-3.5 text-[#0098ff]" />
                            <span>{out.nameCs}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-[#94a3b8]">
                          <div>{out.materialLabel}</div>
                          <div className="text-[10px] text-[#64748b]">{out.manufacturingMethod}</div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono">{out.weightKg} kg</td>
                        <td className="px-3 py-2.5 text-right font-mono">{out.maxDeflectionMm} mm</td>
                        <td className="px-3 py-2.5 text-right font-mono text-emerald-400">
                          {out.safetyFactor}×
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold text-[#f1f5f9]">
                          {out.estimatedCostCzk.toLocaleString('cs-CZ')} Kč
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              onApplyParams(out.recommendedParams);
                              onClose();
                            }}
                            className="cursor-pointer border border-[#0098ff] bg-[#1c2536] px-2.5 py-1 text-[11px] font-bold text-[#0098ff] hover:bg-[#0098ff] hover:text-white"
                          >
                            Aplikovat do 3D
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. ELECTRONICS (ECAD / MCAD PCB CONTROLLER) */}
          {mode === 'electronics' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border border-[#2d3340] bg-[#181b22] p-3">
                <div>
                  <div className="text-[10px] font-mono uppercase text-[#0098ff]">
                    {pcbSpec.boardName} · {pcbSpec.dimensionsMm}
                  </div>
                  <div className="text-xs font-bold text-[#f1f5f9]">
                    Řídicí jednotka 24V LED krokví ({pcbSpec.ledTotalWatts} W) + Somfy IO pohony (PSU{' '}
                    {pcbSpec.psuCapacityWatts} W)
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'schematic', label: 'Schéma & Netlist' },
                      { id: 'pcb', label: '2D PCB Návrh & DRC' },
                      { id: 'spice', label: 'SPICE Transient' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setPcbTab(t.id)}
                      className={`cursor-pointer border px-2.5 py-1 text-[11px] font-semibold ${
                        pcbTab === t.id
                          ? 'border-[#0098ff] bg-[#0098ff] text-white'
                          : 'border-[#2d3340] bg-[#14161c] text-[#94a3b8]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={handleDownloadNetlist}
                    className="flex cursor-pointer items-center gap-1 border border-[#2d3340] bg-[#1c2027] px-2.5 py-1 text-[11px] font-semibold text-[#cbd5e1] hover:border-[#0098ff]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export Netlist</span>
                  </button>
                </div>
              </div>

              {pcbTab === 'schematic' && (
                <div className="overflow-x-auto border border-[#2d3340] bg-[#181b22]">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="border-b border-[#2d3340] bg-[#1c2027] text-[10px] uppercase text-[#94a3b8]">
                      <tr>
                        <th className="px-3 py-2">Signálová síť (Net)</th>
                        <th className="px-3 py-2">Napětí</th>
                        <th className="px-3 py-2">Šířka spoje (IPC-2221)</th>
                        <th className="px-3 py-2">Funkce v zimní zahradě</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#242934]">
                      {pcbSpec.nets.map((net) => (
                        <tr key={net.name}>
                          <td className="px-3 py-2.5 font-mono font-bold text-[#0098ff]">{net.name}</td>
                          <td className="px-3 py-2.5 font-mono text-[#f1f5f9]">{net.voltage}</td>
                          <td className="px-3 py-2.5 font-mono text-emerald-400">{net.traceWidthMm}</td>
                          <td className="px-3 py-2.5 text-[#cbd5e1]">{net.purposeCs}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {pcbTab === 'pcb' && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                  <div className="border border-[#2d3340] bg-[#0f1318] p-3 lg:col-span-2">
                    <svg viewBox="0 0 560 320" className="h-64 w-full" role="img" aria-label="2D PCB Layout">
                      {/* Deska FR4 */}
                      <rect x="30" y="25" width="500" height="270" fill="#113825" stroke="#22c55e" strokeWidth="2" />
                      {/* Montážní otvory */}
                      {[
                        [48, 43],
                        [512, 43],
                        [48, 277],
                        [512, 277],
                      ].map(([cx, cy], idx) => (
                        <g key={idx}>
                          <circle cx={cx} cy={cy} r="7" fill="#d97706" />
                          <circle cx={cx} cy={cy} r="3.5" fill="#0f1318" />
                        </g>
                      ))}
                      {/* Měděné spoje */}
                      <polyline points="110,95 230,95 260,130" fill="none" stroke="#ef4444" strokeWidth="4" />
                      <polyline points="260,165 360,165 440,120" fill="none" stroke="#0098ff" strokeWidth="2.5" />
                      <polyline points="260,185 360,185 440,210" fill="none" stroke="#0098ff" strokeWidth="2.5" />
                      <polyline points="110,220 220,220 260,195" fill="none" stroke="#f59e0b" strokeWidth="2" />
                      {/* Součástky */}
                      <rect x="65" y="70" width="75" height="55" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.5" />
                      <text x="102" y="102" textAnchor="middle" fill="#f1f5f9" fontSize="10" fontFamily="monospace">
                        24V PSU IN
                      </text>

                      <rect x="235" y="120" width="85" height="85" fill="#0f172a" stroke="#0098ff" strokeWidth="2" />
                      <text x="277" y="160" textAnchor="middle" fill="#0098ff" fontSize="10" fontWeight="bold" fontFamily="monospace">
                        STM32F4
                      </text>
                      <text x="277" y="176" textAnchor="middle" fill="#94a3b8" fontSize="8" fontFamily="monospace">
                        MCU CTRL
                      </text>

                      <rect x="410" y="75" width="90" height="80" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.5" />
                      <text x="455" y="112" textAnchor="middle" fill="#f1f5f9" fontSize="9.5" fontFamily="monospace">
                        8× LED PWM
                      </text>
                      <text x="455" y="127" textAnchor="middle" fill="#22c55e" fontSize="8.5" fontFamily="monospace">
                        {pcbSpec.ledTotalWatts} W MAX
                      </text>

                      <rect x="410" y="180" width="90" height="65" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.5" />
                      <text x="455" y="210" textAnchor="middle" fill="#f1f5f9" fontSize="9.5" fontFamily="monospace">
                        SOMFY RS485
                      </text>
                      <text x="455" y="225" textAnchor="middle" fill="#94a3b8" fontSize="8" fontFamily="monospace">
                        3× MOTOR IO
                      </text>
                    </svg>
                  </div>
                  <div className="space-y-2.5 border border-[#2d3340] bg-[#181b22] p-3 text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-emerald-400">
                      <Zap className="h-4 w-4" />
                      <span>DRC Kontrola: {pcbSpec.drcPassed ? '0 CHYB (PASS)' : 'CHYBA'}</span>
                    </div>
                    <div className="font-mono text-[11px] text-[#94a3b8]">
                      Min. izolační mezera: 0.20 mm<br />
                      Vrstvy mědi: {pcbSpec.layerCount} (2 oz Cu)<br />
                      Krytí do exteriérového sloupku: IP65
                    </div>
                    <div className="border-t border-[#2d3340] pt-2.5">
                      <div className="mb-1.5 text-[10px] font-bold uppercase text-[#0098ff]">
                        Knihovna součástek (.LBR)
                      </div>
                      <label className="flex cursor-pointer items-center gap-1.5 border border-dashed border-[#0098ff]/60 bg-[#14161c] p-2 text-[11px] hover:bg-[#1c2536]">
                        <Upload className="h-3.5 w-3.5 shrink-0 text-[#0098ff]" />
                        <span>Nahrát knihovnu EAGLE/Fusion (.lbr)</span>
                        <input
                          type="file"
                          accept=".lbr,.xml"
                          onChange={handleLbrFileUpload}
                          className="hidden"
                        />
                      </label>
                      {importedLbr && (
                        <div className="mt-2 border border-emerald-500/40 bg-emerald-950/30 p-2 font-mono text-[10px] text-emerald-300">
                          <div>
                            {importedLbr.fileName} · {importedLbr.devices.length} součástek ·{' '}
                            {importedLbr.packages.length} pouzder ({importedLbr.totalPadsAndSmds} padů/SMD)
                          </div>
                          {importedLbr.devices.slice(0, 4).map((d) => (
                            <div key={d.name} className="text-[#cbd5e1]">
                              • {d.name} ({d.padOrSmdCount} pinů)
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {pcbTab === 'spice' && (
                <div className="border border-[#2d3340] bg-[#181b22] p-4">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-bold text-[#f1f5f9]">
                      SPICE Přechodová charakteristika při zapnutí LED a motorů (0–110 ms)
                    </span>
                    <span className="font-mono text-[#0098ff]">
                      Špička proudu: {pcbSpec.spiceSamples[0]?.iTotalA} A @ {pcbSpec.spiceSamples[0]?.vBusV} V
                    </span>
                  </div>
                  <svg viewBox="0 0 600 180" className="h-44 w-full border border-[#2d3340] bg-[#0f1318]">
                    {/* Mřížka */}
                    {[40, 80, 120].map((y) => (
                      <line key={y} x1="30" y1={y} x2="580" y2={y} stroke="#1f2937" strokeWidth="1" />
                    ))}
                    {/* Křivka proudu I (A) */}
                    <polyline
                      fill="none"
                      stroke="#0098ff"
                      strokeWidth="2.5"
                      points={pcbSpec.spiceSamples
                        .map((s, idx) => {
                          const x = 40 + idx * 48;
                          const y = Math.max(15, 160 - s.iTotalA * 10);
                          return `${x},${y}`;
                        })
                        .join(' ')}
                    />
                    {/* Křivka napětí V_bus */}
                    <polyline
                      fill="none"
                      stroke="#22c55e"
                      strokeWidth="2"
                      strokeDasharray="4 2"
                      points={pcbSpec.spiceSamples
                        .map((s, idx) => {
                          const x = 40 + idx * 48;
                          const y = Math.max(15, 160 - (s.vBusV - 20) * 28);
                          return `${x},${y}`;
                        })
                        .join(' ')}
                    />
                  </svg>
                  <div className="mt-2 flex gap-4 font-mono text-[10px] text-[#94a3b8]">
                    <span className="text-[#0098ff]">━━ Proud zátěže I_total (A)</span>
                    <span className="text-[#22c55e]">- - Napětí sběrnice V_bus (24V DC)</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 5. DESIGN & MANUFACTURE SUB-TOOLS (FORM, SHEET METAL, MESH, SURFACE, ASSEMBLE, CAM) */}
          {mode === 'design-tool' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1.5 border border-[#2d3340] bg-[#181b22] p-2.5">
                {(
                  [
                    { id: 'form', label: 'FORM (T-Splines)' },
                    { id: 'surface', label: 'SURFACE (Plochy)' },
                    { id: 'sheet-metal', label: 'SHEET METAL (Plech)' },
                    { id: 'mesh', label: 'MESH (STL / OBJ)' },
                    { id: 'assemble', label: 'ASSEMBLE (Vazby)' },
                    { id: 'manufacture-cam', label: 'CAM (2D/3D/5X)' },
                    { id: 'configurations', label: 'KONFIGURACE & CANVAS' },
                    { id: 'autocad-2d', label: 'AUTOCAD 2D & HLADINY' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeSubTool(item.id)}
                    className={`cursor-pointer border px-3 py-1 text-[11px] font-bold ${
                      subTool === item.id
                        ? 'border-[#0098ff] bg-[#1c2536] text-[#0098ff]'
                        : 'border-[#2d3340] bg-[#14161c] text-[#94a3b8] hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {subTool === 'form' && (
                <div className="grid grid-cols-1 gap-4 border border-[#2d3340] bg-[#181b22] p-4 md:grid-cols-2">
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold uppercase text-[#0098ff]">
                      Organické T-Splines tvarování střechy a křivek (Edit Form / Crease / Symmetry)
                    </h3>
                    <label className="block space-y-1 text-xs">
                      <span className="flex justify-between">
                        <span>Vzepětí hřebene H2 (Camber)</span>
                        <strong className="font-mono text-[#0098ff]">{params.ridgeHeightMm} mm</strong>
                      </span>
                      <input
                        type="range"
                        min={params.frontHeightMm + 300}
                        max={4600}
                        step={50}
                        value={params.ridgeHeightMm}
                        onChange={(e) => onApplyParams({ ridgeHeightMm: Number(e.target.value) })}
                        className="w-full accent-[#0098ff]"
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="flex justify-between">
                        <span>Symetrické dělení T-Spline krokví</span>
                        <strong className="font-mono text-[#0098ff]">{params.rafterCount} polí</strong>
                      </span>
                      <input
                        type="range"
                        min={4}
                        max={16}
                        step={2}
                        value={params.rafterCount}
                        onChange={(e) => onApplyParams({ rafterCount: Number(e.target.value) })}
                        className="w-full accent-[#0098ff]"
                      />
                    </label>
                  </div>

                  <div className="flex flex-col justify-between border border-[#2d3340] bg-[#14161c] p-3 text-xs">
                    <p className="text-[11px] text-[#94a3b8]">
                      Přepněte 3D zobrazení na klecovou T-Spline síť (Wireframe), upravte vzepětí střechy
                      a tlačítkem <strong>Finish Form</strong> převeďte plochy zpět na parametrické B-Rep těleso.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onChangeDisplayStyle(displayStyle === 'wireframe' ? 'shaded-edges' : 'wireframe')
                        }
                        className="cursor-pointer border border-[#2d3340] bg-[#1c2027] px-3 py-1.5 font-semibold text-[#cbd5e1] hover:border-[#0098ff]"
                      >
                        {displayStyle === 'wireframe' ? 'Zobrazit B-Rep Stín' : 'Zobrazit T-Spline Síť'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onChangeDisplayStyle('shaded-edges');
                          onExecuteDagAction('run_integrity_check');
                        }}
                        className="cursor-pointer border border-[#0098ff] bg-[#0098ff] px-3 py-1.5 font-bold text-white"
                      >
                        Finish Form → Převést na B-Rep
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {subTool === 'sheet-metal' && (
                <div className="grid grid-cols-1 gap-4 border border-[#2d3340] bg-[#181b22] p-4 md:grid-cols-2">
                  <div className="space-y-3 text-xs">
                    <h3 className="font-bold uppercase text-[#0098ff]">
                      Pravidla plechu pro klempířské atiky, okapnice a kryty žlabu (COR 2000)
                    </h3>
                    <div className="grid grid-cols-3 gap-2">
                      <label className="space-y-1">
                        <span className="text-[10px] text-[#94a3b8]">Tloušťka Al (mm)</span>
                        <select
                          value={sheetThicknessMm}
                          onChange={(e) => setSheetThicknessMm(Number(e.target.value) as 2 | 3)}
                          className="w-full border border-[#2d3340] bg-[#14161c] px-2 py-1"
                        >
                          <option value={2}>2.0 mm (AW-5754)</option>
                          <option value={3}>3.0 mm (AW-5754)</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] text-[#94a3b8]">K-Faktor ohybu</span>
                        <input
                          type="number"
                          step={0.01}
                          min={0.25}
                          max={0.5}
                          value={kFactor}
                          onChange={(e) => setKFactor(Number(e.target.value) || 0.41)}
                          className="w-full border border-[#2d3340] bg-[#14161c] px-2 py-1 font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] text-[#94a3b8]">Rádius ohybu (mm)</span>
                        <input
                          type="number"
                          step={0.5}
                          min={1}
                          max={10}
                          value={bendRadiusMm}
                          onChange={(e) => setBendRadiusMm(Number(e.target.value) || 2.5)}
                          className="w-full border border-[#2d3340] bg-[#14161c] px-2 py-1 font-mono"
                        />
                      </label>
                    </div>
                  </div>
                  <div className="flex flex-col justify-between border border-[#2d3340] bg-[#14161c] p-3 text-xs">
                    <div className="font-mono text-[11px] text-[#cbd5e1]">
                      Přídavek na ohyb 90° (BA):{' '}
                      <strong className="text-[#0098ff]">{kFactorBendAllowanceMm} mm</strong>
                      <div className="mt-1 text-[#94a3b8]">
                        Rozvinutá délka okapnice pro šířku {params.widthMm} mm: 1 ks × {params.widthMm} ×{' '}
                        {Math.round(185 + kFactorBendAllowanceMm * 2)} mm
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenCncModal('dxf')}
                      className="mt-3 flex w-fit cursor-pointer items-center gap-1.5 border border-[#0098ff] bg-[#1c2536] px-3 py-1.5 font-bold text-[#0098ff] hover:bg-[#0098ff] hover:text-white"
                    >
                      <Scissors className="h-3.5 w-3.5" />
                      <span>Create Flat Pattern &amp; Export DXF</span>
                    </button>
                  </div>
                </div>
              )}

              {subTool === 'mesh' && (
                <div className="grid grid-cols-1 gap-4 border border-[#2d3340] bg-[#181b22] p-4 md:grid-cols-2">
                  <div className="space-y-3 text-xs">
                    <h3 className="font-bold uppercase text-[#0098ff]">
                      Import 3D CAD &amp; Sítí (.STEP / .IGES / .STL / .OBJ / .3MF / .F3D)
                    </h3>
                    <label className="flex cursor-pointer items-center gap-2 border border-dashed border-[#0098ff]/60 bg-[#14161c] p-3 hover:bg-[#1c2536]">
                      <Upload className="h-4 w-4 shrink-0 text-[#0098ff]" />
                      <span>Nahrát externí 3D model (.STEP, .STP, .IGES, .STL, .3MF, .OBJ, .F3D, .F3Z)</span>
                      <input
                        type="file"
                        accept=".step,.stp,.iges,.igs,.stl,.obj,.3mf,.f3d,.f3z"
                        onChange={handleMeshFileUpload}
                        className="hidden"
                      />
                    </label>
                    {importedMeshInfo ? (
                      <div className="border border-emerald-500/40 bg-emerald-950/30 p-2.5 font-mono text-[11px] text-emerald-300">
                        <div>{importedMeshInfo.fileName} · {importedMeshInfo.schemaOrUnit}</div>
                        <div className="mt-0.5 text-[#cbd5e1]">
                          {importedMeshInfo.summaryCs} · {importedMeshInfo.sizeKb} kB ·{' '}
                          {importedMeshInfo.watertight ? 'Validní těleso / síť' : 'Vyžaduje kontrolu hran'}
                        </div>
                      </div>
                    ) : (
                      <div className="border border-[#2d3340] bg-[#14161c] p-2.5 font-mono text-[11px] text-[#94a3b8]">
                        Aktivní síťová scéna: 3D terén, fasáda domu a Cortizo profily (STEP/STL připraveno).
                      </div>
                    )}
                  </div>

                  <div className="space-y-3 border border-[#2d3340] bg-[#14161c] p-3 text-xs">
                    <label className="block space-y-1">
                      <span className="flex justify-between text-[#94a3b8]">
                        <span>Plane Cut / Výška rovinného řezu</span>
                        <strong className="font-mono text-[#0098ff]">{meshPlaneCutMm} mm</strong>
                      </span>
                      <input
                        type="range"
                        min={200}
                        max={3000}
                        step={50}
                        value={meshPlaneCutMm}
                        onChange={(e) => setMeshPlaneCutMm(Number(e.target.value))}
                        className="w-full accent-[#0098ff]"
                      />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onChangeDisplayStyle('wireframe')}
                        className="cursor-pointer border border-[#2d3340] bg-[#1c2027] px-3 py-1.5 font-semibold"
                      >
                        Zobrazit Remesh Trojúhelníky
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onChangeDisplayStyle('shaded-edges');
                          onExecuteDagAction('run_integrity_check');
                        }}
                        className="cursor-pointer border border-[#0098ff] bg-[#0098ff] px-3 py-1.5 font-bold text-white"
                      >
                        Convert Mesh → Prismatic B-Rep
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {subTool === 'surface' && (
                <div className="grid grid-cols-1 gap-4 border border-[#2d3340] bg-[#181b22] p-4 md:grid-cols-2">
                  <div className="space-y-2.5 text-xs">
                    <h3 className="font-bold uppercase text-[#0098ff]">
                      Plošné modelování zasklení a napojení (Patch / Ruled / Stitch / Thicken)
                    </h3>
                    <p className="text-[11px] text-[#94a3b8]">
                      Sklon střešní roviny:{' '}
                      <strong className="font-mono text-[#f1f5f9]">
                        {Math.round(
                          (Math.atan((params.ridgeHeightMm - params.frontHeightMm) / params.depthMm) * 180) /
                            Math.PI *
                            10,
                        ) / 10}
                        °
                      </strong>{' '}
                      · Odsazení těsnící spáry EPDM: 5.0 mm po obvodu tabulí.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onExecuteDagAction('surface_roof_slope')}
                        className="cursor-pointer border border-[#0098ff] bg-[#1c2536] px-3 py-1.5 font-semibold text-[#0098ff]"
                      >
                        Patch &amp; Zvýraznit spádovou plochu
                      </button>
                      <button
                        type="button"
                        onClick={() => onExecuteDagAction('insert_epdm_gasket')}
                        className="cursor-pointer border border-[#2d3340] bg-[#14161c] px-3 py-1.5 font-semibold"
                      >
                        Offset &amp; Stitch EPDM těsnění
                      </button>
                    </div>
                  </div>
                  <div className="space-y-2 border border-[#2d3340] bg-[#14161c] p-3 text-xs">
                    <div className="font-semibold text-[#f1f5f9]">
                      Thicken (Tloušťka skleněné plochy)
                    </div>
                    <select
                      value={params.glassType}
                      onChange={(e) =>
                        onApplyParams({
                          glassType: e.target.value as WinterGardenParams['glassType'],
                        })
                      }
                      className="w-full border border-[#2d3340] bg-[#181b22] px-2.5 py-1.5"
                    >
                      <option value="double-tempered">Dvojsklo 44.2 ESG/VSG (32 mm)</option>
                      <option value="triple-vsg">Trojsklo 44.2+4+44.2 (48 mm)</option>
                      <option value="solar-control">Protisluneční SunGuard 70/37 (44 mm)</option>
                    </select>
                  </div>
                </div>
              )}

              {subTool === 'assemble' && (
                <div className="grid grid-cols-1 gap-4 border border-[#2d3340] bg-[#181b22] p-4 lg:grid-cols-3">
                  <div className="space-y-2 border border-[#2d3340] bg-[#14161c] p-3 lg:col-span-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase text-[#0098ff]">
                        Kinematické vazby sestavy (Fusion 360 Joints)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const res = validateCamAndMrpIntegrity(params);
                          setInterferenceSummary(
                            res.approved
                              ? 'Interference Check PASS: 0 kolizí mezi krokvemi, křídly COR 4200 a kotevními patkami.'
                              : `Varování kolize / normy: ${res.blockers_cs.join(' · ')}`,
                          );
                        }}
                        className="cursor-pointer border border-[#0098ff] bg-[#1c2536] px-2.5 py-1 text-[11px] font-bold text-[#0098ff]"
                      >
                        Spustit Interference Check
                      </button>
                    </div>

                    <div className="divide-y divide-[#242934] text-xs">
                      {JOINT_TYPES.map((j) => (
                        <button
                          key={j.id}
                          type="button"
                          onClick={() => setSelectedJoint(j.id)}
                          className={`flex w-full cursor-pointer items-center justify-between px-2 py-2 text-left ${
                            selectedJoint === j.id ? 'bg-[#1c2536] text-[#0098ff]' : 'hover:bg-[#1c2027]'
                          }`}
                        >
                          <div>
                            <div className="font-semibold">{j.label}</div>
                            <div className="text-[10px] text-[#94a3b8]">{j.part}</div>
                          </div>
                          <span className="font-mono text-[10px] text-[#cbd5e1]">{j.status}</span>
                        </button>
                      ))}
                    </div>
                    {interferenceSummary && (
                      <div className="border border-emerald-500/40 bg-emerald-950/30 p-2 text-[11px] text-emerald-300">
                        {interferenceSummary}
                      </div>
                    )}
                  </div>

                  <div className="space-y-3 border border-[#2d3340] bg-[#14161c] p-3 text-xs">
                    <div className="flex items-center gap-1.5 font-bold uppercase text-[#f1f5f9]">
                      <Play className="h-3.5 w-3.5 text-[#0098ff]" />
                      <span>Test chodu vazeb (Motion Link)</span>
                    </div>
                    <label className="block space-y-1">
                      <span className="flex justify-between text-[#94a3b8]">
                        <span>Slider COR 4200 ({Math.round((params.sliderOpenRatio ?? 0) * 100)} %)</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round((params.sliderOpenRatio ?? 0) * 100)}
                        onChange={(e) =>
                          onUpdateKinematics({ sliderOpenRatio: Number(e.target.value) / 100 })
                        }
                        className="w-full accent-[#0098ff]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="flex justify-between text-[#94a3b8]">
                        <span>Revolute Světlík ({Math.round((params.ventOpenRatio ?? 0) * 100)} %)</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round((params.ventOpenRatio ?? 0) * 100)}
                        onChange={(e) =>
                          onUpdateKinematics({ ventOpenRatio: Number(e.target.value) / 100 })
                        }
                        className="w-full accent-[#0098ff]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="flex justify-between text-[#94a3b8]">
                        <span>ZIP Screeny ({Math.round((params.screenBlindRatio ?? 0) * 100)} %)</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round((params.screenBlindRatio ?? 0) * 100)}
                        onChange={(e) =>
                          onUpdateKinematics({ screenBlindRatio: Number(e.target.value) / 100 })
                        }
                        className="w-full accent-[#0098ff]"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={onOpenHardwareModal}
                      className="w-full cursor-pointer border border-[#2d3340] bg-[#1c2027] py-1.5 font-semibold text-[#cbd5e1] hover:border-[#0098ff]"
                    >
                      Otevřít katalog kování (McMaster/Cortizo)
                    </button>
                  </div>
                </div>
              )}

              {subTool === 'manufacture-cam' && (
                <div className="grid grid-cols-1 gap-4 border border-[#2d3340] bg-[#181b22] p-4 lg:grid-cols-3">
                  <div className="divide-y divide-[#242934] border border-[#2d3340] bg-[#14161c] lg:col-span-2">
                    {CAM_STRATEGIES.map((cam) => (
                      <button
                        key={cam.id}
                        type="button"
                        onClick={() => setSelectedCamId(cam.id)}
                        className={`flex w-full cursor-pointer items-start justify-between gap-3 p-3 text-left ${
                          selectedCamId === cam.id ? 'bg-[#1c2536]' : 'hover:bg-[#1c2027]'
                        }`}
                      >
                        <div>
                          <div className="text-[10px] font-bold uppercase text-[#0098ff]">
                            {cam.group}
                          </div>
                          <div className="text-xs font-bold text-[#f1f5f9]">{cam.name}</div>
                          <div className="mt-0.5 text-[11px] text-[#94a3b8]">{cam.detail}</div>
                        </div>
                        <span className="shrink-0 font-mono text-[10px] text-[#cbd5e1]">{cam.tool}</span>
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-col justify-between border border-[#2d3340] bg-[#14161c] p-3 text-xs">
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-1.5 font-bold uppercase text-[#0098ff]">
                        <Wrench className="h-3.5 w-3.5" />
                        <span>Postprocesor (.CPS) &amp; Tool Library (.TOOLS)</span>
                      </div>
                      <p className="text-[11px] text-[#94a3b8]">
                        Výchozí stroje Emmegi 5X / Pressta Eisele / Graule jsou již integrované, nebo si nahrajte
                        vlastní postprocesor (.cps) a knihovnu nástrojů (.tools).
                      </p>

                      <div className="grid grid-cols-1 gap-1.5">
                        <label className="flex cursor-pointer items-center gap-1.5 border border-dashed border-[#0098ff]/50 bg-[#181b22] px-2.5 py-1.5 text-[11px] hover:bg-[#1c2536]">
                          <Upload className="h-3.5 w-3.5 shrink-0 text-[#0098ff]" />
                          <span>Nahrát CNC Postprocesor (.cps)</span>
                          <input type="file" accept=".cps,.js" onChange={handleCpsFileUpload} className="hidden" />
                        </label>
                        {importedCps && (
                          <div className="border border-emerald-500/40 bg-emerald-950/30 p-2 font-mono text-[10px] text-emerald-300">
                            {importedCps.description} ({importedCps.vendor}) · .{importedCps.extension} ·{' '}
                            {importedCps.supports5Axis ? '5X Aktivní' : '3X'} · tol {importedCps.toleranceMm} mm
                          </div>
                        )}

                        <label className="flex cursor-pointer items-center gap-1.5 border border-dashed border-[#0098ff]/50 bg-[#181b22] px-2.5 py-1.5 text-[11px] hover:bg-[#1c2536]">
                          <Upload className="h-3.5 w-3.5 shrink-0 text-[#0098ff]" />
                          <span>Nahrát Knihovnu nástrojů (.tools / .csv)</span>
                          <input
                            type="file"
                            accept=".tools,.json,.csv,.tsv"
                            onChange={handleToolsFileUpload}
                            className="hidden"
                          />
                        </label>
                        {importedToolsLib && (
                          <div className="border border-emerald-500/40 bg-emerald-950/30 p-2 font-mono text-[10px] text-emerald-300">
                            <div>
                              {importedToolsLib.fileName}: {importedToolsLib.tools.length} nástrojů načteno
                            </div>
                            {importedToolsLib.tools.slice(0, 3).map((t) => (
                              <div key={t.toolNumber} className="text-[#cbd5e1]">
                                T{t.toolNumber}: {t.description} (Ø{t.diameterMm} mm · {t.flutes}Z · {t.spindleRpm} rpm)
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="mt-4 space-y-2">
                      <button
                        type="button"
                        onClick={() => onOpenCncModal('milling')}
                        className="w-full cursor-pointer border border-[#0098ff] bg-[#0098ff] py-2 font-bold text-white hover:bg-[#0080d8]"
                      >
                        Simulate &amp; Post Process (NC G-kód)
                      </button>
                      <button
                        type="button"
                        onClick={onOpenMrpModal}
                        className="w-full cursor-pointer border border-[#2d3340] bg-[#1c2027] py-2 font-semibold text-[#cbd5e1] hover:border-[#0098ff]"
                      >
                        Otevřít 1-Click Manufacturing Release (MRP)
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {subTool === 'configurations' && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                  <div className="space-y-3 border border-[#2d3340] bg-[#181b22] p-4 lg:col-span-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase text-[#0098ff]">
                        Tabulkové konfigurace sestavy (Fusion Configurations Table)
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          setConfigRows((prev) => [
                            ...prev,
                            {
                              id: `cfg-${Date.now()}`,
                              name: `Varianta ${params.widthMm}×${params.depthMm}`,
                              params: { ...params },
                              note: `Vlastní · ${params.finish.toUpperCase()}`,
                            },
                          ])
                        }
                        className="cursor-pointer border border-[#0098ff] bg-[#1c2536] px-2.5 py-1 text-[11px] font-bold text-[#0098ff]"
                      >
                        + Uložit aktuální stav jako variantu
                      </button>
                    </div>
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="border-b border-[#2d3340] bg-[#1c2027] text-[10px] uppercase text-[#94a3b8]">
                        <tr>
                          <th className="px-3 py-2">Konfigurace</th>
                          <th className="px-3 py-2">Rozměry (mm)</th>
                          <th className="px-3 py-2">Poznámka</th>
                          <th className="px-3 py-2 text-right">Akce</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#242934]">
                        {configRows.map((row) => (
                          <tr key={row.id} className="hover:bg-[#1c2027]">
                            <td className="px-3 py-2 font-bold text-[#f1f5f9]">{row.name}</td>
                            <td className="px-3 py-2 font-mono text-[#cbd5e1]">
                              {row.params.widthMm ?? params.widthMm} × {row.params.depthMm ?? params.depthMm}
                            </td>
                            <td className="px-3 py-2 text-[11px] text-[#94a3b8]">{row.note}</td>
                            <td className="px-3 py-2 text-right">
                              <button
                                type="button"
                                onClick={() => onApplyParams(row.params)}
                                className="cursor-pointer border border-[#0098ff] bg-[#1c2536] px-2.5 py-1 text-[11px] font-bold text-[#0098ff] hover:bg-[#0098ff] hover:text-white"
                              >
                                Přepnout
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="space-y-3 border border-[#2d3340] bg-[#181b22] p-4 text-xs">
                    <div className="font-bold uppercase text-[#0098ff]">
                      Canvas &amp; Kalibrace podkladu (Calibrate)
                    </div>
                    <p className="text-[11px] text-[#94a3b8]">
                      Nahrajte skicu nebo fotku stěny domu a zkalibrujte známou šířku referenční hrany pro přenos do 3D.
                    </p>
                    <label className="flex cursor-pointer items-center justify-center gap-2 border border-dashed border-[#0098ff]/60 bg-[#14161c] p-2.5 hover:bg-[#1c2536]">
                      <Upload className="h-4 w-4 text-[#0098ff]" />
                      <span>Nahrát podklad (PNG / JPG)</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setCanvasPreviewUrl(URL.createObjectURL(file));
                        }}
                        className="hidden"
                      />
                    </label>
                    {canvasPreviewUrl && (
                      <img
                        src={canvasPreviewUrl}
                        alt="Kalibrační podklad"
                        className="h-28 w-full border border-[#2d3340] object-cover"
                      />
                    )}
                    <label className="block space-y-1">
                      <span className="text-[10px] text-[#94a3b8]">Referenční délka hrany (mm):</span>
                      <input
                        type="number"
                        min={1800}
                        max={12000}
                        step={50}
                        value={calibrateRefMm}
                        onChange={(e) => setCalibrateRefMm(Number(e.target.value) || 4200)}
                        className="w-full border border-[#2d3340] bg-[#14161c] px-2.5 py-1 font-mono"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => onApplyParams({ widthMm: Math.min(12000, Math.max(1800, calibrateRefMm)) })}
                      className="w-full cursor-pointer border border-[#0098ff] bg-[#0098ff] py-1.5 font-bold text-white"
                    >
                      Zkalibrovat &amp; Nastavit šířku 3D
                    </button>
                  </div>
                </div>
              )}

              {subTool === 'autocad-2d' && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                  <div className="space-y-2 border border-[#2d3340] bg-[#0b0f17] p-3 lg:col-span-2">
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#94a3b8]">
                      <span>AutoCAD 2D Model Space · DWG/DXF Půdorys ({params.widthMm} × {params.depthMm} mm)</span>
                      <button
                        type="button"
                        onClick={() => onOpenCncModal('dxf')}
                        className="cursor-pointer border border-[#22c55e] bg-[#0f291e] px-2.5 py-0.5 text-[10.5px] font-bold text-[#22c55e]"
                      >
                        Export DXF / DWG podklad
                      </button>
                    </div>
                    <svg viewBox="0 0 560 320" className="h-64 w-full border border-[#1f2937] bg-[#05080f]">
                      {/* Grid */}
                      {[80, 160, 240].map((y) => (
                        <line key={y} x1="0" y1={y} x2="560" y2={y} stroke="#111827" strokeWidth="1" />
                      ))}
                      {/* A-WALL Nosná stěna domu */}
                      {acadLayers.wall && (
                        <g>
                          <rect x="70" y="35" width="420" height="24" fill="#334155" stroke="#94a3b8" strokeWidth="1.2" />
                          <text x="280" y="51" textAnchor="middle" fill="#cbd5e1" fontSize="9" fontFamily="monospace">
                            A-WALL · OBVODOVÁ ZEĎ STÁVAJÍCÍHO DOMU
                          </text>
                        </g>
                      )}
                      {/* A-COR70 Rámy a krokve */}
                      {acadLayers.profiles && (
                        <g>
                          <rect x="85" y="59" width="390" height="190" fill="none" stroke="#38bdf8" strokeWidth="3" />
                          {Array.from({ length: Math.min(12, params.rafterCount) }).map((_, i, arr) => {
                            const x = 85 + (390 / Math.max(1, arr.length - 1)) * i;
                            return (
                              <line
                                key={i}
                                x1={x}
                                y1="59"
                                x2={x}
                                y2="249"
                                stroke="#0284c7"
                                strokeWidth="1.2"
                                strokeDasharray="6 3"
                              />
                            );
                          })}
                          {/* Dynamický blok dveří Millennium */}
                          <path
                            d={
                              acadDoorFlip
                                ? 'M 475 130 L 420 130 A 55 55 0 0 1 475 185'
                                : 'M 475 185 L 420 185 A 55 55 0 0 0 475 130'
                            }
                            fill="none"
                            stroke="#facc15"
                            strokeWidth="1.4"
                          />
                        </g>
                      )}
                      {/* A-GLAZ Zasklení */}
                      {acadLayers.glass && (
                        <rect x="92" y="244" width="376" height="8" fill="#22d3ee" fillOpacity="0.45" />
                      )}
                      {/* A-ELEC LED & Somfy */}
                      {acadLayers.elec && (
                        <g>
                          <line x1="90" y1="72" x2="470" y2="72" stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="2 3" />
                          <circle cx="95" cy="72" r="5" fill="#f59e0b" />
                          <text x="106" y="75" fill="#f59e0b" fontSize="8.5" fontFamily="monospace">
                            24V LED + SOMFY IO
                          </text>
                        </g>
                      )}
                      {/* A-ANNO Kóty */}
                      {acadLayers.dims && (
                        <g>
                          <line x1="85" y1="275" x2="475" y2="275" stroke="#22c55e" strokeWidth="1.2" />
                          <text x="280" y="290" textAnchor="middle" fill="#22c55e" fontSize="11" fontFamily="monospace">
                            {params.widthMm} mm (ŠÍŘKA SESTAVY)
                          </text>
                          <line x1="55" y1="59" x2="55" y2="249" stroke="#22c55e" strokeWidth="1.2" />
                          <text
                            x="44"
                            y="154"
                            textAnchor="middle"
                            fill="#22c55e"
                            fontSize="10"
                            fontFamily="monospace"
                            transform="rotate(-90 44 154)"
                          >
                            {params.depthMm} mm
                          </text>
                        </g>
                      )}
                    </svg>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const cmd = acadCommand.trim().toUpperCase();
                        if (cmd === 'DXF') onOpenCncModal('dxf');
                        else if (cmd === 'DOOR FLIP') {
                          setAcadDoorFlip((f) => !f);
                          setAcadLog('Dynamický blok dveří Millennium: orientace křídla otočena.');
                        } else if (cmd === 'LAYER ALL') {
                          setAcadLayers({ wall: true, profiles: true, glass: true, elec: true, dims: true });
                          setAcadLog('Všechny hladiny (A-WALL..A-ANNO) zapnuty.');
                        } else if (cmd) {
                          setAcadLog(`AutoCAD Příkaz "${cmd}" zpracován.`);
                        }
                        setAcadCommand('');
                      }}
                      className="flex gap-2"
                    >
                      <input
                        type="text"
                        placeholder="Příkazový řádek (např. DOOR FLIP, LAYER ALL, DXF)..."
                        value={acadCommand}
                        onChange={(e) => setAcadCommand(e.target.value)}
                        className="flex-1 border border-[#2d3340] bg-[#14161c] px-2.5 py-1 font-mono text-[11px] text-[#22c55e]"
                      />
                      <button
                        type="submit"
                        className="cursor-pointer border border-[#0098ff] bg-[#1c2536] px-3 py-1 font-mono text-[11px] font-bold text-[#0098ff]"
                      >
                        ENTER
                      </button>
                    </form>
                    <div className="font-mono text-[10px] text-[#64748b]">{acadLog}</div>
                  </div>

                  <div className="space-y-2.5 border border-[#2d3340] bg-[#181b22] p-3 text-xs">
                    <div className="font-bold uppercase text-[#0098ff]">
                      Hladiny výkresu (Layers) &amp; Dynamický blok
                    </div>
                    {(
                      [
                        { key: 'wall', label: 'A-WALL (Nosná zeď domu)', color: '#94a3b8' },
                        { key: 'profiles', label: 'A-COR70 (Hliníkové profily)', color: '#38bdf8' },
                        { key: 'glass', label: 'A-GLAZ (Výplně trojskla)', color: '#22d3ee' },
                        { key: 'elec', label: 'A-ELEC (LED & Pohony 24V)', color: '#f59e0b' },
                        { key: 'dims', label: 'A-ANNO (Kóty & Popisy)', color: '#22c55e' },
                      ] as const
                    ).map((layer) => (
                      <button
                        key={layer.key}
                        type="button"
                        onClick={() =>
                          setAcadLayers((prev) => ({ ...prev, [layer.key]: !prev[layer.key] }))
                        }
                        className="flex w-full cursor-pointer items-center justify-between border border-[#2d3340] bg-[#14161c] px-2.5 py-1.5 text-left"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="inline-block h-2.5 w-2.5"
                            style={{ backgroundColor: layer.color }}
                          />
                          <span className="text-[11px] text-[#cbd5e1]">{layer.label}</span>
                        </div>
                        <span className="font-mono text-[10px] text-[#0098ff]">
                          {acadLayers[layer.key] ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setAcadDoorFlip((f) => !f)}
                      className="w-full cursor-pointer border border-[#0098ff] bg-[#1c2536] py-1.5 text-[11px] font-bold text-[#0098ff]"
                    >
                      Otočit směr dveří v dynamickém bloku
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
