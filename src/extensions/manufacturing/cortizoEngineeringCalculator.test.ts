import { describe, expect, it } from 'vitest';
import {
  CORTIZO_SYSTEM_DATABASE,
  CortizoSystemSpecSchema,
  getCortizoSystemSpec,
} from '../../data/cortizo/cortizoSystemDatabase';
import { solveCortizoTrigonometry } from './cortizoTrigonometricCore';
import {
  parseCortizoPartsCsvDatabase,
  solveCortizoFacadeGrid,
  solveCortizoMultiBodyDoorOrSliding,
} from './cortizoFacadeAndDoorSolver';
import {
  buildCortizoAutoBom,
  exportCortizoBomToCsv,
  generateBomFromPerimeterAndCategory,
  generateFusion360CortizoScript,
} from './cortizoAutoBomEngine';
import { getCortizoSystemsByPurpose } from '../../data/cortizo/cortizoSystemDatabase';
import {
  parseAndExtractCortizoParams,
  queryCortizoExtractorStrictJson,
} from '../../app/cortizoStrictJsonEngine';

describe('Modul 1: Datový model systémů Cortizo', () => {
  it('validuje všechny systémy v databázi pomocí Zod schématu a vrací hloubky, skla, polyamidy a limity řezu', () => {
    expect(CORTIZO_SYSTEM_DATABASE.length).toBeGreaterThanOrEqual(13);
    for (const sys of CORTIZO_SYSTEM_DATABASE) {
      expect(() => CortizoSystemSpecSchema.parse(sys)).not.toThrow();
      expect(sys.glazing.maxGlassMm).toBeGreaterThan(sys.glazing.minGlassMm);
      expect(sys.cutLimits.stockBarLengthMm).toBeGreaterThanOrEqual(6000);
      expect(sys.cutLimits.maxCutAngleDeg).toBe(90);
      expect(sys.sashLimits.maxSashWidthMm).toBeGreaterThanOrEqual(1200);
    }

    expect(getCortizoSystemsByPurpose('window').map((s) => s.id)).toContain('COR-2000');
    expect(getCortizoSystemsByPurpose('door').map((s) => s.id)).toContain('MILLENNIUM-PLUS-70');
    expect(getCortizoSystemsByPurpose('sliding').map((s) => s.id)).toEqual(
      expect.arrayContaining(['COR-4200', 'COR-4600', 'COR-VISION', 'COR-2200']),
    );
    expect(getCortizoSystemsByPurpose('facade_roof').map((s) => s.id)).toEqual(
      expect.arrayContaining(['COR-TP-52', 'COR-2000-ROOF']),
    );

    const cor80 = getCortizoSystemSpec('COR-80-IND');
    expect(cor80.frameDepthMm).toBe(80);
    expect(cor80.ptmMm).toBe(45);
    expect(cor80.glazing.maxGlassMm).toBe(65);
    expect(cor80.polyamide.foamInsert).toBe(true);
  });
});

describe('Modul 2: Goniometrické výpočetní jádro Cortizo', () => {
  it('pro obdélník dává přesné 45° pokosy, 4 pravé rohy a vnitřní zkrácení 2×B', () => {
    const res = solveCortizoTrigonometry({
      systemId: 'COR-70-IND',
      shapeKind: 'rectangle',
      openingKind: 'fixed',
      widthMm: 1200,
      heightMm: 1500,
      glassThicknessMm: 44,
    });

    expect(res.isValidForSaw).toBe(true);
    expect(res.rightCornerCount).toBe(4);
    expect(res.nonRightCornerCount).toBe(0);
    expect(res.slopeAngleDeg).toBe(0);

    const bottom = res.framePieces[0]!;
    expect(bottom.outerLengthMm).toBe(1200);
    expect(bottom.startMitreHalfDeg).toBe(45);
    expect(bottom.startSawTiltDeg).toBe(45);
    // Pro 45° je cot(45°) = 1 => L_in = 1200 - 2 * 50 = 1100 mm
    expect(bottom.innerLengthMm).toBeCloseTo(1100, 1);
    expect(res.thermal.uwWPerM2K).toBeGreaterThan(0.5);
    expect(res.thermal.uwWPerM2K).toBeLessThan(2.5);
  });

  it('pro šikmý lichoběžník spočítá šikmý horní prut Pythagorovou větou, pokosy i plochu skla', () => {
    const w = 1400;
    const hRight = 1500;
    const hLeft = 950;
    const res = solveCortizoTrigonometry({
      systemId: 'COR-70-IND',
      shapeKind: 'trapezoid_slope',
      openingKind: 'turn_tilt',
      widthMm: w,
      heightMm: hRight,
      leftHeightMm: hLeft,
      glassThicknessMm: 44,
    });

    expect(res.rightCornerCount).toBe(2);
    expect(res.nonRightCornerCount).toBe(2);
    const expectedSlopeLen = Math.hypot(w, hRight - hLeft);
    const topSlope = res.framePieces[2]!;
    expect(topSlope.outerLengthMm).toBeCloseTo(expectedSlopeLen, 1);
    expect(topSlope.isNonRightAngle).toBe(true);
    expect(res.sashPieces).toHaveLength(4);
    expect(res.glass.areaM2).toBeGreaterThan(0.9);
    expect(res.glass.weightKg).toBeGreaterThan(20);
  });

  it('pro štítové okno (gable) generuje 5 prutů rámu a detekuje přesažení tloušťky skla i limitu úhlu pily', () => {
    const okGable = solveCortizoTrigonometry({
      systemId: 'COR-70-IND',
      shapeKind: 'gable',
      openingKind: 'fixed',
      widthMm: 1800,
      heightMm: 1800,
      leftHeightMm: 1100,
      glassThicknessMm: 44,
    });
    expect(okGable.framePieces).toHaveLength(5);
    expect(okGable.isValidForSaw).toBe(true);

    const invalidGlass = solveCortizoTrigonometry({
      systemId: 'COR-70-HO',
      shapeKind: 'rectangle',
      openingKind: 'fixed',
      widthMm: 1000,
      heightMm: 1200,
      glassThicknessMm: 54, // COR-70-HO max je 40 mm
    });
    expect(invalidGlass.isValidForSaw).toBe(false);
    expect(invalidGlass.issues.some((i) => i.code === 'E_GLASS_THICKNESS_RANGE')).toBe(true);

    const steepSawFail = solveCortizoTrigonometry({
      systemId: 'COR-70-IND',
      shapeKind: 'trapezoid_slope',
      openingKind: 'fixed',
      widthMm: 450,
      heightMm: 1800,
      leftHeightMm: 300,
      glassThicknessMm: 44,
    });
    expect(steepSawFail.issues.some((i) => i.code === 'E_SAW_ANGLE_LIMIT')).toBe(true);
  });
});

describe('Rozšíření: Fasádní rastr, více těl dveří/posuvu a Excel CSV databáze', () => {
  it('počítá výplňová pole, sklon krokví a validuje střešní limity COR TP 52 vs okenní systém', () => {
    const tp52Facade = solveCortizoFacadeGrid({
      systemId: 'COR-TP-52',
      totalWidthMm: 3600,
      totalHeightMm: 2400,
      columns: 3,
      rows: 2,
      roofPitchDeg: 15,
      mullionWidthMm: 52,
      transomWidthMm: 52,
      glassThicknessMm: 44,
    });

    expect(tp52Facade.fields).toHaveLength(6);
    expect(tp52Facade.rafterSlopeFactor).toBeGreaterThan(1.03);
    expect(tp52Facade.teeJointCount).toBeGreaterThan(0);
    expect(tp52Facade.crossGasketPatchCount).toBe(2);
    expect(tp52Facade.roofValidationIssues).toHaveLength(0);

    const invalidRoofSystem = solveCortizoFacadeGrid({
      systemId: 'COR-70-IND',
      totalWidthMm: 3600,
      totalHeightMm: 2400,
      columns: 3,
      rows: 2,
      roofPitchDeg: 15,
      mullionWidthMm: 50,
      transomWidthMm: 50,
      glassThicknessMm: 44,
    });
    expect(invalidRoofSystem.roofValidationIssues.length).toBeGreaterThan(0);
  });

  it('generuje více těl pro 2-kolejnicový posuv COR 4200 a dynamicky umísťuje panty/zámek dveří Millennium Plus', () => {
    const sliding = solveCortizoMultiBodyDoorOrSliding({
      systemId: 'COR-4200',
      config: 'sliding_2_track',
      widthMm: 3200,
      heightMm: 2300,
      glassThicknessMm: 24,
    });
    expect(sliding.bodies).toHaveLength(3); // 1 kolejnicový rám + 2 křídla
    expect(sliding.carriageCount).toBe(4);

    const doubleDoor = solveCortizoMultiBodyDoorOrSliding({
      systemId: 'MILLENNIUM-PLUS-70',
      config: 'double_door',
      widthMm: 1800,
      heightMm: 2200,
      glassThicknessMm: 36,
      handleHeightFromBottomMm: 1050,
    });
    expect(doubleDoor.bodies.some((b) => b.role === 'threshold')).toBe(true);
    expect(doubleDoor.hingeCount).toBeGreaterThanOrEqual(6);
    expect(doubleDoor.hardwarePlacements.some((h) => h.id === 'door_flush_bolt')).toBe(true);
  });

  it('parsuje Excel CSV databázi dílů (profil;rohovník;těsnění)', () => {
    const parsed = parseCortizoPartsCsvDatabase(
      [
        'profil;rohovnik;tesneni;poznamka',
        '4300;439001-ROHOVNIK-RAM;261115-EPDM-VNEJSI;Rám COR 70',
        '4320;439002-ROHOVNIK-KRIDLO;261124-EPDM-KLIN;Křídlo COR 70',
      ].join('\n'),
    );
    expect(parsed).toHaveLength(2);
    expect(parsed[0]!.profileCode).toBe('4300');
    expect(parsed[1]!.cleatCode).toBe('439002-ROHOVNIK-KRIDLO');
  });
});

describe('Modul 3: Automatický kusovník BOM podle obvodu/kategorie, CSV a Fusion 360 Python API', () => {
  it('přiřadí kloubové rohovníky u šikminy, těsnění s rezervou, kování, spotřební materiál a Fusion skript', () => {
    const calc = solveCortizoTrigonometry({
      systemId: 'COR-70-IND',
      shapeKind: 'trapezoid_slope',
      openingKind: 'turn_tilt',
      widthMm: 1400,
      heightMm: 1500,
      leftHeightMm: 950,
      glassThicknessMm: 44,
      wallThicknessMm: 2.2,
    });

    const bom = buildCortizoAutoBom(calc);
    expect(bom.barPlan6000.bars.length).toBeGreaterThan(0);
    expect(bom.lines.some((l) => l.id === 'cleat_frame_slope')).toBe(true);
    expect(bom.lines.some((l) => l.category === 'kovani' && l.code.includes('PREVODOVKA'))).toBe(true);
    expect(bom.lines.some((l) => l.id === 'cons_glue' && l.quantity > 0)).toBe(true);
    expect(bom.gasketMetersTotal).toBeGreaterThan(5);

    const csv = exportCortizoBomToCsv(calc, bom);
    expect(csv).toContain('Kategorie;Kód;Název položky');
    expect(csv).toContain('Kloubový / stavitelný rohovník');

    const py = generateFusion360CortizoScript(calc, bom);
    expect(py).toContain('adsk.core.Application.get()');
    expect(py).toContain('class FrameProfileGeometry:');
    expect(py).toContain('class ThermalBreakInsertSpec:');
    expect(py).toContain('def compute_chamber_and_ptm_offset');
    expect(py).toContain('extrudes.addSimple(');
    expect(py).toContain('apply_corner_miter_boolean_cut(');

    const bom6500 = buildCortizoAutoBom(calc, { stockBarLengthMm: 6500 });
    expect(bom6500.barPlan6000.params.barLengthMm).toBe(6500);
    expect(bom6500.barPlan6000.conservationErrorMm).toBeLessThan(0.01);
  });

  it('generateBomFromPerimeterAndCategory počítá rohovníky, těsnění i kování pro dveře, posuv a COR TP 52', () => {
    const doorBom = generateBomFromPerimeterAndCategory({
      systemId: 'MILLENNIUM-PLUS-70',
      framePerimeterMm: 6200,
      sashPerimeterMm: 5900,
      glassPerimeterMm: 5200,
      rightCornerCount: 4,
      nonRightCornerCount: 0,
      hasActiveSash: true,
      isNonRectangular: false,
      sashEstimatedWeightKg: 120,
    });
    expect(doorBom.some((l) => l.id === 'hw_door_hinges' && l.quantity === 4)).toBe(true);
    expect(doorBom.some((l) => l.id === 'hw_door_threshold')).toBe(true);

    const slidingBom = generateBomFromPerimeterAndCategory({
      systemId: 'COR-2200',
      framePerimeterMm: 8400,
      sashPerimeterMm: 7800,
      glassPerimeterMm: 7100,
      rightCornerCount: 4,
      nonRightCornerCount: 0,
      hasActiveSash: true,
      isNonRectangular: false,
      leafCount: 2,
    });
    expect(slidingBom.some((l) => l.id === 'hw_carriages' && l.quantity === 4)).toBe(true);

    const facadeBom = generateBomFromPerimeterAndCategory({
      systemId: 'COR-TP-52',
      framePerimeterMm: 9600,
      sashPerimeterMm: 0,
      glassPerimeterMm: 8800,
      rightCornerCount: 4,
      nonRightCornerCount: 2,
      hasActiveSash: false,
      isNonRectangular: true,
    });
    expect(facadeBom.some((l) => l.id === 'cleat_facade_tee')).toBe(true);
    expect(facadeBom.some((l) => l.id === 'hw_roof_retainers')).toBe(true);

    for (const id of ['COR-TP-52', 'MILLENNIUM-PLUS-70', 'COR-4600', 'COR-VISION', 'COR-2200'] as const) {
      const raw = queryCortizoExtractorStrictJson(id);
      const parsed = parseAndExtractCortizoParams(raw);
      expect(parsed.ok).toBe(true);
    }
  });
});
