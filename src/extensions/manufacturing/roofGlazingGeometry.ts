/**
 * Geometrie prosklené střechy (pultová a sedlová).
 *
 * UPOZORNĚNÍ: Tento modul počítá VÝHRADNĚ čistou geometrii (délky krokví,
 * hřebene, okapu, sklony, světlé rozměry polí pro zasklení).
 * NEPOČÍTÁ statiku ani zatížení sněhem a větrem — vyžadují údaje z katalogu
 * profilů a platných norem (např. ČSN EN 1991-1-3, ČSN EN 1991-1-4).
 */

export type RoofGlazingType = 'mono_pitch' | 'gable_roof';

export interface RoofGlazingInput {
  readonly roofType: RoofGlazingType;
  /** Půdorysné rozpětí střechy v mm (celková hloubka). */
  readonly spanMm: number;
  /** Délka okapu (celková šířka střechy podél okapu/hřebene) v mm. */
  readonly eaveLengthMm: number;
  /** Sklon střechy ve stupních. */
  readonly pitchDeg: number;
  /** Počet krokví na jedné střešní rovině (včetně krajních, min. 2). */
  readonly rafterCount: number;
  /** Šířka hřebenového profilu v mm z katalogu (`null` = chybí údaj). */
  readonly ridgeWidthMm: number | null;
  /** Šířka krokve v mm z katalogu (`null` = nelze určit přesný světlý rozměr pole). */
  readonly rafterWidthMm: number | null;
}

export interface RoofBaySpec {
  readonly bayIndex: number;
  readonly side: 'single' | 'left' | 'right';
  readonly centerSpacingMm: number;
  /** Světlá šířka pole mezi krokvemi v mm (`null` pokud chybí šířka krokve). */
  readonly clearWidthMm: number | null;
  /** Šikmá délka krokve / pole v mm (`null` pokud chybí šířka hřebene pro odečet). */
  readonly slopeLengthMm: number;
}

export interface RoofGlazingResult {
  readonly roofType: RoofGlazingType;
  readonly status: 'ok' | 'missing_catalog_data';
  readonly pitchDeg: number;
  readonly spanMm: number;
  readonly horizontalRunPerSideMm: number;
  readonly riseMm: number;
  readonly rafterSlopeLengthMm: number;
  readonly rafterCountPerSide: number;
  readonly totalRafterCount: number;
  readonly ridgeLengthMm: number;
  readonly eaveLengthMm: number;
  readonly totalEaveProfileCount: number;
  readonly rafterTopCutAngleDeg: number;
  readonly rafterBottomCutAngleDeg: number;
  readonly bayCenterSpacingMm: number;
  readonly bays: readonly RoofBaySpec[];
  readonly missingFieldsCs: readonly string[];
  readonly structuralDisclaimerCs: string;
}

export const ROOF_STRUCTURAL_DISCLAIMER_CS =
  'Tento konfigurátor počítá pouze geometrii. Statický posudek, průhyby krokví a zatížení sněhem ani větrem NEJSOU počítány — vyžadují údaje z katalogu Cortizo a posouzení podle norem (EN 1991-1-3, EN 1991-1-4).';

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export function buildRoofGlazingGeometry(input: RoofGlazingInput): RoofGlazingResult {
  const spanMm = Math.max(300, input.spanMm);
  const eaveLengthMm = Math.max(300, input.eaveLengthMm);
  const pitchDeg = Math.max(1, Math.min(75, input.pitchDeg));
  const rafterCountPerSide = Math.max(2, Math.round(input.rafterCount));
  const ridgeWidth =
    input.ridgeWidthMm != null && Number.isFinite(input.ridgeWidthMm) && input.ridgeWidthMm >= 0
      ? input.ridgeWidthMm
      : null;
  const rafterWidth =
    input.rafterWidthMm != null && Number.isFinite(input.rafterWidthMm) && input.rafterWidthMm > 0
      ? input.rafterWidthMm
      : null;

  const missingFieldsCs: string[] = [];
  if (ridgeWidth == null) {
    missingFieldsCs.push('šířka hřebenového profilu (ridgeWidthMm)');
  }
  if (rafterWidth == null) {
    missingFieldsCs.push('šířka krokve (rafterWidthMm)');
  }

  const sides = input.roofType === 'gable_roof' ? 2 : 1;
  const rawRun = spanMm / sides;
  const halfRidgeDeduct = ridgeWidth != null ? ridgeWidth / 2 : 0;
  const horizontalRunPerSideMm = Math.max(50, rawRun - (sides === 2 ? halfRidgeDeduct : 0));

  const pitchRad = (pitchDeg * Math.PI) / 180;
  const riseMm = round2(horizontalRunPerSideMm * Math.tan(pitchRad));
  const rafterSlopeLengthMm = round2(horizontalRunPerSideMm / Math.cos(pitchRad));

  const bayCountPerSide = rafterCountPerSide - 1;
  const bayCenterSpacingMm = round2(eaveLengthMm / bayCountPerSide);
  const clearWidthMm =
    rafterWidth != null ? round2(Math.max(0, bayCenterSpacingMm - rafterWidth)) : null;

  const bays: RoofBaySpec[] = [];
  if (input.roofType === 'mono_pitch') {
    for (let i = 0; i < bayCountPerSide; i += 1) {
      bays.push({
        bayIndex: i + 1,
        side: 'single',
        centerSpacingMm: bayCenterSpacingMm,
        clearWidthMm,
        slopeLengthMm: rafterSlopeLengthMm,
      });
    }
  } else {
    for (const side of ['left', 'right'] as const) {
      for (let i = 0; i < bayCountPerSide; i += 1) {
        bays.push({
          bayIndex: i + 1,
          side,
          centerSpacingMm: bayCenterSpacingMm,
          clearWidthMm,
          slopeLengthMm: rafterSlopeLengthMm,
        });
      }
    }
  }

  return {
    roofType: input.roofType,
    status: missingFieldsCs.length > 0 ? 'missing_catalog_data' : 'ok',
    pitchDeg: round2(pitchDeg),
    spanMm: round2(spanMm),
    horizontalRunPerSideMm: round2(horizontalRunPerSideMm),
    riseMm,
    rafterSlopeLengthMm,
    rafterCountPerSide,
    totalRafterCount: rafterCountPerSide * sides,
    ridgeLengthMm: round2(eaveLengthMm),
    eaveLengthMm: round2(eaveLengthMm),
    totalEaveProfileCount: sides,
    rafterTopCutAngleDeg: round2(pitchDeg),
    rafterBottomCutAngleDeg: round2(pitchDeg),
    bayCenterSpacingMm,
    bays,
    missingFieldsCs,
    structuralDisclaimerCs: ROOF_STRUCTURAL_DISCLAIMER_CS,
  };
}
