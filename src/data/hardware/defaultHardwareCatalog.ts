import type { HardwareCatalogEntry } from './compatibilityEngine';

/**
 * Výchozí prohlížečový katalog kování zrcadlící VÝHRADNĚ soubory `hardware/*.yaml`.
 * Chybějící katalogové údaje (drážka, obj. kód, rozměrové limity, min. hloubka profilu)
 * jsou striktně `null` — nikdy se nedohadují.
 */
export const DEFAULT_HARDWARE_CATALOG: readonly HardwareCatalogEntry[] = [
  {
    schemaVersion: 1,
    id: 'hw_tilt_turn_std',
    name_cs: 'Standardní okenní kování výklopně-otvíravé',
    name_en: 'Standard tilt-turn window gear',
    kind: 'tilt_turn_gear',
    compatibleFamilies: ['window_turn_tilt', 'balcony_door'],
    compatibleGrooves: null,
    weightLimit_kg: 130,
    sashWidthMin_mm: null,
    sashWidthMax_mm: null,
    sashHeightMin_mm: null,
    sashHeightMax_mm: null,
    minProfileDepth_mm: null,
    manufacturer: null,
    partNumber: null,
    dimensions_mm: {
      width: 18,
      depth: 38,
      length: 1200,
    },
    machiningOps: [
      {
        operation: 'drill_handle_hole',
        diameter_mm: 12,
        depth_mm: 45,
        position_from_bottom_mm: 1050,
      },
      {
        operation: 'milling_gear_housing',
        width_mm: 18,
        length_mm: 220,
        depth_mm: 8,
      },
    ],
    source: {
      document: 'Cortizo Hardware Catalog 2024',
      pages: [14, 15],
      hash: null,
    },
  },
  {
    schemaVersion: 1,
    id: 'hw_roller_heavy',
    name_cs: 'Těžký pojezdový vozík pro posuvné systémy',
    name_en: 'Heavy roller carriage for sliding systems',
    kind: 'roller_carriage',
    compatibleFamilies: ['sliding', 'lift_slide'],
    compatibleGrooves: null,
    weightLimit_kg: 200,
    sashWidthMin_mm: null,
    sashWidthMax_mm: null,
    sashHeightMin_mm: null,
    sashHeightMax_mm: null,
    minProfileDepth_mm: null,
    manufacturer: null,
    partNumber: null,
    dimensions_mm: {
      width: 28,
      height: 45,
      length: 160,
    },
    machiningOps: [
      {
        operation: 'milling_carriage_pocket',
        width_mm: 28,
        length_mm: 162,
        depth_mm: 35,
      },
    ],
    source: {
      document: 'Cortizo Sliding Hardware Catalog',
      pages: [28],
      hash: null,
    },
  },
  {
    schemaVersion: 1,
    id: 'hw_door_multi_lock',
    name_cs: 'Vícebodový dveřní zámek s bezpečnostními západkami',
    name_en: 'Multi-point door lock with security latches',
    kind: 'door_lock',
    compatibleFamilies: ['door_hinged', 'balcony_door'],
    compatibleGrooves: null,
    weightLimit_kg: 160,
    sashWidthMin_mm: null,
    sashWidthMax_mm: null,
    sashHeightMin_mm: null,
    sashHeightMax_mm: null,
    minProfileDepth_mm: null,
    manufacturer: null,
    partNumber: null,
    dimensions_mm: {
      width: 24,
      depth: 50,
      length: 2200,
    },
    machiningOps: [
      {
        operation: 'milling_lock_faceplate',
        width_mm: 24,
        length_mm: 2200,
        depth_mm: 3.5,
      },
      {
        operation: 'drill_cylinder_hole',
        diameter_mm: 17,
        depth_mm: 50,
        position_from_bottom_mm: 950,
      },
    ],
    source: {
      document: 'Cortizo Door Hardware Catalog',
      pages: [42, 43],
      hash: null,
    },
  },
];
