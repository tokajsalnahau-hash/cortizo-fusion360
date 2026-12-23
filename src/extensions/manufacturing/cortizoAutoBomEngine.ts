import { optimizeBarCutting, type BarOptimizationSummary } from './barOptimization';
import type { CortizoTrigonometricResult } from './cortizoTrigonometricCore';
import {
  CORTIZO_PURPOSE_LABELS_CS,
  getCortizoSystemSpec,
  type CortizoProfileSystemId,
  type CortizoSystemSpec,
} from '../../data/cortizo/cortizoSystemDatabase';

/**
 * Modul 3: Automatický kusovník (BOM) a generátor Fusion 360 Python API skriptu.
 * Ze systému Cortizo a výstupů goniometrického jádra automaticky sčítá:
 * - hliníkové profily + nářezový plán tyčí 6000 / 6500 mm,
 * - skleněnou výplň (plocha m², hmotnost kg),
 * - rohovníky podle kategorie (okna, dveře, posuvy, fasádní/střešní T-spoje a kloubové rohovníky),
 * - těsnění podle obvodů (vnější, vnitřní klínové, středové PTM / kartáčové / kaskádové s rezervou),
 * - specifické kování (okenní převodovky, dveřní zátěžové panty a zámky, posuvné vozíky, přítlačné lišty),
 * - spotřební materiál (2K lepidlo na rohy, tmel na spoje, zasklívací podložky, kolíky/vruty).
 */

export type CortizoBomCategory =
  | 'profily'
  | 'sklo'
  | 'rohovniky'
  | 'tesneni'
  | 'kovani'
  | 'spotrebni_material';

export interface CortizoBomLine {
  readonly id: string;
  readonly category: CortizoBomCategory;
  readonly code: string;
  readonly nameCs: string;
  readonly quantity: number;
  readonly unit: 'ks' | 'm' | 'm²' | 'ml' | 'kg';
  readonly detailCs: string;
}

export interface CortizoBomReport {
  readonly systemId: string;
  readonly systemName: string;
  readonly lines: readonly CortizoBomLine[];
  readonly barPlan6000: BarOptimizationSummary;
  readonly totalAluminumWeightKg: number;
  readonly totalElementWeightKg: number;
  readonly gasketMetersTotal: number;
  readonly cleatCountTotal: number;
  readonly hardwareCountTotal: number;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export interface CortizoBomOptions {
  readonly stockBarLengthMm?: number;
  readonly sawKerfMm?: number;
  readonly minRemnantMm?: number;
}

export interface PerimeterBomInput {
  readonly systemId: CortizoProfileSystemId;
  readonly systemOverride?: CortizoSystemSpec;
  readonly framePerimeterMm: number;
  readonly sashPerimeterMm: number;
  readonly glassPerimeterMm: number;
  readonly rightCornerCount: number;
  readonly nonRightCornerCount: number;
  readonly hasActiveSash: boolean;
  readonly isNonRectangular: boolean;
  readonly sashEstimatedWeightKg?: number;
  readonly leafCount?: number;
}

/**
 * Z obvodu rámu/skla a kategorie systému (okna, dveře, posuvy, fasády/střechy)
 * automaticky vygeneruje přesné rohovníky, těsnění, kování a spotřební materiál z katalogu.
 */
export function generateBomFromPerimeterAndCategory(
  input: PerimeterBomInput,
): readonly CortizoBomLine[] {
  const spec = input.systemOverride ?? getCortizoSystemSpec(input.systemId);
  const lines: CortizoBomLine[] = [];
  const frameMeters = Math.max(0.4, input.framePerimeterMm / 1000);
  const sashMeters = input.hasActiveSash ? Math.max(0.4, input.sashPerimeterMm / 1000) : 0;
  const glassPerimM = Math.max(0.4, input.glassPerimeterMm / 1000);
  const cornerLoopSize = Math.max(3, input.rightCornerCount + input.nonRightCornerCount);
  const leafCount = Math.max(1, input.leafCount ?? (spec.purpose === 'sliding' ? 2 : 1));
  const totalCorners = cornerLoopSize * (input.hasActiveSash ? (spec.purpose === 'sliding' ? 1 + leafCount : 2) : 1);

  // 1. Rohovníky a spojovníky podle určení systému
  if (spec.purpose === 'facade_roof') {
    lines.push({
      id: 'cleat_facade_tee',
      category: 'rohovniky',
      code: spec.bom.frameCleat90Code,
      nameCs: 'T-spojovník příčle–sloupek / krokev (fasáda/střecha)',
      quantity: cornerLoopSize,
      unit: 'ks',
      detailCs: `${CORTIZO_PURPOSE_LABELS_CS[spec.purpose]} · ${spec.name}`,
    });
    if (input.nonRightCornerCount > 0) {
      lines.push({
        id: 'cleat_frame_slope',
        category: 'rohovniky',
        code: spec.bom.adjustableMitreCleatCode,
        nameCs: 'Stavitelný hřebenový / šikmý kloub krokve',
        quantity: input.nonRightCornerCount,
        unit: 'ks',
        detailCs: `Atypický střešní/fasádní sklon (${input.nonRightCornerCount} spojů)`,
      });
    }
    lines.push({
      id: 'cleat_align',
      category: 'rohovniky',
      code: spec.bom.alignmentCornerCode,
      nameCs: 'Nerezové napojení krokve / vyrovnávací úhelník',
      quantity: cornerLoopSize * 2,
      unit: 'ks',
      detailCs: 'Odvodňovací + statická rovina',
    });
  } else {
    if (input.rightCornerCount > 0) {
      lines.push({
        id: 'cleat_frame_90',
        category: 'rohovniky',
        code: spec.bom.frameCleat90Code,
        nameCs:
          spec.purpose === 'sliding'
            ? 'Rohový spojovník posuvného rámu (90°/45°)'
            : 'Lisovací rohový spojovník rámu (90°)',
        quantity: input.rightCornerCount,
        unit: 'ks',
        detailCs: `1 ks / pravoúhlý roh rámu (${CORTIZO_PURPOSE_LABELS_CS[spec.purpose]})`,
      });
    }
    if (input.nonRightCornerCount > 0) {
      lines.push({
        id: 'cleat_frame_slope',
        category: 'rohovniky',
        code: spec.bom.adjustableMitreCleatCode,
        nameCs: 'Kloubový / stavitelný rohovník pro šikminy',
        quantity: input.nonRightCornerCount * (input.hasActiveSash ? 2 : 1),
        unit: 'ks',
        detailCs: `Pro ${input.nonRightCornerCount} atypických rohů (${input.hasActiveSash ? 'rám + křídlo' : 'rám'})`,
      });
    }
    if (input.hasActiveSash && input.rightCornerCount > 0) {
      lines.push({
        id: 'cleat_sash_90',
        category: 'rohovniky',
        code: spec.bom.sashCleat90Code,
        nameCs:
          spec.purpose === 'sliding'
            ? 'Rohovník posuvného křídla (sada)'
            : spec.purpose === 'door'
              ? 'Zesílený lisovací rohovník dveřního křídla'
              : 'Lisovací rohový spojovník křídla (90°)',
        quantity: input.rightCornerCount * (spec.purpose === 'sliding' ? leafCount : 1),
        unit: 'ks',
        detailCs: spec.purpose === 'sliding' ? `${leafCount} posuvná křídla` : '1 ks / pravoúhlý roh křídla',
      });
    }
    lines.push({
      id: 'cleat_align',
      category: 'rohovniky',
      code: spec.bom.alignmentCornerCode,
      nameCs: 'Nerezový vyrovnávací rohový úhelník',
      quantity: totalCorners * 2,
      unit: 'ks',
      detailCs: 'Vnější i vnitřní pohledová komora (2 ks / roh)',
    });
  }

  // 2. Těsnění (obvody * technologická rezerva)
  const reserveFactor = spec.purpose === 'sliding' ? 1.04 : 1.03;
  const outerGasketM = round2(glassPerimM * reserveFactor);
  const innerGasketM = round2(glassPerimM * reserveFactor);
  const centerGasketM = round2(
    (spec.purpose === 'sliding'
      ? frameMeters + sashMeters * leafCount
      : (frameMeters + sashMeters) * 0.5) * reserveFactor,
  );

  lines.push(
    {
      id: 'gasket_outer',
      category: 'tesneni',
      code: spec.bom.outerGlazingGasketCode,
      nameCs:
        spec.purpose === 'facade_roof'
          ? 'EPDM těsnění sloupků / krokví s odvodněním (+3 %)'
          : 'Vnější zasklívací těsnění EPDM (+3 % rezerva)',
      quantity: outerGasketM,
      unit: 'm',
      detailCs: `Obvod skla ${round2(glassPerimM)} m`,
    },
    {
      id: 'gasket_inner',
      category: 'tesneni',
      code: spec.bom.innerGlazingGasketCode,
      nameCs:
        spec.purpose === 'facade_roof'
          ? 'Kaskádové EPDM těsnění příčlí (+3 %)'
          : 'Vnitřní klínové zasklívací těsnění EPDM (+3 % rezerva)',
      quantity: innerGasketM,
      unit: 'm',
      detailCs: `Obvod skla ${round2(glassPerimM)} m`,
    },
    {
      id: 'gasket_center',
      category: 'tesneni',
      code: spec.bom.centerThermalGasketCode,
      nameCs:
        spec.purpose === 'sliding'
          ? 'Kartáčkové těsnění kolejnic a křídel (+4 %)'
          : spec.purpose === 'door'
            ? 'Dveřní dorazové a prahové těsnění EPDM'
            : spec.purpose === 'facade_roof'
              ? 'Křížové EPDM těsnění + přítlačné těsnění'
              : spec.ptmMm > 0
                ? 'Středové EPDM těsnění pro přerušený tepelný most'
                : 'Dorazové EPDM těsnění rámu',
      quantity: centerGasketM,
      unit: 'm',
      detailCs: `PTM zóna ${spec.ptmMm} mm (${spec.polyamide.material})`,
    },
  );

  // 3. Specifické kování dle kategorie systému
  if (spec.purpose === 'sliding') {
    lines.push(
      {
        id: 'hw_carriages',
        category: 'kovani',
        code: spec.hardware.hingeSetCode,
        nameCs: 'Tandemové pojezdové vozíky (2 ks / křídlo)',
        quantity: leafCount * 2,
        unit: 'ks',
        detailCs: `Nosnost do ${spec.hardware.maxSashWeightKg} kg/křídlo`,
      },
      {
        id: 'hw_slide_lock',
        category: 'kovani',
        code: spec.hardware.gearboxCode,
        nameCs: 'Vícebodový hákový uzávěr posuvu',
        quantity: leafCount,
        unit: 'ks',
        detailCs: `Rozteč protikusů ${spec.hardware.strikerSpacingMm} mm`,
      },
      {
        id: 'hw_slide_stops',
        category: 'kovani',
        code: spec.hardware.cornerDriveCode,
        nameCs: 'Koncový doraz kolejnice + protikus',
        quantity: leafCount * 2,
        unit: 'ks',
        detailCs: 'Ochrana proti nárazu křídla',
      },
      {
        id: 'hw_handle',
        category: 'kovani',
        code: spec.hardware.handleCode,
        nameCs: 'Posuvné madlo / zapuštěná mušlička',
        quantity: leafCount,
        unit: 'ks',
        detailCs: `Série ${spec.name}`,
      },
    );
  } else if (spec.purpose === 'door') {
    const weight = input.sashEstimatedWeightKg ?? 85;
    const hingeCount = weight > 110 ? 4 : 3;
    lines.push(
      {
        id: 'hw_door_hinges',
        category: 'kovani',
        code: spec.hardware.hingeSetCode,
        nameCs: 'Třídílný zátěžový dveřní pant (3D seřízení)',
        quantity: hingeCount,
        unit: 'ks',
        detailCs: `Max. nosnost ${spec.hardware.maxSashWeightKg} kg`,
      },
      {
        id: 'hw_door_lock',
        category: 'kovani',
        code: spec.hardware.gearboxCode,
        nameCs: 'Vícebodový lištový dveřní zámek s háky',
        quantity: 1,
        unit: 'ks',
        detailCs: 'Včetně bezpečnostní vložky a štítku',
      },
      {
        id: 'hw_door_threshold',
        category: 'kovani',
        code: spec.hardware.scissorStayCode,
        nameCs: 'Nízký bezbariérový hliníkový práh s PTM (20 mm)',
        quantity: 1,
        unit: 'ks',
        detailCs: `Tepelná izolace PTM ${spec.ptmMm} mm`,
      },
      {
        id: 'hw_door_handle',
        category: 'kovani',
        code: spec.hardware.handleCode,
        nameCs: 'Nerezové dveřní madlo / klika',
        quantity: 1,
        unit: 'ks',
        detailCs: 'Sada interiér + exteriér',
      },
      {
        id: 'hw_strikers',
        category: 'kovani',
        code: spec.hardware.strikerCode,
        nameCs: 'Ocelový rámový protikus zámku',
        quantity: 3,
        unit: 'ks',
        detailCs: 'Hlavní západka + 2× hákový bod',
      },
    );
  } else if (spec.purpose === 'facade_roof') {
    const retainerCount = Math.max(4, Math.ceil((frameMeters * 1000) / spec.hardware.strikerSpacingMm));
    lines.push(
      {
        id: 'hw_facade_anchors',
        category: 'kovani',
        code: spec.hardware.hingeSetCode,
        nameCs: 'Nerezová statická kotva sloupku / krokve',
        quantity: 4,
        unit: 'ks',
        detailCs: 'Kotvení do nosné konstrukce',
      },
      {
        id: 'hw_pressure_plate',
        category: 'kovani',
        code: spec.hardware.scissorStayCode,
        nameCs: 'Hliníková přítlačná lišta s EPDM šrouby',
        quantity: round2(frameMeters),
        unit: 'm',
        detailCs: `Šířka pohledu ${spec.frameVisibleWidthMm} mm`,
      },
      {
        id: 'hw_cap_profile',
        category: 'kovani',
        code: spec.hardware.handleCode,
        nameCs: 'Nacvakávací krycí lišta (exteriér)',
        quantity: round2(frameMeters),
        unit: 'm',
        detailCs: 'Bez viditelných spojů',
      },
      {
        id: 'hw_roof_retainers',
        category: 'kovani',
        code: spec.hardware.strikerCode,
        nameCs: 'Pojistný držák skla proti sesunutí ze střechy',
        quantity: retainerCount,
        unit: 'ks',
        detailCs: `Rozteč ${spec.hardware.strikerSpacingMm} mm`,
      },
    );
  } else if (input.hasActiveSash) {
    const strikerCount = Math.max(
      4,
      Math.ceil(Math.max(2000, input.sashPerimeterMm) / spec.hardware.strikerSpacingMm),
    );
    lines.push(
      {
        id: 'hw_gearbox',
        category: 'kovani',
        code: spec.hardware.gearboxCode,
        nameCs: `Okenní převodovka (${spec.hardware.grooveType})`,
        quantity: 1,
        unit: 'ks',
        detailCs: `Max. nosnost systému ${spec.hardware.maxSashWeightKg} kg`,
      },
      {
        id: 'hw_hinges',
        category: 'kovani',
        code: spec.hardware.hingeSetCode,
        nameCs: 'Sada horního a dolního závěsu (panty)',
        quantity: 1,
        unit: 'ks',
        detailCs: `Odhadovaná hmotnost křídla ${input.sashEstimatedWeightKg ?? 0} kg`,
      },
      {
        id: 'hw_corners',
        category: 'kovani',
        code: spec.hardware.cornerDriveCode,
        nameCs: 'Rohový převod kování',
        quantity: Math.max(2, cornerLoopSize - 1),
        unit: 'ks',
        detailCs: 'Obvodové přenesení tahu přes rohy',
      },
      {
        id: 'hw_stay',
        category: 'kovani',
        code: spec.hardware.scissorStayCode,
        nameCs: 'Nůžky otevíravě-sklopné',
        quantity: 1,
        unit: 'ks',
        detailCs: input.isNonRectangular ? 'Otevírání pod šikminou' : 'Standardní 90°',
      },
      {
        id: 'hw_strikers',
        category: 'kovani',
        code: spec.hardware.strikerCode,
        nameCs: 'Rámový uzavírací kámen (protikus)',
        quantity: strikerCount,
        unit: 'ks',
        detailCs: `Rozteč max. ${spec.hardware.strikerSpacingMm} mm`,
      },
      {
        id: 'hw_handle',
        category: 'kovani',
        code: spec.hardware.handleCode,
        nameCs: 'Hliníková okenní klika',
        quantity: 1,
        unit: 'ks',
        detailCs: 'Souosý čtyřhran 7×7 mm',
      },
    );
  }

  // 4. Spotřební materiál
  const glueTotalMl = totalCorners * spec.bom.glueMlPerCorner;
  const sealantTotalMl = totalCorners * spec.bom.sealantMlPerCorner;
  const glazingBlocksCount = input.isNonRectangular ? 8 : 6;
  const stainlessScrews = totalCorners * 4 + (input.hasActiveSash ? 16 : 0);

  lines.push(
    {
      id: 'cons_glue',
      category: 'spotrebni_material',
      code: '2K-LEPIDLO-PU',
      nameCs: 'Dvousložkové polyuretanové lepidlo na rohovníky',
      quantity: glueTotalMl,
      unit: 'ml',
      detailCs: `${Math.ceil(glueTotalMl / spec.bom.glueCartridgeMl)} kartuše (${spec.bom.glueCartridgeMl} ml)`,
    },
    {
      id: 'cons_sealant',
      category: 'spotrebni_material',
      code: 'TMEL-MS-ROHY',
      nameCs: 'Těsnicí tmel na pokosové spoje (proti zatékání)',
      quantity: sealantTotalMl,
      unit: 'ml',
      detailCs: `${spec.bom.sealantMlPerCorner} ml / spoj`,
    },
    {
      id: 'cons_blocks',
      category: 'spotrebni_material',
      code: spec.bom.glazingBlockCode,
      nameCs: 'Zasklívací distanční podložky (PP)',
      quantity: glazingBlocksCount,
      unit: 'ks',
      detailCs: 'Nosné + distanční vyrovnání skla',
    },
    {
      id: 'cons_screws',
      category: 'spotrebni_material',
      code: 'VRUTY-A2-NEREZ',
      nameCs: 'Nerezové kolíky a vruty A2 pro spojovníky/kování',
      quantity: stainlessScrews,
      unit: 'ks',
      detailCs: 'Nerezová ocel A2 bez kontaktní koroze',
    },
  );

  return lines;
}

export function buildCortizoAutoBom(
  calc: CortizoTrigonometricResult,
  options?: CortizoBomOptions,
): CortizoBomReport {
  const { spec, input, framePieces, sashPieces, glazingBeadPieces, glass } = calc;
  const stockBarLengthMm = options?.stockBarLengthMm ?? spec.cutLimits.stockBarLengthMm;
  const sawKerfMm = options?.sawKerfMm ?? spec.cutLimits.sawKerfMm;
  const minRemnantMm = options?.minRemnantMm ?? 400;
  const lines: CortizoBomLine[] = [];

  // 1. Profily a optimalizace tyčí (6000 / 6500 mm First-Fit Decreasing)
  const frameMeters = framePieces.reduce((s, p) => s + p.outerLengthMm / 1000, 0);
  const sashMeters = sashPieces.reduce((s, p) => s + p.outerLengthMm / 1000, 0);
  const beadMeters = glazingBeadPieces.reduce((s, p) => s + p.outerLengthMm / 1000, 0);

  const frameWeightKg = frameMeters * (spec.frameWeightGPerM / 1000);
  const sashWeightKg = sashMeters * (spec.sashWeightGPerM / 1000);
  const beadWeightKg = beadMeters * (spec.glazingBeadWeightGPerM / 1000);
  const totalAluminumWeightKg = round2(frameWeightKg + sashWeightKg + beadWeightKg);

  lines.push({
    id: 'prof_frame',
    category: 'profily',
    code: spec.bom.frameProfileCode,
    nameCs: `Obvodový rám ${spec.name} (hloubka ${spec.frameDepthMm} mm, PTM ${spec.ptmMm} mm)`,
    quantity: round2(frameMeters),
    unit: 'm',
    detailCs: `${framePieces.length} prutů · ${round2(frameWeightKg)} kg`,
  });

  if (sashPieces.length > 0) {
    lines.push({
      id: 'prof_sash',
      category: 'profily',
      code: spec.bom.sashProfileCode,
      nameCs: `Křídlový profil ${spec.name} (hloubka ${spec.sashDepthMm} mm)`,
      quantity: round2(sashMeters),
      unit: 'm',
      detailCs: `${sashPieces.length} prutů · ${round2(sashWeightKg)} kg`,
    });
  }

  lines.push({
    id: 'prof_bead',
    category: 'profily',
    code: spec.bom.glazingBeadCode,
    nameCs: `Zasklívací lišta pro sklo ${glass.thicknessMm} mm`,
    quantity: round2(beadMeters),
    unit: 'm',
    detailCs: `${glazingBeadPieces.length} prutů · ${round2(beadWeightKg)} kg`,
  });

  const barPlan6000 = optimizeBarCutting(
    [...framePieces, ...sashPieces, ...glazingBeadPieces].map((p) => ({
      id: p.id,
      profileCode: p.profileCode,
      lengthMm: p.outerLengthMm,
      startCutAngleDeg: p.startSawTiltDeg,
      endCutAngleDeg: p.endSawTiltDeg,
    })),
    {
      barLengthMm: stockBarLengthMm,
      kerfMm: sawKerfMm,
      minRemnantMm,
    },
  );

  // 2. Sklo
  lines.push({
    id: 'glass_1',
    category: 'sklo',
    code: `SKLO-${glass.thicknessMm}MM`,
    nameCs: `Izolační zasklení ${glass.thicknessMm} mm (Ug = ${glass.ugWPerM2K} W/m²K)`,
    quantity: glass.areaM2,
    unit: 'm²',
    detailCs: `${glass.boundingWidthMm}×${glass.boundingHeightMm} mm · ${glass.weightKg} kg`,
  });

  // 3–6: Rohovníky, těsnění, kování a spotřební materiál podle obvodu a kategorie
  const framePerimMm = framePieces.reduce((s, p) => s + p.outerLengthMm, 0);
  const sashPerimMm = sashPieces.reduce((s, p) => s + p.outerLengthMm, 0);
  lines.push(
    ...generateBomFromPerimeterAndCategory({
      systemId: spec.id,
      systemOverride: spec,
      framePerimeterMm: framePerimMm,
      sashPerimeterMm: sashPerimMm,
      glassPerimeterMm: glass.perimeterM * 1000,
      rightCornerCount: calc.rightCornerCount,
      nonRightCornerCount: calc.nonRightCornerCount,
      hasActiveSash:
        input.openingKind === 'turn_tilt' ||
        spec.purpose === 'door' ||
        spec.purpose === 'sliding',
      isNonRectangular: input.shapeKind !== 'rectangle',
      sashEstimatedWeightKg: calc.sashEstimatedWeightKg,
    }),
  );

  const cleatCountTotal = lines
    .filter((l) => l.category === 'rohovniky')
    .reduce((acc, l) => acc + l.quantity, 0);
  const gasketMetersTotal = round2(
    lines.filter((l) => l.category === 'tesneni').reduce((acc, l) => acc + l.quantity, 0),
  );
  const hardwareCountTotal = lines
    .filter((l) => l.category === 'kovani')
    .reduce((acc, l) => acc + l.quantity, 0);

  return {
    systemId: spec.id,
    systemName: spec.name,
    lines,
    barPlan6000,
    totalAluminumWeightKg,
    totalElementWeightKg: round2(totalAluminumWeightKg + glass.weightKg),
    gasketMetersTotal,
    cleatCountTotal,
    hardwareCountTotal,
  };
}

export function exportCortizoBomToCsv(
  calc: CortizoTrigonometricResult,
  bom: CortizoBomReport,
): string {
  const categoryLabels: Record<CortizoBomCategory, string> = {
    profily: 'Profily',
    sklo: 'Sklo',
    rohovniky: 'Rohovníky',
    tesneni: 'Těsnění',
    kovani: 'Kování',
    spotrebni_material: 'Spotřební materiál',
  };

  const rows: string[] = [
    'Kategorie;Kód;Název položky;Množství;Jednotka;Poznámka',
    ...bom.lines.map((line) =>
      [
        categoryLabels[line.category],
        line.code,
        line.nameCs,
        String(line.quantity).replace('.', ','),
        line.unit,
        line.detailCs,
      ].join(';'),
    ),
    '',
    'Řezný plán prutů;Kód profilu;Vnější délka (mm);Vnitřní v drážce (mm);Úhel pily začátek (°);Úhel pily konec (°)',
    ...[...calc.framePieces, ...calc.sashPieces, ...calc.glazingBeadPieces].map((p) =>
      [
        p.labelCs,
        p.profileCode,
        p.outerLengthMm.toFixed(2).replace('.', ','),
        p.innerLengthMm.toFixed(2).replace('.', ','),
        p.startSawTiltDeg.toFixed(2).replace('.', ','),
        p.endSawTiltDeg.toFixed(2).replace('.', ','),
      ].join(';'),
    ),
  ];
  return rows.join('\n');
}

/**
 * Generuje strukturovaný Python skript pro Autodesk Fusion 360 API (`adsk.core`, `adsk.fusion`),
 * včetně tříd pro katalogová data, výpočet offsetu komor a PTM můstku, extruzi přes `addSimple`
 * a booleovské odečty pro přesné pokosové spoje v rozích.
 */
export function generateFusion360CortizoScript(
  calc: CortizoTrigonometricResult,
  bom: CortizoBomReport,
): string {
  const { spec, input, outerPolygon, framePieces } = calc;
  const wallThickness = input.wallThicknessMm ?? 2.2;
  const ptsPy = outerPolygon
    .map((p) => `        adsk.core.Point3D.create(${(p.x / 10).toFixed(3)}, ${(p.y / 10).toFixed(3)}, 0)`)
    .join(',\n');
  const firstMitreTilt = framePieces[0]?.startSawTiltDeg ?? 45;

  const catalogJson = JSON.stringify(
    {
      systemId: spec.id,
      name: spec.name,
      frameDepthMm: spec.frameDepthMm,
      sashDepthMm: spec.sashDepthMm,
      ptmMm: spec.ptmMm,
      wallThicknessMm: wallThickness,
      glassRangeMm: [spec.glazing.minGlassMm, spec.glazing.maxGlassMm],
      cutLimits: spec.cutLimits,
      bomCodes: spec.bom,
    },
    null,
    2,
  );

  return `# -*- coding: utf-8 -*-
# Modulární struktura projektu pro Autodesk Fusion 360 Python API (adsk.core / adsk.fusion)
# Systém: ${spec.name} (${spec.id}) | PTM: ${spec.ptmMm} mm | Sklo: ${input.glassThicknessMm} mm
import json
import math
import traceback
from dataclasses import dataclass
import adsk.core
import adsk.fusion

CATALOG_DATA_JSON = r'''
${catalogJson}
'''

@dataclass
class ThermalBreakInsertSpec:
    """Specifikace polyamidového přerušení tepelného mostu (PTM) a izolačních vložek."""
    ptm_width_mm: float
    insert_material: str = 'PA66 GF25'
    foam_core: bool = ${spec.ptmMm >= 40 ? 'True' : 'False'}

@dataclass
class FrameProfileGeometry:
    """Třída definující geometrii rámu, tloušťky stěn, offset komor a PTM vložku."""
    profile_code: str
    frame_depth_mm: float
    visible_width_mm: float
    wall_thickness_mm: float
    thermal_break: ThermalBreakInsertSpec

    def compute_chamber_and_ptm_offset(self) -> dict:
        """Spočítá offset vnější komory, vnitřní komory a středového izolačního můstku."""
        outer_shell_mm = max(12.0, (self.frame_depth_mm - self.thermal_break.ptm_width_mm) / 2.0)
        inner_wall_offset_mm = outer_shell_mm - self.wall_thickness_mm
        ptm_start_mm = outer_shell_mm
        ptm_end_mm = outer_shell_mm + self.thermal_break.ptm_width_mm
        return {
            'outer_chamber_depth_mm': round(outer_shell_mm, 2),
            'inner_wall_offset_mm': round(inner_wall_offset_mm, 2),
            'ptm_start_mm': round(ptm_start_mm, 2),
            'ptm_end_mm': round(ptm_end_mm, 2),
            'inner_chamber_depth_mm': round(self.frame_depth_mm - ptm_end_mm, 2),
        }

@dataclass
class CortizoSystemCatalogItem:
    """Katalogový záznam načtený ze struktury JSON / Excel tabulky."""
    system_id: str
    name: str
    frame_geometry: FrameProfileGeometry
    min_glass_mm: float
    max_glass_mm: float

def load_catalog_item() -> CortizoSystemCatalogItem:
    raw = json.loads(CATALOG_DATA_JSON)
    tb = ThermalBreakInsertSpec(ptm_width_mm=float(raw['ptmMm']))
    geom = FrameProfileGeometry(
        profile_code=raw['bomCodes']['frameProfileCode'],
        frame_depth_mm=float(raw['frameDepthMm']),
        visible_width_mm=${spec.frameVisibleWidthMm},
        wall_thickness_mm=float(raw['wallThicknessMm']),
        thermal_break=tb,
    )
    return CortizoSystemCatalogItem(
        system_id=raw['systemId'],
        name=raw['name'],
        frame_geometry=geom,
        min_glass_mm=float(raw['glassRangeMm'][0]),
        max_glass_mm=float(raw['glassRangeMm'][1]),
    )

def apply_corner_miter_boolean_cut(
    root: adsk.fusion.Component,
    target_body: adsk.fusion.BRepBody,
    corner_x_cm: float,
    corner_y_cm: float,
    miter_angle_deg: float,
    extrude_depth_cm: float,
):
    """Booleovský odečet v rohu pro čistý pokosový řez pod zadaným úhlem (výchozí 45 deg)."""
    sketches = root.sketches
    cutter_sketch = sketches.add(root.xYConstructionPlane)
    rad = math.radians(miter_angle_deg)
    cut_span = 12.0
    p0 = adsk.core.Point3D.create(corner_x_cm, corner_y_cm, 0)
    p1 = adsk.core.Point3D.create(corner_x_cm + cut_span * math.cos(rad), corner_y_cm + cut_span * math.sin(rad), 0)
    p2 = adsk.core.Point3D.create(corner_x_cm - cut_span * math.sin(rad), corner_y_cm + cut_span * math.cos(rad), 0)
    lines = cutter_sketch.sketchCurves.sketchLines
    lines.addByTwoPoints(p0, p1)
    lines.addByTwoPoints(p1, p2)
    lines.addByTwoPoints(p2, p0)
    if cutter_sketch.profiles.count == 0:
        return
    extrudes = root.features.extrudeFeatures
    cutter_feat = extrudes.addSimple(
        cutter_sketch.profiles.item(0),
        adsk.core.ValueInput.createByReal(extrude_depth_cm + 0.5),
        adsk.fusion.FeatureOperations.NewBodyFeatureOperation,
    )
    tools = adsk.core.ObjectCollection.create()
    tools.add(cutter_feat.bodies.item(0))
    comb_input = root.features.combineFeatures.createInput(target_body, tools)
    comb_input.operation = adsk.fusion.FeatureOperations.CutFeatureOperation
    root.features.combineFeatures.add(comb_input)

def run(context):
    ui = None
    try:
        # 1. Aplikační kontext a kořenový komponent
        app = adsk.core.Application.get()
        ui = app.userInterface
        design = adsk.fusion.Design.cast(app.activeProduct)
        root = design.rootComponent
        item = load_catalog_item()
        chamber = item.frame_geometry.compute_chamber_and_ptm_offset()

        # 2. Uživatelské parametry řídící skici, offset komory a PTM vložku
        params = design.userParameters
        spec_params = [
            ('Cortizo_Sirka_W', '${input.widthMm} mm', 'Celková šířka prvku W'),
            ('Cortizo_Vyska_H', '${input.heightMm} mm', 'Hlavní výška prvku H'),
            ('Cortizo_Hloubka_Ramu', f'{item.frame_geometry.frame_depth_mm} mm', 'Stavební hloubka rámu'),
            ('Cortizo_Sirka_Pohledu', f'{item.frame_geometry.visible_width_mm} mm', 'Pohledová šířka profilu'),
            ('Cortizo_Sila_Steny', f'{item.frame_geometry.wall_thickness_mm} mm', 'Tloušťka stěny Al profilu'),
            ('Cortizo_PTM_Vlozka', f'{item.frame_geometry.thermal_break.ptm_width_mm} mm', 'Šířka PTM tepelného mostu'),
            ('Cortizo_Komora_Vnejsi', f"{chamber['outer_chamber_depth_mm']} mm", 'Offset vnější hliníkové komory'),
            ('Cortizo_Sklo', '${input.glassThicknessMm} mm', 'Tloušťka izolačního skla'),
        ]
        for name, expr, comment in spec_params:
            existing = params.itemByName(name)
            if existing:
                existing.expression = expr
            else:
                params.add(name, adsk.core.ValueInput.createByString(expr), 'mm', comment)

        # 3. Parametrická skica v rovině XY (obrys rámu + offset komory)
        sketches = root.sketches
        xy_plane = root.xYConstructionPlane
        frame_sketch = sketches.add(xy_plane)
        frame_sketch.name = f'{item.system_id}_Skica_W${input.widthMm}_H${input.heightMm}'
        loop_pts = [
${ptsPy}
        ]
        lines = frame_sketch.sketchCurves.sketchLines
        for i in range(len(loop_pts)):
            lines.addByTwoPoints(loop_pts[i], loop_pts[(i + 1) % len(loop_pts)])

        # 4. Jednoduchá extruze (addSimple) podle stavební hloubky / šířky rámu
        prof = frame_sketch.profiles.item(0)
        extrudes = root.features.extrudeFeatures
        depth_cm = item.frame_geometry.frame_depth_mm / 10.0
        ext_feat = extrudes.addSimple(
            prof,
            adsk.core.ValueInput.createByReal(depth_cm),
            adsk.fusion.FeatureOperations.NewBodyFeatureOperation,
        )
        frame_body = ext_feat.bodies.item(0)
        frame_body.name = f'Ram_{item.frame_geometry.profile_code}'

        # 5. Booleovský pokosový odečet prvního rohu (${firstMitreTilt} deg)
        apply_corner_miter_boolean_cut(root, frame_body, 0.0, 0.0, ${firstMitreTilt}, depth_cm)

        # 6. Výpis vypočtených parametrů, komorového offsetu a BOM
        summary = (
            f'Cortizo {item.name} (${input.widthMm}x${input.heightMm} mm, Uw=${calc.thermal.uwWPerM2K} W/m2K)\\n'
            f"Komory: vnejsi={chamber['outer_chamber_depth_mm']} mm | PTM={item.frame_geometry.thermal_break.ptm_width_mm} mm | vnitrni={chamber['inner_chamber_depth_mm']} mm\\n"
            f'Sklo: ${calc.glass.boundingWidthMm} x ${calc.glass.boundingHeightMm} mm (${calc.glass.areaM2} m2)\\n'
            f'Rohovníky: ${bom.cleatCountTotal} ks | Těsnění: ${bom.gasketMetersTotal} m | Kování: ${bom.hardwareCountTotal} ks'
        )
        ui.messageBox(summary)
    except:
        if ui:
            ui.messageBox('Chyba skriptu Cortizo:\\n' + traceback.format_exc())
`;
}
