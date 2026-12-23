import * as THREE from 'three';
import { ADDITION, Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import type { SketchLine2D, SketchPoint2D } from '../extensions/contracts';
import { attachCrossHatchSectionShader } from '../render/sectionHatchShader';

export type BooleanCsgOperation = 'join' | 'cut';

export interface ExtrudeCsgMetadata {
  readonly operation: BooleanCsgOperation;
  readonly depthMm: number;
  readonly triangleCount: number;
  readonly edgeSegmentsCount: number;
  readonly volumeMm3Estimate: number;
}

const sharedCsgEvaluator = new Evaluator();
sharedCsgEvaluator.useGroups = false;
sharedCsgEvaluator.attributes = ['position', 'normal', 'uv'];

/**
 * Converts a 2D sketch polyline loop into a closed `THREE.Shape` in millimeters.
 */
export function buildShapeFromSketch2D(
  points: readonly SketchPoint2D[],
  lines: readonly SketchLine2D[],
  scaleMm = 10,
): THREE.Shape {
  const pointMap = new Map<string, SketchPoint2D>();
  for (const pt of points) {
    pointMap.set(pt.id, pt);
  }

  const orderedPoints: SketchPoint2D[] = [];
  if (lines.length > 0) {
    const visited = new Set<string>();
    let currentLine: SketchLine2D | undefined = lines[0];
    let guard = 0;
    while (currentLine && guard < lines.length + 2) {
      guard += 1;
      const startPt = pointMap.get(currentLine.p1);
      if (startPt && !visited.has(startPt.id)) {
        visited.add(startPt.id);
        orderedPoints.push(startPt);
      }
      const nextLine = lines.find(
        (l) => l.p1 === currentLine?.p2 && !visited.has(l.p1),
      );
      if (!nextLine) {
        const endPt = pointMap.get(currentLine.p2);
        if (endPt && !visited.has(endPt.id)) {
          visited.add(endPt.id);
          orderedPoints.push(endPt);
        }
        break;
      }
      currentLine = nextLine;
    }
  }

  const loop = orderedPoints.length >= 3 ? orderedPoints : points;
  const shape = new THREE.Shape();
  if (loop.length < 3) {
    shape.moveTo(-250, -250);
    shape.lineTo(250, -250);
    shape.lineTo(250, 250);
    shape.lineTo(-250, 250);
    shape.closePath();
    return shape;
  }

  // Center around centroid in mm space
  let cx = 0;
  let cy = 0;
  for (const pt of loop) {
    cx += pt.x;
    cy += pt.y;
  }
  cx /= loop.length;
  cy /= loop.length;

  shape.moveTo((loop[0]!.x - cx) * scaleMm, -(loop[0]!.y - cy) * scaleMm);
  for (let i = 1; i < loop.length; i++) {
    const pt = loop[i]!;
    shape.lineTo((pt.x - cx) * scaleMm, -(pt.y - cy) * scaleMm);
  }
  shape.closePath();
  return shape;
}

function removeExistingEdgeChildren(mesh: THREE.Mesh): void {
  const toRemove: THREE.Object3D[] = [];
  for (const child of mesh.children) {
    if (child.userData.isBrepEdgeOverlay) {
      toRemove.push(child);
    }
  }
  for (const child of toRemove) {
    mesh.remove(child);
    if (child instanceof LineSegments2 || child instanceof THREE.LineSegments) {
      child.geometry.dispose();
      if (Array.isArray(child.material)) {
        for (const m of child.material) m.dispose();
      } else {
        child.material.dispose();
      }
    }
  }
}

export function attachSharpBrepEdges(
  mesh: THREE.Mesh,
  thresholdDeg = 25,
  edgeColorHex = '#1e293b',
): LineSegments2 {
  removeExistingEdgeChildren(mesh);

  const edgesGeo = new THREE.EdgesGeometry(mesh.geometry, thresholdDeg);
  const segGeo = new LineSegmentsGeometry().fromEdgesGeometry(edgesGeo);
  edgesGeo.dispose();

  const w = typeof window !== 'undefined' ? window.innerWidth || 1280 : 1280;
  const h = typeof window !== 'undefined' ? window.innerHeight || 720 : 720;

  const lineMat = new LineMaterial({
    color: new THREE.Color(edgeColorHex).getHex(),
    linewidth: 1.5,
    transparent: true,
    opacity: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    resolution: new THREE.Vector2(w, h),
  });

  const edges = new LineSegments2(segGeo, lineMat);
  edges.name = `${mesh.name || 'csg_part'}_edges`;
  edges.userData = { isBrepEdgeOverlay: true };
  edges.raycast = () => undefined;
  mesh.add(edges);
  return edges;
}

function ensureGeometryAttributes(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  g.computeVertexNormals();
  if (!g.getAttribute('uv')) {
    const pos = g.getAttribute('position');
    if (pos) {
      const uvs = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) {
        uvs[i * 2] = pos.getX(i) * 0.001;
        uvs[i * 2 + 1] = pos.getY(i) * 0.001;
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    }
  }
  return g;
}

function preserveStencilAndClipping(
  material: THREE.Material | THREE.Material[],
  clippingPlanes?: readonly THREE.Plane[],
): void {
  const mats = Array.isArray(material) ? material : [material];
  for (const m of mats) {
    m.stencilWrite = true;
    if (clippingPlanes && clippingPlanes.length > 0 && 'clippingPlanes' in m) {
      m.clippingPlanes = [...clippingPlanes];
      m.clipShadows = true;
    }
    if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshPhysicalMaterial) {
      attachCrossHatchSectionShader(
        m,
        0,
        { value: clippingPlanes && clippingPlanes.length > 0 ? 1 : 0 },
        { value: clippingPlanes?.[0]?.normal.clone() ?? new THREE.Vector3(-1, 0, 0) },
      );
    }
    m.needsUpdate = true;
  }
}

/**
 * Performs true 3D CSG Join (`ADDITION`) or Cut (`SUBTRACTION`) against `targetMesh`
 * using an extruded 2D `THREE.Shape` aligned to `workplaneMatrix`.
 */
export function executeExtrudeOperation(
  targetMesh: THREE.Mesh,
  sketchProfile: THREE.Shape,
  depthMm: number,
  operation: BooleanCsgOperation,
  workplaneMatrix: THREE.Matrix4 = new THREE.Matrix4(),
): THREE.Mesh {
  const safeDepth = Math.max(2, Math.abs(depthMm));

  const toolRawGeo = new THREE.ExtrudeGeometry(sketchProfile, {
    depth: safeDepth,
    bevelEnabled: false,
    curveSegments: 16,
  });
  if (depthMm < 0) {
    toolRawGeo.translate(0, 0, -safeDepth);
  }
  toolRawGeo.applyMatrix4(workplaneMatrix);

  const toolGeo = ensureGeometryAttributes(toolRawGeo);
  toolRawGeo.dispose();

  targetMesh.updateMatrixWorld(true);

  const baseGeoWorld = ensureGeometryAttributes(targetMesh.geometry);
  baseGeoWorld.applyMatrix4(targetMesh.matrixWorld);

  const targetBrush = new Brush(baseGeoWorld);
  targetBrush.updateMatrixWorld(true);

  const toolBrush = new Brush(toolGeo);
  toolBrush.updateMatrixWorld(true);

  const csgOp = operation === 'cut' ? SUBTRACTION : ADDITION;
  const resultBrush = sharedCsgEvaluator.evaluate(targetBrush, toolBrush, csgOp);

  // Transform resulting geometry back into targetMesh local coordinates
  const invTarget = targetMesh.matrixWorld.clone().invert();
  resultBrush.geometry.applyMatrix4(invTarget);
  resultBrush.geometry.computeVertexNormals();
  resultBrush.geometry.computeBoundingBox();
  resultBrush.geometry.computeBoundingSphere();

  const oldGeo = targetMesh.geometry;
  targetMesh.geometry = resultBrush.geometry;
  oldGeo.dispose();
  baseGeoWorld.dispose();
  toolGeo.dispose();

  const existingClips = Array.isArray(targetMesh.material)
    ? targetMesh.material[0]?.clippingPlanes ?? undefined
    : targetMesh.material.clippingPlanes ?? undefined;
  preserveStencilAndClipping(targetMesh.material, existingClips ?? undefined);

  const edges = attachSharpBrepEdges(targetMesh, 25);
  const bbox = new THREE.Box3().setFromBufferAttribute(
    targetMesh.geometry.getAttribute('position') as THREE.BufferAttribute,
  );
  const size = new THREE.Vector3();
  bbox.getSize(size);

  const triCount = targetMesh.geometry.index
    ? Math.floor(targetMesh.geometry.index.count / 3)
    : Math.floor((targetMesh.geometry.getAttribute('position')?.count ?? 0) / 3);

  const meta: ExtrudeCsgMetadata = {
    operation,
    depthMm: safeDepth,
    triangleCount: triCount,
    edgeSegmentsCount: edges.geometry.attributes.instanceStart?.count ?? 0,
    volumeMm3Estimate: Math.round(size.x * size.y * size.z * 0.45),
  };
  targetMesh.userData = {
    ...targetMesh.userData,
    csgLastOp: meta,
  };

  return targetMesh;
}

/**
 * Performs true 3D CSG Revolve Join (`ADDITION`) or Cut (`SUBTRACTION`) against `targetMesh`
 * by revolving a 2D `THREE.Shape` profile around the local Y axis via `THREE.LatheGeometry`.
 */
export function executeRevolveOperation(
  targetMesh: THREE.Mesh,
  sketchProfile: THREE.Shape,
  angleDeg: number,
  operation: BooleanCsgOperation,
  workplaneMatrix: THREE.Matrix4 = new THREE.Matrix4(),
  segments = 24,
): THREE.Mesh {
  const clampedAngleDeg = Math.max(15, Math.min(360, Math.abs(angleDeg)));
  const phiLength = THREE.MathUtils.degToRad(clampedAngleDeg);

  // Sample closed 2D loop and shift X positively so lathe radius is strictly > 0
  const rawPts = sketchProfile.getPoints(12);
  let minX = Infinity;
  for (const p of rawPts) {
    if (p.x < minX) minX = p.x;
  }
  const radialOffset = minX <= 12 ? 12 - minX : 0;
  const lathePts = rawPts.map((p) => new THREE.Vector2(Math.max(4, p.x + radialOffset), p.y));
  if (lathePts.length >= 2) {
    const first = lathePts[0]!;
    const last = lathePts[lathePts.length - 1]!;
    if (first.distanceTo(last) > 0.01) {
      lathePts.push(first.clone());
    }
  }

  const toolRawGeo = new THREE.LatheGeometry(lathePts, Math.max(12, segments), 0, phiLength);
  toolRawGeo.applyMatrix4(workplaneMatrix);

  const toolGeo = ensureGeometryAttributes(toolRawGeo);
  toolRawGeo.dispose();

  targetMesh.updateMatrixWorld(true);

  const baseGeoWorld = ensureGeometryAttributes(targetMesh.geometry);
  baseGeoWorld.applyMatrix4(targetMesh.matrixWorld);

  const targetBrush = new Brush(baseGeoWorld);
  targetBrush.updateMatrixWorld(true);

  const toolBrush = new Brush(toolGeo);
  toolBrush.updateMatrixWorld(true);

  const csgOp = operation === 'cut' ? SUBTRACTION : ADDITION;
  const resultBrush = sharedCsgEvaluator.evaluate(targetBrush, toolBrush, csgOp);

  const invTarget = targetMesh.matrixWorld.clone().invert();
  resultBrush.geometry.applyMatrix4(invTarget);
  resultBrush.geometry.computeVertexNormals();
  resultBrush.geometry.computeBoundingBox();
  resultBrush.geometry.computeBoundingSphere();

  const oldGeo = targetMesh.geometry;
  targetMesh.geometry = resultBrush.geometry;
  oldGeo.dispose();
  baseGeoWorld.dispose();
  toolGeo.dispose();

  const existingClips = Array.isArray(targetMesh.material)
    ? targetMesh.material[0]?.clippingPlanes ?? undefined
    : targetMesh.material.clippingPlanes ?? undefined;
  preserveStencilAndClipping(targetMesh.material, existingClips ?? undefined);

  const edges = attachSharpBrepEdges(targetMesh, 25);
  const bbox = new THREE.Box3().setFromBufferAttribute(
    targetMesh.geometry.getAttribute('position') as THREE.BufferAttribute,
  );
  const size = new THREE.Vector3();
  bbox.getSize(size);

  const triCount = targetMesh.geometry.index
    ? Math.floor(targetMesh.geometry.index.count / 3)
    : Math.floor((targetMesh.geometry.getAttribute('position')?.count ?? 0) / 3);

  const meta: ExtrudeCsgMetadata = {
    operation,
    depthMm: clampedAngleDeg,
    triangleCount: triCount,
    edgeSegmentsCount: edges.geometry.attributes.instanceStart?.count ?? 0,
    volumeMm3Estimate: Math.round(size.x * size.y * size.z * 0.45),
  };
  targetMesh.userData = {
    ...targetMesh.userData,
    csgLastOp: meta,
  };

  return targetMesh;
}
