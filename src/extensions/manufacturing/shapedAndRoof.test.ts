import { describe, expect, it } from 'vitest';
import { buildShapedFrameGeometry } from './shapedFrameGeometry';
import {
  ROOF_STRUCTURAL_DISCLAIMER_CS,
  buildRoofGlazingGeometry,
} from './roofGlazingGeometry';
import { buildCornerCouplingGeometry } from './cornerCouplingGeometry';
import {
  buildExtendedManufacturingPackage,
  exportSawPlanWithGate,
} from './newFamilyOutputs';
import {
  cuttingListFromCornerCoupling,
  cuttingListFromRoofRafters,
  cuttingListFromShapedArch,
  cuttingListFromShapedPolygon,
  exportShapedCuttingListToCsv,
} from '../cam/shapedCuttingList';

describe('manufacturing/shaped, roof, corner a řezné listy', () => {
  it('vytvoří lichoběžník a hlásí missing_catalog_data při null viditelné šířce', () => {
    const geoNoWidth = buildShapedFrameGeometry({
      shape: 'trapezoid',
      widthMm: 1400,
      heightMm: 1200,
      leftHeightMm: 800,
      profileVisibleWidthMm: null,
      minBendRadiusMm: null,
    });
    expect(geoNoWidth.status).toBe('missing_catalog_data');
    expect(geoNoWidth.innerSvgPath).toBeNull();
    expect(geoNoWidth.segments.length).toBe(4);

    const geoWithWidth = buildShapedFrameGeometry({
      shape: 'trapezoid',
      widthMm: 1400,
      heightMm: 1200,
      leftHeightMm: 800,
      profileVisibleWidthMm: 60,
      minBendRadiusMm: null,
    });
    expect(geoWithWidth.status).toBe('ok');
    expect(geoWithWidth.innerSvgPath).not.toBeNull();

    const list = cuttingListFromShapedPolygon(geoWithWidth, { profileCode: null });
    expect(list.rows.length).toBe(4);
    expect(list.hasApproximateOrMissing).toBe(true);
    const csv = exportShapedCuttingListToCsv(list);
    expect(csv).toContain('DOPLNIT_Z_KATALOGU');
  });

  it('hlásí W_BEND_RADIUS_UNKNOWN u oblouku bez katalogového poloměru a E_BEND_RADIUS_EXCEEDED při překročení', () => {
    const archUnknown = buildShapedFrameGeometry({
      shape: 'semicircle',
      widthMm: 1000,
      heightMm: 500,
      profileVisibleWidthMm: 50,
      minBendRadiusMm: null,
    });
    expect(archUnknown.warnings.some((w) => w.code === 'W_BEND_RADIUS_UNKNOWN')).toBe(true);

    const archExceeded = buildShapedFrameGeometry({
      shape: 'circle',
      widthMm: 600,
      heightMm: 600,
      profileVisibleWidthMm: 50,
      minBendRadiusMm: 500,
    });
    expect(archExceeded.warnings.some((w) => w.code === 'E_BEND_RADIUS_EXCEEDED')).toBe(true);

    const archList = cuttingListFromShapedArch(archUnknown, { profileCode: 'TEST-01' });
    expect(archList.rows.some((r) => r.requiresBending)).toBe(true);
  });

  it('počítá pultovou i sedlovou střechu bez statiky a vyžaduje katalogové údaje', () => {
    const mono = buildRoofGlazingGeometry({
      roofType: 'mono_pitch',
      spanMm: 3000,
      eaveLengthMm: 4000,
      pitchDeg: 15,
      rafterCount: 5,
      ridgeWidthMm: null,
      rafterWidthMm: null,
    });
    expect(mono.status).toBe('missing_catalog_data');
    expect(mono.structuralDisclaimerCs).toBe(ROOF_STRUCTURAL_DISCLAIMER_CS);
    expect(mono.bays.length).toBe(4);
    expect(mono.bays[0]?.clearWidthMm).toBeNull();

    const gable = buildRoofGlazingGeometry({
      roofType: 'gable_roof',
      spanMm: 4000,
      eaveLengthMm: 5000,
      pitchDeg: 20,
      rafterCount: 4,
      ridgeWidthMm: 80,
      rafterWidthMm: 60,
    });
    expect(gable.status).toBe('ok');
    expect(gable.totalRafterCount).toBe(8);
    expect(gable.bays.length).toBe(6);
    expect(gable.bays[0]?.clearWidthMm).toBeGreaterThan(0);

    const roofList = cuttingListFromRoofRafters(gable, {
      rafterCode: 'R-TEST',
      ridgeCode: null,
      eaveCode: 'E-TEST',
    });
    expect(roofList.hasApproximateOrMissing).toBe(true);
  });

  it('řeší direct_mitre a corner_post s missing_catalog_data při null hodnotách', () => {
    const postMissing = buildCornerCouplingGeometry({
      mode: 'corner_post',
      wallAngleDeg: 90,
      frameALengthMm: 1500,
      frameBLengthMm: 1200,
      unitWidthsMm: [1000, 1000],
      cornerPostOffsetMm: null,
      couplerGapMm: null,
    });
    expect(postMissing.status).toBe('missing_catalog_data');
    expect(postMissing.couplerCount).toBe(1);
    expect(postMissing.totalRowWidthMm).toBeNull();

    const directOk = buildCornerCouplingGeometry({
      mode: 'direct_mitre',
      wallAngleDeg: 120,
      frameALengthMm: 1500,
      frameBLengthMm: 1200,
      unitWidthsMm: [1000, 1000],
      cornerPostOffsetMm: null,
      couplerGapMm: 10,
    });
    expect(directOk.status).toBe('ok');
    expect(directOk.mitreAngleDeg).toBe(60);
    expect(directOk.totalRowWidthMm).toBe(2010);

    const list = cuttingListFromCornerCoupling(directOk, {
      frameCode: 'F-TEST',
      couplerCode: 'C-TEST',
    });
    expect(list.rows.length).toBeGreaterThanOrEqual(2);
  });

  it('blokuje export do pily bez potvrzení při approximate nebo chybějícím kódu profilu', () => {
    const pkg = buildExtendedManufacturingPackage({
      familyId: 'window_shaped',
      orderRef: 'ORD-TEST-1',
      pieces: [
        {
          id: 'p1',
          role: 'frame',
          labelCs: 'Prut 1',
          profileCode: null,
          quantity: 2,
          lengthMm: 1200,
          startCutAngleDeg: 45,
          endCutAngleDeg: 45,
          approximate: true,
        },
      ],
    });
    expect(pkg.sawExportBlocked).toBe(true);
    expect(pkg.barPlan6000.bars.length).toBe(1);
    expect(pkg.labels.length).toBe(2);

    const blocked = exportSawPlanWithGate(pkg);
    expect(blocked.ok).toBe(false);

    const allowed = exportSawPlanWithGate(pkg, { confirmedApproximateOverride: true });
    expect(allowed.ok).toBe(true);
    if (allowed.ok) {
      expect(allowed.exportedWithOverride).toBe(true);
      expect(allowed.csv).toContain('ANO_POTVRZENO_UZIVATELEM');
    }
  });
});
