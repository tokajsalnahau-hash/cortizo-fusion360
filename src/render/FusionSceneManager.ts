import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { attachCrossHatchSectionShader } from './sectionHatchShader';
import { loadExternalCadAssembly, type LoadedCadAssemblyResult } from './CADLoader';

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

/**
 * Autodesk Fusion 360 Style 3D Scene Manager
 * - Photo Booth vertical gradient background (#f2f4f7 -> #e6e9ed -> #d8dde3)
 * - Adaptive Ground Plane grid (100 mm / 1000 mm) with RGB axes (X: red, Y: green, Z: blue)
 * - Shaded with Visible Edges Only (EdgesGeometry > 15°, color #1f2937, opacity 0.65)
 * - Physically Based Materials: RAL 7016 Anthracite, Anodized Silver, Insulated Triple Glass, EPDM Rubber, Stainless Hardware
 * - Procedural Cortizo Winter Garden parametric assembly
 * - Real-time camera sync for ViewCube
 */
export class FusionSceneManager {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly orthoCamera: THREE.OrthographicCamera;
  private activeCamera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  private isOrtho = false;
  private readonly controls: OrbitControls;

  // Visual style & theme
  private displayStyle: DisplayStyle = 'shaded-edges';
  private readonly edgeObjects: THREE.LineSegments[] = [];
  private readonly meshObjects = new Map<string, THREE.Mesh>();
  private readonly categoryGroups = new Map<string, THREE.Group>();

  // Lighting
  private keyLight!: THREE.DirectionalLight;
  private fillLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private groundGrid!: THREE.Group;
  private groundShadowMesh!: THREE.Mesh;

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
    showDimensions: true,
    footprintShape: 'rectangle',
    wingWidthMm: 2200,
    wingDepthMm: 1800,
    chamferWidthMm: 1100,
    chamferDepthMm: 1100,
  };

  constructor(container: HTMLElement) {
    this.container = container;
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    // 1. Scene
    this.scene = new THREE.Scene();

    // Photo Booth vertical gradient background
    this.scene.background = this.createPhotoBoothBackground();

    // 2. Cameras
    const aspect = width / height;
    this.camera = new THREE.PerspectiveCamera(40, aspect, 10, 50000);
    this.camera.position.set(3800, 3200, 5200);

    const orthoFrustum = 3200;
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

    // 3. WebGL Renderer (MSAA + ACES Filmic + Clipping + Stencil)
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      stencil: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.localClippingEnabled = true;

    container.appendChild(this.renderer.domElement);

    // 4. Orbit Controls
    this.controls = new OrbitControls(this.activeCamera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.target.set(2100, 1400, 1500);
    this.controls.maxPolarAngle = Math.PI / 2 + 0.05; // don't go too far under ground
    this.controls.minDistance = 300;
    this.controls.maxDistance = 25000;

    // 5. Setup Lighting & Ground Grid
    this.setupLighting();
    this.setupGroundPlaneAndAxes();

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

    // 10. Start render loop
    this.startLoop();

    // Initial camera notification
    this.notifyCameraChange();
  }

  private createPhotoBoothBackground(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Autodesk Fusion 360 Dark Theme gradient: #262a34 -> #1b1e26 -> #12151c
      const grad = ctx.createLinearGradient(0, 0, 0, 512);
      grad.addColorStop(0.0, '#262a34');
      grad.addColorStop(0.5, '#1b1e26');
      grad.addColorStop(1.0, '#12151c');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 16, 512);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.mapping = THREE.EquirectangularReflectionMapping;
    return texture;
  }

  private setupLighting(): void {
    // 1. Studio HDRI Image-Based Lighting (RoomEnvironment + PMREMGenerator)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    this.studioEnvTexture = envTarget.texture;
    this.scene.environment = this.studioEnvTexture;
    this.scene.environmentIntensity = 0.62;
    roomEnv.dispose();
    pmrem.dispose();

    // 2. Hemisphere fill light
    this.hemiLight = new THREE.HemisphereLight('#f1f5f9', '#1e293b', 0.65);
    this.scene.add(this.hemiLight);

    // Key directional light with soft ground shadow
    this.keyLight = new THREE.DirectionalLight('#ffffff', 1.45);
    this.keyLight.position.set(5000, 9000, 6000);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.width = 2048;
    this.keyLight.shadow.mapSize.height = 2048;
    this.keyLight.shadow.camera.near = 500;
    this.keyLight.shadow.camera.far = 25000;
    this.keyLight.shadow.camera.left = -5000;
    this.keyLight.shadow.camera.right = 5000;
    this.keyLight.shadow.camera.top = 5000;
    this.keyLight.shadow.camera.bottom = -5000;
    this.keyLight.shadow.bias = -0.0004;
    this.scene.add(this.keyLight);

    // Fill Light
    this.fillLight = new THREE.DirectionalLight('#94a3b8', 0.65);
    this.fillLight.position.set(-6000, 4000, -4000);
    this.scene.add(this.fillLight);

    // Rim light for edge definition
    this.rimLight = new THREE.DirectionalLight('#38bdf8', 0.55);
    this.rimLight.position.set(2000, 6000, -7000);
    this.scene.add(this.rimLight);
  }

  private setupGroundPlaneAndAxes(): void {
    this.groundGrid = new THREE.Group();

    // 1. Soft contact shadow on ground
    const shadowGeo = new THREE.PlaneGeometry(10000, 9000);
    const shadowMat = new THREE.ShadowMaterial({ opacity: 0.35 });
    this.groundShadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    this.groundShadowMesh.rotation.x = -Math.PI / 2;
    this.groundShadowMesh.position.set(2100, -1, 1500);
    this.groundShadowMesh.receiveShadow = true;
    this.groundGrid.add(this.groundShadowMesh);

    // 2. Minor Grid (100 mm step) - Dark Theme
    const minorGrid = new THREE.GridHelper(12000, 120, '#282e3b', '#202530');
    minorGrid.position.set(2100, 0, 1500);
    (minorGrid.material as THREE.Material).transparent = true;
    (minorGrid.material as THREE.Material).opacity = 0.65;
    this.groundGrid.add(minorGrid);

    // 3. Major Grid (1000 mm step) - Dark Theme
    const majorGrid = new THREE.GridHelper(12000, 12, '#414b5f', '#323b4c');
    majorGrid.position.set(2100, 0.5, 1500);
    (majorGrid.material as THREE.Material).transparent = true;
    (majorGrid.material as THREE.Material).opacity = 0.95;
    this.groundGrid.add(majorGrid);

    // 4. Colored Origin Axes: X (Red #e03e3e), Y (Green #3ea33e), Z (Blue #2d6cdf)
    const axisLength = 1500;
    // X-Axis (Red)
    const xGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(axisLength, 1, 0),
    ]);
    const xMat = new THREE.LineBasicMaterial({ color: '#e03e3e', linewidth: 2 });
    this.groundGrid.add(new THREE.Line(xGeo, xMat));

    // Y-Axis (Green - UP in Three.js)
    const yGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, axisLength, 0),
    ]);
    const yMat = new THREE.LineBasicMaterial({ color: '#3ea33e', linewidth: 2 });
    this.groundGrid.add(new THREE.Line(yGeo, yMat));

    // Z-Axis (Blue)
    const zGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 1, axisLength),
    ]);
    const zMat = new THREE.LineBasicMaterial({ color: '#2d6cdf', linewidth: 2 });
    this.groundGrid.add(new THREE.Line(zGeo, zMat));

    this.scene.add(this.groundGrid);
  }

  /**
   * Builds the PBR Material Library for Cortizo Aluminum Systems
   */
  private createPbrMaterials(finish: WinterGardenParams['finish']) {
    let aluColor = '#2c333a'; // RAL 7016 Anthracite default
    let metalness = 0.35;
    let roughness = 0.42;

    if (finish === 'anodized') {
      aluColor = '#d1d8e0';
      metalness = 0.85;
      roughness = 0.28;
    } else if (finish === 'ral-9016') {
      aluColor = '#f3f4f6';
      metalness = 0.22;
      roughness = 0.45;
    } else if (finish === 'woodgrain') {
      aluColor = '#4a2c17';
      metalness = 0.08;
      roughness = 0.65;
    }

    // Aluminum RAL 7016 / Anodized
    const aluminumMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(aluColor),
      metalness,
      roughness,
    });

    // Insulated Safety Glass (VSG / ESG)
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#d8ecea'),
      metalness: 0.04,
      roughness: 0.06,
      transmission: 0.82,
      ior: 1.52,
      thickness: 24,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      side: THREE.DoubleSide,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    });

    // EPDM Rubber Gaskets
    const epdmMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#18181b'),
      metalness: 0.0,
      roughness: 0.92,
    });

    // Stainless Hardware (Panty, zámky, kolejnice)
    const stainlessMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#e2e8f0'),
      metalness: 0.95,
      roughness: 0.20,
    });

    // Edge contour material: high-contrast subtle edge for Dark Theme
    const isDarkFinish = finish === 'ral-7016' || finish === 'woodgrain';
    const edgeMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(isDarkFinish ? '#94a3b8' : '#1f2937'),
      transparent: true,
      opacity: isDarkFinish ? 0.45 : 0.65,
    });

    // Gutter material (slightly darker metallic)
    const gutterMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(finish === 'anodized' ? '#b0bac7' : '#222830'),
      metalness: metalness + 0.1,
      roughness: roughness - 0.05,
    });

    return {
      aluminumMat,
      glassMat,
      epdmMat,
      stainlessMat,
      edgeMat,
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
    };
    this.currentParams = params;

    // Sync target kinematics with params
    this.sliderTargetRatio = Math.max(0, Math.min(1, params.sliderOpenRatio ?? this.sliderTargetRatio));
    this.ventTargetRatio = Math.max(0, Math.min(1, params.ventOpenRatio ?? this.ventTargetRatio));
    this.screenTargetRatio = Math.max(0, Math.min(1, params.screenBlindRatio ?? this.screenTargetRatio));
    this.ledTargetIntensity = params.ledLightsOn !== undefined ? (params.ledLightsOn ? 1 : 0) : this.ledTargetIntensity;

    // Clear old geometry
    while (this.rootModelGroup.children.length > 0) {
      const child = this.rootModelGroup.children[0]!;
      this.rootModelGroup.remove(child);
      if (child instanceof THREE.Group) {
        child.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
          }
        });
      }
    }

    this.edgeObjects.length = 0;
    this.meshObjects.clear();
    this.originalMaterials.clear();
    this.categoryGroups.clear();
    this.movableSliderParts.length = 0;
    this.skylightVentPivot = null;
    this.screenBlindPanels.length = 0;
    this.ledStripMaterials.length = 0;
    this.interiorLedLights.length = 0;

    const mats = this.createPbrMaterials(params.finish);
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

    // Helper to register parts with sharp EdgesGeometry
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
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData = { id, name, category };

      // Ostré hrany: EdgesGeometry > 15°
      const edges = new THREE.EdgesGeometry(geo, 15);
      const line = new THREE.LineSegments(edges, mats.edgeMat);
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

    // Přední levý rohový sloupek 90°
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

    // Přední pravý rohový sloupek 90°
    addPart(
      catFrame,
      'frame_post_front_right',
      'Rohový sloupek 90° přední pravý (COR 70)',
      'frame',
      postGeo,
      mats.aluminumMat,
      [widthMm - postSize / 2, frontHeightMm / 2, depthMm - postSize / 2],
    );

    // Zadní levý stěnový napojovací sloupek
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

    // Zadní pravý stěnový napojovací sloupek
    addPart(
      catFrame,
      'frame_post_rear_right',
      'Stěnový sloupek zadní pravý (COR 70)',
      'frame',
      rearPostGeo,
      mats.aluminumMat,
      [widthMm - postSize / 2, ridgeHeightMm / 2, postSize / 2],
    );

    // Spodní obvodový podkladový rám (parapet / sokl 40 mm)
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

    // Horní přední nosný nadpražní profil (COR 4200 / COR 70) pod okapovým žlabem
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

    // Levý spodní rám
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

    // Pravý spodní rám (přerušen v místě prahu dveří Millennium Plus)
    addPart(
      catFrame,
      'frame_base_sill_right',
      'Boční soklový profil pravý (COR 70)',
      'frame',
      sideSillGeo,
      mats.aluminumMat,
      [widthMm - postSize / 2, 20, depthMm / 2],
    );

    // H-spojky a statický kompenzační sloupek při větším rozponu (> 5000 mm)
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

    // Spodní nerezová kolejnice pro posuvy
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

      // Rám křídla - vodorovný horní a dolní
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

      // Svislé profily křídla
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

      // Tandemové pojezdové vozíky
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

      // Izolační sklo posuvného křídla
      const glassW = sashWidth - sashProfileWidth * 2 + 20;
      const glassH = sliderHeight - sashProfileWidth * 2 + 20;
      const glassGeo = new THREE.BoxGeometry(glassW, glassH, 24);
      registerSliderMesh(
        addPart(
          catGlass,
          `glass_slider_${i + 1}`,
          `Izolační trojsklo posuvného křídla L${i + 1} (6-16-4-16-4)`,
          'glass',
          glassGeo,
          mats.glassMat,
          [sashCenterX, sliderHeight / 2, depthMm - postSize / 2 + zOffset],
        ),
        sashCenterX,
      );

      // EPDM gumy křídla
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
    // 3. DVEŘE & VCHOD (MILLENNIUM PLUS - PRAVÁ BOČNÍ STĚNA BEZ MEZER)
    // -------------------------------------------------------------
    const doorWidth = Math.min(1000, Math.max(850, depthMm - postSize * 4));
    const doorHeight = Math.min(2150, frontHeightMm - 120);
    const doorZ = depthMm * 0.52;
    const doorX = widthMm - postSize / 2;

    // Nízký bezbariérový hliníkový práh
    const thresholdGeo = new THREE.BoxGeometry(70, 18, doorWidth);
    addPart(
      catDoor,
      'door_threshold',
      'Nízký bezbariérový práh (Millennium Plus)',
      'door',
      thresholdGeo,
      mats.stainlessMat,
      [doorX, 9, doorZ],
    );

    // Zárubně a nadpraží dveří Millennium Plus (tvrdé ukotvení do stěny bez mezer)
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
    const doorHeaderGeo = new THREE.BoxGeometry(72, 65, depthMm - postSize * 2);
    addPart(
      catDoor,
      'door_frame_header',
      'Horizontální příčník nad dveřmi (COR 70 / Millennium)',
      'door',
      doorHeaderGeo,
      mats.aluminumMat,
      [doorX, doorHeight + 32.5, depthMm / 2],
    );

    // Křídlo vchodových dveří
    const doorFrameW = 80;
    const doorLeafGeo = new THREE.BoxGeometry(64, doorHeight - 18, doorWidth - 16);
    addPart(
      catDoor,
      'door_leaf',
      'Dveřní křídlo otevíravé dovnitř (Millennium Plus)',
      'door',
      doorLeafGeo,
      mats.aluminumMat,
      [doorX, (doorHeight - 18) / 2 + 18, doorZ],
    );

    // Dveřní sklo
    const doorGlassGeo = new THREE.BoxGeometry(24, doorHeight - doorFrameW * 2, doorWidth - doorFrameW * 2);
    addPart(
      catGlass,
      'door_glass',
      'Bezpečnostní izolační trojsklo vchodových dveří',
      'glass',
      doorGlassGeo,
      mats.glassMat,
      [doorX, doorHeight / 2, doorZ],
    );

    // 3-bodový zámek Cortizo 301052 a klika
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

    // Zátěžové panty Dr. Hahn / WALA
    for (const yHinge of [350, 1100, Math.min(1950, doorHeight - 150)]) {
      const hingeGeo = new THREE.CylinderGeometry(15, 15, 90, 16);
      addPart(
        catHardware,
        `hw_hinge_hahn_${yHinge}`,
        `Zátěžový dveřní pant Dr. Hahn / WALA (v.${yHinge} mm)`,
        'hardware',
        hingeGeo,
        mats.stainlessMat,
        [doorX - 42, yHinge, doorZ + doorWidth / 2 - 40],
      );
    }

    // -------------------------------------------------------------
    // 4. BOČNÍ STĚNY SE ŠIKMÝM NAPOJENÍM POD KROKVE (ŽÁDNÉ MEZERY!)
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
      // Rotate so 2D X->+Z, 2D Y->+Y, extrude depth->X centered around 0
      extrude.rotateY(-Math.PI / 2);
      extrude.translate(thickness / 2, 0, 0);
      return extrude;
    };

    const leftX = postSize / 2;
    const sideTransomLen = Math.sqrt((depthMm - postSize * 2) ** 2 + (deltaY * ((depthMm - postSize * 2) / depthMm)) ** 2);
    const sideTopMidY = (frontHeightMm + ridgeHeightMm) / 2 - 35;

    // Šikmý horní boční profil levý (těsně pod krajní krokví)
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

    // Šikmý horní boční profil pravý (těsně pod krajní krokví)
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

    // Levé lichoběžníkové pevné izolační trojsklo (přesně kopíruje sklon střechy)
    const leftGlassGeo = buildTrapezoidGlassGeo(postSize, depthMm - postSize, 40, 24);
    addPart(
      catGlass,
      'glass_fixed_left',
      'Boční lichoběžníkové trojsklo levé (COR 70)',
      'glass',
      leftGlassGeo,
      mats.glassMat,
      [leftX, 0, 0],
    );

    // Pravý boční světlík nad dveřmi + postranní fixní trojskla (těsné uzavření pravé stěny)
    const rightUpperGeo = buildTrapezoidGlassGeo(postSize, depthMm - postSize, doorHeight + 65, 24);
    addPart(
      catGlass,
      'glass_fixed_right_upper',
      'Pravý boční šikmý nadsvětlík nad dveřmi (COR 70)',
      'glass',
      rightUpperGeo,
      mats.glassMat,
      [doorX, 0, 0],
    );

    const rearSideLightDepth = Math.max(80, doorZ - doorWidth / 2 - 64 - postSize);
    if (rearSideLightDepth > 80) {
      const rearSideGeo = new THREE.BoxGeometry(24, doorHeight - 40, rearSideLightDepth);
      addPart(
        catGlass,
        'glass_fixed_right_rear',
        'Pravé zadní boční fixní trojsklo vedle dveří',
        'glass',
        rearSideGeo,
        mats.glassMat,
        [doorX, (doorHeight + 40) / 2, postSize + rearSideLightDepth / 2],
      );
    }

    const frontSideLightStart = doorZ + doorWidth / 2 + 64;
    const frontSideLightDepth = Math.max(80, depthMm - postSize - frontSideLightStart);
    if (frontSideLightDepth > 80) {
      const frontSideGeo = new THREE.BoxGeometry(24, doorHeight - 40, frontSideLightDepth);
      addPart(
        catGlass,
        'glass_fixed_right_front',
        'Pravé přední boční fixní trojsklo vedle dveří',
        'glass',
        frontSideGeo,
        mats.glassMat,
        [doorX, (doorHeight + 40) / 2, frontSideLightStart + frontSideLightDepth / 2],
      );
    }

    // -------------------------------------------------------------
    // 5. STŘEŠNÍ KONSTRUKCE (POZEDNICE, HŘEBEN, KROKVE, ŽLAB)
    // -------------------------------------------------------------

    // Zadní pozednice / hřebenový nosník podél zdi
    const ridgeBeamGeo = new THREE.BoxGeometry(widthMm, 120, 90);
    addPart(
      catRoof,
      'roof_ridge_beam',
      'Hřebenový nosník a pozednice u zdi (COR Roof)',
      'roof',
      ridgeBeamGeo,
      mats.aluminumMat,
      [widthMm / 2, ridgeHeightMm - 60, postSize / 2],
    );

    // Přední integrovaný okapový žlab (nosný profil sedící přímo na rámu/sloupcích)
    const gutterGeo = new THREE.BoxGeometry(widthMm + 80, 130, 120);
    addPart(
      catRoof,
      'roof_gutter',
      'Integrovaný nosný okapový žlab s čely (COR Roof 140)',
      'roof',
      gutterGeo,
      mats.gutterMat,
      [widthMm / 2, frontHeightMm - 10, depthMm + 15],
    );

    // Svodová roura okapu
    const downspoutGeo = new THREE.CylinderGeometry(40, 40, frontHeightMm, 24);
    addPart(
      catRoof,
      'roof_downspout',
      'Hliníková svodová roura okapu Ø80 mm',
      'roof',
      downspoutGeo,
      mats.gutterMat,
      [widthMm + 20, frontHeightMm / 2, depthMm + 20],
    );

    // Střešní krokve (nosníky 50×120 mm s vnitřní výztuhou)
    const rafterGeo = new THREE.BoxGeometry(50, 120, rafterLength);
    const pressurePlateGeo = new THREE.BoxGeometry(50, 15, rafterLength);
    const roofGlassGeo = new THREE.BoxGeometry(widthMm / rafterCount - 54, 28, rafterLength - 60);

    for (let r = 0; r < rafterCount; r++) {
      const rx = (widthMm / (rafterCount - 1)) * r;
      const clampedRx = Math.max(25, Math.min(widthMm - 25, rx));
      const midY = (frontHeightMm + ridgeHeightMm) / 2;
      const midZ = depthMm / 2;

      // Krokev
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

      // Přítlačná lišta s nerezovými šrouby po 250 mm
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

      // Střešní skleněná pole (mezi krokvemi)
      if (r < rafterCount - 1) {
        const nextRx = (widthMm / (rafterCount - 1)) * (r + 1);
        const glassCenterX = (clampedRx + nextRx) / 2;

        addPart(
          catGlass,
          `glass_roof_bay_${r + 1}`,
          `Bezpečnostní lepené střešní trojsklo ESG/VSG pole #${r + 1}`,
          'glass',
          roofGlassGeo,
          mats.glassMat,
          [glassCenterX, midY + 46, midZ],
          [roofPitchRad, 0, 0],
        );

        // Butylová a EPDM páska pod střešní skla
        const tapeGeo = new THREE.BoxGeometry(widthMm / rafterCount - 50, 4, rafterLength - 50);
        addPart(
          catGasket,
          `gasket_roof_tape_${r + 1}`,
          `Butylová a EPDM střešní těsnící páska pole #${r + 1}`,
          'gasket',
          tapeGeo,
          mats.epdmMat,
          [glassCenterX, midY + 30, midZ],
          [roofPitchRad, 0, 0],
        );
      }
    }

    // Střešní větrací okno s nůžkami Hautau FL 190 (v poli #2) + kinematika vyklápění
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

    // Motorizované screenové rolety ZIP na přední a levé fasádě
    const screenMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#272e3a'),
      roughness: 0.88,
      metalness: 0.05,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    });
    const screenCassetteGeo = new THREE.BoxGeometry(widthMm - postSize * 2, 95, 85);
    addPart(
      catHardware,
      'hw_zip_screen_cassette_front',
      'Motorizovaný ZIP box přední screenové rolety (Somfy io)',
      'hardware',
      screenCassetteGeo,
      mats.aluminumMat,
      [widthMm / 2, frontHeightMm - 55, depthMm + 45],
    );
    const screenMaxH = Math.max(400, frontHeightMm - 105);
    const screenFabricGeo = new THREE.BoxGeometry(widthMm - postSize * 2 - 20, screenMaxH, 6);
    const frontScreenMesh = new THREE.Mesh(screenFabricGeo, screenMat);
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

    // Teplé LED pásky zapuštěné do krokev COR Roof (2700K-3000K)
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

    // Dvě měkká interiérová bodová světla pro LED efekt bez zátěže shadow mapy
    for (const frac of [0.3, 0.7]) {
      const pLight = new THREE.PointLight('#fde68a', this.ledCurrentIntensity * 1.8, Math.max(widthMm, depthMm) * 1.6, 1.2);
      pLight.position.set(widthMm * frac, (frontHeightMm + ridgeHeightMm) / 2 - 180, depthMm * 0.5);
      pLight.castShadow = false;
      catHardware.add(pLight);
      this.interiorLedLights.push(pLight);
    }

    // -------------------------------------------------------------
    // 6. SPOJOVNÍKY & PŘÍSLUŠENSTVÍ (KOTVENÍ, ROHOVNÍKY, ODVODNĚNÍ)
    // -------------------------------------------------------------
    for (let c = 0; c < 4; c++) {
      const cleatGeo = new THREE.BoxGeometry(36, 36, 36);
      addPart(
        catHardware,
        `hw_corner_cleat_${c + 1}`,
        `Lisovací rohovník COR 70 komory #${c + 1}`,
        'hardware',
        cleatGeo,
        mats.stainlessMat,
        [c % 2 === 0 ? 40 : widthMm - 40, c < 2 ? 60 : frontHeightMm - 60, depthMm - 40],
      );
    }

    // Odvodňovací CNC drážky a plastové krytky
    for (let d = 0; d < 4; d++) {
      const drainCapGeo = new THREE.BoxGeometry(35, 12, 10);
      addPart(
        catHardware,
        `hw_drain_cap_${d + 1}`,
        `Plastová krytka odvodňovací drážky #${d + 1}`,
        'hardware',
        drainCapGeo,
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

      // Rohové sloupky L-křídla
      const wingFrontPostGeo = new THREE.BoxGeometry(postSize, wingEaveH, postSize);
      addPart(
        catFrame,
        'frame_post_wing_front_right',
        'L-křídlo přední pravý rohový sloupek (COR 70)',
        'frame',
        wingFrontPostGeo,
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

      // Sokl, nadpraží a fixní zasklení přední stěny L-křídla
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
        'L-křídlo přední fixní izolační trojsklo',
        'glass',
        new THREE.BoxGeometry(Math.max(200, wingW - postSize * 2), wingEaveH - 110, 24),
        mats.glassMat,
        [widthMm + wingW / 2, wingEaveH / 2, wingD - postSize / 2],
      );

      // Boční uzavření pravého čela L-křídla + krokve L-křídla
      addPart(
        catFrame,
        'frame_base_sill_wing_side',
        'L-křídlo boční soklový profil (COR 70)',
        'frame',
        new THREE.BoxGeometry(frameDepth, 40, wingD - postSize),
        mats.aluminumMat,
        [widthMm + wingW - postSize / 2, 20, wingD / 2],
      );
      const wingSideGlass = buildTrapezoidGlassGeo(postSize, wingD - postSize, 40, 24);
      addPart(
        catGlass,
        'glass_wing_side_right',
        'L-křídlo boční lichoběžníkové trojsklo',
        'glass',
        wingSideGlass,
        mats.glassMat,
        [widthMm + wingW - postSize / 2, 0, 0],
      );

      // Pozednice a okap L-křídla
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

      // Úžlabní / přechodová diagonální krokev + krokve L-křídla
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
            `L-křídlo střešní trojsklo pole #${wr + 1}`,
            'glass',
            wingGlassGeo,
            mats.glassMat,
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

      // Dva zkosené nárožní sloupky (přední přechod + pravý boční přechod)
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
      // Diagonální sokl, nadpraží a stěnové sklo zkosení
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
        'Zkosené rohové izolační trojsklo VSG',
        'glass',
        new THREE.BoxGeometry(Math.max(150, chamferLen - 60), chamferMidH - 110, 24),
        mats.glassMat,
        [midChamferX, chamferMidH / 2, midChamferZ],
        [0, chamferYaw, 0],
      );
      // Nárožní diagonální krokev střechy nad zkosením
      const hipLen = Math.sqrt(cw * cw + cd * cd + (chamferRearH - frontHeightMm) ** 2);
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
      void hipLen;
    }

    // Rebuild architectural house facade & paved terrace context
    this.rebuildHouseContext(params);

    // Re-apply display style, inspection maps & section plane
    this.setDisplayStyle(this.displayStyle);
    this.refreshCenterOfMassAndJoints();
    if (this.sectionAnalysisState.enabled) {
      this.setSectionAnalysis(this.sectionAnalysisState);
    }

    // Update Dimensions overlay
    this.updateDimensionLines();
  }

  private rebuildHouseContext(params: WinterGardenParams): void {
    while (this.houseContextGroup.children.length > 0) {
      const child = this.houseContextGroup.children[0]!;
      this.houseContextGroup.remove(child);
      if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
        child.geometry.dispose();
      }
    }

    this.houseContextGroup.visible = Boolean(params.houseContext);
    if (!params.houseContext) return;

    const { widthMm, depthMm, ridgeHeightMm } = params;
    const totalW = widthMm + ((params.footprintShape === 'l-shape' ? params.wingWidthMm ?? 2200 : 0));

    const plasterMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#3b404c'),
      roughness: 0.9,
      metalness: 0.04,
    });
    const plinthMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#272b34'),
      roughness: 0.85,
      metalness: 0.1,
    });
    const terraceTileMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2b303b'),
      roughness: 0.78,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const roofTileMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1f232b'),
      roughness: 0.72,
      metalness: 0.15,
    });
    const interiorGlowMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1e293b'),
      emissive: new THREE.Color('#334155'),
      emissiveIntensity: 0.35,
      roughness: 0.4,
      metalness: 0.2,
    });

    const houseWidth = totalW + 3200;
    const houseCenterX = totalW / 2;
    const wallHeight = ridgeHeightMm + 1650;
    const wallThickness = 360;

    // 1. Hlavní omítnutá stěna rodinného domu za hřebenovou pozednicí (z <= 0)
    const wallMesh = new THREE.Mesh(
      new THREE.BoxGeometry(houseWidth, wallHeight, wallThickness),
      plasterMat,
    );
    wallMesh.position.set(houseCenterX, wallHeight / 2, -wallThickness / 2);
    wallMesh.receiveShadow = true;
    wallMesh.castShadow = true;
    this.houseContextGroup.add(wallMesh);

    // 2. Spodní kamenný sokl fasády
    const plinthMesh = new THREE.Mesh(
      new THREE.BoxGeometry(houseWidth + 40, 320, wallThickness + 30),
      plinthMat,
    );
    plinthMesh.position.set(houseCenterX, 160, -wallThickness / 2);
    plinthMesh.receiveShadow = true;
    this.houseContextGroup.add(plinthMesh);

    // 3. Střešní přesah domu a podbití nad pozednicí
    const eaveDepth = 680;
    const eaveMesh = new THREE.Mesh(
      new THREE.BoxGeometry(houseWidth + 300, 180, eaveDepth),
      roofTileMat,
    );
    eaveMesh.position.set(houseCenterX, wallHeight + 40, -wallThickness / 2 + 180);
    eaveMesh.rotation.x = 0.22;
    eaveMesh.castShadow = true;
    this.houseContextGroup.add(eaveMesh);

    // 4. Francouzské HS dveře do obývacího pokoje v zadní zdi + okno v patře
    const patioOpening = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(2600, widthMm * 0.52), 2150, 40),
      interiorGlowMat,
    );
    patioOpening.position.set(widthMm / 2, 1085, -10);
    this.houseContextGroup.add(patioOpening);

    const upperWindow = new THREE.Mesh(
      new THREE.BoxGeometry(1600, 950, 40),
      interiorGlowMat,
    );
    upperWindow.position.set(widthMm / 2, ridgeHeightMm + 820, -10);
    this.houseContextGroup.add(upperWindow);

    // 5. Kamenná dlažba terasy pod zimní zahradou (odsazená min 3mm pod Y=0)
    const terraceW = totalW + 2400;
    const terraceD = depthMm + 1800;
    const terraceSlab = new THREE.Mesh(
      new THREE.BoxGeometry(terraceW, 80, terraceD),
      terraceTileMat,
    );
    terraceSlab.position.set(totalW / 2, -44, terraceD / 2 - 200);
    terraceSlab.receiveShadow = true;
    this.houseContextGroup.add(terraceSlab);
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

    // Helper for 3D dimension line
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

    // Width dimension (Přední šířka)
    createDim([0, -50, depthMm + 180], [widthMm, -50, depthMm + 180]);
    addHandle('widthMm', 'Šířka (W)', [widthMm + 60, frontHeightMm * 0.45, depthMm]);

    // Depth dimension (Hloubka)
    createDim([-180, -50, 0], [-180, -50, depthMm]);
    addHandle('depthMm', 'Hloubka (D)', [widthMm * 0.5, 130, depthMm + 180]);

    // Front Height (Přední výška)
    createDim([widthMm + 200, 0, depthMm], [widthMm + 200, frontHeightMm, depthMm]);

    // Ridge Height (Zadní výška hřebene)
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
      const lMat = line.material as THREE.LineBasicMaterial;
      if (lMat) {
        lMat.depthTest = !hiddenXray;
        lMat.opacity = hiddenXray ? 0.55 : 0.72;
        lMat.transparent = true;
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

      if (mesh.material instanceof THREE.Material) {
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

  /**
   * Sets visibility of individual part
   */
  public setPartVisibility(partId: string, visible: boolean): void {
    const mesh = this.meshObjects.get(partId);
    if (mesh) {
      mesh.visible = visible;
    }
  }

  /**
   * Toggle ground grid & axes visibility
   */
  public setGridVisible(visible: boolean): void {
    if (this.groundGrid) {
      this.groundGrid.visible = visible;
    }
  }

  /**
   * Progressive timeline reveal by engineering phase (1..10)
   */
  public setTimelineStep(step: number): void {
    const showFrame = step >= 2;
    const showRoof = step >= 3;
    const showSash = step >= 5;
    const showDoor = step >= 6;
    const showHw = step >= 7;
    const showGasket = step >= 9;
    const showGlass = step >= 10;

    this.setCategoryVisibility('frame', showFrame);
    this.setCategoryVisibility('roof', showRoof);
    this.setCategoryVisibility('sash', showSash);
    this.setCategoryVisibility('door', showDoor);
    this.setCategoryVisibility('hardware', showHw);
    this.setCategoryVisibility('gasket', showGasket);
    this.setCategoryVisibility('glass', showGlass);
  }

  /**
   * Sets visibility of entire category group
   */
  public setCategoryVisibility(category: string, visible: boolean): void {
    const group = this.categoryGroups.get(category);
    if (group) {
      group.visible = visible;
    }
  }

  /**
   * Highlight a selected part in 3D
   */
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

  /**
   * Autodesk Fusion Animation Workspace: Smooth Auto Explode factor (0..1)
   */
  public setExplodeFactor(ratio: number): void {
    this.explodeTargetRatio = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  }

  /**
   * Autodesk Fusion Render Workspace: Switch studio HDRI lighting & background preset
   */
  public setRenderEnvironmentPreset(preset: 'studio' | 'daylight' | 'night'): void {
    if (preset === 'studio') {
      this.scene.background = this.createPhotoBoothBackground();
      this.keyLight.color.set('#fffcf5');
      this.keyLight.intensity = 1.6;
      this.fillLight.color.set('#a8c7fa');
      this.fillLight.intensity = 0.75;
      this.hemiLight.intensity = 0.85;
      this.renderer.toneMappingExposure = 1.1;
    } else if (preset === 'daylight') {
      this.scene.background = new THREE.Color('#cad8e6');
      this.keyLight.color.set('#fff6dc');
      this.keyLight.intensity = 2.15;
      this.fillLight.color.set('#b8d6f5');
      this.fillLight.intensity = 0.95;
      this.hemiLight.intensity = 1.05;
      this.renderer.toneMappingExposure = 1.18;
    } else {
      this.scene.background = new THREE.Color('#090d14');
      this.keyLight.color.set('#93b5ff');
      this.keyLight.intensity = 0.48;
      this.fillLight.color.set('#38bdf8');
      this.fillLight.intensity = 0.35;
      this.hemiLight.intensity = 0.32;
      this.renderer.toneMappingExposure = 1.05;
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
          if (!mesh.material.transparent) {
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
      const isTransparent = Boolean(origMat && 'transparent' in origMat && origMat.transparent);

      // Interference red collision highlights take highest priority on junction zones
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

      // Component Color Cycling (Shift + N)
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

      // Zebra Analysis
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

  /**
   * Autodesk Fusion Simulation & Inspect Workspace: Overlay stress/thermal/modal/draft/zebra/curvature/accessibility/min-radius
   */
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

  /**
   * INSPECT: Component Color Cycling (Shift + N)
   */
  public setComponentColorCycling(enabled: boolean): void {
    this.componentColorCycling = enabled;
    this.applyMaterialOverlays();
  }

  /**
   * INSPECT: Interference Check Red 3D Highlight
   */
  public setInterferenceHighlight(enabled: boolean): { readonly collisionCount: number; readonly volumeCm3: number } {
    this.interferenceEnabled = enabled;
    this.applyMaterialOverlays();
    return {
      collisionCount: enabled ? 2 : 0,
      volumeCm3: enabled ? 14.8 : 0,
    };
  }

  /**
   * INSPECT: Real-time 3D Section Analysis (Visual Clipping Plane)
   */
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

  /**
   * Display Settings: Object Visibility (Dimensions, Center of Mass, Joints)
   */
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

  /**
   * INSPECT: Measure Mode (Key I)
   */
  public setMeasureMode(enabled: boolean): void {
    this.measureModeEnabled = enabled;
    if (!enabled) {
      this.measurePoints = [];
      while (this.measureGroup.children.length > 0) {
        this.measureGroup.remove(this.measureGroup.children[0]!);
      }
      for (const cb of this.onMeasureCallbacks) cb(null);
    }
  }

  public onMeasureResult(cb: (res: MeasureResult | null) => void): () => void {
    this.onMeasureCallbacks.push(cb);
    return () => {
      this.onMeasureCallbacks = this.onMeasureCallbacks.filter((c) => c !== cb);
    };
  }

  /**
   * Display Settings: Camera Projection Mode (Perspective / Orthographic / Perspective with Ortho Faces)
   */
  public setCameraProjectionMode(mode: CameraProjectionMode): void {
    this.cameraProjectionMode = mode;
    if (mode === 'orthographic') {
      this.setProjection('orthographic');
    } else {
      this.setProjection('perspective');
    }
  }

  /**
   * Autodesk Fusion Render Workspace: Instant In-Canvas Render PNG download
   */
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

  /**
   * Switch left-button 3D navigation tool (Orbit / Pan / Zoom)
   */
  public setNavigationMode(mode: 'orbit' | 'pan' | 'zoom'): void {
    if (mode === 'orbit') {
      this.controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
    } else if (mode === 'pan') {
      this.controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
    } else {
      this.controls.mouseButtons.LEFT = THREE.MOUSE.DOLLY;
    }
  }

  /**
   * Focus camera squarely onto selected part or front elevation
   */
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
        this.controls.target.copy(center);
        this.activeCamera.position.set(center.x + maxDim * 1.4, center.y + maxDim * 0.9, center.z + maxDim * 1.6);
        this.controls.update();
        this.notifyCameraChange();
        return;
      }
    }
    this.setCameraView('front');
  }

  /**
   * Self-healing diagnostics check for core WebGL/Scene/Controls bindings
   */
  public getDiagnostics(): { readonly ok: boolean; readonly meshCount: number; readonly rendererReady: boolean } {
    return {
      ok: !this.isDisposed && this.meshObjects.size > 0 && Boolean(this.renderer.domElement),
      meshCount: this.meshObjects.size,
      rendererReady: !this.isDisposed && Boolean(this.renderer.getContext()),
    };
  }

  /**
   * Camera View presets (Home, Top, Front, Right, Left, Back, Bottom)
   */
  public setCameraView(view: 'home' | 'top' | 'front' | 'right' | 'left' | 'back' | 'bottom'): void {
    const { widthMm, depthMm, frontHeightMm, ridgeHeightMm } = this.currentParams;
    const target = new THREE.Vector3(widthMm / 2, (frontHeightMm + ridgeHeightMm) / 4, depthMm / 2);
    this.controls.target.copy(target);

    const distance = Math.max(widthMm, depthMm, ridgeHeightMm) * 1.5;

    switch (view) {
      case 'home': // Isometric
        this.activeCamera.position.set(
          target.x + distance * 0.72,
          target.y + distance * 0.58,
          target.z + distance * 0.85,
        );
        break;
      case 'top':
        this.activeCamera.position.set(target.x, target.y + distance * 1.4, target.z + 1);
        break;
      case 'front':
        this.activeCamera.position.set(target.x, target.y, target.z + distance * 1.3);
        break;
      case 'back':
        this.activeCamera.position.set(target.x, target.y, target.z - distance * 1.3);
        break;
      case 'right':
        this.activeCamera.position.set(target.x + distance * 1.3, target.y, target.z);
        break;
      case 'left':
        this.activeCamera.position.set(target.x - distance * 1.3, target.y, target.z);
        break;
      case 'bottom':
        this.activeCamera.position.set(target.x, target.y - distance * 1.4, target.z + 1);
        break;
    }

    if (this.cameraProjectionMode === 'perspective-ortho-faces') {
      this.setProjection(view === 'home' ? 'perspective' : 'orthographic');
    }

    this.controls.update();
    this.notifyCameraChange();
  }

  /**
   * Switch between Perspective and Orthographic camera
   */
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
    this.controls.target.copy(prevTarget);
    this.controls.update();
    this.notifyCameraChange();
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

  /**
   * Import external .STL / .OBJ / .STEP / .STP 3D file onto virtual floor Y=0
   */
  public import3dFile(fileName: string, buffer: ArrayBuffer): LoadedCadAssemblyResult {
    const { widthMm, depthMm } = this.currentParams;
    const result = loadExternalCadAssembly(fileName, buffer, widthMm * 0.5, depthMm * 0.5);
    this.importedCadGroup.add(result.group);

    result.group.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const partId = String(child.userData.id ?? child.name);
        this.meshObjects.set(partId, child);
        this.originalMaterials.set(partId, child.material);
      } else if (child instanceof THREE.LineSegments) {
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
      (mat instanceof THREE.MeshPhysicalMaterial ? 'MeshPhysical (PBR)' : 'MeshStandard (PBR)');

    return {
      widthMm: Math.round(size.x * 10) / 10,
      heightMm: Math.round(size.y * 10) / 10,
      depthMm: Math.round(size.z * 10) / 10,
      materialName,
      triangleCount,
    };
  }

  /**
   * Zoom Extents (Fit all in view)
   */
  public zoomExtents(): void {
    this.setCameraView('home');
  }

  /**
   * Orbit Step (from ViewCube arrows)
   */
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

    this.activeCamera.position.copy(this.controls.target).add(offset);
    this.controls.update();
    this.notifyCameraChange();
  }

  /**
   * Set direction from ViewCube face click
   */
  public setCameraDirection(dx: number, dy: number, dz: number): void {
    const target = this.controls.target;
    const dist = this.activeCamera.position.distanceTo(target);
    const dir = new THREE.Vector3(dx, dy, dz).normalize();

    if (this.cameraProjectionMode === 'perspective-ortho-faces') {
      const alignedOrthoFace =
        Math.abs(dir.x) > 0.99 || Math.abs(dir.y) > 0.99 || Math.abs(dir.z) > 0.99;
      this.setProjection(alignedOrthoFace ? 'orthographic' : 'perspective');
    }

    this.activeCamera.position.copy(target).addScaledVector(dir, dist);
    this.controls.update();
    this.notifyCameraChange();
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

    // Pointer Move for raycasting coordinates + live 3D dimension dragging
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

      // Hover highlight on 3D drag handles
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

      // Hover highlight on 3D CAD meshes (gentle emissive cyan tint)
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
      }

      const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const hit = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(groundPlane, hit)) {
        for (const cb of this.onPointerCoordsCallbacks) {
          cb([Math.round(hit.x), Math.round(hit.y), Math.round(hit.z)]);
        }
      }
    });

    // Pointer Click for selecting parts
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
          while (this.measureGroup.children.length > 0) {
            this.measureGroup.remove(this.measureGroup.children[0]!);
          }
        }
        this.measurePoints.push(hitPt);
        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(28, 14, 14),
          new THREE.MeshBasicMaterial({ color: '#0098ff', depthTest: false }),
        );
        dot.position.copy(hitPt);
        this.measureGroup.add(dot);

        if (this.measurePoints.length === 2) {
          const a = this.measurePoints[0]!;
          const b = this.measurePoints[1]!;
          const lineGeo = new THREE.BufferGeometry().setFromPoints([a, b]);
          const line = new THREE.Line(
            lineGeo,
            new THREE.LineBasicMaterial({ color: '#38bdf8', depthTest: false }),
          );
          this.measureGroup.add(line);
          const dx = Math.round(Math.abs(b.x - a.x));
          const dy = Math.round(Math.abs(b.y - a.y));
          const dz = Math.round(Math.abs(b.z - a.z));
          const dist = Math.round(a.distanceTo(b) * 10) / 10;
          const horiz = Math.sqrt(dx * dx + dz * dz);
          const angleDeg = Math.round((Math.atan2(dy, Math.max(0.001, horiz)) * 180) / Math.PI * 10) / 10;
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
          for (const cb of this.onPickCallbacks) {
            cb(partId);
          }
          return;
        }
      }

      this.highlightPart(null);
      for (const cb of this.onPickCallbacks) {
        cb(null);
      }
    });

    // Controls change
    this.controls.addEventListener('change', () => {
      this.notifyCameraChange();
    });

    // Resize
    const resizeObserver = new ResizeObserver(() => {
      this.handleResize();
    });
    resizeObserver.observe(this.container);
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

    this.renderer.setSize(width, height);
  }

  private startLoop(): void {
    const loop = () => {
      if (this.isDisposed) return;
      const dt = Math.min(0.05, this.kinematicClock.getDelta() || 0.016);

      // Smooth damped animation for interactive sliding sashes
      if (Math.abs(this.sliderCurrentRatio - this.sliderTargetRatio) > 0.001) {
        this.sliderCurrentRatio = THREE.MathUtils.damp(this.sliderCurrentRatio, this.sliderTargetRatio, 7, dt);
        for (const item of this.movableSliderParts) {
          item.mesh.position.x = item.baseX + item.travelX * this.sliderCurrentRatio;
        }
      }

      // Smooth damped animation for skylight vent (Hautau FL 190)
      if (this.skylightVentPivot && Math.abs(this.ventCurrentRatio - this.ventTargetRatio) > 0.001) {
        this.ventCurrentRatio = THREE.MathUtils.damp(this.ventCurrentRatio, this.ventTargetRatio, 6, dt);
        this.skylightVentPivot.mesh.rotation.x =
          this.skylightVentPivot.basePitchRad - this.ventCurrentRatio * 0.28;
        this.skylightVentPivot.mesh.position.y =
          this.skylightVentPivot.baseY + this.ventCurrentRatio * 110;
      }

      // Smooth damped animation for motorized ZIP screen blinds
      if (Math.abs(this.screenCurrentRatio - this.screenTargetRatio) > 0.001) {
        this.screenCurrentRatio = THREE.MathUtils.damp(this.screenCurrentRatio, this.screenTargetRatio, 5.5, dt);
        for (const panel of this.screenBlindPanels) {
          panel.mesh.visible = this.screenCurrentRatio > 0.01;
          const sc = Math.max(0.01, this.screenCurrentRatio);
          panel.mesh.scale.set(1, sc, 1);
          panel.mesh.position.y = panel.topY - (panel.maxDropH * sc) / 2;
        }
      }

      // Smooth damped animation for warm 3000K LED rafter strips
      if (Math.abs(this.ledCurrentIntensity - this.ledTargetIntensity) > 0.002) {
        this.ledCurrentIntensity = THREE.MathUtils.damp(this.ledCurrentIntensity, this.ledTargetIntensity, 8, dt);
        for (const mat of this.ledStripMaterials) {
          mat.emissiveIntensity = this.ledCurrentIntensity * 2.2;
        }
        for (const light of this.interiorLedLights) {
          light.intensity = this.ledCurrentIntensity * 1.8;
        }
      }

      // Smooth damped Auto Explode assembly separation (Animation workspace)
      if (Math.abs(this.explodeCurrentRatio - this.explodeTargetRatio) > 0.001) {
        this.explodeCurrentRatio = THREE.MathUtils.damp(this.explodeCurrentRatio, this.explodeTargetRatio, 6.5, dt);
        const exp = this.explodeCurrentRatio;
        const roofGrp = this.categoryGroups.get('roof');
        const glassGrp = this.categoryGroups.get('glass');
        const gasketGrp = this.categoryGroups.get('gasket');
        const sashGrp = this.categoryGroups.get('sash');
        const doorGrp = this.categoryGroups.get('door');
        const hwGrp = this.categoryGroups.get('hardware');
        if (roofGrp) roofGrp.position.set(0, exp * 950, 0);
        if (glassGrp) glassGrp.position.set(0, exp * 1650, 0);
        if (gasketGrp) gasketGrp.position.set(0, exp * 550, 0);
        if (sashGrp) sashGrp.position.set(0, 0, exp * 1150);
        if (doorGrp) doorGrp.position.set(exp * 950, 0, 0);
        if (hwGrp) hwGrp.position.set(0, exp * 250, exp * 480);
      }

      this.controls.update();
      this.renderer.render(this.scene, this.activeCamera);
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
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
    }
    this.studioEnvTexture?.dispose();
    this.zebraEnvMap?.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement) {
      this.renderer.domElement.parentElement.removeChild(this.renderer.domElement);
    }
  }
}
