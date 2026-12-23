import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { attachCrossHatchSectionShader } from './sectionHatchShader';
import { loadExternalCadAssembly, type LoadedCadAssemblyResult } from './CADLoader';
import {
  disposeObject3D,
  PerformanceGuard,
  type PerformanceTelemetry,
} from './PerformanceGuard';
import {
  createIzosGlassMaterial,
  resolveIzosGlassSpec,
  resolveViewportThemeSpec,
  type IzosGlassId,
  type ViewportThemeId,
  type ViewportThemeSpec,
} from './izoGlassCatalog';

export type TransformGizmoMode = 'off' | 'translate' | 'rotate';
export type SunSeasonId = 'summer' | 'equinox' | 'winter';

export interface SunPathState {
  readonly enabled: boolean;
  readonly season: SunSeasonId;
  readonly hour: number; // 6..20
  readonly latitudeDeg?: number; // default 50.08°N (Praha)
}

export interface SunPathReadout {
  readonly azimuthDeg: number;
  readonly elevationDeg: number;
  readonly isNight: boolean;
}

export type CzechSnowZoneId = 'I' | 'II' | 'III' | 'IV' | 'V' | 'VI' | 'VII' | 'VIII';
export type FootprintShape = 'rectangle' | 'l-shape' | 'angled';

export interface WinterGardenParams {
  readonly widthMm: number;        // e.g. 4200
  readonly depthMm: number;        // e.g. 3000
  readonly frontHeightMm: number;   // e.g. 2400
  readonly ridgeHeightMm: number;   // e.g. 3100
  readonly rafterCount: number;     // e.g. 6
  readonly frontSliderSashes: number; // 2, 3, 4
  readonly finish: 'ral-7016' | 'anodized' | 'ral-9016' | 'woodgrain';
  readonly glassType: 'triple-vsg' | 'double-vsg';
  readonly glassTint?: IzosGlassId;
  readonly roofGlassTint?: IzosGlassId;
  readonly viewportTheme?: ViewportThemeId;
  readonly showDimensions: boolean;
  readonly snowZone?: CzechSnowZoneId;
  readonly snowLocation?: string;
  readonly footprintShape?: FootprintShape;
  readonly wingWidthMm?: number;
  readonly wingDepthMm?: number;
  readonly chamferWidthMm?: number;
  readonly chamferDepthMm?: number;
  readonly districtCode?: string;
  readonly houseContext?: boolean;
  readonly sliderOpenRatio?: number;
  readonly ventOpenRatio?: number;
  readonly screenBlindRatio?: number;
  readonly ledLightsOn?: boolean;
  readonly windZone?: 'I' | 'II' | 'III' | 'IV' | 'V';
  readonly boundaryDistanceM?: number;
  readonly wallSillHeightMm?: number;
  readonly isHeatedSpace?: boolean;
  readonly showJointDetail?: boolean;
  readonly eticsThicknessMm?: number;
  readonly houseEaveHeightMm?: number;
}

export interface CadSceneNode {
  readonly id: string;
  readonly name: string;
  readonly category: 'frame' | 'sash' | 'door' | 'roof' | 'glass' | 'gasket' | 'hardware';
  readonly profileCode?: string;
  readonly lengthMm?: number;
  readonly count?: number;
  readonly visible: boolean;
  readonly children?: readonly CadSceneNode[];
}

export type DisplayStyle = 'shaded-edges' | 'shaded' | 'wireframe' | 'hidden-line';

export type InspectAnalysisMode =
  | 'none'
  | 'stress'
  | 'thermal'
  | 'modal'
  | 'draft'
  | 'zebra'
  | 'curvature'
  | 'accessibility'
  | 'min-radius';

export type CameraProjectionMode = 'perspective' | 'orthographic' | 'perspective-ortho-faces';

export interface MeasureResult {
  readonly pointA: readonly [number, number, number];
  readonly pointB: readonly [number, number, number];
  readonly distanceMm: number;
  readonly dxMm: number;
  readonly dyMm: number;
  readonly dzMm: number;
  readonly angleDeg: number;
}

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/**
 * Autodesk Fusion 360 Style 3D Scene Manager
 * - Multi-theme colorful Studio Daylight / Fusion Light / Dark Slate / CAD Blueprint gradients (SRGBColorSpace)
 * - Realistic colored PBR architectural house & garden terrace context
 * - Authentic IZOS separate wall & roof MeshPhysicalMaterial glazing
 * - LineSegments2 (1.5px) B-Rep edge contours with polygonOffset
 * - Smooth 300ms Quaternion SLERP camera transitions & CSS2DRenderer 3D measure labels
 */
export class FusionSceneManager {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly labelRenderer: CSS2DRenderer;
  private readonly isSoftwareGl: boolean;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly orthoCamera: THREE.OrthographicCamera;
  private activeCamera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  private isOrtho = false;
  private readonly controls: OrbitControls;
  private readonly performanceGuard: PerformanceGuard;
  private transformControls!: TransformControls;
  private transformGizmoMode: TransformGizmoMode = 'off';
  private onContextLossCallbacks: Array<(lost: boolean) => void> = [];
  private resizeObserver: ResizeObserver | null = null;
  private contextLostHandler: ((e: Event) => void) | null = null;
  private contextRestoredHandler: (() => void) | null = null;

  // Visual style & theme
  private displayStyle: DisplayStyle = 'shaded-edges';
  private activeViewportTheme: ViewportThemeId = 'studio-daylight';
  private readonly edgeObjects: Array<LineSegments2 | THREE.LineSegments> = [];
  private readonly edgeMaterials: LineMaterial[] = [];
  private readonly meshObjects = new Map<string, THREE.Mesh>();
  private readonly categoryGroups = new Map<string, THREE.Group>();

  // Post-processing (GTAO ambient occlusion in profile joints & corners)
  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private gtaoPass: GTAOPass | null = null;
  private outputPass: OutputPass | null = null;
  private postProcessingFailed = false;

  // Lighting & background
  private keyLight!: THREE.DirectionalLight;
  private fillLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private backgroundTexture: THREE.CanvasTexture | null = null;
  private groundGrid!: THREE.Group;
  private groundShadowMesh!: THREE.Mesh;
  private minorGrid!: THREE.GridHelper;
  private majorGrid!: THREE.GridHelper;
  private readonly textureCache = new Map<string, THREE.CanvasTexture>();
  private onAfterRebuildCallback: (() => void) | null = null;
  private sunPathState: SunPathState = {
    enabled: false,
    season: 'summer',
    hour: 13,
    latitudeDeg: 50.08,
  };

  // Model & dimensions
  private readonly rootModelGroup = new THREE.Group();
  private readonly houseContextGroup = new THREE.Group();
  private readonly dimensionsGroup = new THREE.Group();
  private readonly importedCadGroup = new THREE.Group();
  private readonly dimensionHandles: THREE.Mesh[] = [];
  private selectedPartId: string | null = null;
  private hoveredPartId: string | null = null;
  private readonly originalMaterials = new Map<string, THREE.Material | THREE.Material[]>();
  private highlightMaterial!: THREE.MeshStandardMaterial;
  private studioEnvTexture: THREE.Texture | null = null;

  // Smooth 300ms Quaternion SLERP camera transition state
  private cameraTransition: {
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    startTarget: THREE.Vector3;
    endTarget: THREE.Vector3;
    startQuat: THREE.Quaternion;
    endQuat: THREE.Quaternion;
    startDist: number;
    endDist: number;
    elapsedSec: number;
    durationSec: number;
  } | null = null;

  // Interactive 3D kinematics (animated via smooth damping in render loop)
  private readonly kinematicClock = new THREE.Clock();
  private sliderTargetRatio = 0;
  private sliderCurrentRatio = 0;
  private ventTargetRatio = 0;
  private ventCurrentRatio = 0;
  private screenTargetRatio = 0;
  private screenCurrentRatio = 0;
  private ledTargetIntensity = 0;
  private ledCurrentIntensity = 0;
  private explodeTargetRatio = 0;
  private explodeCurrentRatio = 0;
  private readonly movableSliderParts: Array<{ mesh: THREE.Mesh; baseX: number; travelX: number }> = [];
  private skylightVentPivot: { mesh: THREE.Mesh; basePitchRad: number; baseY: number; baseZ: number } | null = null;
  private readonly screenBlindPanels: Array<{ mesh: THREE.Mesh; maxDropH: number; topY: number }> = [];
  private readonly ledStripMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly interiorLedLights: THREE.PointLight[] = [];
  private simulationHeatmapMode: InspectAnalysisMode = 'none';
  private componentColorCycling = false;
  private interferenceEnabled = false;
  private sectionAnalysisState: { enabled: boolean; axis: 'x' | 'y' | 'z'; offsetMm: number } = {
    enabled: false,
    axis: 'x',
    offsetMm: 2100,
  };
  private readonly sectionPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 2100);
  private readonly sectionShaderEnabledUniform = { value: 0 };
  private readonly sectionShaderNormalUniform = { value: new THREE.Vector3(-1, 0, 0) };
  private sectionHelperMesh: THREE.Mesh | null = null;
  private zebraEnvMap: THREE.CanvasTexture | null = null;

  private cameraProjectionMode: CameraProjectionMode = 'perspective';
  private objectVisibilityFlags = { dimensions: true, centerOfMass: false, joints: false };
  private readonly centerOfMassGroup = new THREE.Group();
  private readonly jointsGroup = new THREE.Group();

  private measureModeEnabled = false;
  private measurePoints: THREE.Vector3[] = [];
  private readonly measureGroup = new THREE.Group();
  private onMeasureCallbacks: Array<(res: MeasureResult | null) => void> = [];

  // Interactive 3D dimension drag state
  private activeDragHandle: {
    key: 'widthMm' | 'depthMm' | 'ridgeHeightMm' | 'wingWidthMm' | 'chamferWidthMm';
    label: string;
    plane: THREE.Plane;
    startPoint: THREE.Vector3;
    startValue: number;
    currentValue: number;
  } | null = null;
  private hoveredHandle: THREE.Mesh | null = null;
  private suppressNextClick = false;
  private windowPointerUpHandler: (() => void) | null = null;

  // Listeners
  private onCameraChangeCallbacks: Array<(dir: readonly [number, number, number]) => void> = [];
  private onPickCallbacks: Array<(partId: string | null) => void> = [];
  private onPointerCoordsCallbacks: Array<(coords: readonly [number, number, number]) => void> = [];
  private onLiveDragCallbacks: Array<
    (info: { readonly key: string; readonly label: string; readonly valueMm: number } | null) => void
  > = [];
  private onParamDragCommitCallbacks: Array<(params: WinterGardenParams) => void> = [];

  // Raycaster & sizing
  private readonly raycaster = new THREE.Raycaster();
  private readonly mouse = new THREE.Vector2();
  private animationFrameId: number | null = null;
  private isDisposed = false;

  // Current parameters
  private currentParams: WinterGardenParams = {
    widthMm: 4200,
    depthMm: 3000,
    frontHeightMm: 2400,
    ridgeHeightMm: 3100,
    rafterCount: 8,
    frontSliderSashes: 2,
    finish: 'ral-7016',
    glassType: 'triple-vsg',
    glassTint: 'izos-energy-plus',
    roofGlassTint: 'izos-protect-vsg',
    viewportTheme: 'studio-daylight',
    showDimensions: true,
    footprintShape: 'rectangle',
    wingWidthMm: 2200,
    wingDepthMm: 1800,
    chamferWidthMm: 1100,
    chamferDepthMm: 1100,
    houseContext: true,
  };

  constructor(container: HTMLElement) {
    this.container = container;
    this.isSoftwareGl = detectSoftwareGl();
    this.performanceGuard = new PerformanceGuard(this.isSoftwareGl);
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    // 1. Scene & Bright Studio Daylight Gradient Background
    this.scene = new THREE.Scene();
    const initialTheme = resolveViewportThemeSpec(this.activeViewportTheme);
    this.scene.background = this.createPhotoBoothBackground(initialTheme);
    this.scene.fog = new THREE.Fog(initialTheme.fogHex, 16000, 42000);

    // 2. Cameras
    const aspect = width / height;
    this.camera = new THREE.PerspectiveCamera(40, aspect, 10, 50000);
    this.camera.position.set(5800, 4200, 6800);

    const orthoFrustum = 3600;
    this.orthoCamera = new THREE.OrthographicCamera(
      (-orthoFrustum * aspect) / 2,
      (orthoFrustum * aspect) / 2,
      orthoFrustum / 2,
      -orthoFrustum / 2,
      10,
      50000,
    );
    this.orthoCamera.position.copy(this.camera.position);

    this.activeCamera = this.camera;

    // 3. WebGL Renderer (MSAA + ACES Filmic + SRGBColorSpace + Clipping + Stencil)
    const initQuality = this.performanceGuard.getQualitySettings();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      stencil: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(initQuality.pixelRatio);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = initialTheme.exposure;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.localClippingEnabled = true;

    container.appendChild(this.renderer.domElement);

    // WebGL Context Loss & Auto-Recovery
    this.contextLostHandler = (evt: Event) => {
      evt.preventDefault();
      this.performanceGuard.setContextLost(true);
      for (const cb of this.onContextLossCallbacks) cb(true);
    };
    this.contextRestoredHandler = () => {
      this.performanceGuard.setContextLost(false);
      const theme = resolveViewportThemeSpec(this.activeViewportTheme);
      this.setupLighting(theme);
      this.disposePostProcessing();
      this.postProcessingFailed = false;
      if (!this.isSoftwareGl) {
        this.setupPostProcessing(
          this.container.clientWidth || 800,
          this.container.clientHeight || 600,
        );
      }
      this.rebuildWinterGarden(this.currentParams);
      this.applySectionClippingToAll();
      this.requestRender(4);
      for (const cb of this.onContextLossCallbacks) cb(false);
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.contextLostHandler, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.contextRestoredHandler, false);

    // 3A. Post-processing pipeline (GTAO contact shadows for profile joints; skipped on software WebGL)
    if (!this.isSoftwareGl) {
      this.setupPostProcessing(width, height);
    }

    // 3B. CSS2DRenderer for Floating 3D Measure Dimension Badges
    this.labelRenderer = new CSS2DRenderer();
    this.labelRenderer.setSize(width, height);
    this.labelRenderer.domElement.style.position = 'absolute';
    this.labelRenderer.domElement.style.top = '0';
    this.labelRenderer.domElement.style.left = '0';
    this.labelRenderer.domElement.style.pointerEvents = 'none';
    this.labelRenderer.domElement.style.zIndex = '5';
    container.appendChild(this.labelRenderer.domElement);

    // 4. Orbit Controls
    this.controls = new OrbitControls(this.activeCamera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.target.set(2100, 1400, 1500);
    this.controls.maxPolarAngle = Math.PI / 2 + 0.05;
    this.controls.minDistance = 300;
    this.controls.maxDistance = 26000;
    this.controls.addEventListener('start', () => {
      this.cameraTransition = null;
      this.performanceGuard.setContinuousReason('orbit', true);
    });
    this.controls.addEventListener('end', () => {
      this.performanceGuard.setContinuousReason('orbit', false);
      this.requestRender(4);
    });
    this.controls.addEventListener('change', () => {
      this.requestRender(2);
    });

    // 4B. 3D Transform Gizmo (Move / Copy [M] s krokem 1 mm / 15°)
    this.transformControls = new TransformControls(this.activeCamera, this.renderer.domElement);
    this.transformControls.setTranslationSnap(1);
    this.transformControls.setRotationSnap(THREE.MathUtils.degToRad(15));
    this.transformControls.addEventListener('dragging-changed', (event) => {
      const dragging = Boolean((event as { value?: unknown }).value);
      this.controls.enabled = !dragging;
      this.performanceGuard.setContinuousReason('gizmo', dragging);
      if (!dragging) {
        this.suppressNextClick = true;
      }
      this.requestRender(2);
    });
    this.transformControls.addEventListener('objectChange', () => {
      this.requestRender(2);
    });
    const gizmoHelper = this.transformControls.getHelper();
    gizmoHelper.visible = false;
    this.scene.add(gizmoHelper);

    // 5. Setup Lighting & Ground Grid
    this.setupLighting(initialTheme);
    this.setupGroundPlaneAndAxes(initialTheme);

    // 6. Highlight material (Autodesk Blue selection glow)
    this.highlightMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#0696d7'),
      emissive: new THREE.Color('#035c86'),
      emissiveIntensity: 0.45,
      metalness: 0.4,
      roughness: 0.3,
    });

    // 7. Add root groups & inspection helpers
    this.houseContextGroup.name = 'architectural_house_context';
    this.importedCadGroup.name = 'imported_external_cad';
    this.scene.add(this.houseContextGroup);
    this.scene.add(this.rootModelGroup);
    this.rootModelGroup.add(this.importedCadGroup);
    this.scene.add(this.dimensionsGroup);
    this.scene.add(this.centerOfMassGroup);
    this.scene.add(this.jointsGroup);
    this.scene.add(this.measureGroup);
    this.centerOfMassGroup.visible = false;
    this.jointsGroup.visible = false;

    // 8. Generate Winter Garden model
    this.rebuildWinterGarden(this.currentParams);

    // 9. Event Listeners
    this.setupEvents();

    // 10. Start render-on-demand loop
    this.startLoop();

    // Initial camera notification
    this.notifyCameraChange();
    this.requestRender(4);
  }

  private createPhotoBoothBackground(theme: ViewportThemeSpec): THREE.CanvasTexture {
    this.backgroundTexture?.dispose();
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, 512);
      grad.addColorStop(0.0, theme.skyTopHex);
      grad.addColorStop(0.55, theme.skyMidHex);
      grad.addColorStop(1.0, theme.skyBottomHex);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 16, 512);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.mapping = THREE.EquirectangularReflectionMapping;
    texture.needsUpdate = true;
    this.backgroundTexture = texture;
    return texture;
  }

  private getPreservedTextures(): Set<THREE.Texture> {
    const preserved = new Set<THREE.Texture>(this.textureCache.values());
    if (this.studioEnvTexture) preserved.add(this.studioEnvTexture);
    if (this.backgroundTexture) preserved.add(this.backgroundTexture);
    if (this.zebraEnvMap) preserved.add(this.zebraEnvMap);
    return preserved;
  }

  private setupPostProcessing(width: number, height: number): void {
    if (
      this.isSoftwareGl ||
      this.postProcessingFailed ||
      width <= 0 ||
      height <= 0 ||
      !this.renderer.capabilities.isWebGL2
    ) {
      return;
    }

    let composer: EffectComposer | null = null;
    let renderPass: RenderPass | null = null;
    let gtaoPass: GTAOPass | null = null;
    let outputPass: OutputPass | null = null;

    try {
      composer = new EffectComposer(this.renderer);
      composer.setPixelRatio(this.performanceGuard.getQualitySettings().pixelRatio);
      composer.setSize(width, height);

      renderPass = new RenderPass(this.scene, this.activeCamera);
      composer.addPass(renderPass);

      gtaoPass = new GTAOPass(this.scene, this.activeCamera, width, height);
      gtaoPass.output = GTAOPass.OUTPUT.Default;
      gtaoPass.blendIntensity = 0.72;
      gtaoPass.updateGtaoMaterial({
        radius: 16,
        distanceExponent: 1.5,
        thickness: 1.2,
        distanceFallOff: 1.0,
        scale: 1.0,
        samples: 16,
        screenSpaceRadius: true,
      });
      gtaoPass.updatePdMaterial({
        lumaPhi: 10,
        depthPhi: 2,
        normalPhi: 3,
        radius: 4,
        radiusExponent: 1,
        rings: 2,
        samples: 16,
      });
      composer.addPass(gtaoPass);

      outputPass = new OutputPass();
      composer.addPass(outputPass);

      this.composer = composer;
      this.renderPass = renderPass;
      this.gtaoPass = gtaoPass;
      this.outputPass = outputPass;
    } catch (err) {
      console.warn(
        '[FusionSceneManager] GTAO/EffectComposer init failed — falling back to direct WebGL renderer:',
        err,
      );
      try {
        renderPass?.dispose();
        gtaoPass?.dispose();
        outputPass?.dispose();
        composer?.dispose();
      } catch {
        // Ignore cleanup errors on failed WebGL render targets
      }
      this.disposePostProcessing();
      this.postProcessingFailed = true;
    }
  }

  private disposePostProcessing(): void {
    this.renderPass?.dispose();
    this.gtaoPass?.dispose();
    this.outputPass?.dispose();
    this.composer?.dispose();
    this.renderPass = null;
    this.gtaoPass = null;
    this.outputPass = null;
    this.composer = null;
  }

  private createTerracePlankTexture(baseHex: string): THREE.CanvasTexture {
    const cacheKey = `terracePlank:${baseHex}`;
    const cached = this.textureCache.get(cacheKey);
    if (cached) return cached;

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, size, size);
      const plankH = size / 4;
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
        ctx.fillRect(0, i * plankH, size, plankH);
        ctx.fillStyle = 'rgba(40,28,18,0.28)';
        ctx.fillRect(0, i * plankH, size, 2);
      }
      ctx.fillStyle = 'rgba(40,28,18,0.22)';
      ctx.fillRect(size / 2, 0, 2, size / 2);
      ctx.fillRect(size / 4, size / 2, 2, size / 2);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 5);
    tex.needsUpdate = true;
    this.textureCache.set(cacheKey, tex);
    return tex;
  }

  private createGardenLawnTexture(baseHex: string): THREE.CanvasTexture {
    const cacheKey = `gardenLawn:${baseHex}`;
    const cached = this.textureCache.get(cacheKey);
    if (cached) return cached;

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 420; i++) {
        const x = (i * 73) % size;
        const y = (i * 137) % size;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(18,52,16,0.12)';
        ctx.fillRect(x, y, 4, 2);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 16);
    tex.needsUpdate = true;
    this.textureCache.set(cacheKey, tex);
    return tex;
  }

  /**
   * Procedurální mikro-textura broušeného hliníku / komaxitu (Sabia / Noir) pro realistické lámané odlesky
   */
  private createAluminumMicroGrainTexture(brushed: boolean): THREE.CanvasTexture {
    const cacheKey = `aluminumMicroGrain:${brushed ? 'brushed' : 'powder'}`;
    const cached = this.textureCache.get(cacheKey);
    if (cached) return cached;

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, size, size);
      if (brushed) {
        for (let y = 0; y < size; y++) {
          const v = 112 + Math.floor(Math.sin(y * 1.7) * 14 + ((y * 53) % 19));
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(0, y, size, 1);
        }
      } else {
        for (let i = 0; i < 6500; i++) {
          const x = (i * 97 + (i >> 3) * 13) % size;
          const y = (i * 53 + (i >> 2) * 29) % size;
          const v = 104 + (i % 48);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(x, y, 2, 2);
        }
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 6);
    tex.needsUpdate = true;
    this.textureCache.set(cacheKey, tex);
    return tex;
  }

  /**
   * Procedurální jemná štuková mapa pro fasádní omítku ETICS
   */
  private createStuccoBumpTexture(): THREE.CanvasTexture {
    const cacheKey = 'stuccoBump';
    const cached = this.textureCache.get(cacheKey);
    if (cached) return cached;

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 5200; i++) {
        const x = (i * 89 + (i >> 4) * 17) % size;
        const y = (i * 131 + (i >> 3) * 7) % size;
        const v = 96 + (i % 64);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 6);
    tex.needsUpdate = true;
    this.textureCache.set(cacheKey, tex);
    return tex;
  }

  /**
   * Neutrální inženýrská softbox kopule (čistě bílé stropní a boční pásy místo nažloutlého RoomEnvironment)
   */
  private buildNeutralStudioSoftboxScene(): THREE.Scene {
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color('#202631');

    // Chladná neutrální podlaha kopule
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(32, 32),
      new THREE.MeshBasicMaterial({ color: '#39414e', side: THREE.DoubleSide }),
    );
    floor.rotation.x = Math.PI / 2;
    floor.position.y = -4;
    envScene.add(floor);

    // Mírně chladná zadní báze pro čisté odrazy ve skle IZOS
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(20, 24, 16),
      new THREE.MeshBasicMaterial({ color: '#cfd8e4', side: THREE.BackSide }),
    );
    envScene.add(dome);

    const makeStrip = (
      w: number,
      h: number,
      color: string,
      pos: [number, number, number],
      lookAt: [number, number, number] = [0, 0, 0],
    ) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
      );
      m.position.set(pos[0], pos[1], pos[2]);
      m.lookAt(lookAt[0], lookAt[1], lookAt[2]);
      envScene.add(m);
    };

    // Hlavní stropní softboxy (čistá neutrální bílá 5800K)
    makeStrip(14, 4.5, '#ffffff', [0, 9.5, 2]);
    makeStrip(10, 3.0, '#f0f6ff', [-6, 8.2, -3]);
    makeStrip(10, 3.0, '#ffffff', [6.5, 7.8, 3.5]);
    // Boční kontrastní pruhy pro čitelné lomy na hliníkových profilech
    makeStrip(4.0, 9.0, '#e8f1ff', [-11, 2.5, 4]);
    makeStrip(4.5, 8.0, '#fffdf7', [11, 2.5, 3]);
    makeStrip(16, 2.2, '#dbe8f8', [0, 4.2, -12]);

    return envScene;
  }

  private setupLighting(theme: ViewportThemeSpec): void {
    // 1. Neutral Engineering Studio Softbox HDRI (PMREMGenerator)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const softboxEnv = this.buildNeutralStudioSoftboxScene();
    const envTarget = pmrem.fromScene(softboxEnv, 0.035);
    this.studioEnvTexture = envTarget.texture;
    this.scene.environment = this.studioEnvTexture;
    this.scene.environmentIntensity = theme.envIntensity;
    disposeObject3D(softboxEnv);
    pmrem.dispose();

    // 2. Hemisphere fill light (warm sky / organic ground bounce)
    this.hemiLight = new THREE.HemisphereLight(
      theme.hemiSkyHex,
      theme.hemiGroundHex,
      theme.hemiIntensity,
    );
    this.scene.add(this.hemiLight);

    // 3. Key directional sun/softbox light with soft ground shadow
    this.keyLight = new THREE.DirectionalLight(theme.keyLightHex, theme.keyIntensity);
    this.keyLight.position.set(5500, 9500, 6500);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 2048;
    this.keyLight.shadow.mapSize.height = 2048;
    this.keyLight.shadow.camera.near = 500;
    this.keyLight.shadow.camera.far = 25000;
    this.keyLight.shadow.camera.left = -5500;
    this.keyLight.shadow.camera.right = 5500;
    this.keyLight.shadow.camera.top = 5500;
    this.keyLight.shadow.camera.bottom = -5500;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    // 4. Cool sky Fill Light
    this.fillLight = new THREE.DirectionalLight(theme.fillLightHex, theme.fillIntensity);
    this.fillLight.position.set(-6000, 4500, -4000);
    this.scene.add(this.fillLight);

    // 5. Rim light for crisp edge definition
    this.rimLight = new THREE.DirectionalLight(theme.rimLightHex, theme.rimIntensity);
    this.rimLight.position.set(2000, 6200, -7000);
    this.scene.add(this.rimLight);
  }

  private setupGroundPlaneAndAxes(theme: ViewportThemeSpec): void {
    this.groundGrid = new THREE.Group();

    // 1. Soft contact shadow on ground
    const shadowGeo = new THREE.PlaneGeometry(11000, 10000);
    const shadowMat = new THREE.ShadowMaterial({ opacity: 0.28 });
    this.groundShadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    this.groundShadowMesh.rotation.x = -Math.PI / 2;
    this.groundShadowMesh.position.set(2100, -1, 1500);
    this.groundShadowMesh.receiveShadow = true;
    this.groundGrid.add(this.groundShadowMesh);

    // 2. Minor Grid (100 mm step)
    this.minorGrid = new THREE.GridHelper(
      14000,
      140,
      theme.gridMinorCenterHex,
      theme.gridMinorLineHex,
    );
    this.minorGrid.position.set(2100, 0, 1500);
    (this.minorGrid.material as THREE.Material).transparent = true;
    (this.minorGrid.material as THREE.Material).opacity = 0.5;
    this.groundGrid.add(this.minorGrid);

    // 3. Major Grid (1000 mm step)
    this.majorGrid = new THREE.GridHelper(
      14000,
      14,
      theme.gridMajorCenterHex,
      theme.gridMajorLineHex,
    );
    this.majorGrid.position.set(2100, 0.5, 1500);
    (this.majorGrid.material as THREE.Material).transparent = true;
    (this.majorGrid.material as THREE.Material).opacity = 0.85;
    this.groundGrid.add(this.majorGrid);

    // 4. Colored Origin Axes: X (Red #e03e3e), Y (Green #22c55e), Z (Blue #2563eb)
    const axisLength = 1500;
    const xGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 1.5, 0),
      new THREE.Vector3(axisLength, 1.5, 0),
    ]);
    this.groundGrid.add(new THREE.Line(xGeo, new THREE.LineBasicMaterial({ color: '#e03e3e' })));

    const yGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, axisLength, 0),
    ]);
    this.groundGrid.add(new THREE.Line(yGeo, new THREE.LineBasicMaterial({ color: '#22c55e' })));

    const zGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 1.5, 0),
      new THREE.Vector3(0, 1.5, axisLength),
    ]);
    this.groundGrid.add(new THREE.Line(zGeo, new THREE.LineBasicMaterial({ color: '#2563eb' })));

    this.scene.add(this.groundGrid);
  }

  public setViewportTheme(themeId: ViewportThemeId): void {
    this.activeViewportTheme = themeId;
    this.currentParams = { ...this.currentParams, viewportTheme: themeId };
    const theme = resolveViewportThemeSpec(themeId);

    this.scene.background = this.createPhotoBoothBackground(theme);
    this.scene.fog = new THREE.Fog(theme.fogHex, 16000, 42000);
    this.scene.environmentIntensity = theme.envIntensity;
    this.renderer.toneMappingExposure = theme.exposure;

    this.keyLight.color.set(theme.keyLightHex);
    this.keyLight.intensity = theme.keyIntensity;
    this.fillLight.color.set(theme.fillLightHex);
    this.fillLight.intensity = theme.fillIntensity;
    this.rimLight.color.set(theme.rimLightHex);
    this.rimLight.intensity = theme.rimIntensity;
    this.hemiLight.color.set(theme.hemiSkyHex);
    this.hemiLight.groundColor.set(theme.hemiGroundHex);
    this.hemiLight.intensity = theme.hemiIntensity;

    // Rebuild grid with theme colors and dispose old grid geometry/materials
    const gridWasVisible = this.groundGrid.visible;
    this.scene.remove(this.groundGrid);
    disposeObject3D(this.groundGrid);
    this.setupGroundPlaneAndAxes(theme);
    this.groundGrid.visible = gridWasVisible;

    for (const lMat of this.edgeMaterials) {
      lMat.color.set(theme.edgeColorHex);
    }

    if (this.sunPathState.enabled) {
      this.setSunPath(this.sunPathState);
    }

    this.rebuildHouseContext(this.currentParams);
    this.requestRender(3);
  }

  public setOnAfterRebuild(cb: (() => void) | null): void {
    this.onAfterRebuildCallback = cb;
  }

  /**
   * Real Czech solar geometry (Praha 50.08°N / Brno / Ostrava) driving directional shadow keyLight.
   */
  public setSunPath(next: SunPathState): SunPathReadout {
    this.sunPathState = { ...next };
    const latRad = THREE.MathUtils.degToRad(next.latitudeDeg ?? 50.08);
    const declinationDeg =
      next.season === 'summer' ? 23.44 : next.season === 'winter' ? -23.44 : 0;
    const decRad = THREE.MathUtils.degToRad(declinationDeg);
    const hourAngleRad = THREE.MathUtils.degToRad((next.hour - 12) * 15);

    const sinAlt =
      Math.sin(latRad) * Math.sin(decRad) +
      Math.cos(latRad) * Math.cos(decRad) * Math.cos(hourAngleRad);
    const elevationRad = Math.asin(THREE.MathUtils.clamp(sinAlt, -1, 1));
    const elevationDeg = THREE.MathUtils.radToDeg(elevationRad);

    const cosAz =
      (Math.sin(decRad) - Math.sin(elevationRad) * Math.sin(latRad)) /
      Math.max(1e-5, Math.cos(elevationRad) * Math.cos(latRad));
    let azimuthDeg = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(cosAz, -1, 1)));
    if (hourAngleRad > 0) {
      azimuthDeg = 360 - azimuthDeg;
    }

    if (!next.enabled) {
      const theme = resolveViewportThemeSpec(this.activeViewportTheme);
      this.keyLight.position.set(5500, 9500, 6500);
      this.keyLight.color.set(theme.keyLightHex);
      this.keyLight.intensity = theme.keyIntensity;
      this.requestRender(4);
      return {
        azimuthDeg: Math.round(azimuthDeg),
        elevationDeg: Math.round(elevationDeg * 10) / 10,
        isNight: elevationDeg <= 0,
      };
    }

    const isNight = elevationDeg <= 1;
    const effectiveAltRad = THREE.MathUtils.degToRad(Math.max(4, elevationDeg));
    const azRad = THREE.MathUtils.degToRad(azimuthDeg);
    const radius = 11500;
    const centerX = this.currentParams.widthMm * 0.5;
    const centerZ = this.currentParams.depthMm * 0.5;

    // South is +Z, East is +X in winter garden coordinates
    const sunX = centerX - Math.sin(azRad) * Math.cos(effectiveAltRad) * radius;
    const sunY = Math.sin(effectiveAltRad) * radius;
    const sunZ = centerZ - Math.cos(azRad) * Math.cos(effectiveAltRad) * radius;

    this.keyLight.position.set(sunX, Math.max(800, sunY), sunZ);
    this.keyLight.target.position.set(centerX, 600, centerZ);
    this.keyLight.target.updateMatrixWorld();

    if (isNight) {
      this.keyLight.color.set('#64748b');
      this.keyLight.intensity = 0.35;
    } else if (elevationDeg < 18) {
      this.keyLight.color.set('#ffd0a1');
      this.keyLight.intensity = 1.65;
    } else {
      this.keyLight.color.set('#fffaf0');
      this.keyLight.intensity = 2.35;
    }

    this.requestRender(4);
    return {
      azimuthDeg: Math.round(azimuthDeg),
      elevationDeg: Math.round(elevationDeg * 10) / 10,
      isNight,
    };
  }

  /**
   * Builds the PBR Material Library for Cortizo Aluminum Systems + Separate Wall & Roof IZOS Glass
   */
  private createPbrMaterials(
    finish: WinterGardenParams['finish'],
    glassType: WinterGardenParams['glassType'],
    wallGlassTint?: IzosGlassId,
    roofGlassTint?: IzosGlassId,
  ) {
    let aluColor = '#343b44'; // RAL 7016 Anthracite (Komaxit)
    let metalness = 0.78;
    let roughness = 0.32;
    let isBrushed = false;

    if (finish === 'anodized') {
      aluColor = '#c8d1dc';
      metalness = 0.88;
      roughness = 0.25;
      isBrushed = true;
    } else if (finish === 'ral-9016') {
      aluColor = '#eef2f6';
      metalness = 0.26;
      roughness = 0.38;
    } else if (finish === 'woodgrain') {
      aluColor = '#8d5324';
      metalness = 0.1;
      roughness = 0.58;
      isBrushed = true;
    }

    const grainTex = this.createAluminumMicroGrainTexture(isBrushed);
    const aluminumMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(aluColor),
      metalness,
      roughness,
      bumpMap: grainTex,
      bumpScale: finish === 'woodgrain' ? 0.35 : 0.15,
      roughnessMap: grainTex,
    });

    const wallSpec = resolveIzosGlassSpec(wallGlassTint, glassType, 'wall');
    const roofSpec = resolveIzosGlassSpec(roofGlassTint, glassType, 'roof');

    const wallGlassMat = createIzosGlassMaterial(wallSpec, this.isSoftwareGl);
    const roofGlassMat = createIzosGlassMaterial(roofSpec, this.isSoftwareGl);

    // EPDM Rubber Gaskets
    const epdmMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1a1d24'),
      metalness: 0.0,
      roughness: 0.92,
    });

    // Stainless Hardware (Panty, zámky, kolejnice)
    const stainlessMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#e2e8f0'),
      metalness: 0.95,
      roughness: 0.20,
    });

    const width = this.container.clientWidth || 800;
    const height = this.container.clientHeight || 600;

    // Dual-Weight B-Rep Sharp Edge Material synced with active viewport theme
    const activeTheme = resolveViewportThemeSpec(this.activeViewportTheme);
    const lineMat = new LineMaterial({
      color: new THREE.Color(activeTheme.edgeColorHex).getHex(),
      linewidth: 1.6,
      transparent: true,
      opacity: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      resolution: new THREE.Vector2(width, height),
    });
    this.edgeMaterials.push(lineMat);

    // Gutter material
    const gutterMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(finish === 'anodized' ? '#b0bac7' : finish === 'ral-9016' ? '#e5e7eb' : '#262d36'),
      metalness: Math.min(0.95, metalness + 0.08),
      roughness: Math.max(0.18, roughness - 0.04),
      bumpMap: grainTex,
      bumpScale: 0.12,
    });

    return {
      aluminumMat,
      wallGlassMat,
      roofGlassMat,
      epdmMat,
      stainlessMat,
      lineMat,
      gutterMat,
    };
  }

  /**
   * Procedural parametric construction of Cortizo Winter Garden (Zimní zahrada)
   */
  public rebuildWinterGarden(rawParams: WinterGardenParams): void {
    const safeWidth = Number.isFinite(rawParams.widthMm) ? Math.max(1800, Math.min(12000, rawParams.widthMm)) : 4200;
    const safeDepth = Number.isFinite(rawParams.depthMm) ? Math.max(1200, Math.min(6500, rawParams.depthMm)) : 3000;
    const safeFrontH = Number.isFinite(rawParams.frontHeightMm) ? Math.max(1800, Math.min(4000, rawParams.frontHeightMm)) : 2400;
    const safeRidgeH = Number.isFinite(rawParams.ridgeHeightMm) ? Math.max(safeFrontH + 150, Math.min(4800, rawParams.ridgeHeightMm)) : safeFrontH + 700;
    const safeRafters = Number.isFinite(rawParams.rafterCount) ? Math.max(2, Math.min(18, Math.round(rawParams.rafterCount))) : 8;
    const safeSashes = Number.isFinite(rawParams.frontSliderSashes) ? Math.max(2, Math.min(6, Math.round(rawParams.frontSliderSashes))) : 2;
    const footprintShape: FootprintShape =
      rawParams.footprintShape === 'l-shape' || rawParams.footprintShape === 'angled'
        ? rawParams.footprintShape
        : 'rectangle';
    const safeWingW = Number.isFinite(rawParams.wingWidthMm)
      ? Math.max(1200, Math.min(6000, rawParams.wingWidthMm!))
      : 2200;
    const safeWingD = Number.isFinite(rawParams.wingDepthMm)
      ? Math.max(1200, Math.min(safeDepth, rawParams.wingDepthMm!))
      : Math.min(1800, safeDepth);
    const safeChamferW = Number.isFinite(rawParams.chamferWidthMm)
      ? Math.max(400, Math.min(Math.max(500, safeWidth - 1500), rawParams.chamferWidthMm!))
      : Math.min(1100, Math.max(400, safeWidth - 1600));
    const safeChamferD = Number.isFinite(rawParams.chamferDepthMm)
      ? Math.max(400, Math.min(Math.max(500, safeDepth - 600), rawParams.chamferDepthMm!))
      : Math.min(1100, Math.max(400, safeDepth - 600));

    const nextTheme = rawParams.viewportTheme ?? this.activeViewportTheme;
    const params: WinterGardenParams = {
      ...rawParams,
      widthMm: safeWidth,
      depthMm: safeDepth,
      frontHeightMm: safeFrontH,
      ridgeHeightMm: safeRidgeH,
      rafterCount: safeRafters,
      frontSliderSashes: safeSashes,
      footprintShape,
      wingWidthMm: safeWingW,
      wingDepthMm: safeWingD,
      chamferWidthMm: safeChamferW,
      chamferDepthMm: safeChamferD,
      glassTint: rawParams.glassTint ?? 'izos-energy-plus',
      roofGlassTint: rawParams.roofGlassTint ?? 'izos-protect-vsg',
      viewportTheme: nextTheme,
      houseContext: rawParams.houseContext !== false,
    };

    const themeChanged = nextTheme !== this.activeViewportTheme;
    this.currentParams = params;
    if (themeChanged) {
      this.setViewportTheme(nextTheme);
    }

    // Sync target kinematics with params
    this.sliderTargetRatio = Math.max(0, Math.min(1, params.sliderOpenRatio ?? this.sliderTargetRatio));
    this.ventTargetRatio = Math.max(0, Math.min(1, params.ventOpenRatio ?? this.ventTargetRatio));
    this.screenTargetRatio = Math.max(0, Math.min(1, params.screenBlindRatio ?? this.screenTargetRatio));
    this.ledTargetIntensity = params.ledLightsOn !== undefined ? (params.ledLightsOn ? 1 : 0) : this.ledTargetIntensity;

    // Detach transform gizmo cleanly before rebuilding tree
    this.transformControls.detach();
    this.transformControls.getHelper().visible = false;

    // Strict VRAM Disposal of previous model subtrees
    const toRemove: THREE.Object3D[] = [];
    for (const child of this.rootModelGroup.children) {
      if (child !== this.importedCadGroup) {
        toRemove.push(child);
      }
    }
    const preserveTextures = this.getPreservedTextures();

    for (const child of toRemove) {
      this.rootModelGroup.remove(child);
      disposeObject3D(child, { preserveTextures });
    }

    for (const lMat of this.edgeMaterials) {
      lMat.dispose();
    }
    this.edgeMaterials.length = 0;
    this.requestRender(4);

    // Retain imported CAD edge/mesh references while clearing Cortizo meshes
    const importedIds = new Set<string>();
    const importedEdges = new Set<LineSegments2 | THREE.LineSegments>();
    this.importedCadGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        importedIds.add(String(obj.userData.id ?? obj.name));
      } else if (obj instanceof THREE.LineSegments || obj instanceof LineSegments2) {
        importedEdges.add(obj);
      }
    });

    for (let i = this.edgeObjects.length - 1; i >= 0; i--) {
      if (!importedEdges.has(this.edgeObjects[i]!)) {
        this.edgeObjects.splice(i, 1);
      }
    }
    for (const key of Array.from(this.meshObjects.keys())) {
      if (!importedIds.has(key)) {
        this.meshObjects.delete(key);
        this.originalMaterials.delete(key);
      }
    }

    this.categoryGroups.clear();
    this.movableSliderParts.length = 0;
    this.skylightVentPivot = null;
    this.screenBlindPanels.length = 0;
    this.ledStripMaterials.length = 0;
    this.interiorLedLights.length = 0;

    const mats = this.createPbrMaterials(
      params.finish,
      params.glassType,
      params.glassTint,
      params.roofGlassTint,
    );
    const { widthMm, depthMm, frontHeightMm, ridgeHeightMm, rafterCount } = params;

    // Categories
    const catFrame = new THREE.Group();
    catFrame.name = 'cat_frame';
    const catSash = new THREE.Group();
    catSash.name = 'cat_sash';
    const catDoor = new THREE.Group();
    catDoor.name = 'cat_door';
    const catRoof = new THREE.Group();
    catRoof.name = 'cat_roof';
    const catGlass = new THREE.Group();
    catGlass.name = 'cat_glass';
    const catGasket = new THREE.Group();
    catGasket.name = 'cat_gasket';
    const catHardware = new THREE.Group();
    catHardware.name = 'cat_hardware';

    this.categoryGroups.set('frame', catFrame);
    this.categoryGroups.set('sash', catSash);
    this.categoryGroups.set('door', catDoor);
    this.categoryGroups.set('roof', catRoof);
    this.categoryGroups.set('glass', catGlass);
    this.categoryGroups.set('gasket', catGasket);
    this.categoryGroups.set('hardware', catHardware);

    this.rootModelGroup.add(catFrame, catSash, catDoor, catRoof, catGlass, catGasket, catHardware);

    // Helper to register parts with sharp LineSegments2 (1.5px) B-Rep edges
    const addPart = (
      parent: THREE.Group,
      id: string,
      name: string,
      category: CadSceneNode['category'],
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      pos: [number, number, number],
      rot: [number, number, number] = [0, 0, 0],
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.rotation.set(rot[0], rot[1], rot[2]);
      mesh.castShadow = category !== 'glass';
      mesh.receiveShadow = true;
      mesh.userData = { id, name, category };

      const edges = new THREE.EdgesGeometry(geo, 25);
      const lineGeo = new LineSegmentsGeometry().fromEdgesGeometry(edges);
      edges.dispose();
      const line = new LineSegments2(lineGeo, mats.lineMat);
      line.computeLineDistances();
      line.userData = { parentPartId: id };
      mesh.add(line);
      this.edgeObjects.push(line);

      parent.add(mesh);
      this.meshObjects.set(id, mesh);
      this.originalMaterials.set(id, mat);
      return mesh;
    };

    // -------------------------------------------------------------
    // 1. RÁMY & SLOUPKY (COR 70 / COR 2000)
    // -------------------------------------------------------------
    const postSize = 80;
    const frameDepth = 70;

    const postGeo = new THREE.BoxGeometry(postSize, frontHeightMm, postSize);
    addPart(
      catFrame,
      'frame_post_front_left',
      'Rohový sloupek 90° přední levý (COR 70)',
      'frame',
      postGeo,
      mats.aluminumMat,
      [postSize / 2, frontHeightMm / 2, depthMm - postSize / 2],
    );
    addPart(
      catFrame,
      'frame_post_front_right',
      'Rohový sloupek 90° přední pravý (COR 70)',
      'frame',
      postGeo,
      mats.aluminumMat,
      [widthMm - postSize / 2, frontHeightMm / 2, depthMm - postSize / 2],
    );

    const rearPostGeo = new THREE.BoxGeometry(postSize, ridgeHeightMm, postSize);
    addPart(
      catFrame,
      'frame_post_rear_left',
      'Stěnový sloupek zadní levý (COR 70)',
      'frame',
      rearPostGeo,
      mats.aluminumMat,
      [postSize / 2, ridgeHeightMm / 2, postSize / 2],
    );
    addPart(
      catFrame,
      'frame_post_rear_right',
      'Stěnový sloupek zadní pravý (COR 70)',
      'frame',
      rearPostGeo,
      mats.aluminumMat,
      [widthMm - postSize / 2, ridgeHeightMm / 2, postSize / 2],
    );

    const baseSillGeo = new THREE.BoxGeometry(widthMm - postSize * 2, 40, frameDepth);
    addPart(
      catFrame,
      'frame_base_sill_front',
      'Podkladový rám a okapnička přední (COR 2000)',
      'frame',
      baseSillGeo,
      mats.aluminumMat,
      [widthMm / 2, 20, depthMm - postSize / 2],
    );

    const frontHeaderGeo = new THREE.BoxGeometry(widthMm - postSize * 2, 70, frameDepth);
    addPart(
      catFrame,
      'frame_front_header',
      'Přední nadpražní kolejnicový profil (COR 4200)',
      'frame',
      frontHeaderGeo,
      mats.aluminumMat,
      [widthMm / 2, frontHeightMm - 35, depthMm - postSize / 2],
    );

    const sideSillGeo = new THREE.BoxGeometry(frameDepth, 40, depthMm - postSize * 2);
    addPart(
      catFrame,
      'frame_base_sill_left',
      'Boční soklový profil levý (COR 70)',
      'frame',
      sideSillGeo,
      mats.aluminumMat,
      [postSize / 2, 20, depthMm / 2],
    );
    addPart(
      catFrame,
      'frame_base_sill_right',
      'Boční soklový profil pravý (COR 70)',
      'frame',
      sideSillGeo,
      mats.aluminumMat,
      [widthMm - postSize / 2, 20, depthMm / 2],
    );

    if (widthMm > 5000) {
      const compPostGeo = new THREE.BoxGeometry(80, frontHeightMm, 110);
      addPart(
        catFrame,
        'frame_comp_post_center',
        'Statický vyztužený sloupek střední (rozpon > 5 m)',
        'frame',
        compPostGeo,
        mats.aluminumMat,
        [widthMm / 2, frontHeightMm / 2, depthMm - postSize / 2],
      );
    } else {
      const hCouplerGeo = new THREE.BoxGeometry(20, frontHeightMm - 110, 70);
      addPart(
        catFrame,
        'frame_h_coupler_front',
        'Kompenzační H-spojka dilatace (COR 70)',
        'frame',
        hCouplerGeo,
        mats.aluminumMat,
        [widthMm / 2, frontHeightMm / 2, depthMm - postSize / 2],
      );
    }

    // -------------------------------------------------------------
    // 2. KŘÍDLA & POSUVY (COR 4200 SLIDING)
    // -------------------------------------------------------------
    const sliderWidth = widthMm - postSize * 2;
    const sliderHeight = frontHeightMm - 40;
    const sashCount = params.frontSliderSashes;
    const sashWidth = (sliderWidth + 60 * (sashCount - 1)) / sashCount;
    const sashProfileWidth = 65;
    const sashDepth = 40;

    const railGeo = new THREE.BoxGeometry(sliderWidth, 12, 50);
    addPart(
      catHardware,
      'hw_sliding_rail',
      'Nerezová výměnná kolejnice pojezdu (COR 4200)',
      'hardware',
      railGeo,
      mats.stainlessMat,
      [widthMm / 2, 46, depthMm - postSize / 2],
    );

    for (let i = 0; i < sashCount; i++) {
      const zOffset = i % 2 === 0 ? -15 : 15;
      const sashCenterX = postSize + sashWidth / 2 + i * (sashWidth - 60);
      const isMovableLeaf = i % 2 === 1;
      const maxSlideTravelX = isMovableLeaf ? -(sashWidth - 95) : 0;

      const registerSliderMesh = (mesh: THREE.Mesh, baseX: number) => {
        if (isMovableLeaf) {
          this.movableSliderParts.push({ mesh, baseX, travelX: maxSlideTravelX });
          mesh.position.x = baseX + maxSlideTravelX * this.sliderCurrentRatio;
        }
      };

      const hBarGeo = new THREE.BoxGeometry(sashWidth, sashProfileWidth, sashDepth);
      registerSliderMesh(
        addPart(
          catSash,
          `sash_h_bottom_${i + 1}`,
          `Spodní profil posuvného křídla L${i + 1} (COR 4200)`,
          'sash',
          hBarGeo,
          mats.aluminumMat,
          [sashCenterX, 40 + sashProfileWidth / 2, depthMm - postSize / 2 + zOffset],
        ),
        sashCenterX,
      );

      registerSliderMesh(
        addPart(
          catSash,
          `sash_h_top_${i + 1}`,
          `Horní profil posuvného křídla L${i + 1} (COR 4200)`,
          'sash',
          hBarGeo,
          mats.aluminumMat,
          [sashCenterX, sliderHeight - sashProfileWidth / 2, depthMm - postSize / 2 + zOffset],
        ),
        sashCenterX,
      );

      const vBarGeo = new THREE.BoxGeometry(sashProfileWidth, sliderHeight - sashProfileWidth * 2, sashDepth);
      const vLeftX = sashCenterX - sashWidth / 2 + sashProfileWidth / 2;
      registerSliderMesh(
        addPart(
          catSash,
          `sash_v_left_${i + 1}`,
          `Levý svislý profil křídla L${i + 1} (COR 4200)`,
          'sash',
          vBarGeo,
          mats.aluminumMat,
          [vLeftX, sliderHeight / 2, depthMm - postSize / 2 + zOffset],
        ),
        vLeftX,
      );

      const vRightX = sashCenterX + sashWidth / 2 - sashProfileWidth / 2;
      registerSliderMesh(
        addPart(
          catSash,
          `sash_v_right_${i + 1}`,
          `Pravý svislý profil (labyrint) křídla L${i + 1} (COR 4200)`,
          'sash',
          vBarGeo,
          mats.aluminumMat,
          [vRightX, sliderHeight / 2, depthMm - postSize / 2 + zOffset],
        ),
        vRightX,
      );

      const rollerGeo = new THREE.CylinderGeometry(14, 14, 28, 16);
      rollerGeo.rotateZ(Math.PI / 2);
      const rLeftX = sashCenterX - sashWidth / 2 + 100;
      registerSliderMesh(
        addPart(
          catHardware,
          `hw_roller_left_${i + 1}`,
          `Tandemový pojezdový vozík levý křídla L${i + 1}`,
          'hardware',
          rollerGeo,
          mats.stainlessMat,
          [rLeftX, 48, depthMm - postSize / 2 + zOffset],
        ),
        rLeftX,
      );
      const rRightX = sashCenterX + sashWidth / 2 - 100;
      registerSliderMesh(
        addPart(
          catHardware,
          `hw_roller_right_${i + 1}`,
          `Tandemový pojezdový vozík pravý křídla L${i + 1}`,
          'hardware',
          rollerGeo,
          mats.stainlessMat,
          [rRightX, 48, depthMm - postSize / 2 + zOffset],
        ),
        rRightX,
      );

      // Izolační stěnové sklo posuvného křídla (IZOS wallGlassMat)
      const glassW = sashWidth - sashProfileWidth * 2 + 20;
      const glassH = sliderHeight - sashProfileWidth * 2 + 20;
      const glassGeo = new THREE.BoxGeometry(glassW, glassH, 24);
      registerSliderMesh(
        addPart(
          catGlass,
          `glass_slider_${i + 1}`,
          `Stěnové izolační sklo posuvného křídla L${i + 1} (${resolveIzosGlassSpec(params.glassTint, params.glassType, 'wall').shortName})`,
          'glass',
          glassGeo,
          mats.wallGlassMat,
          [sashCenterX, sliderHeight / 2, depthMm - postSize / 2 + zOffset],
        ),
        sashCenterX,
      );

      const gasketFrameGeo = new THREE.BoxGeometry(glassW + 8, glassH + 8, 28);
      registerSliderMesh(
        addPart(
          catGasket,
          `gasket_slider_${i + 1}`,
          `EPDM klínová a vnější zasklívací guma křídla L${i + 1}`,
          'gasket',
          gasketFrameGeo,
          mats.epdmMat,
          [sashCenterX, sliderHeight / 2, depthMm - postSize / 2 + zOffset],
        ),
        sashCenterX,
      );
    }

    // -------------------------------------------------------------
    // 3. DVEŘE & VCHOD (MILLENNIUM PLUS)
    // -------------------------------------------------------------
    const doorWidth = Math.min(1000, Math.max(850, depthMm - postSize * 4));
    const doorHeight = Math.min(2150, frontHeightMm - 120);
    const doorZ = depthMm * 0.52;
    const doorX = widthMm - postSize / 2;

    addPart(
      catDoor,
      'door_threshold',
      'Nízký bezbariérový práh (Millennium Plus)',
      'door',
      new THREE.BoxGeometry(70, 18, doorWidth),
      mats.stainlessMat,
      [doorX, 9, doorZ],
    );

    const jambGeo = new THREE.BoxGeometry(72, doorHeight, 65);
    addPart(
      catDoor,
      'door_frame_jamb_front',
      'Přední zárubeň dveří (Millennium Plus)',
      'door',
      jambGeo,
      mats.aluminumMat,
      [doorX, doorHeight / 2, doorZ + doorWidth / 2 + 32],
    );
    addPart(
      catDoor,
      'door_frame_jamb_rear',
      'Zadní zárubeň dveří (Millennium Plus)',
      'door',
      jambGeo,
      mats.aluminumMat,
      [doorX, doorHeight / 2, doorZ - doorWidth / 2 - 32],
    );
    addPart(
      catDoor,
      'door_frame_header',
      'Horizontální příčník nad dveřmi (COR 70 / Millennium)',
      'door',
      new THREE.BoxGeometry(72, 65, depthMm - postSize * 2),
      mats.aluminumMat,
      [doorX, doorHeight + 32.5, depthMm / 2],
    );

    const doorFrameW = 80;
    addPart(
      catDoor,
      'door_leaf',
      'Dveřní křídlo otevíravé dovnitř (Millennium Plus)',
      'door',
      new THREE.BoxGeometry(64, doorHeight - 18, doorWidth - 16),
      mats.aluminumMat,
      [doorX, (doorHeight - 18) / 2 + 18, doorZ],
    );

    addPart(
      catGlass,
      'door_glass',
      'Bezpečnostní izolační sklo vchodových dveří',
      'glass',
      new THREE.BoxGeometry(24, doorHeight - doorFrameW * 2, doorWidth - doorFrameW * 2),
      mats.wallGlassMat,
      [doorX, doorHeight / 2, doorZ],
    );

    const lockHandleGeo = new THREE.CylinderGeometry(12, 12, 140, 16);
    lockHandleGeo.rotateX(Math.PI / 2);
    addPart(
      catHardware,
      'hw_cortizo_301052_handle',
      'Klika a 3/5bodový zámek Cortizo 301052',
      'hardware',
      lockHandleGeo,
      mats.stainlessMat,
      [doorX + 45, 1050, doorZ - doorWidth / 2 + 80],
    );

    for (const yHinge of [350, 1100, Math.min(1950, doorHeight - 150)]) {
      addPart(
        catHardware,
        `hw_hinge_hahn_${yHinge}`,
        `Zátěžový dveřní pant Dr. Hahn / WALA (v.${yHinge} mm)`,
        'hardware',
        new THREE.CylinderGeometry(15, 15, 90, 16),
        mats.stainlessMat,
        [doorX - 42, yHinge, doorZ + doorWidth / 2 - 40],
      );
    }

    // -------------------------------------------------------------
    // 4. BOČNÍ STĚNY SE ŠIKMÝM NAPOJENÍM POD KROKVE
    // -------------------------------------------------------------
    const deltaY = ridgeHeightMm - frontHeightMm;
    const roofPitchRad = Math.atan2(deltaY, depthMm);
    const rafterLength = Math.sqrt(depthMm * depthMm + deltaY * deltaY);

    const buildTrapezoidGlassGeo = (zStart: number, zEnd: number, yBottom: number, thickness: number) => {
      const yAtZ = (z: number) => frontHeightMm + ((depthMm - z) / depthMm) * deltaY - 45;
      const shape = new THREE.Shape();
      shape.moveTo(zStart, yBottom);
      shape.lineTo(zEnd, yBottom);
      shape.lineTo(zEnd, Math.max(yBottom + 40, yAtZ(zEnd)));
      shape.lineTo(zStart, Math.max(yBottom + 40, yAtZ(zStart)));
      shape.closePath();

      const extrude = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
      extrude.rotateY(-Math.PI / 2);
      extrude.translate(thickness / 2, 0, 0);
      return extrude;
    };

    const leftX = postSize / 2;
    const sideTransomLen = Math.sqrt((depthMm - postSize * 2) ** 2 + (deltaY * ((depthMm - postSize * 2) / depthMm)) ** 2);
    const sideTopMidY = (frontHeightMm + ridgeHeightMm) / 2 - 35;

    const sideTopBeamGeo = new THREE.BoxGeometry(frameDepth, 60, sideTransomLen);
    addPart(
      catFrame,
      'frame_side_top_left',
      'Šikmý horní boční profil levý (COR 70)',
      'frame',
      sideTopBeamGeo,
      mats.aluminumMat,
      [leftX, sideTopMidY, depthMm / 2],
      [roofPitchRad, 0, 0],
    );
    addPart(
      catFrame,
      'frame_side_top_right',
      'Šikmý horní boční profil pravý (COR 70)',
      'frame',
      sideTopBeamGeo,
      mats.aluminumMat,
      [doorX, sideTopMidY, depthMm / 2],
      [roofPitchRad, 0, 0],
    );

    addPart(
      catGlass,
      'glass_fixed_left',
      'Boční lichoběžníkové IZOS sklo levé (COR 70)',
      'glass',
      buildTrapezoidGlassGeo(postSize, depthMm - postSize, 40, 24),
      mats.wallGlassMat,
      [leftX, 0, 0],
    );
    addPart(
      catGlass,
      'glass_fixed_right_upper',
      'Pravý boční šikmý nadsvětlík nad dveřmi (COR 70)',
      'glass',
      buildTrapezoidGlassGeo(postSize, depthMm - postSize, doorHeight + 65, 24),
      mats.wallGlassMat,
      [doorX, 0, 0],
    );

    const rearSideLightDepth = Math.max(80, doorZ - doorWidth / 2 - 64 - postSize);
    if (rearSideLightDepth > 80) {
      addPart(
        catGlass,
        'glass_fixed_right_rear',
        'Pravé zadní boční fixní IZOS sklo vedle dveří',
        'glass',
        new THREE.BoxGeometry(24, doorHeight - 40, rearSideLightDepth),
        mats.wallGlassMat,
        [doorX, (doorHeight + 40) / 2, postSize + rearSideLightDepth / 2],
      );
    }

    const frontSideLightStart = doorZ + doorWidth / 2 + 64;
    const frontSideLightDepth = Math.max(80, depthMm - postSize - frontSideLightStart);
    if (frontSideLightDepth > 80) {
      addPart(
        catGlass,
        'glass_fixed_right_front',
        'Pravé přední boční fixní IZOS sklo vedle dveří',
        'glass',
        new THREE.BoxGeometry(24, doorHeight - 40, frontSideLightDepth),
        mats.wallGlassMat,
        [doorX, (doorHeight + 40) / 2, frontSideLightStart + frontSideLightDepth / 2],
      );
    }

    // -------------------------------------------------------------
    // 5. STŘEŠNÍ KONSTRUKCE & STŘEŠNÍ ZASKLENÍ IZOS (roofGlassMat)
    // -------------------------------------------------------------
    addPart(
      catRoof,
      'roof_ridge_beam',
      'Hřebenový nosník a pozednice u zdi (COR Roof)',
      'roof',
      new THREE.BoxGeometry(widthMm, 120, 90),
      mats.aluminumMat,
      [widthMm / 2, ridgeHeightMm - 60, postSize / 2],
    );

    addPart(
      catRoof,
      'roof_gutter',
      'Integrovaný nosný okapový žlab s čely (COR Roof 140)',
      'roof',
      new THREE.BoxGeometry(widthMm + 80, 130, 120),
      mats.gutterMat,
      [widthMm / 2, frontHeightMm - 10, depthMm + 15],
    );

    addPart(
      catRoof,
      'roof_downspout',
      'Hliníková svodová roura okapu Ø80 mm',
      'roof',
      new THREE.CylinderGeometry(40, 40, frontHeightMm, 24),
      mats.gutterMat,
      [widthMm + 20, frontHeightMm / 2, depthMm + 20],
    );

    const rafterGeo = new THREE.BoxGeometry(50, 120, rafterLength);
    const pressurePlateGeo = new THREE.BoxGeometry(50, 15, rafterLength);
    const roofGlassGeo = new THREE.BoxGeometry(widthMm / rafterCount - 54, 28, rafterLength - 60);
    const roofSpecName = resolveIzosGlassSpec(params.roofGlassTint, params.glassType, 'roof').shortName;

    for (let r = 0; r < rafterCount; r++) {
      const rx = (widthMm / (rafterCount - 1)) * r;
      const clampedRx = Math.max(25, Math.min(widthMm - 25, rx));
      const midY = (frontHeightMm + ridgeHeightMm) / 2;
      const midZ = depthMm / 2;

      addPart(
        catRoof,
        `roof_rafter_${r + 1}`,
        `Střešní krokev 50×120 mm #${r + 1} (COR Roof)`,
        'roof',
        rafterGeo,
        mats.aluminumMat,
        [clampedRx, midY, midZ],
        [roofPitchRad, 0, 0],
      );

      addPart(
        catRoof,
        `roof_pressure_plate_${r + 1}`,
        `Přítlačná lišta s EPDM těsněním a šrouby #${r + 1}`,
        'roof',
        pressurePlateGeo,
        mats.gutterMat,
        [clampedRx, midY + 68, midZ],
        [roofPitchRad, 0, 0],
      );

      if (r < rafterCount - 1) {
        const nextRx = (widthMm / (rafterCount - 1)) * (r + 1);
        const glassCenterX = (clampedRx + nextRx) / 2;

        addPart(
          catGlass,
          `glass_roof_bay_${r + 1}`,
          `Střešní bezpečnostní sklo ${roofSpecName} pole #${r + 1}`,
          'glass',
          roofGlassGeo,
          mats.roofGlassMat,
          [glassCenterX, midY + 46, midZ],
          [roofPitchRad, 0, 0],
        );

        addPart(
          catGasket,
          `gasket_roof_tape_${r + 1}`,
          `Butylová a EPDM střešní těsnící páska pole #${r + 1}`,
          'gasket',
          new THREE.BoxGeometry(widthMm / rafterCount - 50, 4, rafterLength - 50),
          mats.epdmMat,
          [glassCenterX, midY + 30, midZ],
          [roofPitchRad, 0, 0],
        );
      }
    }

    if (rafterCount >= 3) {
      const ventX = (widthMm / (rafterCount - 1)) * 1.5;
      const ventGeo = new THREE.BoxGeometry(widthMm / rafterCount - 65, 35, 900);
      const ventBaseY = (frontHeightMm + ridgeHeightMm) / 2 + 55;
      const ventBaseZ = depthMm * 0.45;
      const ventMesh = addPart(
        catRoof,
        'roof_skylight_vent',
        'Střešní světlíkové větrací okno s nůžkami Hautau FL 190',
        'roof',
        ventGeo,
        mats.aluminumMat,
        [ventX, ventBaseY, ventBaseZ],
        [roofPitchRad, 0, 0],
      );
      this.skylightVentPivot = {
        mesh: ventMesh,
        basePitchRad: roofPitchRad,
        baseY: ventBaseY,
        baseZ: ventBaseZ,
      };
    }

    const screenMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#475569'),
      roughness: 0.88,
      metalness: 0.05,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    });
    addPart(
      catHardware,
      'hw_zip_screen_cassette_front',
      'Motorizovaný ZIP box přední screenové rolety (Somfy io)',
      'hardware',
      new THREE.BoxGeometry(widthMm - postSize * 2, 95, 85),
      mats.aluminumMat,
      [widthMm / 2, frontHeightMm - 55, depthMm + 45],
    );
    const screenMaxH = Math.max(400, frontHeightMm - 105);
    const frontScreenMesh = new THREE.Mesh(
      new THREE.BoxGeometry(widthMm - postSize * 2 - 20, screenMaxH, 6),
      screenMat,
    );
    const frontScreenTopY = frontHeightMm - 100;
    const initScreenScale = Math.max(0.02, this.screenCurrentRatio);
    frontScreenMesh.position.set(widthMm / 2, frontScreenTopY - (screenMaxH * initScreenScale) / 2, depthMm + 48);
    frontScreenMesh.scale.set(1, initScreenScale, 1);
    frontScreenMesh.visible = this.screenCurrentRatio > 0.01;
    frontScreenMesh.userData = { id: 'hw_zip_screen_fabric_front', name: 'ZIP screenová roleta přední (stínění)', category: 'hardware' };
    catHardware.add(frontScreenMesh);
    this.meshObjects.set('hw_zip_screen_fabric_front', frontScreenMesh);
    this.originalMaterials.set('hw_zip_screen_fabric_front', screenMat);
    this.screenBlindPanels.push({ mesh: frontScreenMesh, maxDropH: screenMaxH, topY: frontScreenTopY });

    const ledGeo = new THREE.BoxGeometry(16, 10, rafterLength - 140);
    for (let r = 0; r < rafterCount; r++) {
      const rx = Math.max(25, Math.min(widthMm - 25, (widthMm / (rafterCount - 1)) * r));
      const midY = (frontHeightMm + ridgeHeightMm) / 2 - 64;
      const midZ = depthMm / 2;
      const ledMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#fef3c7'),
        emissive: new THREE.Color('#fbbf24'),
        emissiveIntensity: this.ledCurrentIntensity * 2.2,
        roughness: 0.25,
        metalness: 0.1,
      });
      this.ledStripMaterials.push(ledMat);
      const ledMesh = new THREE.Mesh(ledGeo, ledMat);
      ledMesh.position.set(rx, midY, midZ);
      ledMesh.rotation.set(roofPitchRad, 0, 0);
      ledMesh.userData = { id: `hw_rafter_led_${r + 1}`, name: `LED pásek 3000K v krokvi #${r + 1}`, category: 'hardware' };
      catHardware.add(ledMesh);
      this.meshObjects.set(`hw_rafter_led_${r + 1}`, ledMesh);
      this.originalMaterials.set(`hw_rafter_led_${r + 1}`, ledMat);
    }

    for (const frac of [0.3, 0.7]) {
      const pLight = new THREE.PointLight('#fde68a', this.ledCurrentIntensity * 1.8, Math.max(widthMm, depthMm) * 1.6, 1.2);
      pLight.position.set(widthMm * frac, (frontHeightMm + ridgeHeightMm) / 2 - 180, depthMm * 0.5);
      pLight.castShadow = false;
      catHardware.add(pLight);
      this.interiorLedLights.push(pLight);
    }

    // -------------------------------------------------------------
    // 6. SPOJOVNÍKY & PŘÍSLUŠENSTVÍ
    // -------------------------------------------------------------
    for (let c = 0; c < 4; c++) {
      addPart(
        catHardware,
        `hw_corner_cleat_${c + 1}`,
        `Lisovací rohovník COR 70 komory #${c + 1}`,
        'hardware',
        new THREE.BoxGeometry(36, 36, 36),
        mats.stainlessMat,
        [c % 2 === 0 ? 40 : widthMm - 40, c < 2 ? 60 : frontHeightMm - 60, depthMm - 40],
      );
    }

    for (let d = 0; d < 4; d++) {
      addPart(
        catHardware,
        `hw_drain_cap_${d + 1}`,
        `Plastová krytka odvodňovací drážky #${d + 1}`,
        'hardware',
        new THREE.BoxGeometry(35, 12, 10),
        mats.aluminumMat,
        [widthMm * 0.2 + d * (widthMm * 0.2), 35, depthMm - 10],
      );
    }

    // -------------------------------------------------------------
    // 7. ATYPICKÉ PŮDORYSY: L-TVAR & ZKOSENÝ NÁROŽNÍ MODUL
    // -------------------------------------------------------------
    if (footprintShape === 'l-shape') {
      const wingW = safeWingW;
      const wingD = safeWingD;
      const wingEaveH = Math.max(frontHeightMm, ridgeHeightMm - (wingD / depthMm) * deltaY);
      const wingMidY = (wingEaveH + ridgeHeightMm) / 2;
      const wingRafterLen = Math.sqrt(wingD * wingD + (ridgeHeightMm - wingEaveH) ** 2);
      const wingPitch = Math.atan2(ridgeHeightMm - wingEaveH, wingD);

      addPart(
        catFrame,
        'frame_post_wing_front_right',
        'L-křídlo přední pravý rohový sloupek (COR 70)',
        'frame',
        new THREE.BoxGeometry(postSize, wingEaveH, postSize),
        mats.aluminumMat,
        [widthMm + wingW - postSize / 2, wingEaveH / 2, wingD - postSize / 2],
      );
      addPart(
        catFrame,
        'frame_post_wing_rear_right',
        'L-křídlo zadní stěnový sloupek (COR 70)',
        'frame',
        rearPostGeo,
        mats.aluminumMat,
        [widthMm + wingW - postSize / 2, ridgeHeightMm / 2, postSize / 2],
      );
      addPart(
        catFrame,
        'frame_base_sill_wing_front',
        'L-křídlo spodní soklový profil (COR 70)',
        'frame',
        new THREE.BoxGeometry(wingW, 40, frameDepth),
        mats.aluminumMat,
        [widthMm + wingW / 2, 20, wingD - postSize / 2],
      );
      addPart(
        catFrame,
        'frame_header_wing_front',
        'L-křídlo horní nadpraží (COR 70)',
        'frame',
        new THREE.BoxGeometry(wingW, 70, frameDepth),
        mats.aluminumMat,
        [widthMm + wingW / 2, wingEaveH - 35, wingD - postSize / 2],
      );
      addPart(
        catGlass,
        'glass_wing_front_fixed',
        'L-křídlo přední fixní IZOS sklo',
        'glass',
        new THREE.BoxGeometry(Math.max(200, wingW - postSize * 2), wingEaveH - 110, 24),
        mats.wallGlassMat,
        [widthMm + wingW / 2, wingEaveH / 2, wingD - postSize / 2],
      );
      addPart(
        catFrame,
        'frame_base_sill_wing_side',
        'L-křídlo boční soklový profil (COR 70)',
        'frame',
        new THREE.BoxGeometry(frameDepth, 40, wingD - postSize),
        mats.aluminumMat,
        [widthMm + wingW - postSize / 2, 20, wingD / 2],
      );
      addPart(
        catGlass,
        'glass_wing_side_right',
        'L-křídlo boční lichoběžníkové IZOS sklo',
        'glass',
        buildTrapezoidGlassGeo(postSize, wingD - postSize, 40, 24),
        mats.wallGlassMat,
        [widthMm + wingW - postSize / 2, 0, 0],
      );
      addPart(
        catRoof,
        'roof_ridge_wing',
        'L-křídlo hřebenová pozednice (COR Roof)',
        'roof',
        new THREE.BoxGeometry(wingW, 120, 90),
        mats.aluminumMat,
        [widthMm + wingW / 2, ridgeHeightMm - 60, postSize / 2],
      );
      addPart(
        catRoof,
        'roof_gutter_wing',
        'L-křídlo přední okapový žlab (COR Roof)',
        'roof',
        new THREE.BoxGeometry(wingW + 60, 120, 110),
        mats.gutterMat,
        [widthMm + wingW / 2, wingEaveH - 10, wingD + 10],
      );

      const wingRafterCount = Math.max(2, Math.round((wingW / widthMm) * rafterCount) + 1);
      const wingRafterGeo = new THREE.BoxGeometry(50, 120, wingRafterLen);
      const wingGlassGeo = new THREE.BoxGeometry(Math.max(150, wingW / wingRafterCount - 54), 28, wingRafterLen - 60);
      for (let wr = 0; wr < wingRafterCount; wr++) {
        const wx = widthMm + (wingW / Math.max(1, wingRafterCount - 1)) * wr;
        addPart(
          catRoof,
          `roof_rafter_wing_${wr + 1}`,
          `L-křídlo krokev 50×120 #${wr + 1} (COR Roof)`,
          'roof',
          wingRafterGeo,
          mats.aluminumMat,
          [wx, wingMidY, wingD / 2],
          [wingPitch, 0, 0],
        );
        if (wr < wingRafterCount - 1) {
          const nextWx = widthMm + (wingW / Math.max(1, wingRafterCount - 1)) * (wr + 1);
          addPart(
            catGlass,
            `glass_roof_wing_${wr + 1}`,
            `L-křídlo střešní ${roofSpecName} pole #${wr + 1}`,
            'glass',
            wingGlassGeo,
            mats.roofGlassMat,
            [(wx + nextWx) / 2, wingMidY + 46, wingD / 2],
            [wingPitch, 0, 0],
          );
        }
      }
    } else if (footprintShape === 'angled') {
      const cw = safeChamferW;
      const cd = safeChamferD;
      const chamferLen = Math.sqrt(cw * cw + cd * cd);
      const chamferYaw = Math.atan2(cd, cw);
      const midChamferX = widthMm - cw / 2;
      const midChamferZ = depthMm - cd / 2;
      const chamferRearH = frontHeightMm + (cd / depthMm) * deltaY;
      const chamferMidH = (frontHeightMm + chamferRearH) / 2;

      addPart(
        catFrame,
        'frame_post_chamfer_front',
        'Zkosený nárožní sloupek přední (COR 70)',
        'frame',
        new THREE.BoxGeometry(postSize, frontHeightMm, postSize),
        mats.aluminumMat,
        [widthMm - cw, frontHeightMm / 2, depthMm - postSize / 2],
        [0, chamferYaw / 2, 0],
      );
      addPart(
        catFrame,
        'frame_post_chamfer_side',
        'Zkosený nárožní sloupek boční (COR 70)',
        'frame',
        new THREE.BoxGeometry(postSize, chamferRearH, postSize),
        mats.aluminumMat,
        [widthMm - postSize / 2, chamferRearH / 2, depthMm - cd],
        [0, chamferYaw / 2, 0],
      );
      addPart(
        catFrame,
        'frame_sill_chamfer',
        'Diagonální zkosený sokl nároží (COR 70)',
        'frame',
        new THREE.BoxGeometry(chamferLen, 40, frameDepth),
        mats.aluminumMat,
        [midChamferX, 20, midChamferZ],
        [0, chamferYaw, 0],
      );
      addPart(
        catFrame,
        'frame_header_chamfer',
        'Diagonální zkosené nadpraží nároží (COR 70)',
        'frame',
        new THREE.BoxGeometry(chamferLen, 70, frameDepth),
        mats.aluminumMat,
        [midChamferX, chamferMidH - 35, midChamferZ],
        [0, chamferYaw, 0],
      );
      addPart(
        catGlass,
        'glass_chamfer_corner',
        'Zkosené rohové izolační IZOS sklo',
        'glass',
        new THREE.BoxGeometry(Math.max(150, chamferLen - 60), chamferMidH - 110, 24),
        mats.wallGlassMat,
        [midChamferX, chamferMidH / 2, midChamferZ],
        [0, chamferYaw, 0],
      );
      addPart(
        catRoof,
        'roof_hip_chamfer_rafter',
        'Nárožní okapová krokev zkosení (COR Roof)',
        'roof',
        new THREE.BoxGeometry(chamferLen + 40, 120, 70),
        mats.gutterMat,
        [midChamferX + 10, chamferMidH + 10, midChamferZ + 10],
        [roofPitchRad * 0.65, chamferYaw, 0],
      );
    }

    // Rebuild colorful architectural house facade, natural terrace & lawn context
    this.rebuildHouseContext(params);

    // Re-apply display style, inspection maps & section plane
    this.setDisplayStyle(this.displayStyle);
    this.refreshCenterOfMassAndJoints();
    if (this.sectionAnalysisState.enabled) {
      this.setSectionAnalysis(this.sectionAnalysisState);
    }

    // Update Dimensions overlay
    this.updateDimensionLines();

    // Non-destructively replay active parametric CSG features (Extrude/Revolve Join/Cut)
    this.onAfterRebuildCallback?.();
  }

  private rebuildHouseContext(params: WinterGardenParams): void {
    // Cleanly dispose previous house meshes and remove any CSS2DObject labels
    const toDispose: THREE.Object3D[] = [...this.houseContextGroup.children];
    const preserveTextures = this.getPreservedTextures();
    for (const child of toDispose) {
      this.houseContextGroup.remove(child);
      child.traverse((node) => {
        if (node instanceof CSS2DObject && node.element.parentElement) {
          node.element.parentElement.removeChild(node.element);
        }
      });
      disposeObject3D(child, { preserveTextures });
    }

    this.houseContextGroup.visible = Boolean(params.houseContext);
    if (!params.houseContext) return;

    const theme = resolveViewportThemeSpec(params.viewportTheme ?? this.activeViewportTheme);
    const { widthMm, depthMm, ridgeHeightMm } = params;
    const totalW = widthMm + (params.footprintShape === 'l-shape' ? params.wingWidthMm ?? 2200 : 0);
    const eticsMm = Math.max(0, Math.min(250, params.eticsThicknessMm ?? 160));
    const showJoint = params.showJointDetail !== false;
    const houseEaveH = Math.max(ridgeHeightMm + 180, params.houseEaveHeightMm ?? ridgeHeightMm + 580);
    const clearanceMm = Math.round(houseEaveH - ridgeHeightMm);

    const stuccoBump = this.createStuccoBumpTexture();
    const plasterMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f4f1ea'),
      bumpMap: stuccoBump,
      bumpScale: 0.45,
      roughness: 0.88,
      metalness: 0.02,
    });
    const masonryCoreMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#c86d51'),
      roughness: 0.9,
      metalness: 0.02,
    });
    const eticsMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f2e8a6'),
      roughness: 0.94,
      metalness: 0.0,
    });
    const interiorSlabMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#9aa3ad'),
      roughness: 0.82,
      metalness: 0.06,
    });
    const plinthMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(theme.facadePlinthHex),
      roughness: 0.84,
      metalness: 0.08,
    });
    const terraceTex = this.createTerracePlankTexture(theme.terraceWoodHex || '#c9b396');
    const terraceTileMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      map: terraceTex,
      roughness: 0.72,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const lawnTex = this.createGardenLawnTexture(theme.lawnHex);
    const lawnMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      map: lawnTex,
      roughness: 0.94,
      metalness: 0.0,
    });
    const roofTileMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#343942'),
      roughness: 0.62,
      metalness: 0.22,
    });
    const soffitWoodMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#b5835a'),
      roughness: 0.74,
      metalness: 0.04,
    });
    const gutterMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#272c35'),
      roughness: 0.35,
      metalness: 0.72,
    });
    const interiorGlowMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#9ad1f5'),
      emissive: new THREE.Color('#f59e0b'),
      emissiveIntensity: this.activeViewportTheme === 'dark-slate' ? 0.52 : 0.16,
      roughness: 0.12,
      metalness: 0.25,
      reflectivity: 0.9,
      clearcoat: 0.8,
    });
    const windowFrameMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#374151'),
      roughness: 0.45,
      metalness: 0.35,
    });

    const houseWidth = totalW + 3200;
    const houseCenterX = totalW / 2;
    const wallHeight = Math.max(houseEaveH + 650, ridgeHeightMm + 1650);
    const masonryThick = 300;
    const plasterThick = 24;

    const tagHouseMesh = (m: THREE.Mesh, label: string) => {
      m.userData = { id: label, name: label, category: 'house-wall' };
      this.houseContextGroup.add(m);
    };

    // 1. Vícevrstvá obvodová stěna domu s řezovou hranou (zdivo -> ETICS izolace -> štuková omítka)
    const coreMesh = new THREE.Mesh(
      new THREE.BoxGeometry(houseWidth, wallHeight, masonryThick),
      masonryCoreMat,
    );
    coreMesh.position.set(houseCenterX, wallHeight / 2, -(eticsMm + plasterThick + masonryThick / 2));
    coreMesh.receiveShadow = true;
    coreMesh.castShadow = true;
    tagHouseMesh(coreMesh, 'house_masonry_core');

    if (eticsMm > 0) {
      const eticsMesh = new THREE.Mesh(
        new THREE.BoxGeometry(houseWidth + 4, wallHeight, eticsMm),
        eticsMat,
      );
      eticsMesh.position.set(houseCenterX, wallHeight / 2, -(plasterThick + eticsMm / 2));
      eticsMesh.receiveShadow = true;
      tagHouseMesh(eticsMesh, 'house_etics_insulation');
    }

    const plasterMesh = new THREE.Mesh(
      new THREE.BoxGeometry(houseWidth, wallHeight, plasterThick),
      plasterMat,
    );
    plasterMesh.position.set(houseCenterX, wallHeight / 2, -plasterThick / 2);
    plasterMesh.receiveShadow = true;
    plasterMesh.castShadow = true;
    tagHouseMesh(plasterMesh, 'house_facade_plaster');

    // Vnitřní železobetonová podlahová deska domu za stěnou
    const intSlab = new THREE.Mesh(
      new THREE.BoxGeometry(houseWidth, 220, 1400),
      interiorSlabMat,
    );
    intSlab.position.set(houseCenterX, -110, -(eticsMm + plasterThick + masonryThick + 680));
    intSlab.receiveShadow = true;
    tagHouseMesh(intSlab, 'house_interior_slab');

    // 2. Přírodní kamenný sokl fasády
    const totalWallThick = masonryThick + eticsMm + plasterThick;
    const plinthMesh = new THREE.Mesh(
      new THREE.BoxGeometry(houseWidth + 40, 320, totalWallThick + 26),
      plinthMat,
    );
    plinthMesh.position.set(houseCenterX, 160, -totalWallThick / 2 + 6);
    plinthMesh.receiveShadow = true;
    tagHouseMesh(plinthMesh, 'house_plinth');

    // 3. Šikmý přesah střechy domu s dřevěným podbitím, antracitovou krytinou a okapem
    const overhangDepth = 960;
    const soffitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(houseWidth + 360, 48, overhangDepth),
      soffitWoodMat,
    );
    soffitMesh.position.set(houseCenterX, houseEaveH, overhangDepth / 2 - 260);
    soffitMesh.castShadow = true;
    soffitMesh.receiveShadow = true;
    tagHouseMesh(soffitMesh, 'house_roof_soffit');

    const tileSlope = new THREE.Mesh(
      new THREE.BoxGeometry(houseWidth + 420, 130, overhangDepth + 460),
      roofTileMat,
    );
    tileSlope.position.set(houseCenterX, houseEaveH + 215, overhangDepth / 2 - 440);
    tileSlope.rotation.x = 0.28;
    tileSlope.castShadow = true;
    tagHouseMesh(tileSlope, 'house_roof_tiles');

    const houseGutter = new THREE.Mesh(
      new THREE.CylinderGeometry(72, 72, houseWidth + 420, 16),
      gutterMat,
    );
    houseGutter.rotation.z = Math.PI / 2;
    houseGutter.position.set(houseCenterX, houseEaveH + 20, overhangDepth - 245);
    tagHouseMesh(houseGutter, 'house_roof_gutter');

    // Plovoucí CSS2D štítek převýšení pozednice → podbití střechy domu
    const clearanceEl = document.createElement('div');
    clearanceEl.className =
      'pointer-events-none rounded border border-[#0098ff]/70 bg-[#111827]/92 px-2 py-0.5 font-mono text-[10px] font-bold text-[#e2e8f0] shadow-md whitespace-nowrap';
    clearanceEl.textContent = `Převýšení pozednice → podbití střechy domu: ${clearanceMm} mm`;
    const clearanceLabel = new CSS2DObject(clearanceEl);
    clearanceLabel.position.set(totalW + 220, ridgeHeightMm + clearanceMm / 2, 180);
    this.houseContextGroup.add(clearanceLabel);

    // 4. Detail připojovací spáry ČSN 74 6077 (tříúrovňové těsnění pozednice & prahu)
    if (showJoint) {
      const purenitMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#d99b26'),
        roughness: 0.65,
        metalness: 0.05,
      });
      const epdmTapeMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#22262e'),
        roughness: 0.92,
        metalness: 0.0,
      });
      const midFoamMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#ffe066'),
        roughness: 0.95,
        metalness: 0.0,
      });
      const vaporFoilMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#e63946'),
        roughness: 0.45,
        metalness: 0.1,
      });
      const flashingBlueMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#4a90e2'),
        roughness: 0.3,
        metalness: 0.65,
      });

      const jointLen = widthMm + 80;
      const jointZ = 8;

      // Vnější komprimační EPDM páska + hliníková okapnice + silikonový tmel
      const outerEpdm = new THREE.Mesh(
        new THREE.BoxGeometry(jointLen, 26, 22),
        epdmTapeMat,
      );
      outerEpdm.position.set(widthMm / 2, ridgeHeightMm + 16, jointZ + 22);
      tagHouseMesh(outerEpdm, 'joint_csn746077_epdm_tape');

      const flashing = new THREE.Mesh(
        new THREE.BoxGeometry(jointLen + 40, 14, 115),
        flashingBlueMat,
      );
      flashing.position.set(widthMm / 2, ridgeHeightMm + 48, jointZ + 52);
      flashing.rotation.x = 0.22;
      tagHouseMesh(flashing, 'joint_csn746077_flashing_silicone');

      // Střední tepelněizolační výplň (PU / minerální)
      const midInsul = new THREE.Mesh(
        new THREE.BoxGeometry(jointLen, 34, 42),
        midFoamMat,
      );
      midInsul.position.set(widthMm / 2, ridgeHeightMm - 6, jointZ - 4);
      tagHouseMesh(midInsul, 'joint_csn746077_middle_insulation');

      // Vnitřní parotěsná fólie
      const vaporFoil = new THREE.Mesh(
        new THREE.BoxGeometry(jointLen, 16, 28),
        vaporFoilMat,
      );
      vaporFoil.position.set(widthMm / 2, ridgeHeightMm - 42, jointZ - 2);
      tagHouseMesh(vaporFoil, 'joint_csn746077_vapor_foil');

      // Purenit / PA6.6 termické distanční hranoly pod pozednicí i pod prahem
      const purenitCount = Math.max(4, Math.floor(widthMm / 950));
      for (let i = 0; i <= purenitCount; i++) {
        const px = 120 + ((widthMm - 240) / purenitCount) * i;
        const topBlock = new THREE.Mesh(
          new THREE.BoxGeometry(110, 46, Math.max(60, eticsMm * 0.6)),
          purenitMat,
        );
        topBlock.position.set(px, ridgeHeightMm - 8, -Math.max(24, eticsMm * 0.25));
        tagHouseMesh(topBlock, `joint_csn746077_purenit_top_${i}`);

        const sillBlock = new THREE.Mesh(
          new THREE.BoxGeometry(140, 32, 85),
          purenitMat,
        );
        sillBlock.position.set(px, -12, depthMm - 40);
        tagHouseMesh(sillBlock, `joint_csn746077_purenit_sill_${i}`);
      }
    }

    // 5. Francouzské HS dveře do obývacího pokoje + horní okno
    const patioW = Math.min(2600, widthMm * 0.52);
    const patioFrame = new THREE.Mesh(
      new THREE.BoxGeometry(patioW + 90, 2210, 30),
      windowFrameMat,
    );
    patioFrame.position.set(widthMm / 2, 1105, -8);
    tagHouseMesh(patioFrame, 'house_patio_frame');

    const patioOpening = new THREE.Mesh(
      new THREE.BoxGeometry(patioW, 2130, 36),
      interiorGlowMat,
    );
    patioOpening.position.set(widthMm / 2, 1085, -2);
    tagHouseMesh(patioOpening, 'house_patio_glass');

    if (houseEaveH > ridgeHeightMm + 480) {
      const upperWindowFrame = new THREE.Mesh(
        new THREE.BoxGeometry(1680, 920, 30),
        windowFrameMat,
      );
      upperWindowFrame.position.set(widthMm / 2, ridgeHeightMm + 640, -8);
      tagHouseMesh(upperWindowFrame, 'house_upper_window_frame');

      const upperWindow = new THREE.Mesh(
        new THREE.BoxGeometry(1600, 840, 36),
        interiorGlowMat,
      );
      upperWindow.position.set(widthMm / 2, ridgeHeightMm + 640, -2);
      tagHouseMesh(upperWindow, 'house_upper_window');
    }

    // 6. Venkovní kamenná / dřevěná terasa pod zimní zahradou
    const terraceW = totalW + 2400;
    const terraceD = depthMm + 1800;
    const terraceSlab = new THREE.Mesh(
      new THREE.BoxGeometry(terraceW, 80, terraceD),
      terraceTileMat,
    );
    terraceSlab.position.set(totalW / 2, -44, terraceD / 2 - 200);
    terraceSlab.receiveShadow = true;
    tagHouseMesh(terraceSlab, 'house_terrace');

    // 7. Okolní zahradní trávník kolem terasy
    const lawnDisc = new THREE.Mesh(new THREE.CircleGeometry(15000, 64), lawnMat);
    lawnDisc.rotation.x = -Math.PI / 2;
    lawnDisc.position.set(totalW / 2, -68, depthMm / 2);
    lawnDisc.receiveShadow = true;
    this.houseContextGroup.add(lawnDisc);
  }

  public raycastContextTarget(
    clientX: number,
    clientY: number,
  ): {
    readonly targetType:
      | 'izo-glass-wall'
      | 'izo-glass-roof'
      | 'cortizo-profile'
      | 'house-wall'
      | 'empty-space';
    readonly partId: string | null;
  } {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return { targetType: 'empty-space', partId: null };
    }
    this.mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.mouse, this.activeCamera);

    const targets: THREE.Object3D[] = [this.rootModelGroup];
    if (this.houseContextGroup.visible) {
      targets.push(this.houseContextGroup);
    }
    const hits = this.raycaster.intersectObjects(targets, true);
    for (const hit of hits) {
      const obj = hit.object;
      if (!(obj instanceof THREE.Mesh) || !obj.visible) continue;
      const category = String(obj.userData?.category ?? '');
      const id = typeof obj.userData?.id === 'string' ? obj.userData.id : null;
      if (category === 'glass' || (id && id.startsWith('glass_'))) {
        const isRoof = Boolean(id && id.includes('roof'));
        return {
          targetType: isRoof ? 'izo-glass-roof' : 'izo-glass-wall',
          partId: id,
        };
      }
      if (
        category === 'frame' ||
        category === 'roof' ||
        category === 'sash' ||
        category === 'door' ||
        category === 'hardware' ||
        category === 'gasket'
      ) {
        return { targetType: 'cortizo-profile', partId: id };
      }
      if (category === 'house-wall' || (id && (id.startsWith('house_') || id.startsWith('joint_')))) {
        return { targetType: 'house-wall', partId: id };
      }
    }
    return { targetType: 'empty-space', partId: null };
  }

  public isolateTarget(target: string): void {
    const isCategory = target.startsWith('category:');
    const catKey = isCategory ? target.slice('category:'.length) : null;

    this.meshObjects.forEach((mesh, id) => {
      if (isCategory) {
        mesh.visible = mesh.userData?.category === catKey;
      } else {
        mesh.visible = id === target;
      }
    });
    this.requestRender(3);
  }

  public unisolateAll(): void {
    this.meshObjects.forEach((mesh) => {
      mesh.visible = true;
    });
    this.requestRender(3);
  }

  public captureViewportDataUrl(): string | null {
    try {
      this.renderer.render(this.scene, this.activeCamera);
      return this.renderer.domElement.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  public getExportableModelGroup(): THREE.Group {
    return this.rootModelGroup;
  }

  public setInteractiveKinematics(kin: {
    readonly houseContext?: boolean;
    readonly sliderOpenRatio?: number;
    readonly ventOpenRatio?: number;
    readonly screenBlindRatio?: number;
    readonly ledLightsOn?: boolean;
  }): void {
    if (kin.houseContext !== undefined && Boolean(this.currentParams.houseContext) !== kin.houseContext) {
      this.currentParams = { ...this.currentParams, houseContext: kin.houseContext };
      this.rebuildHouseContext(this.currentParams);
    }
    if (kin.sliderOpenRatio !== undefined) {
      this.sliderTargetRatio = Math.max(0, Math.min(1, kin.sliderOpenRatio));
      this.currentParams = { ...this.currentParams, sliderOpenRatio: this.sliderTargetRatio };
    }
    if (kin.ventOpenRatio !== undefined) {
      this.ventTargetRatio = Math.max(0, Math.min(1, kin.ventOpenRatio));
      this.currentParams = { ...this.currentParams, ventOpenRatio: this.ventTargetRatio };
    }
    if (kin.screenBlindRatio !== undefined) {
      this.screenTargetRatio = Math.max(0, Math.min(1, kin.screenBlindRatio));
      this.currentParams = { ...this.currentParams, screenBlindRatio: this.screenTargetRatio };
    }
    if (kin.ledLightsOn !== undefined) {
      this.ledTargetIntensity = kin.ledLightsOn ? 1 : 0;
      this.currentParams = { ...this.currentParams, ledLightsOn: kin.ledLightsOn };
    }
  }

  private updateDimensionLines(): void {
    while (this.dimensionsGroup.children.length > 0) {
      const child = this.dimensionsGroup.children[0]!;
      this.dimensionsGroup.remove(child);
      if (child instanceof THREE.Mesh || child instanceof THREE.Line) {
        child.geometry.dispose();
      }
    }
    this.dimensionHandles.length = 0;

    if (!this.currentParams.showDimensions) return;

    const { widthMm, depthMm, frontHeightMm, ridgeHeightMm } = this.currentParams;
    const shape = this.currentParams.footprintShape ?? 'rectangle';
    const dimMat = new THREE.LineBasicMaterial({ color: '#0098ff', linewidth: 2 });

    const createDim = (p1: [number, number, number], p2: [number, number, number]) => {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(...p1),
        new THREE.Vector3(...p2),
      ]);
      this.dimensionsGroup.add(new THREE.Line(geo, dimMat));
    };

    const addHandle = (
      key: 'widthMm' | 'depthMm' | 'ridgeHeightMm' | 'wingWidthMm' | 'chamferWidthMm',
      label: string,
      pos: [number, number, number],
    ) => {
      const geo = new THREE.OctahedronGeometry(95, 0);
      const mat = new THREE.MeshStandardMaterial({
        color: '#0098ff',
        emissive: '#004e84',
        emissiveIntensity: 0.45,
        metalness: 0.2,
        roughness: 0.25,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.userData = { isDimHandle: true, key, label };
      this.dimensionsGroup.add(mesh);
      this.dimensionHandles.push(mesh);
    };

    createDim([0, -50, depthMm + 180], [widthMm, -50, depthMm + 180]);
    addHandle('widthMm', 'Šířka (W)', [widthMm + 60, frontHeightMm * 0.45, depthMm]);

    createDim([-180, -50, 0], [-180, -50, depthMm]);
    addHandle('depthMm', 'Hloubka (D)', [widthMm * 0.5, 130, depthMm + 180]);

    createDim([widthMm + 200, 0, depthMm], [widthMm + 200, frontHeightMm, depthMm]);
    createDim([-200, 0, 0], [-200, ridgeHeightMm, 0]);
    addHandle('ridgeHeightMm', 'Výška hřebene (H2)', [widthMm * 0.5, ridgeHeightMm + 110, 60]);

    if (shape === 'l-shape') {
      const wingW = this.currentParams.wingWidthMm ?? 2200;
      const wingD = this.currentParams.wingDepthMm ?? 1800;
      createDim([widthMm, -50, wingD + 160], [widthMm + wingW, -50, wingD + 160]);
      addHandle('wingWidthMm', 'Šířka L-křídla', [widthMm + wingW + 70, frontHeightMm * 0.45, wingD * 0.5]);
    } else if (shape === 'angled') {
      const cw = this.currentParams.chamferWidthMm ?? 1100;
      addHandle('chamferWidthMm', 'Zkosení nároží', [widthMm - cw, 130, depthMm + 70]);
    }
  }

  /**
   * Sets Display Style: Shaded with Visible Edges Only / Shaded with Hidden Edges / Shaded / Wireframe
   */
  public setDisplayStyle(style: DisplayStyle): void {
    this.displayStyle = style;

    const showEdges = style === 'shaded-edges' || style === 'hidden-line';
    const wireframe = style === 'wireframe';
    const hiddenXray = style === 'hidden-line';

    for (const line of this.edgeObjects) {
      line.visible = showEdges;
      if (line instanceof LineSegments2) {
        line.material.depthTest = !hiddenXray;
        line.material.opacity = hiddenXray ? 0.55 : 0.72;
        line.material.transparent = true;
      } else {
        const lMat = line.material as THREE.LineBasicMaterial;
        if (lMat) {
          lMat.depthTest = !hiddenXray;
          lMat.opacity = hiddenXray ? 0.55 : 0.72;
          lMat.transparent = true;
        }
      }
    }

    for (const [id, mesh] of this.meshObjects.entries()) {
      const orig = this.originalMaterials.get(id);
      if (!orig) continue;

      if (hiddenXray) {
        const origColor =
          orig instanceof THREE.MeshStandardMaterial ? orig.color.clone() : new THREE.Color('#64748b');
        mesh.material = new THREE.MeshStandardMaterial({
          color: origColor,
          roughness: 0.45,
          metalness: 0.15,
          transparent: true,
          opacity: 0.24,
          depthWrite: false,
          clippingPlanes: this.sectionAnalysisState.enabled ? [this.sectionPlane] : [],
        });
      } else if (id === this.selectedPartId) {
        mesh.material = this.highlightMaterial;
      } else {
        mesh.material = orig;
      }

      if (mesh.material instanceof THREE.Material && 'wireframe' in mesh.material) {
        (mesh.material as THREE.MeshStandardMaterial).wireframe = wireframe;
      }
    }

    if (!hiddenXray) {
      if (this.componentColorCycling) {
        this.applyMaterialOverlays();
      } else if (this.simulationHeatmapMode !== 'none' || this.interferenceEnabled) {
        this.applyMaterialOverlays();
      } else if (this.sectionAnalysisState.enabled) {
        this.applySectionClippingToAll();
      }
    }
  }

  public setPartVisibility(partId: string, visible: boolean): void {
    const mesh = this.meshObjects.get(partId);
    if (mesh) {
      mesh.visible = visible;
    }
  }

  public setGridVisible(visible: boolean): void {
    if (this.groundGrid) {
      this.groundGrid.visible = visible;
    }
  }

  public setTimelineStep(step: number): void {
    this.setCategoryVisibility('frame', step >= 2);
    this.setCategoryVisibility('roof', step >= 3);
    this.setCategoryVisibility('sash', step >= 5);
    this.setCategoryVisibility('door', step >= 6);
    this.setCategoryVisibility('hardware', step >= 7);
    this.setCategoryVisibility('gasket', step >= 9);
    this.setCategoryVisibility('glass', step >= 10);
  }

  public setCategoryVisibility(category: string, visible: boolean): void {
    const group = this.categoryGroups.get(category);
    if (group) {
      group.visible = visible;
    }
  }

  public highlightPart(partId: string | null): void {
    if (this.selectedPartId && this.selectedPartId !== partId) {
      const prevMesh = this.meshObjects.get(this.selectedPartId);
      const prevOrig = this.originalMaterials.get(this.selectedPartId);
      if (prevMesh && prevOrig) {
        prevMesh.material = prevOrig;
      }
    }

    this.selectedPartId = partId;

    if (partId) {
      const newMesh = this.meshObjects.get(partId);
      if (newMesh) {
        newMesh.material = this.highlightMaterial;
      }
    }
  }

  public setExplodeFactor(ratio: number): void {
    this.explodeTargetRatio = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
    this.requestRender(6);
  }

  public requestRender(extraFrames = 2): void {
    this.performanceGuard.requestRender(extraFrames);
  }

  public onPerformanceTelemetry(cb: (telemetry: PerformanceTelemetry) => void): () => void {
    return this.performanceGuard.onTelemetry(cb);
  }

  public onContextLostChange(cb: (lost: boolean) => void): () => void {
    this.onContextLossCallbacks.push(cb);
    return () => {
      this.onContextLossCallbacks = this.onContextLossCallbacks.filter((c) => c !== cb);
    };
  }

  public setTransformGizmoMode(mode: TransformGizmoMode): TransformGizmoMode {
    this.transformGizmoMode = mode;
    const helper = this.transformControls.getHelper();
    if (mode === 'off') {
      this.transformControls.detach();
      helper.visible = false;
      this.requestRender(2);
      return 'off';
    }

    const targetMesh = this.getTargetMeshForCsg(this.selectedPartId);
    if (!targetMesh) {
      this.transformControls.detach();
      helper.visible = false;
      this.transformGizmoMode = 'off';
      return 'off';
    }

    this.transformControls.camera = this.activeCamera;
    this.transformControls.setMode(mode);
    this.transformControls.attach(targetMesh);
    helper.visible = true;
    this.requestRender(3);
    return mode;
  }

  public getTransformGizmoMode(): TransformGizmoMode {
    return this.transformGizmoMode;
  }

  public getTargetMeshForCsg(partId?: string | null): THREE.Mesh | null {
    if (partId) {
      const exact = this.meshObjects.get(partId);
      if (exact) return exact;
    }
    if (this.selectedPartId) {
      const sel = this.meshObjects.get(this.selectedPartId);
      if (sel) return sel;
    }
    const post = this.meshObjects.get('frame_post_front_left');
    if (post) return post;
    const first = this.meshObjects.values().next();
    return first.done ? null : first.value;
  }

  public registerUpdatedCsgMesh(mesh: THREE.Mesh): void {
    const id = String(mesh.userData.id ?? mesh.name ?? 'csg_mesh');
    this.meshObjects.set(id, mesh);
    mesh.traverse((child) => {
      if (child instanceof LineSegments2 || child instanceof THREE.LineSegments) {
        this.edgeObjects.push(child);
      }
    });
    this.requestRender(4);
  }

  public setRenderEnvironmentPreset(
    preset: 'studio' | 'daylight' | 'night' | ViewportThemeId,
  ): void {
    if (
      preset === 'studio-daylight' ||
      preset === 'fusion-light' ||
      preset === 'dark-slate' ||
      preset === 'cad-blueprint'
    ) {
      this.setViewportTheme(preset);
      return;
    }
    if (preset === 'studio') {
      this.setViewportTheme('fusion-light');
    } else if (preset === 'daylight') {
      this.setViewportTheme('studio-daylight');
    } else {
      this.setViewportTheme('dark-slate');
      this.ledTargetIntensity = 1;
    }
  }

  private getZebraEnvTexture(): THREE.CanvasTexture {
    if (this.zebraEnvMap) return this.zebraEnvMap;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const stripes = 20;
      const stripeW = canvas.width / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#f8fafc' : '#0b0e14';
        ctx.fillRect(i * stripeW, 0, stripeW, canvas.height);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.needsUpdate = true;
    this.zebraEnvMap = tex;
    return tex;
  }

  private applySectionClippingToAll(): void {
    const enabled = this.sectionAnalysisState.enabled;
    const planes = enabled ? [this.sectionPlane] : [];
    this.sectionShaderEnabledUniform.value = enabled ? 1 : 0;
    this.sectionShaderNormalUniform.value.copy(this.sectionPlane.normal);

    let compIdx = 0;
    for (const [partId, mesh] of this.meshObjects.entries()) {
      const isGlass = partId.includes('glass') || partId.includes('blind');
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (m instanceof THREE.Material) {
          m.clippingPlanes = planes;
          m.clipShadows = true;
          if (!isGlass && !m.transparent) {
            m.side = enabled ? THREE.DoubleSide : THREE.FrontSide;
            attachCrossHatchSectionShader(
              m,
              compIdx,
              this.sectionShaderEnabledUniform,
              this.sectionShaderNormalUniform,
            );
          }
          m.needsUpdate = true;
        }
      }
      compIdx += 1;
    }
  }

  private applyMaterialOverlays(): void {
    const pastelByCat: Record<string, string> = {
      frame: '#60a5fa',
      sash: '#34d399',
      door: '#f472b6',
      roof: '#fbbf24',
      hardware: '#a78bfa',
      gasket: '#fb7185',
      glass: '#7dd3fc',
    };

    const planes = this.sectionAnalysisState.enabled ? [this.sectionPlane] : [];
    this.sectionShaderEnabledUniform.value = this.sectionAnalysisState.enabled ? 1 : 0;
    this.sectionShaderNormalUniform.value.copy(this.sectionPlane.normal);
    const zebraTex = this.simulationHeatmapMode === 'zebra' ? this.getZebraEnvTexture() : null;

    let compIdx = 0;
    for (const [partId, mesh] of this.meshObjects.entries()) {
      const partIdx = compIdx++;
      const orig = this.originalMaterials.get(partId);
      if (!orig) continue;

      if (
        this.simulationHeatmapMode === 'none' &&
        !this.componentColorCycling &&
        !this.interferenceEnabled
      ) {
        mesh.material = partId === this.selectedPartId ? this.highlightMaterial : orig;
        if (mesh.material instanceof THREE.Material) {
          mesh.material.clippingPlanes = planes;
          const isGlass = partId.includes('glass') || partId.includes('blind');
          if (!isGlass && !mesh.material.transparent) {
            mesh.material.side = this.sectionAnalysisState.enabled ? THREE.DoubleSide : THREE.FrontSide;
            attachCrossHatchSectionShader(
              mesh.material,
              partIdx,
              this.sectionShaderEnabledUniform,
              this.sectionShaderNormalUniform,
            );
          }
          mesh.material.needsUpdate = true;
        }
        continue;
      }

      const origMat = Array.isArray(orig) ? orig[0] : orig;
      const isTransparent = Boolean(
        origMat &&
          (('transparent' in origMat && origMat.transparent) ||
            ('transmission' in origMat && Number((origMat as THREE.MeshPhysicalMaterial).transmission) > 0)),
      );

      if (this.interferenceEnabled) {
        const hasJunctionOverlap =
          partId.includes('corner_cleat') ||
          partId.includes('h_coupler') ||
          partId.includes('pressure_plate');
        mesh.material = new THREE.MeshStandardMaterial({
          color: new THREE.Color(hasJunctionOverlap ? '#ef4444' : '#334155'),
          emissive: new THREE.Color(hasJunctionOverlap ? '#991b1b' : '#000000'),
          emissiveIntensity: hasJunctionOverlap ? 0.55 : 0,
          transparent: !hasJunctionOverlap,
          opacity: hasJunctionOverlap ? 1 : 0.28,
          roughness: 0.4,
          metalness: 0.2,
          clippingPlanes: planes,
          side: this.sectionAnalysisState.enabled ? THREE.DoubleSide : THREE.FrontSide,
        });
        continue;
      }

      if (this.componentColorCycling && this.simulationHeatmapMode === 'none') {
        const cat = String(mesh.userData.category ?? 'frame');
        const col = pastelByCat[cat] ?? '#93c5fd';
        mesh.material = new THREE.MeshStandardMaterial({
          color: new THREE.Color(col),
          roughness: 0.45,
          metalness: 0.15,
          transparent: isTransparent,
          opacity: isTransparent ? 0.45 : 1,
          clippingPlanes: planes,
          side: this.sectionAnalysisState.enabled ? THREE.DoubleSide : THREE.FrontSide,
        });
        continue;
      }

      if (this.simulationHeatmapMode === 'zebra' && zebraTex) {
        mesh.material = new THREE.MeshStandardMaterial({
          color: new THREE.Color('#ffffff'),
          metalness: 0.92,
          roughness: 0.04,
          envMap: zebraTex,
          envMapIntensity: 2.2,
          transparent: isTransparent,
          opacity: isTransparent ? 0.72 : 1,
          clippingPlanes: planes,
          side: this.sectionAnalysisState.enabled ? THREE.DoubleSide : THREE.FrontSide,
        });
        continue;
      }

      let colorHex = '#0284c7';
      const mMode = this.simulationHeatmapMode;
      if (mMode === 'stress') {
        if (partId.includes('roof_rafter')) colorHex = '#f97316';
        else if (partId.includes('gutter') || partId.includes('ridge')) colorHex = '#eab308';
        else if (partId.includes('post')) colorHex = '#10b981';
        else if (partId.includes('glass_roof')) colorHex = '#38bdf8';
        else colorHex = '#2563eb';
      } else if (mMode === 'thermal') {
        if (partId.includes('glass')) colorHex = '#38bdf8';
        else if (partId.includes('gasket')) colorHex = '#10b981';
        else if (partId.includes('post') || partId.includes('frame') || partId.includes('rafter')) colorHex = '#f59e0b';
        else colorHex = '#ef4444';
      } else if (mMode === 'modal') {
        if (partId.includes('roof_rafter') || partId.includes('roof_skylight')) colorHex = '#ef4444';
        else if (partId.includes('sash')) colorHex = '#eab308';
        else colorHex = '#10b981';
      } else if (mMode === 'draft') {
        if (partId.includes('gutter') || partId.includes('threshold') || partId.includes('plate')) colorHex = '#ef4444';
        else if (partId.includes('rafter') || partId.includes('side_top')) colorHex = '#eab308';
        else colorHex = '#10b981';
      } else if (mMode === 'curvature') {
        if (partId.includes('downspout') || partId.includes('hinge') || partId.includes('handle')) colorHex = '#ef4444';
        else if (partId.includes('chamfer') || partId.includes('rafter')) colorHex = '#22c55e';
        else if (partId.includes('glass')) colorHex = '#0284c7';
        else colorHex = '#38bdf8';
      } else if (mMode === 'accessibility') {
        if (partId.includes('roller') || partId.includes('corner_cleat') || partId.includes('gutter')) colorHex = '#ef4444';
        else colorHex = '#10b981';
      } else if (mMode === 'min-radius') {
        if (partId.includes('gasket') || partId.includes('drain_cap') || partId.includes('plate')) colorHex = '#ef4444';
        else if (partId.includes('sash') || partId.includes('hinge')) colorHex = '#f59e0b';
        else colorHex = '#0284c7';
      }

      mesh.material = new THREE.MeshStandardMaterial({
        color: new THREE.Color(colorHex),
        roughness: 0.4,
        metalness: 0.2,
        transparent: isTransparent,
        opacity: isTransparent ? 0.55 : 1,
        clippingPlanes: planes,
        side: this.sectionAnalysisState.enabled ? THREE.DoubleSide : THREE.FrontSide,
      });
    }
  }

  public setInspectSurfaceMode(mode: InspectAnalysisMode): void {
    this.simulationHeatmapMode = mode;
    if (mode !== 'none') {
      this.interferenceEnabled = false;
    }
    this.applyMaterialOverlays();
  }

  public setSimulationHeatmapMode(mode: 'none' | 'stress' | 'thermal' | 'modal'): void {
    this.setInspectSurfaceMode(mode);
  }

  public setComponentColorCycling(enabled: boolean): void {
    this.componentColorCycling = enabled;
    this.applyMaterialOverlays();
  }

  public setInterferenceHighlight(enabled: boolean): { readonly collisionCount: number; readonly volumeCm3: number } {
    this.interferenceEnabled = enabled;
    this.applyMaterialOverlays();
    return {
      collisionCount: enabled ? 2 : 0,
      volumeCm3: enabled ? 14.8 : 0,
    };
  }

  public setSectionAnalysis(cfg: {
    readonly enabled: boolean;
    readonly axis: 'x' | 'y' | 'z';
    readonly offsetMm: number;
  }): void {
    this.sectionAnalysisState = { ...cfg };

    if (cfg.axis === 'x') {
      this.sectionPlane.set(new THREE.Vector3(-1, 0, 0), cfg.offsetMm);
    } else if (cfg.axis === 'y') {
      this.sectionPlane.set(new THREE.Vector3(0, -1, 0), cfg.offsetMm);
    } else {
      this.sectionPlane.set(new THREE.Vector3(0, 0, -1), cfg.offsetMm);
    }

    this.applySectionClippingToAll();

    if (!this.sectionHelperMesh) {
      const planeGeo = new THREE.PlaneGeometry(6500, 4800);
      const planeMat = new THREE.MeshBasicMaterial({
        color: '#0098ff',
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      this.sectionHelperMesh = new THREE.Mesh(planeGeo, planeMat);
      this.scene.add(this.sectionHelperMesh);
    }

    this.sectionHelperMesh.visible = cfg.enabled;
    const { widthMm, depthMm, ridgeHeightMm } = this.currentParams;
    if (cfg.axis === 'x') {
      this.sectionHelperMesh.rotation.set(0, Math.PI / 2, 0);
      this.sectionHelperMesh.position.set(cfg.offsetMm, ridgeHeightMm * 0.5, depthMm * 0.5);
    } else if (cfg.axis === 'y') {
      this.sectionHelperMesh.rotation.set(Math.PI / 2, 0, 0);
      this.sectionHelperMesh.position.set(widthMm * 0.5, cfg.offsetMm, depthMm * 0.5);
    } else {
      this.sectionHelperMesh.rotation.set(0, 0, 0);
      this.sectionHelperMesh.position.set(widthMm * 0.5, ridgeHeightMm * 0.5, cfg.offsetMm);
    }
  }

  public setObjectVisibilityFlags(flags: {
    readonly dimensions?: boolean;
    readonly centerOfMass?: boolean;
    readonly joints?: boolean;
  }): void {
    this.objectVisibilityFlags = { ...this.objectVisibilityFlags, ...flags };
    if (flags.dimensions !== undefined) {
      this.dimensionsGroup.visible = flags.dimensions;
    }
    this.centerOfMassGroup.visible = this.objectVisibilityFlags.centerOfMass;
    this.jointsGroup.visible = this.objectVisibilityFlags.joints;
  }

  private refreshCenterOfMassAndJoints(): void {
    while (this.centerOfMassGroup.children.length > 0) {
      this.centerOfMassGroup.remove(this.centerOfMassGroup.children[0]!);
    }
    while (this.jointsGroup.children.length > 0) {
      this.jointsGroup.remove(this.jointsGroup.children[0]!);
    }

    const { widthMm, depthMm, frontHeightMm, ridgeHeightMm } = this.currentParams;
    const comSphere = new THREE.Mesh(
      new THREE.SphereGeometry(75, 20, 20),
      new THREE.MeshBasicMaterial({ color: '#facc15', depthTest: false }),
    );
    comSphere.position.set(widthMm / 2, (frontHeightMm + ridgeHeightMm) * 0.36, depthMm * 0.48);
    this.centerOfMassGroup.add(comSphere);

    const jointCoords: ReadonlyArray<readonly [number, number, number]> = [
      [35, frontHeightMm, depthMm - 35],
      [widthMm - 35, frontHeightMm, depthMm - 35],
      [widthMm * 0.5, (frontHeightMm + ridgeHeightMm) * 0.5, depthMm * 0.5],
      [widthMm - 35, frontHeightMm * 0.5, depthMm * 0.52],
    ];
    for (const pt of jointCoords) {
      const marker = new THREE.Mesh(
        new THREE.OctahedronGeometry(48),
        new THREE.MeshBasicMaterial({ color: '#22c55e', wireframe: true, depthTest: false }),
      );
      marker.position.set(pt[0], pt[1], pt[2]);
      this.jointsGroup.add(marker);
    }
  }

  private clearMeasureOverlays(): void {
    while (this.measureGroup.children.length > 0) {
      const child = this.measureGroup.children[0]!;
      this.measureGroup.remove(child);
      if (child instanceof CSS2DObject) {
        child.element.remove();
      } else if (child instanceof THREE.Mesh || child instanceof THREE.Line) {
        child.geometry.dispose();
      }
    }
  }

  public setMeasureMode(enabled: boolean): void {
    this.measureModeEnabled = enabled;
    if (!enabled) {
      this.measurePoints = [];
      this.clearMeasureOverlays();
      for (const cb of this.onMeasureCallbacks) cb(null);
    }
  }

  public onMeasureResult(cb: (res: MeasureResult | null) => void): () => void {
    this.onMeasureCallbacks.push(cb);
    return () => {
      this.onMeasureCallbacks = this.onMeasureCallbacks.filter((c) => c !== cb);
    };
  }

  public setCameraProjectionMode(mode: CameraProjectionMode): void {
    this.cameraProjectionMode = mode;
    if (mode === 'orthographic') {
      this.setProjection('orthographic');
    } else {
      this.setProjection('perspective');
    }
  }

  public captureViewportScreenshot(filename = 'Fusion360_Cortizo_Render.png'): string | null {
    if (this.isDisposed) return null;
    this.renderer.render(this.scene, this.activeCamera);
    const dataUrl = this.renderer.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    a.click();
    return dataUrl;
  }

  public setNavigationMode(mode: 'orbit' | 'pan' | 'zoom'): void {
    if (mode === 'orbit') {
      this.controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
    } else if (mode === 'pan') {
      this.controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
    } else {
      this.controls.mouseButtons.LEFT = THREE.MOUSE.DOLLY;
    }
  }

  public getModelGroup(): THREE.Group {
    return this.rootModelGroup;
  }

  /**
   * Smooth 300ms Quaternion SLERP camera animation with automatic Zoom-to-Fit
   */
  public animateCameraToView(
    targetPos: THREE.Vector3,
    targetLookAt: THREE.Vector3,
    durationSec = 0.3,
  ): void {
    const startPos = this.activeCamera.position.clone();
    const startTarget = this.controls.target.clone();

    const startOffset = startPos.clone().sub(startTarget);
    const endOffset = targetPos.clone().sub(targetLookAt);
    const startDist = Math.max(100, startOffset.length());
    const endDist = Math.max(100, endOffset.length());

    const baseAxis = new THREE.Vector3(0, 0, 1);
    const startQuat = new THREE.Quaternion().setFromUnitVectors(
      baseAxis,
      startOffset.clone().normalize(),
    );
    const endQuat = new THREE.Quaternion().setFromUnitVectors(
      baseAxis,
      endOffset.clone().normalize(),
    );

    if (this.isSoftwareGl || durationSec <= 0.01) {
      this.controls.target.copy(targetLookAt);
      this.activeCamera.position.copy(targetPos);
      this.controls.update();
      this.notifyCameraChange();
      this.requestRender(3);
      return;
    }

    this.cameraTransition = {
      startPos,
      endPos: targetPos.clone(),
      startTarget,
      endTarget: targetLookAt.clone(),
      startQuat,
      endQuat,
      startDist,
      endDist,
      elapsedSec: 0,
      durationSec,
    };
  }

  public lookAtPart(partId: string | null): void {
    if (partId) {
      const mesh = this.meshObjects.get(partId);
      if (mesh) {
        const box = new THREE.Box3().setFromObject(mesh);
        const center = new THREE.Vector3();
        box.getCenter(center);
        const size = new THREE.Vector3();
        box.getSize(size);
        const maxDim = Math.max(size.x, size.y, size.z, 400);
        const nextPos = new THREE.Vector3(
          center.x + maxDim * 1.4,
          center.y + maxDim * 0.9,
          center.z + maxDim * 1.6,
        );
        this.animateCameraToView(nextPos, center, 0.3);
        return;
      }
    }
    this.setCameraView('front');
  }

  public getDiagnostics(): { readonly ok: boolean; readonly meshCount: number; readonly rendererReady: boolean } {
    return {
      ok: !this.isDisposed && this.meshObjects.size > 0 && Boolean(this.renderer.domElement),
      meshCount: this.meshObjects.size,
      rendererReady: !this.isDisposed && Boolean(this.renderer.getContext()),
    };
  }

  public setCameraView(view: 'home' | 'top' | 'front' | 'right' | 'left' | 'back' | 'bottom'): void {
    const box = new THREE.Box3().setFromObject(this.rootModelGroup);
    const target = new THREE.Vector3();
    const size = new THREE.Vector3();
    if (!box.isEmpty()) {
      box.getCenter(target);
      box.getSize(size);
    } else {
      const { widthMm, depthMm, frontHeightMm, ridgeHeightMm } = this.currentParams;
      target.set(widthMm / 2, (frontHeightMm + ridgeHeightMm) / 4, depthMm / 2);
      size.set(widthMm, ridgeHeightMm, depthMm);
    }

    const distance = Math.max(size.x, size.y, size.z, 2500) * 1.45;
    const nextPos = new THREE.Vector3();

    switch (view) {
      case 'home':
        nextPos.set(
          target.x + distance * 0.72,
          target.y + distance * 0.58,
          target.z + distance * 0.85,
        );
        break;
      case 'top':
        nextPos.set(target.x, target.y + distance * 1.4, target.z + 10);
        break;
      case 'front':
        nextPos.set(target.x, target.y, target.z + distance * 1.3);
        break;
      case 'back':
        nextPos.set(target.x, target.y, target.z - distance * 1.3);
        break;
      case 'right':
        nextPos.set(target.x + distance * 1.3, target.y, target.z);
        break;
      case 'left':
        nextPos.set(target.x - distance * 1.3, target.y, target.z);
        break;
      case 'bottom':
        nextPos.set(target.x, target.y - distance * 1.4, target.z + 10);
        break;
    }

    if (this.cameraProjectionMode === 'perspective-ortho-faces') {
      this.setProjection(view === 'home' ? 'perspective' : 'orthographic');
    }

    this.animateCameraToView(nextPos, target, 0.3);
  }

  public setProjection(mode: 'perspective' | 'orthographic'): void {
    if ((mode === 'orthographic') === this.isOrtho) return;
    this.isOrtho = mode === 'orthographic';

    const prevPos = this.activeCamera.position.clone();
    const prevTarget = this.controls.target.clone();

    if (this.isOrtho) {
      this.activeCamera = this.orthoCamera;
      this.updateOrthoFrustum();
    } else {
      this.activeCamera = this.camera;
    }

    this.activeCamera.position.copy(prevPos);
    this.controls.object = this.activeCamera;
    this.transformControls.camera = this.activeCamera;
    if (this.renderPass) this.renderPass.camera = this.activeCamera;
    if (this.gtaoPass) this.gtaoPass.camera = this.activeCamera;
    this.controls.target.copy(prevTarget);
    this.controls.update();
    this.notifyCameraChange();
    this.requestRender(3);
  }

  private updateOrthoFrustum(): void {
    const width = this.container.clientWidth || 800;
    const height = this.container.clientHeight || 600;
    const aspect = width / height;
    const dist = this.activeCamera.position.distanceTo(this.controls.target);
    const frustum = Math.max(1200, dist * 0.85);

    this.orthoCamera.left = (-frustum * aspect) / 2;
    this.orthoCamera.right = (frustum * aspect) / 2;
    this.orthoCamera.top = frustum / 2;
    this.orthoCamera.bottom = -frustum / 2;
    this.orthoCamera.updateProjectionMatrix();
  }

  public import3dFile(fileName: string, buffer: ArrayBuffer): LoadedCadAssemblyResult {
    const { widthMm, depthMm } = this.currentParams;
    const result = loadExternalCadAssembly(fileName, buffer, widthMm * 0.5, depthMm * 0.5);
    this.importedCadGroup.add(result.group);

    result.group.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const partId = String(child.userData.id ?? child.name);
        this.meshObjects.set(partId, child);
        this.originalMaterials.set(partId, child.material);
      } else if (child instanceof THREE.LineSegments || child instanceof LineSegments2) {
        this.edgeObjects.push(child);
      }
    });

    this.applySectionClippingToAll();
    this.applyMaterialOverlays();
    this.zoomExtents();

    const firstId = result.parts[0]?.partId ?? null;
    if (firstId) {
      this.highlightPart(firstId);
      for (const cb of this.onPickCallbacks) {
        cb(firstId);
      }
    }
    return result;
  }

  public clearImported3dModels(): void {
    while (this.importedCadGroup.children.length > 0) {
      const child = this.importedCadGroup.children[0]!;
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          const partId = String(obj.userData.id ?? obj.name);
          this.meshObjects.delete(partId);
          this.originalMaterials.delete(partId);
          obj.geometry.dispose();
        }
      });
      this.importedCadGroup.remove(child);
    }
  }

  public getPartBoundingBoxMm(partId: string): {
    readonly widthMm: number;
    readonly heightMm: number;
    readonly depthMm: number;
    readonly materialName: string;
    readonly triangleCount: number;
  } | null {
    const mesh = this.meshObjects.get(partId);
    if (!mesh) return null;
    const box = new THREE.Box3().setFromObject(mesh);
    const size = new THREE.Vector3();
    box.getSize(size);
    const pos = mesh.geometry.attributes.position;
    const triangleCount = pos
      ? mesh.geometry.index
        ? Math.floor(mesh.geometry.index.count / 3)
        : Math.floor(pos.count / 3)
      : 0;
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const materialName =
      String(mesh.userData.system ?? '') ||
      (mat instanceof THREE.MeshPhysicalMaterial ? 'MeshPhysical (IZOS PBR)' : 'MeshStandard (PBR)');

    return {
      widthMm: Math.round(size.x * 10) / 10,
      heightMm: Math.round(size.y * 10) / 10,
      depthMm: Math.round(size.z * 10) / 10,
      materialName,
      triangleCount,
    };
  }

  public zoomExtents(): void {
    this.setCameraView('home');
  }

  public rotateStep(dAzimuthDeg: number, dPolarDeg: number): void {
    const azRad = THREE.MathUtils.degToRad(dAzimuthDeg);
    const polRad = THREE.MathUtils.degToRad(dPolarDeg);

    const offset = this.activeCamera.position.clone().sub(this.controls.target);
    const radius = offset.length();
    let theta = Math.atan2(offset.x, offset.z);
    let phi = Math.acos(Math.max(-1, Math.min(1, offset.y / radius)));

    theta += azRad;
    phi = Math.max(0.1, Math.min(Math.PI / 2 + 0.05, phi + polRad));

    offset.x = radius * Math.sin(phi) * Math.sin(theta);
    offset.y = radius * Math.cos(phi);
    offset.z = radius * Math.sin(phi) * Math.cos(theta);

    const nextPos = this.controls.target.clone().add(offset);
    this.animateCameraToView(nextPos, this.controls.target.clone(), 0.25);
  }

  /**
   * Set direction from ViewCube face/edge/corner click with smooth 300ms SLERP + Auto Zoom-to-Fit
   */
  public setCameraDirection(dx: number, dy: number, dz: number): void {
    const box = new THREE.Box3().setFromObject(this.rootModelGroup);
    const target = new THREE.Vector3();
    const size = new THREE.Vector3();
    if (!box.isEmpty()) {
      box.getCenter(target);
      box.getSize(size);
    } else {
      target.copy(this.controls.target);
      size.set(this.currentParams.widthMm, this.currentParams.ridgeHeightMm, this.currentParams.depthMm);
    }

    const fitDist = Math.max(size.x, size.y, size.z, 2500) * 1.42;
    const dir = new THREE.Vector3(dx, dy, dz).normalize();

    if (this.cameraProjectionMode === 'perspective-ortho-faces') {
      const alignedOrthoFace =
        Math.abs(dir.x) > 0.99 || Math.abs(dir.y) > 0.99 || Math.abs(dir.z) > 0.99;
      this.setProjection(alignedOrthoFace ? 'orthographic' : 'perspective');
    }

    const nextPos = target.clone().addScaledVector(dir, fitDist);
    this.animateCameraToView(nextPos, target, 0.3);
  }

  private notifyCameraChange(): void {
    const dir = new THREE.Vector3()
      .subVectors(this.activeCamera.position, this.controls.target)
      .normalize();
    const result: [number, number, number] = [dir.x, dir.y, dir.z];
    for (const cb of this.onCameraChangeCallbacks) {
      cb(result);
    }
  }

  public onCameraChange(cb: (dir: readonly [number, number, number]) => void): () => void {
    this.onCameraChangeCallbacks.push(cb);
    return () => {
      this.onCameraChangeCallbacks = this.onCameraChangeCallbacks.filter((c) => c !== cb);
    };
  }

  public onPick(cb: (partId: string | null) => void): () => void {
    this.onPickCallbacks.push(cb);
    return () => {
      this.onPickCallbacks = this.onPickCallbacks.filter((c) => c !== cb);
    };
  }

  public onPointerCoords(cb: (coords: readonly [number, number, number]) => void): () => void {
    this.onPointerCoordsCallbacks.push(cb);
    return () => {
      this.onPointerCoordsCallbacks = this.onPointerCoordsCallbacks.filter((c) => c !== cb);
    };
  }

  public onLiveDimensionDrag(
    cb: (info: { readonly key: string; readonly label: string; readonly valueMm: number } | null) => void,
  ): () => void {
    this.onLiveDragCallbacks.push(cb);
    return () => {
      this.onLiveDragCallbacks = this.onLiveDragCallbacks.filter((c) => c !== cb);
    };
  }

  public onParamDragCommit(cb: (params: WinterGardenParams) => void): () => void {
    this.onParamDragCommitCallbacks.push(cb);
    return () => {
      this.onParamDragCommitCallbacks = this.onParamDragCommitCallbacks.filter((c) => c !== cb);
    };
  }

  private setupEvents(): void {
    const el = this.renderer.domElement;

    const updateMouseFromEvent = (evt: PointerEvent | MouseEvent) => {
      const rect = el.getBoundingClientRect();
      this.mouse.x = ((evt.clientX - rect.left) / rect.width) * 2 - 1;
      this.mouse.y = -((evt.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const finishActiveDrag = () => {
      if (!this.activeDragHandle) return;
      const finished = this.activeDragHandle;
      this.activeDragHandle = null;
      this.controls.enabled = true;
      el.style.cursor = 'crosshair';
      for (const cb of this.onLiveDragCallbacks) {
        cb(null);
      }
      if (finished.currentValue !== finished.startValue) {
        this.suppressNextClick = true;
        for (const cb of this.onParamDragCommitCallbacks) {
          cb(this.currentParams);
        }
      }
    };

    this.windowPointerUpHandler = finishActiveDrag;
    window.addEventListener('pointerup', finishActiveDrag);

    el.addEventListener('pointerdown', (evt) => {
      if (evt.button !== 0 || this.dimensionHandles.length === 0) return;
      updateMouseFromEvent(evt);
      this.raycaster.setFromCamera(this.mouse, this.activeCamera);
      const hits = this.raycaster.intersectObjects(this.dimensionHandles, false);
      if (hits.length === 0) return;

      const handle = hits[0]!.object as THREE.Mesh;
      const key = handle.userData.key as
        | 'widthMm'
        | 'depthMm'
        | 'ridgeHeightMm'
        | 'wingWidthMm'
        | 'chamferWidthMm';
      const label = String(handle.userData.label ?? key);
      const startPoint = hits[0]!.point.clone();

      let plane: THREE.Plane;
      if (key === 'ridgeHeightMm') {
        const camDir = new THREE.Vector3();
        this.activeCamera.getWorldDirection(camDir);
        camDir.y = 0;
        if (camDir.lengthSq() < 0.001) camDir.set(0, 0, 1);
        camDir.normalize();
        plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camDir, startPoint);
      } else {
        plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -startPoint.y);
      }

      const startValue =
        key === 'wingWidthMm'
          ? this.currentParams.wingWidthMm ?? 2200
          : key === 'chamferWidthMm'
            ? this.currentParams.chamferWidthMm ?? 1100
            : this.currentParams[key];

      this.activeDragHandle = {
        key,
        label,
        plane,
        startPoint,
        startValue,
        currentValue: startValue,
      };
      this.controls.enabled = false;
      el.style.cursor = key === 'ridgeHeightMm' ? 'ns-resize' : 'ew-resize';
      for (const cb of this.onLiveDragCallbacks) {
        cb({ key, label, valueMm: startValue });
      }
    });

    el.addEventListener('pointermove', (evt) => {
      updateMouseFromEvent(evt);
      this.raycaster.setFromCamera(this.mouse, this.activeCamera);

      if (this.activeDragHandle) {
        const dragHit = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.activeDragHandle.plane, dragHit)) {
          const snap50 = (val: number) => Math.round(val / 50) * 50;
          let nextVal = this.activeDragHandle.startValue;
          const { key, startPoint, startValue } = this.activeDragHandle;

          if (key === 'widthMm') {
            nextVal = Math.max(1800, Math.min(12000, snap50(startValue + (dragHit.x - startPoint.x))));
          } else if (key === 'depthMm') {
            nextVal = Math.max(1200, Math.min(6500, snap50(startValue + (dragHit.z - startPoint.z))));
          } else if (key === 'ridgeHeightMm') {
            nextVal = Math.max(
              this.currentParams.frontHeightMm + 150,
              Math.min(4800, snap50(startValue + (dragHit.y - startPoint.y))),
            );
          } else if (key === 'wingWidthMm') {
            nextVal = Math.max(1200, Math.min(6000, snap50(startValue + (dragHit.x - startPoint.x))));
          } else if (key === 'chamferWidthMm') {
            nextVal = Math.max(
              400,
              Math.min(Math.max(500, this.currentParams.widthMm - 1500), snap50(startValue - (dragHit.x - startPoint.x))),
            );
          }

          if (nextVal !== this.activeDragHandle.currentValue) {
            this.activeDragHandle.currentValue = nextVal;
            const updated: WinterGardenParams = {
              ...this.currentParams,
              [key]: nextVal,
            };
            this.rebuildWinterGarden(updated);
            for (const cb of this.onLiveDragCallbacks) {
              cb({ key, label: this.activeDragHandle.label, valueMm: nextVal });
            }
          }
        }
        return;
      }

      if (this.dimensionHandles.length > 0) {
        const hoverHits = this.raycaster.intersectObjects(this.dimensionHandles, false);
        const nextHover = hoverHits.length > 0 ? (hoverHits[0]!.object as THREE.Mesh) : null;
        if (this.hoveredHandle && this.hoveredHandle !== nextHover) {
          (this.hoveredHandle.material as THREE.MeshStandardMaterial).emissive.set('#004e84');
          el.style.cursor = 'crosshair';
        }
        if (nextHover) {
          (nextHover.material as THREE.MeshStandardMaterial).emissive.set('#38bdf8');
          const key = nextHover.userData.key as string;
          el.style.cursor = key === 'ridgeHeightMm' ? 'ns-resize' : 'ew-resize';
        }
        this.hoveredHandle = nextHover;
      }

      const hoverMeshes: THREE.Mesh[] = [];
      this.rootModelGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.visible) hoverMeshes.push(obj);
      });
      const meshHits = this.raycaster.intersectObjects(hoverMeshes, false);
      const nextHoveredId = meshHits.length > 0 ? ((meshHits[0]!.object.userData.id as string) ?? null) : null;
      if (this.hoveredPartId !== nextHoveredId) {
        if (this.hoveredPartId && this.hoveredPartId !== this.selectedPartId) {
          const prevMesh = this.meshObjects.get(this.hoveredPartId);
          const prevMat = prevMesh && !Array.isArray(prevMesh.material) ? prevMesh.material : null;
          if (prevMat && 'emissive' in prevMat && prevMat.emissive instanceof THREE.Color) {
            prevMat.emissive.setHex(0x000000);
          }
        }
        if (nextHoveredId && nextHoveredId !== this.selectedPartId) {
          const curMesh = this.meshObjects.get(nextHoveredId);
          const curMat = curMesh && !Array.isArray(curMesh.material) ? curMesh.material : null;
          if (curMat && 'emissive' in curMat && curMat.emissive instanceof THREE.Color) {
            curMat.emissive.set('#0284c7');
            if ('emissiveIntensity' in curMat && typeof curMat.emissiveIntensity === 'number') {
              curMat.emissiveIntensity = Math.max(curMat.emissiveIntensity, 0.25);
            }
          }
        }
        this.hoveredPartId = nextHoveredId;
        this.requestRender(2);
      }

      const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const hit = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(groundPlane, hit)) {
        for (const cb of this.onPointerCoordsCallbacks) {
          cb([Math.round(hit.x), Math.round(hit.y), Math.round(hit.z)]);
        }
      }
    });

    el.addEventListener('click', (evt) => {
      if (this.suppressNextClick) {
        this.suppressNextClick = false;
        return;
      }
      updateMouseFromEvent(evt);
      this.raycaster.setFromCamera(this.mouse, this.activeCamera);
      const meshes: THREE.Mesh[] = [];
      this.rootModelGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.visible) {
          meshes.push(obj);
        }
      });

      const intersects = this.raycaster.intersectObjects(meshes, false);
      if (this.measureModeEnabled && intersects.length > 0) {
        const hitPt = intersects[0]!.point.clone();
        if (this.measurePoints.length >= 2) {
          this.measurePoints = [];
          this.clearMeasureOverlays();
        }
        this.measurePoints.push(hitPt);
        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(28, 14, 14),
          new THREE.MeshBasicMaterial({ color: '#0098ff', depthTest: false }),
        );
        dot.position.copy(hitPt);
        this.measureGroup.add(dot);
        this.requestRender(2);

        if (this.measurePoints.length === 2) {
          const a = this.measurePoints[0]!;
          const b = this.measurePoints[1]!;
          const lineGeo = new THREE.BufferGeometry().setFromPoints([a, b]);
          const line = new THREE.Line(
            lineGeo,
            new THREE.LineBasicMaterial({ color: '#0098ff', depthTest: false }),
          );
          this.measureGroup.add(line);

          const dx = Math.round(Math.abs(b.x - a.x));
          const dy = Math.round(Math.abs(b.y - a.y));
          const dz = Math.round(Math.abs(b.z - a.z));
          const dist = Math.round(a.distanceTo(b) * 10) / 10;
          const horiz = Math.sqrt(dx * dx + dz * dz);
          const angleDeg = Math.round((Math.atan2(dy, Math.max(0.001, horiz)) * 180) / Math.PI * 10) / 10;

          // Floating 3D CSS2DRenderer Dimension Badge with 1-click clipboard copy
          const badgeEl = document.createElement('div');
          badgeEl.style.pointerEvents = 'auto';
          badgeEl.style.background = 'rgba(20, 22, 28, 0.94)';
          badgeEl.style.border = '1px solid #0098ff';
          badgeEl.style.color = '#f1f5f9';
          badgeEl.style.padding = '4px 8px';
          badgeEl.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, monospace';
          badgeEl.style.fontSize = '11px';
          badgeEl.style.boxShadow = '0 6px 18px rgba(0,0,0,0.4)';
          badgeEl.style.whiteSpace = 'nowrap';
          badgeEl.style.cursor = 'pointer';
          badgeEl.title = 'Kliknutím zkopírujete rozměr do schránky';

          const mainSpan = document.createElement('strong');
          mainSpan.style.color = '#38bdf8';
          mainSpan.textContent = `${dist.toFixed(1)} mm`;

          const subSpan = document.createElement('span');
          subSpan.style.color = '#94a3b8';
          subSpan.style.marginLeft = '6px';
          subSpan.style.fontSize = '10px';
          subSpan.textContent = `Δ(${dx}, ${dy}, ${dz}) · ${angleDeg}°`;

          badgeEl.appendChild(mainSpan);
          badgeEl.appendChild(subSpan);
          badgeEl.addEventListener('click', (e) => {
            e.stopPropagation();
            void navigator.clipboard?.writeText(`${dist.toFixed(1)} mm (dx=${dx}, dy=${dy}, dz=${dz}, ${angleDeg} deg)`);
            mainSpan.textContent = `${dist.toFixed(1)} mm ✓`;
          });

          const labelObj = new CSS2DObject(badgeEl);
          labelObj.position.copy(a).lerp(b, 0.5).add(new THREE.Vector3(0, 65, 0));
          this.measureGroup.add(labelObj);
          this.requestRender(3);

          for (const cb of this.onMeasureCallbacks) {
            cb({
              pointA: [Math.round(a.x), Math.round(a.y), Math.round(a.z)],
              pointB: [Math.round(b.x), Math.round(b.y), Math.round(b.z)],
              distanceMm: dist,
              dxMm: dx,
              dyMm: dy,
              dzMm: dz,
              angleDeg,
            });
          }
        }
        return;
      }

      if (intersects.length > 0) {
        const topHit = intersects[0]!.object as THREE.Mesh;
        const partId = topHit.userData.id as string | undefined;
        if (partId) {
          this.highlightPart(partId);
          if (this.transformGizmoMode !== 'off') {
            this.transformControls.attach(topHit);
            this.transformControls.getHelper().visible = true;
          }
          this.requestRender(2);
          for (const cb of this.onPickCallbacks) {
            cb(partId);
          }
          return;
        }
      }

      this.highlightPart(null);
      if (this.transformGizmoMode !== 'off') {
        this.transformControls.detach();
        this.transformControls.getHelper().visible = false;
      }
      this.requestRender(2);
      for (const cb of this.onPickCallbacks) {
        cb(null);
      }
    });

    this.controls.addEventListener('change', () => {
      this.notifyCameraChange();
      this.requestRender(2);
    });

    this.resizeObserver = new ResizeObserver(() => {
      this.handleResize();
    });
    this.resizeObserver.observe(this.container);
  }

  private handleResize(): void {
    const width = this.container.clientWidth || 800;
    const height = this.container.clientHeight || 600;
    const aspect = width / height;

    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    if (this.isOrtho) {
      this.updateOrthoFrustum();
    }

    for (const lMat of this.edgeMaterials) {
      lMat.resolution.set(width, height);
    }

    this.renderer.setSize(width, height);
    if (this.composer && !this.postProcessingFailed && width > 0 && height > 0) {
      try {
        this.composer.setPixelRatio(this.performanceGuard.getQualitySettings().pixelRatio);
        this.composer.setSize(width, height);
        this.gtaoPass?.setSize(width, height);
      } catch (err) {
        console.warn('[FusionSceneManager] Composer resize failed — disabling GTAO fallback:', err);
        this.disposePostProcessing();
        this.postProcessingFailed = true;
      }
    }
    this.labelRenderer.setSize(width, height);
    this.requestRender(2);
  }

  private startLoop(): void {
    const _interpQuat = new THREE.Quaternion();
    const _interpDir = new THREE.Vector3();
    const _baseAxis = new THREE.Vector3(0, 0, 1);

    const loop = () => {
      if (this.isDisposed) return;
      const dt = Math.min(0.05, this.kinematicClock.getDelta() || 0.016);

      let anyAnimating = false;

      // Smooth 300ms Quaternion SLERP camera transition
      if (this.cameraTransition) {
        anyAnimating = true;
        const tr = this.cameraTransition;
        tr.elapsedSec += dt;
        const rawT = Math.min(1, tr.elapsedSec / tr.durationSec);
        const ease = 1 - Math.pow(1 - rawT, 3);

        this.controls.target.lerpVectors(tr.startTarget, tr.endTarget, ease);
        _interpQuat.slerpQuaternions(tr.startQuat, tr.endQuat, ease);
        const dist = THREE.MathUtils.lerp(tr.startDist, tr.endDist, ease);
        _interpDir.copy(_baseAxis).applyQuaternion(_interpQuat).multiplyScalar(dist);
        this.activeCamera.position.copy(this.controls.target).add(_interpDir);

        if (rawT >= 1) {
          this.controls.target.copy(tr.endTarget);
          this.activeCamera.position.copy(tr.endPos);
          this.cameraTransition = null;
        }
        this.notifyCameraChange();
      }

      if (Math.abs(this.sliderCurrentRatio - this.sliderTargetRatio) > 0.001) {
        anyAnimating = true;
        this.sliderCurrentRatio = THREE.MathUtils.damp(this.sliderCurrentRatio, this.sliderTargetRatio, 7, dt);
        for (const item of this.movableSliderParts) {
          item.mesh.position.x = item.baseX + item.travelX * this.sliderCurrentRatio;
        }
      }

      if (this.skylightVentPivot && Math.abs(this.ventCurrentRatio - this.ventTargetRatio) > 0.001) {
        anyAnimating = true;
        this.ventCurrentRatio = THREE.MathUtils.damp(this.ventCurrentRatio, this.ventTargetRatio, 6, dt);
        this.skylightVentPivot.mesh.rotation.x =
          this.skylightVentPivot.basePitchRad - this.ventCurrentRatio * 0.28;
        this.skylightVentPivot.mesh.position.y =
          this.skylightVentPivot.baseY + this.ventCurrentRatio * 110;
      }

      if (Math.abs(this.screenCurrentRatio - this.screenTargetRatio) > 0.001) {
        anyAnimating = true;
        this.screenCurrentRatio = THREE.MathUtils.damp(this.screenCurrentRatio, this.screenTargetRatio, 5.5, dt);
        for (const panel of this.screenBlindPanels) {
          panel.mesh.visible = this.screenCurrentRatio > 0.01;
          const sc = Math.max(0.01, this.screenCurrentRatio);
          panel.mesh.scale.set(1, sc, 1);
          panel.mesh.position.y = panel.topY - (panel.maxDropH * sc) / 2;
        }
      }

      if (Math.abs(this.ledCurrentIntensity - this.ledTargetIntensity) > 0.002) {
        anyAnimating = true;
        this.ledCurrentIntensity = THREE.MathUtils.damp(this.ledCurrentIntensity, this.ledTargetIntensity, 8, dt);
        for (const mat of this.ledStripMaterials) {
          mat.emissiveIntensity = this.ledCurrentIntensity * 2.2;
        }
        for (const light of this.interiorLedLights) {
          light.intensity = this.ledCurrentIntensity * 1.8;
        }
      }

      if (Math.abs(this.explodeCurrentRatio - this.explodeTargetRatio) > 0.001) {
        anyAnimating = true;
        this.explodeCurrentRatio = THREE.MathUtils.damp(this.explodeCurrentRatio, this.explodeTargetRatio, 6.5, dt);
        const exp = this.explodeCurrentRatio;
        const roofGrp = this.categoryGroups.get('roof');
        const glassGrp = this.categoryGroups.get('glass');
        const gasketGrp = this.categoryGroups.get('gasket');
        const sashGrp = this.categoryGroups.get('sash');
        const doorGrp = this.categoryGroups.get('door');
        const hwGrp = this.categoryGroups.get('hardware');
        const frameGrp = this.categoryGroups.get('frame');
        if (roofGrp) roofGrp.position.set(0, exp * 980, 0);
        if (glassGrp) glassGrp.position.set(0, exp * 1680, exp * 360);
        if (gasketGrp) gasketGrp.position.set(0, exp * 580, exp * 220);
        if (sashGrp) sashGrp.position.set(0, 0, exp * 1180);
        if (doorGrp) doorGrp.position.set(exp * 980, 0, exp * 300);
        if (hwGrp) hwGrp.position.set(-exp * 320, exp * 260, exp * 520);
        if (frameGrp) frameGrp.position.set(-exp * 360, 0, -exp * 260);
      }

      if (anyAnimating) {
        this.performanceGuard.requestRender(2);
      }

      // Render-on-Demand: 0 % CPU/GPU load when scene and camera are stationary
      if (this.performanceGuard.shouldRenderFrame()) {
        this.controls.update();
        const quality = this.performanceGuard.getQualitySettings();
        const useComposer =
          !this.isSoftwareGl &&
          !this.postProcessingFailed &&
          this.composer !== null &&
          quality.qualityMode !== 'eco';
        if (useComposer && this.composer) {
          try {
            if (this.renderPass) this.renderPass.camera = this.activeCamera;
            if (this.gtaoPass) this.gtaoPass.camera = this.activeCamera;
            this.composer.render();
          } catch (err) {
            console.warn(
              '[FusionSceneManager] Composer render failed — falling back to direct WebGL renderer:',
              err,
            );
            this.disposePostProcessing();
            this.postProcessingFailed = true;
            this.renderer.render(this.scene, this.activeCamera);
          }
        } else {
          this.renderer.render(this.scene, this.activeCamera);
        }
        this.labelRenderer.render(this.scene, this.activeCamera);
        this.performanceGuard.recordFrameAndAdapt(this.renderer, this.keyLight);
      }

      this.animationFrameId = requestAnimationFrame(loop);
    };
    loop();
  }

  public dispose(): void {
    this.isDisposed = true;
    if (this.windowPointerUpHandler) {
      window.removeEventListener('pointerup', this.windowPointerUpHandler);
      this.windowPointerUpHandler = null;
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    if (this.contextLostHandler) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.contextLostHandler);
      this.contextLostHandler = null;
    }
    if (this.contextRestoredHandler) {
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.contextRestoredHandler);
      this.contextRestoredHandler = null;
    }

    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
    }

    this.transformControls.detach();
    this.transformControls.dispose();
    this.clearMeasureOverlays();
    disposeObject3D(this.scene, { preserveTextures: this.getPreservedTextures() });

    this.backgroundTexture?.dispose();
    this.studioEnvTexture?.dispose();
    this.zebraEnvMap?.dispose();
    for (const tex of this.textureCache.values()) {
      tex.dispose();
    }
    this.textureCache.clear();
    for (const lMat of this.edgeMaterials) {
      lMat.dispose();
    }
    this.edgeMaterials.length = 0;
    this.disposePostProcessing();
    this.controls.dispose();
    this.renderer.dispose();
    if (this.labelRenderer.domElement.parentElement) {
      this.labelRenderer.domElement.parentElement.removeChild(this.labelRenderer.domElement);
    }
    if (this.renderer.domElement.parentElement) {
      this.renderer.domElement.parentElement.removeChild(this.renderer.domElement);
    }
  }
}
