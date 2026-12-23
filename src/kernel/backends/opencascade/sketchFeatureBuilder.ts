import type { OpenCascadeInstance } from 'opencascade.js';
import type { Point2D } from '../../../data/cortizo';
import type { PartMeshPacket } from '../../meshTypes';
import { OcctScope } from './occtScope';
import { computeShapeMassProperties, tessellateOcctShape } from './tessellator';

export type SketchPlane3D = 'XY' | 'XZ' | 'YZ';
export type SketchSolidOperation = 'extrude' | 'revolve';

export interface SketchFeatureBuildInput {
  readonly id: string;
  readonly name: string;
  readonly plane: SketchPlane3D;
  readonly operation: SketchSolidOperation;
  /** Výška vysunutí v mm (pro `extrude`) nebo úhel rotace ve stupních (pro `revolve`). */
  readonly depthOrAngle: number;
  /** Uzavřený 2D obrys v souřadnicích roviny skici (mm). */
  readonly profilePoints: readonly Point2D[];
  /** Volitelný posun výsledného tělesa ve 3D prostoru (mm). */
  readonly offsetMm?: readonly [number, number, number];
}

export interface BuiltSketchFeature3DResult {
  readonly part: PartMeshPacket;
  readonly volumeMm3: number;
  readonly surfaceAreaMm2: number;
}

function toPlane3D(plane: SketchPlane3D, u: number, v: number): [number, number, number] {
  if (plane === 'XZ') return [u, 0, v];
  if (plane === 'YZ') return [0, v, u];
  return [u, v, 0];
}

function getExtrudeDir(plane: SketchPlane3D, depth: number): [number, number, number] {
  if (plane === 'XZ') return [0, depth, 0];
  if (plane === 'YZ') return [depth, 0, 0];
  return [0, 0, depth];
}

/**
 * Postaví reálné 3D B-Rep těleso (Extrude nebo Revolve) z dokončené 2D skici přes OpenCascade.js.
 */
export function buildSketchFeature3D(
  oc: OpenCascadeInstance,
  input: SketchFeatureBuildInput,
): BuiltSketchFeature3DResult {
  if (input.profilePoints.length < 3) {
    throw new Error(`Skica „${input.name}“ vyžaduje alespoň 3 body pro vytvoření 3D tělesa.`);
  }
  const value = input.depthOrAngle;
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`Neplatná hodnota operace ${input.operation}: ${value}.`);
  }

  const scope = new OcctScope();
  try {
    const poly = scope.track(new oc.BRepBuilderAPI_MakePolygon_1());
    for (const pt of input.profilePoints) {
      let [x, y, z] = toPlane3D(input.plane, pt[0], pt[1]);
      // Pro Revolve kolem osy Y posuneme případné nulové/záporné R mimo osu rotace
      if (input.operation === 'revolve' && input.plane !== 'YZ' && x <= 0.1) {
        x = 0.5;
      }
      const pnt = scope.track(new oc.gp_Pnt_3(x, y, z));
      poly.Add_1(pnt);
    }
    poly.Close();

    if (!poly.IsDone()) {
      throw new Error(`Skica „${input.name}“: nelze vytvořit uzavřený polygon profilu.`);
    }

    const wire = scope.track(poly.Wire());
    const faceBuilder = scope.track(new oc.BRepBuilderAPI_MakeFace_15(wire, true));
    if (!faceBuilder.IsDone()) {
      throw new Error(`Skica „${input.name}“: nelze vytvořit rovinnou plochu profilu.`);
    }
    const face = scope.track(faceBuilder.Face());

    let rawShape;
    if (input.operation === 'extrude') {
      const [dx, dy, dz] = getExtrudeDir(input.plane, value);
      const vec = scope.track(new oc.gp_Vec_4(dx, dy, dz));
      const prism = scope.track(new oc.BRepPrimAPI_MakePrism_1(face, vec, false, true));
      rawShape = scope.track(prism.Shape());
    } else {
      const clampedDeg = Math.max(1, Math.min(360, value));
      const origin = scope.track(new oc.gp_Pnt_3(0, 0, 0));
      const axisDir =
        input.plane === 'XZ'
          ? scope.track(new oc.gp_Dir_4(0, 0, 1))
          : scope.track(new oc.gp_Dir_4(0, 1, 0));
      const axis = scope.track(new oc.gp_Ax1_2(origin, axisDir));
      const angleRad = (clampedDeg * Math.PI) / 180;
      const rev = scope.track(new oc.BRepPrimAPI_MakeRevol_1(face, axis, angleRad, true));
      rawShape = scope.track(rev.Shape());
    }

    let finalShape = rawShape;
    if (input.offsetMm) {
      const [ox, oy, oz] = input.offsetMm;
      if (Math.abs(ox) > 1e-6 || Math.abs(oy) > 1e-6 || Math.abs(oz) > 1e-6) {
        const trsf = scope.track(new oc.gp_Trsf_1());
        const tVec = scope.track(new oc.gp_Vec_4(ox, oy, oz));
        trsf.SetTranslation_1(tVec);
        finalShape = scope
          .track(new oc.BRepBuilderAPI_Transform_2(rawShape, trsf, true))
          .Shape();
      }
    }

    const mass = computeShapeMassProperties(oc, finalShape);
    const part = tessellateOcctShape(
      oc,
      finalShape,
      input.id,
      input.name,
      input.operation === 'revolve' ? 'brass' : 'steel-anodized',
      0.8,
      0.4,
    );

    return {
      part,
      volumeMm3: Math.round(mass.volumeMm3 * 100) / 100,
      surfaceAreaMm2: Math.round(mass.surfaceAreaMm2 * 100) / 100,
    };
  } finally {
    scope.dispose();
  }
}
