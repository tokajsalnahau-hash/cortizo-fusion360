import { useState } from 'react';
import {
  Activity,
  Bot,
  Box,
  Camera,
  ChevronDown,
  Cloud,
  Code2,
  Cpu,
  Crosshair,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Film,
  Flame,
  FolderArchive,
  GitCompare,
  Layers,
  Maximize2,
  MoreHorizontal,
  MousePointer2,
  Move,
  PackageCheck,
  Palette,
  Presentation,
  Redo2,
  RotateCcw,
  Ruler,
  Save,
  Scale,
  Scissors,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Table2,
  Undo2,
  Upload,
  Usb,
  User,
} from 'lucide-react';
import type { DisplayStyle, InspectAnalysisMode } from '../../render/FusionSceneManager';
import type { FusionDesignSubTab, FusionEnvironmentId } from '../fusionWorkspacesEngine';
import type { FusionDesignSubTool, FusionStudioMode } from './FusionSuiteStudioModal';
import { CadTooltip } from './FusionErgonomics';
import {
  FusionIconButtCut,
  FusionIconCleat,
  FusionIconExtrude,
  FusionIconGasket,
  FusionIconHardwareLock,
  FusionIconInspect,
  FusionIconJoint,
  FusionIconLogo,
  FusionIconManufacture,
  FusionIconMilling,
  FusionIconMiterCut,
  FusionIconSheetMetal,
  FusionIconSketch,
  FusionIconSolid,
  FusionIconSurface,
} from './FusionIcons';

function ShortcutBadge({ code }: { readonly code: string }) {
  return (
    <span className="ml-0.5 inline-block border border-[#0098ff]/40 bg-[#14161c] px-1 py-[1px] font-mono text-[8.5px] font-bold leading-none text-[#38bdf8]">
      [{code}]
    </span>
  );
}

export type FusionWorkspaceTab = FusionDesignSubTab;

const ENVIRONMENT_LIST: readonly {
  readonly id: FusionEnvironmentId;
  readonly label: string;
  readonly shortLabel: string;
  readonly descCs: string;
}[] = [
  { id: 'DESIGN', label: 'DESIGN (3D Modelování)', shortLabel: 'DESIGN', descCs: 'Solid, Surface, Form, Sheet Metal, Mesh, Assemble' },
  { id: 'MANUFACTURE', label: 'MANUFACTURE (CAM)', shortLabel: 'CAM', descCs: '2D/3D/5X frézování, pily 45°/90°, Postprocesor' },
  { id: 'SIMULATION', label: 'SIMULATION (MKP/FEA)', shortLabel: 'MKP', descCs: '7 typů studií + 3D teplotní a napěťová mapa' },
  { id: 'GENERATIVE', label: 'GENERATIVE DESIGN', shortLabel: 'GEN', descCs: 'Bionická optimalizace variant podle zatížení a ceny' },
  { id: 'ELECTRONICS', label: 'ELECTRONICS (PCB/SPICE)', shortLabel: 'PCB', descCs: '24V LED & Somfy IO řídicí deska, DRC a SPICE' },
  { id: 'DRAWING', label: 'DRAWING (2D Výkresy)', shortLabel: 'VÝKRES', descCs: 'Technický výkres A3, půdorys a export DXF/PDF' },
  { id: 'RENDER', label: 'RENDER (Vizualizace)', shortLabel: 'RENDER', descCs: 'HDRI scény a přímý In-Canvas render (.PNG)' },
  { id: 'ANIMATION', label: 'ANIMATION (Rozpad)', shortLabel: 'ANIM', descCs: 'Explodovaný rozpad sestavy a animace kinematiky' },
];

export interface RibbonBarProps {
  readonly activeEnvironment?: FusionEnvironmentId;
  readonly onSelectEnvironment?: (env: FusionEnvironmentId) => void;
  readonly activeTab: FusionWorkspaceTab;
  readonly onSelectTab: (tab: FusionWorkspaceTab) => void;
  readonly displayStyle: DisplayStyle;
  readonly onChangeDisplayStyle: (style: DisplayStyle) => void;
  readonly onOpenWinterGardenModal: () => void;
  readonly onOpenBomModal: () => void;
  readonly onOpenHardwareModal: () => void;
  readonly onOpenCncModal: () => void;
  readonly onOpenPythonModal: () => void;
  readonly onOpenMrpModal: () => void;
  readonly onOpenAiAssistant: () => void;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onSave: () => void;
  readonly onZoomExtents: () => void;
  readonly selectionFilter: 'all' | 'part' | 'face' | 'edge';
  readonly onSelectionFilterChange: (filter: 'all' | 'part' | 'face' | 'edge') => void;
  readonly onExecuteDagAction: (actionName: string) => void;
  readonly uiHealthOk?: boolean;
  readonly onRunSelfHealingCheck?: () => void;
  readonly onResetRecover?: () => void;
  readonly onOpenCloudProjects?: () => void;
  readonly onOpenProfileSections?: () => void;
  readonly onOpenQuoteModal?: () => void;
  readonly onTogglePresentationMode?: () => void;
  readonly onOpenFusionStudio?: (mode: FusionStudioMode, subTool?: FusionDesignSubTool) => void;
  readonly onChangeHeatmapMode?: (mode: 'none' | 'stress' | 'thermal' | 'modal') => void;
  readonly onChangeInspectSurfaceMode?: (mode: InspectAnalysisMode) => void;
  readonly inspectSurfaceMode?: InspectAnalysisMode;
  readonly sectionAnalysisEnabled?: boolean;
  readonly onToggleSectionAnalysis?: () => void;
  readonly measureModeEnabled?: boolean;
  readonly onToggleMeasureMode?: () => void;
  readonly interferenceEnabled?: boolean;
  readonly onToggleInterference?: () => void;
  readonly colorCyclingEnabled?: boolean;
  readonly onToggleColorCycling?: () => void;
  readonly onCaptureRender?: () => void;
  readonly heatmapMode?: 'none' | 'stress' | 'thermal' | 'modal';
  readonly cloudUserLabel?: string | null;
  readonly isCloudSignedIn?: boolean;
  readonly activeProjectTitle?: string;
  readonly onImport3dFile?: (file: File) => void;
  readonly onOpenNormsModal?: () => void;
  readonly onExportStl?: () => void;
  readonly onExportFusion360Python?: () => void;
  readonly onExportOrderPackage?: () => void;
  readonly onOpenCncSenderModal?: () => void;
  readonly transformGizmoActive?: boolean;
  readonly onToggleTransformGizmo?: () => void;
  readonly livePriceLabel?: string;
  readonly onOpenHelpModal?: () => void;
  readonly onOpenLaserSurveyModal?: () => void;
  readonly onOpenVariantCompareModal?: () => void;
  readonly sunPathEnabled?: boolean;
  readonly onToggleSunPathPanel?: () => void;
  readonly onOpenAiStudioHub?: () => void;
  readonly onOpenCfdWizard?: () => void;
  readonly onOpenGraphicsDiag?: () => void;
  readonly onOpenPythonMcp?: () => void;
  readonly onOpenRule1Guide?: () => void;
}

/**
 * Autodesk Fusion 360 Dark Ribbon Bar
 * Plně integruje všech 7 prostředí (DESIGN [6 karet], MANUFACTURE, SIMULATION, GENERATIVE, ELECTRONICS, DRAWING, RENDER, ANIMATION)
 * a veškeré výrobní nástroje Cortizo.
 */
export function RibbonBar(props: RibbonBarProps) {
  const [displayStyleMenuOpen, setDisplayStyleMenuOpen] = useState(false);
  const [envMenuOpen, setEnvMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  const activeEnv: FusionEnvironmentId = props.activeEnvironment ?? 'DESIGN';

  const designTabs: readonly {
    id: FusionWorkspaceTab;
    label: string;
    icon: typeof FusionIconSolid;
  }[] = [
    { id: 'SOLID', label: 'SOLID', icon: FusionIconSolid },
    { id: 'SURFACE', label: 'SURFACE', icon: FusionIconSurface },
    { id: 'FORM', label: 'FORM', icon: Box as unknown as typeof FusionIconSolid },
    { id: 'SHEET_METAL', label: 'SHEET METAL', icon: FusionIconSheetMetal },
    { id: 'MESH', label: 'MESH', icon: Layers as unknown as typeof FusionIconSolid },
    { id: 'ASSEMBLE', label: 'ASSEMBLE', icon: FusionIconJoint },
    { id: 'INSPECT', label: 'INSPECT', icon: FusionIconInspect },
  ];

  const activeEnvMeta = ENVIRONMENT_LIST.find((e) => e.id === activeEnv) ?? {
    id: 'DESIGN' as const,
    label: 'DESIGN (3D Modelování)',
    shortLabel: 'DESIGN',
    descCs: 'Solid, Surface, Form, Sheet Metal, Mesh, Assemble',
  };

  return (
    <header className="pointer-events-auto absolute top-0 left-0 right-0 z-40 flex flex-col select-none border-b border-[#2d3340] bg-[#14161c] text-[#cbd5e1]">
      {/* 1. HORNÍ LIŠTA (Application Bar, 28px) */}
      <div className="flex h-7 items-center justify-between border-b border-[#242934] bg-[#14161c] px-2.5 text-xs">
        <div className="flex items-center gap-1.5">
          <FusionIconLogo size={18} className="shrink-0" />

          <CadTooltip
            title="Uložit projekt"
            shortcut="Ctrl+S"
            description="Uloží aktuální parametrickou sestavu zimní zahrady do lokální a cloudové databáze."
            stepByStep={[
              'Ověřte rozměry a typ zasklení IZOS v pravém inspektoru.',
              'Stiskněte ikonu disku nebo Ctrl+S.',
              'Uložení se potvrdí ve stavové liště dole.',
            ]}
          >
            <button
              type="button"
              title="Uložit projekt do DAG databáze (Ctrl+S)"
              onClick={props.onSave}
              className="flex h-5 w-5 cursor-pointer items-center justify-center text-[#94a3b8] hover:bg-[#202530] hover:text-[#0098ff]"
            >
              <Save className="h-3.5 w-3.5" />
            </button>
          </CadTooltip>

          <CadTooltip
            title="Zpět (Undo)"
            shortcut="Ctrl+Z"
            description="Vrátí poslední změnu parametrů nebo geometrie v historii úprav."
          >
            <button
              type="button"
              title="Zpět v DAG historii (Ctrl+Z)"
              disabled={!props.canUndo}
              onClick={props.onUndo}
              className="flex h-5 w-5 cursor-pointer items-center justify-center text-[#94a3b8] hover:bg-[#202530] hover:text-[#0098ff] disabled:opacity-25"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
          </CadTooltip>

          <CadTooltip
            title="Znovu (Redo)"
            shortcut="Ctrl+Y"
            description="Opakuje naposledy vrácenou změnu v historii úprav."
          >
            <button
              type="button"
              title="Znovu v DAG historii (Ctrl+Y)"
              disabled={!props.canRedo}
              onClick={props.onRedo}
              className="flex h-5 w-5 cursor-pointer items-center justify-center text-[#94a3b8] hover:bg-[#202530] hover:text-[#0098ff] disabled:opacity-25"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </CadTooltip>

          <div className="mx-1.5 h-3.5 w-[1px] bg-[#2d3340]" />

          <div className="flex items-center gap-1.5 border-t border-x border-[#2d3340] bg-[#1c2027] px-2.5 py-0.5 text-[11px] font-medium text-[#f1f5f9]">
            <span className="h-1.5 w-1.5 bg-[#0098ff]" />
            <span className="truncate max-w-[260px]">
              {props.activeProjectTitle || 'Zimní zahrada Cortizo (COR 4200/70)'}
            </span>
          </div>
        </div>

        <div className="hidden xl:flex items-center gap-2 text-[11px] text-[#64748b]">
          <span className="font-semibold text-[#cbd5e1]">Autodesk Fusion 360</span>
          <span>·</span>
          <span>Cortizo Engineering Suite (7 Prostředí · DAG)</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <CadTooltip commandId="toggle-edges">
              <button
                type="button"
                onClick={() => setDisplayStyleMenuOpen((o) => !o)}
                className="flex cursor-pointer items-center gap-1 border border-[#2d3340] bg-[#1c2027] px-2 py-0.5 text-[10.5px] font-medium text-[#cbd5e1] hover:bg-[#252b36] hover:text-[#0098ff]"
              >
                <Eye className="h-3 w-3 text-[#0098ff]" />
                <span className="capitalize">
                  {props.displayStyle === 'shaded-edges'
                    ? 'Shaded with Edges'
                    : props.displayStyle === 'wireframe'
                      ? 'Wireframe'
                      : 'Shaded'}
                </span>
                <ChevronDown className="h-3 w-3" />
              </button>
            </CadTooltip>
            {displayStyleMenuOpen && (
              <div className="absolute right-0 mt-1 w-56 border border-[#2d3340] bg-[#1c2027] py-1 text-[11px] shadow-2xl z-50">
                {[
                  { id: 'shaded-edges', label: 'Shaded with Visible Edges (Výchozí)' },
                  { id: 'shaded', label: 'Shaded (Bez hran)' },
                  { id: 'wireframe', label: 'Wireframe (Drátový model)' },
                ].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      props.onChangeDisplayStyle(s.id as DisplayStyle);
                      setDisplayStyleMenuOpen(false);
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between px-3 py-1 text-left hover:bg-[#252b36] hover:text-[#0098ff] ${
                      props.displayStyle === s.id ? 'font-semibold text-[#0098ff]' : 'text-[#94a3b8]'
                    }`}
                  >
                    <span>{s.label}</span>
                    {props.displayStyle === s.id && <span>✓</span>}
                  </button>
                ))}
              </div>
            )}
          </div>

          {props.onRunSelfHealingCheck && (
            <CadTooltip
              title="Kontrola UI-API"
              description="Ověří a automaticky opraví propojení všech UI prvků s 3D WebGL jádrem scény."
            >
              <button
                type="button"
                onClick={props.onRunSelfHealingCheck}
                title="Kontrola a samooprava propojení UI ovládacích prvků s 3D WebGL jádrem"
                className={`flex cursor-pointer items-center gap-1.5 border px-2 py-0.5 text-[10px] font-mono font-semibold transition-colors ${
                  props.uiHealthOk !== false
                    ? 'border-[#2d3340] bg-[#1c2027] text-[#cbd5e1] hover:border-[#0098ff] hover:text-[#0098ff]'
                    : 'border-amber-500/60 bg-[#241e18] text-amber-300 hover:bg-amber-500/20'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 ${
                    props.uiHealthOk !== false ? 'bg-emerald-500' : 'bg-amber-400'
                  }`}
                />
                <span>{props.uiHealthOk !== false ? 'UI-API OK' : 'Opravit UI'}</span>
              </button>
            </CadTooltip>
          )}

          {props.onResetRecover && (
            <CadTooltip
              title="Nouzový reset sestavy"
              description="Uvolní zaseknuté vazby a obnoví výchozí bezpečné parametry zimní zahrady."
            >
              <button
                type="button"
                onClick={props.onResetRecover}
                title="Nouzový reset: uvolnit vazby a vrátit výchozí parametry sestavy"
                className="flex cursor-pointer items-center gap-1 border border-[#2d3340] bg-[#1c2027] px-2 py-0.5 text-[10px] font-semibold text-[#cbd5e1] hover:border-[#0098ff] hover:text-[#0098ff]"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </CadTooltip>
          )}

          {props.onImport3dFile && (
            <CadTooltip
              title="Import externího 3D modelu"
              description="Načte vlastní 3D soubory .STEP, .STP, .STL nebo .OBJ přímo do živé scény."
            >
              <label
                title="Importovat vlastní 3D těleso (.STEP, .STP, .STL, .OBJ) přímo do 3D scény"
                className="flex cursor-pointer items-center gap-1 border border-[#2d3340] bg-[#1c2027] px-2 py-0.5 text-[10.5px] font-semibold text-[#cbd5e1] hover:border-[#0098ff] hover:text-[#0098ff]"
              >
                <Upload className="h-3 w-3 text-[#0098ff]" />
                <span>Import 3D</span>
                <input
                  type="file"
                  accept=".step,.stp,.stl,.obj"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      props.onImport3dFile?.(file);
                      e.target.value = '';
                    }
                  }}
                  className="hidden"
                />
              </label>
            </CadTooltip>
          )}

          <CadTooltip
            title="Engineering Copilot"
            description="Technický asistent pro návrh profilů Cortizo, zasklení IZOS a ověření statiky."
          >
            <button
              type="button"
              onClick={props.onOpenAiAssistant}
              title="Otevřít Cortizo Engineering Copilot"
              className="flex cursor-pointer items-center gap-1 border border-[#2d3340] bg-[#1c2027] px-2 py-0.5 text-[10.5px] font-semibold text-[#cbd5e1] hover:border-[#0098ff] hover:text-[#0098ff]"
            >
              <Bot className="h-3 w-3 text-[#0098ff]" />
              <span>Engineering Copilot</span>
            </button>
          </CadTooltip>

          {props.onOpenAiStudioHub && (
            <CadTooltip
              title="AI Studio & Cloud SQL Hub"
              description="Aktivní free-tier nástroje: Chat, Decisions Audit, Hlas & Překlad živě, Web & Mapy, Dokumenty, Sémantické hledání, Vrstvy SVG a Cloud SQL."
            >
              <button
                type="button"
                data-testid="ribbon-ai-hub-btn"
                onClick={props.onOpenAiStudioHub}
                title="Otevřít AI Studio & Cloud SQL Hub"
                className="flex cursor-pointer items-center gap-1 border border-[#10b981]/60 bg-[#0d241c] px-2 py-0.5 text-[10.5px] font-semibold text-[#6ee7b7] hover:bg-[#10b981] hover:text-[#042f2e] transition-colors"
              >
                <Sparkles className="h-3 w-3" />
                <span>AI &amp; SQL Hub</span>
              </button>
            </CadTooltip>
          )}

          {props.livePriceLabel && props.onOpenQuoteModal && (
            <CadTooltip
              title="Živá kalkulace ceny"
              description="Aktuální odhad včetně DPH. Kliknutím otevřete kompletní cenovou nabídku a export PDF."
            >
              <button
                type="button"
                onClick={props.onOpenQuoteModal}
                title="Živá kalkulace ceny — kliknutím otevřete kompletní cenovou nabídku a export PDF"
                className="flex cursor-pointer items-center gap-1.5 border border-[#10b981]/60 bg-[#0d241c] px-2.5 py-0.5 font-mono text-[10.5px] font-bold text-[#6ee7b7] hover:bg-[#10b981] hover:text-[#042f2e] transition-colors"
              >
                <span>{props.livePriceLabel}</span>
              </button>
            </CadTooltip>
          )}

          {props.onTogglePresentationMode && (
            <CadTooltip
              title="Prezentace pro zákazníka"
              shortcut="Tab"
              description="Skryje inženýrské panely a zobrazí čistý 3D model pro představení klientovi."
            >
              <button
                type="button"
                onClick={props.onTogglePresentationMode}
                title="Spustit čistý 3D režim Prezentace pro zákazníka (Tab)"
                className="flex cursor-pointer items-center gap-1 border border-[#0098ff]/60 bg-[#1c2536] px-2 py-0.5 text-[10.5px] font-semibold text-[#0098ff] hover:bg-[#0098ff] hover:text-white transition-colors"
              >
                <Presentation className="h-3 w-3" />
                <span>Prezentace [Tab]</span>
              </button>
            </CadTooltip>
          )}

          {props.onOpenHelpModal && (
            <CadTooltip
              title="Nápověda & klávesové zkratky"
              shortcut="?"
              description="Přehled ovládání myší, klávesových zkratek a rychlý 4-krokový pracovní postup."
            >
              <button
                type="button"
                onClick={props.onOpenHelpModal}
                title="Rychlá nápověda, ovládání myší a klávesové zkratky"
                className="flex h-5 w-5 cursor-pointer items-center justify-center border border-[#2d3340] bg-[#1c2027] font-mono text-[11px] font-bold text-[#cbd5e1] hover:border-[#0098ff] hover:text-[#0098ff]"
              >
                ?
              </button>
            </CadTooltip>
          )}

          {props.onOpenCloudProjects ? (
            <CadTooltip
              title="Cloud účet & zakázky"
              description="Přihlášení a synchronizace zakázek, verzí a ceníků přes Firestore."
            >
              <button
                type="button"
                onClick={props.onOpenCloudProjects}
                title="Cloudové zakázky, Data Panel verzování a přihlášení Google (Firestore)"
                className="flex cursor-pointer items-center gap-1.5 border border-[#2d3340] bg-[#1c2027] px-2 py-0.5 text-[10.5px] font-semibold text-[#cbd5e1] hover:border-[#0098ff] hover:text-[#0098ff]"
              >
                {props.isCloudSignedIn ? (
                  <Cloud className="h-3 w-3 text-[#10b981]" />
                ) : (
                  <User className="h-3 w-3 text-[#0098ff]" />
                )}
                <span className="max-w-[130px] truncate">
                  {props.cloudUserLabel || (props.isCloudSignedIn ? 'Cloud Účet' : 'Přihlásit Google')}
                </span>
              </button>
            </CadTooltip>
          ) : (
            <div className="flex items-center gap-1.5 px-1.5 py-0.5 text-[11px] text-[#94a3b8]">
              <User className="h-3.5 w-3.5 text-[#0098ff]" />
              <span className="font-medium text-[#cbd5e1]">Cortizo CAM</span>
            </div>
          )}
        </div>
      </div>

      {/* 2. PŘEPÍNAČ 7 PROSTŘEDÍ FUSION 360 + KARTY WORKSPACE (28px) */}
      <div className="flex h-7 items-center justify-between border-b border-[#242934] bg-[#181b22] px-2 text-[11px] font-bold">
        <div className="flex h-full items-center">
          {/* Hlavní přepínač prostředí (Fusion 360 Workspace Switcher) */}
          <div className="relative h-full border-r border-[#2d3340] pr-2 mr-1 flex items-center">
            <button
              type="button"
              onClick={() => setEnvMenuOpen((o) => !o)}
              className="flex h-5 cursor-pointer items-center gap-1.5 border border-[#0098ff]/50 bg-[#1c2536] px-2 text-[10.5px] font-bold tracking-wide text-[#0098ff] hover:bg-[#0098ff] hover:text-white transition-colors"
            >
              <span>{activeEnvMeta.shortLabel}</span>
              <ChevronDown className="h-3 w-3" />
            </button>

            {envMenuOpen && (
              <div className="absolute top-7 left-0 z-50 w-80 border border-[#2d3340] bg-[#14161c] py-1 shadow-2xl">
                <div className="border-b border-[#242934] px-3 py-1 text-[9.5px] font-bold uppercase tracking-wider text-[#64748b]">
                  Přepnout prostředí Fusion 360
                </div>
                {ENVIRONMENT_LIST.map((env) => (
                  <button
                    key={env.id}
                    type="button"
                    onClick={() => {
                      props.onSelectEnvironment?.(env.id);
                      setEnvMenuOpen(false);
                    }}
                    className={`flex w-full cursor-pointer flex-col border-l-2 px-3 py-1.5 text-left hover:bg-[#1c2027] ${
                      activeEnv === env.id
                        ? 'border-[#0098ff] bg-[#1c2536] text-[#0098ff]'
                        : 'border-transparent text-[#e2e8f0]'
                    }`}
                  >
                    <span className="text-[11px] font-bold">{env.label}</span>
                    <span className="text-[9.5px] font-normal text-[#94a3b8]">{env.descCs}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Karty aktivního prostředí */}
          {activeEnv === 'DESIGN' ? (
            <div className="flex h-full items-center overflow-x-auto">
              {designTabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = props.activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => props.onSelectTab(tab.id)}
                    className={`flex h-full cursor-pointer items-center gap-1.5 border-b-2 px-2.5 transition-colors whitespace-nowrap ${
                      isActive
                        ? 'border-[#0098ff] bg-[#1c2027] text-[#0098ff]'
                        : 'border-transparent text-[#94a3b8] hover:bg-[#1e232c] hover:text-[#e2e8f0]'
                    }`}
                  >
                    <Icon size={13} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex h-full items-center gap-1 px-2 text-[11px] text-[#0098ff]">
              <span>Aktivní prostředí: {activeEnvMeta.label}</span>
              <button
                type="button"
                onClick={() => props.onSelectEnvironment?.('DESIGN')}
                className="ml-2 cursor-pointer border border-[#2d3340] bg-[#1c2027] px-2 py-0.5 text-[10px] font-semibold text-[#cbd5e1] hover:border-[#0098ff]"
              >
                Zpět do DESIGN
              </button>
            </div>
          )}
        </div>

        {/* Rychlé přímé přepínače prostředí vpravo */}
        <div className="hidden lg:flex h-full items-center gap-0.5 border-l border-[#2d3340] pl-2">
          {ENVIRONMENT_LIST.filter((e) => e.id !== 'DESIGN').map((env) => (
            <button
              key={env.id}
              type="button"
              title={env.label}
              onClick={() => props.onSelectEnvironment?.(env.id)}
              className={`h-full cursor-pointer border-b-2 px-2 text-[10px] font-bold transition-colors ${
                activeEnv === env.id
                  ? 'border-[#0098ff] bg-[#1c2027] text-[#0098ff]'
                  : 'border-transparent text-[#94a3b8] hover:bg-[#1e232c] hover:text-[#f1f5f9]'
              }`}
            >
              {env.shortLabel}
            </button>
          ))}
        </div>
      </div>

      {/* 3. DYNAMICKÉ PANELY NÁSTROJŮ RIBBONU (76px) */}
      <div className="flex h-[76px] items-stretch border-b border-[#242934] bg-[#1c2027] px-2 overflow-x-auto">
        {/* PANEL 1: DYNAMICKÝ PODLE PROSTŘEDÍ A ZÁLOŽKY */}
        <div className="flex flex-col justify-between border-r border-[#2d3340] px-2 pb-1 shrink-0">
          <div className="flex items-center gap-1.5">
            {activeEnv === 'SIMULATION' ? (
              <>
                <CadTooltip title="7× MKP Studie" description="Otevře simulační studio pro výpočet napětí, průhybu a modálních frekvencí.">
                  <button
                    type="button"
                    onClick={() => props.onOpenFusionStudio?.('simulation')}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#f1f5f9] hover:bg-[#282d38] hover:text-[#0098ff]"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#1c2536] border border-[#0098ff]">
                      <Activity className="h-4 w-4 text-[#0098ff]" />
                    </div>
                    <span className="mt-0.5 font-bold">7× MKP Studie</span>
                  </button>
                </CadTooltip>
                <CadTooltip title="Mapa Napětí (FEA)" description="Zobrazí 3D mapu rozložení mechanického napětí v profilech.">
                  <button
                    type="button"
                    onClick={() => props.onChangeHeatmapMode?.(props.heatmapMode === 'stress' ? 'none' : 'stress')}
                    className={`flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] hover:bg-[#282d38] ${
                      props.heatmapMode === 'stress' ? 'text-[#0098ff] font-bold' : 'text-[#cbd5e1]'
                    }`}
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                      <Flame className="h-4 w-4 text-[#ef4444]" />
                    </div>
                    <span className="mt-0.5">Mapa Napětí</span>
                  </button>
                </CadTooltip>
                <CadTooltip title="Mapa Tepla" description="Zobrazí 3D teplotní mapu a oblasti tepelných ztrát přes profily a skla.">
                  <button
                    type="button"
                    onClick={() => props.onChangeHeatmapMode?.(props.heatmapMode === 'thermal' ? 'none' : 'thermal')}
                    className={`flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] hover:bg-[#282d38] ${
                      props.heatmapMode === 'thermal' ? 'text-[#0098ff] font-bold' : 'text-[#cbd5e1]'
                    }`}
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                      <Flame className="h-4 w-4 text-[#f59e0b]" />
                    </div>
                    <span className="mt-0.5">Mapa Teplo</span>
                  </button>
                </CadTooltip>
              </>
            ) : activeEnv === 'GENERATIVE' ? (
              <>
                <CadTooltip title="Pareto Optimalizace" description="Generuje optimalizované varianty podle hmotnosti, ceny a tuhosti.">
                  <button
                    type="button"
                    onClick={() => props.onOpenFusionStudio?.('generative')}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#f1f5f9] hover:bg-[#282d38] hover:text-[#0098ff]"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#1c2536] border border-[#0098ff]">
                      <Sparkles className="h-4 w-4 text-[#0098ff]" />
                    </div>
                    <span className="mt-0.5 font-bold">Pareto Optimalizace</span>
                  </button>
                </CadTooltip>
                <CadTooltip title="AI Návrh z fotky" description="Otevře asistenta pro rychlé přednastavení parametrů ze zadání.">
                  <button
                    type="button"
                    onClick={props.onOpenAiAssistant}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#cbd5e1] hover:bg-[#282d38] hover:text-[#0098ff]"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                      <Bot className="h-4 w-4 text-[#0098ff]" />
                    </div>
                    <span className="mt-0.5">AI Návrh z fotky</span>
                  </button>
                </CadTooltip>
              </>
            ) : activeEnv === 'ELECTRONICS' ? (
              <>
                <CadTooltip title="PCB & SPICE Studio" description="Elektronický návrh řídicí desky pro 24V LED osvětlení a pohony Somfy IO.">
                  <button
                    type="button"
                    onClick={() => props.onOpenFusionStudio?.('electronics')}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#f1f5f9] hover:bg-[#282d38] hover:text-[#0098ff]"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#1c2536] border border-[#0098ff]">
                      <Cpu className="h-4 w-4 text-[#0098ff]" />
                    </div>
                    <span className="mt-0.5 font-bold">PCB &amp; SPICE</span>
                  </button>
                </CadTooltip>
                <CadTooltip title="Test LED 24V" description="Přepíná integrované LED pásky ve střešních krokvích v živém 3D pohledu.">
                  <button
                    type="button"
                    onClick={() => props.onExecuteDagAction('toggle_leds')}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#cbd5e1] hover:bg-[#282d38] hover:text-[#0098ff]"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                      <Sparkles className="h-4 w-4 text-[#f59e0b]" />
                    </div>
                    <span className="mt-0.5">Test LED 24V</span>
                  </button>
                </CadTooltip>
              </>
            ) : activeEnv === 'RENDER' ? (
              <>
                <CadTooltip title="Uložit Render PNG" description="Vyexportuje aktuální pohled 3D scény jako ostrý obrázek PNG.">
                  <button
                    type="button"
                    onClick={() => props.onCaptureRender?.()}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#f1f5f9] hover:bg-[#282d38] hover:text-[#0098ff]"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#1c2536] border border-[#0098ff]">
                      <Camera className="h-4 w-4 text-[#0098ff]" />
                    </div>
                    <span className="mt-0.5 font-bold">Uložit Render PNG</span>
                  </button>
                </CadTooltip>
                <CadTooltip title="Klientský pohled" shortcut="Tab" description="Přepne viewport do čistého prezentačního režimu.">
                  <button
                    type="button"
                    onClick={props.onTogglePresentationMode}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#cbd5e1] hover:bg-[#282d38] hover:text-[#0098ff]"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                      <Presentation className="h-4 w-4 text-[#0098ff]" />
                    </div>
                    <span className="mt-0.5">Klientský pohled</span>
                  </button>
                </CadTooltip>
              </>
            ) : activeEnv === 'ANIMATION' ? (
              <>
                <CadTooltip title="Rozpad & Vazby" description="Otevře řízení explodovaného rozpadu a kinematiky posuvných křídel.">
                  <button
                    type="button"
                    onClick={() => props.onOpenFusionStudio?.('design-tool', 'assemble')}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#f1f5f9] hover:bg-[#282d38] hover:text-[#0098ff]"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#1c2536] border border-[#0098ff]">
                      <Film className="h-4 w-4 text-[#0098ff]" />
                    </div>
                    <span className="mt-0.5 font-bold">Rozpad &amp; Vazby</span>
                  </button>
                </CadTooltip>
              </>
            ) : activeEnv === 'DRAWING' ? (
              <>
                <CadTooltip title="Výkres & Řez A-A" description="Otevře balíček s výrobním výkresem A3, půdorysem a řezem.">
                  <button
                    type="button"
                    onClick={props.onOpenMrpModal}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#f1f5f9] hover:bg-[#282d38] hover:text-[#0098ff]"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#1c2536] border border-[#0098ff]">
                      <FileText className="h-4 w-4 text-[#0098ff]" />
                    </div>
                    <span className="mt-0.5 font-bold">Výkres &amp; Řez A-A</span>
                  </button>
                </CadTooltip>
                <CadTooltip title="AutoCAD 2D Hladiny" description="Otevře správu 2D hladin a exportu DXF pro dokumentaci.">
                  <button
                    type="button"
                    onClick={() => props.onOpenFusionStudio?.('design-tool', 'autocad-2d')}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#cbd5e1] hover:bg-[#282d38] hover:text-[#0098ff]"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                      <Layers className="h-4 w-4 text-[#22c55e]" />
                    </div>
                    <span className="mt-0.5">AutoCAD 2D Hladiny</span>
                  </button>
                </CadTooltip>
                {props.onOpenQuoteModal && (
                  <CadTooltip title="PDF Nabídka" description="Otevře obchodní kalkulaci a export tiskové nabídky PDF.">
                    <button
                      type="button"
                      onClick={props.onOpenQuoteModal}
                      className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#cbd5e1] hover:bg-[#282d38] hover:text-[#0098ff]"
                    >
                      <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                        <FileSpreadsheet className="h-4 w-4 text-[#0098ff]" />
                      </div>
                      <span className="mt-0.5">PDF Nabídka</span>
                    </button>
                  </CadTooltip>
                )}
              </>
            ) : activeEnv === 'MANUFACTURE' ? (
              <>
                <CadTooltip commandId="cnc">
                  <button
                    type="button"
                    onClick={() => props.onOpenFusionStudio?.('design-tool', 'manufacture-cam')}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#f1f5f9] hover:bg-[#282d38] hover:text-[#0098ff]"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#1c2536] border border-[#0098ff]">
                      <FusionIconManufacture size={18} />
                    </div>
                    <span className="mt-0.5 font-bold">2D/3D/5X CAM</span>
                  </button>
                </CadTooltip>
                <CadTooltip commandId="bom">
                  <button
                    type="button"
                    onClick={props.onOpenBomModal}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#cbd5e1] hover:bg-[#282d38] hover:text-[#0098ff]"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                      <FileSpreadsheet className="h-4 w-4 text-[#cbd5e1]" />
                    </div>
                    <span className="mt-0.5">Nářez 6500 mm</span>
                  </button>
                </CadTooltip>
              </>
            ) : props.activeTab === 'SURFACE' ? (
              <>
                <CadTooltip title="Plocha skla" description="Zvýrazní střešní rovinu pro analýzu sklonu a odvodnění.">
                  <button
                    type="button"
                    onClick={() => props.onExecuteDagAction('surface_roof_slope')}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#f1f5f9] hover:bg-[#282d38] hover:text-[#0098ff]"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                      <FusionIconSurface size={18} />
                    </div>
                    <span className="mt-0.5 font-bold">Plocha skla</span>
                  </button>
                </CadTooltip>
                <CadTooltip title="Patch & Thicken" description="Otevře nástroje plošného modelování ve studiu.">
                  <button
                    type="button"
                    onClick={() => props.onOpenFusionStudio?.('design-tool', 'surface')}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#94a3b8] hover:bg-[#282d38] hover:text-[#0098ff]"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                      <FusionIconGasket size={18} />
                    </div>
                    <span className="mt-0.5">Patch &amp; Thicken</span>
                  </button>
                </CadTooltip>
              </>
            ) : props.activeTab === 'FORM' ? (
              <>
                <CadTooltip title="T-Splines Form" description="Otevře volnoplošné modelování (T-Splines).">
                  <button
                    type="button"
                    onClick={() => props.onOpenFusionStudio?.('design-tool', 'form')}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#f1f5f9] hover:bg-[#282d38] hover:text-[#0098ff]"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#1c2536] border border-[#0098ff]">
                      <Box className="h-4 w-4 text-[#0098ff]" />
                    </div>
                    <span className="mt-0.5 font-bold">T-Splines Form</span>
                  </button>
                </CadTooltip>
                <CadTooltip commandId="toggle-edges">
                  <button
                    type="button"
                    onClick={() =>
                      props.onChangeDisplayStyle(
                        props.displayStyle === 'wireframe' ? 'shaded-edges' : 'wireframe',
                      )
                    }
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#94a3b8] hover:bg-[#282d38] hover:text-[#0098ff]"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                      <Layers className="h-4 w-4 text-[#cbd5e1]" />
                    </div>
                    <span className="mt-0.5">Síť / B-Rep</span>
                  </button>
                </CadTooltip>
              </>
            ) : props.activeTab === 'SHEET_METAL' ? (
              <>
                <CadTooltip title="Pravidla & K-Faktor" description="Otevře pravidla pro ohýbané plechy, atiky a oplechování.">
                  <button
                    type="button"
                    onClick={() => props.onOpenFusionStudio?.('design-tool', 'sheet-metal')}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#f1f5f9] hover:bg-[#282d38] hover:text-[#0098ff]"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#1c2536] border border-[#0098ff]">
                      <FusionIconSheetMetal size={18} />
                    </div>
                    <span className="mt-0.5 font-bold">Pravidla &amp; K-Faktor</span>
                  </button>
                </CadTooltip>
                <CadTooltip commandId="cnc">
                  <button
                    type="button"
                    onClick={props.onOpenCncModal}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#94a3b8] hover:bg-[#282d38] hover:text-[#0098ff]"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                      <FusionIconSketch size={18} />
                    </div>
                    <span className="mt-0.5">Rozvin DXF</span>
                  </button>
                </CadTooltip>
              </>
            ) : props.activeTab === 'MESH' ? (
              <>
                <CadTooltip title="Import STL & Convert" description="Import a konverze trojúhelníkových sítí STL/OBJ.">
                  <button
                    type="button"
                    onClick={() => props.onOpenFusionStudio?.('design-tool', 'mesh')}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#f1f5f9] hover:bg-[#282d38] hover:text-[#0098ff]"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#1c2536] border border-[#0098ff]">
                      <Layers className="h-4 w-4 text-[#0098ff]" />
                    </div>
                    <span className="mt-0.5 font-bold">Import STL &amp; Convert</span>
                  </button>
                </CadTooltip>
              </>
            ) : props.activeTab === 'ASSEMBLE' ? (
              <>
                <CadTooltip commandId="move">
                  <button
                    type="button"
                    onClick={() => props.onOpenFusionStudio?.('design-tool', 'assemble')}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#f1f5f9] hover:bg-[#282d38] hover:text-[#0098ff]"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#1c2536] border border-[#0098ff]">
                      <FusionIconJoint size={18} />
                    </div>
                    <span className="mt-0.5 font-bold">Vazby &amp; Kinematika</span>
                  </button>
                </CadTooltip>
              </>
            ) : props.activeTab === 'INSPECT' ? (
              <>
                <CadTooltip commandId="section">
                  <button
                    type="button"
                    title="Section Analysis: Živý vizuální řez modelem s posuvnou rovinou"
                    onClick={() => props.onToggleSectionAnalysis?.()}
                    className={`flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] hover:bg-[#282d38] ${
                      props.sectionAnalysisEnabled ? 'text-[#0098ff] font-bold' : 'text-[#e2e8f0]'
                    }`}
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                      <Scissors className="h-4 w-4 text-[#0098ff]" />
                    </div>
                    <span className="mt-0.5">Řez <ShortcutBadge code="X" /></span>
                  </button>
                </CadTooltip>

                <CadTooltip commandId="measure">
                  <button
                    type="button"
                    title="Measure (klávesa I): Přímé 3D měření vzdálenosti a úhlů mezi body"
                    onClick={() => props.onToggleMeasureMode?.()}
                    className={`flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] hover:bg-[#282d38] ${
                      props.measureModeEnabled ? 'text-[#0098ff] font-bold' : 'text-[#e2e8f0]'
                    }`}
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                      <Ruler className="h-4 w-4 text-[#38bdf8]" />
                    </div>
                    <span className="mt-0.5">Measure <ShortcutBadge code="I" /></span>
                  </button>
                </CadTooltip>

                <CadTooltip
                  title="Kontrola kolizí (Interference)"
                  description="Vyhledá prostorové průniky a kolize mezi profily, křídly a zasklením sestavy."
                  stepByStep={[
                    'Aktivujte režim Kolize (3D).',
                    'Prohlédněte červeně zvýrazněná místa přesahu v modelu.',
                    'Upravte rozměr nebo posuv křídel pro bezkolizní chod.',
                  ]}
                >
                  <button
                    type="button"
                    title="Interference: Vyhledání a červené zvýraznění kolizí v sestavě"
                    onClick={() => props.onToggleInterference?.()}
                    className={`flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] hover:bg-[#282d38] ${
                      props.interferenceEnabled ? 'text-rose-400 font-bold' : 'text-[#cbd5e1]'
                    }`}
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                      <ShieldAlert className="h-4 w-4 text-[#ef4444]" />
                    </div>
                    <span className="mt-0.5">Kolize (3D)</span>
                  </button>
                </CadTooltip>

                <CadTooltip commandId="color-cycling">
                  <button
                    type="button"
                    title="Component Color Cycling (Shift + N): Rozlišení součástí pastelovými barvami"
                    onClick={() => props.onToggleColorCycling?.()}
                    className={`flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] hover:bg-[#282d38] ${
                      props.colorCyclingEnabled ? 'text-[#0098ff] font-bold' : 'text-[#cbd5e1]'
                    }`}
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                      <Palette className="h-4 w-4 text-[#a78bfa]" />
                    </div>
                    <span className="mt-0.5">Barvy dílů</span>
                  </button>
                </CadTooltip>

                <div className="flex flex-col justify-center gap-0.5 border-l border-[#2d3340] pl-1.5 text-[9.5px]">
                  <div className="flex gap-1">
                    {(
                      [
                        { id: 'draft', label: 'Draft' },
                        { id: 'zebra', label: 'Zebra' },
                        { id: 'curvature', label: 'Křivost' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          props.onChangeInspectSurfaceMode?.(
                            props.inspectSurfaceMode === m.id ? 'none' : m.id,
                          )
                        }
                        className={`cursor-pointer border px-1.5 py-0.5 font-semibold ${
                          props.inspectSurfaceMode === m.id
                            ? 'border-[#0098ff] bg-[#0098ff] text-white'
                            : 'border-[#2d3340] bg-[#14161c] text-[#cbd5e1] hover:border-[#0098ff]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-1">
                    {(
                      [
                        { id: 'accessibility', label: 'Fréza CNC' },
                        { id: 'min-radius', label: 'Min R' },
                        { id: 'none', label: 'Reset map' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => props.onChangeInspectSurfaceMode?.(m.id)}
                        className={`cursor-pointer border px-1.5 py-0.5 font-semibold ${
                          props.inspectSurfaceMode === m.id && m.id !== 'none'
                            ? 'border-[#0098ff] bg-[#0098ff] text-white'
                            : 'border-[#2d3340] bg-[#14161c] text-[#94a3b8] hover:border-[#0098ff]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <>
                <CadTooltip
                  title="Konfigurátor zimní zahrady"
                  shortcut="C"
                  description="Otevře hlavní parametrický generátor zimní zahrady Cortizo a zasklení IZOS."
                  stepByStep={[
                    'Zvolte půdorys (obdélník, L-tvar, zkosený roh) a rozměry v mm.',
                    'Vyberte systémovou povrchovou úpravu RAL/Elox a skla IZOS.',
                    'Potvrďte pro okamžité přestavění 3D modelu i statiky.',
                  ]}
                  proTip="Změnou parametrů se živě přepočítá cena, kusovník i normy ČSN."
                >
                  <button
                    type="button"
                    title="Parametrický generátor zimní zahrady Cortizo (C)"
                    onClick={props.onOpenWinterGardenModal}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#f1f5f9] hover:bg-[#282d38] hover:text-[#0098ff] transition-colors"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                      <FusionIconSolid size={18} />
                    </div>
                    <span className="mt-0.5 font-bold">Zimní zahrada</span>
                  </button>
                </CadTooltip>

                <CadTooltip commandId="parameters">
                  <button
                    type="button"
                    title="Tabulka parametrických vzorců (Change Parameters fx)"
                    onClick={() => props.onOpenFusionStudio?.('parameters')}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#94a3b8] hover:bg-[#282d38] hover:text-[#0098ff] transition-colors"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                      <SlidersHorizontal className="h-4 w-4 text-[#0098ff]" />
                    </div>
                    <span className="mt-0.5">Parametry <ShortcutBadge code="fx" /></span>
                  </button>
                </CadTooltip>

                <CadTooltip
                  title="Konfigurace & Kalibrace fotky"
                  description="Tabulkové varianty sestavy a kalibrace referenčního pozadí domu (Canvas)."
                  stepByStep={[
                    'Vyberte nebo vytvořte variantu rozměrů pro zákazníka.',
                    'Vložte fotografii domu a zkalibrujte měřítko dvěma body.',
                    'Přepínejte mezi variantami jedním klikem.',
                  ]}
                >
                  <button
                    type="button"
                    title="Tabulkové konfigurace (Configurations) & Kalibrace fotky (Canvas)"
                    onClick={() => props.onOpenFusionStudio?.('design-tool', 'configurations')}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#94a3b8] hover:bg-[#282d38] hover:text-[#0098ff] transition-colors"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                      <Table2 className="h-4 w-4 text-[#0098ff]" />
                    </div>
                    <span className="mt-0.5">Konfigurace</span>
                  </button>
                </CadTooltip>

                <CadTooltip commandId="sketch">
                  <button
                    type="button"
                    title="Vytvořit 2D profilovou skicu rámu nebo řezu (L)"
                    onClick={() => props.onExecuteDagAction('create_sketch')}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#94a3b8] hover:bg-[#282d38] hover:text-[#0098ff] transition-colors"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                      <FusionIconSketch size={18} />
                    </div>
                    <span className="mt-0.5">Skica 2D <ShortcutBadge code="L" /></span>
                  </button>
                </CadTooltip>

                <CadTooltip commandId="extrude">
                  <button
                    type="button"
                    title="Generátor tažených profilů / CSG Join & Cut (E)"
                    onClick={() => props.onExecuteDagAction('extrude_profile')}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#94a3b8] hover:bg-[#282d38] hover:text-[#0098ff] transition-colors"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                      <FusionIconExtrude size={18} />
                    </div>
                    <span className="mt-0.5">Extrude <ShortcutBadge code="E" /></span>
                  </button>
                </CadTooltip>
              </>
            )}
          </div>
          <span className="text-center text-[9px] font-bold tracking-wider text-[#64748b]">
            {activeEnv !== 'DESIGN'
              ? activeEnvMeta.shortLabel
              : props.activeTab === 'SURFACE'
                ? 'SURFACE PATCH'
                : props.activeTab === 'FORM'
                  ? 'T-SPLINES'
                  : props.activeTab === 'SHEET_METAL'
                    ? 'SHEET METAL'
                    : props.activeTab === 'MESH'
                      ? 'MESH STL/OBJ'
                      : props.activeTab === 'ASSEMBLE'
                        ? 'JOINTS'
                        : props.activeTab === 'INSPECT'
                          ? 'INTERFERENCE'
                          : 'CREATE'}
          </span>
        </div>

        {/* PANEL 2: MODIFY / PILY / FRÉZOVÁNÍ */}
        <div className="flex flex-col justify-between border-r border-[#2d3340] px-2 pb-1 shrink-0">
          <div className="flex items-center gap-1.5">
            <CadTooltip commandId="cnc">
              <button
                type="button"
                title="Generátor úkosových řezů pily 45° na pokos (Emmegi / Pressta Eisele)"
                onClick={() => props.onExecuteDagAction('miter_cut_45')}
                className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#cbd5e1] hover:bg-[#282d38] hover:text-[#0098ff] transition-colors"
              >
                <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                  <FusionIconMiterCut size={18} />
                </div>
                <span className="mt-0.5">Pokos 45°</span>
              </button>
            </CadTooltip>

            <CadTooltip
              title="Tupý řez 90°"
              shortcut="CNC"
              description="Vygeneruje seznam 90° tupých řezů pro sloupky, příčníky a krokve."
              stepByStep={[
                'Otevřete záložku Pila v CNC modulu.',
                'Zkontrolujte délky jednotlivých tyčí v mm.',
                'Exportujte G-kód pro dvoukotoučovou pilu.',
              ]}
            >
              <button
                type="button"
                title="Generátor 90° tupých řezů pro sloupky a příčníky"
                onClick={() => props.onExecuteDagAction('butt_cut_90')}
                className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#cbd5e1] hover:bg-[#282d38] hover:text-[#0098ff] transition-colors"
              >
                <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                  <FusionIconButtCut size={18} />
                </div>
                <span className="mt-0.5">Řez 90°</span>
              </button>
            </CadTooltip>

            <CadTooltip
              title="Frézování CNC"
              shortcut="CAM"
              description="Průvodce frézováním otvorů pro zámek Cortizo 301052 a odvodňovací drážky."
              stepByStep={[
                'Vyberte kování nebo zámkovou kazetu.',
                'Ověřte hloubku a průměr frézy na obráběcím centru.',
                'Stáhněte ISO program pro CNC.',
              ]}
            >
              <button
                type="button"
                title="Průvodce frézováním kování (CNC operace pro zámek Cortizo 301052)"
                onClick={() => props.onExecuteDagAction('milling_wizard')}
                className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#cbd5e1] hover:bg-[#282d38] hover:text-[#0098ff] transition-colors"
              >
                <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                  <FusionIconMilling size={18} />
                </div>
                <span className="mt-0.5">Frézování CNC</span>
              </button>
            </CadTooltip>
          </div>
          <span className="text-center text-[9px] font-bold tracking-wider text-[#64748b]">
            {activeEnv === 'MANUFACTURE' ? 'MILLING & SAW' : 'MODIFY'}
          </span>
        </div>

        {/* PANEL 3: ASSEMBLE (EPDM, Rohovníky, Kování) */}
        <div className="flex flex-col justify-between border-r border-[#2d3340] px-2 pb-1 shrink-0">
          <div className="flex items-center gap-1.5">
            <CadTooltip commandId="bom">
              <button
                type="button"
                title="Nástroj pro vkládání EPDM těsnění s odečtem rohových spojů (4×42 mm)"
                onClick={() => props.onExecuteDagAction('insert_epdm_gasket')}
                className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#cbd5e1] hover:bg-[#282d38] hover:text-[#0098ff] transition-colors"
              >
                <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                  <FusionIconGasket size={18} />
                </div>
                <span className="mt-0.5">EPDM Těsnění</span>
              </button>
            </CadTooltip>

            <CadTooltip
              title="Rohové spojky komor"
              description="Definice lisovacích a šroubovacích rohovníků pro rámy COR 70 a COR 4200."
            >
              <button
                type="button"
                title="Definice rohových lisovacích a šroubovacích spojek komor"
                onClick={() => props.onExecuteDagAction('define_corner_joints')}
                className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#cbd5e1] hover:bg-[#282d38] hover:text-[#0098ff] transition-colors"
              >
                <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                  <FusionIconCleat size={18} />
                </div>
                <span className="mt-0.5">Rohové spojky</span>
              </button>
            </CadTooltip>

            <CadTooltip
              title="Katalog kování & zámků"
              description="Přehled kompatibilního kování Cortizo 301052, pantů Dr. Hahn a vozíků Hautau FL 190."
            >
              <button
                type="button"
                title="Katalog Cortizo & Kování (301052, Dr. Hahn, Hautau FL 190)"
                onClick={props.onOpenHardwareModal}
                className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#cbd5e1] hover:bg-[#282d38] hover:text-[#0098ff] transition-colors"
              >
                <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                  <FusionIconHardwareLock size={18} />
                </div>
                <span className="mt-0.5">Kování &amp; Zámek</span>
              </button>
            </CadTooltip>
          </div>
          <span className="text-center text-[9px] font-bold tracking-wider text-[#64748b]">
            ASSEMBLE
          </span>
        </div>

        {/* PANEL 4: CAM / VÝROBA & FUSION PYTHON API */}
        <div className="flex flex-col justify-between border-r border-[#2d3340] px-1.5 pb-1 bg-[#181c24] shrink-0">
          <div className="flex items-center gap-1">
            <CadTooltip commandId="bom">
              <button
                type="button"
                title="Kusovník a nářezový plán BOM s odečteným prořezem a metráží EPDM"
                onClick={props.onOpenBomModal}
                className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] font-semibold text-[#cbd5e1] hover:bg-[#202530] hover:text-[#0098ff] transition-colors"
              >
                <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                  <FileSpreadsheet className="h-4 w-4 text-[#cbd5e1]" />
                </div>
                <span className="mt-0.5">Kusovník <ShortcutBadge code="BOM" /></span>
              </button>
            </CadTooltip>

            <CadTooltip commandId="cnc">
              <button
                type="button"
                title="CAM Postprocesor: G-kód pro pily Pressta Eisele / Graule / Emmegi & 2D DXF"
                onClick={props.onOpenCncModal}
                className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] font-semibold text-[#cbd5e1] hover:bg-[#202530] hover:text-[#0098ff] transition-colors"
              >
                <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                  <FusionIconManufacture size={18} />
                </div>
                <span className="mt-0.5">CNC / DXF</span>
              </button>
            </CadTooltip>

            <div className="hidden 2xl:inline-flex">
              <CadTooltip
                title="Fusion 360 Python API"
                shortcut="PY"
                description="Vygeneruje spustitelný Python skript pro automatickou rekonstrukci modelu v Autodesk Fusion 360."
              >
                <button
                  type="button"
                  title="Vygenerovat spustitelný Python skript pro Autodesk Fusion 360 API"
                  onClick={props.onOpenPythonModal}
                  className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] font-semibold text-[#cbd5e1] hover:bg-[#202530] hover:text-[#0098ff] transition-colors"
                >
                  <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                    <Code2 className="h-4 w-4 text-[#cbd5e1]" />
                  </div>
                  <span className="mt-0.5">Python API</span>
                </button>
              </CadTooltip>
            </div>

            <CadTooltip
              title="1-Click Manufacturing Release"
              shortcut="MRP"
              description="Vytvoří kompletní uvolňovací balíček do výroby: NC kódy, výkres A3, kusovník BOM a FEM kontrolu."
            >
              <button
                type="button"
                title="1-Click Manufacturing Release Package (NC + Výkres A3 + BOM + FEM)"
                onClick={props.onOpenMrpModal}
                className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] font-semibold text-[#e2e8f0] hover:bg-[#202530] hover:text-[#0098ff] transition-colors"
              >
                <div className="flex h-7 w-7 items-center justify-center bg-[#1c2536] border border-[#0098ff]/50">
                  <PackageCheck className="h-4 w-4 text-[#0098ff]" />
                </div>
                <span className="mt-0.5 text-[#0098ff]">1-Click MRP</span>
              </button>
            </CadTooltip>

            {props.onOpenQuoteModal && (
              <CadTooltip
                title="Obchodní nabídka & PDF"
                shortcut="PDF"
                description="Vypočítá prodejní cenu s marží, DPH a vygeneruje tiskovou PDF nabídku se snímkem 3D scény."
              >
                <button
                  type="button"
                  title="Kompletní kalkulace ceny a tisková PDF nabídka s půdorysem"
                  onClick={props.onOpenQuoteModal}
                  className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] font-semibold text-[#e2e8f0] hover:bg-[#202530] hover:text-[#0098ff] transition-colors"
                >
                  <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                    <FileText className="h-4 w-4 text-[#0098ff]" />
                  </div>
                  <span className="mt-0.5">PDF Nabídka</span>
                </button>
              </CadTooltip>
            )}

            {props.onOpenCloudProjects && (
              <div className="hidden 2xl:inline-flex">
                <CadTooltip
                  title="Data Panel (Cloud)"
                  description="Správa cloudových zakázek, verzování projektů a firemních cenových šablon v cloudu."
                >
                  <button
                    type="button"
                    title="Data Panel: cloudové zakázky, verze a firemní presety"
                    onClick={props.onOpenCloudProjects}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] font-semibold text-[#cbd5e1] hover:bg-[#202530] hover:text-[#0098ff] transition-colors"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                      <Cloud className="h-4 w-4 text-[#cbd5e1]" />
                    </div>
                    <span className="mt-0.5">Data Panel</span>
                  </button>
                </CadTooltip>
              </div>
            )}

            {props.onExportStl && (
              <CadTooltip commandId="export-stl">
                <button
                  type="button"
                  title="Exportovat 3D sestavu do binárního souboru .STL pro 3D tisk"
                  onClick={props.onExportStl}
                  className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] font-semibold text-[#6ee7b7] hover:bg-[#202530] hover:text-[#34d399] transition-colors"
                >
                  <div className="flex h-7 w-7 items-center justify-center bg-[#10241d] border border-[#10b981]/50">
                    <Download className="h-4 w-4 text-[#34d399]" />
                  </div>
                  <span className="mt-0.5">Export <ShortcutBadge code="STL" /></span>
                </button>
              </CadTooltip>
            )}

            {props.onExportFusion360Python && (
              <CadTooltip
                title="Exportovat skript pro Fusion 360 (.py)"
                shortcut="Shift+S"
                description="Stáhne čistý parametrický skript Cortizo_IZOS_Assembly.py se 45° pokosy rámu/křídla, 90° lištami, EPDM těsněním, aktuálním sklem IZOS a 4 rohovými L-spojkami."
                stepByStep={[
                  'Klikněte pro stažení souboru Cortizo_IZOS_Assembly.py.',
                  'V Autodesk Fusion 360 stiskněte Shift + S (Scripts and Add-Ins).',
                  'Na kartě Scripts přidejte stažený soubor (+), vyberte jej a klikněte Run.',
                ]}
                proTip="Skript vytvoří userParameters v mm i dialog s BOM a objednávkou do IZOSu."
              >
                <button
                  type="button"
                  data-testid="export-fusion360-python-btn"
                  title="Exportovat skript pro Fusion 360 (.py)"
                  onClick={props.onExportFusion360Python}
                  className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] font-semibold text-[#fde68a] hover:bg-[#202530] hover:text-[#fbbf24] transition-colors"
                >
                  <div className="flex h-7 w-7 items-center justify-center bg-[#241c10] border border-[#f59e0b]/60">
                    <Code2 className="h-4 w-4 text-[#fbbf24]" />
                  </div>
                  <span className="mt-0.5">Fusion <ShortcutBadge code=".py" /></span>
                </button>
              </CadTooltip>
            )}

            {props.onExportOrderPackage && (
              <div className="hidden 2xl:inline-flex">
                <CadTooltip
                  title="Výrobní složka zakázky"
                  description="Vyexportuje balíček souborů pro výrobu (objednávka IZOS, Cortizo nářez, DXF a STL)."
                >
                  <button
                    type="button"
                    title="Exportovat kompletní výrobní složku (IZOS + Cortizo + DXF + STL)"
                    onClick={props.onExportOrderPackage}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] font-semibold text-[#cbd5e1] hover:bg-[#202530] hover:text-[#0098ff] transition-colors"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                      <FolderArchive className="h-4 w-4 text-[#38bdf8]" />
                    </div>
                    <span className="mt-0.5">Výrobní složka</span>
                  </button>
                </CadTooltip>
              </div>
            )}

            {props.onOpenCncSenderModal && (
              <div className="hidden 2xl:inline-flex">
                <CadTooltip
                  title="Přímý USB CNC Odesílač"
                  description="Odešle ISO G-kód přímo přes sériový port (USB/COM) do CNC pily nebo 3D tiskárny."
                >
                  <button
                    type="button"
                    title="Přímý odesílač G-kódu (USB CNC / 3D Tiskárna)"
                    onClick={props.onOpenCncSenderModal}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] font-semibold text-[#cbd5e1] hover:bg-[#202530] hover:text-[#0098ff] transition-colors"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                      <Usb className="h-4 w-4 text-[#f59e0b]" />
                    </div>
                    <span className="mt-0.5">USB CNC</span>
                  </button>
                </CadTooltip>
              </div>
            )}

            {/* Overflow "Více ▾" menu pro 1280px–1440px obrazovky */}
            <div className="relative">
              <CadTooltip
                title="Další nástroje"
                description="Sekundární exporty, 2D řezy, laserové zaměření a porovnání variant."
              >
                <button
                  type="button"
                  data-testid="ribbon-more-btn"
                  onClick={() => setMoreMenuOpen((o) => !o)}
                  className={`flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] font-semibold transition-colors ${
                    moreMenuOpen
                      ? 'bg-[#1c2536] text-[#0098ff]'
                      : 'text-[#cbd5e1] hover:bg-[#202530] hover:text-[#0098ff]'
                  }`}
                >
                  <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                    <MoreHorizontal className="h-4 w-4 text-[#38bdf8]" />
                  </div>
                  <span className="mt-0.5">Více ▾</span>
                </button>
              </CadTooltip>

              {moreMenuOpen && (
                <div className="absolute right-0 top-[56px] z-50 w-56 border border-[#2d3340] bg-[#14161c] py-1 text-[11px] shadow-2xl">
                  {props.onOpenLaserSurveyModal && (
                    <button
                      type="button"
                      onClick={() => {
                        props.onOpenLaserSurveyModal?.();
                        setMoreMenuOpen(false);
                      }}
                      className="flex w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left text-[#cbd5e1] hover:bg-[#1c2536] hover:text-[#0098ff]"
                    >
                      <Crosshair className="h-3.5 w-3.5 text-[#38bdf8]" />
                      <span>Laserové zaměření</span>
                    </button>
                  )}
                  {props.onOpenVariantCompareModal && (
                    <button
                      type="button"
                      onClick={() => {
                        props.onOpenVariantCompareModal?.();
                        setMoreMenuOpen(false);
                      }}
                      className="flex w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left text-[#cbd5e1] hover:bg-[#1c2536] hover:text-[#0098ff]"
                    >
                      <GitCompare className="h-3.5 w-3.5 text-[#10b981]" />
                      <span>Porovnání variant A / B</span>
                    </button>
                  )}
                  {props.onOpenProfileSections && (
                    <button
                      type="button"
                      onClick={() => {
                        props.onOpenProfileSections?.();
                        setMoreMenuOpen(false);
                      }}
                      className="flex w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left text-[#cbd5e1] hover:bg-[#1c2536] hover:text-[#0098ff]"
                    >
                      <Layers className="h-3.5 w-3.5 text-[#0098ff]" />
                      <span>2D Řezy komorami</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      props.onOpenPythonModal();
                      setMoreMenuOpen(false);
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left text-[#cbd5e1] hover:bg-[#1c2536] hover:text-[#0098ff]"
                  >
                    <Code2 className="h-3.5 w-3.5 text-[#94a3b8]" />
                    <span>Fusion Python API</span>
                  </button>
                  {props.onExportFusion360Python && (
                    <button
                      type="button"
                      onClick={() => {
                        props.onExportFusion360Python?.();
                        setMoreMenuOpen(false);
                      }}
                      className="flex w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left text-[#fde68a] hover:bg-[#241c10] hover:text-[#fbbf24]"
                    >
                      <Download className="h-3.5 w-3.5 text-[#fbbf24]" />
                      <span>Exportovat skript pro Fusion 360 (.py)</span>
                    </button>
                  )}
                  {props.onExportOrderPackage && (
                    <button
                      type="button"
                      onClick={() => {
                        props.onExportOrderPackage?.();
                        setMoreMenuOpen(false);
                      }}
                      className="flex w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left text-[#cbd5e1] hover:bg-[#1c2536] hover:text-[#0098ff]"
                    >
                      <FolderArchive className="h-3.5 w-3.5 text-[#38bdf8]" />
                      <span>Výrobní složka</span>
                    </button>
                  )}
                  {props.onOpenCncSenderModal && (
                    <button
                      type="button"
                      onClick={() => {
                        props.onOpenCncSenderModal?.();
                        setMoreMenuOpen(false);
                      }}
                      className="flex w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left text-[#cbd5e1] hover:bg-[#1c2536] hover:text-[#0098ff]"
                    >
                      <Usb className="h-3.5 w-3.5 text-[#f59e0b]" />
                      <span>USB CNC / G-kód</span>
                    </button>
                  )}
                  {props.onOpenCloudProjects && (
                    <button
                      type="button"
                      onClick={() => {
                        props.onOpenCloudProjects?.();
                        setMoreMenuOpen(false);
                      }}
                      className="flex w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left text-[#cbd5e1] hover:bg-[#1c2536] hover:text-[#0098ff]"
                    >
                      <Cloud className="h-3.5 w-3.5 text-[#10b981]" />
                      <span>Data Panel (Cloud)</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
          <span className="text-center text-[9px] font-bold tracking-wider text-[#64748b]">
            CAM / EXPORT
          </span>
        </div>

        {/* PANEL 5: INSPECT & VALIDACE */}
        <div className="flex flex-col justify-between border-r border-[#2d3340] px-1.5 pb-1 shrink-0">
          <div className="flex items-center gap-1">
            {props.onOpenProfileSections && (
              <div className="hidden 2xl:inline-flex">
                <CadTooltip
                  title="2D Řezy komorami"
                  description="Detailní technické řezy profily COR 70 / COR 4200 / Roof včetně tepelných izoterm."
                >
                  <button
                    type="button"
                    title="Detailní 2D CAD řezy komorami COR 70 / COR 4200 / Roof a tepelné izotermy"
                    onClick={props.onOpenProfileSections}
                    className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#cbd5e1] hover:bg-[#282d38] hover:text-[#0098ff] transition-colors"
                  >
                    <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                      <Layers className="h-4 w-4 text-[#0098ff]" />
                    </div>
                    <span className="mt-0.5">2D Řezy</span>
                  </button>
                </CadTooltip>
              </div>
            )}

            {props.onToggleSunPathPanel && (
              <CadTooltip
                title="Sluneční studie (ČR)"
                description="Simulace reálné polohy slunce a stínů pro Prahu/Brno/Ostravu podle ročního období a hodiny."
              >
                <button
                  type="button"
                  data-testid="ribbon-sun-btn"
                  onClick={props.onToggleSunPathPanel}
                  className={`flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] font-semibold transition-colors ${
                    props.sunPathEnabled
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'text-[#cbd5e1] hover:bg-[#282d38] hover:text-amber-300'
                  }`}
                >
                  <div
                    className={`flex h-7 w-7 items-center justify-center border ${
                      props.sunPathEnabled
                        ? 'border-amber-400 bg-amber-950/50'
                        : 'border-[#2d3340] bg-[#202530]'
                    }`}
                  >
                    <Sun className="h-4 w-4 text-amber-400" />
                  </div>
                  <span className="mt-0.5">Slunce ČSN</span>
                </button>
              </CadTooltip>
            )}

            <CadTooltip
              title="Validace tolerance & statiky"
              description="Spustí kontrolu geometrických tolerancí, průhybu L/200 a přerušených tepelných mostů PA66."
            >
              <button
                type="button"
                title="Ověřit geometrické tolerance, FEM průhyb L/200 a tepelné mosty PA66"
                onClick={() => props.onExecuteDagAction('run_integrity_check')}
                className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#cbd5e1] hover:bg-[#282d38] hover:text-[#0098ff] transition-colors"
              >
                <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                  <ShieldCheck className="h-4 w-4 text-[#cbd5e1]" />
                </div>
                <span className="mt-0.5">Validace</span>
              </button>
            </CadTooltip>

            <CadTooltip
              title="Zobrazit / skrýt 3D kóty"
              description="Přepíná viditelnost plovoucích rozměrových kót v 3D prostoru."
            >
              <button
                type="button"
                title="Přepnout rozměrové kóty v 3D scéně"
                onClick={() => props.onExecuteDagAction('toggle_dimensions')}
                className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#cbd5e1] hover:bg-[#282d38] hover:text-[#0098ff] transition-colors"
              >
                <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                  <Ruler className="h-4 w-4 text-[#cbd5e1]" />
                </div>
                <span className="mt-0.5">Kóty</span>
              </button>
            </CadTooltip>

            {props.onOpenNormsModal && (
              <CadTooltip
                title="Normy ČSN & Montáž"
                description="Vyhodnocení NSZ č. 283/2021 Sb., sněhových/větrných oblastí ČSN a 7-fázový postup montáže a zasklívání."
              >
                <button
                  type="button"
                  title="Česká legislativa (NSZ č. 283/2021 Sb.), Normy ČSN/EN a 7-fázový postup montáže"
                  onClick={props.onOpenNormsModal}
                  className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] font-semibold text-[#38bdf8] hover:bg-[#282d38] hover:text-white transition-colors"
                >
                  <div className="flex h-7 w-7 items-center justify-center bg-[#1c2536] border border-[#0098ff]/50">
                    <Scale className="h-4 w-4 text-[#38bdf8]" />
                  </div>
                  <span className="mt-0.5">Normy ČSN &amp; Montáž</span>
                </button>
              </CadTooltip>
            )}

            {props.onToggleTransformGizmo && (
              <CadTooltip commandId="move">
                <button
                  type="button"
                  title="Interaktivní 3D Transform Gizmo: Move / Rotate (M)"
                  onClick={props.onToggleTransformGizmo}
                  className={`flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] transition-colors ${
                    props.transformGizmoActive
                      ? 'bg-[#0098ff]/20 text-[#38bdf8]'
                      : 'text-[#cbd5e1] hover:bg-[#282d38] hover:text-[#0098ff]'
                  }`}
                >
                  <div className={`flex h-7 w-7 items-center justify-center border ${props.transformGizmoActive ? 'bg-[#1c2536] border-[#0098ff]' : 'bg-[#202530] border-[#2d3340]'}`}>
                    <Move className="h-4 w-4" />
                  </div>
                  <span className="mt-0.5">Move <ShortcutBadge code="M" /></span>
                </button>
              </CadTooltip>
            )}

            <CadTooltip commandId="home-view">
              <button
                type="button"
                title="Přizpůsobit pohled modelu (F)"
                onClick={props.onZoomExtents}
                className="flex cursor-pointer flex-col items-center justify-center p-1 text-[10px] text-[#cbd5e1] hover:bg-[#282d38] hover:text-[#0098ff] transition-colors"
              >
                <div className="flex h-7 w-7 items-center justify-center bg-[#202530] border border-[#2d3340]">
                  <Maximize2 className="h-4 w-4 text-[#cbd5e1]" />
                </div>
                <span className="mt-0.5">Fit <ShortcutBadge code="F" /></span>
              </button>
            </CadTooltip>
          </div>
          <span className="text-center text-[9px] font-bold tracking-wider text-[#64748b]">
            INSPECT
          </span>
        </div>

        {/* PANEL 6: SELECT */}
        <div className="flex flex-col justify-between px-2 pb-1 shrink-0">
          <div className="flex items-center gap-1">
            {(['all', 'part', 'face', 'edge'] as const).map((filter) => (
              <CadTooltip key={filter} commandId="select">
                <button
                  type="button"
                  title={`Filtr výběru: ${filter}`}
                  onClick={() => props.onSelectionFilterChange(filter)}
                  className={`flex cursor-pointer flex-col items-center justify-center px-1.5 py-1 text-[9px] font-bold transition-colors ${
                    props.selectionFilter === filter
                      ? 'bg-[#0098ff] text-white'
                      : 'text-[#94a3b8] hover:bg-[#282d38] hover:text-[#f1f5f9]'
                  }`}
                >
                  <MousePointer2 className="h-3.5 w-3.5 mt-0.5" />
                  <span className="capitalize">{filter}</span>
                </button>
              </CadTooltip>
            ))}
          </div>
          <span className="text-center text-[9px] font-bold tracking-wider text-[#64748b]">
            SELECT
          </span>
        </div>
      </div>
    </header>
  );
}
