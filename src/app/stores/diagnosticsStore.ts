import { create } from 'zustand';

export type DiagnosticLevel = 'error' | 'warning' | 'hardware' | 'success';

export interface DiagnosticToast {
  readonly id: string;
  readonly level: DiagnosticLevel;
  readonly title: string;
  readonly message: string;
  readonly detail?: string;
  readonly timestamp: string;
  readonly durationMs: number;
}

export interface RuntimeErrorTrace {
  readonly message: string;
  readonly stack?: string;
  readonly componentStack?: string;
  readonly source: string;
  readonly timestamp: string;
}

export interface GpuTelemetrySnapshot {
  readonly fps: number;
  readonly frameTimeMs: number;
  readonly triangles: number;
  readonly drawCalls: number;
  readonly pixelRatio: number;
  readonly shadowMapSize: number;
  readonly qualityMode: 'high' | 'balanced' | 'eco';
  readonly contextLost: boolean;
  readonly idleSleeping: boolean;
}

interface DiagnosticsState {
  readonly toasts: readonly DiagnosticToast[];
  readonly errorLogs: readonly RuntimeErrorTrace[];
  readonly lastFatalError: RuntimeErrorTrace | null;
  readonly webglContextLost: boolean;
  readonly contextLossCount: number;
  readonly gpuTelemetry: GpuTelemetrySnapshot;

  readonly pushToast: (toast: {
    readonly level: DiagnosticLevel;
    readonly title: string;
    readonly message: string;
    readonly detail?: string;
    readonly durationMs?: number;
  }) => string;
  readonly dismissToast: (id: string) => void;
  readonly recordError: (trace: Omit<RuntimeErrorTrace, 'timestamp'>, showToast?: boolean) => void;
  readonly setFatalError: (trace: Omit<RuntimeErrorTrace, 'timestamp'> | null) => void;
  readonly setWebglContextLost: (lost: boolean) => void;
  readonly updateGpuTelemetry: (telemetry: GpuTelemetrySnapshot) => void;
}

const DEFAULT_TELEMETRY: GpuTelemetrySnapshot = {
  fps: 60,
  frameTimeMs: 16.6,
  triangles: 0,
  drawCalls: 0,
  pixelRatio: 1,
  shadowMapSize: 2048,
  qualityMode: 'high',
  contextLost: false,
  idleSleeping: true,
};

let toastSeq = 0;

export const useDiagnosticsStore = create<DiagnosticsState>((set, get) => ({
  toasts: [],
  errorLogs: [],
  lastFatalError: null,
  webglContextLost: false,
  contextLossCount: 0,
  gpuTelemetry: DEFAULT_TELEMETRY,

  pushToast: (input) => {
    const id = `diag_${Date.now()}_${++toastSeq}`;
    const durationMs = input.durationMs ?? (input.level === 'error' ? 7500 : 4800);
    const toast: DiagnosticToast = {
      id,
      level: input.level,
      title: input.title,
      message: input.message,
      detail: input.detail,
      timestamp: new Date().toISOString(),
      durationMs,
    };

    set((state) => ({
      toasts: [...state.toasts.slice(-4), toast],
    }));

    if (typeof window !== 'undefined' && durationMs > 0) {
      window.setTimeout(() => {
        get().dismissToast(id);
      }, durationMs);
    }

    return id;
  },

  dismissToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),

  recordError: (trace, showToast = true) => {
    const entry: RuntimeErrorTrace = {
      ...trace,
      timestamp: new Date().toISOString(),
    };
    set((state) => ({
      errorLogs: [...state.errorLogs.slice(-49), entry],
    }));
    if (showToast) {
      get().pushToast({
        level: 'error',
        title: `Diagnostika (${trace.source})`,
        message: trace.message,
        detail: trace.stack?.split('\n').slice(0, 3).join('\n'),
      });
    }
  },

  setFatalError: (trace) =>
    set((state) => {
      if (!trace) {
        return { lastFatalError: null };
      }
      const entry: RuntimeErrorTrace = {
        ...trace,
        timestamp: new Date().toISOString(),
      };
      return {
        lastFatalError: entry,
        errorLogs: [...state.errorLogs.slice(-49), entry],
      };
    }),

  setWebglContextLost: (lost) =>
    set((state) => ({
      webglContextLost: lost,
      contextLossCount: lost ? state.contextLossCount + 1 : state.contextLossCount,
      gpuTelemetry: { ...state.gpuTelemetry, contextLost: lost },
    })),

  updateGpuTelemetry: (telemetry) =>
    set({
      gpuTelemetry: telemetry,
      webglContextLost: telemetry.contextLost,
    }),
}));

let listenersInstalled = false;

export function installGlobalDiagnosticListeners(): () => void {
  if (typeof window === 'undefined' || listenersInstalled) {
    return () => {};
  }
  listenersInstalled = true;

  const onWindowError = (event: ErrorEvent) => {
    const msg = event.message || event.error?.message || 'Neznámá chyba skriptu';
    // Ignore benign ResizeObserver loop notice
    if (/ResizeObserver loop/i.test(msg)) return;
    useDiagnosticsStore.getState().recordError({
      message: msg,
      stack: event.error instanceof Error ? event.error.stack : `${event.filename}:${event.lineno}:${event.colno}`,
      source: 'window.error',
    });
  };

  const onUnhandledRejection = (event: PromiseRejectionEvent) => {
    const reason = event.reason;
    const msg = reason instanceof Error ? reason.message : String(reason || 'Neošetřený async slib');
    // Ignore dev HMR websocket rejections
    if (/WebSocket|vite/i.test(msg)) return;
    useDiagnosticsStore.getState().recordError({
      message: msg,
      stack: reason instanceof Error ? reason.stack : undefined,
      source: 'unhandledrejection',
    });
  };

  window.addEventListener('error', onWindowError);
  window.addEventListener('unhandledrejection', onUnhandledRejection);

  return () => {
    window.removeEventListener('error', onWindowError);
    window.removeEventListener('unhandledrejection', onUnhandledRejection);
    listenersInstalled = false;
  };
}

/**
 * Pokusí se načíst poslední zálohu parametrů z IndexedDB nebo localStorage a stáhnout ji jako .fcad.json,
 * aby konstruktér nikdy nepřišel o rozdělaný projekt ani při fatálním pádu UI.
 */
export async function exportEmergencyFcadBackup(): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  let checkpointPayload: unknown = null;
  let timelinePayload: unknown = null;

  // 1. Zkusit načíst IndexedDB databáze Cortizo/Fusion
  try {
    if ('indexedDB' in window) {
      checkpointPayload = await new Promise<unknown>((resolve) => {
        const req = window.indexedDB.open('cortizo_cad_recovery', 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains('checkpoints')) {
            req.result.createObjectStore('checkpoints');
          }
        };
        req.onsuccess = () => {
          try {
            const db = req.result;
            if (!db.objectStoreNames.contains('checkpoints')) {
              resolve(null);
              return;
            }
            const tx = db.transaction('checkpoints', 'readonly');
            const getReq = tx.objectStore('checkpoints').get('latest_params');
            getReq.onsuccess = () => resolve(getReq.result ?? null);
            getReq.onerror = () => resolve(null);
          } catch {
            resolve(null);
          }
        };
        req.onerror = () => resolve(null);
      });
    }
  } catch {
    checkpointPayload = null;
  }

  // 2. Fallback na localStorage checkpoint
  if (!checkpointPayload) {
    try {
      const raw =
        window.localStorage.getItem('cortizo_rt_checkpoint_v1') ??
        window.localStorage.getItem('cortizo_winter_garden_checkpoint');
      if (raw) {
        checkpointPayload = JSON.parse(raw);
      }
    } catch {
      checkpointPayload = null;
    }
  }

  try {
    const rawTimeline = window.localStorage.getItem('cortizo_feature_timeline_v1');
    if (rawTimeline) timelinePayload = JSON.parse(rawTimeline);
  } catch {
    timelinePayload = null;
  }

  const backupDoc = {
    format: 'fcad-emergency-recovery',
    version: '2.4',
    savedAtIso: new Date().toISOString(),
    projectName: 'Cortizo Emergency Recovery Backup',
    params: checkpointPayload ?? {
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
    },
    timelineNodes: timelinePayload ?? [],
    errorLogs: useDiagnosticsStore.getState().errorLogs.slice(-10),
  };

  const json = JSON.stringify(backupDoc, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  anchor.href = url;
  anchor.download = `Cortizo_Emergency_Backup_${stamp}.fcad.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

export async function persistRecoveryCheckpointToIndexedDb(params: unknown): Promise<void> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return;
  try {
    await new Promise<void>((resolve) => {
      const req = window.indexedDB.open('cortizo_cad_recovery', 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('checkpoints')) {
          req.result.createObjectStore('checkpoints');
        }
      };
      req.onsuccess = () => {
        try {
          const db = req.result;
          const tx = db.transaction('checkpoints', 'readwrite');
          tx.objectStore('checkpoints').put(params, 'latest_params');
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      };
      req.onerror = () => resolve();
    });
  } catch {
    // Tichý fallback
  }
}
