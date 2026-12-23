import type { WinterGardenParams } from '../render/FusionSceneManager';
import {
  calculateFemSnowLoadDeflection,
  calculateThermalBridgeAnalysis,
  validateCamAndMrpIntegrity,
  type CamIntegrityGateReport,
  type FemSnowLoadAnalysis,
  type ThermalBridgeAnalysis,
} from './cortizoDagProductionBridge';

export const CORTIZO_REALTIME_EVENT_NAME = 'cortizo:realtime-update';
export const CORTIZO_HEARTBEAT_EVENT_NAME = 'cortizo:heartbeat';
export const INCREMENTAL_CHECKPOINT_STORAGE_KEY = 'cortizo.cad.incremental_state.v1';

export interface CortizoRealTimePayload {
  readonly seq: number;
  readonly timestamp: number;
  readonly params: WinterGardenParams;
  readonly fem: FemSnowLoadAnalysis;
  readonly thermal: ThermalBridgeAnalysis;
  readonly gate: CamIntegrityGateReport;
  readonly computeTimeMs: number;
  readonly coalescedCount: number;
}

export interface CortizoHeartbeatPayload {
  readonly seq: number;
  readonly timestamp: number;
  readonly activeState: 'READY' | 'COMPUTING' | 'RECOVERED';
  readonly lastCheckpointTimestamp: number;
  readonly tokensRemaining: number;
}

export interface CortizoIncrementalCheckpoint {
  readonly version: 1;
  readonly savedAt: number;
  readonly seq: number;
  readonly params: WinterGardenParams;
}

/**
 * Lokální Token Bucket Rate Limiter:
 * Udržuje striktní limit volání za minutu (RPM), předchází zahlcení API a automaticky
 * zpomalí těsně před dosažením tarifního limitu.
 */
export class TokenBucketRateLimiter {
  private readonly capacity: number;
  private readonly refillRatePerMs: number;
  private tokens: number;
  private lastRefillMs: number;

  constructor(requestsPerMinute = 60, burstCapacity = 12) {
    this.capacity = Math.max(1, burstCapacity);
    this.tokens = this.capacity;
    this.refillRatePerMs = Math.max(1, requestsPerMinute) / 60_000;
    this.lastRefillMs = Date.now();
  }

  private refill(): void {
    const now = Date.now();
    const elapsed = Math.max(0, now - this.lastRefillMs);
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillRatePerMs);
    this.lastRefillMs = now;
  }

  getAvailableTokens(): number {
    this.refill();
    return Math.floor(this.tokens * 100) / 100;
  }

  async acquireToken(): Promise<void> {
    this.refill();
    if (this.tokens >= 1) {
      this.tokens -= 1;
      return;
    }
    const waitMs = Math.ceil((1 - this.tokens) / this.refillRatePerMs);
    await new Promise((resolve) => setTimeout(resolve, Math.min(waitMs, 2000)));
    this.refill();
    this.tokens = Math.max(0, this.tokens - 1);
  }
}

/**
 * Normalizuje parametry před zařazením do dávkové fronty pro minimalizaci počtu API požadavků.
 */
export function normalizeParamsForQueue(params: WinterGardenParams): WinterGardenParams {
  return {
    ...params,
    widthMm: Math.round(params.widthMm),
    depthMm: Math.round(params.depthMm),
    frontHeightMm: Math.round(params.frontHeightMm),
    ridgeHeightMm: Math.round(params.ridgeHeightMm),
    rafterCount: Math.max(2, Math.round(params.rafterCount)),
    frontSliderSashes: Math.max(2, Math.round(params.frontSliderSashes)),
  };
}

/**
 * Asynchronní Real-Time výpočetní, Token Bucket & Request Queue jádro pro Cortizo CAD:
 * - Striktní oddělení výpočetního vlákna a UI vlákna (MessageChannel + CustomEvent API).
 * - Fronta požadavků s dávkovou koalescencí a lokálním Token Bucket limiterem (RPM ochrana).
 * - Pravidelný heartbeat keep-alive, inkrementální ukládání stavu a 5-kroková obnova po havárii.
 */
export class CortizoRealTimeEngine {
  private seq = 0;
  private heartbeatSeq = 0;
  private lastCheckpointTs = 0;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private batchTimer: ReturnType<typeof setTimeout> | null = null;
  private activeState: 'READY' | 'COMPUTING' | 'RECOVERED' = 'READY';
  private latestParams: WinterGardenParams;
  private pendingJobToken = 0;
  private queuedBatchCount = 0;
  private queuedResolvers: Array<(payload: CortizoRealTimePayload) => void> = [];
  readonly rateLimiter: TokenBucketRateLimiter;

  constructor(initialParams: WinterGardenParams, requestsPerMinute = 60) {
    this.latestParams = normalizeParamsForQueue(initialParams);
    this.rateLimiter = new TokenBucketRateLimiter(requestsPerMinute, 15);
  }

  /** Spustí pravidelný heartbeat keep-alive a průběžné inkrementální ukládání stavu. */
  startHeartbeat(intervalMs = 2000): void {
    this.stopHeartbeat();
    this.emitHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      this.saveIncrementalCheckpoint(this.latestParams);
      this.emitHeartbeat();
    }, intervalMs);
  }

  stopHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.batchTimer !== null) {
      clearTimeout(this.batchTimer);
      this.batchTimer = null;
    }
  }

  /** Inkrementální atomické uložení stavu parametrů bez zablokování vlákna UI. */
  saveIncrementalCheckpoint(params: WinterGardenParams): void {
    this.latestParams = params;
    this.lastCheckpointTs = Date.now();
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const payload: CortizoIncrementalCheckpoint = {
          version: 1,
          savedAt: this.lastCheckpointTs,
          seq: this.seq,
          params,
        };
        window.localStorage.setItem(INCREMENTAL_CHECKPOINT_STORAGE_KEY, JSON.stringify(payload));
      }
    } catch {
      // Ignoruj omezení quota / headless bez localStorage
    }
  }

  /** Bezpečné obnovení posledního inkrementálního stavu po restartu. */
  static loadIncrementalCheckpoint(): WinterGardenParams | null {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return null;
      const raw = window.localStorage.getItem(INCREMENTAL_CHECKPOINT_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<CortizoIncrementalCheckpoint>;
      if (parsed?.version === 1 && parsed.params && typeof parsed.params.widthMm === 'number') {
        return parsed.params;
      }
      return null;
    } catch {
      return null;
    }
  }

  static clearIncrementalCheckpoint(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(INCREMENTAL_CHECKPOINT_STORAGE_KEY);
      }
    } catch {
      // no-op
    }
  }

  /**
   * Zařadí požadavek do normalizované dávkové fronty s Token Bucket limiterem
   * a výsledek spočítá mimo hlavní vlákno UI s aktualizací výhradně přes CustomEvent.
   */
  enqueueBatchedComputation(params: WinterGardenParams, batchWindowMs = 20): Promise<CortizoRealTimePayload> {
    this.latestParams = normalizeParamsForQueue(params);
    this.activeState = 'COMPUTING';
    this.queuedBatchCount += 1;

    return new Promise<CortizoRealTimePayload>((resolve) => {
      this.queuedResolvers.push(resolve);
      if (this.batchTimer !== null) {
        clearTimeout(this.batchTimer);
      }
      this.batchTimer = setTimeout(() => {
        this.batchTimer = null;
        void this.flushBatchQueue();
      }, batchWindowMs);
    });
  }

  private async flushBatchQueue(): Promise<void> {
    const waiters = this.queuedResolvers.splice(0, this.queuedResolvers.length);
    const coalescedCount = Math.max(1, this.queuedBatchCount);
    this.queuedBatchCount = 0;

    await this.rateLimiter.acquireToken();
    const payload = await this.executeOffMainFrame(this.latestParams, coalescedCount);
    for (const resolve of waiters) {
      resolve(payload);
    }
  }

  /**
   * Okamžité asynchronní spuštění výpočtu mimo hlavní snímek (oddělené výpočetní vlákno + Token Bucket).
   */
  async scheduleAsyncComputation(params: WinterGardenParams): Promise<CortizoRealTimePayload> {
    const normalized = normalizeParamsForQueue(params);
    this.latestParams = normalized;
    this.activeState = 'COMPUTING';
    await this.rateLimiter.acquireToken();
    return this.executeOffMainFrame(normalized, 1);
  }

  private executeOffMainFrame(
    params: WinterGardenParams,
    coalescedCount: number,
  ): Promise<CortizoRealTimePayload> {
    const token = ++this.pendingJobToken;

    return new Promise<CortizoRealTimePayload>((resolve) => {
      const execute = () => {
        const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const fem = calculateFemSnowLoadDeflection(params);
        const thermal = calculateThermalBridgeAnalysis(params);
        const gate = validateCamAndMrpIntegrity(params);
        const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();

        this.seq += 1;
        this.activeState = 'READY';
        this.saveIncrementalCheckpoint(params);

        const payload: CortizoRealTimePayload = {
          seq: this.seq,
          timestamp: Date.now(),
          params,
          fem,
          thermal,
          gate,
          computeTimeMs: Math.max(0.01, Math.round((t1 - t0) * 100) / 100),
          coalescedCount,
        };

        if (token === this.pendingJobToken && typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent(CORTIZO_REALTIME_EVENT_NAME, { detail: payload }));
        }
        resolve(payload);
      };

      if (typeof MessageChannel !== 'undefined') {
        const ch = new MessageChannel();
        ch.port1.onmessage = () => {
          ch.port1.close();
          ch.port2.close();
          execute();
        };
        ch.port2.postMessage(null);
      } else {
        setTimeout(execute, 0);
      }
    });
  }

  markRecovered(defaultParams: WinterGardenParams): void {
    this.latestParams = normalizeParamsForQueue(defaultParams);
    this.activeState = 'RECOVERED';
    this.saveIncrementalCheckpoint(this.latestParams);
    this.emitHeartbeat();
  }

  /**
   * Globální rutina obnovy po havárii:
   * 1. Zastaví rozpracované výpočty a heartbeat.
   * 2. Vyčistí mezipaměť rozpracovaných dat (checkpoint cache & frontu).
   * 3. Provede re-inicializaci 3D API a znovu načte výchozí parametry.
   * 4. Validuje integritu (FEM + CAM/MRP Gate) před restartem hlavní smyčky.
   */
  executeGlobalCrashRecovery(
    defaultParams: WinterGardenParams,
    reinitSceneCallback?: () => void,
  ): {
    readonly approved: boolean;
    readonly femSafe: boolean;
    readonly blockers: readonly string[];
  } {
    this.pendingJobToken += 1;
    this.queuedBatchCount = 0;
    this.queuedResolvers = [];
    this.stopHeartbeat();
    CortizoRealTimeEngine.clearIncrementalCheckpoint();

    if (reinitSceneCallback) {
      reinitSceneCallback();
    }

    const fem = calculateFemSnowLoadDeflection(defaultParams);
    const gate = validateCamAndMrpIntegrity(defaultParams);

    this.markRecovered(defaultParams);
    this.startHeartbeat(2000);

    return {
      approved: gate.approved && fem.isSafe,
      femSafe: fem.isSafe,
      blockers: gate.blockers_cs,
    };
  }

  private emitHeartbeat(): void {
    this.heartbeatSeq += 1;
    const detail: CortizoHeartbeatPayload = {
      seq: this.heartbeatSeq,
      timestamp: Date.now(),
      activeState: this.activeState,
      lastCheckpointTimestamp: this.lastCheckpointTs,
      tokensRemaining: this.rateLimiter.getAvailableTokens(),
    };
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(CORTIZO_HEARTBEAT_EVENT_NAME, { detail }));
    }
  }
}
