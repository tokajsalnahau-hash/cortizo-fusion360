import type { OpenCascadeInstance, TopoDS_Shape } from 'opencascade.js';
import type { Point2D } from '../../../data/cortizo';
import type { PartMeshPacket } from '../../meshTypes';
import { OcctScope } from './occtScope';
import { computeShapeMassProperties, tessellateOcctShape } from './tessellator';

/**
 * Stavitel pokosových 3D B-Rep členů atypického okna přes OpenCascade.js.
 *
 * Pravidlo č. 2: Pokud uživatel nedodá vlastní DXF/STEP obrys profilu, použije se
 * výhradně náhradní dutý obdélník s povinným viditelným označením:
 *   "NÁHRADNÍ PRŮŘEZ, NEJDE O SKUTEČNÝ TVAR PROFILU"
 */

export const FALLBACK_CROSS_SECTION_LABEL_CS =
  'NÁHRADNÍ PRŮŘEZ, NEJDE O SKUTEČNÝ TVAR PROFILU';

export interface ShapedMember3DInput {
  readonly id: string;
  readonly labelCs: string;
  readonly kind: 'line' | 'arc';
  readonly start: { readonly x: number; readonly y: number };
  readonly end: { readonly x: number; readonly y: number };
  readonly lengthMm: number;
  readonly startCutAngleDeg: number;
  readonly endCutAngleDeg: number;
}

export interface CustomProfileContour2D {
  readonly profileCode: string;
  /** Vnější uzavřená smyčka průřezu v mm (souřadnice u = šířka, v = hloubka). */
  readonly outerLoop: readonly Point2D[];
  /** Volitelná tloušťka stěny pro náhradní výpočet nebo vnitřní otvory. */
  readonly holes?: readonly (readonly Point2D[])[];
}

export interface ShapedFrame3DBuildOptions {
  /** Volitelný uživatelem dodaný obrys profilu (DXF/STEP). `null` = náhradní dutý obdélník. */
  readonly customContour: CustomProfileContour2D | null;
  /** Šířka náhradního dutého obdélníku v mm (použito pouze pokud `customContour === null`). */
  readonly fallbackWidthMm: number;
  /** Hloubka náhradního dutého obdélníku v mm (použito pouze pokud `customContour === null`). */
  readonly fallbackDepthMm: number;
  /** Tloušťka stěny náhradního dutého obdélníku v mm. */
  readonly fallbackWallMm: number;
  /** Sestavit pruty do jejich skutečné 3D pozice a směru v rovině XY (pro náhled ve viewportu). */
  readonly assembleInWorld?: boolean;
  /** Volitelný 3D posun celé sestavy atypického rámu (mm). */
  readonly offsetMm?: readonly [number, number, number];
}

export interface BuiltShapedMember3D {
  readonly id: string;
  readonly labelCs: string;
  readonly profileCode: string | null;
  readonly source: 'contour' | 'equivalent';
  readonly approximate: boolean;
  readonly warningLabelCs: string | null;
  readonly lengthMm: number;
  readonly startCutAngleDeg: number;
  readonly endCutAngleDeg: number;
  readonly volumeMm3: number;
  readonly surfaceAreaMm2: number;
  readonly mesh: PartMeshPacket;
}

export interface BuiltShapedFrame3DResult {
  readonly members: readonly BuiltShapedMember3D[];
  readonly totalVolumeMm3: number;
  readonly source: 'contour' | 'equivalent';
  readonly approximate: boolean;
  readonly warningLabelCs: string | null;
}

function makeWireFromPoints(
  oc: OpenCascadeInstance,
  scope: OcctScope,
  pts: readonly Point2D[],
  zPlane = 0,
) {
  const wireBuilder = scope.track(new oc.BRepBuilderAPI_MakeWire_1());
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    const p1 = scope.track(new oc.gp_Pnt_3(a[0], a[1], zPlane));
    const p2 = scope.track(new oc.gp_Pnt_3(b[0], b[1], zPlane));
    const edgeMaker = scope.track(new oc.BRepBuilderAPI_MakeEdge_3(p1, p2));
    if (edgeMaker.IsDone()) {
      wireBuilder.Add_1(edgeMaker.Edge());
    }
  }
  return wireBuilder.Wire();
}

function makeFallbackHollowRectLoops(
  widthMm: number,
  depthMm: number,
  wallMm: number,
): { outer: Point2D[]; hole: Point2D[] } {
  const w = Math.max(10, widthMm);
  const d = Math.max(10, depthMm);
  const t = Math.max(1, Math.min(wallMm, Math.min(w, d) / 2 - 0.5));
  const outer: Point2D[] = [
    [-d / 2, -w / 2],
    [d / 2, -w / 2],
    [d / 2, w / 2],
    [-d / 2, w / 2],
  ];
  const hole: Point2D[] = [
    [-d / 2 + t, -w / 2 + t],
    [-d / 2 + t, w / 2 - t],
    [d / 2 - t, w / 2 - t],
    [d / 2 - t, -w / 2 + t],
  ];
  return { outer, hole };
}

function applyEndMitreCut(
  oc: OpenCascadeInstance,
  scope: OcctScope,
  shape: TopoDS_Shape,
  atZ: number,
  angleDeg: number,
  isEndCap: boolean,
): TopoDS_Shape {
  const clamped = Math.max(15, Math.min(89.5, angleDeg));
  const normalRad = ((90 - clamped) * Math.PI) / 180;
  // Normála řezací roviny směrem ven od ponechané části prutu
  const ny = isEndCap ? Math.sin(normalRad) : -Math.sin(normalRad);
  const nz = isEndCap ? Math.cos(normalRad) : -Math.cos(normalRad);

  const origin = scope.track(new oc.gp_Pnt_3(0, 0, atZ));
  const dir = scope.track(new oc.gp_Dir_4(0, ny, nz));
  const pln = scope.track(new oc.gp_Pln_3(origin, dir));
  const faceMaker = scope.track(new oc.BRepBuilderAPI_MakeFace_9(pln, -500, 500, -500, 500));
  const cutPrismDir = scope.track(new oc.gp_Vec_4(0, ny * 600, nz * 600));
  const cutter = scope.track(new oc.BRepPrimAPI_MakePrism_1(faceMaker.Face(), cutPrismDir, false, true));
  const progress = scope.track(new oc.Message_ProgressRange_1());
  const cutOp = scope.track(new oc.BRepAlgoAPI_Cut_3(shape, cutter.Shape(), progress));
  if (cutOp.IsDone() && !cutOp.Shape().IsNull()) {
    return cutOp.Shape();
  }
  return shape;
}

/**
 * Postaví jednotlivé pokosové 3D členy atypického okna (z výstupu `shapedFrameGeometry.ts`)
 * pomocí OpenCascade.js extruze a boolean pokosových řezů.
 */
export function buildShapedFrameMembers3D(
  oc: OpenCascadeInstance,
  segments: readonly ShapedMember3DInput[],
  options: ShapedFrame3DBuildOptions,
): BuiltShapedFrame3DResult {
  const hasCustom = Boolean(options.customContour && options.customContour.outerLoop.length >= 3);
  const source: 'contour' | 'equivalent' = hasCustom ? 'contour' : 'equivalent';
  const approximate = !hasCustom;
  const warningLabelCs = approximate ? FALLBACK_CROSS_SECTION_LABEL_CS : null;

  const builtMembers: BuiltShapedMember3D[] = [];
  let totalVolumeMm3 = 0;

  for (const seg of segments) {
    if (seg.lengthMm <= 1) continue;
    const scope = new OcctScope();
    try {
      let outerLoop: readonly Point2D[];
      let holes: readonly (readonly Point2D[])[];
      if (hasCustom && options.customContour) {
        outerLoop = options.customContour.outerLoop;
        holes = options.customContour.holes ?? [];
      } else {
        const fb = makeFallbackHollowRectLoops(
          options.fallbackWidthMm,
          options.fallbackDepthMm,
          options.fallbackWallMm,
        );
        outerLoop = fb.outer;
        holes = [fb.hole];
      }

      const outerWire = makeWireFromPoints(oc, scope, outerLoop, 0);
      const faceBuilder = scope.track(new oc.BRepBuilderAPI_MakeFace_15(outerWire, false));
      for (const hole of holes) {
        if (hole.length >= 3) {
          const holeWire = makeWireFromPoints(oc, scope, hole, 0);
          const reversedHole = scope.track(oc.TopoDS.Wire_1(holeWire.Reversed()));
          faceBuilder.Add(reversedHole);
        }
      }

      const pad = 40;
      const extrudeVec = scope.track(new oc.gp_Vec_4(0, 0, seg.lengthMm + pad * 2));
      const baseOrigin = scope.track(new oc.gp_Trsf_1());
      const shift = scope.track(new oc.gp_Vec_4(0, 0, -pad));
      baseOrigin.SetTranslation_1(shift);
      const shiftedFace = scope
        .track(new oc.BRepBuilderAPI_Transform_2(faceBuilder.Face(), baseOrigin, true))
        .Shape();
      const prism = scope.track(new oc.BRepPrimAPI_MakePrism_1(shiftedFace, extrudeVec, false, true));
      let memberShape: TopoDS_Shape = prism.Shape();

      if (seg.kind === 'line') {
        memberShape = applyEndMitreCut(oc, scope, memberShape, 0, seg.startCutAngleDeg, false);
        memberShape = applyEndMitreCut(
          oc,
          scope,
          memberShape,
          seg.lengthMm,
          seg.endCutAngleDeg,
          true,
        );
      }

      if (options.assembleInWorld) {
        const dx = seg.end.x - seg.start.x;
        const dy = seg.end.y - seg.start.y;
        const segLen = Math.hypot(dx, dy);
        if (segLen > 1e-3) {
          // Prut je vytažen podél +Z; otočíme +Z do směru (dx, dy, 0) a posuneme do seg.start
          const ux = dx / segLen;
          const uy = dy / segLen;
          // 1) Otočit kolem osy Y o +90° (převede +Z -> +X, +Y zůstává +Y)
          const trsfY = scope.track(new oc.gp_Trsf_1());
          const origin = scope.track(new oc.gp_Pnt_3(0, 0, 0));
          const axisY = scope.track(new oc.gp_Ax1_2(origin, scope.track(new oc.gp_Dir_4(0, 1, 0))));
          trsfY.SetRotation_1(axisY, Math.PI / 2);

          // 2) Otočit kolem osy Z na skutečný úhel úsečky v rovině XY
          const trsfZ = scope.track(new oc.gp_Trsf_1());
          const axisZ = scope.track(new oc.gp_Ax1_2(origin, scope.track(new oc.gp_Dir_4(0, 0, 1))));
          trsfZ.SetRotation_1(axisZ, Math.atan2(uy, ux));

          // 3) Posun do startovního vrcholu + volitelný offset scény
          const ox = options.offsetMm?.[0] ?? 0;
          const oy = options.offsetMm?.[1] ?? 0;
          const oz = options.offsetMm?.[2] ?? 0;
          const trsfMove = scope.track(new oc.gp_Trsf_1());
          trsfMove.SetTranslation_1(scope.track(new oc.gp_Vec_4(seg.start.x + ox, seg.start.y + oy, oz)));

          const s1 = scope.track(new oc.BRepBuilderAPI_Transform_2(memberShape, trsfY, true)).Shape();
          const s2 = scope.track(new oc.BRepBuilderAPI_Transform_2(s1, trsfZ, true)).Shape();
          memberShape = scope.track(new oc.BRepBuilderAPI_Transform_2(s2, trsfMove, true)).Shape();
        }
      }

      const mass = computeShapeMassProperties(oc, memberShape);
      const mesh = tessellateOcctShape(
        oc,
        memberShape,
        seg.id,
        seg.labelCs,
        approximate ? 'aluminum-brushed' : 'steel-machined',
        0.6,
        0.4,
      );

      totalVolumeMm3 += mass.volumeMm3;
      builtMembers.push({
        id: seg.id,
        labelCs: seg.labelCs,
        profileCode: options.customContour?.profileCode ?? null,
        source,
        approximate,
        warningLabelCs,
        lengthMm: seg.lengthMm,
        startCutAngleDeg: seg.startCutAngleDeg,
        endCutAngleDeg: seg.endCutAngleDeg,
        volumeMm3: Math.round(mass.volumeMm3 * 100) / 100,
        surfaceAreaMm2: Math.round(mass.surfaceAreaMm2 * 100) / 100,
        mesh,
      });
    } finally {
      scope.dispose();
    }
  }

  return {
    members: builtMembers,
    totalVolumeMm3: Math.round(totalVolumeMm3 * 100) / 100,
    source,
    approximate,
    warningLabelCs,
  };
}
