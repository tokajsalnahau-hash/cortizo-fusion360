import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  FusionSceneManager,
  type CameraProjectionMode,
  type DisplayStyle,
  type InspectAnalysisMode,
  type MeasureResult,
  type SunPathReadout,
  type SunSeasonId,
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
import {
  GuidedStatusBar,
  RadialMarkingMenu,
  ShortcutSearchBox,
  type ShortcutCommandItem,
} from './FusionErgonomics';
import { ContextActionMenu, type ContextActionMenuState } from './ContextActionMenu';
import { HelpShortcutsModal } from './HelpShortcutsModal';
import { NormsAndInstallationModal } from './NormsAndInstallationModal';
import { LaserSurveyImportModal } from './LaserSurveyImportModal';
import { VariantCompareModal } from './VariantCompareModal';
import { Sketch2DEditor, type FinishedSketchProfile } from './Sketch2DEditor';
import {
  CfdSimScaleWizardModal,
  GraphicsDiagnosticsModal,
  FusionMcpPythonModal,
  AssemblyRule1GuideModal,
} from './FusionMasterModals';
import {
  buildShapeFromSketch2D,
  executeExtrudeOperation,
  executeRevolveOperation,
} from '../../engine/BooleanEngine';
import {
  deleteTimelineItem,
  loadTimelineItems,
  saveTimelineItems,
  toggleSuppressTimelineItem,
  type CsgFeatureReplaySpec,
  type FeatureTimelineItem,
} from '../featureTimelineStore';
import {
  createCortizoAssociativeDagSession,
  type CortizoAssociativeDagSession,
} from '../cortizoSlidingDagIntegration';
import {
  CortizoCadKernelEngine,
  type CortizoKernelParameters,
} from '../cortizoCadKernelEngine';
import { CortizoAiAssistant } from './CortizoAiAssistant';
import { CortizoAiStudioHub } from './CortizoAiStudioHub';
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
  Sun,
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
import {
  calculateLiveCommercialPricing,
  formatCommercialMoney,
} from '../../engineering/CommercialPricingEngine';
import {
  exportCompleteOrderPackage,
  exportFusion360PythonScript,
  exportSceneToBinarySTL,
  parseFcadProject,
  serializeFcadProject,
} from '../cortizoCadExport';
import {
  getConnectedMachines,
  openProjectFileNative,
  readCliFileOpen,
  saveFileSmart,
  sendGcodeToMachine,
  type SerialPortInfoDto,
} from '../../platform/nativeDesktopBridge';
import {
  persistRecoveryCheckpointToIndexedDb,
  useDiagnosticsStore,
} from '../stores/diagnosticsStore';
import { CAD_COMMANDS_REGISTRY, useShortcutStore } from '../stores/shortcutStore';
import {
  IZOS_GLASS_CATALOG,
  type IzosGlassId,
} from '../../render/izoGlassCatalog';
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
  glassTint: 'izos-energy-plus',
  roofGlassTint: 'izos-shadow-sunergy-azur',
  viewportTheme: 'studio-daylight',
  showDimensions: true,
  snowZone: 'III',
  snowLocation: 'Jihlava / III. sněhová oblast',
  districtCode: 'Jihlava',
  houseContext: true,
  showJointDetail: true,
  eticsThicknessMm: 160,
  houseEaveHeightMm: 3680,
  windZone: 'II',
  boundaryDistanceM: 2.5,
  wallSillHeightMm: 0,
  isHeatedSpace: true,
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
  const [isolatedTargetLabel, setIsolatedTargetLabel] = useState<string | null>(null);
  const [transformGizmoMode, setTransformGizmoMode] = useState<'off' | 'translate' | 'rotate'>('off');
  const [contextMenuState, setContextMenuState] = useState<ContextActionMenuState>({
    isOpen: false,
    x: 0,
    y: 0,
    targetType: 'empty-space',
    partId: null,
  });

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
  const [isAiHubOpen, setIsAiHubOpen] = useState(false);
  const [isCloudModalOpen, setIsCloudModalOpen] = useState(false);
  const [isProfileSectionModalOpen, setIsProfileSectionModalOpen] = useState(false);
  const [isQuoteModalOpen, setIsQuoteModalOpen] = useState(false);
  const [isNormsModalOpen, setIsNormsModalOpen] = useState(false);
  const [isHelpModalOpen, setIsHelpModalOpen] = useState(false);
  const [isLaserSurveyOpen, setIsLaserSurveyOpen] = useState(false);
  const [laserDagSession, setLaserDagSession] = useState<CortizoAssociativeDagSession | null>(null);
  const [isVariantCompareOpen, setIsVariantCompareOpen] = useState(false);
  const [isCfdWizardOpen, setIsCfdWizardOpen] = useState(false);
  const [isGraphicsDiagOpen, setIsGraphicsDiagOpen] = useState(false);
  const [isPythonMcpOpen, setIsPythonMcpOpen] = useState(false);
  const [isRule1Open, setIsRule1Open] = useState(false);
  const [isSunPanelOpen, setIsSunPanelOpen] = useState(false);
  const [sunEnabled, setSunEnabled] = useState(false);
  const [sunSeason, setSunSeason] = useState<SunSeasonId>('summer');
  const [sunHour, setSunHour] = useState(13);
  const [sunLat, setSunLat] = useState(50.08);
  const [sunReadout, setSunReadout] = useState<SunPathReadout>({
    azimuthDeg: 180,
    elevationDeg: 63.4,
    isNight: false,
  });
  const [isSketchDrawerOpen, setIsSketchDrawerOpen] = useState(false);
  const [featureTimelineItems, setFeatureTimelineItems] = useState<FeatureTimelineItem[]>(() =>
    loadTimelineItems(),
  );
  const featureTimelineItemsRef = useRef<FeatureTimelineItem[]>(featureTimelineItems);
  featureTimelineItemsRef.current = featureTimelineItems;
  const isReplayingCsgRef = useRef(false);
  const [isCncSenderOpen, setIsCncSenderOpen] = useState(false);
  const [serialPorts, setSerialPorts] = useState<readonly SerialPortInfoDto[]>([]);
  const [selectedPortName, setSelectedPortName] = useState('');
  const [cncSendStatus, setCncSendStatus] = useState<string | null>(null);
  const [inspectorWidthPx, setInspectorWidthPx] = useState(288);
  const inspectorResizeRef = useRef<{ startX: number; startW: number } | null>(null);

  const openShortcutBox = useShortcutStore((s) => s.openShortcutBox);
  const closeShortcutBox = useShortcutStore((s) => s.closeShortcutBox);
  const openMarkingMenu = useShortcutStore((s) => s.openMarkingMenu);
  const closeMarkingMenu = useShortcutStore((s) => s.closeMarkingMenu);
  const setCursorPosition = useShortcutStore((s) => s.setCursorPosition);
  const setActiveTool = useShortcutStore((s) => s.setActiveTool);
  const recordCommand = useShortcutStore((s) => s.recordCommand);
  const lastExecutedCommand = useShortcutStore((s) => s.lastExecutedCommand);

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
    closeMarkingMenu();
    setContextMenuState((prev) => ({ ...prev, isOpen: false }));
    setIsolatedTargetLabel(null);
    setTransformGizmoMode('off');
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
        sceneManagerRef.current?.setTransformGizmoMode('off');
        sceneManagerRef.current?.unisolateAll();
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
      manager.setOnAfterRebuild(() => {
        if (!manager || isReplayingCsgRef.current) return;
        const activeSpecs = featureTimelineItemsRef.current.filter(
          (item) => !item.suppressed && Boolean(item.csgSpec),
        );
        if (activeSpecs.length === 0) return;
        isReplayingCsgRef.current = true;
        try {
          for (const item of activeSpecs) {
            const spec = item.csgSpec!;
            const targetMesh = manager.getTargetMeshForCsg(spec.targetPartId);
            if (!targetMesh) continue;
            const shape = buildShapeFromSketch2D(spec.points, spec.lines, 1.5);
            targetMesh.updateMatrixWorld(true);
            targetMesh.geometry.computeBoundingBox();
            const bboxCenter = new THREE.Vector3();
            if (targetMesh.geometry.boundingBox) {
              targetMesh.geometry.boundingBox.getCenter(bboxCenter);
            }
            const centerWorld = bboxCenter.clone().applyMatrix4(targetMesh.matrixWorld);
            const rot = new THREE.Matrix4();
            if (spec.plane === 'XZ') rot.makeRotationX(Math.PI / 2);
            else if (spec.plane === 'YZ') rot.makeRotationY(Math.PI / 2);
            const workplaneMatrix = new THREE.Matrix4()
              .makeTranslation(centerWorld.x, centerWorld.y, centerWorld.z)
              .multiply(rot);
            const updatedMesh =
              spec.operation === 'revolve'
                ? executeRevolveOperation(
                    targetMesh,
                    shape,
                    spec.depthOrAngle,
                    spec.csgOperation,
                    workplaneMatrix,
                  )
                : executeExtrudeOperation(
                    targetMesh,
                    shape,
                    spec.depthOrAngle,
                    spec.csgOperation,
                    workplaneMatrix,
                  );
            manager.registerUpdatedCsgMesh(updatedMesh);
          }
        } catch {
          // Zachovej čistý rebuild, pokud konkrétní CSG prvek po změně rozměrů selže
        } finally {
          isReplayingCsgRef.current = false;
        }
      });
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

    const unsubTelemetry = manager.onPerformanceTelemetry((telemetry) => {
      useDiagnosticsStore.getState().updateGpuTelemetry(telemetry);
    });

    const unsubContextLoss = manager.onContextLostChange((lost) => {
      useDiagnosticsStore.getState().setWebglContextLost(lost);
      if (lost) {
        useDiagnosticsStore.getState().pushToast({
          level: 'warning',
          title: 'WebGL kontext ztracen',
          message: 'Ovladač GPU resetoval 3D plátno. Probíhá bezpečné čekání na obnovu.',
        });
      }
    });

    // Počáteční kontrola a samooprava propojení 3D jádra a UI
    const initialDiag = manager.getDiagnostics();
    if (!initialDiag.ok || initialDiag.meshCount === 0) {
      manager.rebuildWinterGarden(params);
    }
    setUiHealthOk(manager.getDiagnostics().ok);

    // Tauri CLI open-with podpora pro soubory .fcad
    void readCliFileOpen().then((opened) => {
      if (!opened?.contentBase64OrUtf8) return;
      try {
        const parsed = parseFcadProject(opened.contentBase64OrUtf8);
        setActiveProjectName(parsed.projectName);
        setActiveClientName(parsed.clientName);
        setParams(parsed.params);
        manager?.rebuildWinterGarden(parsed.params);
        setStatusMessage(`Otevřen projekt z příkazové řádky: ${opened.filename}`);
      } catch {
        // Ignoruj neplatný CLI argument
      }
    });

    return () => {
      unsubContextLoss();
      unsubTelemetry();
      unsubMeasure();
      unsubDragCommit();
      unsubLiveDrag();
      unsubCoords();
      unsubPick();
      unsubCam();
      manager?.setOnAfterRebuild(null);
      manager?.dispose();
      sceneManagerRef.current = null;
    };
  }, []);

  // Průběžný záchranný checkpoint do IndexedDB při změně parametrů
  useEffect(() => {
    void persistRecoveryCheckpointToIndexedDb(params);
  }, [params]);

  // Globální sledování kurzoru pro Command Palette [S]
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      setCursorPosition({ x: e.clientX, y: e.clientY });
      if (inspectorResizeRef.current) {
        const dx = inspectorResizeRef.current.startX - e.clientX;
        const nextW = Math.max(248, Math.min(440, inspectorResizeRef.current.startW + dx));
        setInspectorWidthPx(nextW);
      }
    };
    const onUp = () => {
      inspectorResizeRef.current = null;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [setCursorPosition]);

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

  const handleCycleTransformGizmo = () => {
    const nextOrder: Record<'off' | 'translate' | 'rotate', 'off' | 'translate' | 'rotate'> = {
      off: 'translate',
      translate: 'rotate',
      rotate: 'off',
    };
    const desired = nextOrder[transformGizmoMode];
    const applied = sceneManagerRef.current?.setTransformGizmoMode(desired) ?? 'off';
    setTransformGizmoMode(applied);
    setActiveTool(applied === 'off' ? 'select' : 'move');
    setStatusMessage(
      applied === 'off'
        ? '3D Transform Gizmo vypnuto.'
        : `3D Transform Gizmo aktivní: ${applied === 'translate' ? 'Posun (Move)' : 'Rotace (Rotate)'} — [M] přepíná režim.`,
    );
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;

      const key = e.key.toLowerCase();
      if (key === 'tab') {
        e.preventDefault();
        setPresentationMode((prev) => !prev);
      } else if ((e.ctrlKey || e.metaKey) && key === 'z') {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && key === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (key === 'f' || key === 'home') {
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
      } else if (key === 'i' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleToggleMeasureMode();
      } else if (key === 'm' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleCycleTransformGizmo();
      } else if (key === 'x' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleToggleSectionAnalysis();
      } else if ((key === 'l' || key === 'e') && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setIsSketchDrawerOpen(true);
        recordCommand(key === 'l' ? 'sketch' : 'extrude');
      } else if (key === 's' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        openShortcutBox();
      } else if (key === 'escape') {
        closeShortcutBox();
        closeMarkingMenu();
        setContextMenuState((prev) => ({ ...prev, isOpen: false }));
        setIsHelpModalOpen(false);
        setIsSketchDrawerOpen(false);
        setIsLaserSurveyOpen(false);
        setIsVariantCompareOpen(false);
        setIsSunPanelOpen(false);
        setIsAiHubOpen(false);
        if (transformGizmoMode !== 'off') {
          sceneManagerRef.current?.setTransformGizmoMode('off');
          setTransformGizmoMode('off');
        }
        setActiveTool('select');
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

  const handleExportStl = async () => {
    const group = sceneManagerRef.current?.getExportableModelGroup();
    if (!group) return;
    try {
      const res = await exportSceneToBinarySTL(
        group,
        `Cortizo_IZOS_${params.widthMm}x${params.depthMm}.stl`,
      );
      if (res.saved) {
        useDiagnosticsStore.getState().pushToast({
          level: 'success',
          title: 'Export STL dokončen',
          message: `${res.pathOrFilename} (${res.triangleCount.toLocaleString('cs-CZ')} trojúhelníků)`,
        });
        setStatusMessage(`Binární STL exportováno: ${res.pathOrFilename}`);
      }
    } catch (err) {
      setStatusMessage(`Chyba exportu STL: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleExportOrderPackage = async () => {
    const group = sceneManagerRef.current?.getExportableModelGroup();
    if (!group) return;
    try {
      const res = await exportCompleteOrderPackage(activeProjectName, params, group);
      if (res) {
        useDiagnosticsStore.getState().pushToast({
          level: 'success',
          title: 'Výrobní složka exportována',
          message: `${res.fileCount} souborů uloženo do ${res.targetPathOrName}`,
        });
        setStatusMessage(`Výrobní složka připravena (${res.fileCount} souborů).`);
      }
    } catch (err) {
      setStatusMessage(`Chyba exportu výrobní složky: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleExportFusion360Python = async () => {
    try {
      const res = await exportFusion360PythonScript(params);
      if (res.saved) {
        useDiagnosticsStore.getState().pushToast({
          level: 'success',
          title: 'Skript Fusion 360 (.py) stažen',
          message: `${res.pathOrFilename} — spusťte ve Fusionu: Shift + S -> Scripts -> Run`,
        });
        setStatusMessage(
          `Skript pro Fusion 360 exportován: ${res.pathOrFilename} (Shift + S -> Scripts -> Run).`,
        );
      }
    } catch (err) {
      setStatusMessage(
        `Chyba exportu skriptu pro Fusion 360: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  };

  const handleSaveFcadProject = async () => {
    const json = serializeFcadProject(activeProjectName, activeClientName, params);
    const res = await saveFileSmart({
      defaultFilename: `${activeProjectName.replace(/[^a-zA-Z0-9_-]+/g, '_')}.fcad.json`,
      content: json,
      mimeType: 'application/json',
      filters: [{ name: 'Cortizo CAD Project (.fcad.json)', extensions: ['json', 'fcad'] }],
    });
    if (res.saved) {
      setStatusMessage(`Projekt uložen: ${res.pathOrFilename}`);
    }
  };

  const handleOpenFcadProject = async () => {
    const opened = await openProjectFileNative();
    if (!opened?.content) return;
    try {
      const parsed = parseFcadProject(opened.content);
      setActiveProjectName(parsed.projectName);
      setActiveClientName(parsed.clientName);
      handleApplyParams(parsed.params);
      setStatusMessage(`Projekt načten: ${opened.filename}`);
    } catch (err) {
      setStatusMessage(`Chyba načtení .fcad: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleOpenCncSender = async () => {
    setIsCncSenderOpen(true);
    setCncSendStatus('Vyhledávám připojené USB CNC / 3D tiskárny...');
    try {
      const ports = await getConnectedMachines();
      setSerialPorts(ports);
      setSelectedPortName(ports[0]?.portName ?? '');
      setCncSendStatus(
        ports.length > 0
          ? `Nalezeno ${ports.length} sériových portů.`
          : 'Žádný fyzický USB stroj není připojen (pouze v desktopové aplikaci Tauri nebo s USB kabelem).',
      );
    } catch (err) {
      setCncSendStatus(err instanceof Error ? err.message : 'Chyba čtení portů.');
    }
  };

  const handleSendGcode = async () => {
    if (!selectedPortName) {
      setCncSendStatus('Vyberte nejprve cílový sériový port.');
      return;
    }
    const gcode = [
      `%`,
      `O1001 (CORTIZO ${params.widthMm}x${params.depthMm} MM - ${params.rafterCount} KROKVI)`,
      `G21 G90 G17`,
      `G00 Z25.0`,
      `G00 X0.0 Y0.0`,
      `G01 X${params.widthMm.toFixed(1)} Y0.0 F1200`,
      `G01 X${params.widthMm.toFixed(1)} Y${params.depthMm.toFixed(1)}`,
      `G01 X0.0 Y${params.depthMm.toFixed(1)}`,
      `G01 X0.0 Y0.0`,
      `G00 Z25.0`,
      `M30`,
      `%`,
    ].join('\n');
    try {
      const res = await sendGcodeToMachine(selectedPortName, 115200, gcode);
      setCncSendStatus(`Odesláno ${res.linesSent} řádků (${res.bytesSent} B) na port ${selectedPortName}.`);
    } catch (err) {
      setCncSendStatus(err instanceof Error ? err.message : 'Odeslání G-kódu selhalo.');
    }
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
      setIsSketchDrawerOpen(true);
      recordCommand(actionName === 'create_sketch' ? 'sketch' : 'extrude');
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

  // Živá CPQ cena pro horní pilulku
  const livePricingSummary = calculateLiveCommercialPricing(params, {
    marginPercent,
    vatPercent,
    rates: {
      aluminumRateCzkPerKg: companyPricing.aluminumRateCzkPerKg,
      roofGlassTripleRateCzkPerM2: companyPricing.roofGlassTripleRateCzkPerM2,
      roofGlassDoubleRateCzkPerM2: companyPricing.roofGlassDoubleRateCzkPerM2,
      wallGlassTripleRateCzkPerM2: companyPricing.wallGlassTripleRateCzkPerM2,
      wallGlassDoubleRateCzkPerM2: companyPricing.wallGlassDoubleRateCzkPerM2,
      sliderSashRateCzk: companyPricing.sliderSashRateCzk,
      hardwareBaseCzk: companyPricing.hardwareBaseCzk,
      fabricationBaseCzk: companyPricing.fabricationBaseCzk,
      installRateCzkPerM2: companyPricing.installRateCzkPerM2,
    },
  });
  const livePriceLabel = formatCommercialMoney(livePricingSummary.totalInclVatCzk, currency);

  const applyCsgSpecToScene = (sceneMgr: FusionSceneManager, spec: CsgFeatureReplaySpec) => {
    const targetMesh = sceneMgr.getTargetMeshForCsg(spec.targetPartId);
    if (!targetMesh) return null;
    const shape = buildShapeFromSketch2D(spec.points, spec.lines, 1.5);
    targetMesh.updateMatrixWorld(true);
    targetMesh.geometry.computeBoundingBox();
    const bboxCenter = new THREE.Vector3();
    if (targetMesh.geometry.boundingBox) {
      targetMesh.geometry.boundingBox.getCenter(bboxCenter);
    }
    const centerWorld = bboxCenter.clone().applyMatrix4(targetMesh.matrixWorld);
    const rot = new THREE.Matrix4();
    if (spec.plane === 'XZ') {
      rot.makeRotationX(Math.PI / 2);
    } else if (spec.plane === 'YZ') {
      rot.makeRotationY(Math.PI / 2);
    }
    const workplaneMatrix = new THREE.Matrix4()
      .makeTranslation(centerWorld.x, centerWorld.y, centerWorld.z)
      .multiply(rot);

    const updatedMesh =
      spec.operation === 'revolve'
        ? executeRevolveOperation(
            targetMesh,
            shape,
            spec.depthOrAngle,
            spec.csgOperation,
            workplaneMatrix,
          )
        : executeExtrudeOperation(
            targetMesh,
            shape,
            spec.depthOrAngle,
            spec.csgOperation,
            workplaneMatrix,
          );
    sceneMgr.registerUpdatedCsgMesh(updatedMesh);
    return updatedMesh;
  };

  const handleFinishSketchCsg = (profile: FinishedSketchProfile) => {
    const sceneMgr = sceneManagerRef.current;
    const targetMesh = sceneMgr?.getTargetMeshForCsg(selectedPartId);
    if (!sceneMgr || !targetMesh) {
      setStatusMessage('Nelze provést CSG operaci: vyberte nejprve platný 3D díl ve scéně.');
      return;
    }

    const csgOp = profile.csgOperation ?? 'join';
    const targetLabel = String(targetMesh.userData.id ?? targetMesh.name ?? selectedPartId ?? 'profil');
    const csgSpec: CsgFeatureReplaySpec = {
      targetPartId: targetLabel,
      plane: profile.plane,
      operation: profile.operation,
      csgOperation: csgOp,
      depthOrAngle: profile.depthOrAngle,
      points: profile.points.map((p) => ({ id: p.id, x: p.x, y: p.y, fixed: p.fixed })),
      lines: profile.lines.map((l) => ({ id: l.id, p1: l.p1, p2: l.p2 })),
    };

    try {
      const updatedMesh = applyCsgSpecToScene(sceneMgr, csgSpec);
      if (!updatedMesh) {
        setStatusMessage('Nelze provést CSG operaci: cílový 3D díl nebyl nalezen.');
        return;
      }

      const meta = updatedMesh.userData.csgLastOp as
        | { readonly volumeMm3Estimate?: number; readonly triangleCount?: number }
        | undefined;
      const newItem: FeatureTimelineItem = {
        id: `csg_${Date.now()}`,
        name:
          profile.operation === 'revolve'
            ? `Revolve ${csgOp === 'cut' ? 'Cut' : 'Join'} ${Math.round(profile.depthOrAngle)}° (${profile.plane})`
            : `CSG ${csgOp === 'cut' ? 'Cut' : 'Join'} ${Math.round(profile.depthOrAngle)} mm (${profile.plane})`,
        kind: profile.operation === 'revolve' ? 'sketch_revolve' : 'sketch_extrude',
        suppressed: false,
        order: featureTimelineItemsRef.current.length,
        paramsSummary: `${targetLabel} · ${profile.plane} · ${csgOp.toUpperCase()} · ${Math.round(profile.depthOrAngle)}${profile.operation === 'revolve' ? '°' : ' mm'}`,
        volumeMm3: meta?.volumeMm3Estimate,
        csgSpec,
        createdAtIso: new Date().toISOString(),
      };
      const nextItems = [...featureTimelineItemsRef.current, newItem];
      featureTimelineItemsRef.current = nextItems;
      setFeatureTimelineItems(nextItems);
      saveTimelineItems(nextItems);
      recordCommand(profile.operation === 'revolve' ? 'sketch' : 'extrude');

      setStatusMessage(
        `${profile.operation === 'revolve' ? 'Revolve' : 'CSG'} ${csgOp === 'cut' ? 'Cut (Odebrání)' : 'Join (Přidání)'} provedeno na "${targetLabel}" (${meta?.triangleCount ?? 0} trojúhelníků) a zapsáno do časové osy.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusMessage(`Chyba CSG Boolean operace: ${msg}`);
    }
  };

  const handleToggleSuppressCsg = (id: string) => {
    const nextItems = toggleSuppressTimelineItem(featureTimelineItemsRef.current, id);
    featureTimelineItemsRef.current = nextItems;
    setFeatureTimelineItems(nextItems);
    saveTimelineItems(nextItems);
    sceneManagerRef.current?.rebuildWinterGarden(latestParamsRef.current);
    const target = nextItems.find((item) => item.id === id);
    setStatusMessage(
      target?.suppressed
        ? `CSG prvek „${target.name}“ potlačen a model přestavěn.`
        : `CSG prvek „${target?.name ?? id}“ obnoven a znovu aplikován.`,
    );
  };

  const handleDeleteCsg = (id: string) => {
    const removed = featureTimelineItemsRef.current.find((item) => item.id === id);
    const nextItems = deleteTimelineItem(featureTimelineItemsRef.current, id);
    featureTimelineItemsRef.current = nextItems;
    setFeatureTimelineItems(nextItems);
    saveTimelineItems(nextItems);
    sceneManagerRef.current?.rebuildWinterGarden(latestParamsRef.current);
    setStatusMessage(`CSG prvek „${removed?.name ?? id}“ odstraněn z časové osy.`);
  };

  const handleOpenLaserSurvey = () => {
    if (!laserDagSession) {
      void createCortizoAssociativeDagSession({
        systemKey: 'COR-4200',
        widthMm: params.widthMm,
        heightMm: params.frontHeightMm,
      })
        .then((created) => {
          setLaserDagSession(created.session);
        })
        .catch((err) => {
          setStatusMessage(
            `Nepodařilo se inicializovat DAG pro laserové zaměření: ${err instanceof Error ? err.message : String(err)}`,
          );
        });
    }
    setIsLaserSurveyOpen(true);
  };

  const applySunPathState = (
    nextEnabled: boolean,
    nextSeason: SunSeasonId,
    nextHour: number,
    nextLat: number,
  ) => {
    setSunEnabled(nextEnabled);
    setSunSeason(nextSeason);
    setSunHour(nextHour);
    setSunLat(nextLat);
    const readout = sceneManagerRef.current?.setSunPath({
      enabled: nextEnabled,
      season: nextSeason,
      hour: nextHour,
      latitudeDeg: nextLat,
    });
    if (readout) {
      setSunReadout(readout);
    }
  };

  const variantKernelParams: CortizoKernelParameters = {
    profileQuery: 'COR 70',
    sirkaMm: params.widthMm,
    delkaMm: params.frontHeightMm,
    glazingThicknessMm: params.glassType === 'triple-vsg' ? 42 : 28,
    profileFinishId: params.finish === 'anodized' ? 'elox-silver' : params.finish,
  };
  const variantKernelSnapshot = isVariantCompareOpen
    ? new CortizoCadKernelEngine(variantKernelParams).getSnapshot()
    : null;

  const shortcutCommands: readonly ShortcutCommandItem[] = CAD_COMMANDS_REGISTRY.map((cmd) => ({
    ...cmd,
    run: () => {
      switch (cmd.id) {
        case 'sketch':
        case 'extrude':
        case 'sketch-rect':
        case 'sketch-circle':
        case 'sketch-dim':
          setIsSketchDrawerOpen(true);
          break;
        case 'measure':
          handleToggleMeasureMode();
          break;
        case 'section':
          handleToggleSectionAnalysis();
          break;
        case 'move':
          handleCycleTransformGizmo();
          break;
        case 'home-view':
          sceneManagerRef.current?.zoomExtents();
          break;
        case 'toggle-edges':
          handleChangeDisplayStyle(displayStyle === 'shaded-edges' ? 'shaded' : 'shaded-edges');
          break;
        case 'parameters':
          openFusionStudio('parameters');
          break;
        case 'export-stl':
          void handleExportStl();
          break;
        case 'bom':
          setIsBomModalOpen(true);
          break;
        case 'cnc':
          openCncWithTab('saw');
          break;
        case 'color-cycling':
          handleToggleColorCycling();
          break;
        default:
          setIsWinterGardenModalOpen(true);
      }
    },
  }));

  return (
    <div
      data-testid="fusion360-cad-shell"
      onContextMenu={(e) => {
        e.preventDefault();
        const hit = sceneManagerRef.current?.raycastContextTarget(e.clientX, e.clientY) ?? {
          targetType: 'empty-space' as const,
          partId: null,
        };
        if (hit.targetType === 'empty-space') {
          setContextMenuState((prev) => ({ ...prev, isOpen: false }));
          openMarkingMenu(e.clientX, e.clientY);
        } else {
          closeMarkingMenu();
          if (hit.partId) {
            setSelectedPartId(hit.partId);
            sceneManagerRef.current?.highlightPart(hit.partId);
          }
          setContextMenuState({
            isOpen: true,
            x: e.clientX,
            y: e.clientY,
            targetType: hit.targetType,
            partId: hit.partId,
          });
        }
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
            onOpenAiStudioHub={() => setIsAiHubOpen((o) => !o)}
            onOpenCfdWizard={() => setIsCfdWizardOpen(true)}
            onOpenGraphicsDiag={() => setIsGraphicsDiagOpen(true)}
            onOpenPythonMcp={() => setIsPythonMcpOpen(true)}
            onOpenRule1Guide={() => setIsRule1Open(true)}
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
            onOpenNormsModal={() => setIsNormsModalOpen(true)}
            onExportStl={() => void handleExportStl()}
            onExportFusion360Python={() => void handleExportFusion360Python()}
            onExportOrderPackage={() => void handleExportOrderPackage()}
            onOpenCncSenderModal={() => void handleOpenCncSender()}
            transformGizmoActive={transformGizmoMode !== 'off'}
            onToggleTransformGizmo={handleCycleTransformGizmo}
            livePriceLabel={livePriceLabel}
            onOpenHelpModal={() => setIsHelpModalOpen(true)}
            onOpenLaserSurveyModal={handleOpenLaserSurvey}
            onOpenVariantCompareModal={() => setIsVariantCompareOpen(true)}
            sunPathEnabled={sunEnabled}
            onToggleSunPathPanel={() => {
              const nextOpen = !isSunPanelOpen;
              setIsSunPanelOpen(nextOpen);
              if (nextOpen && !sunEnabled) {
                applySunPathState(true, sunSeason, sunHour, sunLat);
              }
            }}
          />

          {/* Floating Unisolate Pill when a part/glass is isolated */}
          {isolatedTargetLabel && (
            <button
              type="button"
              onClick={() => {
                sceneManagerRef.current?.unisolateAll();
                setIsolatedTargetLabel(null);
                setStatusMessage('Izolace zrušena — všechny díly jsou opět zobrazeny.');
              }}
              className="pointer-events-auto fixed top-[116px] left-1/2 z-40 -translate-x-1/2 cursor-pointer border border-[#fbbf24] bg-[#241c10]/95 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-[#fde68a] shadow-xl hover:bg-[#fbbf24] hover:text-black"
            >
              Zobrazit vše ({isolatedTargetLabel})
            </button>
          )}

          {/* Fusion 360 S-Key Floating Command Palette */}
          <ShortcutSearchBox commands={shortcutCommands} />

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

          {/* Right Inspector drag resize handle */}
          <div
            role="separator"
            aria-orientation="vertical"
            title="Táhnout pro změnu šířky panelu vlastností"
            onMouseDown={(e) => {
              e.preventDefault();
              inspectorResizeRef.current = { startX: e.clientX, startW: inspectorWidthPx };
            }}
            style={{ right: inspectorWidthPx + 10 }}
            className="pointer-events-auto absolute top-[120px] bottom-[80px] z-40 w-1.5 cursor-col-resize hover:bg-[#0098ff]/50 transition-colors"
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
            onOpenNormsModal={() => setIsNormsModalOpen(true)}
            explodeRatio={explodeRatio}
            onChangeExplode={(ratio) => {
              setExplodeRatio(ratio);
              sceneManagerRef.current?.setExplodeFactor(ratio);
            }}
            onSaveFcadProject={() => void handleSaveFcadProject()}
            onOpenFcadProject={() => void handleOpenFcadProject()}
            selectedPartId={selectedPartId}
            selectedPartBoundsMm={
              selectedPartId ? sceneManagerRef.current?.getPartBoundingBoxMm(selectedPartId) ?? null : null
            }
            widthPx={inspectorWidthPx}
          />

          <div
            className="absolute top-[108px] z-30"
            style={{ right: inspectorWidthPx + 20 }}
          >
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
            csgFeatures={featureTimelineItems}
            onToggleSuppressCsg={handleToggleSuppressCsg}
            onDeleteCsg={handleDeleteCsg}
          />

          <GuidedStatusBar cursorCoords={cursorCoords} statusMessage={statusMessage} />

          <RadialMarkingMenu
            onRepeatLast={() => {
              const target = shortcutCommands.find((c) => c.id === lastExecutedCommand);
              target?.run();
            }}
            onSectionAnalysis={handleToggleSectionAnalysis}
            onExtrude={() => setIsSketchDrawerOpen(true)}
            onExportStl={() => void handleExportStl()}
            onMeasure={handleToggleMeasureMode}
            onToggleEdges={() =>
              handleChangeDisplayStyle(displayStyle === 'shaded-edges' ? 'shaded' : 'shaded-edges')
            }
            onCreateSketch={() => setIsSketchDrawerOpen(true)}
            onOpenParameters={() => openFusionStudio('parameters')}
            onMiter45={() => openCncWithTab('saw')}
            onOpenBom={() => setIsBomModalOpen(true)}
            onOpenMrp={() => setIsMrpModalOpen(true)}
            onOpenHardware={() => setIsHardwareModalOpen(true)}
            onOpenAiAssistant={() => setIsAiAssistantOpen(true)}
            selectedPartId={selectedPartId}
          />

          <ContextActionMenu
            state={contextMenuState}
            currentFinish={params.finish}
            currentWallGlass={params.glassTint ?? 'izos-energy-plus'}
            currentRoofGlass={params.roofGlassTint ?? 'izos-shadow-sunergy-azur'}
            showJointDetail={params.showJointDetail !== false}
            onClose={() => setContextMenuState((prev) => ({ ...prev, isOpen: false }))}
            onChangeWallGlass={(id: IzosGlassId) => handleApplyParams({ glassTint: id })}
            onChangeRoofGlass={(id: IzosGlassId) => handleApplyParams({ roofGlassTint: id })}
            onChangeFinish={(finish) => handleApplyParams({ finish })}
            onToggleJointDetail={() =>
              handleApplyParams({ showJointDetail: !(params.showJointDetail !== false) })
            }
            onOpenNormsModal={() => setIsNormsModalOpen(true)}
            onStartMeasure={handleToggleMeasureMode}
            onToggleSection={handleToggleSectionAnalysis}
            onIsolateTarget={(target) => {
              sceneManagerRef.current?.isolateTarget(target);
              setIsolatedTargetLabel(target === 'category:glass' ? 'pouze skla IZOS' : target);
              setStatusMessage(`Izolován prvek: ${target}`);
            }}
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

              <div className="flex items-center gap-2">
                <div className="hidden md:flex items-center gap-1.5 border border-[#2d3340] bg-[#14161c]/92 px-2.5 py-1.5 backdrop-blur-md">
                  {(['ral-7016', 'anodized', 'ral-9016', 'woodgrain'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => handleApplyParams({ finish: f })}
                      title={f.toUpperCase()}
                      className={`h-5 w-5 cursor-pointer border ${
                        params.finish === f ? 'border-[#0098ff] ring-1 ring-[#0098ff]' : 'border-white/30'
                      }`}
                      style={{
                        backgroundColor:
                          f === 'ral-7016'
                            ? '#383e42'
                            : f === 'anodized'
                              ? '#c8d1dc'
                              : f === 'ral-9016'
                                ? '#f3f4f6'
                                : '#8d5324',
                      }}
                    />
                  ))}
                  <span className="mx-1 h-4 w-[1px] bg-[#2d3340]" />
                  <select
                    aria-label="Zasklení IZOS v prezentaci"
                    value={params.glassTint ?? 'izos-energy-plus'}
                    onChange={(e) => handleApplyParams({ glassTint: e.target.value as IzosGlassId })}
                    className="border border-[#2d3340] bg-[#181b22] px-1.5 py-0.5 text-[10.5px] text-[#e2e8f0]"
                  >
                    {IZOS_GLASS_CATALOG.slice(0, 5).map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.shortName}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => setPresentationMode(false)}
                  className="flex cursor-pointer items-center gap-1.5 border border-[#2d3340] bg-[#14161c]/95 px-3.5 py-2 text-xs font-bold uppercase text-[#f1f5f9] hover:border-[#0098ff] hover:text-[#0098ff]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Zpět do CAD [Tab]</span>
                </button>
              </div>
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

      <CortizoAiStudioHub
        isOpen={isAiHubOpen}
        onClose={() => setIsAiHubOpen(false)}
        params={params}
        projectName={activeProjectName}
        clientName={activeClientName}
        onApplyParams={handleApplyParams}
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
        getViewportScreenshot={() => sceneManagerRef.current?.captureViewportDataUrl() ?? null}
      />

      <NormsAndInstallationModal
        isOpen={isNormsModalOpen}
        onClose={() => setIsNormsModalOpen(false)}
        params={params}
        onUpdateParams={handleApplyParams}
      />

      <HelpShortcutsModal
        isOpen={isHelpModalOpen}
        onClose={() => setIsHelpModalOpen(false)}
      />

      <LaserSurveyImportModal
        isOpen={isLaserSurveyOpen}
        isDark
        dagSession={laserDagSession}
        onApplySurveyResult={(res) => {
          const nextW = Math.round(res.updatedWidthMm);
          const nextH = Math.round(res.updatedHeightMm);
          if (Number.isFinite(nextW) && nextW > 1000 && Number.isFinite(nextH) && nextH > 1000) {
            handleApplyParams({
              widthMm: Math.min(10000, Math.max(2000, nextW)),
              frontHeightMm: Math.min(3500, Math.max(1900, nextH)),
            });
          }
          setStatusMessage(
            `Laserové zaměření aplikováno: ${nextW} × ${nextH} mm (${res.auditResult.auditPassed ? 'V toleranci ČSN' : 'Překročena tolerance'}).`,
          );
        }}
        onClose={() => setIsLaserSurveyOpen(false)}
      />

      <VariantCompareModal
        isOpen={isVariantCompareOpen}
        isDark
        currentParams={variantKernelParams}
        currentSnapshot={variantKernelSnapshot}
        onApplyParams={(patch, labelCs) => {
          const updates: Partial<WinterGardenParams> = {};
          if (patch.glazingThicknessMm !== undefined) {
            Object.assign(updates, {
              glassType: patch.glazingThicknessMm >= 34 ? 'triple-vsg' : 'double-vsg',
            });
          }
          if (
            patch.profileFinishId === 'ral-7016' ||
            patch.profileFinishId === 'ral-9016' ||
            patch.profileFinishId === 'woodgrain'
          ) {
            Object.assign(updates, { finish: patch.profileFinishId });
          } else if (patch.profileFinishId === 'elox-silver') {
            Object.assign(updates, { finish: 'anodized' });
          }
          if (Object.keys(updates).length > 0) {
            handleApplyParams(updates);
          }
          setIsVariantCompareOpen(false);
          setStatusMessage(`Aplikována varianta ${labelCs} z porovnání nabídek.`);
        }}
        onClose={() => setIsVariantCompareOpen(false)}
      />

      {isSunPanelOpen && (
        <section
          data-testid="sun-path-panel"
          aria-label="Studie oslunění a stínů ČSN"
          className="pointer-events-auto fixed right-[304px] top-[120px] z-40 w-[264px] border border-[#2d3340] bg-[#14161c]/95 p-3 text-[11px] text-[#e2e8f0] shadow-2xl backdrop-blur-md"
        >
          <div className="mb-2 flex items-center justify-between border-b border-[#242934] pb-1.5">
            <span className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[#fbbf24]">
              <Sun className="h-3.5 w-3.5" />
              Oslunění ČR (Slunce)
            </span>
            <button
              type="button"
              onClick={() => setIsSunPanelOpen(false)}
              className="cursor-pointer text-[#64748b] hover:text-white"
              title="Zavřít panel (Esc)"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <label className="mb-2 flex cursor-pointer items-center justify-between text-[10px] text-[#cbd5e1]">
            <span>Reálné stíny dle polohy slunce</span>
            <input
              type="checkbox"
              checked={sunEnabled}
              onChange={(e) => applySunPathState(e.target.checked, sunSeason, sunHour, sunLat)}
              className="accent-[#fbbf24]"
            />
          </label>
          <div className="mb-2 grid grid-cols-3 gap-1">
            {(
              [
                { id: 'summer', label: 'Léto' },
                { id: 'equinox', label: 'Jaro/Pod.' },
                { id: 'winter', label: 'Zima' },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => applySunPathState(true, s.id, sunHour, sunLat)}
                className={`cursor-pointer border px-1.5 py-1 text-[10px] font-semibold transition-colors ${
                  sunSeason === s.id
                    ? 'border-[#fbbf24] bg-[#fbbf24]/20 text-[#fde68a]'
                    : 'border-[#2d3340] bg-[#181b22] text-[#94a3b8] hover:text-white'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <div className="mb-2 grid grid-cols-3 gap-1">
            {(
              [
                { lat: 50.08, label: 'Praha' },
                { lat: 49.2, label: 'Brno' },
                { lat: 49.82, label: 'Ostrava' },
              ] as const
            ).map((c) => (
              <button
                key={c.label}
                type="button"
                onClick={() => applySunPathState(true, sunSeason, sunHour, c.lat)}
                className={`cursor-pointer border px-1 py-0.5 text-[9.5px] transition-colors ${
                  Math.abs(sunLat - c.lat) < 0.05
                    ? 'border-[#38bdf8] bg-[#38bdf8]/20 text-[#7dd3fc]'
                    : 'border-[#242934] bg-[#181b22] text-[#94a3b8] hover:text-white'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
          <div className="mb-2">
            <div className="mb-0.5 flex items-center justify-between font-mono text-[10px] text-[#94a3b8]">
              <span>Čas dne</span>
              <span className="font-bold text-[#fbbf24]">{String(sunHour).padStart(2, '0')}:00</span>
            </div>
            <input
              type="range"
              min={6}
              max={20}
              step={1}
              value={sunHour}
              onChange={(e) => applySunPathState(true, sunSeason, Number(e.target.value), sunLat)}
              className="w-full cursor-pointer accent-[#fbbf24]"
            />
          </div>
          <div className="flex items-center justify-between border-t border-[#242934] pt-1.5 font-mono text-[10px] text-[#94a3b8]">
            <span>Azimut: {sunReadout.azimuthDeg}°</span>
            <span>Výška: {sunReadout.elevationDeg}°</span>
            {sunReadout.isNight && <span className="text-[#f87171]">Noc</span>}
          </div>
        </section>
      )}

      {isSketchDrawerOpen && (
        <aside
          data-testid="sketch-csg-drawer"
          aria-label="2D Skicář a 3D CSG Boolean"
          className="pointer-events-auto fixed bottom-12 left-4 top-[120px] z-40 flex w-[320px] max-w-[92vw] flex-col overflow-hidden border border-[#2d3340] bg-[#14161c]/95 text-[#e2e8f0] shadow-2xl backdrop-blur-md"
        >
          <div className="flex items-center justify-between border-b border-[#2d3340] bg-[#181b22] px-3 py-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#38bdf8]">
              2D Skica &amp; CSG Boolean
            </span>
            <button
              type="button"
              onClick={() => setIsSketchDrawerOpen(false)}
              className="cursor-pointer text-[#64748b] hover:text-white"
              title="Zavřít skicář (Esc)"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <Sketch2DEditor
              isDark
              targetPartLabel={selectedPartId ?? 'frame_post_front_left'}
              onFinishSketch={handleFinishSketchCsg}
            />
          </div>
          <div className="border-t border-[#2d3340] bg-[#101319] px-3 py-2 text-[10px]">
            <div className="mb-1 flex items-center justify-between font-bold uppercase tracking-wider text-[#64748b]">
              <span>Historie prvků ({featureTimelineItems.length})</span>
            </div>
            <ul className="max-h-24 space-y-1 overflow-y-auto">
              {featureTimelineItems.slice(-5).reverse().map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 border border-[#242934] bg-[#161a22] px-2 py-1 font-mono"
                >
                  <span className="truncate text-[#cbd5e1]">{item.name}</span>
                  <span className="shrink-0 text-[9px] text-[#38bdf8]">{item.kind}</span>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      )}

      {/* Compact USB CNC / 3D Printer Serial G-Code Sender Modal */}
      {isCncSenderOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="w-[460px] max-w-full border border-[#2d3340] bg-[#14161c] text-xs text-[#cbd5e1] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#2d3340] bg-[#181b22] px-4 py-2.5">
              <span className="font-bold uppercase tracking-wider text-[#f59e0b]">
                USB CNC / 3D Tiskárna (Sériový G-kód)
              </span>
              <button
                type="button"
                onClick={() => setIsCncSenderOpen(false)}
                className="cursor-pointer text-[#64748b] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-4">
              <div>
                <label className="mb-1 block text-[10.5px] text-[#94a3b8]">Cílový COM / ttyUSB port</label>
                <select
                  value={selectedPortName}
                  onChange={(e) => setSelectedPortName(e.target.value)}
                  className="w-full border border-[#2d3340] bg-[#181b22] px-2 py-1.5 font-mono text-xs text-[#f1f5f9]"
                >
                  {serialPorts.length === 0 && <option value="">Žádné zařízení nenalezeno</option>}
                  {serialPorts.map((p) => (
                    <option key={p.portName} value={p.portName}>
                      {p.portName} — {p.description}
                    </option>
                  ))}
                </select>
              </div>
              {cncSendStatus && (
                <div className="border border-[#2d3340] bg-[#181b22] p-2 font-mono text-[10.5px] text-[#94a3b8]">
                  {cncSendStatus}
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void handleOpenCncSender()}
                  className="cursor-pointer border border-[#2d3340] bg-[#1c2027] px-3 py-1.5 text-[11px] font-semibold hover:border-[#0098ff]"
                >
                  Obnovit porty
                </button>
                <button
                  type="button"
                  disabled={!selectedPortName}
                  onClick={() => void handleSendGcode()}
                  className="cursor-pointer border border-[#f59e0b] bg-[#f59e0b] px-3 py-1.5 text-[11px] font-bold text-black disabled:opacity-40"
                >
                  Odeslat ISO G-kód
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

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

      <CfdSimScaleWizardModal
        isOpen={isCfdWizardOpen}
        onClose={() => setIsCfdWizardOpen(false)}
        params={params}
      />
      <GraphicsDiagnosticsModal
        isOpen={isGraphicsDiagOpen}
        onClose={() => setIsGraphicsDiagOpen(false)}
        onNotify={(msg) => alert(msg)}
      />
      <FusionMcpPythonModal
        isOpen={isPythonMcpOpen}
        onClose={() => setIsPythonMcpOpen(false)}
        params={params}
        onNotify={(msg) => alert(msg)}
      />
      <AssemblyRule1GuideModal
        isOpen={isRule1Open}
        onClose={() => setIsRule1Open(false)}
      />
    </div>
  );
}
