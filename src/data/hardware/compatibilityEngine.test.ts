import { describe, expect, it } from 'vitest';
import {
  DEFAULT_HARDWARE_CATALOG,
  buildHardwarePrepReport,
  evaluateHardwareCompatibility,
  exportHardwarePrepToCsv,
  resolveFamilyIdFromSystemCode,
} from './browser';
import {
  deserializeHardwareState,
  serializeHardwareState,
} from '../../app/stores/hardwareStore';

describe('hardware/compatibilityEngine (bez vymyšlených údajů)', () => {
  it('vrací stav unknown při chybějící drážce profilu nebo kování', () => {
    const tilt = DEFAULT_HARDWARE_CATALOG.find((h) => h.id === 'hw_tilt_turn_std');
    expect(tilt).toBeDefined();
    if (!tilt) return;

    // Ověříme, že výchozí katalog neobsahuje vymyšlené drážky ani obj. kódy
    expect(tilt.compatibleGrooves).toBeNull();
    expect(tilt.partNumber).toBeNull();

    const res = evaluateHardwareCompatibility(tilt, {
      systemCode: 'COR 70',
      familyId: resolveFamilyIdFromSystemCode('COR 70'),
      sashWidthMm: 1000,
      sashHeightMm: 1400,
      sashWeightKg: 90,
      profileDepthMm: 70,
      grooveType: null,
    });
    expect(res.status).toBe('unknown');
    expect(res.missingFields.length).toBeGreaterThan(0);
  });

  it('detekuje přetížení hmotností a nekompatibilní rodinu', () => {
    const tilt = DEFAULT_HARDWARE_CATALOG.find((h) => h.id === 'hw_tilt_turn_std');
    expect(tilt).toBeDefined();
    if (!tilt) return;

    const fail = evaluateHardwareCompatibility(tilt, {
      systemCode: 'COR 4200',
      familyId: 'sliding',
      sashWidthMm: 1000,
      sashHeightMm: 1400,
      sashWeightKg: 155,
      profileDepthMm: 70,
      grooveType: 'sliding_u_track',
    });
    expect(fail.status).toBe('incompatible');
    expect(fail.failureReasons.length).toBeGreaterThanOrEqual(2);
  });

  it('generuje hardware_prep a varuje při pozici operace mimo křídlo', () => {
    const report = buildHardwarePrepReport(
      DEFAULT_HARDWARE_CATALOG,
      {
        systemCode: 'COR 70',
        familyId: 'window_turn_tilt',
        sashWidthMm: 800,
        sashHeightMm: 900, // klika je v 1050 mm -> mimo křídlo!
        sashWeightKg: 60,
        profileDepthMm: 30, // menší než vrtání 45 mm!
        grooveType: null,
      },
      ['hw_tilt_turn_std'],
    );
    expect(report.machiningSteps.length).toBeGreaterThan(0);
    expect(report.blockingWarningsCs.length).toBeGreaterThan(0);
    const csv = exportHardwarePrepToCsv(report);
    expect(csv).toContain('hw_tilt_turn_std');
  });

  it('serializuje a deserializuje hardwareStore bez výchozích vymyšlených drážek', () => {
    const raw = serializeHardwareState({
      schemaVersion: 1,
      customItems: [],
      selectedHardwareIds: ['hw_tilt_turn_std'],
      grooveBySystem: {},
    });
    const parsed = deserializeHardwareState(raw);
    expect(parsed.grooveBySystem).toEqual({});
    expect(parsed.selectedHardwareIds).toEqual(['hw_tilt_turn_std']);
  });
});
