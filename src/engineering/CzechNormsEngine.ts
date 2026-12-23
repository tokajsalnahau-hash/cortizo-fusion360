import type { CzechSnowZoneId, WinterGardenParams } from '../render/FusionSceneManager';
import { IZOS_GLASS_CATALOG, resolveIzosGlassSpec } from '../render/izoGlassCatalog';

export type CzechWindZoneId = 'I' | 'II' | 'III' | 'IV' | 'V';
export type ComplianceTrafficLight = 'pass' | 'warning' | 'fail';

export interface CzechSnowZoneSpec {
  readonly id: CzechSnowZoneId;
  readonly label: string;
  readonly skKnM2: number;
  readonly note: string;
}

export interface CzechWindZoneSpec {
  readonly id: CzechWindZoneId;
  readonly label: string;
  readonly vb0Ms: number;
  readonly qpKnM2: number;
  readonly note: string;
}

export const CZECH_SNOW_ZONE_SPECS: readonly CzechSnowZoneSpec[] = [
  { id: 'I', label: 'Oblast I (0.7 kN/m²)', skKnM2: 0.7, note: 'Nížiny, Praha, Polabí, Jižní Morava' },
  { id: 'II', label: 'Oblast II (1.0 kN/m²)', skKnM2: 1.0, note: 'Střední polohy do 400 m n. m.' },
  { id: 'III', label: 'Oblast III (1.5 kN/m²)', skKnM2: 1.5, note: 'Vysočina, podhůří do 600 m n. m.' },
  { id: 'IV', label: 'Oblast IV (2.0 kN/m²)', skKnM2: 2.0, note: 'Podhorské oblasti 600–800 m n. m.' },
  { id: 'V', label: 'Oblast V (2.5 kN/m²)', skKnM2: 2.5, note: 'Horské oblasti 800–1000 m n. m.' },
  { id: 'VI', label: 'Horská > 2.5 kN/m² (3.0)', skKnM2: 3.0, note: 'Krkonoše, Šumava, Jeseníky > 1000 m n. m.' },
];

export const CZECH_WIND_ZONE_SPECS: readonly CzechWindZoneSpec[] = [
  { id: 'I', label: 'Větrová I (22.5 m/s)', vb0Ms: 22.5, qpKnM2: 0.55, note: 'Chráněné nížinné oblasti ČR' },
  { id: 'II', label: 'Větrová II (25.0 m/s)', vb0Ms: 25.0, qpKnM2: 0.68, note: 'Většina území ČR (standard)' },
  { id: 'III', label: 'Větrová III (27.5 m/s)', vb0Ms: 27.5, qpKnM2: 0.82, note: 'Exponované návětrné polohy, Vysočina' },
  { id: 'IV', label: 'Větrová IV (30.0 m/s)', vb0Ms: 30.0, qpKnM2: 0.98, note: 'Podhorské větrné koridory' },
  { id: 'V', label: 'Větrová V (> 30.0 m/s)', vb0Ms: 32.0, qpKnM2: 1.15, note: 'Horské hřebeny a exponovaná návětrná místa' },
];

export interface BuildingActEvaluation {
  readonly classification: 'drobna' | 'jednoducha';
  readonly trafficLight: ComplianceTrafficLight;
  readonly areaM2: number;
  readonly maxHeightM: number;
  readonly boundaryDistanceM: number;
  readonly statusHeadlineCs: string;
  readonly legalBasisCs: string;
  readonly reasonsCs: readonly string[];
}

export interface SnowWindStructuralEvaluation {
  readonly snowZone: CzechSnowZoneId;
  readonly windZone: CzechWindZoneId;
  readonly skKnM2: number;
  readonly windSpeedMs: number;
  readonly windPressureKnM2: number;
  readonly rafterSpanMm: number;
  readonly rafterSpacingMm: number;
  readonly deflectionMm: number;
  readonly limitL200Mm: number;
  readonly windDeflectionMm: number;
  readonly safetyFactor: number;
  readonly trafficLight: ComplianceTrafficLight;
  readonly summaryCs: string;
}

export interface SafetyGlazingEvaluation {
  readonly sillHeightMm: number;
  readonly wallGlassHasVsg: boolean;
  readonly roofGlassHasEsgOuter: boolean;
  readonly roofGlassHasVsgInner: boolean;
  readonly wallSafetyLight: ComplianceTrafficLight;
  readonly roofSafetyLight: ComplianceTrafficLight;
  readonly alertsCs: readonly string[];
}

export interface ThermalAndJointEvaluation {
  readonly isHeated: boolean;
  readonly calculatedUw: number;
  readonly targetUwMax: number;
  readonly trafficLight: ComplianceTrafficLight;
  readonly jointLevelsCs: readonly {
    readonly level: number;
    readonly zoneCs: string;
    readonly productSpecCs: string;
    readonly standardRef: string;
  }[];
  readonly summaryCs: string;
}

export interface CzechNormsFullReport {
  readonly overallLight: ComplianceTrafficLight;
  readonly buildingAct: BuildingActEvaluation;
  readonly structuralLoad: SnowWindStructuralEvaluation;
  readonly safetyGlazing: SafetyGlazingEvaluation;
  readonly thermalAndJoint: ThermalAndJointEvaluation;
  readonly evaluatedAtIso: string;
}

export interface CzechNormsContextInput {
  readonly boundaryDistanceM?: number;
  readonly wallSillHeightMm?: number;
  readonly isHeatedSpace?: boolean;
  readonly windZone?: CzechWindZoneId;
}

function getFloorAreaM2(params: WinterGardenParams): number {
  let areaMm2 = params.widthMm * params.depthMm;
  if (params.footprintShape === 'l-shape') {
    areaMm2 += (params.wingWidthMm ?? 2200) * (params.wingDepthMm ?? 1800);
  } else if (params.footprintShape === 'angled') {
    areaMm2 -= 0.5 * (params.chamferWidthMm ?? 1100) * (params.chamferDepthMm ?? 1100);
  }
  return Math.round((areaMm2 / 1_000_000) * 100) / 100;
}

/**
 * Vyhodnocení dle Nového stavebního zákona č. 283/2021 Sb. (§ 2 odst. 1 + Příloha č. 1)
 */
export function evaluateCzechBuildingAct(
  params: WinterGardenParams,
  boundaryDistanceM = 2.5,
): BuildingActEvaluation {
  const areaM2 = getFloorAreaM2(params);
  const maxHeightM = Math.round((params.ridgeHeightMm / 1000) * 100) / 100;
  const safeDistM = Math.max(0, Math.round(boundaryDistanceM * 100) / 100);

  const reasonsCs: string[] = [];
  if (areaM2 > 40) {
    reasonsCs.push(`Zastavěná plocha ${areaM2.toFixed(2)} m² překračuje limit 40.0 m².`);
  }
  if (maxHeightM > 5.0) {
    reasonsCs.push(`Max. výška hřebene ${maxHeightM.toFixed(2)} m překračuje limit 5.0 m.`);
  }
  if (safeDistM < 2.0) {
    reasonsCs.push(`Odstup od hranice pozemku ${safeDistM.toFixed(2)} m je menší než povinných 2.0 m.`);
  }

  const isDrobna = reasonsCs.length === 0;
  return {
    classification: isDrobna ? 'drobna' : 'jednoducha',
    trafficLight: isDrobna ? 'pass' : 'warning',
    areaM2,
    maxHeightM,
    boundaryDistanceM: safeDistM,
    statusHeadlineCs: isDrobna
      ? 'Bez povolení záměru a kolaudace (Drobná stavba dle NSZ č. 283/2021 Sb.)'
      : 'Vyžaduje povolení záměru stavebním úřadem (Jednoduchá stavba dle NSZ)',
    legalBasisCs: isDrobna
      ? '§ 2 odst. 1 a Příloha č. 1 k zákonu č. 283/2021 Sb. (do 40 m², výška do 5 m, odstup ≥ 2 m)'
      : 'Vyžaduje projektovou dokumentaci dle § 158 NSZ a vydání povolení záměru stavebním úřadem',
    reasonsCs: isDrobna
      ? [
          `Plocha ${areaM2.toFixed(2)} m² ≤ 40 m² · Výška ${maxHeightM.toFixed(2)} m ≤ 5.0 m · Odstup ${safeDistM.toFixed(2)} m ≥ 2.0 m`,
        ]
      : reasonsCs,
  };
}

/**
 * Výpočet zatížení sněhem (ČSN EN 1991-1-3) a větrem (ČSN EN 1991-1-4) + průhyb krokví L/200
 */
export function evaluateSnowAndWindLoads(
  params: WinterGardenParams,
  windZone: CzechWindZoneId = 'II',
): SnowWindStructuralEvaluation {
  const snowSpec =
    CZECH_SNOW_ZONE_SPECS.find((z) => z.id === (params.snowZone ?? 'III')) ??
    CZECH_SNOW_ZONE_SPECS[2]!;
  const windSpec =
    CZECH_WIND_ZONE_SPECS.find((w) => w.id === windZone) ?? CZECH_WIND_ZONE_SPECS[1]!;

  const deltaH = Math.max(150, params.ridgeHeightMm - params.frontHeightMm);
  const rafterSpanMm = Math.round(Math.hypot(params.depthMm, deltaH));
  const roofBays = Math.max(1, params.rafterCount - 1);
  const rafterSpacingMm = Math.round(params.widthMm / roofBays);

  const roofSpec = resolveIzosGlassSpec(params.roofGlassTint, params.glassType, 'roof');
  const glassDeadLoadKnM2 = (roofSpec.weightKgM2 * 9.81) / 1000;
  const snowRoofShapeCoeff = 0.8; // μ1 pro sklon 5–30°
  const snowLoadKnM2 = snowRoofShapeCoeff * snowSpec.skKnM2;
  const windVertComponentKnM2 = windSpec.qpKnM2 * 0.45;
  const totalQKnM2 = glassDeadLoadKnM2 + 1.5 * snowLoadKnM2 + 0.9 * windVertComponentKnM2;

  // Cortizo COR Roof zesílená krokev s ocelovou výztuhou I_eff ≈ 620e4 mm^4, E_alu = 70 000 MPa
  const E = 70_000;
  const I = 6_200_000;
  const qLineNPerMm = (totalQKnM2 * (rafterSpacingMm / 1000)) / 1; // kN/m = N/mm
  const wMaxMm =
    (5 * qLineNPerMm * Math.pow(rafterSpanMm, 4)) / (384 * E * I);
  const deflectionMm = Math.round(wMaxMm * 100) / 100;
  const limitL200Mm = Math.round((rafterSpanMm / 200) * 10) / 10;

  // Průhyb čelního sloupku větrem (působí vnější špičkový tlak qp)
  const postLineNPerMm = windSpec.qpKnM2 * (params.widthMm / Math.max(2, params.frontSliderSashes) / 1000);
  const Ipost = 4_800_000;
  const windDeflectionMm =
    Math.round(
      ((5 * postLineNPerMm * Math.pow(params.frontHeightMm, 4)) / (384 * E * Ipost)) * 100,
    ) / 100;

  const safetyFactor = Math.round((limitL200Mm / Math.max(0.05, deflectionMm)) * 100) / 100;
  const trafficLight: ComplianceTrafficLight =
    deflectionMm <= limitL200Mm && windDeflectionMm <= params.frontHeightMm / 200
      ? safetyFactor >= 1.25
        ? 'pass'
        : 'warning'
      : 'fail';

  const summaryCs =
    trafficLight === 'fail'
      ? `Průhyb krokve ${deflectionMm} mm překračuje limit L/200 (${limitL200Mm} mm). Přidejte krokev nebo zmenšete rozteč.`
      : `Krokev COR Roof vyhovuje (průhyb ${deflectionMm} mm ≤ L/200 = ${limitL200Mm} mm, bezpečnost ${safetyFactor}x).`;

  return {
    snowZone: snowSpec.id,
    windZone: windSpec.id,
    skKnM2: snowSpec.skKnM2,
    windSpeedMs: windSpec.vb0Ms,
    windPressureKnM2: windSpec.qpKnM2,
    rafterSpanMm,
    rafterSpacingMm,
    deflectionMm,
    limitL200Mm,
    windDeflectionMm,
    safetyFactor,
    trafficLight,
    summaryCs,
  };
}

/**
 * Kontrola bezpečnostního zasklení a ochrany proti propadnutí (ČSN 74 3305 & ČSN EN 12600)
 */
export function evaluateSafetyGlazingCsN(
  params: WinterGardenParams,
  wallSillHeightMm = 0,
): SafetyGlazingEvaluation {
  const wallSpec = resolveIzosGlassSpec(params.glassTint, params.glassType, 'wall');
  const roofSpec = resolveIzosGlassSpec(params.roofGlassTint, params.glassType, 'roof');

  const wallCatalogEntry = IZOS_GLASS_CATALOG.find((g) => g.id === wallSpec.id);
  const roofCatalogEntry = IZOS_GLASS_CATALOG.find((g) => g.id === roofSpec.id);

  const wallComp = wallCatalogEntry?.composition ?? wallSpec.composition;
  const roofComp = roofCatalogEntry?.composition ?? roofSpec.composition;

  const wallGlassHasVsg = /VSG|Stratobel|33\.2|44\.2|55\.2/i.test(wallComp);
  const roofGlassHasEsgOuter = /ESG|Sunergy|Stopsol|6\s/i.test(roofComp);
  const roofGlassHasVsgInner = /VSG|Stratobel|44\.2|55\.2/i.test(roofComp) || roofSpec.id === 'izos-protect-vsg';

  const alertsCs: string[] = [];
  let wallSafetyLight: ComplianceTrafficLight = 'pass';
  let roofSafetyLight: ComplianceTrafficLight = 'pass';

  if (wallSillHeightMm < 850 && !wallGlassHasVsg) {
    wallSafetyLight = 'warning';
    alertsCs.push(
      `ČSN 74 3305 & ČSN EN 12600: Výška parapetu stěn (${wallSillHeightMm} mm < 850 mm) vyžaduje bezpečnostní vrstvené sklo proti propadnutí (IZOS Protect VSG 33.2 / 44.2 nebo Sunergy + 44.2 Stratobel).`,
    );
  }

  if (!roofGlassHasVsgInner) {
    roofSafetyLight = 'fail';
    alertsCs.push(
      'ČSN 74 3305 (Horní zasklení): Střešní tabule MUSÍ mít vnitřní tabuli lepené bezpečnostní sklo VSG 44.2 / 55.2 proti pádu střepů.',
    );
  } else if (!roofGlassHasEsgOuter) {
    roofSafetyLight = 'warning';
    alertsCs.push(
      'IZOS Střešní doporučení: Vnější tabule střechy má být tepelně tvrzené sklo 6 mm ESG proti krupobití a teplotnímu šoku.',
    );
  }

  return {
    sillHeightMm: wallSillHeightMm,
    wallGlassHasVsg,
    roofGlassHasEsgOuter,
    roofGlassHasVsgInner,
    wallSafetyLight,
    roofSafetyLight,
    alertsCs,
  };
}

/**
 * Tepelná technika (ČSN 73 0540-2) & 3-úrovňová připojovací spára (ČSN 74 6077)
 */
export function evaluateThermalAndJointCsN(
  params: WinterGardenParams,
  isHeated = true,
): ThermalAndJointEvaluation {
  const wallSpec = resolveIzosGlassSpec(params.glassTint, params.glassType, 'wall');
  const roofSpec = resolveIzosGlassSpec(params.roofGlassTint, params.glassType, 'roof');

  // Vážený součinitel prostupu tepla celé zimní zahrady Uw (včetně PA66 rámů Uf = 1.5 W/m²K a ψg = 0.04)
  const avgGlassUg = wallSpec.ug * 0.62 + roofSpec.ug * 0.38;
  const frameShare = 0.22;
  const calculatedUw =
    Math.round((avgGlassUg * (1 - frameShare) + 1.48 * frameShare + 0.06) * 100) / 100;
  const targetUwMax = isHeated ? 1.1 : 1.8;

  const trafficLight: ComplianceTrafficLight =
    calculatedUw <= targetUwMax
      ? 'pass'
      : calculatedUw <= targetUwMax + 0.2
        ? 'warning'
        : 'fail';

  return {
    isHeated,
    calculatedUw,
    targetUwMax,
    trafficLight,
    jointLevelsCs: [
      {
        level: 1,
        zoneCs: 'Interiérová rovina (Těsnost proti vodní páře)',
        productSpecCs:
          'Parotěsná butylová okenní fólie s celoplošným lepidlem Sd > 50 m (např. Illbruck ME508 / Soudal SWS Inside)',
        standardRef: 'ČSN 74 6077 čl. 6.3',
      },
      {
        level: 2,
        zoneCs: 'Středová rovina (Tepelná a akustická izolace)',
        productSpecCs:
          'Nízkoexpanzní flexibilní PUR pěna s uzavřenou strukturou nebo minerální vata λ ≤ 0.036 W/mK + podkladový profil z Purenitu pod práh',
        standardRef: 'ČSN 73 0540-2 & ČSN 74 6077',
      },
      {
        level: 3,
        zoneCs: 'Exteriérová rovina (Ochrana proti hnanému dešti)',
        productSpecCs:
          'Paropropustná komprimační páska BG1 (600 Pa) nebo difuzně otevřená exteriérová fólie Sd < 0.05 m + klempířské lemování s okapničkou',
        standardRef: 'ČSN 74 6077 čl. 6.4',
      },
    ],
    summaryCs: isHeated
      ? trafficLight === 'pass'
        ? `Celkové Uw = ${calculatedUw} W/m²K splňuje požadavek ČSN 73 0540-2 pro celoročně vytápěnou zimní zahradu (≤ ${targetUwMax} W/m²K).`
        : `Celkové Uw = ${calculatedUw} W/m²K překračuje limit ${targetUwMax} W/m²K pro vytápěný prostor. Zvolte trojsklo IZOS Energy+ Ug 0.5.`
      : `Sezónní / nevytápěná zimní zahrada (Uw = ${calculatedUw} W/m²K ≤ limit ${targetUwMax} W/m²K).`,
  };
}

export function evaluateFullCzechNorms(
  params: WinterGardenParams,
  ctx?: CzechNormsContextInput,
): CzechNormsFullReport {
  const boundaryM = ctx?.boundaryDistanceM ?? params.boundaryDistanceM ?? 2.5;
  const sillMm = ctx?.wallSillHeightMm ?? params.wallSillHeightMm ?? 0;
  const heated = ctx?.isHeatedSpace ?? params.isHeatedSpace ?? true;
  const windZone = ctx?.windZone ?? params.windZone ?? 'II';

  const buildingAct = evaluateCzechBuildingAct(params, boundaryM);
  const structuralLoad = evaluateSnowAndWindLoads(params, windZone);
  const safetyGlazing = evaluateSafetyGlazingCsN(params, sillMm);
  const thermalAndJoint = evaluateThermalAndJointCsN(params, heated);

  const lights: ComplianceTrafficLight[] = [
    buildingAct.trafficLight,
    structuralLoad.trafficLight,
    safetyGlazing.wallSafetyLight,
    safetyGlazing.roofSafetyLight,
    thermalAndJoint.trafficLight,
  ];

  const overallLight: ComplianceTrafficLight = lights.includes('fail')
    ? 'fail'
    : lights.includes('warning')
      ? 'warning'
      : 'pass';

  return {
    overallLight,
    buildingAct,
    structuralLoad,
    safetyGlazing,
    thermalAndJoint,
    evaluatedAtIso: new Date().toISOString(),
  };
}
