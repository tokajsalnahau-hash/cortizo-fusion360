/**
 * Geometrie rohových napojení a řadových spojovníků rámů.
 *
 * Pravidlo č. 2: Odsazení rohového sloupku (`cornerPostOffsetMm`) a šířka spáry
 * spojovníku (`couplerGapMm`) jsou vstupy z katalogu Cortizo. Pokud jsou `null`,
 * výsledek vrací stav `"missing_catalog_data"` — nikdy se nedohadují.
 */

export type CornerCouplingMode = 'direct_mitre' | 'corner_post';

export interface CornerCouplingInput {
  readonly mode: CornerCouplingMode;
  /** Vnitřní úhel mezi stěnami ve stupních (30° až 175°). */
  readonly wallAngleDeg: number;
  /** Délka rámu A v mm. */
  readonly frameALengthMm: number;
  /** Délka rámu B v mm. */
  readonly frameBLengthMm: number;
  /** Volitelná šířka/šířky dalších jednotek v řadě napojených přes spojovníky (mm). */
  readonly unitWidthsMm: readonly number[];
  /** Odsazení rohového sloupku v mm z katalogu (`null` = chybí údaj). */
  readonly cornerPostOffsetMm: number | null;
  /** Šířka spáry spojovníku v mm z katalogu (`null` = chybí údaj). */
  readonly couplerGapMm: number | null;
}

export interface CouplingMemberSpec {
  readonly id: string;
  readonly role: 'frame' | 'corner_post' | 'coupling';
  readonly labelCs: string;
  readonly lengthMm: number | null;
  readonly startCutAngleDeg: number;
  readonly endCutAngleDeg: number;
  readonly approximate: boolean;
}

export interface CornerCouplingResult {
  readonly mode: CornerCouplingMode;
  readonly status: 'ok' | 'missing_catalog_data';
  readonly wallAngleDeg: number;
  readonly mitreAngleDeg: number;
  readonly frameALengthMm: number;
  readonly frameBLengthMm: number;
  readonly cornerPostOffsetMm: number | null;
  readonly couplerGapMm: number | null;
  readonly couplerCount: number;
  readonly totalRowWidthMm: number | null;
  readonly missingFieldsCs: readonly string[];
  readonly members: readonly CouplingMemberSpec[];
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export function buildCornerCouplingGeometry(input: CornerCouplingInput): CornerCouplingResult {
  const wallAngleDeg = Math.max(30, Math.min(175, input.wallAngleDeg));
  const frameALengthMm = Math.max(100, input.frameALengthMm);
  const frameBLengthMm = Math.max(100, input.frameBLengthMm);
  const mitreAngleDeg = round2(wallAngleDeg / 2);

  const cornerPostOffsetMm =
    input.cornerPostOffsetMm != null &&
    Number.isFinite(input.cornerPostOffsetMm) &&
    input.cornerPostOffsetMm >= 0
      ? input.cornerPostOffsetMm
      : null;

  const couplerGapMm =
    input.couplerGapMm != null &&
    Number.isFinite(input.couplerGapMm) &&
    input.couplerGapMm >= 0
      ? input.couplerGapMm
      : null;

  const validUnitWidths = input.unitWidthsMm.filter((w) => Number.isFinite(w) && w > 0);
  const couplerCount = validUnitWidths.length > 1 ? validUnitWidths.length - 1 : 0;

  const missingFieldsCs: string[] = [];
  if (input.mode === 'corner_post' && cornerPostOffsetMm == null) {
    missingFieldsCs.push('odsazení rohového sloupku (cornerPostOffsetMm)');
  }
  if (couplerCount > 0 && couplerGapMm == null) {
    missingFieldsCs.push('šířka spáry spojovníku (couplerGapMm)');
  }

  const members: CouplingMemberSpec[] = [];
  const isCornerPost = input.mode === 'corner_post';
  const offsetKnown = !isCornerPost || cornerPostOffsetMm != null;

  members.push({
    id: 'frame_a',
    role: 'frame',
    labelCs: 'Rám A',
    lengthMm: isCornerPost
      ? cornerPostOffsetMm != null
        ? round2(Math.max(0, frameALengthMm - cornerPostOffsetMm))
        : null
      : round2(frameALengthMm),
    startCutAngleDeg: isCornerPost ? 90 : mitreAngleDeg,
    endCutAngleDeg: 90,
    approximate: !offsetKnown,
  });

  members.push({
    id: 'frame_b',
    role: 'frame',
    labelCs: 'Rám B',
    lengthMm: isCornerPost
      ? cornerPostOffsetMm != null
        ? round2(Math.max(0, frameBLengthMm - cornerPostOffsetMm))
        : null
      : round2(frameBLengthMm),
    startCutAngleDeg: isCornerPost ? 90 : mitreAngleDeg,
    endCutAngleDeg: 90,
    approximate: !offsetKnown,
  });

  if (isCornerPost) {
    members.push({
      id: 'corner_post_1',
      role: 'corner_post',
      labelCs: `Rohový sloupek (${round2(wallAngleDeg)}°)`,
      lengthMm: null, // Výška závisí na výšce napojovaných rámů
      startCutAngleDeg: 90,
      endCutAngleDeg: 90,
      approximate: cornerPostOffsetMm == null,
    });
  }

  for (let i = 0; i < couplerCount; i += 1) {
    members.push({
      id: `coupler_${i + 1}`,
      role: 'coupling',
      labelCs: `Spojovník ${i + 1} (jednotka ${i + 1} ↔ ${i + 2})`,
      lengthMm: null,
      startCutAngleDeg: 90,
      endCutAngleDeg: 90,
      approximate: couplerGapMm == null,
    });
  }

  const totalRowWidthMm =
    validUnitWidths.length === 0
      ? null
      : couplerCount > 0 && couplerGapMm == null
        ? null
        : round2(
            validUnitWidths.reduce((sum, w) => sum + w, 0) +
              couplerCount * (couplerGapMm ?? 0),
          );

  return {
    mode: input.mode,
    status: missingFieldsCs.length > 0 ? 'missing_catalog_data' : 'ok',
    wallAngleDeg: round2(wallAngleDeg),
    mitreAngleDeg,
    frameALengthMm: round2(frameALengthMm),
    frameBLengthMm: round2(frameBLengthMm),
    cornerPostOffsetMm,
    couplerGapMm,
    couplerCount,
    totalRowWidthMm,
    missingFieldsCs,
    members,
  };
}
