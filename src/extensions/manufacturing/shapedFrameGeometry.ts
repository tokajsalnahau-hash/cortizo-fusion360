/**
 * Geometrický modul atypických okenních a dveřních rámů (lichoběžník, štít,
 * pravidelný n-úhelník, segmentový oblouk, půlkruh, kruh).
 *
 * Pravidlo č. 2: Šířka viditelné plochy profilu (`profileVisibleWidthMm`) a
 * minimální poloměr ohybu (`minBendRadiusMm`) NIKDY nejsou předvyplněny odhadem —
 * výchozí hodnota je `null`. Při chybějící hodnotě se vrací jasné varování.
 */

export type ShapedFrameKind =
  | 'trapezoid'
  | 'gable'
  | 'regular_polygon'
  | 'segment_arch'
  | 'semicircle'
  | 'circle';

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export interface ShapedMemberSegment {
  readonly id: string;
  readonly labelCs: string;
  readonly kind: 'line' | 'arc';
  readonly start: Point2D;
  readonly end: Point2D;
  /** Délka prutu (u oblouku rozvinutá délka středové / vnější dráhy). */
  readonly lengthMm: number;
  /** Úhel řezu na počátku prutu ve stupních (od kolmice na osu prutu / polovina vnitřního úhlu). */
  readonly startCutAngleDeg: number;
  /** Úhel řezu na konci prutu ve stupních. */
  readonly endCutAngleDeg: number;
  /** Poloměr zakřivení v mm pro obloukové členy, jinak `null`. */
  readonly radiusMm: number | null;
  /** Střed oblouku pro obloukové členy, jinak `null`. */
  readonly center: Point2D | null;
  /** Středový úhel oblouku ve stupních, jinak `null`. */
  readonly sweepAngleDeg: number | null;
  readonly requiresBending: boolean;
}

export type ShapedFrameWarningCode =
  | 'W_BEND_RADIUS_UNKNOWN'
  | 'E_BEND_RADIUS_EXCEEDED'
  | 'missing_catalog_data';

export interface ShapedFrameWarning {
  readonly code: ShapedFrameWarningCode;
  readonly severity: 'warning' | 'error';
  readonly messageCs: string;
}

export interface ShapedFrameInput {
  readonly shape: ShapedFrameKind;
  /** Celková šířka u základny v mm (u kruhu průměr). */
  readonly widthMm: number;
  /** Celková výška k vrcholu v mm (u lichoběžníku pravá/největší výška). */
  readonly heightMm: number;
  /** Výška levé strany lichoběžníku v mm (pro `trapezoid`). */
  readonly leftHeightMm?: number;
  /** Výška svislých stěn před štítem / obloukem v mm (pro `gable` a `segment_arch`). */
  readonly springHeightMm?: number;
  /** Počet stran pro `regular_polygon` (3 až 12). */
  readonly sides?: number;
  /** Viditelná šířka profilu v mm z katalogu (`null` = chybí, nevykreslí se vnitřní obrys). */
  readonly profileVisibleWidthMm: number | null;
  /** Minimální poloměr ohybu profilu v mm z katalogu (`null` = `W_BEND_RADIUS_UNKNOWN`). */
  readonly minBendRadiusMm: number | null;
}

export interface ShapedFrameGeometryResult {
  readonly shape: ShapedFrameKind;
  readonly status: 'ok' | 'missing_catalog_data';
  readonly outerPoints: readonly Point2D[];
  readonly innerPoints: readonly Point2D[] | null;
  readonly outerSvgPath: string;
  readonly innerSvgPath: string | null;
  readonly boundingBox: {
    readonly minX: number;
    readonly minY: number;
    readonly maxX: number;
    readonly maxY: number;
    readonly width: number;
    readonly height: number;
  };
  readonly segments: readonly ShapedMemberSegment[];
  readonly warnings: readonly ShapedFrameWarning[];
  readonly isArchShape: boolean;
  readonly profileVisibleWidthMm: number | null;
  readonly minBendRadiusMm: number | null;
  readonly approximate: boolean;
}

export const SHAPED_FRAME_LABELS_CS: Readonly<Record<ShapedFrameKind, string>> = {
  trapezoid: 'Lichoběžník',
  gable: 'Štít',
  regular_polygon: 'Pravidelný n-úhelník',
  segment_arch: 'Segmentový oblouk',
  semicircle: 'Půlkruh',
  circle: 'Kruh',
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function polygonAreaSigned(pts: readonly Point2D[]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}

function ensureCCW(pts: readonly Point2D[]): Point2D[] {
  return polygonAreaSigned(pts) < 0 ? [...pts].reverse() : [...pts];
}

function normalize(v: Point2D): Point2D {
  const len = Math.hypot(v.x, v.y);
  if (len < 1e-9) return { x: 0, y: 0 };
  return { x: v.x / len, y: v.y / len };
}

/**
 * Vypočítá posunutý vnitřní obrys konvexního/jednoduchého polygonu směrem dovnitř o `offsetMm`.
 */
function offsetPolygonInward(ccwPoints: readonly Point2D[], offsetMm: number): Point2D[] | null {
  const n = ccwPoints.length;
  if (n < 3) return null;
  const result: Point2D[] = [];

  for (let i = 0; i < n; i += 1) {
    const prev = ccwPoints[(i - 1 + n) % n]!;
    const curr = ccwPoints[i]!;
    const next = ccwPoints[(i + 1) % n]!;

    const e1 = normalize({ x: curr.x - prev.x, y: curr.y - prev.y });
    const e2 = normalize({ x: next.x - curr.x, y: next.y - curr.y });

    // Vnitřní normála pro CCW orientaci: (-dy, dx)
    const n1 = { x: -e1.y, y: e1.x };
    const n2 = { x: -e2.y, y: e2.x };

    const p1 = { x: curr.x + n1.x * offsetMm, y: curr.y + n1.y * offsetMm };
    const p2 = { x: curr.x + n2.x * offsetMm, y: curr.y + n2.y * offsetMm };

    const det = e1.x * e2.y - e1.y * e2.x;
    if (Math.abs(det) < 1e-6) {
      result.push(p1);
      continue;
    }
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const t = (dx * e2.y - dy * e2.x) / det;
    result.push({
      x: round2(p1.x + e1.x * t),
      y: round2(p1.y + e1.y * t),
    });
  }

  // Odmítnout kolabovaný obrys (otočení orientace nebo nulová plocha)
  if (polygonAreaSigned(result) <= 1) {
    return null;
  }
  return result;
}

function interiorCutAngleDeg(prev: Point2D, curr: Point2D, next: Point2D): number {
  const v1 = normalize({ x: prev.x - curr.x, y: prev.y - curr.y });
  const v2 = normalize({ x: next.x - curr.x, y: next.y - curr.y });
  const dot = Math.max(-1, Math.min(1, v1.x * v2.x + v1.y * v2.y));
  const interiorRad = Math.acos(dot);
  return round2((interiorRad * 180) / Math.PI / 2);
}

function buildPolygonSvgPath(pts: readonly Point2D[]): string {
  if (pts.length === 0) return '';
  return (
    pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${round2(p.x)} ${round2(p.y)}`).join(' ') + ' Z'
  );
}

function computeBoundingBox(pts: readonly Point2D[]) {
  if (pts.length === 0) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    minX: round2(minX),
    minY: round2(minY),
    maxX: round2(maxX),
    maxY: round2(maxY),
    width: round2(maxX - minX),
    height: round2(maxY - minY),
  };
}

function buildPolygonSegments(ccw: readonly Point2D[]): ShapedMemberSegment[] {
  const n = ccw.length;
  return ccw.map((start, i) => {
    const end = ccw[(i + 1) % n]!;
    const prev = ccw[(i - 1 + n) % n]!;
    const next = ccw[(i + 2) % n]!;
    return {
      id: `seg_${i + 1}`,
      labelCs: `Prut ${i + 1}`,
      kind: 'line',
      start: { x: round2(start.x), y: round2(start.y) },
      end: { x: round2(end.x), y: round2(end.y) },
      lengthMm: round2(dist(start, end)),
      startCutAngleDeg: interiorCutAngleDeg(prev, start, end),
      endCutAngleDeg: interiorCutAngleDeg(start, end, next),
      radiusMm: null,
      center: null,
      sweepAngleDeg: null,
      requiresBending: false,
    };
  });
}

function checkBendWarnings(
  segments: readonly ShapedMemberSegment[],
  minBendRadiusMm: number | null,
  warnings: ShapedFrameWarning[],
): void {
  const arcSegs = segments.filter((s) => s.requiresBending && s.radiusMm != null);
  if (arcSegs.length === 0) return;

  if (minBendRadiusMm == null) {
    warnings.push({
      code: 'W_BEND_RADIUS_UNKNOWN',
      severity: 'warning',
      messageCs:
        'Minimální poloměr ohybu profilu není zadán (null) — nelze ověřit ohýbatelnost oblouku. Doplňte údaj z katalogu Cortizo.',
    });
    return;
  }

  for (const seg of arcSegs) {
    if (seg.radiusMm != null && seg.radiusMm < minBendRadiusMm) {
      warnings.push({
        code: 'E_BEND_RADIUS_EXCEEDED',
        severity: 'error',
        messageCs: `${seg.labelCs}: poloměr ohybu (${round2(seg.radiusMm)} mm) je menší než katalogové minimum (${round2(minBendRadiusMm)} mm).`,
      });
    }
  }
}

export function buildShapedFrameGeometry(input: ShapedFrameInput): ShapedFrameGeometryResult {
  const w = Math.max(100, input.widthMm);
  const h = Math.max(100, input.heightMm);
  const visibleWidth =
    input.profileVisibleWidthMm != null &&
    Number.isFinite(input.profileVisibleWidthMm) &&
    input.profileVisibleWidthMm > 0
      ? input.profileVisibleWidthMm
      : null;
  const minBend =
    input.minBendRadiusMm != null &&
    Number.isFinite(input.minBendRadiusMm) &&
    input.minBendRadiusMm > 0
      ? input.minBendRadiusMm
      : null;

  const warnings: ShapedFrameWarning[] = [];
  if (visibleWidth == null) {
    warnings.push({
      code: 'missing_catalog_data',
      severity: 'warning',
      messageCs:
        'Viditelná šířka profilu není zadána (null) — vnitřní obrys se nepočítá, zobrazen pouze vnější tvar.',
    });
  }

  let outerPoints: Point2D[] = [];
  let innerPoints: Point2D[] | null = null;
  let outerSvgPath = '';
  let innerSvgPath: string | null = null;
  let segments: ShapedMemberSegment[] = [];
  const isArchShape =
    input.shape === 'segment_arch' || input.shape === 'semicircle' || input.shape === 'circle';

  if (input.shape === 'trapezoid') {
    const hLeft = Math.max(50, Math.min(h, input.leftHeightMm ?? Math.round(h * 0.65)));
    outerPoints = ensureCCW([
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: h },
      { x: 0, y: hLeft },
    ]);
    segments = buildPolygonSegments(outerPoints);
    outerSvgPath = buildPolygonSvgPath(outerPoints);
    if (visibleWidth != null) {
      innerPoints = offsetPolygonInward(outerPoints, visibleWidth);
      innerSvgPath = innerPoints ? buildPolygonSvgPath(innerPoints) : null;
    }
  } else if (input.shape === 'gable') {
    const springH = Math.max(50, Math.min(h - 20, input.springHeightMm ?? Math.round(h * 0.6)));
    outerPoints = ensureCCW([
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: springH },
      { x: w / 2, y: h },
      { x: 0, y: springH },
    ]);
    segments = buildPolygonSegments(outerPoints);
    outerSvgPath = buildPolygonSvgPath(outerPoints);
    if (visibleWidth != null) {
      innerPoints = offsetPolygonInward(outerPoints, visibleWidth);
      innerSvgPath = innerPoints ? buildPolygonSvgPath(innerPoints) : null;
    }
  } else if (input.shape === 'regular_polygon') {
    const sides = Math.max(3, Math.min(12, Math.round(input.sides ?? 6)));
    const radius = Math.min(w, h) / 2;
    const cx = radius;
    const cy = radius;
    const rawPts: Point2D[] = [];
    for (let i = 0; i < sides; i += 1) {
      const angle = (2 * Math.PI * i) / sides - Math.PI / 2;
      rawPts.push({
        x: round2(cx + radius * Math.cos(angle)),
        y: round2(cy + radius * Math.sin(angle)),
      });
    }
    outerPoints = ensureCCW(rawPts);
    segments = buildPolygonSegments(outerPoints);
    outerSvgPath = buildPolygonSvgPath(outerPoints);
    if (visibleWidth != null) {
      innerPoints = offsetPolygonInward(outerPoints, visibleWidth);
      innerSvgPath = innerPoints ? buildPolygonSvgPath(innerPoints) : null;
    }
  } else if (input.shape === 'circle') {
    const r = w / 2;
    const cx = r;
    const cy = r;
    const steps = 48;
    for (let i = 0; i < steps; i += 1) {
      const a = (2 * Math.PI * i) / steps;
      outerPoints.push({ x: round2(cx + r * Math.cos(a)), y: round2(cy + r * Math.sin(a)) });
    }
    outerSvgPath = `M ${round2(cx - r)} ${round2(cy)} A ${round2(r)} ${round2(r)} 0 1 0 ${round2(cx + r)} ${round2(cy)} A ${round2(r)} ${round2(r)} 0 1 0 ${round2(cx - r)} ${round2(cy)} Z`;
    if (visibleWidth != null && visibleWidth < r) {
      const ri = r - visibleWidth;
      innerPoints = [];
      for (let i = 0; i < steps; i += 1) {
        const a = (2 * Math.PI * i) / steps;
        innerPoints.push({ x: round2(cx + ri * Math.cos(a)), y: round2(cy + ri * Math.sin(a)) });
      }
      innerSvgPath = `M ${round2(cx - ri)} ${round2(cy)} A ${round2(ri)} ${round2(ri)} 0 1 0 ${round2(cx + ri)} ${round2(cy)} A ${round2(ri)} ${round2(ri)} 0 1 0 ${round2(cx - ri)} ${round2(cy)} Z`;
    }
    // Dva půlkruhové obloukové členy (pro reálnou výrobu ohýbaného kruhového rámu)
    const halfCircumference = round2(Math.PI * r);
    segments = [
      {
        id: 'arc_1',
        labelCs: 'Oblouk 1 (horní půlkruh)',
        kind: 'arc',
        start: { x: 0, y: round2(cy) },
        end: { x: round2(w), y: round2(cy) },
        lengthMm: halfCircumference,
        startCutAngleDeg: 90,
        endCutAngleDeg: 90,
        radiusMm: round2(r),
        center: { x: round2(cx), y: round2(cy) },
        sweepAngleDeg: 180,
        requiresBending: true,
      },
      {
        id: 'arc_2',
        labelCs: 'Oblouk 2 (spodní půlkruh)',
        kind: 'arc',
        start: { x: round2(w), y: round2(cy) },
        end: { x: 0, y: round2(cy) },
        lengthMm: halfCircumference,
        startCutAngleDeg: 90,
        endCutAngleDeg: 90,
        radiusMm: round2(r),
        center: { x: round2(cx), y: round2(cy) },
        sweepAngleDeg: 180,
        requiresBending: true,
      },
    ];
  } else if (input.shape === 'semicircle') {
    const r = w / 2;
    const cx = r;
    const steps = 28;
    outerPoints.push({ x: 0, y: 0 });
    outerPoints.push({ x: round2(w), y: 0 });
    for (let i = 1; i < steps; i += 1) {
      const a = (Math.PI * i) / steps;
      outerPoints.push({ x: round2(cx + r * Math.cos(a)), y: round2(r * Math.sin(a)) });
    }
    outerSvgPath = `M 0 0 L ${round2(w)} 0 A ${round2(r)} ${round2(r)} 0 0 1 0 0 Z`;
    if (visibleWidth != null && visibleWidth < r - 1) {
      const ri = r - visibleWidth;
      const dx = Math.sqrt(Math.max(0, ri * ri - visibleWidth * visibleWidth));
      if (dx > 1) {
        innerPoints = [
          { x: round2(cx - dx), y: round2(visibleWidth) },
          { x: round2(cx + dx), y: round2(visibleWidth) },
          { x: round2(cx), y: round2(ri) },
        ];
        innerSvgPath = `M ${round2(cx - dx)} ${round2(visibleWidth)} L ${round2(cx + dx)} ${round2(visibleWidth)} A ${round2(ri)} ${round2(ri)} 0 0 1 ${round2(cx - dx)} ${round2(visibleWidth)} Z`;
      }
    }
    segments = [
      {
        id: 'base',
        labelCs: 'Spodní parapetní rám',
        kind: 'line',
        start: { x: 0, y: 0 },
        end: { x: round2(w), y: 0 },
        lengthMm: round2(w),
        startCutAngleDeg: 45,
        endCutAngleDeg: 45,
        radiusMm: null,
        center: null,
        sweepAngleDeg: null,
        requiresBending: false,
      },
      {
        id: 'arc_1',
        labelCs: 'Půlkruhový oblouk',
        kind: 'arc',
        start: { x: round2(w), y: 0 },
        end: { x: 0, y: 0 },
        lengthMm: round2(Math.PI * r),
        startCutAngleDeg: 45,
        endCutAngleDeg: 45,
        radiusMm: round2(r),
        center: { x: round2(cx), y: 0 },
        sweepAngleDeg: 180,
        requiresBending: true,
      },
    ];
  } else {
    // segment_arch
    const springH = Math.max(50, Math.min(h - 20, input.springHeightMm ?? Math.round(h * 0.65)));
    const rise = Math.max(20, h - springH);
    const radius = (w * w) / (8 * rise) + rise / 2;
    const cy = springH + rise - radius;
    const cx = w / 2;
    const halfAngle = Math.asin(Math.max(-1, Math.min(1, w / (2 * radius))));
    const sweepDeg = round2((2 * halfAngle * 180) / Math.PI);
    const arcLen = round2(2 * radius * halfAngle);

    outerPoints.push({ x: 0, y: 0 }, { x: round2(w), y: 0 }, { x: round2(w), y: round2(springH) });
    const steps = 24;
    for (let i = 1; i < steps; i += 1) {
      const a = Math.PI / 2 - halfAngle + (2 * halfAngle * i) / steps;
      outerPoints.push({
        x: round2(cx + radius * Math.cos(a)),
        y: round2(cy + radius * Math.sin(a)),
      });
    }
    outerPoints.push({ x: 0, y: round2(springH) });
    outerSvgPath = `M 0 0 L ${round2(w)} 0 L ${round2(w)} ${round2(springH)} A ${round2(radius)} ${round2(radius)} 0 0 1 0 ${round2(springH)} Z`;

    if (visibleWidth != null && visibleWidth < w / 2 - 2 && visibleWidth < radius - 2) {
      const ri = radius - visibleWidth;
      const xIn = w - visibleWidth;
      const dy = Math.sqrt(Math.max(0, ri * ri - (xIn - cx) * (xIn - cx)));
      const ySpringIn = cy + dy;
      innerPoints = [
        { x: round2(visibleWidth), y: round2(visibleWidth) },
        { x: round2(xIn), y: round2(visibleWidth) },
        { x: round2(xIn), y: round2(ySpringIn) },
        { x: round2(visibleWidth), y: round2(ySpringIn) },
      ];
      innerSvgPath = `M ${round2(visibleWidth)} ${round2(visibleWidth)} L ${round2(xIn)} ${round2(visibleWidth)} L ${round2(xIn)} ${round2(ySpringIn)} A ${round2(ri)} ${round2(ri)} 0 0 1 ${round2(visibleWidth)} ${round2(ySpringIn)} Z`;
    }

    const tangentAngleDeg = round2((halfAngle * 180) / Math.PI);
    const springCutDeg = round2((90 + (90 - tangentAngleDeg)) / 2);

    segments = [
      {
        id: 'base',
        labelCs: 'Spodní rám',
        kind: 'line',
        start: { x: 0, y: 0 },
        end: { x: round2(w), y: 0 },
        lengthMm: round2(w),
        startCutAngleDeg: 45,
        endCutAngleDeg: 45,
        radiusMm: null,
        center: null,
        sweepAngleDeg: null,
        requiresBending: false,
      },
      {
        id: 'right_jamb',
        labelCs: 'Pravá stojka',
        kind: 'line',
        start: { x: round2(w), y: 0 },
        end: { x: round2(w), y: round2(springH) },
        lengthMm: round2(springH),
        startCutAngleDeg: 45,
        endCutAngleDeg: springCutDeg,
        radiusMm: null,
        center: null,
        sweepAngleDeg: null,
        requiresBending: false,
      },
      {
        id: 'arch_top',
        labelCs: 'Segmentový oblouk',
        kind: 'arc',
        start: { x: round2(w), y: round2(springH) },
        end: { x: 0, y: round2(springH) },
        lengthMm: arcLen,
        startCutAngleDeg: springCutDeg,
        endCutAngleDeg: springCutDeg,
        radiusMm: round2(radius),
        center: { x: round2(cx), y: round2(cy) },
        sweepAngleDeg: sweepDeg,
        requiresBending: true,
      },
      {
        id: 'left_jamb',
        labelCs: 'Levá stojka',
        kind: 'line',
        start: { x: 0, y: round2(springH) },
        end: { x: 0, y: 0 },
        lengthMm: round2(springH),
        startCutAngleDeg: springCutDeg,
        endCutAngleDeg: 45,
        radiusMm: null,
        center: null,
        sweepAngleDeg: null,
        requiresBending: false,
      },
    ];
  }

  checkBendWarnings(segments, minBend, warnings);

  const hasMissing = visibleWidth == null || warnings.some((wItem) => wItem.code === 'W_BEND_RADIUS_UNKNOWN');

  return {
    shape: input.shape,
    status: visibleWidth == null ? 'missing_catalog_data' : 'ok',
    outerPoints,
    innerPoints,
    outerSvgPath,
    innerSvgPath,
    boundingBox: computeBoundingBox(outerPoints),
    segments,
    warnings,
    isArchShape,
    profileVisibleWidthMm: visibleWidth,
    minBendRadiusMm: minBend,
    approximate: hasMissing,
  };
}
