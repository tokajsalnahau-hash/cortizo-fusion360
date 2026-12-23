import type { Vec3Mm } from '../render/measureTools';

export const FEATURE_TIMELINE_STORAGE_KEY = 'cad808_feature_timeline_v1';
export const MEASUREMENT_PINS_STORAGE_KEY = 'cad808_measurement_pins_v1';

export type FeatureTimelineKind = 'window' | 'shaped_frame' | 'sketch_extrude' | 'sketch_revolve';

export interface CsgFeatureReplaySpec {
  readonly targetPartId: string;
  readonly plane: 'XY' | 'XZ' | 'YZ';
  readonly operation: 'extrude' | 'revolve';
  readonly csgOperation: 'join' | 'cut';
  readonly depthOrAngle: number;
  readonly points: readonly { readonly id: string; readonly x: number; readonly y: number; readonly fixed?: boolean }[];
  readonly lines: readonly { readonly id: string; readonly p1: string; readonly p2: string }[];
}

export interface FeatureTimelineItem {
  readonly id: string;
  readonly name: string;
  readonly kind: FeatureTimelineKind;
  readonly suppressed: boolean;
  readonly order: number;
  readonly paramsSummary: string;
  readonly volumeMm3?: number;
  readonly memberCount?: number;
  readonly approximate?: boolean;
  readonly warningLabelCs?: string | null;
  readonly csgSpec?: CsgFeatureReplaySpec;
  readonly createdAtIso: string;
}

export interface PinnedMeasurementRecord {
  readonly id: string;
  readonly kind: 'distance' | 'angle' | 'area';
  readonly label: string;
  readonly detail: string;
  readonly points: readonly Vec3Mm[];
  readonly visible: boolean;
  readonly createdAtIso: string;
}

export const DEFAULT_TIMELINE_ITEMS: readonly FeatureTimelineItem[] = [
  {
    id: 'base-window',
    name: 'Hlavní okno',
    kind: 'window',
    suppressed: false,
    order: 0,
    paramsSummary: 'Parametrická sestava COR 70',
    createdAtIso: '2026-01-01T00:00:00.000Z',
  },
];

function normalizeOrders(items: readonly FeatureTimelineItem[]): FeatureTimelineItem[] {
  return items.map((item, idx) => ({ ...item, order: idx }));
}

export function reorderTimelineItems(
  items: readonly FeatureTimelineItem[],
  fromId: string,
  toId: string,
): FeatureTimelineItem[] {
  if (fromId === toId) return [...items];
  const fromIdx = items.findIndex((item) => item.id === fromId);
  const toIdx = items.findIndex((item) => item.id === toId);
  if (fromIdx < 0 || toIdx < 0) return [...items];
  const next = [...items];
  const [moved] = next.splice(fromIdx, 1);
  if (!moved) return [...items];
  next.splice(toIdx, 0, moved);
  return normalizeOrders(next);
}

export function toggleSuppressTimelineItem(
  items: readonly FeatureTimelineItem[],
  id: string,
): FeatureTimelineItem[] {
  return items.map((item) =>
    item.id === id ? { ...item, suppressed: !item.suppressed } : item,
  );
}

export function deleteTimelineItem(
  items: readonly FeatureTimelineItem[],
  id: string,
): FeatureTimelineItem[] {
  if (id === 'base-window') return [...items];
  return normalizeOrders(items.filter((item) => item.id !== id));
}

export function loadTimelineItems(): FeatureTimelineItem[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return [...DEFAULT_TIMELINE_ITEMS];
    }
    const raw = window.localStorage.getItem(FEATURE_TIMELINE_STORAGE_KEY);
    if (!raw) return [...DEFAULT_TIMELINE_ITEMS];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [...DEFAULT_TIMELINE_ITEMS];
    }
    const valid = parsed.filter(
      (item): item is FeatureTimelineItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as FeatureTimelineItem).id === 'string' &&
        typeof (item as FeatureTimelineItem).name === 'string' &&
        typeof (item as FeatureTimelineItem).kind === 'string',
    );
    if (valid.length === 0) return [...DEFAULT_TIMELINE_ITEMS];
    const hasBase = valid.some((item) => item.id === 'base-window');
    return normalizeOrders(hasBase ? valid : [...DEFAULT_TIMELINE_ITEMS, ...valid]);
  } catch {
    return [...DEFAULT_TIMELINE_ITEMS];
  }
}

export function saveTimelineItems(items: readonly FeatureTimelineItem[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(FEATURE_TIMELINE_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Bezpečný fallback při nedostupném localStorage
  }
}

function isVec3Mm(v: unknown): v is Vec3Mm {
  return (
    Array.isArray(v) &&
    v.length === 3 &&
    v.every((n) => typeof n === 'number' && Number.isFinite(n))
  );
}

export function sanitizeMeasurementPins(raw: unknown): PinnedMeasurementRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: PinnedMeasurementRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<PinnedMeasurementRecord>;
    if (
      typeof rec.id !== 'string' ||
      (rec.kind !== 'distance' && rec.kind !== 'angle' && rec.kind !== 'area') ||
      typeof rec.label !== 'string' ||
      !Array.isArray(rec.points) ||
      !rec.points.every(isVec3Mm)
    ) {
      continue;
    }
    out.push({
      id: rec.id,
      kind: rec.kind,
      label: rec.label,
      detail: typeof rec.detail === 'string' ? rec.detail : '',
      points: rec.points,
      visible: typeof rec.visible === 'boolean' ? rec.visible : true,
      createdAtIso: typeof rec.createdAtIso === 'string' ? rec.createdAtIso : new Date().toISOString(),
    });
  }
  return out;
}

export function loadMeasurementPins(): PinnedMeasurementRecord[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(MEASUREMENT_PINS_STORAGE_KEY);
    if (!raw) return [];
    return sanitizeMeasurementPins(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveMeasurementPins(pins: readonly PinnedMeasurementRecord[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(MEASUREMENT_PINS_STORAGE_KEY, JSON.stringify(pins));
  } catch {
    // Bezpečný fallback při nedostupném localStorage
  }
}

export function exportPinsJson(pins: readonly PinnedMeasurementRecord[]): string {
  return JSON.stringify(
    {
      schema: 'cad808-measurement-pins-v1',
      exportedAtIso: new Date().toISOString(),
      pins,
    },
    null,
    2,
  );
}

export function importPinsJson(jsonText: string): PinnedMeasurementRecord[] {
  const parsed = JSON.parse(jsonText) as unknown;
  if (Array.isArray(parsed)) {
    return sanitizeMeasurementPins(parsed);
  }
  if (parsed && typeof parsed === 'object' && 'pins' in parsed) {
    return sanitizeMeasurementPins((parsed as { pins: unknown }).pins);
  }
  throw new Error('Neplatný formát JSON souboru se značkami měření.');
}
