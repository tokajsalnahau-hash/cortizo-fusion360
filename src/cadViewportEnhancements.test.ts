import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { loadExternalCadAssembly } from './render/CADLoader';
import { computeGoldenRatioCapColor, getIso128HatchAngleRad } from './render/sectionHatchShader';

describe('CADLoader & Section Cross-Hatch Shaders', () => {
  it('loads ASCII STL geometry, converts meter units to mm, and seats base on Y = 0', () => {
    const stlMeterCube = `solid test_bracket
      facet normal 0 0 1
        outer loop
          vertex 0 0.5 0
          vertex 1 0.5 0
          vertex 0 1.5 1
        endloop
      endfacet
    endsolid test_bracket`;
    const buf = new TextEncoder().encode(stlMeterCube).buffer;
    const res = loadExternalCadAssembly('meter_bracket.stl', buf, 1000, 1000);

    expect(res.format).toBe('STL');
    expect(res.parts).toHaveLength(1);
    expect(res.totalTriangles).toBe(1);
    // Scaled ×1000 because max dimension < 25 units
    expect(res.boundsMm.widthMm).toBe(1000);
    expect(res.boundsMm.heightMm).toBe(1000);

    const worldBox = new THREE.Box3().setFromObject(res.group);
    expect(Math.abs(worldBox.min.y)).toBeLessThan(0.01);
  });

  it('loads ISO-10303-21 STEP B-Rep assembly with multiple bodies and sharp 25-deg edges', () => {
    const stepText = [
      'ISO-10303-21;',
      "DATA;",
      "MANIFOLD_SOLID_BREP('Cortizo_Cleat',#10);",
      "MANIFOLD_SOLID_BREP('Steel_Pin',#20);",
      "CARTESIAN_POINT('',(0.0, 10.0, 0.0));",
      "CARTESIAN_POINT('',(180.0, 90.0, 120.0));",
      'ENDSEC;',
      'END-ISO-10303-21;',
    ].join('\n');

    const res = loadExternalCadAssembly('cleat.step', new TextEncoder().encode(stepText).buffer, 0, 0);
    expect(res.format).toBe('STEP');
    expect(res.parts.length).toBe(2);
    expect(res.parts[0]?.name).toBe('Cortizo_Cleat');
    expect(res.parts[1]?.name).toBe('Steel_Pin');

    let meshCount = 0;
    let edgeCount = 0;
    res.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        meshCount += 1;
        expect(obj.material).toBeInstanceOf(THREE.MeshPhysicalMaterial);
      } else if (obj instanceof THREE.LineSegments) {
        edgeCount += 1;
      }
    });
    expect(meshCount).toBe(2);
    expect(edgeCount).toBe(2);
  });

  it('alternates ISO 128 section hatch angles and generates distinct golden-ratio cap colors', () => {
    const a0 = getIso128HatchAngleRad(0);
    const a1 = getIso128HatchAngleRad(1);
    const a2 = getIso128HatchAngleRad(2);
    const a3 = getIso128HatchAngleRad(3);
    expect(a0).toBeCloseTo(Math.PI / 4, 4);
    expect(a1).toBeCloseTo(-Math.PI / 4, 4);
    expect(a2).toBeCloseTo(Math.PI / 6, 4);
    expect(a3).toBeCloseTo(-Math.PI / 3, 4);

    const c0 = computeGoldenRatioCapColor(0).getHexString();
    const c1 = computeGoldenRatioCapColor(1).getHexString();
    const c2 = computeGoldenRatioCapColor(2).getHexString();
    expect(new Set([c0, c1, c2]).size).toBe(3);
  });
});
