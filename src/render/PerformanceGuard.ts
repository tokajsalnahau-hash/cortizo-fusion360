import * as THREE from 'three';

export type PerformanceQualityMode = 'high' | 'balanced' | 'eco';

export interface PerformanceTelemetry {
  readonly fps: number;
  readonly frameTimeMs: number;
  readonly triangles: number;
  readonly drawCalls: number;
  readonly pixelRatio: number;
  readonly shadowMapSize: number;
  readonly qualityMode: PerformanceQualityMode;
  readonly contextLost: boolean;
  readonly idleSleeping: boolean;
}

export interface DisposeObjectOptions {
  readonly preserveMaterials?: ReadonlySet<THREE.Material>;
  readonly preserveTextures?: ReadonlySet<THREE.Texture>;
}

const MATERIAL_TEXTURE_KEYS = [
  'map',
  'alphaMap',
  'aoMap',
  'bumpMap',
  'clearcoatMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap',
  'displacementMap',
  'emissiveMap',
  'envMap',
  'iridescenceMap',
  'iridescenceThicknessMap',
  'lightMap',
  'metalnessMap',
  'normalMap',
  'roughnessMap',
  'sheenColorMap',
  'sheenRoughnessMap',
  'specularColorMap',
  'specularIntensityMap',
  'thicknessMap',
  'transmissionMap',
] as const;

function disposeSingleMaterial(
  mat: THREE.Material,
  preserveMaterials?: ReadonlySet<THREE.Material>,
  preserveTextures?: ReadonlySet<THREE.Texture>,
): void {
  if (preserveMaterials?.has(mat)) return;

  const record = mat as unknown as Record<string, unknown>;
  for (const key of MATERIAL_TEXTURE_KEYS) {
    const tex = record[key];
    if (tex instanceof THREE.Texture && !preserveTextures?.has(tex)) {
      tex.dispose();
    }
  }
  mat.dispose();
}

/**
 * Rekurzivně uvolní veškerou VRAM paměť (BufferGeometry, Material, Textury) u všech potomků Object3D.
 * Zabraňuje GPU memory leakům při parametrickém přestavování 3D sestav.
 */
export function disposeObject3D(root: THREE.Object3D, options?: DisposeObjectOptions): void {
  const preserveMaterials = options?.preserveMaterials;
  const preserveTextures = options?.preserveTextures;

  root.traverse((obj) => {
    const candidate = obj as THREE.Object3D & {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };

    if (candidate.geometry && typeof candidate.geometry.dispose === 'function') {
      candidate.geometry.dispose();
    }

    if (candidate.material) {
      if (Array.isArray(candidate.material)) {
        for (const m of candidate.material) {
          disposeSingleMaterial(m, preserveMaterials, preserveTextures);
        }
      } else {
        disposeSingleMaterial(candidate.material, preserveMaterials, preserveTextures);
      }
    }
  });
}

/**
 * Inteligentní strážce CPU/GPU prostředků pro Three.js viewport:
 * - Render-on-Demand (0 % zátěž GPU při nečinnosti)
 * - Adaptivní škálování kvality (PixelRatio & ShadowMap při poklesu pod 25 FPS)
 * - Živá telemetrie pro diagnostický HUD
 */
export class PerformanceGuard {
  private qualityMode: PerformanceQualityMode = 'high';
  private pixelRatio: number;
  private shadowMapSize: number;
  private contextLost = false;
  private idleSleeping = true;

  private lowFpsStreak = 0;
  private highFpsStreak = 0;
  private smoothedFrameMs = 16.6;
  private lastTelemetryEmitMs = 0;
  private lastRenderEndMs = 0;

  private dirtyFramesRemaining = 2;
  private readonly activeReasons = new Set<string>();
  private readonly telemetryListeners = new Set<(snapshot: PerformanceTelemetry) => void>();

  private readonly isSoftwareGl: boolean;
  private readonly maxDevicePixelRatio: number;

  constructor(isSoftwareGl: boolean) {
    this.isSoftwareGl = isSoftwareGl;
    this.maxDevicePixelRatio = isSoftwareGl
      ? 1
      : Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
    this.pixelRatio = this.maxDevicePixelRatio;
    this.shadowMapSize = isSoftwareGl ? 512 : 2048;
  }

  public requestRender(extraFrames = 2): void {
    this.dirtyFramesRemaining = Math.max(this.dirtyFramesRemaining, extraFrames);
    this.idleSleeping = false;
  }

  public setContinuousReason(reason: string, active: boolean): void {
    if (active) {
      this.activeReasons.add(reason);
      this.idleSleeping = false;
    } else {
      this.activeReasons.delete(reason);
    }
  }

  public shouldRenderFrame(): boolean {
    if (this.contextLost) return false;
    if (this.activeReasons.size > 0) {
      this.idleSleeping = false;
      return true;
    }
    if (this.dirtyFramesRemaining > 0) {
      this.dirtyFramesRemaining -= 1;
      this.idleSleeping = false;
      return true;
    }
    if (!this.idleSleeping) {
      this.idleSleeping = true;
      this.emitTelemetrySnapshot(0, 0, true);
    }
    return false;
  }

  public setContextLost(lost: boolean): void {
    this.contextLost = lost;
    if (!lost) {
      this.requestRender(3);
    }
    this.emitTelemetrySnapshot(0, 0, true);
  }

  public isContextLost(): boolean {
    return this.contextLost;
  }

  public getQualitySettings(): {
    readonly pixelRatio: number;
    readonly shadowMapSize: number;
    readonly qualityMode: PerformanceQualityMode;
  } {
    return {
      pixelRatio: this.pixelRatio,
      shadowMapSize: this.shadowMapSize,
      qualityMode: this.qualityMode,
    };
  }

  public recordFrameAndAdapt(
    renderer: THREE.WebGLRenderer,
    keyLight?: THREE.DirectionalLight,
  ): void {
    const now = performance.now();
    const rawDelta = this.lastRenderEndMs > 0 ? now - this.lastRenderEndMs : 16.6;
    this.lastRenderEndMs = now;

    // Pokud uživatel předtím nečinně spal, nevyhodnocovat pauzu jako pád FPS
    const clampedMs = rawDelta > 250 ? 16.6 : Math.max(4, rawDelta);
    this.smoothedFrameMs = this.smoothedFrameMs * 0.85 + clampedMs * 0.15;
    const fps = Math.min(144, Math.max(1, Math.round(1000 / this.smoothedFrameMs)));

    let qualityChanged = false;

    if (!this.isSoftwareGl) {
      if (fps < 25) {
        this.lowFpsStreak += 1;
        this.highFpsStreak = 0;

        if (this.lowFpsStreak >= 8) {
          this.lowFpsStreak = 0;
          if (this.qualityMode === 'high') {
            this.qualityMode = 'balanced';
            this.pixelRatio = Math.min(1.25, this.maxDevicePixelRatio);
            this.shadowMapSize = 1024;
            qualityChanged = true;
          } else if (this.qualityMode === 'balanced') {
            this.qualityMode = 'eco';
            this.pixelRatio = 1;
            this.shadowMapSize = 512;
            qualityChanged = true;
          }
        }
      } else if (fps >= 50) {
        this.lowFpsStreak = 0;
        this.highFpsStreak += 1;
        if (this.highFpsStreak >= 120 && this.qualityMode === 'eco') {
          this.highFpsStreak = 0;
          this.qualityMode = 'balanced';
          this.pixelRatio = Math.min(1.25, this.maxDevicePixelRatio);
          this.shadowMapSize = 1024;
          qualityChanged = true;
        }
      } else {
        this.lowFpsStreak = Math.max(0, this.lowFpsStreak - 1);
      }
    }

    if (qualityChanged) {
      renderer.setPixelRatio(this.pixelRatio);
      if (keyLight && keyLight.shadow.mapSize.width !== this.shadowMapSize) {
        keyLight.shadow.mapSize.set(this.shadowMapSize, this.shadowMapSize);
        keyLight.shadow.map?.dispose();
        keyLight.shadow.map = null;
      }
      this.requestRender(2);
    }

    if (now - this.lastTelemetryEmitMs >= 350 || qualityChanged) {
      this.lastTelemetryEmitMs = now;
      this.emitTelemetrySnapshot(
        renderer.info.render.triangles,
        renderer.info.render.calls,
        qualityChanged,
      );
    }
  }

  public onTelemetry(cb: (snapshot: PerformanceTelemetry) => void): () => void {
    this.telemetryListeners.add(cb);
    cb({
      fps: Math.round(1000 / this.smoothedFrameMs),
      frameTimeMs: Math.round(this.smoothedFrameMs * 10) / 10,
      triangles: 0,
      drawCalls: 0,
      pixelRatio: this.pixelRatio,
      shadowMapSize: this.shadowMapSize,
      qualityMode: this.qualityMode,
      contextLost: this.contextLost,
      idleSleeping: this.idleSleeping,
    });
    return () => {
      this.telemetryListeners.delete(cb);
    };
  }

  private emitTelemetrySnapshot(
    triangles: number,
    drawCalls: number,
    _force = false,
  ): void {
    const fps = this.idleSleeping
      ? 0
      : Math.min(144, Math.max(1, Math.round(1000 / this.smoothedFrameMs)));
    const snap: PerformanceTelemetry = {
      fps,
      frameTimeMs: Math.round(this.smoothedFrameMs * 10) / 10,
      triangles,
      drawCalls,
      pixelRatio: this.pixelRatio,
      shadowMapSize: this.shadowMapSize,
      qualityMode: this.qualityMode,
      contextLost: this.contextLost,
      idleSleeping: this.idleSleeping,
    };
    for (const cb of this.telemetryListeners) {
      cb(snap);
    }
  }
}
