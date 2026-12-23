import { z } from 'zod';
import { hardwareItemSchema, type HardwareItem, type HardwareKind } from './generatedSchemas';

/**
 * Krok 17b (části b–d) — Čistý browser-safe modul pro párování drážek,
 * hmotnostních/rozměrových limitů bez hádání (`unknown` při chybějícím údaji)
 * a generování výrobního výstupu `hardware_prep`.
 *
 * Bez závislosti na `node:fs` — bezpečné pro použití v prohlížeči i ve Web Workeru.
 */

export const HARDWARE_GROOVE_OPTIONS = [
  { id: 'euro_16_12', labelCs: 'Eurodrážka 16/20 mm (osy 13 mm)' },
  { id: 'euro_groove_20', labelCs: 'Eurodrážka dveřní 20/24 mm' },
  { id: 'cortizo_cor70_cam', labelCs: 'Cortizo Camera Europea (COR 70)' },
  { id: 'sliding_u_track', labelCs: 'Posuvná U-kolejnice (sliding)' },
  { id: 'lift_slide_track', labelCs: 'Zdvižně-posuvná kolejnice (HS portál)' },
  { id: 'unknown', labelCs: 'Neznámá drážka (neověřeno)' },
] as const;

export const HARDWARE_FAMILY_LABELS_CS: Readonly<Record<string, string>> = {
  window_turn_tilt: 'Otevíravé / sklopné okno',
  window_fixed: 'Pevné zasklení',
  balcony_door: 'Balkónové dveře',
  door_hinged: 'Vchodové otočné dveře',
  sliding: 'Posuvný systém',
  lift_slide: 'Zdvižně-posuvný systém (HS)',
  folding: 'Skládací systém',
};

export const HARDWARE_KIND_LABELS_CS: Readonly<Record<HardwareKind, string>> = {
  tilt_turn_gear: 'Okenní převodovka (O/S)',
  hinge: 'Okenní pant',
  handle: 'Okenní klika',
  striker: 'Zamykací protikus',
  roller_carriage: 'Pojezdový vozík',
  sliding_lock: 'Posuvný zámek',
  sliding_handle: 'Posuvné madlo / klika',
  anti_lift_block: 'Pojistka proti vysazení',
  door_lock: 'Dveřní zámek',
  cylinder: 'Cylindrická vložka',
  door_hinge: 'Dveřní pant',
  door_handle: 'Dveřní klika / madlo',
  striker_plate: 'Zámková lišta / plech',
  other: 'Ostatní kování',
};

export const HARDWARE_OPERATION_LABELS_CS: Readonly<Record<string, string>> = {
  drill_handle_hole: 'Vrtání otvoru pro kliku',
  milling_gear_housing: 'Frézování skříňky převodovky',
  milling_carriage_pocket: 'Frézování kapsy pojezdového vozíku',
  milling_lock_faceplate: 'Frézování čelní lišty zámku',
  drill_cylinder_hole: 'Vrtání otvoru pro cylindrickou vložku',
  drill_hinge_anchor: 'Vrtání kotevních otvorů pantu',
  milling_striker_pocket: 'Frézování kapsy protikusu',
  custom_machining: 'Zakázkové obrábění kování',
};

export const hardwareCatalogEntrySchema = hardwareItemSchema.extend({
  /** Podporované typy drážek. Prázdné pole nebo null = údaj chybí (stav `unknown`). */
  compatibleGrooves: z.array(z.string().min(1)).nullable().optional(),
  sashWidthMin_mm: z.number().finite().gt(0).nullable().optional(),
  sashWidthMax_mm: z.number().finite().gt(0).nullable().optional(),
  sashHeightMin_mm: z.number().finite().gt(0).nullable().optional(),
  sashHeightMax_mm: z.number().finite().gt(0).nullable().optional(),
  minProfileDepth_mm: z.number().finite().gt(0).nullable().optional(),
  manufacturer: z.string().min(1).nullable().optional(),
  partNumber: z.string().min(1).nullable().optional(),
  isCustom: z.boolean().optional(),
});

export type HardwareCatalogEntry = z.infer<typeof hardwareCatalogEntrySchema>;

export type CompatibilityStatus = 'compatible' | 'incompatible' | 'unknown';
export type CheckStatus = 'ok' | 'fail' | 'unknown';

export interface HardwareCompatibilityCheck {
  readonly id:
    | 'family'
    | 'groove'
    | 'weight'
    | 'sash_width'
    | 'sash_height'
    | 'profile_depth';
  readonly labelCs: string;
  readonly status: CheckStatus;
  readonly actual: string;
  readonly limit: string;
  readonly messageCs: string;
}

export interface HardwareCompatibilityResult {
  readonly hardwareId: string;
  readonly status: CompatibilityStatus;
  readonly checks: readonly HardwareCompatibilityCheck[];
  readonly missingFields: readonly string[];
  readonly failureReasons: readonly string[];
  readonly weightUtilizationPct: number | null;
}

export interface ProfileHardwareSpec {
  readonly systemCode: string;
  readonly familyId: string | null;
  readonly sashWidthMm: number | null;
  readonly sashHeightMm: number | null;
  readonly sashWeightKg: number | null;
  readonly profileDepthMm: number | null;
  readonly grooveType: string | null;
}

export interface HardwarePrepMachiningStep {
  readonly hardwareId: string;
  readonly hardwareNameCs: string;
  readonly partNumber: string | null;
  readonly operation: string;
  readonly operationLabelCs: string;
  readonly diameterMm: number | null;
  readonly widthMm: number | null;
  readonly lengthMm: number | null;
  readonly depthMm: number;
  readonly positionFromBottomMm: number | null;
  readonly compatibilityStatus: CompatibilityStatus;
  readonly warningsCs: readonly string[];
}

export interface HardwarePrepReport {
  readonly generatedAtIso: string;
  readonly spec: ProfileHardwareSpec;
  readonly selectedHardwareIds: readonly string[];
  readonly compatibleCount: number;
  readonly unknownCount: number;
  readonly incompatibleCount: number;
  readonly machiningSteps: readonly HardwarePrepMachiningStep[];
  readonly blockingWarningsCs: readonly string[];
  readonly hasUnverifiedData: boolean;
}

/**
 * Převádí kód systému Cortizo z UI (např. `"COR 70"`, `"COR Vision"`, `"COR 4200"`)
 * na kanonické ID rodiny systémů z `families/*.yaml`.
 * Při neznámém kódu vrací `null` (nehádá).
 */
export function resolveFamilyIdFromSystemCode(
  systemCode: string | null | undefined,
  sashLayout?: string | null,
): string | null {
  if (!systemCode) return null;
  const normalized = systemCode.trim().toLowerCase().replace(/\s+/g, ' ');

  if (sashLayout === 'fixed') {
    return 'window_fixed';
  }
  if (sashLayout === 'hs-portal' || normalized.includes('4600') || normalized.includes('vision')) {
    return 'lift_slide';
  }
  if (
    sashLayout === 'sliding' ||
    normalized.includes('4200') ||
    normalized.includes('sliding') ||
    normalized.includes('posuv')
  ) {
    return 'sliding';
  }
  if (normalized.includes('door') || normalized.includes('dver') || normalized.includes('dveř')) {
    return 'door_hinged';
  }
  if (
    normalized.includes('cor 70') ||
    normalized.includes('cor70') ||
    normalized.includes('cor 60') ||
    normalized.includes('cor60') ||
    normalized.includes('cor 2000') ||
    normalized.includes('cor2000')
  ) {
    return 'window_turn_tilt';
  }
  return null;
}

/**
 * Odhaduje nominální hloubku profilu v mm podle kódu systému, pokud není zadána přímo.
 * Vrací `null`, pokud kód systému není rozpoznán.
 */
export function resolveNominalProfileDepthMm(systemCode: string | null | undefined): number | null {
  if (!systemCode) return null;
  const normalized = systemCode.trim().toLowerCase();
  if (normalized.includes('cor 70') || normalized.includes('cor70')) return 70;
  if (normalized.includes('cor 60') || normalized.includes('cor60')) return 60;
  if (normalized.includes('cor 2000') || normalized.includes('cor2000')) return 45;
  if (normalized.includes('cor 4200') || normalized.includes('cor4200')) return 72;
  if (normalized.includes('cor 4600') || normalized.includes('cor4600')) return 120;
  if (normalized.includes('vision')) return 125;
  return null;
}

export function getGrooveLabelCs(grooveId: string | null | undefined): string {
  if (!grooveId || grooveId === 'unknown') {
    return 'Neznámá drážka';
  }
  const found = HARDWARE_GROOVE_OPTIONS.find((g) => g.id === grooveId);
  return found ? found.labelCs : grooveId;
}

function fmtMm(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  return `${Math.round(v * 10) / 10} mm`;
}

function fmtKg(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  return `${Math.round(v * 10) / 10} kg`;
}

/**
 * Přísné vyhodnocení kompatibility kování ↔ profil / křídlo bez hádání.
 * Pokud jakýkoli klíčový údaj chybí na straně profilu nebo kování, kontrola
 * vrací stav `unknown` (a celkový výsledek nemůže být `compatible` bez všech
 * klíčových údajů — ledaže není žádný `fail`, pak je celkově `unknown`).
 */
export function evaluateHardwareCompatibility(
  item: HardwareCatalogEntry | HardwareItem,
  spec: ProfileHardwareSpec,
): HardwareCompatibilityResult {
  const entry = item as HardwareCatalogEntry;
  const checks: HardwareCompatibilityCheck[] = [];
  const missingFields: string[] = [];
  const failureReasons: string[] = [];

  // 1. Rodina systému
  if (!spec.familyId) {
    missingFields.push('rodina systému profilu');
    checks.push({
      id: 'family',
      labelCs: 'Rodina systému',
      status: 'unknown',
      actual: 'Neznámá',
      limit: entry.compatibleFamilies.map((f) => HARDWARE_FAMILY_LABELS_CS[f] ?? f).join(', '),
      messageCs: 'Chybí rodina systému profilu — kompatibilitu nelze ověřit.',
    });
  } else if (entry.compatibleFamilies.includes(spec.familyId)) {
    const familyLabel = HARDWARE_FAMILY_LABELS_CS[spec.familyId] ?? spec.familyId;
    checks.push({
      id: 'family',
      labelCs: 'Rodina systému',
      status: 'ok',
      actual: familyLabel,
      limit: entry.compatibleFamilies.map((f) => HARDWARE_FAMILY_LABELS_CS[f] ?? f).join(', '),
      messageCs: `Kování podporuje rodinu "${familyLabel}".`,
    });
  } else {
    const familyLabel = HARDWARE_FAMILY_LABELS_CS[spec.familyId] ?? spec.familyId;
    const msg = `Kování "${entry.id}" nepodporuje rodinu systémů "${familyLabel}".`;
    failureReasons.push(msg);
    checks.push({
      id: 'family',
      labelCs: 'Rodina systému',
      status: 'fail',
      actual: familyLabel,
      limit: entry.compatibleFamilies.map((f) => HARDWARE_FAMILY_LABELS_CS[f] ?? f).join(', '),
      messageCs: msg,
    });
  }

  // 2. Drážka profilu
  const normalizedSpecGroove =
    spec.grooveType && spec.grooveType !== 'unknown' ? spec.grooveType : null;
  const hwGrooves =
    entry.compatibleGrooves && entry.compatibleGrooves.length > 0 ? entry.compatibleGrooves : null;

  if (!normalizedSpecGroove || !hwGrooves) {
    const missingDesc = !normalizedSpecGroove && !hwGrooves
      ? 'drážka profilu i kování'
      : !normalizedSpecGroove
        ? 'drážka profilu'
        : 'podporované drážky kování';
    missingFields.push(missingDesc);
    checks.push({
      id: 'groove',
      labelCs: 'Drážka profilu',
      status: 'unknown',
      actual: normalizedSpecGroove ? getGrooveLabelCs(normalizedSpecGroove) : 'Neznámá',
      limit: hwGrooves ? hwGrooves.map(getGrooveLabelCs).join(', ') : 'Nezadáno v katalogu',
      messageCs: `Chybí údaj: ${missingDesc} — bez ověření v katalogu nelze potvrdit.`,
    });
  } else if (hwGrooves.includes(normalizedSpecGroove)) {
    checks.push({
      id: 'groove',
      labelCs: 'Drážka profilu',
      status: 'ok',
      actual: getGrooveLabelCs(normalizedSpecGroove),
      limit: hwGrooves.map(getGrooveLabelCs).join(', '),
      messageCs: 'Typ drážky profilu odpovídá požadavku kování.',
    });
  } else {
    const msg = `Drážka profilu "${getGrooveLabelCs(normalizedSpecGroove)}" není v seznamu podporovaných drážek kování.`;
    failureReasons.push(msg);
    checks.push({
      id: 'groove',
      labelCs: 'Drážka profilu',
      status: 'fail',
      actual: getGrooveLabelCs(normalizedSpecGroove),
      limit: hwGrooves.map(getGrooveLabelCs).join(', '),
      messageCs: msg,
    });
  }

  // 3. Hmotnost křídla
  let weightUtilizationPct: number | null = null;
  if (spec.sashWeightKg == null || entry.weightLimit_kg == null) {
    const missingDesc =
      spec.sashWeightKg == null && entry.weightLimit_kg == null
        ? 'hmotnost křídla i limit kování'
        : spec.sashWeightKg == null
          ? 'hmotnost křídla'
          : 'nosnost kování';
    missingFields.push(missingDesc);
    checks.push({
      id: 'weight',
      labelCs: 'Hmotnost křídla',
      status: 'unknown',
      actual: fmtKg(spec.sashWeightKg),
      limit: entry.weightLimit_kg != null ? `≤ ${fmtKg(entry.weightLimit_kg)}` : 'Nezadáno',
      messageCs: `Chybí údaj: ${missingDesc}.`,
    });
  } else {
    weightUtilizationPct = Math.round((spec.sashWeightKg / entry.weightLimit_kg) * 1000) / 10;
    if (spec.sashWeightKg <= entry.weightLimit_kg) {
      checks.push({
        id: 'weight',
        labelCs: 'Hmotnost křídla',
        status: 'ok',
        actual: fmtKg(spec.sashWeightKg),
        limit: `≤ ${fmtKg(entry.weightLimit_kg)}`,
        messageCs: `Využití nosnosti kování je ${weightUtilizationPct} %.`,
      });
    } else {
      const msg = `Hmotnost křídla (${fmtKg(spec.sashWeightKg)}) překračuje limit kování (${fmtKg(entry.weightLimit_kg)}).`;
      failureReasons.push(msg);
      checks.push({
        id: 'weight',
        labelCs: 'Hmotnost křídla',
        status: 'fail',
        actual: fmtKg(spec.sashWeightKg),
        limit: `≤ ${fmtKg(entry.weightLimit_kg)}`,
        messageCs: msg,
      });
    }
  }

  // 4. Šířka křídla
  const hasWidthBounds = entry.sashWidthMin_mm != null || entry.sashWidthMax_mm != null;
  if (hasWidthBounds) {
    const limitLabel = `${entry.sashWidthMin_mm != null ? fmtMm(entry.sashWidthMin_mm) : '0 mm'} – ${entry.sashWidthMax_mm != null ? fmtMm(entry.sashWidthMax_mm) : '∞'}`;
    if (spec.sashWidthMm == null) {
      missingFields.push('šířka křídla');
      checks.push({
        id: 'sash_width',
        labelCs: 'Šířka křídla',
        status: 'unknown',
        actual: '—',
        limit: limitLabel,
        messageCs: 'Chybí šířka křídla pro ověření rozsahu kování.',
      });
    } else if (
      (entry.sashWidthMin_mm != null && spec.sashWidthMm < entry.sashWidthMin_mm) ||
      (entry.sashWidthMax_mm != null && spec.sashWidthMm > entry.sashWidthMax_mm)
    ) {
      const msg = `Šířka křídla (${fmtMm(spec.sashWidthMm)}) je mimo rozsah kování (${limitLabel}).`;
      failureReasons.push(msg);
      checks.push({
        id: 'sash_width',
        labelCs: 'Šířka křídla',
        status: 'fail',
        actual: fmtMm(spec.sashWidthMm),
        limit: limitLabel,
        messageCs: msg,
      });
    } else {
      checks.push({
        id: 'sash_width',
        labelCs: 'Šířka křídla',
        status: 'ok',
        actual: fmtMm(spec.sashWidthMm),
        limit: limitLabel,
        messageCs: 'Šířka křídla vyhovuje rozsahu kování.',
      });
    }
  }

  // 5. Výška křídla
  const hasHeightBounds = entry.sashHeightMin_mm != null || entry.sashHeightMax_mm != null;
  if (hasHeightBounds) {
    const limitLabel = `${entry.sashHeightMin_mm != null ? fmtMm(entry.sashHeightMin_mm) : '0 mm'} – ${entry.sashHeightMax_mm != null ? fmtMm(entry.sashHeightMax_mm) : '∞'}`;
    if (spec.sashHeightMm == null) {
      missingFields.push('výška křídla');
      checks.push({
        id: 'sash_height',
        labelCs: 'Výška křídla',
        status: 'unknown',
        actual: '—',
        limit: limitLabel,
        messageCs: 'Chybí výška křídla pro ověření rozsahu kování.',
      });
    } else if (
      (entry.sashHeightMin_mm != null && spec.sashHeightMm < entry.sashHeightMin_mm) ||
      (entry.sashHeightMax_mm != null && spec.sashHeightMm > entry.sashHeightMax_mm)
    ) {
      const msg = `Výška křídla (${fmtMm(spec.sashHeightMm)}) je mimo rozsah kování (${limitLabel}).`;
      failureReasons.push(msg);
      checks.push({
        id: 'sash_height',
        labelCs: 'Výška křídla',
        status: 'fail',
        actual: fmtMm(spec.sashHeightMm),
        limit: limitLabel,
        messageCs: msg,
      });
    } else {
      checks.push({
        id: 'sash_height',
        labelCs: 'Výška křídla',
        status: 'ok',
        actual: fmtMm(spec.sashHeightMm),
        limit: limitLabel,
        messageCs: 'Výška křídla vyhovuje rozsahu kování.',
      });
    }
  }

  // 6. Minimální stavební hloubka profilu
  if (entry.minProfileDepth_mm != null) {
    const limitLabel = `≥ ${fmtMm(entry.minProfileDepth_mm)}`;
    if (spec.profileDepthMm == null) {
      missingFields.push('hloubka profilu');
      checks.push({
        id: 'profile_depth',
        labelCs: 'Hloubka profilu',
        status: 'unknown',
        actual: '—',
        limit: limitLabel,
        messageCs: 'Chybí hloubka profilu pro kontrolu zástavby kování.',
      });
    } else if (spec.profileDepthMm < entry.minProfileDepth_mm) {
      const msg = `Hloubka profilu (${fmtMm(spec.profileDepthMm)}) je menší než požadovaných ${fmtMm(entry.minProfileDepth_mm)}.`;
      failureReasons.push(msg);
      checks.push({
        id: 'profile_depth',
        labelCs: 'Hloubka profilu',
        status: 'fail',
        actual: fmtMm(spec.profileDepthMm),
        limit: limitLabel,
        messageCs: msg,
      });
    } else {
      checks.push({
        id: 'profile_depth',
        labelCs: 'Hloubka profilu',
        status: 'ok',
        actual: fmtMm(spec.profileDepthMm),
        limit: limitLabel,
        messageCs: 'Hloubka profilu je dostatečná pro zástavbu kování.',
      });
    }
  }

  const hasFail = checks.some((c) => c.status === 'fail');
  const hasUnknown = checks.some((c) => c.status === 'unknown');
  const status: CompatibilityStatus = hasFail
    ? 'incompatible'
    : hasUnknown
      ? 'unknown'
      : 'compatible';

  return {
    hardwareId: entry.id,
    status,
    checks,
    missingFields,
    failureReasons,
    weightUtilizationPct,
  };
}

/**
 * Sestaví výrobní podklad `hardware_prep` ze zvolených položek kování
 * a vyhodnotí proveditelnost jednotlivých obráběcích operací vůči rozměrům křídla a hloubce profilu.
 */
export function buildHardwarePrepReport(
  items: readonly HardwareCatalogEntry[],
  spec: ProfileHardwareSpec,
  selectedIds: readonly string[],
): HardwarePrepReport {
  const selectedSet = new Set(selectedIds);
  const selectedItems = items.filter((item) => selectedSet.has(item.id));
  const machiningSteps: HardwarePrepMachiningStep[] = [];
  const blockingWarningsCs: string[] = [];

  let compatibleCount = 0;
  let unknownCount = 0;
  let incompatibleCount = 0;

  for (const item of selectedItems) {
    const compat = evaluateHardwareCompatibility(item, spec);
    if (compat.status === 'compatible') compatibleCount += 1;
    else if (compat.status === 'unknown') unknownCount += 1;
    else incompatibleCount += 1;

    if (compat.status === 'incompatible') {
      blockingWarningsCs.push(
        `Nekompatibilní položka "${item.name_cs}": ${compat.failureReasons.join(' ')}`,
      );
    }

    for (const op of item.machiningOps) {
      const warningsCs: string[] = [];
      if (
        op.position_from_bottom_mm != null &&
        spec.sashHeightMm != null &&
        op.position_from_bottom_mm > spec.sashHeightMm - 60
      ) {
        const msg = `Pozice operace (${op.position_from_bottom_mm} mm) je příliš blízko horní hraně křídla (${spec.sashHeightMm} mm).`;
        warningsCs.push(msg);
        blockingWarningsCs.push(`${item.name_cs}: ${msg}`);
      }
      if (spec.profileDepthMm != null && op.depth_mm > spec.profileDepthMm) {
        const msg = `Hloubka obrábění (${op.depth_mm} mm) přesahuje hloubku profilu (${spec.profileDepthMm} mm).`;
        warningsCs.push(msg);
        blockingWarningsCs.push(`${item.name_cs}: ${msg}`);
      }
      if (compat.status === 'unknown') {
        warningsCs.push('Kompatibilita nebyla plně ověřena — před výrobou zkontrolujte katalog.');
      }

      machiningSteps.push({
        hardwareId: item.id,
        hardwareNameCs: item.name_cs,
        partNumber: item.partNumber ?? null,
        operation: op.operation,
        operationLabelCs: HARDWARE_OPERATION_LABELS_CS[op.operation] ?? op.operation,
        diameterMm: op.diameter_mm ?? null,
        widthMm: op.width_mm ?? null,
        lengthMm: op.length_mm ?? null,
        depthMm: op.depth_mm,
        positionFromBottomMm: op.position_from_bottom_mm ?? null,
        compatibilityStatus: compat.status,
        warningsCs,
      });
    }
  }

  return {
    generatedAtIso: new Date().toISOString(),
    spec,
    selectedHardwareIds: selectedItems.map((i) => i.id),
    compatibleCount,
    unknownCount,
    incompatibleCount,
    machiningSteps,
    blockingWarningsCs,
    hasUnverifiedData: unknownCount > 0,
  };
}

function escapeCsvCell(value: string | number | null): string {
  const str = value == null ? '' : String(value);
  if (/[",;\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportHardwarePrepToCsv(report: HardwarePrepReport): string {
  const header = [
    'hardware_id',
    'nazev_kovani',
    'objednaci_kod',
    'operace',
    'popis_operace',
    'prumer_mm',
    'sirka_mm',
    'delka_mm',
    'hloubka_mm',
    'pozice_od_spodu_mm',
    'stav_kompatibility',
    'varovani',
  ].join(';');

  const lines = report.machiningSteps.map((step) =>
    [
      escapeCsvCell(step.hardwareId),
      escapeCsvCell(step.hardwareNameCs),
      escapeCsvCell(step.partNumber),
      escapeCsvCell(step.operation),
      escapeCsvCell(step.operationLabelCs),
      escapeCsvCell(step.diameterMm),
      escapeCsvCell(step.widthMm),
      escapeCsvCell(step.lengthMm),
      escapeCsvCell(step.depthMm),
      escapeCsvCell(step.positionFromBottomMm),
      escapeCsvCell(step.compatibilityStatus),
      escapeCsvCell(step.warningsCs.join(' | ')),
    ].join(';'),
  );

  return [header, ...lines].join('\n');
}

export function exportHardwarePrepToJson(report: HardwarePrepReport): string {
  return JSON.stringify(report, null, 2);
}
