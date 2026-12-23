import { describe, expect, it } from 'vitest';
import { createBlockWithHoleDocument } from '../data/examples/blockWithHole';
import { solveSketch2D } from './constraintSolver2d';
import { createDefaultPluginManager, type PluginContext } from './index';

describe('extensions/constraintSolver2d', () => {
  it('vyřeší vazbu vzdálenosti (distance) mezi dvěma body', () => {
    const result = solveSketch2D({
      points: [
        { id: 'p1', x: 0, y: 0, fixed: true },
        { id: 'p2', x: 30, y: 0 },
      ],
      lines: [{ id: 'l1', p1: 'p1', p2: 'p2' }],
      constraints: [{ id: 'd1', kind: 'distance', p1: 'p1', p2: 'p2', targetDistance: 50 }],
    });

    expect(result.converged).toBe(true);
    const p2 = result.solvedPoints?.p2;
    expect(p2).toBeDefined();
    expect(Math.hypot(p2?.[0] ?? 0, p2?.[1] ?? 0)).toBeCloseTo(50, 3);
  });

  it('vyřeší vazbu rovnoběžnosti (parallel) při zachování délky úsečky', () => {
    const result = solveSketch2D({
      points: [
        { id: 'a1', x: 0, y: 0, fixed: true },
        { id: 'a2', x: 40, y: 0, fixed: true },
        { id: 'b1', x: 0, y: 20, fixed: true },
        { id: 'b2', x: 14, y: 34 },
      ],
      lines: [
        { id: 'la', p1: 'a1', p2: 'a2' },
        { id: 'lb', p1: 'b1', p2: 'b2' },
      ],
      constraints: [{ id: 'par1', kind: 'parallel', lineA: 'la', lineB: 'lb' }],
    });

    expect(result.converged).toBe(true);
    const b1 = result.solvedPoints?.b1 ?? [0, 0];
    const b2 = result.solvedPoints?.b2 ?? [0, 0];
    // Rovnoběžná s vodorovnou osou -> y musí být shodné s b1.y (= 20)
    expect(b2[1]).toBeCloseTo(b1[1], 3);
    // Délka úsečky zachována
    const originalLen = Math.hypot(14 - 0, 34 - 20);
    const newLen = Math.hypot(b2[0] - b1[0], b2[1] - b1[1]);
    expect(newLen).toBeCloseTo(originalLen, 2);
  });

  it('kombinuje distance a parallel na jedné skice', () => {
    const result = solveSketch2D({
      points: [
        { id: 'a1', x: 0, y: 0, fixed: true },
        { id: 'a2', x: 30, y: 0, fixed: true },
        { id: 'b1', x: 0, y: 15, fixed: true },
        { id: 'b2', x: 10, y: 25 },
      ],
      lines: [
        { id: 'la', p1: 'a1', p2: 'a2' },
        { id: 'lb', p1: 'b1', p2: 'b2' },
      ],
      constraints: [
        { id: 'par1', kind: 'parallel', lineA: 'la', lineB: 'lb' },
        { id: 'dist1', kind: 'distance', p1: 'b1', p2: 'b2', targetDistance: 45 },
      ],
    });

    expect(result.converged).toBe(true);
    const b1 = result.solvedPoints?.b1 ?? [0, 0];
    const b2 = result.solvedPoints?.b2 ?? [0, 0];
    expect(b2[1]).toBeCloseTo(b1[1], 2);
    expect(Math.hypot(b2[0] - b1[0], b2[1] - b1[1])).toBeCloseTo(45, 2);
  });

  it('vyřeší vazbu shody (coincident) a kolmosti (perpendicular)', () => {
    const resCoinc = solveSketch2D({
      points: [
        { id: 'p1', x: 10, y: 20, fixed: true },
        { id: 'p2', x: 42, y: -5 },
      ],
      lines: [],
      constraints: [{ id: 'c1', kind: 'coincident', p1: 'p1', p2: 'p2' }],
    });
    expect(resCoinc.converged).toBe(true);
    expect(resCoinc.solvedPoints?.p2).toEqual([10, 20]);
    expect(resCoinc.dofStatus).toBe('fully_constrained');

    const resPerp = solveSketch2D({
      points: [
        { id: 'a1', x: 0, y: 0, fixed: true },
        { id: 'a2', x: 50, y: 0, fixed: true },
        { id: 'b1', x: 0, y: 0, fixed: true },
        { id: 'b2', x: 20, y: 20 },
      ],
      lines: [
        { id: 'la', p1: 'a1', p2: 'a2' },
        { id: 'lb', p1: 'b1', p2: 'b2' },
      ],
      constraints: [{ id: 'perp1', kind: 'perpendicular', lineA: 'la', lineB: 'lb' }],
    });
    expect(resPerp.converged).toBe(true);
    const b2 = resPerp.solvedPoints?.b2 ?? [99, 99];
    // Kolmá k ose X -> x souřadnice musí být 0
    expect(b2[0]).toBeCloseTo(0, 2);
    expect(Math.hypot(b2[0], b2[1])).toBeCloseTo(Math.hypot(20, 20), 2);
    expect(resPerp.dofStatus).toBe('under_constrained');
  });

  it('správně klasifikuje přeurčenou skicu (over_constrained)', () => {
    const res = solveSketch2D({
      points: [
        { id: 'p1', x: 0, y: 0, fixed: true },
        { id: 'p2', x: 10, y: 0 },
      ],
      lines: [{ id: 'l1', p1: 'p1', p2: 'p2' }],
      constraints: [
        { id: 'd1', kind: 'distance', p1: 'p1', p2: 'p2', targetDistance: 20 },
        { id: 'c1', kind: 'coincident', p1: 'p1', p2: 'p2' },
      ],
    });
    expect(res.dofStatus).toBe('over_constrained');
    expect((res.dofRemaining ?? 0)).toBeLessThan(0);
  });

  it('registruje a spustí ukázkový plugin přes PluginManager', async () => {
    const manager = createDefaultPluginManager();
    expect(manager.list().length).toBeGreaterThanOrEqual(1);

    const mockContext: PluginContext = {
      getSnapshot: () => ({
        document: createBlockWithHoleDocument(),
        resolvedParameters: { width: 80, height: 32, depth: 54, holeDiameter: 20, holeRadius: 10 },
        partCount: 1,
        triangleCount: 160,
        totalVolumeMm3: 128186.9,
        boundsSizeMm: [80, 32, 54],
      }),
      kernel: {
        getCapabilitiesSummary: () => 'OpenCascade.js WASM',
        getLastBuildTimeMs: () => 42,
      },
    };

    const res = await manager.invoke('sample-model-diagnostics', mockContext);
    expect(res.ok).toBe(true);
    expect(res.summary).toContain('128');
    expect(res.details.length).toBeGreaterThan(0);
  });
});
