import { describe, expect, it } from 'vitest';
import { loadOpenCascade } from './occtLoader';
import {
  FALLBACK_CROSS_SECTION_LABEL_CS,
  buildShapedFrameMembers3D,
} from './shapedFrameBuilder';
import { buildShapedFrameGeometry } from '../../../extensions/manufacturing/shapedFrameGeometry';

describe('kernel/shapedFrameBuilder (real OpenCascade WASM)', () => {
  it(
    'postaví pokosové 3D členy atypického okna a označí náhradní dutý obdélník',
    async () => {
      const oc = await loadOpenCascade();
      const geo = buildShapedFrameGeometry({
        shape: 'trapezoid',
        widthMm: 1000,
        heightMm: 900,
        leftHeightMm: 600,
        profileVisibleWidthMm: null,
        minBendRadiusMm: null,
      });

      const res = buildShapedFrameMembers3D(oc, geo.segments, {
        customContour: null,
        fallbackWidthMm: 50,
        fallbackDepthMm: 70,
        fallbackWallMm: 2.5,
      });

      expect(res.source).toBe('equivalent');
      expect(res.approximate).toBe(true);
      expect(res.warningLabelCs).toBe(FALLBACK_CROSS_SECTION_LABEL_CS);
      expect(res.members.length).toBe(4);
      expect(res.totalVolumeMm3).toBeGreaterThan(0);
      for (const m of res.members) {
        expect(m.volumeMm3).toBeGreaterThan(0);
        expect(m.mesh.triangleCount).toBeGreaterThan(0);
      }
    },
    60000,
  );
});
