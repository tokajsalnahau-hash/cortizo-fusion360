import * as THREE from 'three';

export type IzoGlassTintId =
  | 'clear-low-e'
  | 'double-clear'
  | 'solar-blue-green'
  | 'solar-green'
  | 'solar-blue'
  | 'bronze-tinted'
  | 'solar-grey'
  | 'frosted-satin';

export type ViewportSpaceTheme =
  | 'studio-daylight'
  | 'fusion-light'
  | 'dark-slate'
  | 'blueprint';

export interface IzoGlassSpec {
  readonly id: IzoGlassTintId;
  readonly labelCs: string;
  readonly shortLabelCs: string;
  readonly compositionCs: string;
  readonly ugWPerM2K: number;
  readonly gValuePct: number;
  readonly lightTransmissionPct: number;
  readonly colorHex: string;
  readonly attenuationHex: string;
  readonly attenuationDistance: number;
  readonly emissiveHex: string;
  readonly emissiveIntensity: number;
  readonly opacity: number;
  readonly roughness: number;
  readonly metalness: number;
  readonly reflectivity: number;
  readonly transmission: number;
  readonly ior: number;
  readonly clearcoat: number;
  readonly swatchHex: string;
  readonly category: 'clear' | 'solar' | 'reflective' | 'privacy';
}

export const IZO_GLASS_CATALOG: readonly IzoGlassSpec[] = [
  {
    id: 'clear-low-e',
    labelCs: 'Čiré Low-E (Planitherm)',
    shortLabelCs: 'Čiré Low-E',
    compositionCs: 'VSG 44.2 + Ar + 4 + Ar + 44.2',
    ugWPerM2K: 0.6,
    gValuePct: 53,
    lightTransmissionPct: 74,
    colorHex: '#7fd0f7',
    attenuationHex: '#38bdf8',
    attenuationDistance: 420,
    emissiveHex: '#0284c7',
    emissiveIntensity: 0.12,
    opacity: 0.36,
    roughness: 0.05,
    metalness: 0.06,
    reflectivity: 0.88,
    transmission: 0.34,
    ior: 1.52,
    clearcoat: 1.0,
    swatchHex: '#7fd0f7',
    category: 'clear',
  },
  {
    id: 'double-clear',
    labelCs: 'Dvojsklo Float (Nazelenalé)',
    shortLabelCs: 'Float Dvojsklo',
    compositionCs: 'ESG 6 + 16 Ar + VSG 44.2',
    ugWPerM2K: 1.1,
    gValuePct: 62,
    lightTransmissionPct: 80,
    colorHex: '#79e3c6',
    attenuationHex: '#2dd4bf',
    attenuationDistance: 450,
    emissiveHex: '#0d9488',
    emissiveIntensity: 0.11,
    opacity: 0.34,
    roughness: 0.05,
    metalness: 0.05,
    reflectivity: 0.85,
    transmission: 0.38,
    ior: 1.51,
    clearcoat: 1.0,
    swatchHex: '#79e3c6',
    category: 'clear',
  },
  {
    id: 'solar-blue-green',
    labelCs: 'Protisluneční Cool-Lite Modrozelené',
    shortLabelCs: 'Cool-Lite Tyrkys',
    compositionCs: 'Stopsol 6 + Ar + 4 + Ar + 44.2',
    ugWPerM2K: 0.6,
    gValuePct: 34,
    lightTransmissionPct: 58,
    colorHex: '#18b8cc',
    attenuationHex: '#06b6d4',
    attenuationDistance: 320,
    emissiveHex: '#0891b2',
    emissiveIntensity: 0.18,
    opacity: 0.52,
    roughness: 0.04,
    metalness: 0.18,
    reflectivity: 0.96,
    transmission: 0.24,
    ior: 1.55,
    clearcoat: 1.0,
    swatchHex: '#18b8cc',
    category: 'solar',
  },
  {
    id: 'solar-green',
    labelCs: 'Zelené Parsol Green (Protisluneční)',
    shortLabelCs: 'Parsol Zelené',
    compositionCs: 'Parsol Green 6 + Ar + 4 + Ar + 44.2',
    ugWPerM2K: 0.6,
    gValuePct: 38,
    lightTransmissionPct: 60,
    colorHex: '#22c57e',
    attenuationHex: '#10b981',
    attenuationDistance: 340,
    emissiveHex: '#059669',
    emissiveIntensity: 0.16,
    opacity: 0.50,
    roughness: 0.05,
    metalness: 0.12,
    reflectivity: 0.92,
    transmission: 0.25,
    ior: 1.53,
    clearcoat: 1.0,
    swatchHex: '#22c57e',
    category: 'solar',
  },
  {
    id: 'solar-blue',
    labelCs: 'Modré reflexní (Stopsol Classic Blue)',
    shortLabelCs: 'Stopsol Modré',
    compositionCs: 'Stopsol Blue 6 + Ar + 4 + Ar + 44.2',
    ugWPerM2K: 0.6,
    gValuePct: 32,
    lightTransmissionPct: 52,
    colorHex: '#2b7fff',
    attenuationHex: '#2563eb',
    attenuationDistance: 300,
    emissiveHex: '#1d4ed8',
    emissiveIntensity: 0.22,
    opacity: 0.54,
    roughness: 0.04,
    metalness: 0.22,
    reflectivity: 0.98,
    transmission: 0.22,
    ior: 1.56,
    clearcoat: 1.0,
    swatchHex: '#2b7fff',
    category: 'reflective',
  },
  {
    id: 'bronze-tinted',
    labelCs: 'Bronzové reflexní (Parsol Bronze)',
    shortLabelCs: 'Bronz Reflex',
    compositionCs: 'Stopsol Bronze 6 + Ar + 4 + Ar + 44.2',
    ugWPerM2K: 0.6,
    gValuePct: 36,
    lightTransmissionPct: 48,
    colorHex: '#c07a45',
    attenuationHex: '#b45309',
    attenuationDistance: 290,
    emissiveHex: '#92400e',
    emissiveIntensity: 0.18,
    opacity: 0.56,
    roughness: 0.05,
    metalness: 0.20,
    reflectivity: 0.95,
    transmission: 0.20,
    ior: 1.54,
    clearcoat: 1.0,
    swatchHex: '#c07a45',
    category: 'reflective',
  },
  {
    id: 'solar-grey',
    labelCs: 'Kouřové šedé (Antelio / Parsol Grey)',
    shortLabelCs: 'Kouřové Šedé',
    compositionCs: 'Parsol Grey 6 + Ar + 4 + Ar + 44.2',
    ugWPerM2K: 0.6,
    gValuePct: 31,
    lightTransmissionPct: 42,
    colorHex: '#4b5b6e',
    attenuationHex: '#334155',
    attenuationDistance: 260,
    emissiveHex: '#1e293b',
    emissiveIntensity: 0.14,
    opacity: 0.62,
    roughness: 0.06,
    metalness: 0.18,
    reflectivity: 0.94,
    transmission: 0.16,
    ior: 1.54,
    clearcoat: 1.0,
    swatchHex: '#4b5b6e',
    category: 'solar',
  },
  {
    id: 'frosted-satin',
    labelCs: 'Mléčné matné Satinato (Privátní)',
    shortLabelCs: 'Mléčné Satinato',
    compositionCs: 'VSG Satinato 44.2 + Ar + 4 + Ar + 4',
    ugWPerM2K: 0.7,
    gValuePct: 48,
    lightTransmissionPct: 65,
    colorHex: '#e6f0f8',
    attenuationHex: '#cbd5e1',
    attenuationDistance: 220,
    emissiveHex: '#94a3b8',
    emissiveIntensity: 0.20,
    opacity: 0.78,
    roughness: 0.44,
    metalness: 0.03,
    reflectivity: 0.45,
    transmission: 0.08,
    ior: 1.50,
    clearcoat: 0.28,
    swatchHex: '#e6f0f8',
    category: 'privacy',
  },
];

export function resolveIzoGlassSpec(
  tintId?: string | null,
  fallbackGlassType: 'triple-vsg' | 'double-vsg' = 'triple-vsg',
): IzoGlassSpec {
  if (tintId) {
    const found = IZO_GLASS_CATALOG.find((g) => g.id === tintId);
    if (found) return found;
  }
  if (fallbackGlassType === 'double-vsg') {
    return IZO_GLASS_CATALOG.find((g) => g.id === 'double-clear') ?? IZO_GLASS_CATALOG[1]!;
  }
  return IZO_GLASS_CATALOG[0]!;
}

export function createIzoGlassMaterial(
  spec: IzoGlassSpec,
  isSoftwareGl = false,
): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(spec.colorHex),
    attenuationColor: new THREE.Color(spec.attenuationHex),
    attenuationDistance: spec.attenuationDistance,
    emissive: new THREE.Color(spec.emissiveHex),
    emissiveIntensity: spec.emissiveIntensity,
    metalness: spec.metalness,
    roughness: spec.roughness,
    reflectivity: spec.reflectivity,
    transmission: isSoftwareGl ? 0 : spec.transmission,
    ior: spec.ior,
    thickness: 24,
    transparent: true,
    opacity: spec.opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    clearcoat: spec.clearcoat,
    clearcoatRoughness: Math.min(0.35, spec.roughness + 0.02),
    envMapIntensity: 1.55,
  });
}

export interface ViewportSpaceThemeSpec {
  readonly id: ViewportSpaceTheme;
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
  readonly terraceWoodHex: string;
  readonly roofTileHex: string;
  readonly lawnHex: string;
  readonly edgeColorHex: string;
}

export const VIEWPORT_SPACE_THEMES: Readonly<Record<ViewportSpaceTheme, ViewportSpaceThemeSpec>> = {
  'studio-daylight': {
    id: 'studio-daylight',
    labelCs: 'Studio Daylight',
    swatchHex: '#a7c8eb',
    skyTopHex: '#E8EEF5',
    skyMidHex: '#D7E3F0',
    skyBottomHex: '#C8D4E3',
    fogHex: '#D3DFEC',
    keyLightHex: '#FFF8F0',
    keyIntensity: 2.0,
    fillLightHex: '#C9E0FF',
    fillIntensity: 0.92,
    rimLightHex: '#7DD3FC',
    rimIntensity: 0.68,
    hemiSkyHex: '#E5F2FF',
    hemiGroundHex: '#8FA882',
    hemiIntensity: 1.05,
    envIntensity: 0.95,
    exposure: 1.12,
    gridMajorCenterHex: '#4f6d91',
    gridMajorLineHex: '#7c99ba',
    gridMinorCenterHex: '#9bb2cc',
    gridMinorLineHex: '#bacae0',
    facadePlasterHex: '#ede3d4',
    facadePlinthHex: '#8c8379',
    terraceWoodHex: '#c68f59',
    roofTileHex: '#a54b35',
    lawnHex: '#69a252',
    edgeColorHex: '#1e293b',
  },
  'fusion-light': {
    id: 'fusion-light',
    labelCs: 'Fusion Light',
    swatchHex: '#e2ebf5',
    skyTopHex: '#F3F7FB',
    skyMidHex: '#E4ECF5',
    skyBottomHex: '#D1DCE9',
    fogHex: '#E1EAF4',
    keyLightHex: '#FFFBF5',
    keyIntensity: 1.9,
    fillLightHex: '#CFE2FA',
    fillIntensity: 0.9,
    rimLightHex: '#60A5FA',
    rimIntensity: 0.62,
    hemiSkyHex: '#F0F7FF',
    hemiGroundHex: '#B6C5D6',
    hemiIntensity: 1.0,
    envIntensity: 0.92,
    exposure: 1.08,
    gridMajorCenterHex: '#506f94',
    gridMajorLineHex: '#849dba',
    gridMinorCenterHex: '#a7bacf',
    gridMinorLineHex: '#c4d3e3',
    facadePlasterHex: '#e9e1d5',
    facadePlinthHex: '#8c8a86',
    terraceWoodHex: '#cba77b',
    roofTileHex: '#566477',
    lawnHex: '#77a565',
    edgeColorHex: '#1e293b',
  },
  'dark-slate': {
    id: 'dark-slate',
    labelCs: 'Dark Slate + LED',
    swatchHex: '#253147',
    skyTopHex: '#182438',
    skyMidHex: '#1f304a',
    skyBottomHex: '#141d2e',
    fogHex: '#1c2b42',
    keyLightHex: '#a3c4ff',
    keyIntensity: 1.05,
    fillLightHex: '#38bdf8',
    fillIntensity: 0.58,
    rimLightHex: '#60a5fa',
    rimIntensity: 0.65,
    hemiSkyHex: '#4f76ad',
    hemiGroundHex: '#263449',
    hemiIntensity: 0.62,
    envIntensity: 0.58,
    exposure: 1.05,
    gridMajorCenterHex: '#45618a',
    gridMajorLineHex: '#324666',
    gridMinorCenterHex: '#273750',
    gridMinorLineHex: '#1f2c40',
    facadePlasterHex: '#a49b8e',
    facadePlinthHex: '#5a554f',
    terraceWoodHex: '#87603e',
    roofTileHex: '#6e3c30',
    lawnHex: '#3c6139',
    edgeColorHex: '#94a3b8',
  },
  blueprint: {
    id: 'blueprint',
    labelCs: 'Blueprint CAD',
    swatchHex: '#184488',
    skyTopHex: '#0d234a',
    skyMidHex: '#153872',
    skyBottomHex: '#1d4d96',
    fogHex: '#153872',
    keyLightHex: '#e0f2fe',
    keyIntensity: 1.75,
    fillLightHex: '#7dd3fc',
    fillIntensity: 0.85,
    rimLightHex: '#38bdf8',
    rimIntensity: 0.85,
    hemiSkyHex: '#7dd3fc',
    hemiGroundHex: '#1e3a6d',
    hemiIntensity: 0.85,
    envIntensity: 0.78,
    exposure: 1.08,
    gridMajorCenterHex: '#60a5fa',
    gridMajorLineHex: '#3b82f6',
    gridMinorCenterHex: '#2563eb',
    gridMinorLineHex: '#1d4ed8',
    facadePlasterHex: '#bfdbfe',
    facadePlinthHex: '#60a5fa',
    terraceWoodHex: '#93c5fd',
    roofTileHex: '#3b82f6',
    lawnHex: '#1e40af',
    edgeColorHex: '#e0f2fe',
  },
};

export function resolveViewportThemeSpec(theme?: string | null): ViewportSpaceThemeSpec {
  if (theme === 'fusion-light' || theme === 'studio') {
    return VIEWPORT_SPACE_THEMES['fusion-light'];
  }
  if (theme === 'dark-slate' || theme === 'night') {
    return VIEWPORT_SPACE_THEMES['dark-slate'];
  }
  if (theme === 'blueprint') {
    return VIEWPORT_SPACE_THEMES['blueprint'];
  }
  return VIEWPORT_SPACE_THEMES['studio-daylight'];
}
