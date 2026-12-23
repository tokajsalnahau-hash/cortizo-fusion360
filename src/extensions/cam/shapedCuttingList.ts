import type { ShapedFrameGeometryResult } from '../manufacturing/shapedFrameGeometry';
import type { RoofGlazingResult } from '../manufacturing/roofGlazingGeometry';
import type { CornerCouplingResult } from '../manufacturing/cornerCouplingGeometry';

/**
 * Řezné listy pro atypické rámy, oblouky, prosklené střechy a rohové spoje.
 *
 * Pravidlo č. 2: Kód profilu, přídavek/odečet spoje ani prořez pily se NIKDY nevymýšlí.
 * Chybějící `profileCode` → `null`, `approximate: true`, `blockedForSawExport: true`.
 */

export interface ShapedCuttingRow {
  readonly id: string;
  readonly familyId: 'window_shaped' | 'door_shaped' | 'roof_glazed' | 'corner_coupling';
  readonly role: string;
  readonly labelCs: string;
  readonly profileCode: string | null;
  readonly kind: 'line' | 'arc';
  readonly quantity: number;
  readonly lengthMm: number | null;
  readonly startCutAngleDeg: number;
  readonly endCutAngleDeg: number;
  readonly radiusMm: number | null;
  readonly requiresBending: boolean;
  readonly approximate: boolean;
  readonly missingCatalogData: boolean;
  readonly noteCs: string;
}

export interface ShapedCuttingListOptions {
  readonly profileCode: string | null;
  readonly familyId?: 'window_shaped' | 'door_shaped';
  readonly allowancePerEndMm?: number | null;
}

export interface ShapedCuttingList {
  readonly familyId: 'window_shaped' | 'door_shaped' | 'roof_glazed' | 'corner_coupling';
  readonly rows: readonly ShapedCuttingRow[];
  readonly totalPieceCount: number;
  readonly totalLengthMm: number;
  readonly hasApproximateOrMissing: boolean;
  readonly warningsCs: readonly string[];
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function normalizeCode(code: string | null | undefined): string | null {
  if (!code) return null;
  const trimmed = code.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Generuje řezný list z polygonálního atypického rámu (lichoběžník, štít, n-úhelník).
 */
export function cuttingListFromShapedPolygon(
  geometry: ShapedFrameGeometryResult,
  options: ShapedCuttingListOptions,
): ShapedCuttingList {
  const code = normalizeCode(options.profileCode);
  const familyId = options.familyId ?? 'window_shaped';
  const allowance = options.allowancePerEndMm ?? null;
  const warningsCs: string[] = [];

  if (!code) {
    warningsCs.push('Chybí kód profilu (null) — doplnit z katalogu Cortizo.');
  }
  if (geometry.profileVisibleWidthMm == null) {
    warningsCs.push('Chybí viditelná šířka profilu — řezné délky odpovídají pouze vnějšímu obrysu.');
  }
  if (allowance == null) {
    warningsCs.push('Přídavek/odečet na řez není zadán (null) — délky jsou čistě geometrické.');
  }

  const lineSegments = geometry.segments.filter((s) => s.kind === 'line');
  const rows: ShapedCuttingRow[] = lineSegments.map((seg) => {
    const adjustedLen =
      allowance != null ? round2(Math.max(0, seg.lengthMm + allowance * 2)) : round2(seg.lengthMm);
    const missing = code == null || geometry.profileVisibleWidthMm == null;
    return {
      id: seg.id,
      familyId,
      role: 'frame',
      labelCs: seg.labelCs,
      profileCode: code,
      kind: 'line',
      quantity: 1,
      lengthMm: adjustedLen,
      startCutAngleDeg: seg.startCutAngleDeg,
      endCutAngleDeg: seg.endCutAngleDeg,
      radiusMm: null,
      requiresBending: false,
      approximate: missing || allowance == null,
      missingCatalogData: missing,
      noteCs: missing
        ? 'doplnit z katalogu'
        : allowance == null
          ? 'čistá geometrická délka (bez přídavku pily)'
          : 'včetně zadaného přídavku',
    };
  });

  const totalLengthMm = round2(rows.reduce((sum, r) => sum + (r.lengthMm ?? 0) * r.quantity, 0));

  return {
    familyId,
    rows,
    totalPieceCount: rows.reduce((sum, r) => sum + r.quantity, 0),
    totalLengthMm,
    hasApproximateOrMissing: rows.some((r) => r.approximate || r.missingCatalogData),
    warningsCs,
  };
}

/**
 * Generuje řezný list z obloukového / kruhového atypického rámu (včetně ohýbaných oblouků).
 */
export function cuttingListFromShapedArch(
  geometry: ShapedFrameGeometryResult,
  options: ShapedCuttingListOptions,
): ShapedCuttingList {
  const code = normalizeCode(options.profileCode);
  const familyId = options.familyId ?? 'window_shaped';
  const warningsCs: string[] = [];

  if (!code) {
    warningsCs.push('Chybí kód profilu (null) — doplnit z katalogu Cortizo.');
  }
  for (const w of geometry.warnings) {
    warningsCs.push(`[${w.code}] ${w.messageCs}`);
  }

  const rows: ShapedCuttingRow[] = geometry.segments.map((seg) => {
    const missing =
      code == null ||
      geometry.profileVisibleWidthMm == null ||
      (seg.requiresBending && geometry.minBendRadiusMm == null);
    return {
      id: seg.id,
      familyId,
      role: 'frame',
      labelCs: seg.labelCs,
      profileCode: code,
      kind: seg.kind,
      quantity: 1,
      lengthMm: round2(seg.lengthMm),
      startCutAngleDeg: seg.startCutAngleDeg,
      endCutAngleDeg: seg.endCutAngleDeg,
      radiusMm: seg.radiusMm,
      requiresBending: seg.requiresBending,
      approximate: missing || seg.requiresBending,
      missingCatalogData: missing,
      noteCs: seg.requiresBending
        ? geometry.minBendRadiusMm == null
          ? 'W_BEND_RADIUS_UNKNOWN — doplnit poloměr ohybu z katalogu'
          : `ohyb R=${seg.radiusMm} mm (ověřit u dodavatele ohýbání)`
        : code == null
          ? 'doplnit z katalogu'
          : 'rovný segment',
    };
  });

  const totalLengthMm = round2(rows.reduce((sum, r) => sum + (r.lengthMm ?? 0) * r.quantity, 0));

  return {
    familyId,
    rows,
    totalPieceCount: rows.reduce((sum, r) => sum + r.quantity, 0),
    totalLengthMm,
    hasApproximateOrMissing: rows.some((r) => r.approximate || r.missingCatalogData),
    warningsCs,
  };
}

/**
 * Generuje řezný list krokví, hřebene a okapu pro prosklenou střechu.
 */
export function cuttingListFromRoofRafters(
  roof: RoofGlazingResult,
  profileCodes: {
    readonly rafterCode: string | null;
    readonly ridgeCode: string | null;
    readonly eaveCode: string | null;
  },
): ShapedCuttingList {
  const rafterCode = normalizeCode(profileCodes.rafterCode);
  const ridgeCode = normalizeCode(profileCodes.ridgeCode);
  const eaveCode = normalizeCode(profileCodes.eaveCode);
  const warningsCs: string[] = [roof.structuralDisclaimerCs];

  if (roof.missingFieldsCs.length > 0) {
    warningsCs.push(`Chybějící katalogové údaje: ${roof.missingFieldsCs.join(', ')}.`);
  }
  if (!rafterCode || !ridgeCode || !eaveCode) {
    warningsCs.push('Chybí některý z kódů profilů střechy (null) — doplnit z katalogu.');
  }

  const rows: ShapedCuttingRow[] = [
    {
      id: 'roof_rafters',
      familyId: 'roof_glazed',
      role: 'rafter',
      labelCs: `Krokve (${roof.roofType === 'gable_roof' ? 'sedlová — obě strany' : 'pultová'})`,
      profileCode: rafterCode,
      kind: 'line',
      quantity: roof.totalRafterCount,
      lengthMm: roof.rafterSlopeLengthMm,
      startCutAngleDeg: roof.rafterTopCutAngleDeg,
      endCutAngleDeg: roof.rafterBottomCutAngleDeg,
      radiusMm: null,
      requiresBending: false,
      approximate: rafterCode == null || roof.missingFieldsCs.length > 0,
      missingCatalogData: rafterCode == null || roof.missingFieldsCs.length > 0,
      noteCs: rafterCode == null ? 'doplnit kód krokve z katalogu' : 'čistá šikmá délka',
    },
    {
      id: 'roof_ridge',
      familyId: 'roof_glazed',
      role: 'ridge',
      labelCs: 'Hřebenový profil',
      profileCode: ridgeCode,
      kind: 'line',
      quantity: 1,
      lengthMm: roof.ridgeLengthMm,
      startCutAngleDeg: 90,
      endCutAngleDeg: 90,
      radiusMm: null,
      requiresBending: false,
      approximate: ridgeCode == null || roof.missingFieldsCs.length > 0,
      missingCatalogData: ridgeCode == null || roof.missingFieldsCs.length > 0,
      noteCs: ridgeCode == null ? 'doplnit kód hřebene z katalogu' : 'délka podél hřebene',
    },
    {
      id: 'roof_eave',
      familyId: 'roof_glazed',
      role: 'eave',
      labelCs: 'Okapový profil',
      profileCode: eaveCode,
      kind: 'line',
      quantity: roof.totalEaveProfileCount,
      lengthMm: roof.eaveLengthMm,
      startCutAngleDeg: 90,
      endCutAngleDeg: 90,
      radiusMm: null,
      requiresBending: false,
      approximate: eaveCode == null || roof.missingFieldsCs.length > 0,
      missingCatalogData: eaveCode == null || roof.missingFieldsCs.length > 0,
      noteCs: eaveCode == null ? 'doplnit kód okapu z katalogu' : 'délka podél okapu',
    },
  ];

  const totalLengthMm = round2(rows.reduce((sum, r) => sum + (r.lengthMm ?? 0) * r.quantity, 0));

  return {
    familyId: 'roof_glazed',
    rows,
    totalPieceCount: rows.reduce((sum, r) => sum + r.quantity, 0),
    totalLengthMm,
    hasApproximateOrMissing: rows.some((r) => r.approximate || r.missingCatalogData),
    warningsCs,
  };
}

/**
 * Generuje řezný list z rohového napojení a řadových spojovníků.
 */
export function cuttingListFromCornerCoupling(
  coupling: CornerCouplingResult,
  profileCodes: {
    readonly frameCode: string | null;
    readonly cornerPostCode?: string | null;
    readonly couplerCode?: string | null;
  },
): ShapedCuttingList {
  const frameCode = normalizeCode(profileCodes.frameCode);
  const cornerPostCode = normalizeCode(profileCodes.cornerPostCode);
  const couplerCode = normalizeCode(profileCodes.couplerCode);
  const warningsCs: string[] = [];

  if (coupling.status === 'missing_catalog_data') {
    warningsCs.push(`missing_catalog_data: ${coupling.missingFieldsCs.join(', ')}.`);
  }

  const rows: ShapedCuttingRow[] = coupling.members.map((m) => {
    const code =
      m.role === 'corner_post'
        ? cornerPostCode
        : m.role === 'coupling'
          ? couplerCode
          : frameCode;
    const missing = code == null || m.lengthMm == null || m.approximate;
    return {
      id: m.id,
      familyId: 'corner_coupling',
      role: m.role,
      labelCs: m.labelCs,
      profileCode: code,
      kind: 'line',
      quantity: 1,
      lengthMm: m.lengthMm,
      startCutAngleDeg: m.startCutAngleDeg,
      endCutAngleDeg: m.endCutAngleDeg,
      radiusMm: null,
      requiresBending: false,
      approximate: missing,
      missingCatalogData: missing,
      noteCs: code == null ? 'doplnit kód profilu z katalogu' : m.lengthMm == null ? 'délka dle výšky rámů' : 'ok',
    };
  });

  return {
    familyId: 'corner_coupling',
    rows,
    totalPieceCount: rows.reduce((sum, r) => sum + r.quantity, 0),
    totalLengthMm: round2(rows.reduce((sum, r) => sum + (r.lengthMm ?? 0) * r.quantity, 0)),
    hasApproximateOrMissing: rows.some((r) => r.approximate || r.missingCatalogData),
    warningsCs,
  };
}

function escapeCsvCell(value: string | number | boolean | null): string {
  const str = value == null ? '' : String(value);
  if (/[",;\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportShapedCuttingListToCsv(list: ShapedCuttingList): string {
  const header = [
    'id',
    'rodina',
    'role',
    'nazev',
    'kod_profilu',
    'typ',
    'pocet',
    'delka_mm',
    'uhel_start_deg',
    'uhel_konec_deg',
    'polomer_mm',
    'ohyb',
    'orientacni',
    'chybi_katalog',
    'poznamka',
  ].join(';');

  const lines = list.rows.map((r) =>
    [
      escapeCsvCell(r.id),
      escapeCsvCell(r.familyId),
      escapeCsvCell(r.role),
      escapeCsvCell(r.labelCs),
      escapeCsvCell(r.profileCode ?? 'DOPLNIT_Z_KATALOGU'),
      escapeCsvCell(r.kind),
      escapeCsvCell(r.quantity),
      escapeCsvCell(r.lengthMm),
      escapeCsvCell(r.startCutAngleDeg),
      escapeCsvCell(r.endCutAngleDeg),
      escapeCsvCell(r.radiusMm),
      escapeCsvCell(r.requiresBending ? 'ANO' : 'NE'),
      escapeCsvCell(r.approximate ? 'ANO' : 'NE'),
      escapeCsvCell(r.missingCatalogData ? 'ANO' : 'NE'),
      escapeCsvCell(r.noteCs),
    ].join(';'),
  );

  return [header, ...lines].join('\n');
}
