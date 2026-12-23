import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TIMELINE_ITEMS,
  deleteTimelineItem,
  exportPinsJson,
  importPinsJson,
  reorderTimelineItems,
  toggleSuppressTimelineItem,
  type FeatureTimelineItem,
  type PinnedMeasurementRecord,
} from './featureTimelineStore';

describe('featureTimelineStore', () => {
  it('reorders timeline items and renormalizes sequential order', () => {
    const items: FeatureTimelineItem[] = [
      ...DEFAULT_TIMELINE_ITEMS,
      {
        id: 'f1',
        name: 'Atyp lichoběžník',
        kind: 'shaped_frame',
        suppressed: false,
        order: 1,
        paramsSummary: '4 pruty',
        createdAtIso: '2026-01-02T00:00:00.000Z',
      },
      {
        id: 'f2',
        name: 'Skica Extrude',
        kind: 'sketch_extrude',
        suppressed: false,
        order: 2,
        paramsSummary: 'XY 40 mm',
        createdAtIso: '2026-01-03T00:00:00.000Z',
      },
    ];

    const moved = reorderTimelineItems(items, 'f2', 'f1');
    expect(moved.map((i) => i.id)).toEqual(['base-window', 'f2', 'f1']);
    expect(moved.map((i) => i.order)).toEqual([0, 1, 2]);
  });

  it('toggles suppression and protects the base window item from deletion', () => {
    const items: FeatureTimelineItem[] = [
      ...DEFAULT_TIMELINE_ITEMS,
      {
        id: 'f1',
        name: 'Skica Revolve',
        kind: 'sketch_revolve',
        suppressed: false,
        order: 1,
        paramsSummary: 'XZ 360°',
        createdAtIso: '2026-01-02T00:00:00.000Z',
      },
    ];

    const suppressed = toggleSuppressTimelineItem(items, 'f1');
    expect(suppressed[1]?.suppressed).toBe(true);

    const afterDeleteBase = deleteTimelineItem(suppressed, 'base-window');
    expect(afterDeleteBase).toHaveLength(2);

    const afterDeleteF1 = deleteTimelineItem(suppressed, 'f1');
    expect(afterDeleteF1.map((i) => i.id)).toEqual(['base-window']);
  });

  it('round-trips persistent measurement pins through JSON export/import', () => {
    const pins: PinnedMeasurementRecord[] = [
      {
        id: 'pin-1',
        kind: 'distance',
        label: '1200.00 mm',
        detail: 'ΔX 1200 / ΔY 0 / ΔZ 0',
        points: [
          [0, 0, 0],
          [1200, 0, 0],
        ],
        visible: true,
        createdAtIso: '2026-01-04T00:00:00.000Z',
      },
      {
        id: 'pin-2',
        kind: 'area',
        label: '50000.00 mm²',
        detail: '4 body',
        points: [
          [0, 0, 0],
          [250, 0, 0],
          [250, 200, 0],
          [0, 200, 0],
        ],
        visible: false,
        createdAtIso: '2026-01-04T00:01:00.000Z',
      },
    ];

    const json = exportPinsJson(pins);
    const restored = importPinsJson(json);
    expect(restored).toHaveLength(2);
    expect(restored[0]?.label).toBe('1200.00 mm');
    expect(restored[1]?.kind).toBe('area');
    expect(restored[1]?.visible).toBe(false);
  });
});
