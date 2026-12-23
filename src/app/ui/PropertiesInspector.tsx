import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Sliders,
  ShieldCheck,
  ShieldAlert,
  Thermometer,
  Wrench,
  Layers,
  Cpu,
  PackageCheck,
  Bot,
  Code2,
  FileText,
  FolderOpen,
  Save,
  Scale,
  Wrench as WrenchIcon,
} from 'lucide-react';
import type { CzechSnowZoneId, FootprintShape, WinterGardenParams } from '../../render/FusionSceneManager';
import {
  buildAutoFixedIzosParams,
  validateIzosGlazingStructure,
} from '../../engine/IzosStaticValidator';
import { evaluateFullCzechNorms } from '../../engineering/CzechNormsEngine';
import {
  IZOS_GLASS_CATALOG,
  VIEWPORT_THEMES,
  resolveIzosGlassSpec,
  resolveViewportThemeSpec,
  type IzosGlassId,
  type ViewportThemeId,
} from '../../render/izoGlassCatalog';
import {
  CZECH_SNOW_MAP_CSN_730035,
  calculateFemSnowLoadDeflection,
  calculateThermalBridgeAnalysis,
  computeFootprintGeometryMetrics,
  validateCamAndMrpIntegrity,
  optimizeCuttingAgainstRemnants,
  type FemSnowLoadAnalysis,
  type ThermalBridgeAnalysis,
} from '../cortizoDagProductionBridge';
import {
  CZECH_DISTRICTS_SNOW_DATABASE,
  findDistrictByQueryOrPsc,
  recommendOptimalStructureForDistrict,
} from '../czechSnowDistricts';

function SafeNumericInput({
  value,
  min,
  max,
  step = 1,
  onCommit,
}: {
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step?: number;
  readonly onCommit: (next: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commit = (raw: string) => {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || raw.trim() === '') {
      setDraft(String(value));
      return;
    }
    const clamped = Math.max(min, Math.min(max, Math.round(parsed)));
    setDraft(String(clamped));
    if (clamped !== value) {
      onCommit(clamped);
    }
  };

  return (
    <input
      type="number"
      step={step}
      min={min}
      max={max}
      value={draft}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        const parsed = Number(raw);
        if (raw.trim() !== '' && Number.isFinite(parsed) && parsed >= min && parsed <= max) {
          onCommit(Math.round(parsed));
        }
      }}
      onBlur={() => commit(draft)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit(draft);
      }}
      className="w-18 border border-[#2d3340] bg-[#14161c] px-1.5 py-0.5 text-right font-mono text-[#0098ff] focus:border-[#0098ff] focus:outline-none"
    />
  );
}

interface PropertiesInspectorProps {
  readonly params: WinterGardenParams;
  readonly onUpdateParams: (nextParams: Partial<WinterGardenParams>) => void;
  readonly onUpdateKinematics?: (kin: {
    readonly houseContext?: boolean;
    readonly sliderOpenRatio?: number;
    readonly ventOpenRatio?: number;
    readonly screenBlindRatio?: number;
    readonly ledLightsOn?: boolean;
  }) => void;
  readonly onOpenMrpModal: () => void;
  readonly onOpenPythonModal?: () => void;
  readonly onOpenAiAssistant: () => void;
  readonly onOpenProfileSections?: () => void;
  readonly onOpenQuoteModal?: () => void;
  readonly onOpenNormsModal?: () => void;
  readonly explodeRatio?: number;
  readonly onChangeExplode?: (ratio: number) => void;
  readonly onSaveFcadProject?: () => void;
  readonly onOpenFcadProject?: () => void;
  readonly selectedPartId: string | null;
  readonly selectedPartBoundsMm?: {
    readonly widthMm: number;
    readonly heightMm: number;
    readonly depthMm: number;
    readonly materialName: string;
    readonly triangleCount: number;
  } | null;
  readonly widthPx?: number;
}

/**
 * Autodesk Fusion 360 Dark Theme Properties & Tolerance Inspector
 * Plovoucí pravý panel (288px) s ostrými hranami (0px radius) a sbalitelnými sekcemi.
 */
export function PropertiesInspector({
  params,
  onUpdateParams,
  onUpdateKinematics,
  onOpenMrpModal,
  onOpenPythonModal,
  onOpenAiAssistant,
  onOpenProfileSections,
  onOpenQuoteModal,
  onOpenNormsModal,
  explodeRatio = 0,
  onChangeExplode,
  onSaveFcadProject,
  onOpenFcadProject,
  selectedPartId,
  selectedPartBoundsMm,
  widthPx = 288,
}: PropertiesInspectorProps) {
  const [isOpen, setIsOpen] = useState(true);
  const [pscQuery, setPscQuery] = useState('');

  // Sbalené/rozbalené sekce
  const [sections, setSections] = useState({
    geometry: true,
    kinematics: true,
    femSnow: true,
    tolerances: true,
    thermal: false,
    hardware: false,
    epdm: false,
    remnants: false,
    camMachine: false,
    integrity: true,
  });

  const toggleSection = (key: keyof typeof sections) => {
    setSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const femAnalysis: FemSnowLoadAnalysis = calculateFemSnowLoadDeflection(params);
  const thermalAnalysis: ThermalBridgeAnalysis = calculateThermalBridgeAnalysis(params);
  const integrityReport = validateCamAndMrpIntegrity(params);
  const footprintMetrics = computeFootprintGeometryMetrics(params);
  const wallGlassSpec = resolveIzosGlassSpec(params.glassTint, params.glassType, 'wall');
  const roofGlassSpec = resolveIzosGlassSpec(params.roofGlassTint, params.glassType, 'roof');
  const activeThemeSpec = resolveViewportThemeSpec(params.viewportTheme);
  const totalGlassWeightKg = Math.round(
    footprintMetrics.wallGlassAreaM2 * wallGlassSpec.weightKgM2 +
      footprintMetrics.roofGlassAreaM2 * roofGlassSpec.weightKgM2,
  );
  const izosValidation = validateIzosGlazingStructure(params);
  const csnReport = evaluateFullCzechNorms(params);
  const remnantPlan = optimizeCuttingAgainstRemnants([
    { id: '1', profileCode: 'cor-70', lengthMm: params.widthMm },
    { id: '2', profileCode: 'cor-roof', lengthMm: femAnalysis.rafterSpanMm },
  ]);

  // Výpočet tepelné dilatace pro celou délku konstrukce (hliník: α = 23.4e-6 K^-1, ΔT = 60 K)
  const cteAluminum = 23.4e-6;
  const deltaT = 60; // od -20°C do +40°C
  const thermalExpansionWidthMm =
    Math.round(cteAluminum * params.widthMm * deltaT * 100) / 100;
  const recommendedClearanceMm = Math.ceil(thermalExpansionWidthMm) + 2; // min dilatační spára

  return (
    <aside
      data-testid="fusion360-properties-inspector"
      className={`pointer-events-auto absolute top-[108px] right-3 z-30 transition-transform duration-200 select-none font-sans text-xs ${
        isOpen ? 'translate-x-0' : 'translate-x-[calc(100%+12px)]'
      }`}
      style={{ width: widthPx }}
    >
      {/* Tlačítko pro sbalení / rozbalení panelu na levém okraji */}
      <button
        type="button"
        onClick={() => setIsOpen((o) => !o)}
        title={isOpen ? 'Sbalit panel vlastností' : 'Rozbalit panel vlastností'}
        className="absolute -left-6 top-3 flex h-7 w-6 items-center justify-center border border-r-0 border-[#2d3340] bg-[#181b22] text-[#94a3b8] hover:bg-[#20242d] hover:text-[#0098ff] focus:outline-none"
      >
        {isOpen ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
      </button>

      {/* Hlavní tělo inspektoru Fusion 360 */}
      <div className="flex max-h-[calc(100vh-160px)] flex-col border border-[#2d3340] bg-[#181b22]/95 text-[#cbd5e1] shadow-2xl backdrop-blur-md">
        {/* Hlavička panelu */}
        <div className="flex items-center justify-between border-b border-[#2d3340] bg-[#14161c] px-3 py-2">
          <div className="flex items-center gap-1.5 font-bold tracking-wide text-[#e2e8f0] uppercase text-[11px]">
            <Sliders size={13} className="text-[#0098ff]" />
            <span>Properties &amp; Integrity</span>
          </div>
          <button
            type="button"
            onClick={onOpenAiAssistant}
            title="Spustit Cortizo CAD/CAM Engineering Copilot"
            className="flex cursor-pointer items-center gap-1 border border-[#2d3340] bg-[#1c2027] px-2 py-0.5 text-[10px] font-semibold text-[#cbd5e1] hover:border-[#0098ff] hover:text-[#0098ff]"
          >
            <Bot size={11} className="text-[#0098ff]" />
            <span>Copilot</span>
          </button>
        </div>

        {/* Vybraný prvek indikátor + Bounding Box v mm */}
        {selectedPartId && (
          <div className="border-b border-[#2d3340] bg-[#20242d] px-3 py-1.5 text-[10px] text-[#94a3b8]">
            <div>
              Vybraný prvek: <span className="font-mono text-[#0098ff]">{selectedPartId}</span>
            </div>
            {selectedPartBoundsMm && (
              <div className="mt-1 flex flex-wrap items-center justify-between gap-1 font-mono text-[9.5px] text-[#cbd5e1]">
                <span>
                  BBox: {selectedPartBoundsMm.widthMm}×{selectedPartBoundsMm.heightMm}×
                  {selectedPartBoundsMm.depthMm} mm
                </span>
                <span className="text-[#94a3b8]">
                  {selectedPartBoundsMm.materialName} · {selectedPartBoundsMm.triangleCount.toLocaleString('cs-CZ')}Δ
                </span>
              </div>
            )}
          </div>
        )}

        {/* Posuvný obsah sekcí */}
        <div className="custom-scrollbar flex-1 overflow-y-auto">
          {/* SEKCE 1: Kótování a geometrie */}
          <div className="border-b border-[#2d3340]">
            <button
              type="button"
              onClick={() => toggleSection('geometry')}
              className="flex w-full items-center justify-between bg-[#1c2027] px-3 py-1.5 text-left font-semibold text-[#e2e8f0] hover:bg-[#20242d]"
            >
              <span>Parametrická geometrie</span>
              {sections.geometry ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
            {sections.geometry && (
              <div className="space-y-2 p-3 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-[#94a3b8]">Tvar půdorysu:</span>
                  <select
                    value={params.footprintShape ?? 'rectangle'}
                    onChange={(e) => {
                      const shape = e.target.value as FootprintShape;
                      onUpdateParams({
                        footprintShape: shape,
                        wingWidthMm: params.wingWidthMm ?? 2200,
                        wingDepthMm: params.wingDepthMm ?? Math.round(params.depthMm * 0.65),
                        chamferWidthMm: params.chamferWidthMm ?? 1100,
                        chamferDepthMm: params.chamferDepthMm ?? 1100,
                      });
                    }}
                    className="w-28 border border-[#2d3340] bg-[#14161c] px-1.5 py-0.5 text-right text-[10.5px] text-[#0098ff] focus:border-[#0098ff] focus:outline-none"
                  >
                    <option value="rectangle">Obdélník</option>
                    <option value="l-shape">Půdorys do L</option>
                    <option value="angled">Zkosený roh</option>
                  </select>
                </div>

                {(params.footprintShape ?? 'rectangle') === 'l-shape' && (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-[#94a3b8]">L-křídlo šířka:</span>
                      <div className="flex items-center gap-1">
                        <SafeNumericInput
                          step={50}
                          min={1200}
                          max={6000}
                          value={params.wingWidthMm ?? 2200}
                          onCommit={(wingWidthMm) => onUpdateParams({ wingWidthMm })}
                        />
                        <span className="text-[#64748b]">mm</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#94a3b8]">L-křídlo hloubka:</span>
                      <div className="flex items-center gap-1">
                        <SafeNumericInput
                          step={50}
                          min={1000}
                          max={params.depthMm}
                          value={params.wingDepthMm ?? Math.round(params.depthMm * 0.65)}
                          onCommit={(wingDepthMm) => onUpdateParams({ wingDepthMm })}
                        />
                        <span className="text-[#64748b]">mm</span>
                      </div>
                    </div>
                  </>
                )}

                {(params.footprintShape ?? 'rectangle') === 'angled' && (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-[#94a3b8]">Zkosení (ΔW):</span>
                      <div className="flex items-center gap-1">
                        <SafeNumericInput
                          step={50}
                          min={400}
                          max={Math.max(500, params.widthMm - 1500)}
                          value={params.chamferWidthMm ?? 1100}
                          onCommit={(chamferWidthMm) => onUpdateParams({ chamferWidthMm })}
                        />
                        <span className="text-[#64748b]">mm</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#94a3b8]">Zkosení (ΔD):</span>
                      <div className="flex items-center gap-1">
                        <SafeNumericInput
                          step={50}
                          min={400}
                          max={Math.max(500, params.depthMm - 600)}
                          value={params.chamferDepthMm ?? 1100}
                          onCommit={(chamferDepthMm) => onUpdateParams({ chamferDepthMm })}
                        />
                        <span className="text-[#64748b]">mm</span>
                      </div>
                    </div>
                  </>
                )}

                <div className="flex items-center justify-between">
                  <span className="text-[#94a3b8]">Šířka (W):</span>
                  <div className="flex items-center gap-1">
                    <SafeNumericInput
                      step={50}
                      min={2000}
                      max={12000}
                      value={params.widthMm}
                      onCommit={(widthMm) => onUpdateParams({ widthMm })}
                    />
                    <span className="text-[#64748b]">mm</span>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[#94a3b8]">Hloubka (D):</span>
                  <div className="flex items-center gap-1">
                    <SafeNumericInput
                      step={50}
                      min={1500}
                      max={6500}
                      value={params.depthMm}
                      onCommit={(depthMm) => onUpdateParams({ depthMm })}
                    />
                    <span className="text-[#64748b]">mm</span>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[#94a3b8]">Výška okapu (H1):</span>
                  <div className="flex items-center gap-1">
                    <SafeNumericInput
                      step={50}
                      min={2000}
                      max={3500}
                      value={params.frontHeightMm}
                      onCommit={(frontHeightMm) => onUpdateParams({ frontHeightMm })}
                    />
                    <span className="text-[#64748b]">mm</span>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[#94a3b8]">Výška hřebene (H2):</span>
                  <div className="flex items-center gap-1">
                    <SafeNumericInput
                      step={50}
                      min={2200}
                      max={4500}
                      value={params.ridgeHeightMm}
                      onCommit={(ridgeHeightMm) => onUpdateParams({ ridgeHeightMm })}
                    />
                    <span className="text-[#64748b]">mm</span>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[#94a3b8]">Počet krokví:</span>
                  <div className="flex items-center gap-1">
                    <SafeNumericInput
                      min={3}
                      max={16}
                      value={params.rafterCount}
                      onCommit={(rafterCount) => onUpdateParams({ rafterCount })}
                    />
                    <span className="text-[#64748b]">ks</span>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[#94a3b8]">Posuvná křídla:</span>
                  <select
                    value={params.frontSliderSashes}
                    onChange={(e) => onUpdateParams({ frontSliderSashes: Number(e.target.value) })}
                    className="w-28 border border-[#2d3340] bg-[#14161c] px-1.5 py-0.5 text-right font-mono text-[#0098ff] focus:border-[#0098ff] focus:outline-none"
                  >
                    <option value={2}>2 křídla</option>
                    <option value={3}>3 křídla</option>
                    <option value={4}>4 křídla</option>
                  </select>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[#94a3b8]">Povrch (Elox/RAL):</span>
                  <select
                    value={params.finish}
                    onChange={(e) =>
                      onUpdateParams({
                        finish: e.target.value as WinterGardenParams['finish'],
                      })
                    }
                    className="w-28 border border-[#2d3340] bg-[#14161c] px-1.5 py-0.5 text-right text-[10.5px] text-[#cbd5e1] focus:border-[#0098ff] focus:outline-none"
                  >
                    <option value="ral-7016">RAL 7016 Antracit</option>
                    <option value="anodized">Elox E6/EV1</option>
                    <option value="ral-9016">RAL 9016 Bílá</option>
                    <option value="woodgrain">Decoroc Dub</option>
                  </select>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[#94a3b8]">Zasklení VSG:</span>
                  <select
                    value={params.glassType}
                    onChange={(e) =>
                      onUpdateParams({
                        glassType: e.target.value as WinterGardenParams['glassType'],
                      })
                    }
                    className="w-28 border border-[#2d3340] bg-[#14161c] px-1.5 py-0.5 text-right text-[10.5px] text-[#cbd5e1] focus:border-[#0098ff] focus:outline-none"
                  >
                    <option value="triple-vsg">Trojsklo VSG</option>
                    <option value="double-vsg">Dvojsklo VSG</option>
                  </select>
                </div>

                {/* Stěnové zasklení IZOS */}
                <div className="space-y-1 border border-[#2d3340] bg-[#14161c] p-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-semibold text-[#e2e8f0]">Stěnové sklo IZOS</span>
                    <span
                      className="inline-block h-3 w-5 border border-white/25"
                      style={{ backgroundColor: wallGlassSpec.swatchHex }}
                      title={wallGlassSpec.name}
                    />
                  </div>
                  <select
                    aria-label="Stěnové sklo IZOS"
                    value={wallGlassSpec.id}
                    onChange={(e) =>
                      onUpdateParams({ glassTint: e.target.value as IzosGlassId })
                    }
                    className="w-full border border-[#2d3340] bg-[#181b22] px-1.5 py-1 text-[10.5px] text-[#0098ff] focus:border-[#0098ff] focus:outline-none"
                  >
                    {IZOS_GLASS_CATALOG.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.shortName} (Ug {g.ug} · Lt {g.lt}% · g {g.g}%)
                      </option>
                    ))}
                  </select>
                  <div className="font-mono text-[9.5px] text-[#94a3b8] leading-snug">
                    {wallGlassSpec.composition}
                  </div>
                </div>

                {/* Střešní zasklení IZOS */}
                <div className="space-y-1 border border-[#2d3340] bg-[#14161c] p-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-semibold text-[#e2e8f0]">Střešní sklo IZOS</span>
                    <span
                      className="inline-block h-3 w-5 border border-white/25"
                      style={{ backgroundColor: roofGlassSpec.swatchHex }}
                      title={roofGlassSpec.name}
                    />
                  </div>
                  <select
                    aria-label="Střešní sklo IZOS"
                    value={roofGlassSpec.id}
                    onChange={(e) =>
                      onUpdateParams({ roofGlassTint: e.target.value as IzosGlassId })
                    }
                    className="w-full border border-[#2d3340] bg-[#181b22] px-1.5 py-1 text-[10.5px] text-[#0098ff] focus:border-[#0098ff] focus:outline-none"
                  >
                    {IZOS_GLASS_CATALOG.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.shortName} (Ug {g.ug} · Lt {g.lt}% · g {g.g}%)
                      </option>
                    ))}
                  </select>
                  <div className="font-mono text-[9.5px] text-[#94a3b8] leading-snug">
                    {roofGlassSpec.composition}
                  </div>
                </div>

                {/* Souhrn parametrů skel IZOS & hmotnost */}
                <div className="grid grid-cols-3 gap-1 border border-[#2d3340] bg-[#14161c] p-1.5 text-center font-mono text-[9.5px]">
                  <div>
                    <div className="text-[#64748b]">Ug stěna/střecha</div>
                    <div className="font-bold text-[#10b981]">
                      {wallGlassSpec.ug}/{roofGlassSpec.ug}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748b]">Lt / g střecha</div>
                    <div className="font-bold text-[#38bdf8]">
                      {roofGlassSpec.lt}% / {roofGlassSpec.g}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748b]">Hmotnost skel</div>
                    <div className="font-bold text-[#f1f5f9]">{totalGlassWeightKg} kg</div>
                  </div>
                </div>

                {/* Barevné téma pracovní plochy */}
                <div className="space-y-1 border border-[#2d3340] bg-[#14161c] p-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-semibold text-[#e2e8f0]">Téma 3D plochy</span>
                    <span className="font-mono text-[9.5px] text-[#0098ff]">
                      {activeThemeSpec.labelCs}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {Object.values(VIEWPORT_THEMES).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onUpdateParams({ viewportTheme: t.id as ViewportThemeId })}
                        className={`flex cursor-pointer items-center gap-1.5 border px-1.5 py-1 text-left text-[10px] transition-colors ${
                          activeThemeSpec.id === t.id
                            ? 'border-[#0098ff] bg-[#1c2536] font-bold text-[#0098ff]'
                            : 'border-[#2d3340] bg-[#181b22] text-[#cbd5e1] hover:border-[#0098ff]/60'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 border border-white/30"
                          style={{ backgroundColor: t.swatchHex }}
                        />
                        <span className="truncate">{t.labelCs}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-[#2d3340]/60">
                  <span className="text-[#94a3b8]">Sklon střechy:</span>
                  <span className="font-mono font-semibold text-[#e2e8f0]">{femAnalysis.roofPitchDeg}°</span>
                </div>
              </div>
            )}
          </div>

          {/* SEKCE 1B: 3D Kontext domu, posuv, ZIP stínění a LED */}
          <div className="border-b border-[#2d3340]">
            <button
              type="button"
              onClick={() => toggleSection('kinematics')}
              className="flex w-full items-center justify-between bg-[#1c2027] px-3 py-1.5 text-left font-semibold text-[#e2e8f0] hover:bg-[#20242d]"
            >
              <span>Fasáda domu, Stínění &amp; LED</span>
              {sections.kinematics ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
            {sections.kinematics && (
              <div className="space-y-2 p-3 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-[#94a3b8]">Zobrazit dům a přesah střechy:</span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateKinematics
                        ? onUpdateKinematics({ houseContext: !params.houseContext })
                        : onUpdateParams({ houseContext: !params.houseContext })
                    }
                    className={`cursor-pointer border px-2 py-0.5 text-[10px] font-bold uppercase ${
                      params.houseContext
                        ? 'border-[#0098ff] bg-[#0098ff] text-white'
                        : 'border-[#2d3340] bg-[#14161c] text-[#94a3b8]'
                    }`}
                  >
                    {params.houseContext ? 'ZAPNUTO' : 'VYPNUTO'}
                  </button>
                </div>

                {params.houseContext && (
                  <div className="space-y-2 border border-[#2d3340] bg-[#14161c] p-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10.5px] text-[#cbd5e1]">
                        Detail spáry ČSN 74 6077
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateParams({ showJointDetail: !(params.showJointDetail !== false) })
                        }
                        className={`cursor-pointer border px-1.5 py-0.5 text-[9.5px] font-bold uppercase ${
                          params.showJointDetail !== false
                            ? 'border-[#d99b26] bg-[#d99b26]/20 text-[#fbbf24]'
                            : 'border-[#2d3340] bg-[#181b22] text-[#94a3b8]'
                        }`}
                      >
                        {params.showJointDetail !== false ? 'ZAPNUTO' : 'VYPNUTO'}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[9px] text-[#94a3b8]">
                      <span className="inline-flex items-center gap-1"><span className="h-2 w-2 bg-[#d99b26]" />Purenit</span>
                      <span className="inline-flex items-center gap-1"><span className="h-2 w-2 bg-[#22262e] border border-white/20" />EPDM</span>
                      <span className="inline-flex items-center gap-1"><span className="h-2 w-2 bg-[#ffe066]" />Izolace</span>
                      <span className="inline-flex items-center gap-1"><span className="h-2 w-2 bg-[#e63946]" />Parozábr.</span>
                      <span className="inline-flex items-center gap-1"><span className="h-2 w-2 bg-[#4a90e2]" />Okapnice</span>
                    </div>

                    <div>
                      <div className="mb-0.5 flex justify-between text-[10px]">
                        <span className="text-[#94a3b8]">Zateplení fasády ETICS:</span>
                        <span className="font-mono text-[#f2e8a6]">
                          {params.eticsThicknessMm ?? 160} mm
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="250"
                        step="10"
                        value={params.eticsThicknessMm ?? 160}
                        onChange={(e) => onUpdateParams({ eticsThicknessMm: Number(e.target.value) })}
                        className="h-1.5 w-full cursor-pointer accent-[#0098ff]"
                      />
                    </div>

                    <div>
                      <div className="mb-0.5 flex justify-between text-[10px]">
                        <span className="text-[#94a3b8]">Výška římsy střechy domu:</span>
                        <span className="font-mono text-[#38bdf8]">
                          {Math.max(params.ridgeHeightMm + 180, params.houseEaveHeightMm ?? params.ridgeHeightMm + 580)} mm
                        </span>
                      </div>
                      <input
                        type="range"
                        min={params.ridgeHeightMm + 180}
                        max={params.ridgeHeightMm + 2200}
                        step="50"
                        value={Math.max(
                          params.ridgeHeightMm + 180,
                          params.houseEaveHeightMm ?? params.ridgeHeightMm + 580,
                        )}
                        onChange={(e) => onUpdateParams({ houseEaveHeightMm: Number(e.target.value) })}
                        className="h-1.5 w-full cursor-pointer accent-[#0098ff]"
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <span className="text-[#94a3b8]">LED osvětlení krokví:</span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateKinematics
                        ? onUpdateKinematics({ ledLightsOn: !params.ledLightsOn })
                        : onUpdateParams({ ledLightsOn: !params.ledLightsOn })
                    }
                    className={`cursor-pointer border px-2 py-0.5 text-[10px] font-bold uppercase ${
                      params.ledLightsOn
                        ? 'border-[#0098ff] bg-[#0098ff] text-white'
                        : 'border-[#2d3340] bg-[#14161c] text-[#94a3b8]'
                    }`}
                  >
                    {params.ledLightsOn ? 'LED 3000K ON' : 'VYP'}
                  </button>
                </div>

                <div>
                  <div className="mb-0.5 flex justify-between text-[10.5px]">
                    <span className="text-[#94a3b8]">Posuv COR 4200 (otevření):</span>
                    <span className="font-mono text-[#0098ff]">{Math.round((params.sliderOpenRatio ?? 0) * 100)} %</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={Math.round((params.sliderOpenRatio ?? 0) * 100)}
                    onChange={(e) => {
                      const ratio = Number(e.target.value) / 100;
                      if (onUpdateKinematics) onUpdateKinematics({ sliderOpenRatio: ratio });
                      else onUpdateParams({ sliderOpenRatio: ratio });
                    }}
                    className="h-1.5 w-full cursor-pointer accent-[#0098ff]"
                  />
                </div>

                <div>
                  <div className="mb-0.5 flex justify-between text-[10.5px]">
                    <span className="text-[#94a3b8]">Screenové rolety ZIP:</span>
                    <span className="font-mono text-[#0098ff]">{Math.round((params.screenBlindRatio ?? 0) * 100)} %</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={Math.round((params.screenBlindRatio ?? 0) * 100)}
                    onChange={(e) => {
                      const ratio = Number(e.target.value) / 100;
                      if (onUpdateKinematics) onUpdateKinematics({ screenBlindRatio: ratio });
                      else onUpdateParams({ screenBlindRatio: ratio });
                    }}
                    className="h-1.5 w-full cursor-pointer accent-[#0098ff]"
                  />
                </div>

                <div>
                  <div className="mb-0.5 flex justify-between text-[10.5px]">
                    <span className="text-[#94a3b8]">Střešní větrák Hautau:</span>
                    <span className="font-mono text-[#0098ff]">{Math.round((params.ventOpenRatio ?? 0) * 100)} %</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={Math.round((params.ventOpenRatio ?? 0) * 100)}
                    onChange={(e) => {
                      const ratio = Number(e.target.value) / 100;
                      if (onUpdateKinematics) onUpdateKinematics({ ventOpenRatio: ratio });
                      else onUpdateParams({ ventOpenRatio: ratio });
                    }}
                    className="h-1.5 w-full cursor-pointer accent-[#0098ff]"
                  />
                </div>

                {onChangeExplode && (
                  <div className="border-t border-[#2d3340] pt-2">
                    <div className="mb-0.5 flex justify-between text-[10.5px]">
                      <span className="text-[#94a3b8]">Rozpad sestavy (Explode):</span>
                      <span className="font-mono text-[#38bdf8]">{Math.round(explodeRatio * 100)} %</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={Math.round(explodeRatio * 100)}
                      onChange={(e) => onChangeExplode(Number(e.target.value) / 100)}
                      className="h-1.5 w-full cursor-pointer accent-[#38bdf8]"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* SEKCE 1B: IZOS Statika & Bezpečnost skel + Auto-Fix */}
          <div className="border-b border-[#2d3340] bg-[#161a22] p-3 text-[11px] space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold uppercase tracking-wider text-[10px] text-[#cbd5e1]">
                IZOS Statika &amp; Bezpečnost
              </span>
              <span
                className={`border px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${
                  izosValidation.overallSeverity === 'ok'
                    ? 'border-[#10b981]/50 bg-[#10b981]/15 text-[#34d399]'
                    : izosValidation.overallSeverity === 'warning'
                      ? 'border-[#f59e0b]/50 bg-[#f59e0b]/15 text-[#fbbf24]'
                      : 'border-[#ef4444]/60 bg-[#ef4444]/15 text-[#fca5a5]'
                }`}
              >
                {izosValidation.overallSeverity === 'ok'
                  ? 'IZOS OK'
                  : izosValidation.overallSeverity === 'warning'
                    ? 'VAROVÁNÍ'
                    : 'KRITICKÉ'}
              </span>
            </div>
            <div className="flex justify-between font-mono text-[10px] text-[#94a3b8]">
              <span>Max tabule: {izosValidation.maxPanelAreaM2} m²</span>
              <span>Max váha: {izosValidation.maxSinglePaneWeightKg} kg</span>
            </div>
            {izosValidation.alertsCs.length > 0 && (
              <div className="space-y-1">
                {izosValidation.alertsCs.map((a) => (
                  <div
                    key={a.code}
                    className={`border p-1.5 text-[10px] leading-snug ${
                      a.severity === 'critical'
                        ? 'border-[#ef4444]/50 bg-[#261419] text-[#fca5a5]'
                        : 'border-[#f59e0b]/40 bg-[#241c10] text-[#fde68a]'
                    }`}
                  >
                    {a.messageCs}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => onUpdateParams(buildAutoFixedIzosParams(params))}
                  className="flex w-full cursor-pointer items-center justify-center gap-1.5 border border-[#10b981] bg-[#0f2920] py-1.5 text-[10px] font-bold uppercase text-[#6ee7b7] hover:bg-[#10b981] hover:text-[#042f2e]"
                >
                  <WrenchIcon size={12} />
                  <span>Auto-Fix Skla IZOS</span>
                </button>
              </div>
            )}
          </div>

          {/* SEKCE 2: Strukturální FEM & Sníh (Digital Twin) */}
          <div className="border-b border-[#2d3340]">
            <button
              type="button"
              onClick={() => toggleSection('femSnow')}
              className="flex w-full items-center justify-between bg-[#1c2027] px-3 py-1.5 text-left font-semibold text-[#e2e8f0] hover:bg-[#20242d]"
            >
              <div className="flex items-center gap-1.5">
                {femAnalysis.isSafe ? (
                  <ShieldCheck size={13} className="text-[#10b981]" />
                ) : (
                  <ShieldAlert size={13} className="text-[#ef4444]" />
                )}
                <span>FEM Sníh &amp; Okres ČR</span>
              </div>
              {sections.femSnow ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
            {sections.femSnow && (
              <div className="space-y-1.5 p-3 text-[11px]">
                {/* Okres ČR / PSČ vyhledávač s automatickým návrhem */}
                <div className="space-y-1 border border-[#2d3340] bg-[#14161c] p-2">
                  <label className="block text-[9.5px] font-bold uppercase tracking-wide text-[#94a3b8]">
                    Okres ČR / PSČ (Auto-optimalizace)
                  </label>
                  <select
                    value={params.districtCode ?? ''}
                    onChange={(e) => {
                      const rec = recommendOptimalStructureForDistrict(e.target.value, params);
                      if (rec) {
                        onUpdateParams({
                          districtCode: rec.district.code,
                          snowZone: rec.district.snowZone,
                          snowLocation: rec.district.districtName,
                          rafterCount: rec.recommendedRafterCount,
                          glassType: rec.recommendedGlassType,
                        });
                      }
                    }}
                    className="w-full border border-[#2d3340] bg-[#181b22] px-1.5 py-1 text-[10.5px] text-[#f1f5f9] focus:border-[#0098ff] focus:outline-none"
                  >
                    <option value="">-- Vybrat okres ČR --</option>
                    {CZECH_DISTRICTS_SNOW_DATABASE.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.districtName} (Oblast {d.snowZone})
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={pscQuery}
                      onChange={(e) => setPscQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          const rec = recommendOptimalStructureForDistrict(pscQuery, params);
                          if (rec) {
                            onUpdateParams({
                              districtCode: rec.district.code,
                              snowZone: rec.district.snowZone,
                              snowLocation: rec.district.districtName,
                              rafterCount: rec.recommendedRafterCount,
                              glassType: rec.recommendedGlassType,
                            });
                          }
                        }
                      }}
                      placeholder="Zadejte PSČ (např. 46001) nebo město…"
                      className="flex-1 border border-[#2d3340] bg-[#181b22] px-1.5 py-1 font-mono text-[10px] text-[#e2e8f0] focus:border-[#0098ff] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const target = pscQuery.trim() || params.districtCode || 'CZ-JIH';
                        const rec = recommendOptimalStructureForDistrict(target, params);
                        if (rec) {
                          onUpdateParams({
                            districtCode: rec.district.code,
                            snowZone: rec.district.snowZone,
                            snowLocation: rec.district.districtName,
                            rafterCount: rec.recommendedRafterCount,
                            glassType: rec.recommendedGlassType,
                          });
                        }
                      }}
                      className="cursor-pointer border border-[#0098ff]/60 bg-[#1c2536] px-2 py-0.5 text-[9.5px] font-bold text-[#0098ff] hover:bg-[#0098ff] hover:text-white"
                    >
                      Aplikovat
                    </button>
                  </div>
                  {pscQuery.trim().length >= 2 && findDistrictByQueryOrPsc(pscQuery) && (
                    <div className="text-[9.5px] text-[#10b981]">
                      Nalezeno: {findDistrictByQueryOrPsc(pscQuery)?.districtName} · Oblast{' '}
                      {findDistrictByQueryOrPsc(pscQuery)?.snowZone}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[#94a3b8]">Sněhová oblast ČR:</span>
                  <select
                    value={params.snowZone ?? 'III'}
                    onChange={(e) => {
                      const z = e.target.value as CzechSnowZoneId;
                      onUpdateParams({
                        snowZone: z,
                        snowLocation: CZECH_SNOW_MAP_CSN_730035[z].representativeCities,
                      });
                    }}
                    className="w-34 border border-[#2d3340] bg-[#14161c] px-1.5 py-0.5 text-right font-mono text-[10px] text-[#0098ff] focus:border-[#0098ff] focus:outline-none"
                  >
                    {Object.values(CZECH_SNOW_MAP_CSN_730035).map((r) => (
                      <option key={r.zone} value={r.zone}>
                        Oblast {r.zone} ({r.skKnM2} kN/m²)
                      </option>
                    ))}
                  </select>
                </div>
                <div className="text-[9.5px] text-[#64748b] leading-tight">
                  ČSN EN 1991-1-3: {params.snowLocation || CZECH_SNOW_MAP_CSN_730035[params.snowZone ?? 'III'].representativeCities} ({CZECH_SNOW_MAP_CSN_730035[params.snowZone ?? 'III'].altitudeHint})
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Délka krokve (L):</span>
                  <span className="font-mono text-[#cbd5e1]">{femAnalysis.rafterSpanMm} mm</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Rozteč krokví:</span>
                  <span className="font-mono text-[#cbd5e1]">{femAnalysis.rafterSpacingMm} mm</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Zatížení sněhem (sk):</span>
                  <span className="font-mono text-[#cbd5e1]">{femAnalysis.snowCharacteristicSkKnM2} kN/m²</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Max. průhyb (w):</span>
                  <span
                    className={`font-mono font-bold ${
                      femAnalysis.isSafe ? 'text-[#10b981]' : 'text-[#ef4444]'
                    }`}
                  >
                    {femAnalysis.maxDeflectionMm} mm
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Limit normy (L/200):</span>
                  <span className="font-mono text-[#cbd5e1]">{femAnalysis.allowableDeflectionLimitMm} mm</span>
                </div>
                <div className="flex justify-between border-t border-[#2d3340]/60 pt-1">
                  <span className="text-[#94a3b8]">Bezpečnostní faktor:</span>
                  <span className="font-mono font-bold text-[#0098ff]">{femAnalysis.safetyFactor}x</span>
                </div>
                <div
                  className={`mt-1 border p-1.5 text-[10px] leading-tight ${
                    femAnalysis.isSafe
                      ? 'border-[#10b981]/30 bg-[#10b981]/10 text-[#6ee7b7]'
                      : 'border-[#ef4444]/40 bg-[#ef4444]/15 text-[#fca5a5]'
                  }`}
                >
                  {femAnalysis.statusMessageCs}
                </div>
              </div>
            )}
          </div>

          {/* SEKCE 3: Tepelná dilatace & Tolerance */}
          <div className="border-b border-[#2d3340]">
            <button
              type="button"
              onClick={() => toggleSection('tolerances')}
              className="flex w-full items-center justify-between bg-[#1c2027] px-3 py-1.5 text-left font-semibold text-[#e2e8f0] hover:bg-[#20242d]"
            >
              <div className="flex items-center gap-1.5">
                <Thermometer size={13} className="text-[#0098ff]" />
                <span>Dilatace &amp; Tolerance</span>
              </div>
              {sections.tolerances ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
            {sections.tolerances && (
              <div className="space-y-1.5 p-3 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Teplotní spád (ΔT):</span>
                  <span className="font-mono text-[#cbd5e1]">60 K (-20 až +40 °C)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Dilatace šířky (ΔL):</span>
                  <span className="font-mono font-semibold text-[#cbd5e1]">+{thermalExpansionWidthMm} mm</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Doporučená spára:</span>
                  <span className="font-mono font-semibold text-[#0098ff]">≥ {recommendedClearanceMm} mm</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Výrobní tolerance:</span>
                  <span className="font-mono text-[#cbd5e1]">ISO 2768-m (±0.8 mm)</span>
                </div>
                <div className="border-t border-[#2d3340]/60 pt-1 text-[10px] text-[#94a3b8]">
                  Při montáži zajistěte dilatační kotvy Cortizo s kluzným uložením.
                </div>
              </div>
            )}
          </div>

          {/* SEKCE 4: Tepelné mosty PA66 */}
          <div className="border-b border-[#2d3340]">
            <button
              type="button"
              onClick={() => toggleSection('thermal')}
              className="flex w-full items-center justify-between bg-[#1c2027] px-3 py-1.5 text-left font-semibold text-[#e2e8f0] hover:bg-[#20242d]"
            >
              <span>Izotermy &amp; PA66</span>
              {sections.thermal ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
            {sections.thermal && (
              <div className="space-y-1.5 p-3 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Můstek:</span>
                  <span className="font-mono text-[#cbd5e1]">{thermalAnalysis.thermalBreakType}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Šířka pásky:</span>
                  <span className="font-mono text-[#cbd5e1]">{thermalAnalysis.thermalBreakWidthMm} mm</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Činitel Ψ:</span>
                  <span className="font-mono text-[#cbd5e1]">{thermalAnalysis.psiValueWPerMK} W/(m·K)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Vnitřní teplota (Tsi):</span>
                  <span className="font-mono font-bold text-[#10b981]">{thermalAnalysis.interiorSurfaceTempC} °C</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Rosný bod (Tdew):</span>
                  <span className="font-mono text-[#64748b]">{thermalAnalysis.dewPointTempC} °C</span>
                </div>
                <div className="mt-1 border border-[#10b981]/30 bg-[#10b981]/10 p-1.5 text-[10px] text-[#6ee7b7]">
                  {thermalAnalysis.isCompliantCs}
                </div>
              </div>
            )}
          </div>

          {/* SEKCE 5: Kování a rohovníky */}
          <div className="border-b border-[#2d3340]">
            <button
              type="button"
              onClick={() => toggleSection('hardware')}
              className="flex w-full items-center justify-between bg-[#1c2027] px-3 py-1.5 text-left font-semibold text-[#e2e8f0] hover:bg-[#20242d]"
            >
              <div className="flex items-center gap-1.5">
                <Wrench size={13} className="text-[#94a3b8]" />
                <span>Kování &amp; Rohovníky</span>
              </div>
              {sections.hardware ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
            {sections.hardware && (
              <div className="space-y-1.5 p-3 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Hlavní zámek:</span>
                  <span className="font-mono font-semibold text-[#0098ff]">Cortizo 301052</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Dveřní panty:</span>
                  <span className="font-mono text-[#cbd5e1]">Dr. Hahn 3-dílné</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Rohové spoje:</span>
                  <span className="font-mono text-[#cbd5e1]">Krimpovací 42 mm</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Dveřní profil:</span>
                  <span className="font-mono text-[#cbd5e1]">Millennium Plus</span>
                </div>
              </div>
            )}
          </div>

          {/* SEKCE 6: EPDM Těsnění */}
          <div className="border-b border-[#2d3340]">
            <button
              type="button"
              onClick={() => toggleSection('epdm')}
              className="flex w-full items-center justify-between bg-[#1c2027] px-3 py-1.5 text-left font-semibold text-[#e2e8f0] hover:bg-[#20242d]"
            >
              <div className="flex items-center gap-1.5">
                <Layers size={13} className="text-[#94a3b8]" />
                <span>Těsnění EPDM</span>
              </div>
              {sections.epdm ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
            {sections.epdm && (
              <div className="space-y-1.5 p-3 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Odečet rohovníků:</span>
                  <span className="font-mono font-semibold text-[#cbd5e1]">-168 mm (4 × 42 mm)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Montážní rezerva:</span>
                  <span className="font-mono font-semibold text-[#cbd5e1]">+1.5 %</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Střešní těsnění:</span>
                  <span className="font-mono text-[#cbd5e1]">EPDM-608401</span>
                </div>
              </div>
            )}
          </div>

          {/* SEKCE 7: Sklad zbytků & MES */}
          <div className="border-b border-[#2d3340]">
            <button
              type="button"
              onClick={() => toggleSection('remnants')}
              className="flex w-full items-center justify-between bg-[#1c2027] px-3 py-1.5 text-left font-semibold text-[#e2e8f0] hover:bg-[#20242d]"
            >
              <div className="flex items-center gap-1.5">
                <Cpu size={13} className="text-[#94a3b8]" />
                <span>Sklad zbytků &amp; MES</span>
              </div>
              {sections.remnants ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
            {sections.remnants && (
              <div className="space-y-1.5 p-3 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Použité odřezky:</span>
                  <span className="font-mono font-semibold text-[#cbd5e1]">{remnantPlan.remnantsReused.length} ks</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Ušetřené tyče 6.5m:</span>
                  <span className="font-mono font-semibold text-[#0098ff]">{remnantPlan.stockBarsSaved} ks</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Snížení odpadu:</span>
                  <span className="font-mono font-semibold text-[#cbd5e1]">-{remnantPlan.totalWasteReductionPercentage} %</span>
                </div>
              </div>
            )}
          </div>

          {/* SEKCE 8: Integrity Gate Status */}
          <div className="p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-bold uppercase tracking-wider text-[10px] text-[#94a3b8]">
                Release Gate Status
              </span>
              <span
                className={`font-mono text-[10px] font-bold px-1.5 py-0.5 ${
                  integrityReport.approved
                    ? 'bg-[#10b981]/20 text-[#10b981] border border-[#10b981]/40'
                    : 'bg-[#ef4444]/20 text-[#ef4444] border border-[#ef4444]/40'
                }`}
              >
                {integrityReport.approved ? 'SCHVÁLENO' : 'BLOKOVÁNO'}
              </span>
            </div>

            {integrityReport.blockers_cs.length > 0 && (
              <div className="mb-2 border border-[#ef4444]/40 bg-[#ef4444]/10 p-2 text-[10px] text-[#fca5a5]">
                {integrityReport.blockers_cs.map((b, i) => (
                  <div key={i} className="mb-1 leading-snug">
                    • {b}
                  </div>
                ))}
              </div>
            )}

            {/* 1-Click Manufacturing Release Package Button */}
            <div className="space-y-1.5">
              <button
                type="button"
                disabled={!integrityReport.approved}
                onClick={onOpenMrpModal}
                className={`flex w-full cursor-pointer items-center justify-center gap-1.5 border py-2 font-bold uppercase tracking-wider text-[11px] transition-colors ${
                  integrityReport.approved
                    ? 'border-[#0098ff] bg-[#0098ff] text-white hover:bg-[#0080d8]'
                    : 'cursor-not-allowed border-[#2d3340] bg-[#14161c] text-[#64748b]'
                }`}
              >
                <PackageCheck size={14} />
                <span>1-Click Výrobní Balíček (MRP)</span>
              </button>

              {onOpenQuoteModal && (
                <button
                  type="button"
                  onClick={onOpenQuoteModal}
                  className="flex w-full cursor-pointer items-center justify-center gap-1.5 border border-[#0098ff]/60 bg-[#1c2536] py-1.5 font-semibold uppercase tracking-wider text-[10.5px] text-[#0098ff] transition-colors hover:bg-[#0098ff] hover:text-white"
                >
                  <FileText size={13} />
                  <span>PDF Cenová Nabídka</span>
                </button>
              )}

              {onOpenProfileSections && (
                <button
                  type="button"
                  onClick={onOpenProfileSections}
                  className="flex w-full cursor-pointer items-center justify-center gap-1.5 border border-[#2d3340] bg-[#1c2027] py-1.5 font-semibold uppercase tracking-wider text-[10.5px] text-[#cbd5e1] transition-colors hover:border-[#0098ff] hover:text-[#0098ff]"
                >
                  <Layers size={13} />
                  <span>2D Řezy COR 70 &amp; Izotermy</span>
                </button>
              )}

              {onOpenNormsModal && (
                <button
                  type="button"
                  onClick={onOpenNormsModal}
                  className={`flex w-full cursor-pointer items-center justify-between border px-2.5 py-1.5 font-semibold uppercase tracking-wider text-[10.5px] transition-colors ${
                    csnReport.overallLight === 'pass'
                      ? 'border-[#10b981]/50 bg-[#10241d] text-[#6ee7b7] hover:bg-[#10b981] hover:text-[#042f2e]'
                      : 'border-[#f59e0b]/60 bg-[#241c10] text-[#fde68a] hover:bg-[#f59e0b] hover:text-black'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Scale size={13} />
                    <span>Normy ČSN &amp; Montáž</span>
                  </span>
                  <span className="font-mono text-[9px]">
                    {csnReport.buildingAct.classification === 'drobna' ? 'NSZ OK' : 'ÚŘAD'}
                  </span>
                </button>
              )}

              {(onSaveFcadProject || onOpenFcadProject) && (
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  {onSaveFcadProject && (
                    <button
                      type="button"
                      onClick={onSaveFcadProject}
                      className="flex cursor-pointer items-center justify-center gap-1 border border-[#2d3340] bg-[#1c2027] py-1.5 text-[10px] font-semibold text-[#cbd5e1] hover:border-[#0098ff] hover:text-[#0098ff]"
                    >
                      <Save size={12} />
                      <span>Uložit .fcad</span>
                    </button>
                  )}
                  {onOpenFcadProject && (
                    <button
                      type="button"
                      onClick={onOpenFcadProject}
                      className="flex cursor-pointer items-center justify-center gap-1 border border-[#2d3340] bg-[#1c2027] py-1.5 text-[10px] font-semibold text-[#cbd5e1] hover:border-[#0098ff] hover:text-[#0098ff]"
                    >
                      <FolderOpen size={12} />
                      <span>Otevřít .fcad</span>
                    </button>
                  )}
                </div>
              )}

              {onOpenPythonModal && (
                <button
                  type="button"
                  onClick={onOpenPythonModal}
                  className="flex w-full cursor-pointer items-center justify-center gap-1.5 border border-[#2d3340] bg-[#1c2027] py-1.5 font-semibold uppercase tracking-wider text-[10.5px] text-[#cbd5e1] transition-colors hover:border-[#0098ff] hover:text-[#0098ff]"
                >
                  <Code2 size={13} />
                  <span>Fusion 360 Python API Engine</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
