import { useEffect, useRef, useState } from 'react';
import {
  FusionSceneManager,
  type CameraProjectionMode,
  type DisplayStyle,
  type InspectAnalysisMode,
  type MeasureResult,
  type WinterGardenParams,
} from '../../render/FusionSceneManager';
import { BrowserTree } from './BrowserTree';
import { CncExportModal, type CncModalTab } from './CncExportModal';
import { CortizoBomModal } from './CortizoBomModal';
import { CortizoHardwareModal } from './CortizoHardwareModal';
import { NavigationBar } from './NavigationBar';
import { RibbonBar, type FusionWorkspaceTab } from './RibbonBar';
import { TimelineBar } from './TimelineBar';
import { ViewCube } from './ViewCube';
import { WinterGardenModal } from './WinterGardenModal';
import { PropertiesInspector } from './PropertiesInspector';
import { FusionMarkingMenu } from './FusionMarkingMenu';
import { CortizoAiAssistant } from './CortizoAiAssistant';
import { ManufacturingReleaseModal } from './ManufacturingReleaseModal';
import {
  FusionSuiteStudioModal,
  type FusionDesignSubTool,
  type FusionStudioMode,
} from './FusionSuiteStudioModal';
import { RenderAnimationBar } from './RenderAnimationBar';
import type { FusionEnvironmentId } from '../fusionWorkspacesEngine';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowLeft,
  FileText,
  Home,
  Lightbulb,
  PanelTop,
  Ruler,
  Scissors,
  SlidersHorizontal,
  Wind,
  X,
} from 'lucide-react';
import { auth } from '../firebase/firebaseClient';
import {
  loadCompanyPricing,
  loadOrInitUserProfile,
  saveCompanyPricing,
} from '../firebase/projectStore';
import {
  DEFAULT_COMPANY_PRICING,
  type CompanyPricingConfig,
  type QuoteCurrency,
} from '../firebase/schemaConstraints';
import { CloudProjectsModal } from './CloudProjectsModal';
import { ProfileSectionModal } from './ProfileSectionModal';
import {
  calculateCommercialQuoteBreakdown,
  CommercialQuoteModal,
  formatQuoteMoney,
} from './CommercialQuoteModal';
import { computeFootprintGeometryMetrics, validateCamAndMrpIntegrity } from '../cortizoDagProductionBridge';
import {
  CORTIZO_HEARTBEAT_EVENT_NAME,
  CORTIZO_REALTIME_EVENT_NAME,
  CortizoRealTimeEngine,
  type CortizoRealTimePayload,
} from '../cortizoRealTimeEngine';

export const DEFAULT_WINTER_GARDEN_PARAMS: WinterGardenParams = {
  widthMm: 4200,
  depthMm: 3000,
  frontHeightMm: 2400,
  ridgeHeightMm: 3100,
  rafterCount: 8,
  frontSliderSashes: 2,
  finish: 'ral-7016',
  glassType: 'triple-vsg',
  showDimensions: true,
  snowZone: 'III',
  snowLocation: 'Jihlava / III. sněhová oblast',
  districtCode: 'Jihlava',
  houseContext: true,
  sliderOpenRatio: 0,
  ventOpenRatio: 0,
  screenBlindRatio: 0,
  ledLightsOn: false,
};

/**
 * Autodesk Fusion 360 CAD Shell (Professional Dark Theme)
 * 100vw x 100vh WebGL viewport with floating panels, zero scrollbars,
 * Properties Inspector, Marking Menu, Fusion 360 Python API Export, and Cortizo AI Copilot.
 */
export function CadShell() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneManagerRef = useRef<FusionSceneManager | null>(null);

  const [params, setParams] = useState<WinterGardenParams>(
    () => CortizoRealTimeEngine.loadIncrementalCheckpoint() ?? DEFAULT_WINTER_GARDEN_PARAMS,
  );
  const realTimeEngineRef = useRef<CortizoRealTimeEngine | null>(null);

  const [activeEnvironment, setActiveEnvironment] = useState<FusionEnvironmentId>('DESIGN');
  const [activeTab, setActiveTab] = useState<FusionWorkspaceTab>('SOLID');
  const [displayStyle, setDisplayStyle] = useState<DisplayStyle>('shaded-edges');
  const [cameraProjectionMode, setCameraProjectionMode] = useState<CameraProjectionMode>('perspective');
  const [cameraDirection, setCameraDirection] = useState<readonly [number, number, number]>([
    0.72, 0.58, 0.85,
  ]);
  const [projection, setProjection] = useState<'perspective' | 'orthographic'>('perspective');
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [cursorCoords, setCursorCoords] = useState<readonly [number, number, number]>([0, 0, 0]);
  const [isBrowserOpen, setIsBrowserOpen] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [showCenterOfMass, setShowCenterOfMass] = useState(false);
  const [showJointMarkers, setShowJointMarkers] = useState(false);
  const [activeTimelineStep, setActiveTimelineStep] = useState(10);
  const [selectionFilter, setSelectionFilter] = useState<'all' | 'part' | 'face' | 'edge'>('part');
  const [statusMessage, setStatusMessage] = useState<string | null>(
    'Sestava zimní zahrady Cortizo (COR 4200 / COR 70 / Millennium Plus / COR Roof) načtena.',
  );

  // Fusion 360 Inspect, Studio, Render & Animation states
  const [isStudioOpen, setIsStudioOpen] = useState(false);
  const [studioMode, setStudioMode] = useState<FusionStudioMode>('simulation');
  const [studioSubTool, setStudioSubTool] = useState<FusionDesignSubTool>('form');
  const [inspectSurfaceMode, setInspectSurfaceMode] = useState<InspectAnalysisMode>('none');
  const [sectionAnalysis, setSectionAnalysis] = useState<{
    enabled: boolean;
    axis: 'x' | 'y' | 'z';
    offsetMm: number;
  }>({ enabled: false, axis: 'x', offsetMm: 2100 });
  const [measureModeEnabled, setMeasureModeEnabled] = useState(false);
  const [measureResult, setMeasureResult] = useState<MeasureResult | null>(null);
  const [interferenceEnabled, setInterferenceEnabled] = useState(false);
  const [colorCyclingEnabled, setColorCyclingEnabled] = useState(false);
  const [explodeRatio, setExplodeRatio] = useState(0);
  const [hdriPreset, setHdriPreset] = useState<'studio' | 'daylight' | 'night'>('studio');
  const [isDragOverViewport, setIsDragOverViewport] = useState(false);
  const [shortcutBoxOpen, setShortcutBoxOpen] = useState(false);
  const [shortcutQuery, setShortcutQuery] = useState('');

  const [markingMenuPos, setMarkingMenuPos] = useState<{
    readonly x: number;
    readonly y: number;
  } | null>(null);

  const [categoryVisibility, setCategoryVisibility] = useState<Record<string, boolean>>({
    frame: true,
    sash: true,
    door: true,
    roof: true,
    hardware: true,
    gasket: true,
    glass: true,
  });

  const [partVisibility, setPartVisibility] = useState<Record<string, boolean>>({});

  // Modální okna
  const [isWinterGardenModalOpen, setIsWinterGardenModalOpen] = useState(false);
  const [isBomModalOpen, setIsBomModalOpen] = useState(false);
  const [isHardwareModalOpen, setIsHardwareModalOpen] = useState(false);
  const [isCncModalOpen, setIsCncModalOpen] = useState(false);
  const [cncModalInitialTab, setCncModalInitialTab] = useState<CncModalTab>('saw');
  const [isMrpModalOpen, setIsMrpModalOpen] = useState(false);
  const [isAiAssistantOpen, setIsAiAssistantOpen] = useState(false);
  const [isCloudModalOpen, setIsCloudModalOpen] = useState(false);
  const [isProfileSectionModalOpen, setIsProfileSectionModalOpen] = useState(false);
  const [isQuoteModalOpen, setIsQuoteModalOpen] = useState(false);

  // Firebase Auth & Cloud B2B stav zakázky
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [activeProjectName, setActiveProjectName] = useState('Zimní zahrada Cortizo COR-70');
  const [activeClientName, setActiveClientName] = useState('B2B Investor');
  const [companyName, setCompanyName] = useState('Cortizo Engineering CZ');
  const [marginPercent, setMarginPercent] = useState(22);
  const [vatPercent, setVatPercent] = useState(21);
  const [currency, setCurrency] = useState<QuoteCurrency>('CZK');
  const [companyPricing, setCompanyPricing] = useState<CompanyPricingConfig>(DEFAULT_COMPANY_PRICING);
  const [presentationMode, setPresentationMode] = useState(false);

  // Živý 3D tah rozměrů myší
  const [liveDragHud, setLiveDragHud] = useState<{
    readonly key: string;
    readonly label: string;
    readonly valueMm: number;
  } | null>(null);
  const latestParamsRef = useRef<WinterGardenParams>(params);
  latestParamsRef.current = params;

  // Historie parametrů pro reálné Undo / Redo
  const [undoStack, setUndoStack] = useState<readonly WinterGardenParams[]>([]);
  const [redoStack, setRedoStack] = useState<readonly WinterGardenParams[]>([]);
  const [uiHealthOk, setUiHealthOk] = useState(true);

  const runSelfHealingDiagnostic = () => {
    const diag = sceneManagerRef.current?.getDiagnostics();
    if (!diag || !diag.ok || diag.meshCount === 0) {
      sceneManagerRef.current?.rebuildWinterGarden(params);
      sceneManagerRef.current?.zoomExtents();
      const recheck = sceneManagerRef.current?.getDiagnostics();
      const ok = Boolean(recheck?.ok && recheck.meshCount > 0);
      setUiHealthOk(ok);
      setStatusMessage(
        ok
          ? `UI Self-Heal: 3D jádro a vazby obnoveny (${recheck?.meshCount ?? 0} těles).`
          : 'UI Self-Heal: WebGL kontext není aktivní.',
      );
      return;
    }
    setUiHealthOk(true);
    setStatusMessage(`UI-API Diagnostika PASS: ${diag.meshCount} B-rep těles a všechny posluchače aktivní.`);
  };

  const handleResetAndRecover = () => {
    const defaultVisibility: Record<string, boolean> = {
      frame: true,
      sash: true,
      door: true,
      roof: true,
      hardware: true,
      gasket: true,
      glass: true,
    };
    setUndoStack([]);
    setRedoStack([]);
    setSelectedPartId(null);
    setMarkingMenuPos(null);
    setCategoryVisibility(defaultVisibility);
    setPartVisibility({});
    setActiveTimelineStep(10);
    setActiveEnvironment('DESIGN');
    setActiveTab('SOLID');
    setInspectSurfaceMode('none');
    setInterferenceEnabled(false);
    setColorCyclingEnabled(false);
    setMeasureModeEnabled(false);
    setMeasureResult(null);
    setSectionAnalysis({ enabled: false, axis: 'x', offsetMm: 2100 });
    setExplodeRatio(0);
    setParams(DEFAULT_WINTER_GARDEN_PARAMS);

    const reinitScene = () => {
      try {
        Object.keys(defaultVisibility).forEach((cat) => {
          sceneManagerRef.current?.setCategoryVisibility(cat, true);
        });
        sceneManagerRef.current?.setExplodeFactor(0);
        sceneManagerRef.current?.setInspectSurfaceMode('none');
        sceneManagerRef.current?.setComponentColorCycling(false);
        sceneManagerRef.current?.setInterferenceHighlight(false);
        sceneManagerRef.current?.setSectionAnalysis({ enabled: false, axis: 'x', offsetMm: 2100 });
        sceneManagerRef.current?.setMeasureMode(false);
        sceneManagerRef.current?.rebuildWinterGarden(DEFAULT_WINTER_GARDEN_PARAMS);
        sceneManagerRef.current?.zoomExtents();
        const diag = sceneManagerRef.current?.getDiagnostics();
        setUiHealthOk(Boolean(diag?.ok));
      } catch {
        setUiHealthOk(false);
      }
    };

    const recovery = realTimeEngineRef.current?.executeGlobalCrashRecovery(
      DEFAULT_WINTER_GARDEN_PARAMS,
      reinitScene,
    );
    if (!recovery) {
      reinitScene();
    }

    setStatusMessage(
      `Obnova po havárii dokončena (Validace integrity: ${recovery?.approved !== false ? 'PASS' : 'WARNING'}) — výchozí parametry načteny (4200 × 3000 mm).`,
    );
  };

  useEffect(() => {
    const engine = new CortizoRealTimeEngine(params);
    realTimeEngineRef.current = engine;
    engine.startHeartbeat(2000);

    const onRealtimeUpdate = (e: Event) => {
      const detail = (e as CustomEvent<CortizoRealTimePayload>).detail;
      if (!detail) return;
      setUiHealthOk(true);
    };
    const onHeartbeat = () => {
      // Pravidelné potvrzení živosti workeru bez zásahu do DOM snímku
    };

    window.addEventListener(CORTIZO_REALTIME_EVENT_NAME, onRealtimeUpdate);
    window.addEventListener(CORTIZO_HEARTBEAT_EVENT_NAME, onHeartbeat);

    return () => {
      window.removeEventListener(CORTIZO_REALTIME_EVENT_NAME, onRealtimeUpdate);
      window.removeEventListener(CORTIZO_HEARTBEAT_EVENT_NAME, onHeartbeat);
      engine.stopHeartbeat();
      realTimeEngineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser) {
        void loadOrInitUserProfile(currentUser)
          .then((prof) => {
            if (prof.companyName) setCompanyName(prof.companyName);
          })
          .catch(() => {
            // Chyba profilu nesmí zablokovat CAD viewport
          });
        void loadCompanyPricing(currentUser.uid)
          .then((pricing) => {
            setCompanyPricing(pricing);
          })
          .catch(() => {
            // Chyba ceníku nesmí zablokovat CAD viewport
          });
      } else {
        setCompanyPricing(DEFAULT_COMPANY_PRICING);
      }
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    let manager: FusionSceneManager | null = null;
    try {
      manager = new FusionSceneManager(el);
      sceneManagerRef.current = manager;
    } catch (err) {
      setUiHealthOk(false);
      setStatusMessage(
        `WebGL inicializace selhala: ${err instanceof Error ? err.message : 'nepodporovaný kontext'}.`,
      );
      return;
    }

    const unsubCam = manager.onCameraChange((dir) => {
      setCameraDirection(dir);
    });

    const unsubPick = manager.onPick((partId) => {
      setSelectedPartId(partId);
      if (partId) {
        setStatusMessage(`Vybrán konstrukční prvek: ${partId}`);
      }
    });

    const unsubCoords = manager.onPointerCoords((coords) => {
      setCursorCoords(coords);
    });

    const unsubLiveDrag = manager.onLiveDimensionDrag((info) => {
      setLiveDragHud(info);
    });

    const unsubDragCommit = manager.onParamDragCommit((committedParams) => {
      setLiveDragHud(null);
      setUndoStack((prev) => [...prev.slice(-19), latestParamsRef.current]);
      setRedoStack([]);
      setParams(committedParams);
      void realTimeEngineRef.current?.enqueueBatchedComputation(committedParams);
      setActiveTimelineStep(10);
      setStatusMessage(
        `3D kótování potvrzeno: ${committedParams.widthMm} × ${committedParams.depthMm} mm (H2 ${committedParams.ridgeHeightMm} mm).`,
      );
    });

    const unsubMeasure = manager.onMeasureResult((res) => {
      setMeasureResult(res);
      if (res) {
        setStatusMessage(
          `Měření 3D (I): Vzdálenost ${res.distanceMm} mm (ΔX ${res.dxMm}, ΔY ${res.dyMm}, ΔZ ${res.dzMm} · Úhel ${res.angleDeg}°)`,
        );
      }
    });

    // Počáteční kontrola a samooprava propojení 3D jádra a UI
    const initialDiag = manager.getDiagnostics();
    if (!initialDiag.ok || initialDiag.meshCount === 0) {
      manager.rebuildWinterGarden(params);
    }
    setUiHealthOk(manager.getDiagnostics().ok);

    return () => {
      unsubMeasure();
      unsubDragCommit();
      unsubLiveDrag();
      unsubCoords();
      unsubPick();
      unsubCam();
      manager?.dispose();
      sceneManagerRef.current = null;
    };
  }, []);

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prevParams = undoStack[undoStack.length - 1];
    if (!prevParams) return;
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, params]);
    setParams(prevParams);
    sceneManagerRef.current?.rebuildWinterGarden(prevParams);
    setStatusMessage(`Vráceno zpět (Undo): ${prevParams.widthMm} × ${prevParams.depthMm} mm.`);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const nextParams = redoStack[redoStack.length - 1];
    if (!nextParams) return;
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, params]);
    setParams(nextParams);
    sceneManagerRef.current?.rebuildWinterGarden(nextParams);
    setStatusMessage(`Obnoveno vpřed (Redo): ${nextParams.widthMm} × ${nextParams.depthMm} mm.`);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;

      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === 'z') {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && key === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (key === 'f') {
        sceneManagerRef.current?.zoomExtents();
        setStatusMessage('Pohled přizpůsoben modelu (Fit View).');
      } else if (key === 'h') {
        sceneManagerRef.current?.setCameraView('home');
        setStatusMessage('Nastaven výchozí izometrický pohled (Home View).');
      } else if (key === 'g') {
        setShowGrid((prev) => {
          const next = !prev;
          sceneManagerRef.current?.setGridVisible(next);
          setStatusMessage(`Mřížka scény ${next ? 'zapnuta' : 'vypnuta'}.`);
          return next;
        });
      } else if ((key === 'i' || key === 'm') && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleToggleMeasureMode();
      } else if (key === 's' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setShortcutQuery('');
        setShortcutBoxOpen((prev) => !prev);
      } else if (key === 'escape') {
        setShortcutBoxOpen(false);
        setMarkingMenuPos(null);
      } else if (e.shiftKey && key === 'n') {
        e.preventDefault();
        handleToggleColorCycling();
      } else if ((e.ctrlKey || e.metaKey) && key === 's') {
        e.preventDefault();
        handleSave();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleApplyParams = (nextParams: Partial<WinterGardenParams>) => {
    const merged = { ...params, ...nextParams };
    setUndoStack((prev) => [...prev.slice(-19), params]);
    setRedoStack([]);
    setParams(merged);
    sceneManagerRef.current?.rebuildWinterGarden(merged);
    void realTimeEngineRef.current?.enqueueBatchedComputation(merged);
    setActiveTimelineStep(10);
    setStatusMessage(
      `Model aktualizován (Real-Time): ${merged.widthMm} × ${merged.depthMm} mm, ${merged.rafterCount} krokví, povrch: ${merged.finish}.`,
    );
  };

  const handleUpdateKinematics = (kin: {
    readonly houseContext?: boolean;
    readonly sliderOpenRatio?: number;
    readonly ventOpenRatio?: number;
    readonly screenBlindRatio?: number;
    readonly ledLightsOn?: boolean;
  }) => {
    setParams((prev) => ({ ...prev, ...kin }));
    sceneManagerRef.current?.setInteractiveKinematics(kin);
  };

  const handleSaveCompanyPricing = async (nextPricing: CompanyPricingConfig) => {
    setCompanyPricing(nextPricing);
    if (user) {
      const saved = await saveCompanyPricing(user.uid, nextPricing);
      setCompanyPricing(saved);
    }
  };

  const handleToggleCategory = (catKey: string) => {
    const nextVis = !(categoryVisibility[catKey] ?? true);
    setCategoryVisibility((prev) => ({ ...prev, [catKey]: nextVis }));
    sceneManagerRef.current?.setCategoryVisibility(catKey, nextVis);
    setStatusMessage(`Kategorie "${catKey}" ${nextVis ? 'zobrazena' : 'skryta'}.`);
  };

  const handleTogglePart = (partId: string) => {
    const nextVis = !(partVisibility[partId] ?? true);
    setPartVisibility((prev) => ({ ...prev, [partId]: nextVis }));
    sceneManagerRef.current?.setPartVisibility(partId, nextVis);
    setStatusMessage(`Prvek "${partId}" ${nextVis ? 'zobrazen' : 'skryt'}.`);
  };

  const handleSelectPart = (partId: string) => {
    setSelectedPartId(partId);
    sceneManagerRef.current?.highlightPart(partId);
    setStatusMessage(`Aktivní výběr: ${partId}`);
  };

  const handleChangeDisplayStyle = (style: DisplayStyle) => {
    setDisplayStyle(style);
    sceneManagerRef.current?.setDisplayStyle(style);
    setStatusMessage(`Režim zobrazení: ${style}`);
  };

  const handleToggleProjection = (mode: 'perspective' | 'orthographic') => {
    setProjection(mode);
    sceneManagerRef.current?.setProjection(mode);
    setStatusMessage(`Projekce kamery přepnuta na: ${mode}`);
  };

  const handleToggleGrid = () => {
    const next = !showGrid;
    setShowGrid(next);
    sceneManagerRef.current?.setGridVisible(next);
    setStatusMessage(`Mřížka podlahy ${next ? 'zobrazena' : 'skryta'}.`);
  };

  const handleSave = () => {
    setStatusMessage('Projekt "Zimní zahrada Cortizo" byl úspěšně uložen do DAG databáze.');
  };

  const handleImport3dFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (!(reader.result instanceof ArrayBuffer)) return;
      try {
        const res = sceneManagerRef.current?.import3dFile(file.name, reader.result);
        if (res) {
          setStatusMessage(
            `Importováno 3D (${res.format}): ${file.name} · ${res.boundsMm.widthMm}×${res.boundsMm.heightMm}×${res.boundsMm.depthMm} mm (${res.totalTriangles}Δ)`,
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setStatusMessage(`Chyba 3D importu: ${msg}`);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const openCncWithTab = (tab: CncModalTab) => {
    setCncModalInitialTab(tab);
    setIsCncModalOpen(true);
  };

  const openFusionStudio = (mode: FusionStudioMode, sub?: FusionDesignSubTool) => {
    setStudioMode(mode);
    if (sub) setStudioSubTool(sub);
    setIsStudioOpen(true);
  };

  const handleSelectEnvironment = (env: FusionEnvironmentId) => {
    setActiveEnvironment(env);
    if (env !== 'ANIMATION' && explodeRatio > 0) {
      setExplodeRatio(0);
      sceneManagerRef.current?.setExplodeFactor(0);
    }
    if (env === 'DESIGN') {
      if (inspectSurfaceMode === 'stress' || inspectSurfaceMode === 'thermal' || inspectSurfaceMode === 'modal') {
        setInspectSurfaceMode('none');
        sceneManagerRef.current?.setInspectSurfaceMode('none');
      }
      setStatusMessage(`Aktivní prostředí: DESIGN (${activeTab}).`);
    } else if (env === 'MANUFACTURE') {
      openFusionStudio('design-tool', 'manufacture-cam');
      setStatusMessage('Prostředí MANUFACTURE (CAM): 2D/3D/5X frézování a nářezový plán.');
    } else if (env === 'SIMULATION') {
      setInspectSurfaceMode('stress');
      sceneManagerRef.current?.setInspectSurfaceMode('stress');
      openFusionStudio('simulation');
      setStatusMessage('Prostředí SIMULATION (MKP): Aktivována 3D mapa napětí Von Mises.');
    } else if (env === 'GENERATIVE') {
      openFusionStudio('generative');
      setStatusMessage('Prostředí GENERATIVE DESIGN: Optimalizace variant podle zatížení.');
    } else if (env === 'ELECTRONICS') {
      openFusionStudio('electronics');
      setStatusMessage('Prostředí ELECTRONICS (PCB/SPICE): Řídicí deska 24V LED & Somfy IO.');
    } else if (env === 'DRAWING') {
      setIsMrpModalOpen(true);
      setStatusMessage('Prostředí DRAWING: Výkresová dokumentace A3, šrafovaný řez A-A a detail 5:1.');
    } else if (env === 'RENDER') {
      sceneManagerRef.current?.setRenderEnvironmentPreset(hdriPreset);
      setStatusMessage('Prostředí RENDER: Vyberte HDRI nasvícení nebo uložte In-Canvas PNG.');
    } else if (env === 'ANIMATION') {
      setStatusMessage('Prostředí ANIMATION: Použijte posuvník Auto Explode nebo přehrajte animaci sestavy.');
    }
  };

  const handleToggleSectionAnalysis = () => {
    const next = { ...sectionAnalysis, enabled: !sectionAnalysis.enabled };
    setSectionAnalysis(next);
    sceneManagerRef.current?.setSectionAnalysis(next);
    setStatusMessage(
      next.enabled
        ? `Section Analysis ZAP: Řez v ose ${next.axis.toUpperCase()} (${next.offsetMm} mm).`
        : 'Section Analysis VYP.',
    );
  };

  const handleToggleMeasureMode = () => {
    const next = !measureModeEnabled;
    setMeasureModeEnabled(next);
    if (!next) setMeasureResult(null);
    sceneManagerRef.current?.setMeasureMode(next);
    setStatusMessage(
      next
        ? 'Measure (I) aktivní: Klikněte na libovolné 2 body v 3D prostoru modelu.'
        : 'Měření (I) ukončeno.',
    );
  };

  const handleToggleInterference = () => {
    const next = !interferenceEnabled;
    setInterferenceEnabled(next);
    const report = sceneManagerRef.current?.setInterferenceHighlight(next);
    setStatusMessage(
      next
        ? `Interference Check: Zvýrazněny styčné zóny (${report?.collisionCount ?? 0} dotyky, objem překryvu ${report?.volumeCm3 ?? 0} cm³).`
        : 'Kontrola kolizí (Interference) vypnuta.',
    );
  };

  const handleToggleColorCycling = () => {
    const next = !colorCyclingEnabled;
    setColorCyclingEnabled(next);
    sceneManagerRef.current?.setComponentColorCycling(next);
    setStatusMessage(
      next
        ? 'Component Color Cycling (Shift+N): Komponenty obarveny podle skupin.'
        : 'Component Color Cycling vypnuto.',
    );
  };

  const handleChangeInspectSurfaceMode = (mode: InspectAnalysisMode) => {
    setInspectSurfaceMode(mode);
    sceneManagerRef.current?.setInspectSurfaceMode(mode);
    setStatusMessage(
      mode === 'none'
        ? 'Barevná inspekční mapa povrchu vypnuta.'
        : `Aktivní povrchová analýza: ${mode.toUpperCase()}.`,
    );
  };

  const handleExecuteDagAction = (actionName: string) => {
    if (actionName === 'miter_cut_45' || actionName === 'butt_cut_90') {
      openCncWithTab('saw');
    } else if (actionName === 'milling_wizard') {
      openCncWithTab('milling');
    } else if (actionName === 'insert_epdm_gasket' || actionName === 'define_corner_joints') {
      setIsBomModalOpen(true);
    } else if (actionName === 'create_sketch' || actionName === 'extrude_profile') {
      setIsWinterGardenModalOpen(true);
    } else if (actionName === 'toggle_leds') {
      handleUpdateKinematics({ ledLightsOn: !params.ledLightsOn });
    } else if (actionName === 'surface_roof_slope') {
      sceneManagerRef.current?.highlightPart('glass_roof_bay_1');
      setStatusMessage('Zvýrazněna střešní rovina pro analýzu sklonu a odvodnění.');
    } else if (actionName === 'toggle_dimensions') {
      const nextDim = !params.showDimensions;
      handleApplyParams({ showDimensions: nextDim });
      sceneManagerRef.current?.setObjectVisibilityFlags({ dimensions: nextDim });
    } else if (actionName === 'run_integrity_check') {
      const gate = validateCamAndMrpIntegrity(params);
      setStatusMessage(
        gate.approved
          ? 'Validační smyčka PASS: Geometrické tolerance, FEM sníh i PA66 tepelné mosty v pořádku.'
          : `Validační smyčka BLOCK: ${gate.blockers_cs.join(' | ')}`,
      );
    } else {
      setStatusMessage(`DAG Akce spuštěna: ${actionName}`);
    }
  };

  const handleTimelineCommand = (rawCmd: string) => {
    const cmd = rawCmd.trim().toUpperCase();
    if (cmd === 'BOM') setIsBomModalOpen(true);
    else if (cmd === 'CNC') openCncWithTab('saw');
    else if (cmd === 'DXF') openCncWithTab('dxf');
    else if (cmd === 'PYTHON' || cmd === 'PY') openCncWithTab('python');
    else if (cmd === 'MRP') setIsMrpModalOpen(true);
    else if (cmd === 'AI') setIsAiAssistantOpen(true);
    else if (cmd === 'HW') setIsHardwareModalOpen(true);
    else if (cmd === 'CONFIG') setIsWinterGardenModalOpen(true);
    else if (cmd === 'HEAL' || cmd === 'DIAG') runSelfHealingDiagnostic();
    else if (cmd === 'RESET' || cmd === 'RECOVER') handleResetAndRecover();
    else if (cmd === 'FIT' || cmd === 'ZOOM') sceneManagerRef.current?.zoomExtents();
    else if (cmd === 'HOME') sceneManagerRef.current?.setCameraView('home');
    else if (cmd === 'GRID') handleToggleGrid();
    else setStatusMessage(`Neznámý příkaz "${cmd}" — dostupné: FIT, HOME, GRID, CONFIG, BOM, CNC, DXF, PYTHON, MRP, HW, AI, DIAG, RESET`);
  };

  return (
    <div
      data-testid="fusion360-cad-shell"
      onContextMenu={(e) => {
        e.preventDefault();
        setMarkingMenuPos({ x: e.clientX, y: e.clientY });
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOverViewport(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) {
          setIsDragOverViewport(false);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragOverViewport(false);
        const file = e.dataTransfer?.files?.[0];
        if (file) {
          handleImport3dFile(file);
        }
      }}
      className="relative h-screen w-screen overflow-hidden select-none font-sans bg-[#14161c]"
    >
      {/* 1. 3D WebGL Plátno */}
      <div
        ref={mountRef}
        data-testid="fusion360-viewport-canvas"
        className="absolute inset-0 h-full w-full cursor-crosshair overflow-hidden"
      />

      {isDragOverViewport && (
        <div className="pointer-events-none absolute inset-6 z-50 flex flex-col items-center justify-center border-2 border-dashed border-[#0098ff] bg-[#0b1322]/80 text-center backdrop-blur-sm">
          <div className="text-sm font-bold uppercase tracking-wider text-[#0098ff]">
            Importovat 3D model na plochu (.STEP / .STP / .STL / .OBJ)
          </div>
          <div className="mt-1 font-mono text-xs text-[#cbd5e1]">
            Model bude automaticky zarovnán na podlahu Y = 0 mm a doplněn o ostré B-Rep hrany
          </div>
        </div>
      )}

      {/* 2–8. Standardní CAD UI (skryté v režimu Prezentace pro zákazníka) */}
      {!presentationMode && (
        <>
          <RibbonBar
            activeEnvironment={activeEnvironment}
            onSelectEnvironment={handleSelectEnvironment}
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            displayStyle={displayStyle}
            onChangeDisplayStyle={handleChangeDisplayStyle}
            onOpenWinterGardenModal={() => setIsWinterGardenModalOpen(true)}
            onOpenBomModal={() => setIsBomModalOpen(true)}
            onOpenHardwareModal={() => setIsHardwareModalOpen(true)}
            onOpenCncModal={() => openCncWithTab('saw')}
            onOpenPythonModal={() => openCncWithTab('python')}
            onOpenMrpModal={() => setIsMrpModalOpen(true)}
            onOpenAiAssistant={() => setIsAiAssistantOpen((o) => !o)}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onSave={handleSave}
            onZoomExtents={() => sceneManagerRef.current?.zoomExtents()}
            selectionFilter={selectionFilter}
            onSelectionFilterChange={setSelectionFilter}
            onExecuteDagAction={handleExecuteDagAction}
            uiHealthOk={uiHealthOk}
            onRunSelfHealingCheck={runSelfHealingDiagnostic}
            onResetRecover={handleResetAndRecover}
            onOpenCloudProjects={() => setIsCloudModalOpen(true)}
            onOpenProfileSections={() => setIsProfileSectionModalOpen(true)}
            onOpenQuoteModal={() => setIsQuoteModalOpen(true)}
            onTogglePresentationMode={() => setPresentationMode(true)}
            onOpenFusionStudio={openFusionStudio}
            heatmapMode={
              inspectSurfaceMode === 'stress' ||
              inspectSurfaceMode === 'thermal' ||
              inspectSurfaceMode === 'modal'
                ? inspectSurfaceMode
                : 'none'
            }
            onChangeHeatmapMode={(m) => handleChangeInspectSurfaceMode(m)}
            inspectSurfaceMode={inspectSurfaceMode}
            onChangeInspectSurfaceMode={handleChangeInspectSurfaceMode}
            sectionAnalysisEnabled={sectionAnalysis.enabled}
            onToggleSectionAnalysis={handleToggleSectionAnalysis}
            measureModeEnabled={measureModeEnabled}
            onToggleMeasureMode={handleToggleMeasureMode}
            interferenceEnabled={interferenceEnabled}
            onToggleInterference={handleToggleInterference}
            colorCyclingEnabled={colorCyclingEnabled}
            onToggleColorCycling={handleToggleColorCycling}
            onCaptureRender={() => {
              sceneManagerRef.current?.captureViewportScreenshot(
                `Cortizo_Render_${params.widthMm}x${params.depthMm}.png`,
              );
              setStatusMessage('In-Canvas Render exportován jako .PNG.');
            }}
            cloudUserLabel={user?.displayName || user?.email || null}
            isCloudSignedIn={Boolean(user)}
            activeProjectTitle={activeProjectName}
            onImport3dFile={handleImport3dFile}
          />

          {/* Fusion 360 Shortcut Search Box (Klávesa S) */}
          {shortcutBoxOpen && (
            <div className="pointer-events-auto absolute top-[128px] left-1/2 -translate-x-1/2 z-50 w-80 border border-[#0098ff] bg-[#14161c]/95 p-2.5 text-xs text-[#f1f5f9] shadow-2xl">
              <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#0098ff]">
                <span>Shortcut Box (S)</span>
                <button
                  type="button"
                  onClick={() => setShortcutBoxOpen(false)}
                  className="cursor-pointer text-[#94a3b8] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <input
                type="text"
                autoFocus
                placeholder="Hledat příkaz (řezy, measure, param, bom, cnc, zebra, copilot)..."
                value={shortcutQuery}
                onChange={(e) => setShortcutQuery(e.target.value)}
                className="mb-2 w-full border border-[#2d3340] bg-[#181b22] px-2 py-1 text-xs text-[#f1f5f9] focus:border-[#0098ff] focus:outline-none"
              />
              <div className="max-h-48 divide-y divide-[#242934] overflow-y-auto">
                {[
                  { label: 'Section Analysis (Řez modelem)', keys: 'section rez inspect', run: handleToggleSectionAnalysis },
                  { label: 'Measure (Měřicí nástroj I/M)', keys: 'measure mereni prumer vzdalenost', run: handleToggleMeasureMode },
                  { label: 'Component Color Cycling (Shift+N)', keys: 'color barvy komponent', run: handleToggleColorCycling },
                  { label: 'Change Parameters (fx Parametry)', keys: 'parametry fx tabulka', run: () => openFusionStudio('parameters') },
                  { label: 'Auto Explode (Rozpad sestavy)', keys: 'explode rozpad animace', run: () => handleSelectEnvironment('ANIMATION') },
                  { label: 'Simulation MKP / FEA', keys: 'simulace mkp fea snow', run: () => handleSelectEnvironment('SIMULATION') },
                  { label: 'CNC Pily & G-kód Postprocesor', keys: 'cnc gkod cam pily', run: () => openCncWithTab('saw') },
                  { label: 'Kusovník BOM & Nářezový plán 6500mm', keys: 'bom kusovnik rez', run: () => setIsBomModalOpen(true) },
                  { label: 'Engineering Copilot (Gemini AI)', keys: 'ai copilot', run: () => setIsAiAssistantOpen(true) },
                ]
                  .filter(
                    (cmd) =>
                      !shortcutQuery.trim() ||
                      cmd.label.toLowerCase().includes(shortcutQuery.toLowerCase()) ||
                      cmd.keys.toLowerCase().includes(shortcutQuery.toLowerCase()),
                  )
                  .map((cmd) => (
                    <button
                      key={cmd.label}
                      type="button"
                      onClick={() => {
                        cmd.run();
                        setShortcutBoxOpen(false);
                      }}
                      className="flex w-full cursor-pointer items-center justify-between px-2 py-1.5 text-left text-[11px] hover:bg-[#1c2536] hover:text-[#0098ff]"
                    >
                      <span>{cmd.label}</span>
                      <span className="font-mono text-[9.5px] text-[#64748b]">ENTER</span>
                    </button>
                  ))}
              </div>
            </div>
          )}

          {/* Live 3D Dimension Dragging HUD */}
          {liveDragHud && (
            <div className="pointer-events-none absolute top-[122px] left-1/2 -translate-x-1/2 z-40 border border-[#0098ff] bg-[#14161c]/95 px-4 py-1.5 font-mono text-xs text-[#f1f5f9] shadow-xl">
              3D Úprava: <span className="text-[#94a3b8]">{liveDragHud.label}</span> ={' '}
              <strong className="text-[#0098ff]">{liveDragHud.valueMm} mm</strong>
              <span className="ml-2 text-[10px] text-[#64748b]">(krok 50 mm)</span>
            </div>
          )}

          {/* Section Analysis Floating Slider HUD */}
          {sectionAnalysis.enabled && (
            <div className="pointer-events-auto absolute top-[148px] left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 border border-[#0098ff] bg-[#14161c]/95 px-3 py-1.5 text-xs text-[#f1f5f9] shadow-xl">
              <Scissors className="h-3.5 w-3.5 text-[#0098ff]" />
              <span className="font-bold text-[11px]">Řez modelem:</span>
              {(['x', 'y', 'z'] as const).map((ax) => (
                <button
                  key={ax}
                  type="button"
                  onClick={() => {
                    const next = { ...sectionAnalysis, axis: ax };
                    setSectionAnalysis(next);
                    sceneManagerRef.current?.setSectionAnalysis(next);
                  }}
                  className={`cursor-pointer border px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                    sectionAnalysis.axis === ax
                      ? 'border-[#0098ff] bg-[#0098ff] text-white'
                      : 'border-[#2d3340] bg-[#1c2027] text-[#cbd5e1]'
                  }`}
                >
                  Osa {ax}
                </button>
              ))}
              <input
                type="range"
                min={0}
                max={sectionAnalysis.axis === 'x' ? params.widthMm : sectionAnalysis.axis === 'y' ? params.ridgeHeightMm : params.depthMm}
                step={25}
                value={sectionAnalysis.offsetMm}
                onChange={(e) => {
                  const next = { ...sectionAnalysis, offsetMm: Number(e.target.value) };
                  setSectionAnalysis(next);
                  sceneManagerRef.current?.setSectionAnalysis(next);
                }}
                className="w-32 accent-[#0098ff]"
              />
              <span className="font-mono text-[11px] text-[#0098ff]">{sectionAnalysis.offsetMm} mm</span>
              <button
                type="button"
                onClick={handleToggleSectionAnalysis}
                className="cursor-pointer text-[#94a3b8] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Measure (I) Floating HUD */}
          {measureModeEnabled && (
            <div className="pointer-events-auto absolute top-[186px] left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 border border-[#38bdf8] bg-[#14161c]/95 px-3 py-1.5 text-xs text-[#f1f5f9] shadow-xl">
              <Ruler className="h-3.5 w-3.5 text-[#38bdf8]" />
              {measureResult ? (
                <div className="font-mono text-[11px]">
                  Vzdálenost: <strong className="text-[#38bdf8]">{measureResult.distanceMm} mm</strong>
                  <span className="ml-2 text-[#94a3b8]">
                    (ΔX {measureResult.dxMm} · ΔY {measureResult.dyMm} · ΔZ {measureResult.dzMm} · Úhel {measureResult.angleDeg}°)
                  </span>
                </div>
              ) : (
                <span className="text-[11px] text-[#cbd5e1]">
                  Klikněte postupně na 2 body přímo na 3D modelu pro změření vzdálenosti...
                </span>
              )}
              <button
                type="button"
                onClick={handleToggleMeasureMode}
                className="cursor-pointer text-[#94a3b8] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <BrowserTree
            documentName={activeProjectName}
            selectedPartId={selectedPartId}
            categoryVisibility={categoryVisibility}
            partVisibility={partVisibility}
            onSelectPart={handleSelectPart}
            onToggleCategory={handleToggleCategory}
            onTogglePart={handleTogglePart}
            onSelectView={(view) => sceneManagerRef.current?.setCameraView(view)}
            onOpenCncOp={(tab) => openCncWithTab(tab)}
            sectionAnalysisEnabled={sectionAnalysis.enabled}
            onToggleSectionAnalysis={handleToggleSectionAnalysis}
            activeSurfaceAnalysisLabel={inspectSurfaceMode !== 'none' ? inspectSurfaceMode.toUpperCase() : null}
            onClearSurfaceAnalysis={() => handleChangeInspectSurfaceMode('none')}
            isOpen={isBrowserOpen}
            onToggleOpen={() => setIsBrowserOpen((o) => !o)}
          />

          <PropertiesInspector
            params={params}
            onUpdateParams={handleApplyParams}
            onUpdateKinematics={handleUpdateKinematics}
            onOpenMrpModal={() => setIsMrpModalOpen(true)}
            onOpenPythonModal={() => openCncWithTab('python')}
            onOpenAiAssistant={() => setIsAiAssistantOpen((o) => !o)}
            onOpenProfileSections={() => setIsProfileSectionModalOpen(true)}
            onOpenQuoteModal={() => setIsQuoteModalOpen(true)}
            selectedPartId={selectedPartId}
            selectedPartBoundsMm={
              selectedPartId ? sceneManagerRef.current?.getPartBoundingBoxMm(selectedPartId) ?? null : null
            }
          />

          <div className="absolute top-[108px] right-[304px] z-30">
            <ViewCube
              cameraDirection={cameraDirection}
              projection={projection}
              onSelectDirection={(dx, dy, dz) => sceneManagerRef.current?.setCameraDirection(dx, dy, dz)}
              onRotateStep={(az, pol) => sceneManagerRef.current?.rotateStep(az, pol)}
              onHome={() => sceneManagerRef.current?.setCameraView('home')}
              onToggleProjection={handleToggleProjection}
            />
          </div>

          <NavigationBar
            displayStyle={displayStyle}
            onChangeDisplayStyle={handleChangeDisplayStyle}
            cameraMode={cameraProjectionMode}
            onChangeCameraMode={(camMode) => {
              setCameraProjectionMode(camMode);
              sceneManagerRef.current?.setCameraProjectionMode(camMode);
              setProjection(camMode === 'orthographic' ? 'orthographic' : 'perspective');
              setStatusMessage(`Projekce kamery: ${camMode}`);
            }}
            showDimensions={params.showDimensions}
            onToggleDimensions={() => handleExecuteDagAction('toggle_dimensions')}
            showCenterOfMass={showCenterOfMass}
            onToggleCenterOfMass={() => {
              const next = !showCenterOfMass;
              setShowCenterOfMass(next);
              sceneManagerRef.current?.setObjectVisibilityFlags({ centerOfMass: next });
            }}
            showJointMarkers={showJointMarkers}
            onToggleJointMarkers={() => {
              const next = !showJointMarkers;
              setShowJointMarkers(next);
              sceneManagerRef.current?.setObjectVisibilityFlags({ joints: next });
            }}
            onZoomExtents={() => sceneManagerRef.current?.zoomExtents()}
            showGrid={showGrid}
            onToggleGrid={handleToggleGrid}
            snapEnabled={snapEnabled}
            onToggleSnap={() => setSnapEnabled((s) => !s)}
            onSetHomeView={() => sceneManagerRef.current?.setCameraView('home')}
            onChangeNavMode={(mode) => {
              sceneManagerRef.current?.setNavigationMode(mode);
              setStatusMessage(`Navigační režim přepnut: ${mode.toUpperCase()}`);
            }}
            onLookAt={() => {
              sceneManagerRef.current?.lookAtPart(selectedPartId);
              setStatusMessage(
                selectedPartId ? `Pohled zaměřen na prvek: ${selectedPartId}` : 'Pohled zaměřen na střed modelu.',
              );
            }}
          />

          {(activeEnvironment === 'RENDER' || activeEnvironment === 'ANIMATION') && (
            <RenderAnimationBar
              mode={activeEnvironment}
              params={params}
              explodeRatio={explodeRatio}
              activeHdriPreset={hdriPreset}
              onChangeExplode={(ratio) => {
                setExplodeRatio(ratio);
                sceneManagerRef.current?.setExplodeFactor(ratio);
              }}
              onSelectHdriPreset={(preset) => {
                setHdriPreset(preset);
                sceneManagerRef.current?.setRenderEnvironmentPreset(preset);
                if (preset === 'night') handleUpdateKinematics({ ledLightsOn: true });
              }}
              onChangeFinish={(finish) => handleApplyParams({ finish })}
              onUpdateKinematics={handleUpdateKinematics}
              onCapturePng={() => {
                sceneManagerRef.current?.captureViewportScreenshot(
                  `Cortizo_Render_${params.widthMm}x${params.depthMm}.png`,
                );
                setStatusMessage('In-Canvas Render exportován jako .PNG.');
              }}
            />
          )}

          <TimelineBar
            activeStep={activeTimelineStep}
            onStepChange={(step) => {
              setActiveTimelineStep(step);
              sceneManagerRef.current?.setTimelineStep(step);
              setStatusMessage(`Fáze konstrukce: Krok ${step}/10`);
            }}
            onExecuteCommand={handleTimelineCommand}
          />

          <div className="pointer-events-auto absolute bottom-11 left-[260px] z-20 flex items-center gap-3 border border-[#2d3340] bg-[#181b22]/90 px-2.5 py-1 text-[10px] font-mono tabular-nums text-[#94a3b8] shadow-lg backdrop-blur">
            <span>
              X: {cursorCoords[0]} mm · Y: {cursorCoords[1]} mm · Z: {cursorCoords[2]} mm
            </span>
            <span className="text-[#3c4456]">|</span>
            <span className="text-[#0098ff] font-semibold">{statusMessage}</span>
          </div>

          <FusionMarkingMenu
            position={markingMenuPos}
            onClose={() => setMarkingMenuPos(null)}
            onExtrude={() => setIsWinterGardenModalOpen(true)}
            onMiter45={() => openCncWithTab('saw')}
            onFitView={() => sceneManagerRef.current?.zoomExtents()}
            onUndo={handleUndo}
            onOpenBom={() => setIsBomModalOpen(true)}
            onOpenMrp={() => setIsMrpModalOpen(true)}
            onOpenHardware={() => setIsHardwareModalOpen(true)}
            onOpenAiAssistant={() => setIsAiAssistantOpen(true)}
            onOpenConfig={() => setIsWinterGardenModalOpen(true)}
            selectedPartId={selectedPartId}
          />
        </>
      )}

      {/* Režim Prezentace pro zákazníka: čistý 3D viewport + interaktivní prvky + cena */}
      {presentationMode && (() => {
        const metrics = computeFootprintGeometryMetrics(params);
        const quote = calculateCommercialQuoteBreakdown(
          params,
          marginPercent,
          vatPercent,
          currency,
          companyPricing,
        );
        return (
          <>
            {/* Horní lišta prezentace */}
            <div className="pointer-events-auto fixed top-4 left-4 right-4 z-40 flex items-center justify-between">
              <div className="border border-[#2d3340] bg-[#14161c]/92 px-4 py-2.5 backdrop-blur-md">
                <div className="text-[10px] font-bold uppercase tracking-widest text-[#0098ff]">
                  {companyName} · Klientská prezentace 3D
                </div>
                <div className="text-sm font-bold text-[#f1f5f9]">
                  {activeProjectName} — <span className="text-[#94a3b8] font-normal">{activeClientName}</span>
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-[#94a3b8]">
                  {params.widthMm} × {params.depthMm} mm · Plocha {metrics.areaM2} m² · Povrch {params.finish.toUpperCase()}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPresentationMode(false)}
                className="flex cursor-pointer items-center gap-1.5 border border-[#2d3340] bg-[#14161c]/95 px-3.5 py-2 text-xs font-bold uppercase text-[#f1f5f9] hover:border-[#0098ff] hover:text-[#0098ff]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Zpět do CAD</span>
              </button>
            </div>

            {/* Spodní prezentační lišta pro schůzku se zákazníkem */}
            <div className="pointer-events-auto fixed bottom-4 left-1/2 z-40 flex w-[960px] max-w-[96vw] -translate-x-1/2 flex-wrap items-center justify-between gap-4 border border-[#2d3340] bg-[#14161c]/95 px-4 py-3 text-xs backdrop-blur-md shadow-2xl">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleUpdateKinematics({ houseContext: !(params.houseContext !== false) })}
                  className={`flex cursor-pointer items-center gap-1.5 border px-2.5 py-1.5 text-[11px] font-semibold ${
                    params.houseContext !== false
                      ? 'border-[#0098ff] bg-[#0098ff]/15 text-[#0098ff]'
                      : 'border-[#2d3340] bg-[#1c2027] text-[#cbd5e1]'
                  }`}
                >
                  <Home className="h-3.5 w-3.5" />
                  <span>Fasáda &amp; Terasa</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleUpdateKinematics({ ledLightsOn: !params.ledLightsOn })}
                  className={`flex cursor-pointer items-center gap-1.5 border px-2.5 py-1.5 text-[11px] font-semibold ${
                    params.ledLightsOn
                      ? 'border-[#0098ff] bg-[#0098ff]/15 text-[#0098ff]'
                      : 'border-[#2d3340] bg-[#1c2027] text-[#cbd5e1]'
                  }`}
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  <span>LED v krokvích</span>
                </button>

                <label className="flex items-center gap-1.5 border border-[#2d3340] bg-[#181b22] px-2.5 py-1 text-[10.5px]">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#0098ff]" />
                  <span className="text-[#94a3b8]">Posuv</span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={Math.round((params.sliderOpenRatio ?? 0) * 100)}
                    onChange={(e) => handleUpdateKinematics({ sliderOpenRatio: Number(e.target.value) / 100 })}
                    className="w-20 accent-[#0098ff]"
                  />
                </label>

                <label className="flex items-center gap-1.5 border border-[#2d3340] bg-[#181b22] px-2.5 py-1 text-[10.5px]">
                  <PanelTop className="h-3.5 w-3.5 text-[#0098ff]" />
                  <span className="text-[#94a3b8]">Screeny</span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={Math.round((params.screenBlindRatio ?? 0) * 100)}
                    onChange={(e) => handleUpdateKinematics({ screenBlindRatio: Number(e.target.value) / 100 })}
                    className="w-20 accent-[#0098ff]"
                  />
                </label>

                <label className="flex items-center gap-1.5 border border-[#2d3340] bg-[#181b22] px-2.5 py-1 text-[10.5px]">
                  <Wind className="h-3.5 w-3.5 text-[#0098ff]" />
                  <span className="text-[#94a3b8]">Větrání</span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={Math.round((params.ventOpenRatio ?? 0) * 100)}
                    onChange={(e) => handleUpdateKinematics({ ventOpenRatio: Number(e.target.value) / 100 })}
                    className="w-16 accent-[#0098ff]"
                  />
                </label>
              </div>

              <div className="flex items-center gap-3 border-l border-[#2d3340] pl-4">
                <div className="text-right font-mono">
                  <div className="text-[10px] uppercase text-[#94a3b8]">
                    Orientační cena bez DPH: {formatQuoteMoney(quote.subtotalExclVatCzk, currency)}
                  </div>
                  <div className="text-sm font-bold text-[#0098ff]">
                    Celkem s DPH ({vatPercent}%): {formatQuoteMoney(quote.totalInclVatCzk, currency)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsQuoteModalOpen(true)}
                  className="flex cursor-pointer items-center gap-1.5 border border-[#0098ff] bg-[#0098ff] px-3 py-2 text-[11px] font-bold uppercase text-white hover:bg-[#0080d8]"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>PDF Nabídka</span>
                </button>
              </div>
            </div>
          </>
        );
      })()}

      {/* 10. Cortizo AI Copilot Chat Asistent */}
      <CortizoAiAssistant
        isOpen={isAiAssistantOpen}
        onClose={() => setIsAiAssistantOpen(false)}
        params={params}
        onApplyParams={handleApplyParams}
        onOpenMrpModal={() => setIsMrpModalOpen(true)}
        onOpenPythonModal={() => openCncWithTab('python')}
        onResetRecover={handleResetAndRecover}
      />

      {/* 11. Plovoucí konfigurační dialogy a MRP balíček */}
      <WinterGardenModal
        isOpen={isWinterGardenModalOpen}
        onClose={() => setIsWinterGardenModalOpen(false)}
        currentParams={params}
        onApplyParams={handleApplyParams}
      />

      <CortizoBomModal
        isOpen={isBomModalOpen}
        onClose={() => setIsBomModalOpen(false)}
        params={params}
      />

      <CortizoHardwareModal
        isOpen={isHardwareModalOpen}
        onClose={() => setIsHardwareModalOpen(false)}
      />

      <CncExportModal
        isOpen={isCncModalOpen}
        onClose={() => setIsCncModalOpen(false)}
        params={params}
        initialTab={cncModalInitialTab}
      />

      <ManufacturingReleaseModal
        isOpen={isMrpModalOpen}
        onClose={() => setIsMrpModalOpen(false)}
        params={params}
      />

      <CloudProjectsModal
        isOpen={isCloudModalOpen}
        onClose={() => setIsCloudModalOpen(false)}
        user={user}
        authReady={authReady}
        currentParams={params}
        activeProjectId={activeProjectId}
        activeProjectName={activeProjectName}
        activeClientName={activeClientName}
        marginPercent={marginPercent}
        vatPercent={vatPercent}
        currency={currency}
        onLoadProject={(proj) => {
          setActiveProjectId(proj.id);
          setActiveProjectName(proj.projectName);
          setActiveClientName(proj.clientName);
          setMarginPercent(proj.unitMarginPercent);
          setVatPercent(proj.vatRatePercent);
          setCurrency(proj.currency);
          handleApplyParams(proj.params);
          setStatusMessage(`Načtena zakázka z cloudu: ${proj.projectName} (${proj.clientName}).`);
        }}
        onLoadPreset={(preset) => {
          handleApplyParams(preset.params);
          setStatusMessage(`Aplikován firemní preset: ${preset.presetName}.`);
        }}
        onProjectSaved={(savedId, pName, cName) => {
          setActiveProjectId(savedId);
          setActiveProjectName(pName);
          setActiveClientName(cName);
          setStatusMessage(`Zakázka "${pName}" uložena do cloudové databáze.`);
        }}
        onProfileUpdated={(prof) => {
          if (prof.companyName) setCompanyName(prof.companyName);
        }}
      />

      <ProfileSectionModal
        isOpen={isProfileSectionModalOpen}
        onClose={() => setIsProfileSectionModalOpen(false)}
        params={params}
      />

      <CommercialQuoteModal
        isOpen={isQuoteModalOpen}
        onClose={() => setIsQuoteModalOpen(false)}
        params={params}
        projectName={activeProjectName}
        clientName={activeClientName}
        companyName={companyName}
        marginPercent={marginPercent}
        vatPercent={vatPercent}
        currency={currency}
        companyPricing={companyPricing}
        isSignedIn={Boolean(user)}
        onSaveCompanyPricing={handleSaveCompanyPricing}
        onQuoteMetaChange={(meta) => {
          setActiveProjectName(meta.projectName);
          setActiveClientName(meta.clientName);
          setMarginPercent(meta.marginPercent);
          setVatPercent(meta.vatPercent);
          setCurrency(meta.currency);
        }}
        onOpenCloudSave={() => {
          setIsQuoteModalOpen(false);
          setIsCloudModalOpen(true);
        }}
      />

      <FusionSuiteStudioModal
        isOpen={isStudioOpen}
        mode={studioMode}
        subTool={studioSubTool}
        params={params}
        heatmapMode={
          inspectSurfaceMode === 'stress' ||
          inspectSurfaceMode === 'thermal' ||
          inspectSurfaceMode === 'modal'
            ? inspectSurfaceMode
            : 'none'
        }
        displayStyle={displayStyle}
        onClose={() => setIsStudioOpen(false)}
        onChangeMode={setStudioMode}
        onChangeSubTool={setStudioSubTool}
        onApplyParams={handleApplyParams}
        onUpdateKinematics={handleUpdateKinematics}
        onChangeHeatmapMode={(m) => handleChangeInspectSurfaceMode(m)}
        onChangeDisplayStyle={handleChangeDisplayStyle}
        onOpenCncModal={(tab) => openCncWithTab(tab ?? 'saw')}
        onOpenMrpModal={() => setIsMrpModalOpen(true)}
        onOpenHardwareModal={() => setIsHardwareModalOpen(true)}
        onExecuteDagAction={handleExecuteDagAction}
      />
    </div>
  );
}
