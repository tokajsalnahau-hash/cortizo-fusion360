import { describe, expect, it } from 'vitest';
import { loadOpenCascade } from './occtLoader';
import { buildSketchFeature3D } from './sketchFeatureBuilder';

describe('kernel/sketchFeatureBuilder (real OpenCascade WASM)', () => {
  it(
    'vytvoří reálné 3D těleso operací Extrude i Revolve z 2D profilu',
    async () => {
      const oc = await loadOpenCascade();

      const extruded = buildSketchFeature3D(oc, {
        id: 'sketch-ext-1',
        name: 'Skica Extrude 100×50×40',
        plane: 'XY',
        operation: 'extrude',
        depthOrAngle: 40,
        profilePoints: [
          [0, 0],
          [100, 0],
          [100, 50],
          [0, 50],
        ],
      });
      // Očekávaný objem kvádru: 100 * 50 * 40 = 200 000 mm³
      expect(extruded.volumeMm3).toBeCloseTo(200_000, -1);
      expect(extruded.part.triangleCount).toBeGreaterThan(0);

      const revolved = buildSketchFeature3D(oc, {
        id: 'sketch-rev-1',
        name: 'Skica Revolve 360°',
        plane: 'XY',
        operation: 'revolve',
        depthOrAngle: 360,
        profilePoints: [
          [20, 0],
          [40, 0],
          [40, 50],
          [20, 50],
        ],
      });
      // Dutý válec: π * (40² - 20²) * 50 = π * 1200 * 50 ≈ 188 495.56 mm³
      const expectedRing = Math.PI * (40 * 40 - 20 * 20) * 50;
      expect(revolved.volumeMm3).toBeCloseTo(expectedRing, -1);
      expect(revolved.part.triangleCount).toBeGreaterThan(0);
    },
    60000,
  );
});
