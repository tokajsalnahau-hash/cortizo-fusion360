import { describe, expect, it } from 'vitest';
import {
  computeAngleArcPoints,
  computeAngleLabelAnchor,
  computeMidpoint,
  findNearestSnapPoint,
  measureAngleDeg,
  measureDeltasMm,
  measureDistanceMm,
  measurePolygonAreaMm2,
} from './measureTools';

describe('render/measureTools', () => {
  it('správně změří vzdálenost a delty v mm', () => {
    const res = measureDistanceMm([0, 0, 0], [300, 400, 0]);
    expect(res.kind).toBe('distance');
    expect(res.unit).toBe('mm');
    expect(res.value).toBeCloseTo(500, 5);
    expect(res.formattedCs).toBe('500.00 mm');

    const d = measureDeltasMm([10, 20, 30], [110, 220, 30]);
    expect(d.dx).toBe(100);
    expect(d.dy).toBe(200);
    expect(d.dz).toBe(0);
    expect(d.total).toBeCloseTo(Math.hypot(100, 200), 5);
  });

  it('správně změří pravý a přímý úhel ve stupních', () => {
    const right = measureAngleDeg([100, 0, 0], [0, 0, 0], [0, 100, 0]);
    expect(right.value).toBeCloseTo(90, 5);
    expect(right.unit).toBe('deg');

    const straight = measureAngleDeg([-50, 0, 0], [0, 0, 0], [50, 0, 0]);
    expect(straight.value).toBeCloseTo(180, 5);
  });

  it('správně změří plochu trojúhelníku a obdélníku v mm²', () => {
    const tri = measurePolygonAreaMm2([
      [0, 0, 0],
      [100, 0, 0],
      [0, 50, 0],
    ]);
    expect(tri.value).toBeCloseTo(2500, 5);

    const rect = measurePolygonAreaMm2([
      [0, 0, 0],
      [1200, 0, 0],
      [1200, 1500, 0],
      [0, 1500, 0],
    ]);
    expect(rect.value).toBeCloseTo(1_800_000, 2);
  });

  it('vygeneruje body 3D oblouku úhlu a kotvu popisku na ose úhlu', () => {
    const arc = computeAngleArcPoints([100, 0, 0], [0, 0, 0], [0, 100, 0], 40, 12);
    expect(arc).toHaveLength(13);
    expect(arc[0]![0]).toBeCloseTo(40, 4);
    expect(arc[0]![1]).toBeCloseTo(0, 4);
    expect(arc[12]![0]).toBeCloseTo(0, 4);
    expect(arc[12]![1]).toBeCloseTo(40, 4);
    for (const p of arc) {
      expect(Math.hypot(p[0], p[1], p[2])).toBeCloseTo(40, 4);
    }

    const anchor = computeAngleLabelAnchor([100, 0, 0], [0, 0, 0], [0, 100, 0], 40);
    expect(anchor[0]).toBeCloseTo(anchor[1], 4);
    expect(Math.hypot(anchor[0], anchor[1])).toBeCloseTo(40 * 1.32, 3);
  });

  it('zvládne kolineární vektory 180° i výpočet středu úsečky', () => {
    const arc = computeAngleArcPoints([-100, 0, 0], [0, 0, 0], [100, 0, 0], 25, 8);
    expect(arc.length).toBeGreaterThanOrEqual(5);
    expect(computeMidpoint([0, 10, 20], [100, 30, 40])).toEqual([50, 20, 30]);
  });

  it('přichytí bod na nejbližší vrchol nebo střed hrany v toleranci', () => {
    const vSnap = findNearestSnapPoint(
      [102, 0, 0],
      [
        [0, 0, 0],
        [100, 0, 0],
      ],
      [[50, 0, 0]],
      12,
      'edge',
    );
    expect(vSnap.kind).toBe('vertex');
    expect(vSnap.point).toEqual([100, 0, 0]);

    const mSnap = findNearestSnapPoint(
      [53, 1, 0],
      [
        [0, 0, 0],
        [100, 0, 0],
      ],
      [[50, 0, 0]],
      12,
      'edge',
    );
    expect(mSnap.kind).toBe('midpoint');
    expect(mSnap.point).toEqual([50, 0, 0]);

    const noneSnap = findNearestSnapPoint(
      [25, 0, 0],
      [
        [0, 0, 0],
        [100, 0, 0],
      ],
      [[50, 0, 0]],
      5,
      'face',
    );
    expect(noneSnap.kind).toBe('face');
    expect(noneSnap.point).toEqual([25, 0, 0]);
  });
});
