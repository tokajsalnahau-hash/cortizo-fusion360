import {
  getCortizoSystemSpec,
  type CortizoProfileSystemId,
  type CortizoSystemSpec,
} from '../../data/cortizo/cortizoSystemDatabase';

/**
 * Rozšíření výpočetního jádra pro:
 * 1) Rastr fasádních systémů a prosklených střech (sloupky, příčle, T-spoje, výplňová pole),
 * 2) Více těl pro posuvy (kolejnice + křídla) a dveře s dynamickým umístěním kování podle směru otvírání,
 * 3) Napojení na Excel CSV databázi dílů (párování řez -> rohovník -> těsnění).
 */

export interface FacadeGridInput {
  readonly systemId: CortizoProfileSystemId;
  readonly totalWidthMm: number;
  readonly totalHeightMm: number;
  /** Počet vodorovných polí (sloupců oddělených svislými sloupky). */
  readonly columns: number;
  /** Počet svislých pater (řádků oddělených příčlemi). */
  readonly rows: number;
  /** Sklon střechy / šikmé fasády ve stupních (0° = svislá fasáda). */
  readonly roofPitchDeg: number;
  /** Pohledová šířka sloupku / krokve a příčle v mm. */
  readonly mullionWidthMm: number;
  readonly transomWidthMm: number;
  /** Vůle a zapuštění skla do drážky sloupku/příčle. */
  readonly glassThicknessMm: number;
  /** Vlastní šířky polí v mm (volitelné — jinak rovnoměrně). */
  readonly customColumnWidthsMm?: readonly number[];
  readonly customRowHeightsMm?: readonly number[];
}

export interface FacadeInfillField {
  readonly id: string;
  readonly col: number;
  readonly row: number;
  readonly clearWidthMm: number;
  readonly clearHeightMm: number;
  readonly glassWidthMm: number;
  readonly glassHeightMm: number;
  readonly roofSlopeHeightMm: number;
  readonly areaM2: number;
  readonly infillKind: 'glass' | 'insulated_panel';
}

export interface FacadeMemberCut {
  readonly id: string;
  readonly kind: 'mullion' | 'transom' | 'perimeter';
  readonly labelCs: string;
  readonly lengthMm: number;
  readonly cutStartDeg: number;
  readonly cutEndDeg: number;
  readonly teeConnectorCount: number;
  readonly gasketMeters: number;
}

export interface FacadeGridResult {
  readonly spec: CortizoSystemSpec;
  readonly fields: readonly FacadeInfillField[];
  readonly members: readonly FacadeMemberCut[];
  readonly totalFieldsAreaM2: number;
  readonly teeJointCount: number;
  readonly crossGasketPatchCount: number;
  readonly cornerCleatCount: number;
  readonly totalGasketMeters: number;
  readonly rafterSlopeFactor: number;
  readonly roofValidationIssues: readonly string[];
}

export type DoorOpeningConfig =
  | 'door_left_inward'
  | 'door_right_inward'
  | 'door_outward'
  | 'double_door'
  | 'sliding_2_track'
  | 'sliding_3_track';

export interface MultiBodyDoorSlidingInput {
  readonly systemId: CortizoProfileSystemId;
  readonly config: DoorOpeningConfig;
  readonly widthMm: number;
  readonly heightMm: number;
  readonly glassThicknessMm: number;
  readonly handleHeightFromBottomMm?: number;
}

export interface HardwarePlacementPoint {
  readonly id: string;
  readonly componentCs: string;
  readonly code: string;
  readonly sideCs: string;
  readonly xMm: number;
  readonly yMm: number;
  readonly noteCs: string;
}

export interface MultiBodyPartSpec {
  readonly id: string;
  readonly role: 'outer_track_frame' | 'sash_leaf' | 'threshold';
  readonly labelCs: string;
  readonly profileCode: string;
  readonly widthMm: number;
  readonly heightMm: number;
  readonly offsetXmm: number;
  readonly offsetZmm: number;
  readonly estimatedWeightKg: number;
}

export interface MultiBodyDoorSlidingResult {
  readonly spec: CortizoSystemSpec;
  readonly config: DoorOpeningConfig;
  readonly bodies: readonly MultiBodyPartSpec[];
  readonly hardwarePlacements: readonly HardwarePlacementPoint[];
  readonly hingeCount: number;
  readonly carriageCount: number;
  readonly multipointLocks: number;
  readonly gasketMeters: number;
  readonly cornerCleats: number;
}

export interface ExcelPartsCsvMapping {
  readonly profileCode: string;
  readonly cleatCode: string;
  readonly gasketCode: string;
  readonly noteCs: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function solveCortizoFacadeGrid(input: FacadeGridInput): FacadeGridResult {
  const spec = getCortizoSystemSpec(input.systemId);
  const cols = Math.max(1, Math.min(12, Math.round(input.columns)));
  const rows = Math.max(1, Math.min(10, Math.round(input.rows)));
  const pitchRad = (Math.max(0, Math.min(75, input.roofPitchDeg)) * Math.PI) / 180;
  const slopeFactor = 1 / Math.max(0.25, Math.cos(pitchRad));

  const mullionW = Math.max(30, input.mullionWidthMm);
  const transomW = Math.max(30, input.transomWidthMm);
  const rabbetOverlap = spec.glazing.rabbetDepthMm - spec.glazing.edgeClearanceMm;

  const usableW = Math.max(200, input.totalWidthMm - mullionW * (cols + 1));
  const usableH = Math.max(200, input.totalHeightMm - transomW * (rows + 1));

  const colWidths: number[] =
    input.customColumnWidthsMm && input.customColumnWidthsMm.length === cols
      ? [...input.customColumnWidthsMm]
      : Array.from({ length: cols }, () => usableW / cols);
  const rowHeights: number[] =
    input.customRowHeightsMm && input.customRowHeightsMm.length === rows
      ? [...input.customRowHeightsMm]
      : Array.from({ length: rows }, () => usableH / rows);

  const fields: FacadeInfillField[] = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const cw = round2(colWidths[c]!);
      const ch = round2(rowHeights[r]!);
      const roofSlopeH = round2(ch * slopeFactor);
      const gw = round2(cw + rabbetOverlap * 2);
      const gh = round2(roofSlopeH + rabbetOverlap * 2);
      fields.push({
        id: `pole_${r + 1}_${c + 1}`,
        col: c + 1,
        row: r + 1,
        clearWidthMm: cw,
        clearHeightMm: ch,
        glassWidthMm: gw,
        glassHeightMm: gh,
        roofSlopeHeightMm: roofSlopeH,
        areaM2: round3((gw * gh) / 1_000_000),
        infillKind: input.glassThicknessMm >= 16 ? 'glass' : 'insulated_panel',
      });
    }
  }

  const members: FacadeMemberCut[] = [];
  const totalHeightSlope = round2(input.totalHeightMm * slopeFactor);

  // Svislé sloupky / krokve
  for (let c = 0; c <= cols; c += 1) {
    const isEdge = c === 0 || c === cols;
    members.push({
      id: `mullion_${c + 1}`,
      kind: isEdge ? 'perimeter' : 'mullion',
      labelCs: isEdge
        ? `Krajní sloupek / krokev ${c === 0 ? 'levý' : 'pravý'}`
        : `Vnitřní sloupek / krokev #${c}`,
      lengthMm: totalHeightSlope,
      cutStartDeg: round2(90 - input.roofPitchDeg),
      cutEndDeg: round2(90 - input.roofPitchDeg),
      teeConnectorCount: isEdge ? Math.max(0, rows - 1) : Math.max(0, (rows - 1) * 2),
      gasketMeters: round2((totalHeightSlope / 1000) * (isEdge ? 1 : 2)),
    });
  }

  // Vodorovné příčle v každém sloupci
  for (let r = 0; r <= rows; r += 1) {
    const isEdge = r === 0 || r === rows;
    for (let c = 0; c < cols; c += 1) {
      const len = round2(colWidths[c]!);
      members.push({
        id: `transom_${r + 1}_${c + 1}`,
        kind: isEdge ? 'perimeter' : 'transom',
        labelCs: isEdge
          ? `${r === 0 ? 'Okapní' : 'Hřebenová'} příčle (pole ${c + 1})`
          : `Vnitřní příčle P${r} (pole ${c + 1})`,
        lengthMm: len,
        cutStartDeg: 90,
        cutEndDeg: 90,
        teeConnectorCount: 2,
        gasketMeters: round2((len / 1000) * (isEdge ? 1 : 2)),
      });
    }
  }

  const teeJointCount = members.reduce((acc, m) => acc + m.teeConnectorCount, 0);
  const crossGasketPatchCount = Math.max(0, (cols - 1) * (rows - 1));
  const totalGasketMeters = round2(
    members.reduce((acc, m) => acc + m.gasketMeters, 0) * 1.03,
  );

  const roofValidationIssues: string[] = [];
  if (input.roofPitchDeg > 0) {
    if (!spec.facadeRoofLimits.supportsRoofGlazing) {
      roofValidationIssues.push(
        `Systém ${spec.name} není určen pro prosklené střechy — zvolte řadu COR TP 52 nebo COR 2000 Střešní prvky.`,
      );
    } else if (
      input.roofPitchDeg < spec.facadeRoofLimits.minRoofPitchDeg ||
      input.roofPitchDeg > spec.facadeRoofLimits.maxRoofPitchDeg
    ) {
      roofValidationIssues.push(
        `Sklon střechy ${input.roofPitchDeg}° je mimo katalogový rozsah ${spec.name} (${spec.facadeRoofLimits.minRoofPitchDeg}°–${spec.facadeRoofLimits.maxRoofPitchDeg}°).`,
      );
    }
  }
  if (
    input.glassThicknessMm < spec.glazing.minGlassMm ||
    input.glassThicknessMm > spec.glazing.maxGlassMm
  ) {
    roofValidationIssues.push(
      `Tloušťka výplně ${input.glassThicknessMm} mm je mimo rozsah ${spec.name} (${spec.glazing.minGlassMm}–${spec.glazing.maxGlassMm} mm).`,
    );
  }

  return {
    spec,
    fields,
    members,
    totalFieldsAreaM2: round3(fields.reduce((acc, f) => acc + f.areaM2, 0)),
    teeJointCount,
    crossGasketPatchCount,
    cornerCleatCount: 4,
    totalGasketMeters,
    rafterSlopeFactor: round3(slopeFactor),
    roofValidationIssues,
  };
}

export function solveCortizoMultiBodyDoorOrSliding(
  input: MultiBodyDoorSlidingInput,
): MultiBodyDoorSlidingResult {
  const spec = getCortizoSystemSpec(input.systemId);
  const w = Math.max(700, input.widthMm);
  const h = Math.max(1800, input.heightMm);
  const handleY = Math.min(h - 300, Math.max(850, input.handleHeightFromBottomMm ?? 1050));

  const bodies: MultiBodyPartSpec[] = [];
  const hardwarePlacements: HardwarePlacementPoint[] = [];

  const isSliding = input.config === 'sliding_2_track' || input.config === 'sliding_3_track';

  if (isSliding) {
    const trackCount = input.config === 'sliding_3_track' ? 3 : 2;
    const interlock = 34;
    const sashW = round2(
      (w - spec.frameVisibleWidthMm * 2 + interlock * (trackCount - 1)) / trackCount,
    );
    const sashH = round2(h - spec.frameVisibleWidthMm * 2 + 12);
    const leafAreaM2 = ((sashW - 90) * (sashH - 90)) / 1_000_000;
    const leafWeightKg = round2(
      leafAreaM2 * (input.glassThicknessMm >= 34 ? 12 : 8) * 2.5 +
        ((2 * (sashW + sashH)) / 1000) * (spec.sashWeightGPerM / 1000),
    );

    bodies.push({
      id: 'track_frame',
      role: 'outer_track_frame',
      labelCs: `Obvodový ${trackCount}-kolejnicový rám`,
      profileCode: spec.bom.frameProfileCode,
      widthMm: w,
      heightMm: h,
      offsetXmm: 0,
      offsetZmm: 0,
      estimatedWeightKg: round2(
        ((2 * (w + h)) / 1000) * (spec.frameWeightGPerM / 1000),
      ),
    });

    for (let i = 0; i < trackCount; i += 1) {
      const xOff = round2(spec.frameVisibleWidthMm + i * (sashW - interlock));
      const zOff = round2((i - (trackCount - 1) / 2) * (spec.sashDepthMm + 10));
      bodies.push({
        id: `sash_${i + 1}`,
        role: 'sash_leaf',
        labelCs: `Posuvné křídlo #${i + 1} (kolej ${i + 1})`,
        profileCode: spec.bom.sashProfileCode,
        widthMm: sashW,
        heightMm: sashH,
        offsetXmm: xOff,
        offsetZmm: zOff,
        estimatedWeightKg: leafWeightKg,
      });

      hardwarePlacements.push(
        {
          id: `carriage_${i + 1}_L`,
          componentCs: 'Tandemový pojezdový vozík (levý)',
          code: spec.hardware.hingeSetCode,
          sideCs: `Kolej ${i + 1}`,
          xMm: round2(xOff + 80),
          yMm: 22,
          noteCs: `Zatížení cca ${round2(leafWeightKg / 2)} kg`,
        },
        {
          id: `carriage_${i + 1}_R`,
          componentCs: 'Tandemový pojezdový vozík (pravý)',
          code: spec.hardware.hingeSetCode,
          sideCs: `Kolej ${i + 1}`,
          xMm: round2(xOff + sashW - 80),
          yMm: 22,
          noteCs: `Zatížení cca ${round2(leafWeightKg / 2)} kg`,
        },
      );
    }

    hardwarePlacements.push({
      id: 'sliding_handle',
      componentCs: 'Posuvné madlo / vícebodový hákový uzávěr',
      code: spec.hardware.handleCode,
      sideCs: 'Hlavní křídlo',
      xMm: spec.frameVisibleWidthMm + 40,
      yMm: handleY,
      noteCs: `Osová výška ${handleY} mm od podlahy`,
    });

    const perimTotalM = (2 * (w + h) + trackCount * 2 * (sashW + sashH)) / 1000;
    return {
      spec,
      config: input.config,
      bodies,
      hardwarePlacements,
      hingeCount: 0,
      carriageCount: trackCount * 2,
      multipointLocks: trackCount,
      gasketMeters: round2(perimTotalM * 1.04),
      cornerCleats: 4 + trackCount * 4,
    };
  }

  // Otvíravé dveře (1křídlé L/P, ven otvíravé nebo 2křídlé)
  const isDouble = input.config === 'double_door';
  const leafCount = isDouble ? 2 : 1;
  const leafW = round2(
    (w - spec.frameVisibleWidthMm * 2 + spec.sashOverlapMm * 2) / leafCount,
  );
  const leafH = round2(h - spec.frameVisibleWidthMm + spec.sashOverlapMm - 12);
  const leafAreaM2 = ((leafW - 110) * (leafH - 110)) / 1_000_000;
  const leafWeightKg = round2(
    leafAreaM2 * (input.glassThicknessMm >= 34 ? 12 : 8) * 2.5 +
      ((2 * (leafW + leafH)) / 1000) * (spec.sashWeightGPerM / 1000),
  );
  const hingesPerLeaf = leafWeightKg > 95 || h > 2250 ? 4 : 3;

  bodies.push(
    {
      id: 'door_frame',
      role: 'outer_track_frame',
      labelCs: 'Dveřní obvodový rám',
      profileCode: spec.bom.frameProfileCode,
      widthMm: w,
      heightMm: h,
      offsetXmm: 0,
      offsetZmm: 0,
      estimatedWeightKg: round2(
        ((w + 2 * h) / 1000) * (spec.frameWeightGPerM / 1000),
      ),
    },
    {
      id: 'door_threshold',
      role: 'threshold',
      labelCs: 'Nízký bezbariérový Al práh s PTM (20 mm)',
      profileCode: `${spec.bom.frameProfileCode}-PRAH`,
      widthMm: w,
      heightMm: 20,
      offsetXmm: 0,
      offsetZmm: 0,
      estimatedWeightKg: round2((w / 1000) * 1.15),
    },
  );

  for (let i = 0; i < leafCount; i += 1) {
    const xOff = round2(spec.frameVisibleWidthMm - spec.sashOverlapMm + i * leafW);
    bodies.push({
      id: `door_leaf_${i + 1}`,
      role: 'sash_leaf',
      labelCs: isDouble
        ? `Dveřní křídlo ${i === 0 ? 'hlavní' : 'štulpové'}`
        : 'Dveřní křídlo',
      profileCode: spec.bom.sashProfileCode,
      widthMm: leafW,
      heightMm: leafH,
      offsetXmm: xOff,
      offsetZmm: input.config === 'door_outward' ? -18 : 18,
      estimatedWeightKg: leafWeightKg,
    });

    const hingeOnRight =
      input.config === 'door_right_inward' || (isDouble && i === 1);
    const hingeX = hingeOnRight ? xOff + leafW - 18 : xOff + 18;
    const hingePositionsY =
      hingesPerLeaf === 4
        ? [220, round2(h * 0.44), round2(h - 460), round2(h - 220)]
        : [220, round2(h * 0.5), round2(h - 220)];

    hingePositionsY.forEach((yPos, hIdx) => {
      hardwarePlacements.push({
        id: `hinge_${i + 1}_${hIdx + 1}`,
        componentCs: `Třídílný dveřní pant #${hIdx + 1}`,
        code: spec.hardware.hingeSetCode,
        sideCs: hingeOnRight ? 'Pravá strana' : 'Levá strana',
        xMm: round2(hingeX),
        yMm: yPos,
        noteCs:
          hIdx === hingePositionsY.length - 1
            ? 'Horní zátěžový pant proti svěšení'
            : 'Nosný pant (seřízení 3D)',
      });
    });

    if (i === 0) {
      const lockX = hingeOnRight ? xOff + 35 : xOff + leafW - 35;
      hardwarePlacements.push(
        {
          id: 'door_lock_main',
          componentCs: 'Vícebodový lištový zámek s háky + vložka',
          code: spec.hardware.gearboxCode,
          sideCs: hingeOnRight ? 'Levá kliková strana' : 'Pravá kliková strana',
          xMm: round2(lockX),
          yMm: handleY,
          noteCs: `Otevírání: ${input.config === 'door_outward' ? 'ven' : 'dovnitř'}`,
        },
        {
          id: 'door_handle',
          componentCs: 'Dveřní klika / nerezové madlo',
          code: spec.hardware.handleCode,
          sideCs: hingeOnRight ? 'Levá kliková strana' : 'Pravá kliková strana',
          xMm: round2(lockX),
          yMm: handleY,
          noteCs: `Výška osy kliky ${handleY} mm`,
        },
      );
    } else {
      hardwarePlacements.push({
        id: 'door_flush_bolt',
        componentCs: 'Štulpová páková zástrč (horní + dolní)',
        code: spec.hardware.cornerDriveCode,
        sideCs: 'Středový klapač',
        xMm: round2(xOff + 20),
        yMm: handleY,
        noteCs: 'Fixace pasivního křídla do prahu a nadpraží',
      });
    }
  }

  const perimTotalM = (w + 2 * h + leafCount * 2 * (leafW + leafH)) / 1000;
  return {
    spec,
    config: input.config,
    bodies,
    hardwarePlacements,
    hingeCount: leafCount * hingesPerLeaf,
    carriageCount: 0,
    multipointLocks: 1,
    gasketMeters: round2(perimTotalM * 1.03),
    cornerCleats: 2 + leafCount * 4,
  };
}

/**
 * Parsuje Excel CSV tabulku dílů (`kód_profilu;kód_rohovníku;kód_těsnění;poznámka`)
 * pro automatické přepsání rohovníků a těsnění v každém řezu.
 */
export function parseCortizoPartsCsvDatabase(csvText: string): ExcelPartsCsvMapping[] {
  const out: ExcelPartsCsvMapping[] = [];
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  for (let i = 0; i < lines.length; i += 1) {
    const parts = lines[i]!.split(/[;,]/).map((c) => c.trim());
    if (parts.length < 3) continue;
    const firstLower = parts[0]!.toLowerCase();
    if (i === 0 && (firstLower.includes('profil') || firstLower.includes('code'))) {
      continue;
    }
    if (!parts[0] || !parts[1] || !parts[2]) continue;
    out.push({
      profileCode: parts[0],
      cleatCode: parts[1],
      gasketCode: parts[2],
      noteCs: parts[3] ?? 'Excel CSV import',
    });
  }
  return out;
}
