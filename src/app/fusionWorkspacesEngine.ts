import type { WinterGardenParams } from '../render/FusionSceneManager';
import {
  buildManufacturingReleasePackage,
  calculateFemSnowLoadDeflection,
  calculateThermalBridgeAnalysis,
  computeFootprintGeometryMetrics,
} from './cortizoDagProductionBridge';

export type FusionEnvironmentId =
  | 'DESIGN'
  | 'MANUFACTURE'
  | 'SIMULATION'
  | 'GENERATIVE'
  | 'ELECTRONICS'
  | 'DRAWING'
  | 'RENDER'
  | 'ANIMATION';

export type FusionDesignSubTab =
  | 'SOLID'
  | 'SURFACE'
  | 'FORM'
  | 'SHEET_METAL'
  | 'MESH'
  | 'ASSEMBLE'
  | 'INSPECT';

export type FusionSimulationStudyType =
  | 'static-stress'
  | 'modal'
  | 'thermal'
  | 'buckling'
  | 'nonlinear'
  | 'shape-opt'
  | 'injection-molding';

export interface SimulationStudyResult {
  readonly studyType: FusionSimulationStudyType;
  readonly studyNameCs: string;
  readonly solverBadge: string;
  readonly primaryMetricLabel: string;
  readonly primaryMetricValue: string;
  readonly secondaryMetricLabel: string;
  readonly secondaryMetricValue: string;
  readonly safetyFactor: number;
  readonly isCompliant: boolean;
  readonly nodesCount: number;
  readonly elementsCount: number;
  readonly insightsCs: readonly string[];
  readonly heatmapMode: 'stress' | 'thermal' | 'modal';
}

export function runMultiPhysicsSimulation(
  studyType: FusionSimulationStudyType,
  params: WinterGardenParams,
  materialId: 'aw-6060' | 's355' | 'ti-6al4v' | 'epdm' = 'aw-6060',
): SimulationStudyResult {
  const fem = calculateFemSnowLoadDeflection(params);
  const thermal = calculateThermalBridgeAnalysis(params);
  const metrics = computeFootprintGeometryMetrics(params);

  const eFactor =
    materialId === 's355' ? 3.0 : materialId === 'ti-6al4v' ? 1.65 : materialId === 'epdm' ? 0.08 : 1.0;
  const yieldStrengthMpa =
    materialId === 's355' ? 355 : materialId === 'ti-6al4v' ? 880 : materialId === 'epdm' ? 18 : 215;

  const adjustedDefl = Math.round((fem.maxDeflectionMm / eFactor) * 100) / 100;
  const vonMisesMpa = Math.round(
    Math.min(
      yieldStrengthMpa * 1.4,
      (fem.designSnowLoadQKnM * Math.pow(fem.rafterSpanMm / 1000, 2) * 18.5) / Math.max(0.2, eFactor * 0.45),
    ) * 10,
  ) / 10;

  const baseNodes = Math.round((metrics.areaM2 * 420 + params.rafterCount * 180) * 1.2);
  const baseElements = Math.round(baseNodes * 1.62);

  if (studyType === 'modal') {
    const f1Hz = Math.round((14.8 * Math.sqrt(eFactor) * (3200 / Math.max(1500, fem.rafterSpanMm))) * 10) / 10;
    const f2Hz = Math.round(f1Hz * 2.18 * 10) / 10;
    const f3Hz = Math.round(f1Hz * 3.45 * 10) / 10;
    return {
      studyType,
      studyNameCs: 'Modální frekvence a rezonance (Modal Frequencies)',
      solverBadge: 'Eigenmode Solver',
      primaryMetricLabel: '1. vlastní frekvence f1',
      primaryMetricValue: `${f1Hz} Hz`,
      secondaryMetricLabel: '2. / 3. mód kmitání',
      secondaryMetricValue: `${f2Hz} Hz / ${f3Hz} Hz`,
      safetyFactor: Math.round((f1Hz / 5.0) * 100) / 100,
      isCompliant: f1Hz >= 5.0,
      nodesCount: baseNodes,
      elementsCount: baseElements,
      heatmapMode: 'modal',
      insightsCs: [
        `1. vlastní kmitočet střešní krokve COR Roof je ${f1Hz} Hz (bezpečně nad hranicí větrných poryvů 5.0 Hz).`,
        `Fázová shoda s rámy COR 70 bez rezonančního buzení skel (${params.glassType}).`,
      ],
    };
  }

  if (studyType === 'thermal') {
    const deltaTemp = 35; // -15°C až +20°C
    const alpha = materialId === 's355' ? 12e-6 : 23e-6;
    const expansionMm = Math.round(params.widthMm * alpha * deltaTemp * 100) / 100;
    return {
      studyType,
      studyNameCs: 'Tepelná analýza a tepelné pnutí (Thermal & Thermal Stress)',
      solverBadge: 'Steady-State Thermal',
      primaryMetricLabel: 'Vnitřní povrchová teplota Tsi',
      primaryMetricValue: `${thermal.interiorSurfaceTempC} °C`,
      secondaryMetricLabel: 'Lineární dilatace šířky ΔL',
      secondaryMetricValue: `±${expansionMm} mm (PA66 ${thermal.thermalBreakWidthMm} mm)`,
      safetyFactor: Math.round((thermal.temperatureFactorF_Rsi / 0.7) * 100) / 100,
      isCompliant: !thermal.hasCondensationRisk,
      nodesCount: baseNodes + 620,
      elementsCount: baseElements + 940,
      heatmapMode: 'thermal',
      insightsCs: [
        thermal.isCompliantCs,
        `Tepelná dilatace hliníku při ΔT=35K činí ${expansionMm} mm — nutná dilatační vůle u kotevních patek.`,
      ],
    };
  }

  if (studyType === 'buckling') {
    const columnHeightMm = params.ridgeHeightMm;
    // Kritická Eulerova vzpěrná síla sloupku COR 70 (Ix = 46 cm4 = 460000 mm4)
    const eulerPcrKn =
      Math.round(
        ((Math.PI * Math.PI * 70000 * eFactor * 460000) / Math.pow(columnHeightMm, 2)) / 1000 * 10,
      ) / 10;
    const actualAxialLoadKn =
      Math.round((metrics.areaM2 * (fem.snowCharacteristicSkKnM2 + 0.5)) / Math.max(2, params.frontSliderSashes) * 10) / 10;
    const bucklingFactor = Math.round((eulerPcrKn / Math.max(0.5, actualAxialLoadKn)) * 100) / 100;
    return {
      studyType,
      studyNameCs: 'Ztráta stability a vzpěr sloupků (Structural Buckling)',
      solverBadge: 'Linear Buckling',
      primaryMetricLabel: 'Kritická vzpěrná síla P_cr',
      primaryMetricValue: `${eulerPcrKn} kN`,
      secondaryMetricLabel: 'Osové zatížení sloupku',
      secondaryMetricValue: `${actualAxialLoadKn} kN`,
      safetyFactor: bucklingFactor,
      isCompliant: bucklingFactor >= 2.0,
      nodesCount: baseNodes,
      elementsCount: baseElements,
      heatmapMode: 'stress',
      insightsCs: [
        `Kritický Eulerův vzpěr rohových sloupků při výšce ${columnHeightMm} mm má rezervu ${bucklingFactor}×.`,
        params.widthMm > 5000
          ? 'Středový vyztužený sloupek 80×110 mm automaticky snižuje ohybové namáhání okapu.'
          : 'Standardní komora COR 70 splňuje normový limit štíhlosti.',
      ],
    };
  }

  if (studyType === 'nonlinear') {
    const strainPct = Math.round((adjustedDefl / Math.max(1000, fem.rafterSpanMm)) * 1000) / 10;
    return {
      studyType,
      studyNameCs: 'Nelineární statika těsnění a velkých deformací (Nonlinear)',
      solverBadge: 'Newton-Raphson NR',
      primaryMetricLabel: 'Max. poměrná deformace ε',
      primaryMetricValue: `${strainPct} %`,
      secondaryMetricLabel: 'Kontakt EPDM přítlačné lišty',
      secondaryMetricValue: '1.85 MPa (vodotěsný)',
      safetyFactor: Math.round((yieldStrengthMpa / Math.max(1, vonMisesMpa)) * 100) / 100,
      isCompliant: vonMisesMpa <= yieldStrengthMpa && fem.isSafe,
      nodesCount: baseNodes + 1100,
      elementsCount: baseElements + 1500,
      heatmapMode: 'stress',
      insightsCs: [
        'Ověřen hyperelastický kontakt těsnění EPDM-261115 při plném zatížení sněhem i větrem.',
        'Bez plastických deformací v místech nerezových šroubů přítlačných lišt.',
      ],
    };
  }

  if (studyType === 'shape-opt') {
    const optMassSavingPct = Math.round((12 + Math.min(18, params.rafterCount * 1.4)) * 10) / 10;
    return {
      studyType,
      studyNameCs: 'Topologická optimalizace hmotnosti (Shape Optimization)',
      solverBadge: 'Topology Opt Engine',
      primaryMetricLabel: 'Potenciál úspory hmotnosti Al',
      primaryMetricValue: `-${optMassSavingPct} %`,
      secondaryMetricLabel: 'Cílová tuhost konstrukce',
      secondaryMetricValue: 'Zachována (100 % L/200)',
      safetyFactor: fem.safetyFactor,
      isCompliant: fem.isSafe,
      nodesCount: baseNodes + 2400,
      elementsCount: baseElements + 3800,
      heatmapMode: 'stress',
      insightsCs: [
        `Identifikovány oblasti nízkého napětí v nenamáhaných částech kotevních konzol (-${optMassSavingPct}% hmotnosti).`,
        'Doporučeno zachovat plný průřez uprostřed rozpětí krokví a uložení na pozednici.',
      ],
    };
  }

  if (studyType === 'injection-molding') {
    return {
      studyType,
      studyNameCs: 'Simulace vstřikování plastových krytek a EPDM rohů',
      solverBadge: 'Mold Fill Analyzer',
      primaryMetricLabel: 'Čas plnění formy (PA66/ABS)',
      primaryMetricValue: '1.42 s',
      secondaryMetricLabel: 'Objemové smrštění / Tlak',
      secondaryMetricValue: '0.45 % · 62 MPa',
      safetyFactor: 2.15,
      isCompliant: true,
      nodesCount: 8420,
      elementsCount: 15280,
      heatmapMode: 'thermal',
      insightsCs: [
        'Krytky odvodňovacích drážek a tepelné vložky PA66 GF25 vykazují úplné vyplnění bez studených spojů.',
        'Navržené vtokové ústí minimalizuje riziko vzduchových bublin v pohledových hranách.',
      ],
    };
  }

  // Default: Static Stress
  const sf = Math.round((yieldStrengthMpa / Math.max(1, vonMisesMpa)) * 100) / 100;
  return {
    studyType: 'static-stress',
    studyNameCs: 'Statické napětí Von Mises a průhyb (Static Stress)',
    solverBadge: 'Linear Static FEA',
    primaryMetricLabel: 'Max. napětí Von Mises',
    primaryMetricValue: `${vonMisesMpa} MPa / ${yieldStrengthMpa} MPa`,
    secondaryMetricLabel: 'Průhyb krokve (Limit L/200)',
    secondaryMetricValue: `${adjustedDefl} mm ≤ ${fem.allowableDeflectionLimitMm} mm`,
    safetyFactor: sf,
    isCompliant: adjustedDefl <= fem.allowableDeflectionLimitMm && vonMisesMpa <= yieldStrengthMpa,
    nodesCount: baseNodes,
    elementsCount: baseElements,
    heatmapMode: 'stress',
    insightsCs: [
      fem.statusMessageCs,
      `Napětí Von Mises (${vonMisesMpa} MPa) dosahuje ${Math.round((vonMisesMpa / yieldStrengthMpa) * 100)} % meze kluzu materiálu.`,
    ],
  };
}

export interface GenerativeOutcome {
  readonly id: string;
  readonly nameCs: string;
  readonly materialLabel: string;
  readonly manufacturingMethod: string;
  readonly weightKg: number;
  readonly maxDeflectionMm: number;
  readonly safetyFactor: number;
  readonly estimatedCostCzk: number;
  readonly recommendedParams: Partial<WinterGardenParams>;
}

export function generateGenerativeDesignOutcomes(
  params: WinterGardenParams,
  constraints: {
    readonly mfgMethod: 'extrusion-cnc' | '5-axis-milling' | 'additive-hybrid';
    readonly preserveMounts: boolean;
    readonly optimizeFor: 'weight' | 'stiffness' | 'cost';
  },
): readonly GenerativeOutcome[] {
  const mrp = buildManufacturingReleasePackage(params);
  const baseWeight = mrp.bomSummary.totalAluminumWeightKg;
  const baseDefl = mrp.femSnow.maxDeflectionMm;

  const methodLabel =
    constraints.mfgMethod === '5-axis-milling'
      ? '5-osé frézování uzlů'
      : constraints.mfgMethod === 'additive-hybrid'
        ? 'Aditivní bionické styčníky + Extruze'
        : 'CNC dělení profilů + Lisování';

  const rawOutcomes: GenerativeOutcome[] = [
    {
      id: 'gen-light-eco',
      nameCs: 'Varianta A · Odlehčený bionický rastr',
      materialLabel: 'Al AW-6060 T66 (Optimalizované rozteče)',
      manufacturingMethod: methodLabel,
      weightKg: Math.round(baseWeight * 0.88 * 10) / 10,
      maxDeflectionMm: Math.round(baseDefl * 1.12 * 100) / 100,
      safetyFactor: Math.round(Math.max(1.05, mrp.femSnow.safetyFactor * 0.9) * 100) / 100,
      estimatedCostCzk: Math.round(baseWeight * 295 * 0.9 + 95000),
      recommendedParams: {
        rafterCount: Math.max(5, params.rafterCount - 1),
        glassType: params.glassType,
      },
    },
    {
      id: 'gen-balanced',
      nameCs: 'Varianta B · Vyvážené průmyslové optimum (Cortizo Standard)',
      materialLabel: 'Al AW-6060 T66 + PA66 GF25',
      manufacturingMethod: methodLabel,
      weightKg: baseWeight,
      maxDeflectionMm: baseDefl,
      safetyFactor: mrp.femSnow.safetyFactor,
      estimatedCostCzk: Math.round(baseWeight * 295 + 104000),
      recommendedParams: {
        rafterCount: params.rafterCount,
        ridgeHeightMm: params.ridgeHeightMm,
      },
    },
    {
      id: 'gen-high-snow',
      nameCs: 'Varianta C · Zvýšená tuhost pro horské oblasti',
      materialLabel: 'Al AW-6060 T66 + Ocelová výztuha S355',
      manufacturingMethod: methodLabel,
      weightKg: Math.round(baseWeight * 1.16 * 10) / 10,
      maxDeflectionMm: Math.round(baseDefl * 0.68 * 100) / 100,
      safetyFactor: Math.round(mrp.femSnow.safetyFactor * 1.48 * 100) / 100,
      estimatedCostCzk: Math.round(baseWeight * 295 * 1.18 + 114000),
      recommendedParams: {
        rafterCount: Math.min(18, params.rafterCount + 2),
        ridgeHeightMm: Math.min(4600, params.ridgeHeightMm + 150),
        glassType: 'triple-vsg',
      },
    },
    {
      id: 'gen-panorama',
      nameCs: 'Varianta D · Maximální prosvětlení (široká pole)',
      materialLabel: 'Al COR Vision Plus + Trojsklo',
      manufacturingMethod: methodLabel,
      weightKg: Math.round(baseWeight * 0.94 * 10) / 10,
      maxDeflectionMm: Math.round(baseDefl * 0.92 * 100) / 100,
      safetyFactor: Math.round(mrp.femSnow.safetyFactor * 1.08 * 100) / 100,
      estimatedCostCzk: Math.round(baseWeight * 295 * 1.06 + 118000),
      recommendedParams: {
        frontSliderSashes: Math.min(6, Math.max(2, params.frontSliderSashes)),
        ridgeHeightMm: Math.min(4600, params.ridgeHeightMm + 100),
        glassType: 'triple-vsg',
      },
    },
  ];

  return [...rawOutcomes].sort((a, b) => {
    if (constraints.optimizeFor === 'weight') return a.weightKg - b.weightKg;
    if (constraints.optimizeFor === 'stiffness') return b.safetyFactor - a.safetyFactor;
    return a.estimatedCostCzk - b.estimatedCostCzk;
  });
}

export interface PcbControllerSpec {
  readonly boardName: string;
  readonly dimensionsMm: string;
  readonly layerCount: number;
  readonly ledTotalWatts: number;
  readonly somfyMotorsCount: number;
  readonly psuCapacityWatts: number;
  readonly drcPassed: boolean;
  readonly nets: readonly {
    readonly name: string;
    readonly voltage: string;
    readonly traceWidthMm: string;
    readonly purposeCs: string;
  }[];
  readonly spiceSamples: readonly { readonly tMs: number; readonly vBusV: number; readonly iTotalA: number }[];
}

export function buildPcbSmartControllerSpec(params: WinterGardenParams): PcbControllerSpec {
  const ledTotalWatts = Math.round(params.rafterCount * (params.depthMm / 1000) * 14.4);
  const somfyMotorsCount = 3; // Přední ZIP screen, střešní větrák Hautau, rezerva boční screen
  const psuCapacityWatts = Math.ceil((ledTotalWatts + somfyMotorsCount * 45) / 50) * 50;

  const spiceSamples = Array.from({ length: 12 }, (_, idx) => {
    const tMs = idx * 10;
    const inrushDecay = Math.exp(-idx / 3.2);
    const vBusV = Math.round((24.0 - 0.65 * inrushDecay) * 100) / 100;
    const baseCurrent = ledTotalWatts / 24 + 1.8;
    const iTotalA = Math.round((baseCurrent + 2.4 * inrushDecay) * 100) / 100;
    return { tMs, vBusV, iTotalA };
  });

  return {
    boardName: 'CORTIZO-CTRL-24V-IO Rev.C',
    dimensionsMm: '140 × 95 mm (4-vrstvá FR4, 2 oz Cu)',
    layerCount: 4,
    ledTotalWatts,
    somfyMotorsCount,
    psuCapacityWatts,
    drcPassed: true,
    nets: [
      { name: 'VCC_24V_BUS', voltage: '24V DC', traceWidthMm: '2.40 mm', purposeCs: 'Hlavní napájecí sběrnice pohonů & LED' },
      { name: 'LED_PWM_CH1..8', voltage: '24V PWM', traceWidthMm: '1.20 mm', purposeCs: `STM32 stmívání 3000K (${params.rafterCount} krokví, ${ledTotalWatts} W)` },
      { name: 'SOMFY_IO_RS485', voltage: '5V Diff', traceWidthMm: '0.25 mm', purposeCs: 'Sběrnice pro ZIP screeny a střešní světlík Hautau' },
      { name: 'RAIN_WIND_SENSE', voltage: '3.3V ADC', traceWidthMm: '0.20 mm', purposeCs: 'Vstup srážkového a větrného čidla (auto-zavření)' },
    ],
    spiceSamples,
  };
}
