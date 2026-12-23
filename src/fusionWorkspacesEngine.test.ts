import { describe, expect, it } from 'vitest';
import type { WinterGardenParams } from './render/FusionSceneManager';
import {
  buildPcbSmartControllerSpec,
  generateGenerativeDesignOutcomes,
  runMultiPhysicsSimulation,
  type FusionSimulationStudyType,
} from './app/fusionWorkspacesEngine';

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
  districtCode: 'Jihlava',
};

describe('Fusion 360 7-Environment Engineering Engine', () => {
  it('runs all 7 multi-physics simulation studies cleanly', () => {
    const studies: readonly FusionSimulationStudyType[] = [
      'static-stress',
      'modal',
      'thermal',
      'buckling',
      'nonlinear',
      'shape-opt',
      'injection-molding',
    ];

    for (const study of studies) {
      const res = runMultiPhysicsSimulation(study, BASE_PARAMS, 'aw-6060');
      expect(res.studyType).toBe(study);
      expect(res.studyNameCs.length).toBeGreaterThan(5);
      expect(res.nodesCount).toBeGreaterThan(0);
      expect(res.elementsCount).toBeGreaterThan(res.nodesCount);
      expect(res.safetyFactor).toBeGreaterThan(0);
      expect(res.insightsCs.length).toBeGreaterThanOrEqual(2);
      expect(['stress', 'thermal', 'modal']).toContain(res.heatmapMode);
    }
  });

  it('increases structural stiffness when steel S355 reinforcement is chosen', () => {
    const al = runMultiPhysicsSimulation('static-stress', BASE_PARAMS, 'aw-6060');
    const steel = runMultiPhysicsSimulation('static-stress', BASE_PARAMS, 's355');
    expect(steel.safetyFactor).toBeGreaterThan(al.safetyFactor);
  });

  it('generates and sorts Generative Design Pareto outcomes by optimization priority', () => {
    const byWeight = generateGenerativeDesignOutcomes(BASE_PARAMS, {
      mfgMethod: '5-axis-milling',
      preserveMounts: true,
      optimizeFor: 'weight',
    });
    expect(byWeight).toHaveLength(4);
    expect(byWeight[0]!.weightKg).toBeLessThanOrEqual(byWeight[1]!.weightKg);
    expect(byWeight[1]!.weightKg).toBeLessThanOrEqual(byWeight[2]!.weightKg);

    const byStiffness = generateGenerativeDesignOutcomes(BASE_PARAMS, {
      mfgMethod: 'extrusion-cnc',
      preserveMounts: true,
      optimizeFor: 'stiffness',
    });
    expect(byStiffness[0]!.safetyFactor).toBeGreaterThanOrEqual(byStiffness[1]!.safetyFactor);

    const byCost = generateGenerativeDesignOutcomes(BASE_PARAMS, {
      mfgMethod: 'additive-hybrid',
      preserveMounts: false,
      optimizeFor: 'cost',
    });
    expect(byCost[0]!.estimatedCostCzk).toBeLessThanOrEqual(byCost[1]!.estimatedCostCzk);
  });

  it('scales PCB LED controller power and SPICE transient decay correctly', () => {
    const smallSpec = buildPcbSmartControllerSpec({ ...BASE_PARAMS, rafterCount: 6 });
    const largeSpec = buildPcbSmartControllerSpec({ ...BASE_PARAMS, rafterCount: 12 });

    expect(largeSpec.ledTotalWatts).toBeGreaterThan(smallSpec.ledTotalWatts);
    expect(largeSpec.psuCapacityWatts).toBeGreaterThanOrEqual(smallSpec.psuCapacityWatts);
    expect(largeSpec.drcPassed).toBe(true);
    expect(largeSpec.nets.length).toBeGreaterThanOrEqual(4);
    expect(largeSpec.spiceSamples.length).toBe(12);
    expect(largeSpec.spiceSamples[0]!.iTotalA).toBeGreaterThan(
      largeSpec.spiceSamples[largeSpec.spiceSamples.length - 1]!.iTotalA,
    );
  });
});
