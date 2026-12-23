import type { CzechSnowZoneId, WinterGardenParams } from '../render/FusionSceneManager';
import {
  calculateFemSnowLoadDeflection,
  CZECH_SNOW_MAP_CSN_730035,
} from './cortizoDagProductionBridge';

export interface CzechDistrictSnowSpec {
  readonly code: string;
  readonly districtName: string;
  readonly regionName: string;
  readonly pscPrefixes: readonly string[];
  readonly snowZone: CzechSnowZoneId;
  readonly typicalAltitudeM: number;
}

export const CZECH_DISTRICTS_SNOW_DATABASE: readonly CzechDistrictSnowSpec[] = [
  { code: 'CZ-PHA', districtName: 'Praha (hl. město)', regionName: 'Praha', pscPrefixes: ['10', '11', '12', '13', '14', '15', '16', '17', '18', '19'], snowZone: 'I', typicalAltitudeM: 235 },
  { code: 'CZ-KLA', districtName: 'Kladno / Beroun / Mělník', regionName: 'Středočeský', pscPrefixes: ['26', '27'], snowZone: 'I', typicalAltitudeM: 280 },
  { code: 'CZ-PZE', districtName: 'Praha-východ / Praha-západ / Kolín', regionName: 'Středočeský', pscPrefixes: ['25', '28'], snowZone: 'I', typicalAltitudeM: 245 },
  { code: 'CZ-BEN', districtName: 'Benešov / Příbram', regionName: 'Středočeský', pscPrefixes: ['256', '257', '258', '261', '262'], snowZone: 'II', typicalAltitudeM: 420 },
  { code: 'CZ-MLB', districtName: 'Mladá Boleslav / Nymburk', regionName: 'Středočeský', pscPrefixes: ['29', '288', '289'], snowZone: 'I', typicalAltitudeM: 230 },
  { code: 'CZ-CBU', districtName: 'České Budějovice / Třeboň', regionName: 'Jihočeský', pscPrefixes: ['370', '371', '373', '379'], snowZone: 'II', typicalAltitudeM: 390 },
  { code: 'CZ-CKR', districtName: 'Český Krumlov / Lipno (Šumava)', regionName: 'Jihočeský', pscPrefixes: ['381', '382', '384'], snowZone: 'IV', typicalAltitudeM: 650 },
  { code: 'CZ-PRA', districtName: 'Prachatice / Vimperk / Kvilda', regionName: 'Jihočeský', pscPrefixes: ['383', '385'], snowZone: 'VII', typicalAltitudeM: 1020 },
  { code: 'CZ-TAB', districtName: 'Tábor / Písek / Strakonice', regionName: 'Jihočeský', pscPrefixes: ['390', '391', '397', '386'], snowZone: 'III', typicalAltitudeM: 460 },
  { code: 'CZ-PLZ', districtName: 'Plzeň-město / Plzeň-jih / Rokycany', regionName: 'Plzeňský', pscPrefixes: ['30', '31', '32', '33'], snowZone: 'I', typicalAltitudeM: 310 },
  { code: 'CZ-KLA2', districtName: 'Klatovy / Železná Ruda', regionName: 'Plzeňský', pscPrefixes: ['339', '340'], snowZone: 'V', typicalAltitudeM: 790 },
  { code: 'CZ-DOM', districtName: 'Domažlice / Tachov (Český les)', regionName: 'Plzeňský', pscPrefixes: ['344', '347', '348'], snowZone: 'IV', typicalAltitudeM: 610 },
  { code: 'CZ-KVA', districtName: 'Karlovy Vary / Cheb / Sokolov', regionName: 'Karlovarský', pscPrefixes: ['35', '360', '361', '363'], snowZone: 'III', typicalAltitudeM: 490 },
  { code: 'CZ-KRH', districtName: 'Boží Dar / Jáchymov (Krušné hory)', regionName: 'Karlovarský', pscPrefixes: ['362'], snowZone: 'VI', typicalAltitudeM: 980 },
  { code: 'CZ-UST', districtName: 'Ústí nad Labem / Teplice / Most', regionName: 'Ústecký', pscPrefixes: ['400', '403', '415', '434'], snowZone: 'II', typicalAltitudeM: 310 },
  { code: 'CZ-CHO', districtName: 'Chomutov / Louny / Litoměřice', regionName: 'Ústecký', pscPrefixes: ['430', '431', '440', '412'], snowZone: 'II', typicalAltitudeM: 340 },
  { code: 'CZ-DEC', districtName: 'Děčín / Česká Lípa', regionName: 'Ústecký / Liberecký', pscPrefixes: ['405', '407', '470', '471'], snowZone: 'III', typicalAltitudeM: 450 },
  { code: 'CZ-LIB', districtName: 'Liberec / Jablonec nad Nisou', regionName: 'Liberecký', pscPrefixes: ['460', '461', '463', '466', '468'], snowZone: 'IV', typicalAltitudeM: 620 },
  { code: 'CZ-SEM', districtName: 'Semily / Harrachov / Rokytnice', regionName: 'Liberecký', pscPrefixes: ['512', '513'], snowZone: 'VII', typicalAltitudeM: 1050 },
  { code: 'CZ-HKA', districtName: 'Hradec Králové / Pardubice', regionName: 'Královéhradecký / Pardubický', pscPrefixes: ['500', '503', '530', '533'], snowZone: 'II', typicalAltitudeM: 250 },
  { code: 'CZ-TRU', districtName: 'Trutnov / Pec pod Sněžkou / Špindlerův Mlýn', regionName: 'Královéhradecký', pscPrefixes: ['541', '542', '543'], snowZone: 'VIII', typicalAltitudeM: 1260 },
  { code: 'CZ-RYC', districtName: 'Rychnov nad Kněžnou / Orlické hory', regionName: 'Královéhradecký', pscPrefixes: ['516', '517', '518'], snowZone: 'VI', typicalAltitudeM: 910 },
  { code: 'CZ-SYT', districtName: 'Svitavy / Ústí nad Orlicí / Chrudim', regionName: 'Pardubický', pscPrefixes: ['568', '562', '537'], snowZone: 'III', typicalAltitudeM: 470 },
  { code: 'CZ-JIH', districtName: 'Jihlava / Žďár nad Sázavou / Třebíč', regionName: 'Vysočina', pscPrefixes: ['586', '588', '591', '674'], snowZone: 'III', typicalAltitudeM: 540 },
  { code: 'CZ-HBL', districtName: 'Havlíčkův Brod / Pelhřimov', regionName: 'Vysočina', pscPrefixes: ['580', '393'], snowZone: 'IV', typicalAltitudeM: 610 },
  { code: 'CZ-BRN', districtName: 'Brno-město / Brno-venkov / Břeclav / Znojmo', regionName: 'Jihomoravský', pscPrefixes: ['60', '61', '62', '66', '67', '69'], snowZone: 'I', typicalAltitudeM: 225 },
  { code: 'CZ-BLA', districtName: 'Blansko / Vyškov / Hodonín', regionName: 'Jihomoravský', pscPrefixes: ['678', '679', '682', '695'], snowZone: 'II', typicalAltitudeM: 340 },
  { code: 'CZ-OLO', districtName: 'Olomouc / Prostějov / Přerov', regionName: 'Olomoucký', pscPrefixes: ['77', '796', '750'], snowZone: 'II', typicalAltitudeM: 260 },
  { code: 'CZ-SUM', districtName: 'Šumperk / Jeseník / Praděd', regionName: 'Olomoucký', pscPrefixes: ['787', '788', '790'], snowZone: 'V', typicalAltitudeM: 810 },
  { code: 'CZ-ZLN', districtName: 'Zlín / Kroměříž / Uherské Hradiště', regionName: 'Zlínský', pscPrefixes: ['760', '767', '686'], snowZone: 'III', typicalAltitudeM: 460 },
  { code: 'CZ-VSE', districtName: 'Vsetín / Rožnov p. R. (Beskydy)', regionName: 'Zlínský', pscPrefixes: ['755', '756', '757'], snowZone: 'V', typicalAltitudeM: 790 },
  { code: 'CZ-OST', districtName: 'Ostrava / Karviná / Opava', regionName: 'Moravskoslezský', pscPrefixes: ['70', '71', '72', '733', '746'], snowZone: 'II', typicalAltitudeM: 260 },
  { code: 'CZ-FRY', districtName: 'Frýdek-Místek / Beskydy (Lysá hora)', regionName: 'Moravskoslezský', pscPrefixes: ['738', '739'], snowZone: 'VI', typicalAltitudeM: 940 },
];

export interface DistrictStaticRecommendation {
  readonly district: CzechDistrictSnowSpec;
  readonly snowRegion: (typeof CZECH_SNOW_MAP_CSN_730035)[CzechSnowZoneId];
  readonly recommendedRafterCount: number;
  readonly recommendedGlassType: WinterGardenParams['glassType'];
  readonly resultingDeflectionMm: number;
  readonly allowableLimitMm: number;
  readonly isSafe: boolean;
  readonly summaryCs: string;
}

function normalizeText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function findDistrictByQueryOrPsc(queryOrCode: string): CzechDistrictSnowSpec | null {
  const cleaned = queryOrCode.trim();
  if (!cleaned) return null;

  const byCode = CZECH_DISTRICTS_SNOW_DATABASE.find(
    (d) => d.code.toLowerCase() === cleaned.toLowerCase(),
  );
  if (byCode) return byCode;

  const digits = cleaned.replace(/\s+/g, '');
  if (/^\d{2,5}$/.test(digits)) {
    // Prefer longer (3-digit) PSČ prefix matches over 2-digit prefix matches
    const sorted = [...CZECH_DISTRICTS_SNOW_DATABASE].sort((a, b) => {
      const aMax = Math.max(...a.pscPrefixes.map((p) => (digits.startsWith(p) ? p.length : 0)));
      const bMax = Math.max(...b.pscPrefixes.map((p) => (digits.startsWith(p) ? p.length : 0)));
      return bMax - aMax;
    });
    const best = sorted[0];
    if (best && best.pscPrefixes.some((p) => digits.startsWith(p))) {
      return best;
    }
  }

  const normQuery = normalizeText(cleaned);
  return (
    CZECH_DISTRICTS_SNOW_DATABASE.find(
      (d) =>
        normalizeText(d.districtName).includes(normQuery) ||
        normalizeText(d.regionName).includes(normQuery),
    ) ?? null
  );
}

export function recommendOptimalStructureForDistrict(
  districtCodeOrQuery: string,
  currentParams: WinterGardenParams,
): DistrictStaticRecommendation | null {
  const district = findDistrictByQueryOrPsc(districtCodeOrQuery);
  if (!district) return null;

  const snowRegion = CZECH_SNOW_MAP_CSN_730035[district.snowZone];
  const recommendedGlassType: WinterGardenParams['glassType'] =
    district.typicalAltitudeM >= 550 || ['IV', 'V', 'VI', 'VII', 'VIII'].includes(district.snowZone)
      ? 'triple-vsg'
      : currentParams.glassType;

  // Find minimum rafter count (>= 4) meeting ČSN L/200 deflection limit for this snow zone
  let count = Math.max(4, Math.min(18, currentParams.rafterCount));
  let fem = calculateFemSnowLoadDeflection({
    ...currentParams,
    snowZone: district.snowZone,
    glassType: recommendedGlassType,
    rafterCount: count,
  });

  // If over-engineered for low snow zone (< I/II) with many rafters, check minimum safe baseline if user wants optimal count
  while (fem.isSafe && count > 4 && fem.safetyFactor > 2.2) {
    const candidateCount = count - 1;
    const candidateFem = calculateFemSnowLoadDeflection({
      ...currentParams,
      snowZone: district.snowZone,
      glassType: recommendedGlassType,
      rafterCount: candidateCount,
    });
    if (candidateFem.isSafe && candidateFem.safetyFactor >= 1.25) {
      count = candidateCount;
      fem = candidateFem;
    } else {
      break;
    }
  }

  while (!fem.isSafe && count < 18) {
    count += 1;
    fem = calculateFemSnowLoadDeflection({
      ...currentParams,
      snowZone: district.snowZone,
      glassType: recommendedGlassType,
      rafterCount: count,
    });
  }

  return {
    district,
    snowRegion,
    recommendedRafterCount: count,
    recommendedGlassType,
    resultingDeflectionMm: fem.maxDeflectionMm,
    allowableLimitMm: fem.allowableDeflectionLimitMm,
    isSafe: fem.isSafe,
    summaryCs: `${district.districtName} (Oblast ${district.snowZone}, sk = ${snowRegion.skKnM2} kN/m²): doporučeno ${count} krokví COR Roof a ${
      recommendedGlassType === 'triple-vsg' ? 'Trojsklo ESG/VSG' : 'Dvojsklo ESG/VSG'
    } (průhyb ${fem.maxDeflectionMm} ≤ ${fem.allowableDeflectionLimitMm} mm).`,
  };
}
