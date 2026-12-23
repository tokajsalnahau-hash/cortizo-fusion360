import { describe, expect, it } from 'vitest';
import type { WinterGardenParams } from './render/FusionSceneManager';
import {
  buildManufacturingReleasePackage,
  calculateFemSnowLoadDeflection,
} from './app/cortizoDagProductionBridge';
import {
  computeGlazierGlassOrder,
  optimize6500MmBarNesting,
  STANDARD_STOCK_BAR_MM,
} from './app/cortizoBarNestingEngine';
import {
  findDistrictByQueryOrPsc,
  recommendOptimalStructureForDistrict,
} from './app/czechSnowDistricts';
import {
  calculateCommercialQuoteBreakdown,
} from './app/ui/CommercialQuoteModal';
import {
  DEFAULT_COMPANY_PRICING,
  SCHEMA_LIMITS,
} from './app/firebase/schemaConstraints';
import { sanitizeCompanyPricingConfig } from './app/firebase/projectStore';

const BASE_PARAMS: WinterGardenParams = {
  widthMm: 4500,
  depthMm: 3200,
  frontHeightMm: 2400,
  ridgeHeightMm: 3150,
  rafterCount: 8,
  frontSliderSashes: 3,
  finish: 'ral-7016',
  glassType: 'triple-vsg',
  showDimensions: true,
  snowZone: 'III',
};

describe('Cortizo 1D 6500 mm Bar Nesting & Glazier Schedule', () => {
  it('optimizes cutting list into 6500 mm stock bars with valid utilization & zero overflow', () => {
    const mrp = buildManufacturingReleasePackage(BASE_PARAMS);
    const plan = optimize6500MmBarNesting(mrp.cuttingList, 4, 100);

    expect(plan.stockLengthMm).toBe(STANDARD_STOCK_BAR_MM);
    expect(plan.totalBars6500Mm).toBeGreaterThan(0);
    expect(plan.overallUtilizationPct).toBeGreaterThan(0);
    expect(plan.overallUtilizationPct).toBeLessThanOrEqual(100);

    for (const bar of plan.bars) {
      expect(bar.usedMm).toBeLessThanOrEqual(STANDARD_STOCK_BAR_MM - bar.trimMm);
      expect(bar.usedMm + bar.wasteMm).toBe(STANDARD_STOCK_BAR_MM);
      expect(bar.cuts.length).toBeGreaterThan(0);
    }
  });

  it('computes glazier pane schedules for rectangle, l-shape, and angled footprints', () => {
    const rectGlass = computeGlazierGlassOrder(BASE_PARAMS);
    expect(rectGlass.panes.some((p) => p.code === 'GL-ROOF-MAIN')).toBe(true);
    expect(rectGlass.totalPanesCount).toBeGreaterThan(5);

    const lShapeGlass = computeGlazierGlassOrder({
      ...BASE_PARAMS,
      footprintShape: 'l-shape',
      wingWidthMm: 2400,
      wingDepthMm: 2000,
    });
    expect(lShapeGlass.panes.some((p) => p.code === 'GL-ROOF-LWING')).toBe(true);
    expect(lShapeGlass.totalAreaM2).toBeGreaterThan(rectGlass.totalAreaM2);

    const angledGlass = computeGlazierGlassOrder({
      ...BASE_PARAMS,
      footprintShape: 'angled',
      chamferWidthMm: 1100,
      chamferDepthMm: 1100,
    });
    expect(angledGlass.panes.some((p) => p.code === 'GL-COR70-CHAMFER')).toBe(true);
  });
});

describe('Czech District / PSC Snow Lookup & Static Advisor', () => {
  it('resolves Czech districts by name or postal code (PSC)', () => {
    const pec = findDistrictByQueryOrPsc('54221');
    expect(pec).not.toBeNull();
    expect(pec?.snowZone).toBe('VIII');

    const praha = findDistrictByQueryOrPsc('Praha');
    expect(praha?.snowZone).toBe('I');

    const harrachov = findDistrictByQueryOrPsc('51246');
    expect(harrachov?.snowZone).toBe('VII');
  });

  it('recommends a safe rafter/pitch/glass configuration even in Zone VIII extreme snow', () => {
    const rec = recommendOptimalStructureForDistrict('54221', {
      ...BASE_PARAMS,
      depthMm: 3600,
      rafterCount: 4,
    });

    expect(rec).not.toBeNull();
    expect(rec?.district.snowZone).toBe('VIII');
    expect(rec?.recommendedGlassType).toBe('triple-vsg');
    expect(rec?.isSafe).toBe(true);
    expect(rec?.recommendedRafterCount).toBeGreaterThanOrEqual(4);

    const postFem = calculateFemSnowLoadDeflection({
      ...BASE_PARAMS,
      depthMm: 3600,
      snowZone: rec!.district.snowZone,
      glassType: rec!.recommendedGlassType,
      rafterCount: rec!.recommendedRafterCount,
    });
    expect(postFem.isSafe).toBe(true);
    expect(postFem.maxDeflectionMm).toBeLessThanOrEqual(postFem.allowableDeflectionLimitMm);
  });
});

describe('Cloud Company Pricing Overrides & Clamping', () => {
  it('applies custom CompanyPricingConfig rates to commercial quote breakdown', () => {
    const baseQuote = calculateCommercialQuoteBreakdown(BASE_PARAMS, 20, 21, 'CZK', DEFAULT_COMPANY_PRICING);
    const higherAluQuote = calculateCommercialQuoteBreakdown(BASE_PARAMS, 20, 21, 'CZK', {
      ...DEFAULT_COMPANY_PRICING,
      aluminumRateCzkPerKg: 590,
      installRateCzkPerM2: 4900,
    });

    expect(higherAluQuote.aluminumCostCzk).toBeGreaterThan(baseQuote.aluminumCostCzk);
    expect(higherAluQuote.fabricationAndInstallCostCzk).toBeGreaterThan(baseQuote.fabricationAndInstallCostCzk);
    expect(higherAluQuote.totalInclVatCzk).toBeGreaterThan(baseQuote.totalInclVatCzk);
  });

  it('clamps invalid company pricing inputs within firestore.rules SCHEMA_LIMITS bounds', () => {
    const sanitized = sanitizeCompanyPricingConfig({
      aluminumRateCzkPerKg: 99999,
      roofGlassTripleRateCzkPerM2: 10,
      installRateCzkPerM2: -50,
    });

    expect(sanitized.aluminumRateCzkPerKg).toBe(SCHEMA_LIMITS.PRICING_ALU_MAX);
    expect(sanitized.roofGlassTripleRateCzkPerM2).toBe(SCHEMA_LIMITS.PRICING_GLASS_MIN);
    expect(sanitized.installRateCzkPerM2).toBe(SCHEMA_LIMITS.PRICING_INSTALL_M2_MIN);
  });
});
