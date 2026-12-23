import { describe, expect, it } from 'vitest';
import type { WinterGardenParams } from '../src/render/FusionSceneManager';
import {
  buildManufacturingReleasePackage,
  computeFootprintGeometryMetrics,
  validateCamAndMrpIntegrity,
} from '../src/app/cortizoDagProductionBridge';
import {
  computeSourceModelVersionStamp,
  generateCortizo2dDxf,
  generateFusion360CortizoPythonScript,
} from '../src/app/fusion360CortizoPythonGenerator';
import { calculateCommercialQuoteBreakdown } from '../src/app/ui/CommercialQuoteModal';

const BASE_PARAMS: WinterGardenParams = {
  widthMm: 4200,
  depthMm: 3000,
  frontHeightMm: 2400,
  ridgeHeightMm: 3100,
  rafterCount: 8,
  frontSliderSashes: 2,
  finish: 'ral-7016',
  glassType: 'triple-vsg',
  showDimensions: true,
  snowZone: 'III',
};

describe('Atypical Footprints (L-Shape & Angled) + Commercial Quote', () => {
  it('computes accurate L-shape area, wing rafters, and BOM items', () => {
    const lParams: WinterGardenParams = {
      ...BASE_PARAMS,
      footprintShape: 'l-shape',
      wingWidthMm: 2200,
      wingDepthMm: 1800,
    };

    const metrics = computeFootprintGeometryMetrics(lParams);
    // 4.2 * 3.0 + 2.2 * 1.8 = 12.6 + 3.96 = 16.56 m2
    expect(metrics.areaM2).toBeCloseTo(16.56, 2);
    expect(metrics.wingRafterCount).toBeGreaterThanOrEqual(2);

    const gate = validateCamAndMrpIntegrity(lParams);
    expect(gate.approved).toBe(true);
    expect(gate.warnings_cs.some((w) => w.includes('L-tvar aktivní'))).toBe(true);

    const mrp = buildManufacturingReleasePackage(lParams);
    expect(mrp.bomSummary.footprintAreaM2).toBeCloseTo(16.56, 2);
    expect(mrp.cuttingList.some((c) => c.id.startsWith('cut-wing-rafter'))).toBe(true);
    expect(mrp.svgDrawingSheet).toContain('L-SHAPE');
  });

  it('rejects invalid L-shape where wingDepthMm exceeds depthMm', () => {
    const invalidL: WinterGardenParams = {
      ...BASE_PARAMS,
      footprintShape: 'l-shape',
      wingWidthMm: 2200,
      wingDepthMm: 4500,
    };

    const gate = validateCamAndMrpIntegrity(invalidL);
    expect(gate.approved).toBe(false);
    expect(gate.checks.dimensionalLimitsValid).toBe(false);
    expect(gate.blockers_cs.some((b) => b.includes('L-TVAR'))).toBe(true);
  });

  it('computes angled chamfer area, miter cuts, DXF & Python footprint config', () => {
    const angledParams: WinterGardenParams = {
      ...BASE_PARAMS,
      footprintShape: 'angled',
      chamferWidthMm: 1000,
      chamferDepthMm: 1000,
    };

    const metrics = computeFootprintGeometryMetrics(angledParams);
    // 12.6 - 0.5*(1*1) = 12.1 m2
    expect(metrics.areaM2).toBeCloseTo(12.1, 2);

    const mrp = buildManufacturingReleasePackage(angledParams);
    expect(mrp.cuttingList.some((c) => c.id === 'cut-chamfer-sill')).toBe(true);
    expect(mrp.cuttingList.some((c) => c.id === 'cut-chamfer-gutter')).toBe(true);

    const dxf = generateCortizo2dDxf(angledParams);
    expect(dxf).toContain('FRAME_COR70');
    expect(dxf).toContain('EOF');

    const py = generateFusion360CortizoPythonScript(angledParams, 'COR 70');
    expect(py).toContain('"footprint_shape": "angled"');
    expect(py).toContain('POST_CHAMFER_L');

    const rectStamp = computeSourceModelVersionStamp(BASE_PARAMS, 'COR 70');
    const angledStamp = computeSourceModelVersionStamp(angledParams, 'COR 70');
    expect(angledStamp.sourceChecksum).not.toBe(rectStamp.sourceChecksum);
  });

  it('calculates consistent B2B commercial quote with margin and VAT', () => {
    const breakdown = calculateCommercialQuoteBreakdown(BASE_PARAMS, 25, 21, 'CZK');
    expect(breakdown.baseCostCzk).toBeGreaterThan(100000);
    expect(breakdown.marginCzk).toBe(Math.round(breakdown.baseCostCzk * 0.25));
    expect(breakdown.subtotalExclVatCzk).toBe(breakdown.baseCostCzk + breakdown.marginCzk);
    expect(breakdown.vatCzk).toBe(Math.round(breakdown.subtotalExclVatCzk * 0.21));
    expect(breakdown.totalInclVatCzk).toBe(breakdown.subtotalExclVatCzk + breakdown.vatCzk);
  });
});
