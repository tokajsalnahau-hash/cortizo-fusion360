/**
 * Čistá geometrická měření ve 3D prostoru (mm, mm², stupně).
 * Bez závislosti na Three.js, aby šla snadno testovat i sdílet mezi vrstvami.
 */

export type Vec3Mm = readonly [number, number, number];

export interface MeasureResultMm {
  readonly kind: 'distance' | 'angle' | 'area';
  readonly value: number;
  readonly unit: 'mm' | 'deg' | 'mm²';
  readonly formattedCs: string;
}

/** Euklidovská vzdálenost mezi dvěma 3D body v mm. */
export function measureDistanceMm(a: Vec3Mm, b: Vec3Mm): MeasureResultMm {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const value = Math.hypot(dx, dy, dz);
  return {
    kind: 'distance',
    value,
    unit: 'mm',
    formattedCs: `${value.toFixed(2)} mm`,
  };
}

/** Úhel (ve stupních) u vrcholu `vertex` mezi polopřímkami `vertex->a` a `vertex->b`. */
export function measureAngleDeg(a: Vec3Mm, vertex: Vec3Mm, b: Vec3Mm): MeasureResultMm {
  const v1x = a[0] - vertex[0];
  const v1y = a[1] - vertex[1];
  const v1z = a[2] - vertex[2];
  const v2x = b[0] - vertex[0];
  const v2y = b[1] - vertex[1];
  const v2z = b[2] - vertex[2];
  const len1 = Math.hypot(v1x, v1y, v1z);
  const len2 = Math.hypot(v2x, v2y, v2z);
  if (len1 < 1e-9 || len2 < 1e-9) {
    return {
      kind: 'angle',
      value: 0,
      unit: 'deg',
      formattedCs: '0.00°',
    };
  }
  const dot = v1x * v2x + v1y * v2y + v1z * v2z;
  const cosTheta = Math.max(-1, Math.min(1, dot / (len1 * len2)));
  const value = (Math.acos(cosTheta) * 180) / Math.PI;
  return {
    kind: 'angle',
    value,
    unit: 'deg',
    formattedCs: `${value.toFixed(2)}°`,
  };
}

/** Plocha rovinného mnohoúhelníku (trojúhelníku či více bodů) v mm² pomocí vějířové triangulace. */
export function measurePolygonAreaMm2(points: readonly Vec3Mm[]): MeasureResultMm {
  if (points.length < 3) {
    return { kind: 'area', value: 0, unit: 'mm²', formattedCs: '0.00 mm²' };
  }
  const p0 = points[0]!;
  let sumArea = 0;
  for (let i = 1; i < points.length - 1; i += 1) {
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const ux = p1[0] - p0[0];
    const uy = p1[1] - p0[1];
    const uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0];
    const vy = p2[1] - p0[1];
    const vz = p2[2] - p0[2];
    const cx = uy * vz - uz * vy;
    const cy = uz * vx - ux * vz;
    const cz = ux * vy - uy * vx;
    sumArea += 0.5 * Math.hypot(cx, cy, cz);
  }
  return {
    kind: 'area',
    value: sumArea,
    unit: 'mm²',
    formattedCs: `${sumArea.toFixed(2)} mm²`,
  };
}

/** Delta vzdálenosti po osách X/Y/Z v mm pro zobrazení při měření. */
export function measureDeltasMm(
  a: Vec3Mm,
  b: Vec3Mm,
): { dx: number; dy: number; dz: number; total: number } {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  return { dx, dy, dz, total: Math.hypot(dx, dy, dz) };
}

/** Střed úsečky mezi dvěma 3D body. */
export function computeMidpoint(a: Vec3Mm, b: Vec3Mm): Vec3Mm {
  return [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5];
}

/**
 * Vygeneruje body 3D kruhového oblouku mezi vektory `vertex -> a` a `vertex -> b`.
 * Používá se k vykreslení oblouku úhlu i výplně klínu v Three.js.
 */
export function computeAngleArcPoints(
  a: Vec3Mm,
  vertex: Vec3Mm,
  b: Vec3Mm,
  radiusMm?: number,
  segments = 28,
): Vec3Mm[] {
  const v1x = a[0] - vertex[0];
  const v1y = a[1] - vertex[1];
  const v1z = a[2] - vertex[2];
  const v2x = b[0] - vertex[0];
  const v2y = b[1] - vertex[1];
  const v2z = b[2] - vertex[2];

  const len1 = Math.hypot(v1x, v1y, v1z);
  const len2 = Math.hypot(v2x, v2y, v2z);
  if (len1 < 1e-6 || len2 < 1e-6) {
    return [];
  }

  const u1x = v1x / len1;
  const u1y = v1y / len1;
  const u1z = v1z / len1;
  const u2x = v2x / len2;
  const u2y = v2y / len2;
  const u2z = v2z / len2;

  const dot = Math.max(-1, Math.min(1, u1x * u2x + u1y * u2y + u1z * u2z));
  const angleRad = Math.acos(dot);
  const r = radiusMm ?? Math.max(12, Math.min(len1, len2) * 0.35);

  // Vytvoříme ortonormální bázi v rovině úhlu (u1, perp)
  let px = u2x - dot * u1x;
  let py = u2y - dot * u1y;
  let pz = u2z - dot * u1z;
  let pLen = Math.hypot(px, py, pz);

  if (pLen < 1e-6) {
    // Kolineární vektory (0° nebo 180°) — zvolíme libovolnou kolmou osu
    const refX = Math.abs(u1x) < 0.9 ? 1 : 0;
    const refY = Math.abs(u1x) < 0.9 ? 0 : 1;
    const refZ = 0;
    px = u1y * refZ - u1z * refY;
    py = u1z * refX - u1x * refZ;
    pz = u1x * refY - u1y * refX;
    pLen = Math.hypot(px, py, pz);
    if (pLen < 1e-6) return [];
  }

  px /= pLen;
  py /= pLen;
  pz /= pLen;

  const count = Math.max(4, Math.floor(segments));
  const out: Vec3Mm[] = [];
  for (let i = 0; i <= count; i += 1) {
    const t = (angleRad * i) / count;
    const c = Math.cos(t);
    const s = Math.sin(t);
    out.push([
      vertex[0] + (u1x * c + px * s) * r,
      vertex[1] + (u1y * c + py * s) * r,
      vertex[2] + (u1z * c + pz * s) * r,
    ]);
  }
  return out;
}

/** Bod na ose úhlu (vhodná kotva pro plovoucí popisek úhlu). */
export function computeAngleLabelAnchor(
  a: Vec3Mm,
  vertex: Vec3Mm,
  b: Vec3Mm,
  radiusMm?: number,
): Vec3Mm {
  const arc = computeAngleArcPoints(a, vertex, b, radiusMm, 4);
  if (arc.length >= 3) {
    const mid = arc[Math.floor((arc.length - 1) / 2)]!;
    return [
      vertex[0] + (mid[0] - vertex[0]) * 1.32,
      vertex[1] + (mid[1] - vertex[1]) * 1.32,
      vertex[2] + (mid[2] - vertex[2]) * 1.32,
    ];
  }
  return vertex;
}

export type MeasureSnapKind = 'vertex' | 'midpoint' | 'edge' | 'face';

/**
 * Vyhledá nejbližší přichytávací bod (vrchol nebo střed hrany) v zadané toleranci.
 * Pokud žádný není dost blízko, vrátí původní bod se zvoleným fallback typem.
 */
export function findNearestSnapPoint(
  hitPoint: Vec3Mm,
  vertices: readonly Vec3Mm[],
  midpoints: readonly Vec3Mm[],
  thresholdMm: number,
  fallbackKind: 'edge' | 'face',
): { readonly point: Vec3Mm; readonly kind: MeasureSnapKind } {
  let bestDist = thresholdMm;
  let bestPoint: Vec3Mm | null = null;
  let bestKind: MeasureSnapKind = fallbackKind;

  for (const v of vertices) {
    const d = Math.hypot(v[0] - hitPoint[0], v[1] - hitPoint[1], v[2] - hitPoint[2]);
    if (d <= bestDist) {
      bestDist = d;
      bestPoint = v;
      bestKind = 'vertex';
    }
  }

  // Vrchol má prioritu před středem, pokud jsme již na vrcholu
  if (bestKind !== 'vertex') {
    for (const m of midpoints) {
      const d = Math.hypot(m[0] - hitPoint[0], m[1] - hitPoint[1], m[2] - hitPoint[2]);
      if (d <= bestDist) {
        bestDist = d;
        bestPoint = m;
        bestKind = 'midpoint';
      }
    }
  }

  return bestPoint ? { point: bestPoint, kind: bestKind } : { point: hitPoint, kind: fallbackKind };
}

