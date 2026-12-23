import * as THREE from 'three';
import type { FaceMeshRange } from '../kernel/meshTypes';
import type { BuiltRenderPart } from './meshFactory';
import { findNearestSnapPoint } from './measureTools';
import type { PickResult, SelectionMode } from './types';

const _ndc = new THREE.Vector2();

function findFaceForTriangle(
  faceRanges: readonly FaceMeshRange[],
  triangleIndex: number,
): FaceMeshRange | null {
  const targetIndexOffset = triangleIndex * 3;
  let low = 0;
  let high = faceRanges.length - 1;

  while (low <= high) {
    const mid = (low + high) >> 1;
    const range = faceRanges[mid];
    if (!range) break;

    if (targetIndexOffset < range.indexOffset) {
      high = mid - 1;
    } else if (targetIndexOffset >= range.indexOffset + range.indexCount) {
      low = mid + 1;
    } else {
      return range;
    }
  }
  return null;
}

/**
 * Raycasting nad vykreslenými tělesy podporující výběr B-Rep ploch i hran.
 */
export class ScenePicker {
  private readonly raycaster = new THREE.Raycaster();
  private readonly partsById = new Map<string, BuiltRenderPart>();
  private meshes: THREE.Mesh[] = [];
  private edgeLines: THREE.Line[] = [];

  setParts(parts: readonly BuiltRenderPart[]): void {
    this.partsById.clear();
    this.meshes = [];
    this.edgeLines = [];
    for (const part of parts) {
      this.partsById.set(part.partId, part);
      this.meshes.push(part.mesh);
      for (const edge of part.pickableEdges) {
        this.edgeLines.push(edge.line);
      }
    }
  }

  pickAtClientPoint(
    clientX: number,
    clientY: number,
    domElement: HTMLElement,
    camera: THREE.Camera,
    mode: SelectionMode = 'auto',
  ): PickResult | null {
    if (this.meshes.length === 0) {
      return null;
    }

    const rect = domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return null;
    }

    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(_ndc, camera);
    this.raycaster.params.Line.threshold = mode === 'edge' ? 2.4 : 1.4;

    if (mode === 'edge' || mode === 'auto') {
      const edgeHits = this.edgeLines.length > 0
        ? this.raycaster.intersectObjects(this.edgeLines, false)
        : [];
      const firstEdge = edgeHits[0];

      if (firstEdge) {
        const partId = String(firstEdge.object.userData.partId ?? '');
        const edgeId = String(firstEdge.object.userData.edgeId ?? '');
        const semanticId = firstEdge.object.userData.semanticId as string | undefined;
        const part = this.partsById.get(partId);
        if (part) {
          // V režimu 'auto' zkontrolujeme, zda hrana není skrytá daleko za přední plochou
          const faceHits = this.raycaster.intersectObjects(this.meshes, false);
          const firstFace = faceHits[0];
          const edgeVisible = !firstFace || firstEdge.distance <= firstFace.distance + 2.2;
          if (mode === 'edge' || edgeVisible) {
            return {
              kind: 'edge',
              partId: part.partId,
              partName: part.partName,
              faceId: null,
              edgeId,
              semanticId,
              worldPoint: [firstEdge.point.x, firstEdge.point.y, firstEdge.point.z],
            };
          }
        }
      }

      if (mode === 'edge') {
        return null;
      }
    }

    const hits = this.raycaster.intersectObjects(this.meshes, false);
    const first = hits[0];
    if (!first) {
      return null;
    }

    const partId = String(first.object.userData.partId ?? '');
    const part = this.partsById.get(partId);
    if (!part) {
      return null;
    }

    const triangleIndex = first.faceIndex ?? 0;
    const faceRange = findFaceForTriangle(part.faceRanges, triangleIndex);
    const faceId = faceRange?.faceId ?? `${partId}:face:0`;

    return {
      kind: 'face',
      partId: part.partId,
      partName: part.partName,
      faceId,
      edgeId: null,
      semanticId: faceRange?.semanticId,
      triangleIndex,
      worldPoint: [first.point.x, first.point.y, first.point.z],
    };
  }

  /**
   * Raycast s přichytáváním na přesné vrcholy a středy hran B-Rep geometrie (pro měření).
   */
  pickWithSnap(
    clientX: number,
    clientY: number,
    domElement: HTMLElement,
    camera: THREE.Camera,
    snapEnabled: boolean,
    snapRadiusMm = 28,
  ): PickResult | null {
    const base = this.pickAtClientPoint(clientX, clientY, domElement, camera, 'auto');
    if (!base) return null;
    if (!snapEnabled) {
      return {
        ...base,
        snappedPoint: base.worldPoint,
        snapKind: base.kind === 'edge' ? 'edge' : 'face',
      };
    }

    const part = this.partsById.get(base.partId);
    if (!part) {
      return {
        ...base,
        snappedPoint: base.worldPoint,
        snapKind: base.kind === 'edge' ? 'edge' : 'face',
      };
    }

    const candidateVertices: Array<readonly [number, number, number]> = [];
    const candidateMidpoints: Array<readonly [number, number, number]> = [];

    // 1. Pokud jsme trefili hranu, vezmeme její koncové body a střed
    if (base.kind === 'edge' && base.edgeId) {
      const edgeObj = part.pickableEdges.find((e) => e.edgeId === base.edgeId);
      const posAttr = edgeObj?.line.geometry.getAttribute('position') as
        | THREE.BufferAttribute
        | undefined;
      if (posAttr && posAttr.count >= 2) {
        const last = posAttr.count - 1;
        const p0: readonly [number, number, number] = [
          posAttr.getX(0),
          posAttr.getY(0),
          posAttr.getZ(0),
        ];
        const p1: readonly [number, number, number] = [
          posAttr.getX(last),
          posAttr.getY(last),
          posAttr.getZ(last),
        ];
        candidateVertices.push(p0, p1);
        candidateMidpoints.push([
          (p0[0] + p1[0]) * 0.5,
          (p0[1] + p1[1]) * 0.5,
          (p0[2] + p1[2]) * 0.5,
        ]);
      }
    }

    // 2. Z vybraného trojúhelníku přidáme jeho 3 vrcholy a středy hran
    if (base.triangleIndex !== undefined) {
      const geo = part.geometry;
      const posAttr = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
      const indexAttr = geo.getIndex();
      if (posAttr) {
        const triStart = base.triangleIndex * 3;
        const idxs = indexAttr
          ? [
              indexAttr.getX(triStart),
              indexAttr.getX(triStart + 1),
              indexAttr.getX(triStart + 2),
            ]
          : [triStart, triStart + 1, triStart + 2];
        const verts: Array<readonly [number, number, number]> = [];
        for (const i of idxs) {
          if (i >= 0 && i < posAttr.count) {
            const v: readonly [number, number, number] = [
              posAttr.getX(i),
              posAttr.getY(i),
              posAttr.getZ(i),
            ];
            verts.push(v);
            candidateVertices.push(v);
          }
        }
        if (verts.length === 3) {
          for (let i = 0; i < 3; i += 1) {
            const a = verts[i]!;
            const b = verts[(i + 1) % 3]!;
            candidateMidpoints.push([
              (a[0] + b[0]) * 0.5,
              (a[1] + b[1]) * 0.5,
              (a[2] + b[2]) * 0.5,
            ]);
          }
        }
      }
    }

    // 3. Doplníme blízké vrcholy hran téhož tělesa (pro snadné chytání rohů i při kliku na plochu)
    const hx = base.worldPoint[0];
    const hy = base.worldPoint[1];
    const hz = base.worldPoint[2];
    const wideR2 = (snapRadiusMm * 1.4) ** 2;
    for (const edgeObj of part.pickableEdges) {
      const posAttr = edgeObj.line.geometry.getAttribute('position') as
        | THREE.BufferAttribute
        | undefined;
      if (!posAttr || posAttr.count < 2) continue;
      const last = posAttr.count - 1;
      for (const idx of [0, last]) {
        const vx = posAttr.getX(idx);
        const vy = posAttr.getY(idx);
        const vz = posAttr.getZ(idx);
        const d2 = (vx - hx) ** 2 + (vy - hy) ** 2 + (vz - hz) ** 2;
        if (d2 <= wideR2) {
          candidateVertices.push([vx, vy, vz]);
        }
      }
    }

    const snapped = findNearestSnapPoint(
      [hx, hy, hz],
      candidateVertices,
      candidateMidpoints,
      snapRadiusMm,
      base.kind === 'edge' ? 'edge' : 'face',
    );
    return {
      ...base,
      worldPoint: snapped.point,
      snappedPoint: snapped.point,
      snapKind: snapped.kind,
    };
  }
}
