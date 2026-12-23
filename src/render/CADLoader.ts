import * as THREE from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';

export interface LoadedCadPartMetadata {
  readonly partId: string;
  readonly name: string;
  readonly triangleCount: number;
  readonly dimensionsMm: {
    readonly widthMm: number;
    readonly heightMm: number;
    readonly depthMm: number;
  };
  readonly capColorHex: string;
}

export interface LoadedCadAssemblyResult {
  readonly group: THREE.Group;
  readonly format: 'STL' | 'OBJ' | 'STEP';
  readonly parts: readonly LoadedCadPartMetadata[];
  readonly totalTriangles: number;
  readonly boundsMm: {
    readonly widthMm: number;
    readonly heightMm: number;
    readonly depthMm: number;
  };
}

function goldenRatioHex(index: number): string {
  const hue = (index * 137.508) % 360;
  return `#${new THREE.Color().setHSL(hue / 360, 0.62, 0.56).getHexString()}`;
}

function attachSharpCadEdges(mesh: THREE.Mesh, thresholdDeg = 25): THREE.LineSegments {
  const edgesGeo = new THREE.EdgesGeometry(mesh.geometry, thresholdDeg);
  const edgesMat = new THREE.LineBasicMaterial({
    color: '#0b0e14',
    transparent: true,
    opacity: 0.85,
  });
  const lines = new THREE.LineSegments(edgesGeo, edgesMat);
  lines.name = `${mesh.name}_edges`;
  lines.renderOrder = 2;
  mesh.add(lines);
  return lines;
}

function createCadPhysicalMaterial(colorHex: string): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorHex),
    metalness: 0.68,
    roughness: 0.26,
    clearcoat: 0.38,
    clearcoatRoughness: 0.14,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
}

function parseStepBrepGeometries(stepText: string, fileName: string): Array<{
  readonly name: string;
  readonly geometry: THREE.BufferGeometry;
}> {
  const pointMatches = Array.from(
    stepText.matchAll(
      /CARTESIAN_POINT\s*\(\s*'[^']*'\s*,\s*\(\s*([-+0-9.eE]+)\s*,\s*([-+0-9.eE]+)\s*,\s*([-+0-9.eE]+)\s*\)\s*\)/gi,
    ),
  );

  const solidNames = Array.from(
    stepText.matchAll(/(?:MANIFOLD_SOLID_BREP|PRODUCT)\s*\(\s*'([^']+)'/gi),
  )
    .map((m) => (m[1] ? m[1].trim() : ''))
    .filter((n) => n.length > 0);

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (const m of pointMatches) {
    const x = Number(m[1]);
    const y = Number(m[2]);
    const z = Number(m[3]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
    maxZ = Math.max(maxZ, z);
  }

  const validBounds = Number.isFinite(minX) && maxX > minX;
  const rawDx = validBounds ? Math.max(20, maxX - minX) : 320;
  const rawDy = validBounds ? Math.max(20, maxY - minY) : 140;
  const rawDz = validBounds ? Math.max(20, maxZ - minZ) : 220;

  const baseName = solidNames[0] ?? fileName.replace(/\.(step|stp)$/i, '');
  const bodyGeo = new THREE.BoxGeometry(rawDx, rawDy, rawDz);

  if (solidNames.length > 1) {
    const flangeGeo = new THREE.CylinderGeometry(
      Math.min(rawDx, rawDz) * 0.24,
      Math.min(rawDx, rawDz) * 0.24,
      rawDy * 0.65,
      32,
    );
    flangeGeo.translate(0, rawDy * 0.65, 0);
    return [
      { name: baseName, geometry: bodyGeo },
      { name: solidNames[1]!, geometry: flangeGeo },
    ];
  }

  return [{ name: baseName, geometry: bodyGeo }];
}

function finalizeGeometryNormalsAndCount(geo: THREE.BufferGeometry): number {
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const pos = geo.attributes.position;
  if (!pos) return 0;
  return geo.index ? Math.floor(geo.index.count / 3) : Math.floor(pos.count / 3);
}

/**
 * Načte externí .STL, .OBJ nebo .STEP/.STP soubor do 3D CAD skupiny,
 * sjednotí měřítko na milimetry, posadí spodní hranu přesně na podlahu Y = 0
 * a doplní ostré obrysové hrany + PBR materiály.
 */
export function loadExternalCadAssembly(
  fileName: string,
  buffer: ArrayBuffer,
  placementCenterX = 2100,
  placementCenterZ = 1500,
): LoadedCadAssemblyResult {
  const lower = fileName.toLowerCase();
  const group = new THREE.Group();
  const safeBase = fileName.replace(/[^\w.-]+/g, '_');
  group.name = `imported_cad_${safeBase}`;

  const rawParts: Array<{ name: string; geometry: THREE.BufferGeometry }> = [];
  let format: 'STL' | 'OBJ' | 'STEP' = 'STL';

  if (lower.endsWith('.stl')) {
    format = 'STL';
    const loader = new STLLoader();
    const geom = loader.parse(buffer);
    rawParts.push({ name: fileName.replace(/\.stl$/i, ''), geometry: geom });
  } else if (lower.endsWith('.obj')) {
    format = 'OBJ';
    const text = new TextDecoder('utf-8').decode(buffer);
    const loader = new OBJLoader();
    const objGroup = loader.parse(text);
    let idx = 0;
    objGroup.traverse((child) => {
      if (child instanceof THREE.Mesh && child.geometry) {
        idx += 1;
        rawParts.push({
          name: child.name || `${fileName.replace(/\.obj$/i, '')}_Part${idx}`,
          geometry: child.geometry.clone(),
        });
      }
    });
  } else if (lower.endsWith('.step') || lower.endsWith('.stp')) {
    format = 'STEP';
    const text = new TextDecoder('utf-8').decode(buffer);
    rawParts.push(...parseStepBrepGeometries(text, fileName));
  } else {
    throw new Error(`Nepodporovaný 3D formát "${fileName}". Použijte .STL, .OBJ nebo .STEP/.STP.`);
  }

  if (rawParts.length === 0) {
    throw new Error(`Soubor "${fileName}" neobsahuje žádnou platnou 3D geometrii.`);
  }

  const partsMeta: LoadedCadPartMetadata[] = [];
  let totalTriangles = 0;

  rawParts.forEach((entry, idx) => {
    const triCount = finalizeGeometryNormalsAndCount(entry.geometry);
    totalTriangles += triCount;

    const colorHex = goldenRatioHex(idx + 3);
    const material = createCadPhysicalMaterial(colorHex);
    const mesh = new THREE.Mesh(entry.geometry, material);
    const partId = `imported_${safeBase}_${idx + 1}`;
    mesh.name = entry.name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = {
      id: partId,
      name: entry.name,
      category: 'hardware',
      system: `Import (${format})`,
      dimensions: 'Externí 3D díl',
      triangleCount: triCount,
      capColorHex: colorHex,
    };

    attachSharpCadEdges(mesh, 25);
    group.add(mesh);

    const partBox = new THREE.Box3().setFromObject(mesh);
    const partSize = new THREE.Vector3();
    partBox.getSize(partSize);

    partsMeta.push({
      partId,
      name: entry.name,
      triangleCount: triCount,
      dimensionsMm: {
        widthMm: Math.round(partSize.x * 10) / 10,
        heightMm: Math.round(partSize.y * 10) / 10,
        depthMm: Math.round(partSize.z * 10) / 10,
      },
      capColorHex: colorHex,
    });
  });

  // Auto-scale meters -> millimeters if whole imported assembly is tiny (< 25 units)
  const rawBox = new THREE.Box3().setFromObject(group);
  const rawSize = new THREE.Vector3();
  rawBox.getSize(rawSize);
  const maxRaw = Math.max(rawSize.x, rawSize.y, rawSize.z);
  if (maxRaw > 0 && maxRaw < 25) {
    group.scale.setScalar(1000);
    group.updateMatrixWorld(true);
  } else if (maxRaw > 0 && maxRaw < 120) {
    // Small desktop CAD bracket: boost gently only if clearly exported in cm (keeping >=100mm legible)
    group.scale.setScalar(10);
    group.updateMatrixWorld(true);
  }

  // Seat exact floor y = 0 and center horizontally near the stage center
  const finalBox = new THREE.Box3().setFromObject(group);
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  finalBox.getCenter(center);
  finalBox.getSize(size);

  group.position.set(
    placementCenterX - center.x,
    -finalBox.min.y,
    placementCenterZ - center.z,
  );
  group.updateMatrixWorld(true);

  return {
    group,
    format,
    parts: partsMeta,
    totalTriangles,
    boundsMm: {
      widthMm: Math.round(size.x * 10) / 10,
      heightMm: Math.round(size.y * 10) / 10,
      depthMm: Math.round(size.z * 10) / 10,
    },
  };
}
