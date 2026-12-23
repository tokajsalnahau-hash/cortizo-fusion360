import * as THREE from 'three';

const ISO_128_HATCH_ANGLES_RAD = [
  Math.PI / 4, // +45°
  -Math.PI / 4, // -45°
  Math.PI / 6, // +30°
  -Math.PI / 3, // -60°
] as const;

export interface SectionHatchUniformRef {
  uSectionEnabled: { value: number };
  uSectionPlaneNormal: { value: THREE.Vector3 };
  uSectionCapColor: { value: THREE.Color };
  uHatchAngle: { value: number };
}

/**
 * Deterministický zlatý úhel (137.508°) v HSL prostoru pro barevné kódování řezaných dílů.
 */
export function computeGoldenRatioCapColor(componentIndex: number): THREE.Color {
  const hue = ((componentIndex * 137.508) % 360) / 360;
  return new THREE.Color().setHSL(hue, 0.68, 0.56);
}

export function getIso128HatchAngleRad(componentIndex: number): number {
  return ISO_128_HATCH_ANGLES_RAD[Math.abs(componentIndex) % ISO_128_HATCH_ANGLES_RAD.length] ?? Math.PI / 4;
}

/**
 * Rozšíří Three.js WebGL PBR materiál o reálné ISO 128 šrafování zadních stěn při řezu (Section Capping).
 */
export function attachCrossHatchSectionShader(
  material: THREE.Material,
  componentIndex: number,
  sharedEnabled: { value: number },
  sharedPlaneNormal: { value: THREE.Vector3 },
): SectionHatchUniformRef {
  const capColor = computeGoldenRatioCapColor(componentIndex);
  const hatchAngle = getIso128HatchAngleRad(componentIndex);

  const existing = material.userData.__sectionHatchUniforms as SectionHatchUniformRef | undefined;
  if (existing) {
    existing.uSectionEnabled = sharedEnabled;
    existing.uSectionPlaneNormal = sharedPlaneNormal;
    return existing;
  }

  const uniformRef: SectionHatchUniformRef = {
    uSectionEnabled: sharedEnabled,
    uSectionPlaneNormal: sharedPlaneNormal,
    uSectionCapColor: { value: capColor },
    uHatchAngle: { value: hatchAngle },
  };
  material.userData.__sectionHatchUniforms = uniformRef;

  const prevOnBeforeCompile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prevOnBeforeCompile === 'function') {
      prevOnBeforeCompile.call(material, shader, renderer);
    }

    shader.uniforms.uSectionEnabled = uniformRef.uSectionEnabled;
    shader.uniforms.uSectionPlaneNormal = uniformRef.uSectionPlaneNormal;
    shader.uniforms.uSectionCapColor = uniformRef.uSectionCapColor;
    shader.uniforms.uHatchAngle = uniformRef.uHatchAngle;

    if (!shader.vertexShader.includes('vCadSectionWorldPos')) {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vCadSectionWorldPos;`,
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
vec4 cadSecWp = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  cadSecWp = instanceMatrix * cadSecWp;
#endif
cadSecWp = modelMatrix * cadSecWp;
vCadSectionWorldPos = cadSecWp.xyz;`,
        );
    }

    if (!shader.fragmentShader.includes('uSectionCapColor')) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vCadSectionWorldPos;
uniform float uSectionEnabled;
uniform vec3 uSectionPlaneNormal;
uniform vec3 uSectionCapColor;
uniform float uHatchAngle;

float cadComputeIsoCrossHatch(vec3 worldPos, vec3 planeNormal, float angle, float spacing, float thickness) {
  vec3 n = normalize(planeNormal);
  vec3 up = abs(n.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 tangent = normalize(cross(up, n));
  vec3 bitangent = cross(n, tangent);
  float u = dot(worldPos, tangent);
  float v = dot(worldPos, bitangent);
  float s = sin(angle);
  float c = cos(angle);
  float rotatedCoord = (u * c - v * s) / max(spacing, 1.0);
  float dist = abs(fract(rotatedCoord) - 0.5);
  float aa = max(fwidth(rotatedCoord), 0.02);
  return 1.0 - smoothstep(thickness - aa, thickness + aa, dist);
}`,
        )
        .replace(
          '#include <dithering_fragment>',
          `#include <dithering_fragment>
if (uSectionEnabled > 0.5 && !gl_FrontFacing) {
  float hatch = cadComputeIsoCrossHatch(vCadSectionWorldPos, uSectionPlaneNormal, uHatchAngle, 36.0, 0.16);
  vec3 capLine = uSectionCapColor * 0.28;
  gl_FragColor = vec4(mix(uSectionCapColor, capLine, hatch), 1.0);
}`,
        );
    }
  };

  material.customProgramCacheKey = () => 'cad_iso128_section_hatch_v1';
  material.needsUpdate = true;
  return uniformRef;
}
