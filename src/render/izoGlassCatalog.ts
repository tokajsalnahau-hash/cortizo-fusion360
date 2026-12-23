import * as THREE from 'three';

export type IzosGlassId =
  | 'izos-energy-plus'
  | 'izos-clearvision'
  | 'izos-shadow-sunergy-clear'
  | 'izos-shadow-stopsol-bronze'
  | 'izos-shadow-parsol-grey'
  | 'izos-shadow-sunergy-azur'
  | 'izos-protect-vsg'
  | 'izos-design-matelux';

export type ViewportThemeId =
  | 'studio-daylight'
  | 'fusion-light'
  | 'dark-slate'
  | 'cad-blueprint';

export interface IzosGlassSpec {
  readonly id: IzosGlassId;
  readonly brand: 'IZOS';
  readonly name: string;
  readonly shortName: string;
  readonly composition: string;
  readonly ug: number; // W/m²K
  readonly lt: number; // Light transmission %
  readonly g: number; // Solar factor %
  readonly weightKgM2: number; // kg/m²
  readonly recommendedFor: 'wall' | 'roof' | 'both';
  readonly color: string;
  readonly attenuationColor: string;
  readonly attenuationDistance: number;
  readonly transmission: number;
  readonly opacity: number;
  readonly roughness: number;
  readonly metalness: number;
  readonly ior: number;
  readonly reflectivity: number;
  readonly clearcoat: number;
  readonly thickness: number;
  readonly swatchHex: string;
}

export const IZOS_GLASS_CATALOG: readonly IzosGlassSpec[] = [
  {
    id: 'izos-energy-plus',
    brand: 'IZOS',
    name: 'IZOS Energy+ (Trojsklo Ug 0.5)',
    shortName: 'IZOS Energy+',
    composition: '4 Planitherm XN / 18 Ar / 4 Float / 18 Ar / 4 Planitherm XN',
    ug: 0.5,
    lt: 74,
    g: 53,
    weightKgM2: 30,
    recommendedFor: 'wall',
    color: '#e8f5f3',
    attenuationColor: '#bfe3de',
    attenuationDistance: 18,
    transmission: 0.88,
    opacity: 0.36,
    roughness: 0.05,
    metalness: 0.04,
    ior: 1.52,
    reflectivity: 0.55,
    clearcoat: 0.5,
    thickness: 4.5,
    swatchHex: '#bfe3de',
  },
  {
    id: 'izos-clearvision',
    brand: 'IZOS',
    name: 'IZOS Energy+ Clearvision (Extra čiré)',
    shortName: 'IZOS Clearvision',
    composition: '4 Clearvision / 18 Ar / 4 Clearvision / 18 Ar / 4 Clearvision',
    ug: 0.5,
    lt: 82,
    g: 62,
    weightKgM2: 30,
    recommendedFor: 'wall',
    color: '#ffffff',
    attenuationColor: '#f2f8ff',
    attenuationDistance: 28,
    transmission: 0.94,
    opacity: 0.28,
    roughness: 0.03,
    metalness: 0.02,
    ior: 1.51,
    reflectivity: 0.45,
    clearcoat: 0.4,
    thickness: 3.5,
    swatchHex: '#e6f2ff',
  },
  {
    id: 'izos-shadow-sunergy-clear',
    brand: 'IZOS',
    name: 'IZOS Shadow Sunergy Clear (Protisluneční)',
    shortName: 'Sunergy Clear',
    composition: '6 Sunergy Clear / 16 Ar / 4 Float / 16 Ar / 44.2 Stratobel',
    ug: 0.6,
    lt: 60,
    g: 42,
    weightKgM2: 45,
    recommendedFor: 'both',
    color: '#d4e4f2',
    attenuationColor: '#9ec2e0',
    attenuationDistance: 12,
    transmission: 0.72,
    opacity: 0.48,
    roughness: 0.04,
    metalness: 0.12,
    ior: 1.54,
    reflectivity: 0.85,
    clearcoat: 0.6,
    thickness: 6.0,
    swatchHex: '#9ec2e0',
  },
  {
    id: 'izos-shadow-stopsol-bronze',
    brand: 'IZOS',
    name: 'IZOS Shadow Stopsol Classic Bronze',
    shortName: 'Stopsol Bronze',
    composition: '6 Stopsol Bronze / 16 Ar / 4 Float / 16 Ar / 44.2 Stratobel',
    ug: 0.6,
    lt: 44,
    g: 34,
    weightKgM2: 45,
    recommendedFor: 'both',
    color: '#c9a27b',
    attenuationColor: '#96693c',
    attenuationDistance: 10,
    transmission: 0.64,
    opacity: 0.56,
    roughness: 0.04,
    metalness: 0.18,
    ior: 1.55,
    reflectivity: 0.88,
    clearcoat: 0.65,
    thickness: 6.0,
    swatchHex: '#b88454',
  },
  {
    id: 'izos-shadow-parsol-grey',
    brand: 'IZOS',
    name: 'IZOS Shadow Parsol Grey (Kouřové šedé)',
    shortName: 'Parsol Grey',
    composition: '6 Parsol Grey / 16 Ar / 4 Float / 16 Ar / 44.2 Stratobel',
    ug: 0.6,
    lt: 41,
    g: 36,
    weightKgM2: 45,
    recommendedFor: 'both',
    color: '#8894a0',
    attenuationColor: '#535f6b',
    attenuationDistance: 10,
    transmission: 0.62,
    opacity: 0.60,
    roughness: 0.05,
    metalness: 0.16,
    ior: 1.54,
    reflectivity: 0.82,
    clearcoat: 0.55,
    thickness: 6.0,
    swatchHex: '#687582',
  },
  {
    id: 'izos-shadow-sunergy-azur',
    brand: 'IZOS',
    name: 'IZOS Shadow Sunergy Azur (Střešní modrozelené)',
    shortName: 'Sunergy Azur',
    composition: '6 Sunergy Azur / 16 Ar / 4 Float / 16 Ar / 44.2 Stratobel',
    ug: 0.6,
    lt: 48,
    g: 31,
    weightKgM2: 45,
    recommendedFor: 'roof',
    color: '#7ec2d6',
    attenuationColor: '#3d9ab5',
    attenuationDistance: 10,
    transmission: 0.65,
    opacity: 0.52,
    roughness: 0.04,
    metalness: 0.15,
    ior: 1.55,
    reflectivity: 0.86,
    clearcoat: 0.6,
    thickness: 6.0,
    swatchHex: '#3d9ab5',
  },
  {
    id: 'izos-protect-vsg',
    brand: 'IZOS',
    name: 'IZOS Protect VSG 44.2 (Bezpečnostní střešní)',
    shortName: 'Protect VSG 44.2',
    composition: '6 ESG kalené / 16 Ar / 4 Float / 16 Ar / 44.2 VSG',
    ug: 0.6,
    lt: 71,
    g: 50,
    weightKgM2: 45,
    recommendedFor: 'roof',
    color: '#dff0ee',
    attenuationColor: '#b8dcd7',
    attenuationDistance: 16,
    transmission: 0.84,
    opacity: 0.40,
    roughness: 0.05,
    metalness: 0.05,
    ior: 1.52,
    reflectivity: 0.60,
    clearcoat: 0.5,
    thickness: 5.5,
    swatchHex: '#9fd4cd',
  },
  {
    id: 'izos-design-matelux',
    brand: 'IZOS',
    name: 'IZOS Design Matelux (Mléčné / Satin)',
    shortName: 'Design Matelux',
    composition: '4 Matelux / 18 Ar / 4 Float / 18 Ar / 4 Planitherm XN',
    ug: 0.6,
    lt: 65,
    g: 49,
    weightKgM2: 30,
    recommendedFor: 'wall',
    color: '#f2f6fa',
    attenuationColor: '#dce5f0',
    attenuationDistance: 14,
    transmission: 0.78,
    opacity: 0.74,
    roughness: 0.45,
    metalness: 0.02,
    ior: 1.51,
    reflectivity: 0.42,
    clearcoat: 0.25,
    thickness: 8.0,
    swatchHex: '#e4ecf5',
  },
];

export interface ViewportThemeSpec {
  readonly id: ViewportThemeId;
  readonly labelCs: string;
  readonly swatchHex: string;
  readonly skyTopHex: string;
  readonly skyMidHex: string;
  readonly skyBottomHex: string;
  readonly fogHex: string;
  readonly keyLightHex: string;
  readonly keyIntensity: number;
  readonly fillLightHex: string;
  readonly fillIntensity: number;
  readonly rimLightHex: string;
  readonly rimIntensity: number;
  readonly hemiSkyHex: string;
  readonly hemiGroundHex: string;
  readonly hemiIntensity: number;
  readonly envIntensity: number;
  readonly exposure: number;
  readonly gridMajorCenterHex: string;
  readonly gridMajorLineHex: string;
  readonly gridMinorCenterHex: string;
  readonly gridMinorLineHex: string;
  readonly facadePlasterHex: string;
  readonly facadePlinthHex: string;
  readonly roofTileHex: string;
  readonly terraceWoodHex: string;
  readonly lawnHex: string;
  readonly edgeColorHex: string;
}

export const VIEWPORT_THEMES: Readonly<Record<ViewportThemeId, ViewportThemeSpec>> = {
  'studio-daylight': {
    id: 'studio-daylight',
    labelCs: 'Studio Daylight',
    swatchHex: '#C8D4E3',
    skyTopHex: '#E8EEF5',
    skyMidHex: '#D8E2EE',
    skyBottomHex: '#C8D4E3',
    fogHex: '#D5E0EC',
    keyLightHex: '#FFF8EE',
    keyIntensity: 2.0,
    fillLightHex: '#C6DFFF',
    fillIntensity: 0.92,
    rimLightHex: '#7DD3FC',
    rimIntensity: 0.65,
    hemiSkyHex: '#EBF4FF',
    hemiGroundHex: '#8AA37D',
    hemiIntensity: 1.05,
    envIntensity: 0.92,
    exposure: 1.1,
    gridMajorCenterHex: '#637C99',
    gridMajorLineHex: '#8FA2B8',
    gridMinorCenterHex: '#A9BACD',
    gridMinorLineHex: '#C2D0E0',
    facadePlasterHex: '#EFECE6',
    facadePlinthHex: '#8D877E',
    roofTileHex: '#363B44',
    terraceWoodHex: '#C7B299',
    lawnHex: '#5A8F49',
    edgeColorHex: '#1E293B',
  },
  'fusion-light': {
    id: 'fusion-light',
    labelCs: 'Fusion Light',
    swatchHex: '#DCE3EC',
    skyTopHex: '#F4F6F9',
    skyMidHex: '#E8EDF4',
    skyBottomHex: '#DCE3EC',
    fogHex: '#E5ECF4',
    keyLightHex: '#FFFAF2',
    keyIntensity: 1.9,
    fillLightHex: '#D0E3FA',
    fillIntensity: 0.9,
    rimLightHex: '#60A5FA',
    rimIntensity: 0.6,
    hemiSkyHex: '#F5F9FF',
    hemiGroundHex: '#B6C3D2',
    hemiIntensity: 1.0,
    envIntensity: 0.9,
    exposure: 1.08,
    gridMajorCenterHex: '#5B7491',
    gridMajorLineHex: '#8B9FB6',
    gridMinorCenterHex: '#ACBCCF',
    gridMinorLineHex: '#CBD6E4',
    facadePlasterHex: '#F2EFE9',
    facadePlinthHex: '#898680',
    roofTileHex: '#8F4635',
    terraceWoodHex: '#CAA882',
    lawnHex: '#699C57',
    edgeColorHex: '#1F2937',
  },
  'dark-slate': {
    id: 'dark-slate',
    labelCs: 'Dark Slate',
    swatchHex: '#262D3A',
    skyTopHex: '#262D3A',
    skyMidHex: '#1E2430',
    skyBottomHex: '#161B24',
    fogHex: '#1E2430',
    keyLightHex: '#BBD6FF',
    keyIntensity: 1.35,
    fillLightHex: '#4FA8E8',
    fillIntensity: 0.68,
    rimLightHex: '#60A5FA',
    rimIntensity: 0.72,
    hemiSkyHex: '#6388BC',
    hemiGroundHex: '#2C3D34',
    hemiIntensity: 0.75,
    envIntensity: 0.72,
    exposure: 1.08,
    gridMajorCenterHex: '#4A6385',
    gridMajorLineHex: '#354863',
    gridMinorCenterHex: '#29384F',
    gridMinorLineHex: '#212D40',
    facadePlasterHex: '#C7BFB2',
    facadePlinthHex: '#6E6962',
    roofTileHex: '#7A3E30',
    terraceWoodHex: '#9E7752',
    lawnHex: '#446E3A',
    edgeColorHex: '#94A3B8',
  },
  'cad-blueprint': {
    id: 'cad-blueprint',
    labelCs: 'CAD Blueprint',
    swatchHex: '#16325C',
    skyTopHex: '#16325C',
    skyMidHex: '#11284B',
    skyBottomHex: '#0D1F3C',
    fogHex: '#11284B',
    keyLightHex: '#E0F2FE',
    keyIntensity: 1.75,
    fillLightHex: '#7DD3FC',
    fillIntensity: 0.85,
    rimLightHex: '#38BDF8',
    rimIntensity: 0.85,
    hemiSkyHex: '#7DD3FC',
    hemiGroundHex: '#1B3A6B',
    hemiIntensity: 0.85,
    envIntensity: 0.78,
    exposure: 1.08,
    gridMajorCenterHex: '#38BDF8',
    gridMajorLineHex: '#1E64A8',
    gridMinorCenterHex: '#194E87',
    gridMinorLineHex: '#143E6E',
    facadePlasterHex: '#CBE3FA',
    facadePlinthHex: '#5C93CC',
    roofTileHex: '#2A5991',
    terraceWoodHex: '#8FB7E0',
    lawnHex: '#1E4C80',
    edgeColorHex: '#BAE6FD',
  },
};

export function resolveIzosGlassSpec(
  glassId?: string | null,
  fallbackGlassType: 'triple-vsg' | 'double-vsg' = 'triple-vsg',
  defaultTarget: 'wall' | 'roof' = 'wall',
): IzosGlassSpec {
  if (glassId) {
    const exact = IZOS_GLASS_CATALOG.find((item) => item.id === glassId);
    if (exact) return exact;
  }
  if (defaultTarget === 'roof') {
    return (
      IZOS_GLASS_CATALOG.find((item) => item.id === 'izos-protect-vsg') ??
      IZOS_GLASS_CATALOG[6]!
    );
  }
  if (fallbackGlassType === 'double-vsg') {
    return (
      IZOS_GLASS_CATALOG.find((item) => item.id === 'izos-clearvision') ??
      IZOS_GLASS_CATALOG[1]!
    );
  }
  return IZOS_GLASS_CATALOG[0]!;
}

export function resolveViewportThemeSpec(theme?: string | null): ViewportThemeSpec {
  if (theme === 'fusion-light' || theme === 'studio') {
    return VIEWPORT_THEMES['fusion-light'];
  }
  if (theme === 'dark-slate' || theme === 'night') {
    return VIEWPORT_THEMES['dark-slate'];
  }
  if (theme === 'cad-blueprint' || theme === 'blueprint') {
    return VIEWPORT_THEMES['cad-blueprint'];
  }
  return VIEWPORT_THEMES['studio-daylight'];
}

export function createIzosGlassMaterial(
  spec: IzosGlassSpec,
  isSoftwareGl = false,
): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(spec.color),
    attenuationColor: new THREE.Color(spec.attenuationColor),
    attenuationDistance: spec.attenuationDistance,
    transmission: isSoftwareGl ? 0 : spec.transmission,
    transparent: isSoftwareGl || spec.opacity > 0.65 || spec.roughness > 0.2,
    opacity: isSoftwareGl ? Math.max(0.35, spec.opacity) : spec.opacity > 0.65 ? spec.opacity : 1.0,
    roughness: spec.roughness,
    metalness: spec.metalness,
    ior: spec.ior,
    reflectivity: spec.reflectivity,
    clearcoat: spec.clearcoat,
    clearcoatRoughness: Math.min(0.35, spec.roughness + 0.03),
    thickness: spec.thickness,
    depthWrite: !isSoftwareGl && spec.opacity <= 0.65,
    side: THREE.DoubleSide,
    envMapIntensity: 1.5,
    polygonOffset: true,
    polygonOffsetFactor: -0.5,
    polygonOffsetUnits: -0.5,
  });
}
