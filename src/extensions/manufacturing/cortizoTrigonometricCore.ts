import {
  getCortizoSystemSpec,
  type CortizoProfileSystemId,
  type CortizoSystemSpec,
} from '../../data/cortizo/cortizoSystemDatabase';

/**
 * Modul 2: Goniometrické výpočetní jádro pro hliníkové systémy Cortizo.
 * Z vnějších rozměrů W, H a šikminy (levá/pravá výška či štít) počítá:
 * - přesné délky vnější i vnitřní v drážce pomocí cot(θ),
 * - vnitřní úhly polygonu, úhly pokosových řezů θ = γ/2 i nastavení kotouče pily (90° − θ),
 * - čisté rozměry skla (včetně šikmého skla), plochu, hmotnost a součinitel Uw (EN ISO 10077-1),
 * - kontrolu limitů řezu (min/max úhel, min/max délka) a tloušťky zasklení.
 */

export type CortizoWindowShapeKind = 'rectangle' | 'trapezoid_slope' | 'gable';
export type CortizoOpeningKind = 'fixed' | 'turn_tilt';

export interface CortizoTrigonometricInput {
  readonly systemId: CortizoProfileSystemId;
  readonly systemOverride?: CortizoSystemSpec;
  readonly shapeKind: CortizoWindowShapeKind;
  readonly openingKind: CortizoOpeningKind;
  /** Celková šířka prvku W v mm. */
  readonly widthMm: number;
  /** Pravá (nebo hlavní vrcholová) výška H v mm. */
  readonly heightMm: number;
  /** Levá výška H_L u lichoběžníku nebo výška náběhu u štítu v mm. */
  readonly leftHeightMm?: number;
  /** Tloušťka izolačního skla v mm (ověřuje se proti minGlassMm..maxGlassMm). */
  readonly glassThicknessMm: number;
  /** Součinitel prostupu tepla skla Ug (W/m²K). */
  readonly glassUgWPerM2K?: number;
  /** Součet tlouštěk skleněných tabulí bez plynových dutin v mm (např. 4+4+4 = 12 mm; výchozí 8 mm u dvojskla / 12 mm u trojskla). */
  readonly glassPaneSumMm?: number;
  /** Volitelná vlastní síla stěny profilu v mm pro parametrickou skicu / 3D generátor. */
  readonly wallThicknessMm?: number;
}

export interface Point2DMm {
  readonly x: number;
  readonly y: number;
}

export interface CortizoProfileCutPiece {
  readonly id: string;
  readonly role: 'frame' | 'sash' | 'glazing_bead';
  readonly labelCs: string;
  readonly profileCode: string;
  readonly outerLengthMm: number;
  readonly innerLengthMm: number;
  readonly startInteriorDeg: number;
  readonly endInteriorDeg: number;
  readonly startMitreHalfDeg: number;
  readonly endMitreHalfDeg: number;
  readonly startSawTiltDeg: number;
  readonly endSawTiltDeg: number;
  readonly slopeAngleDeg: number;
  readonly isNonRightAngle: boolean;
  readonly startPoint: Point2DMm;
  readonly endPoint: Point2DMm;
}

export interface CortizoGlassCalculation {
  readonly polygonPoints: readonly Point2DMm[];
  readonly boundingWidthMm: number;
  readonly boundingHeightMm: number;
  readonly bottomEdgeMm: number;
  readonly leftEdgeMm: number;
  readonly rightEdgeMm: number;
  readonly topSlopeEdgeMm: number;
  readonly areaM2: number;
  readonly perimeterM: number;
  readonly weightKg: number;
  readonly thicknessMm: number;
  readonly ugWPerM2K: number;
}

export interface CortizoThermalSummary {
  readonly windowAreaM2: number;
  readonly frameAreaM2: number;
  readonly glassAreaM2: number;
  readonly glassPerimeterM: number;
  readonly ufWPerM2K: number;
  readonly ugWPerM2K: number;
  readonly psiWPerMK: number;
  readonly uwWPerM2K: number;
  readonly ptmMm: number;
}

export interface CortizoValidationIssue {
  readonly code:
    | 'E_GLASS_THICKNESS_RANGE'
    | 'E_SAW_ANGLE_LIMIT'
    | 'E_PIECE_LENGTH_LIMIT'
    | 'W_SLOPE_ON_SLIDING'
    | 'W_SASH_WEIGHT_LIMIT'
    | 'W_SASH_DIMENSIONS_LIMIT';
  readonly severity: 'error' | 'warning';
  readonly messageCs: string;
}

export interface CortizoTrigonometricResult {
  readonly spec: CortizoSystemSpec;
  readonly input: CortizoTrigonometricInput;
  readonly slopeAngleDeg: number;
  readonly roofPitchRad: number;
  readonly outerPolygon: readonly Point2DMm[];
  readonly framePieces: readonly CortizoProfileCutPiece[];
  readonly sashPieces: readonly CortizoProfileCutPiece[];
  readonly glazingBeadPieces: readonly CortizoProfileCutPiece[];
  readonly glass: CortizoGlassCalculation;
  readonly thermal: CortizoThermalSummary;
  readonly issues: readonly CortizoValidationIssue[];
  readonly isValidForSaw: boolean;
  readonly nonRightCornerCount: number;
  readonly rightCornerCount: number;
  readonly sashEstimatedWeightKg: number;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

function normalize(vx: number, vy: number): [number, number] {
  const len = Math.hypot(vx, vy);
  if (len < 1e-9) return [0, 0];
  return [vx / len, vy / len];
}

export function polygonAreaMm2(pts: readonly Point2DMm[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) * 0.5;
}

function ensureCCW(pts: readonly Point2DMm[]): Point2DMm[] {
  let signed = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    signed += a.x * b.y - b.x * a.y;
  }
  return signed < 0 ? [...pts].reverse() : [...pts];
}

/**
 * Goniometrický posun konvexního/jednoduchého CCW polygonu směrem dovnitř o `offsetMm`.
 */
export function offsetPolygonInwardMm(
  ccw: readonly Point2DMm[],
  offsetMm: number,
): Point2DMm[] {
  const n = ccw.length;
  if (n < 3) return [];
  const out: Point2DMm[] = [];
  for (let i = 0; i < n; i += 1) {
    const prev = ccw[(i - 1 + n) % n]!;
    const curr = ccw[i]!;
    const next = ccw[(i + 1) % n]!;
    const [e1x, e1y] = normalize(curr.x - prev.x, curr.y - prev.y);
    const [e2x, e2y] = normalize(next.x - curr.x, next.y - curr.y);
    const n1x = -e1y;
    const n1y = e1x;
    const n2x = -e2y;
    const n2y = e2x;

    const p1x = curr.x + n1x * offsetMm;
    const p1y = curr.y + n1y * offsetMm;
    const p2x = curr.x + n2x * offsetMm;
    const p2y = curr.y + n2y * offsetMm;

    const det = e1x * e2y - e1y * e2x;
    if (Math.abs(det) < 1e-6) {
      out.push({ x: round2(p1x), y: round2(p1y) });
      continue;
    }
    const t = ((p2x - p1x) * e2y - (p2y - p1y) * e2x) / det;
    out.push({
      x: round2(p1x + e1x * t),
      y: round2(p1y + e1y * t),
    });
  }
  return out;
}

function vertexInteriorDeg(prev: Point2DMm, curr: Point2DMm, next: Point2DMm): number {
  const [v1x, v1y] = normalize(prev.x - curr.x, prev.y - curr.y);
  const [v2x, v2y] = normalize(next.x - curr.x, next.y - curr.y);
  const dot = Math.max(-1, Math.min(1, v1x * v2x + v1y * v2y));
  return radToDeg(Math.acos(dot));
}

function buildCutPiecesFromLoop(
  ccw: readonly Point2DMm[],
  role: 'frame' | 'sash' | 'glazing_bead',
  profileCode: string,
  profileWidthMm: number,
  labelsCs: readonly string[],
): CortizoProfileCutPiece[] {
  const n = ccw.length;
  return ccw.map((start, i) => {
    const end = ccw[(i + 1) % n]!;
    const prev = ccw[(i - 1 + n) % n]!;
    const next = ccw[(i + 2) % n]!;

    const outerLengthMm = Math.hypot(end.x - start.x, end.y - start.y);
    const startInteriorDeg = vertexInteriorDeg(prev, start, end);
    const endInteriorDeg = vertexInteriorDeg(start, end, next);
    const startMitreHalfDeg = startInteriorDeg / 2;
    const endMitreHalfDeg = endInteriorDeg / 2;

    // Odklon řezu pily od kolmice na osu prutu (u 90° rohu je pokos 45° a náklon pily 45°)
    const startSawTiltDeg = 90 - startMitreHalfDeg;
    const endSawTiltDeg = 90 - endMitreHalfDeg;

    // Přesná goniometrická korekce vnitřní délky v polodrážce: L_in = L_out - B * (cot(θ1) + cot(θ2))
    const cot1 = 1 / Math.max(0.05, Math.tan((startMitreHalfDeg * Math.PI) / 180));
    const cot2 = 1 / Math.max(0.05, Math.tan((endMitreHalfDeg * Math.PI) / 180));
    const innerLengthMm = Math.max(0, outerLengthMm - profileWidthMm * (cot1 + cot2));

    const dx = Math.abs(end.x - start.x);
    const dy = Math.abs(end.y - start.y);
    const slopeAngleDeg = dx < 1e-6 ? 90 : radToDeg(Math.atan2(dy, dx));
    const isNonRightAngle =
      Math.abs(startInteriorDeg - 90) > 0.25 || Math.abs(endInteriorDeg - 90) > 0.25;

    return {
      id: `${role}_${i + 1}`,
      role,
      labelCs: labelsCs[i] ?? `Prut ${i + 1}`,
      profileCode,
      outerLengthMm: round2(outerLengthMm),
      innerLengthMm: round2(innerLengthMm),
      startInteriorDeg: round2(startInteriorDeg),
      endInteriorDeg: round2(endInteriorDeg),
      startMitreHalfDeg: round2(startMitreHalfDeg),
      endMitreHalfDeg: round2(endMitreHalfDeg),
      startSawTiltDeg: round2(startSawTiltDeg),
      endSawTiltDeg: round2(endSawTiltDeg),
      slopeAngleDeg: round2(slopeAngleDeg),
      isNonRightAngle,
      startPoint: { x: round2(start.x), y: round2(start.y) },
      endPoint: { x: round2(end.x), y: round2(end.y) },
    };
  });
}

export function solveCortizoTrigonometry(
  input: CortizoTrigonometricInput,
): CortizoTrigonometricResult {
  const spec = input.systemOverride ?? getCortizoSystemSpec(input.systemId);
  const w = Math.max(250, input.widthMm);
  const hRight = Math.max(250, input.heightMm);
  const hLeft =
    input.shapeKind === 'rectangle'
      ? hRight
      : Math.max(200, Math.min(hRight - 1, input.leftHeightMm ?? Math.round(hRight * 0.65)));

  let rawPolygon: Point2DMm[];
  let frameLabels: string[];
  let slopeAngleDeg = 0;

  if (input.shapeKind === 'rectangle') {
    rawPolygon = [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: hRight },
      { x: 0, y: hRight },
    ];
    frameLabels = ['Spodní rám', 'Pravá stojka rámu', 'Horní rám', 'Levá stojka rámu'];
  } else if (input.shapeKind === 'trapezoid_slope') {
    rawPolygon = [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: hRight },
      { x: 0, y: hLeft },
    ];
    slopeAngleDeg = round2(radToDeg(Math.atan2(Math.abs(hRight - hLeft), w)));
    frameLabels = ['Spodní rám', 'Pravá stojka rámu', 'Šikmý horní rám', 'Levá stojka rámu'];
  } else {
    // gable (štít)
    const springH = Math.max(200, Math.min(hRight - 40, input.leftHeightMm ?? Math.round(hRight * 0.62)));
    rawPolygon = [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: springH },
      { x: w / 2, y: hRight },
      { x: 0, y: springH },
    ];
    slopeAngleDeg = round2(radToDeg(Math.atan2(hRight - springH, w / 2)));
    frameLabels = [
      'Spodní rám',
      'Pravá stojka rámu',
      'Pravý šikmý štít',
      'Levý šikmý štít',
      'Levá stojka rámu',
    ];
  }

  const outerPolygon = ensureCCW(rawPolygon);
  const framePieces = buildCutPiecesFromLoop(
    outerPolygon,
    'frame',
    spec.bom.frameProfileCode,
    spec.frameVisibleWidthMm,
    frameLabels,
  );

  // Pokud jde o otvíravé okno, křídlo je odsazeno dovnitř od vnější hrany rámu o (frameVisibleWidth - sashOverlap)
  let sashPieces: CortizoProfileCutPiece[] = [];
  let innerSightlineOffsetFromOuter = spec.frameVisibleWidthMm;

  if (input.openingKind === 'turn_tilt') {
    const sashOuterOffset = Math.max(10, spec.frameVisibleWidthMm - spec.sashOverlapMm);
    const sashOuterLoop = offsetPolygonInwardMm(outerPolygon, sashOuterOffset);
    const sashLabels = frameLabels.map((l) => l.replace('rám', 'křídlo').replace('Rám', 'Křídlo'));
    sashPieces = buildCutPiecesFromLoop(
      sashOuterLoop,
      'sash',
      spec.bom.sashProfileCode,
      spec.sashVisibleWidthMm,
      sashLabels,
    );
    innerSightlineOffsetFromOuter = sashOuterOffset + spec.sashVisibleWidthMm;
  }

  // Zasklívací otvor a rozměry skla (posun do polodrážky + vůle zasklení)
  const beadLoop = offsetPolygonInwardMm(outerPolygon, innerSightlineOffsetFromOuter);
  const beadLabels = frameLabels.map((l) => l.replace(/rám/gi, 'zaskl. lišta'));
  const glazingBeadPieces = buildCutPiecesFromLoop(
    beadLoop,
    'glazing_bead',
    spec.bom.glazingBeadCode,
    20,
    beadLabels,
  );

  const glassOffset = Math.max(
    12,
    innerSightlineOffsetFromOuter - spec.glazing.rabbetDepthMm + spec.glazing.edgeClearanceMm,
  );
  const glassPolygon = offsetPolygonInwardMm(outerPolygon, glassOffset);

  let gMinX = Infinity;
  let gMinY = Infinity;
  let gMaxX = -Infinity;
  let gMaxY = -Infinity;
  let gPerimMm = 0;
  for (let i = 0; i < glassPolygon.length; i += 1) {
    const a = glassPolygon[i]!;
    const b = glassPolygon[(i + 1) % glassPolygon.length]!;
    if (a.x < gMinX) gMinX = a.x;
    if (a.y < gMinY) gMinY = a.y;
    if (a.x > gMaxX) gMaxX = a.x;
    if (a.y > gMaxY) gMaxY = a.y;
    gPerimMm += Math.hypot(b.x - a.x, b.y - a.y);
  }

  const glassEdgeLen = (idx: number): number => {
    const a = glassPolygon[idx];
    const b = glassPolygon[(idx + 1) % glassPolygon.length];
    return a && b ? round2(Math.hypot(b.x - a.x, b.y - a.y)) : 0;
  };

  const glassAreaM2 = round3(polygonAreaMm2(glassPolygon) / 1_000_000);
  const totalWindowAreaM2 = round3(polygonAreaMm2(outerPolygon) / 1_000_000);
  const frameAreaM2 = round3(Math.max(0.01, totalWindowAreaM2 - glassAreaM2));
  const defaultGlassPaneSum = input.glassThicknessMm >= 34 ? 12 : 8;
  const paneSumMm = input.glassPaneSumMm ?? defaultGlassPaneSum;
  const glassWeightKg = round2(
    glassAreaM2 * paneSumMm * spec.glazing.glassDensityKgPerM2PerMmGlassPane,
  );
  const ug = input.glassUgWPerM2K ?? spec.glazing.defaultUgWPerM2K;
  const glassPerimeterM = round3(gPerimMm / 1000);

  // EN ISO 10077-1: Uw = (Ag * Ug + Af * Uf + lg * Psi_g) / (Ag + Af)
  const uwRaw =
    (glassAreaM2 * ug + frameAreaM2 * spec.ufWPerM2K + glassPerimeterM * spec.psiSpacerWPerMK) /
    Math.max(0.01, glassAreaM2 + frameAreaM2);

  // Hmotnost křídla (hliník křídla + sklo)
  const sashAlWeightKg = sashPieces.reduce(
    (acc, p) => acc + (p.outerLengthMm / 1000) * (spec.sashWeightGPerM / 1000),
    0,
  );
  const sashEstimatedWeightKg =
    input.openingKind === 'turn_tilt' ? round2(sashAlWeightKg + glassWeightKg) : 0;

  // Kontrola všech technických limitů
  const issues: CortizoValidationIssue[] = [];
  if (
    input.glassThicknessMm < spec.glazing.minGlassMm ||
    input.glassThicknessMm > spec.glazing.maxGlassMm
  ) {
    issues.push({
      code: 'E_GLASS_THICKNESS_RANGE',
      severity: 'error',
      messageCs: `Tloušťka skla ${input.glassThicknessMm} mm je mimo katalogový rozsah ${spec.name} (${spec.glazing.minGlassMm}–${spec.glazing.maxGlassMm} mm).`,
    });
  }

  if (spec.purpose === 'sliding' && input.shapeKind !== 'rectangle') {
    issues.push({
      code: 'W_SLOPE_ON_SLIDING',
      severity: 'warning',
      messageCs: `Posuvný systém ${spec.name} není výrobně určen pro šikmé rámy — zvažte pevný zasklený nadsvětlík.`,
    });
  }

  if (
    input.openingKind === 'turn_tilt' &&
    (w > spec.sashLimits.maxSashWidthMm || hRight > spec.sashLimits.maxSashHeightMm)
  ) {
    issues.push({
      code: 'W_SASH_DIMENSIONS_LIMIT',
      severity: 'warning',
      messageCs: `Rozměr ${w}×${hRight} mm překračuje katalogový limit křídla ${spec.name} (${spec.sashLimits.maxSashWidthMm}×${spec.sashLimits.maxSashHeightMm} mm).`,
    });
  }

  if (input.openingKind === 'turn_tilt' && sashEstimatedWeightKg > spec.hardware.maxSashWeightKg) {
    issues.push({
      code: 'W_SASH_WEIGHT_LIMIT',
      severity: 'warning',
      messageCs: `Odhadovaná hmotnost křídla (${sashEstimatedWeightKg} kg) překračuje limit kování ${spec.hardware.maxSashWeightKg} kg.`,
    });
  }

  const allPieces = [...framePieces, ...sashPieces, ...glazingBeadPieces];
  for (const piece of allPieces) {
    if (
      piece.startSawTiltDeg < spec.cutLimits.minCutAngleDeg ||
      piece.startSawTiltDeg > spec.cutLimits.maxCutAngleDeg ||
      piece.endSawTiltDeg < spec.cutLimits.minCutAngleDeg ||
      piece.endSawTiltDeg > spec.cutLimits.maxCutAngleDeg
    ) {
      issues.push({
        code: 'E_SAW_ANGLE_LIMIT',
        severity: 'error',
        messageCs: `${piece.labelCs}: úhel řezu (${piece.startSawTiltDeg}° / ${piece.endSawTiltDeg}°) je mimo rozsah pily (${spec.cutLimits.minCutAngleDeg}°–${spec.cutLimits.maxCutAngleDeg}°).`,
      });
    }
    if (
      piece.outerLengthMm < spec.cutLimits.minPieceLengthMm ||
      piece.outerLengthMm > spec.cutLimits.maxPieceLengthMm
    ) {
      issues.push({
        code: 'E_PIECE_LENGTH_LIMIT',
        severity: 'error',
        messageCs: `${piece.labelCs}: délka ${piece.outerLengthMm} mm je mimo limit řezu (${spec.cutLimits.minPieceLengthMm}–${spec.cutLimits.maxPieceLengthMm} mm).`,
      });
    }
  }

  let nonRightCornerCount = 0;
  let rightCornerCount = 0;
  for (let i = 0; i < outerPolygon.length; i += 1) {
    const prev = outerPolygon[(i - 1 + outerPolygon.length) % outerPolygon.length]!;
    const curr = outerPolygon[i]!;
    const next = outerPolygon[(i + 1) % outerPolygon.length]!;
    const deg = vertexInteriorDeg(prev, curr, next);
    if (Math.abs(deg - 90) <= 0.25) {
      rightCornerCount += 1;
    } else {
      nonRightCornerCount += 1;
    }
  }

  return {
    spec,
    input,
    slopeAngleDeg,
    roofPitchRad: (slopeAngleDeg * Math.PI) / 180,
    outerPolygon,
    framePieces,
    sashPieces,
    glazingBeadPieces,
    glass: {
      polygonPoints: glassPolygon,
      boundingWidthMm: round2(gMaxX - gMinX),
      boundingHeightMm: round2(gMaxY - gMinY),
      bottomEdgeMm: glassEdgeLen(0),
      rightEdgeMm: glassEdgeLen(1),
      topSlopeEdgeMm: glassEdgeLen(2),
      leftEdgeMm: glassEdgeLen(glassPolygon.length - 1),
      areaM2: glassAreaM2,
      perimeterM: glassPerimeterM,
      weightKg: glassWeightKg,
      thicknessMm: input.glassThicknessMm,
      ugWPerM2K: ug,
    },
    thermal: {
      windowAreaM2: totalWindowAreaM2,
      frameAreaM2,
      glassAreaM2,
      glassPerimeterM,
      ufWPerM2K: spec.ufWPerM2K,
      ugWPerM2K: ug,
      psiWPerMK: spec.psiSpacerWPerMK,
      uwWPerM2K: round2(uwRaw),
      ptmMm: spec.ptmMm,
    },
    issues,
    isValidForSaw: !issues.some((iss) => iss.severity === 'error'),
    nonRightCornerCount,
    rightCornerCount,
    sashEstimatedWeightKg,
  };
}
