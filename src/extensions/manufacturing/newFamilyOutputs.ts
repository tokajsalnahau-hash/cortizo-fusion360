import {
  optimizeBarCutting,
  type BarOptimizationPiece,
  type BarOptimizationSummary,
} from './barOptimization';

/**
 * Výrobní výstupy pro nové rodiny: `window_shaped`, `door_shaped`, `roof_glazed`, `corner_coupling`.
 * - Nářezový plán tyčí 6000 mm přes `barOptimization.ts`
 * - Objednávka skel
 * - Výrobní štítky
 * - Kusovník (BOM)
 * - Viditelné označení řádků s `approximate` nebo chybějícím kódem profilu
 * - Blokace exportu do pily bez explicitního potvrzení (`sawExportConfirmed: true`)
 */

export type ExtendedManufacturingFamilyId =
  | 'window_shaped'
  | 'door_shaped'
  | 'roof_glazed'
  | 'corner_coupling';

export interface ManufacturingPieceInput {
  readonly id: string;
  readonly role: string;
  readonly labelCs: string;
  readonly profileCode: string | null;
  readonly quantity: number;
  readonly lengthMm: number | null;
  readonly startCutAngleDeg: number;
  readonly endCutAngleDeg: number;
  readonly approximate: boolean;
  readonly requiresBending?: boolean;
}

export interface ManufacturingGlassInput {
  readonly id: string;
  readonly labelCs: string;
  readonly widthMm: number | null;
  readonly heightMm: number | null;
  readonly quantity: number;
  readonly approximate: boolean;
  readonly noteCs?: string;
}

export interface ManufacturingPackageInput {
  readonly familyId: ExtendedManufacturingFamilyId;
  readonly orderRef: string;
  readonly pieces: readonly ManufacturingPieceInput[];
  readonly glassItems?: readonly ManufacturingGlassInput[];
  /** Standardní délka tyče v mm (výchozí 6000 mm dle skladových tyčí). */
  readonly barLengthMm?: number;
  /** Prořez pily v mm (výchozí 0 pokud nezadán z katalogu pily — nikdy nehádat). */
  readonly sawKerfMm?: number | null;
  readonly minRemnantMm?: number;
}

export interface ProductionLabelItem {
  readonly labelId: string;
  readonly orderRef: string;
  readonly familyId: ExtendedManufacturingFamilyId;
  readonly pieceLabelCs: string;
  readonly profileCodeDisplay: string;
  readonly lengthMm: number | null;
  readonly cutAnglesDisplay: string;
  readonly flagWarning: boolean;
  readonly warningTextCs: string | null;
}

export interface BomLineItem {
  readonly id: string;
  readonly category: 'profile' | 'glass';
  readonly descriptionCs: string;
  readonly codeDisplay: string;
  readonly quantity: number;
  readonly unit: 'ks' | 'mm';
  readonly totalMeasure: number | null;
  readonly approximate: boolean;
  readonly missingProfileCode: boolean;
}

export interface ExtendedManufacturingPackage {
  readonly familyId: ExtendedManufacturingFamilyId;
  readonly orderRef: string;
  readonly barPlan6000: BarOptimizationSummary;
  readonly glassOrder: readonly ManufacturingGlassInput[];
  readonly labels: readonly ProductionLabelItem[];
  readonly bom: readonly BomLineItem[];
  readonly blockedPieceIds: readonly string[];
  readonly hasBlockedItems: boolean;
  readonly sawExportBlocked: boolean;
  readonly warningsCs: readonly string[];
}

export type SawExportResult =
  | {
      readonly ok: true;
      readonly csv: string;
      readonly exportedWithOverride: boolean;
      readonly warningsCs: readonly string[];
    }
  | {
      readonly ok: false;
      readonly reason: 'E_SAW_EXPORT_BLOCKED';
      readonly blockedPieceIds: readonly string[];
      readonly messageCs: string;
    };

export const DEFAULT_STOCK_BAR_LENGTH_MM = 6000;

export function buildExtendedManufacturingPackage(
  input: ManufacturingPackageInput,
): ExtendedManufacturingPackage {
  const barLengthMm = input.barLengthMm ?? DEFAULT_STOCK_BAR_LENGTH_MM;
  const kerfMm = input.sawKerfMm ?? 0;
  const minRemnantMm = input.minRemnantMm ?? 400;
  const warningsCs: string[] = [];

  if (input.sawKerfMm == null) {
    warningsCs.push(
      'Prořez pily (sawKerfMm) není zadán (null) — nářezový plán tyčí 6000 mm počítá s prořezem 0 mm, před řezáním doplňte údaj pily.',
    );
  }

  const barPieces: BarOptimizationPiece[] = [];
  const labels: ProductionLabelItem[] = [];
  const bom: BomLineItem[] = [];
  const blockedPieceIds: string[] = [];

  for (const piece of input.pieces) {
    const missingCode = !piece.profileCode || piece.profileCode.trim().length === 0;
    const isBlocked = piece.approximate || missingCode || piece.lengthMm == null;
    if (isBlocked) {
      blockedPieceIds.push(piece.id);
    }

    const codeDisplay = missingCode ? 'CHYBÍ_KÓD_DOPLNIT_Z_KATALOGU' : piece.profileCode!.trim();
    const flagWarning = isBlocked;
    const warningTextCs = missingCode
      ? 'Chybí kód profilu — export do pily blokován bez potvrzení.'
      : piece.approximate
        ? 'Orientační rozměr (approximate) — ověřit před řezáním.'
        : piece.lengthMm == null
          ? 'Chybí délka prutu — doplnit rozměr.'
          : null;

    bom.push({
      id: `bom_${piece.id}`,
      category: 'profile',
      descriptionCs: `${piece.labelCs}${piece.requiresBending ? ' (ohyb)' : ''}`,
      codeDisplay,
      quantity: piece.quantity,
      unit: 'ks',
      totalMeasure: piece.lengthMm != null ? Math.round(piece.lengthMm * piece.quantity * 100) / 100 : null,
      approximate: piece.approximate,
      missingProfileCode: missingCode,
    });

    for (let q = 0; q < piece.quantity; q += 1) {
      labels.push({
        labelId: `${input.orderRef}-${piece.id}-${q + 1}`,
        orderRef: input.orderRef,
        familyId: input.familyId,
        pieceLabelCs: piece.labelCs,
        profileCodeDisplay: codeDisplay,
        lengthMm: piece.lengthMm,
        cutAnglesDisplay: `${piece.startCutAngleDeg}° / ${piece.endCutAngleDeg}°`,
        flagWarning,
        warningTextCs,
      });

      if (piece.lengthMm != null && piece.lengthMm > 0) {
        barPieces.push({
          id: `${piece.id}_${q + 1}`,
          profileCode: codeDisplay,
          lengthMm: piece.lengthMm,
          startCutAngleDeg: piece.startCutAngleDeg,
          endCutAngleDeg: piece.endCutAngleDeg,
        });
      }
    }
  }

  const glassOrder = input.glassItems ?? [];
  for (const glass of glassOrder) {
    bom.push({
      id: `bom_glass_${glass.id}`,
      category: 'glass',
      descriptionCs: glass.labelCs,
      codeDisplay: glass.approximate ? 'SKLO_ORIENTAČNÍ' : 'SKLO',
      quantity: glass.quantity,
      unit: 'ks',
      totalMeasure: null,
      approximate: glass.approximate,
      missingProfileCode: glass.widthMm == null || glass.heightMm == null,
    });
  }

  const barPlan6000 = optimizeBarCutting(barPieces, {
    barLengthMm,
    kerfMm,
    minRemnantMm,
  });

  if (barPlan6000.oversizedPieces.length > 0) {
    warningsCs.push(
      `Počet kusů překračujících délku tyče ${barLengthMm} mm: ${barPlan6000.oversizedPieces.length}.`,
    );
  }
  if (blockedPieceIds.length > 0) {
    warningsCs.push(
      `Export do pily je blokován: ${blockedPieceIds.length} položek má approximate nebo chybějící kód profilu.`,
    );
  }

  return {
    familyId: input.familyId,
    orderRef: input.orderRef,
    barPlan6000,
    glassOrder,
    labels,
    bom,
    blockedPieceIds,
    hasBlockedItems: blockedPieceIds.length > 0,
    sawExportBlocked: blockedPieceIds.length > 0,
    warningsCs,
  };
}

/**
 * Bezpečný export nářezového plánu do CSV pro pilu.
 * Pokud balíček obsahuje `approximate` nebo chybějící kód profilu, export je
 * **ZABLOKOVÁN**, dokud uživatel výslovně nepředá `{ confirmedApproximateOverride: true }`.
 */
export function exportSawPlanWithGate(
  pkg: ExtendedManufacturingPackage,
  options?: { readonly confirmedApproximateOverride?: boolean },
): SawExportResult {
  const confirmed = options?.confirmedApproximateOverride === true;
  if (pkg.sawExportBlocked && !confirmed) {
    return {
      ok: false,
      reason: 'E_SAW_EXPORT_BLOCKED',
      blockedPieceIds: pkg.blockedPieceIds,
      messageCs:
        `Export do pily je zablokován (${pkg.blockedPieceIds.length} položek s approximate nebo chybějícím kódem profilu). Pro export vyžadujeme explicitní potvrzení.`,
    };
  }

  const header = [
    'zakazka',
    'rodina',
    'tyc_cislo',
    'kod_profilu',
    'delka_tyce_mm',
    'id_kusu',
    'delka_kusu_mm',
    'uhel_start_deg',
    'uhel_konec_deg',
    'orientacni_potvrzeno',
  ].join(';');

  const lines: string[] = [];
  for (const bar of pkg.barPlan6000.bars) {
    for (const p of bar.pieces) {
      lines.push(
        [
          pkg.orderRef,
          pkg.familyId,
          bar.barIndex,
          bar.profileCode,
          bar.barLengthMm,
          p.id,
          p.lengthMm,
          p.startCutAngleDeg,
          p.endCutAngleDeg,
          pkg.sawExportBlocked ? 'ANO_POTVRZENO_UZIVATELEM' : 'NE',
        ].join(';'),
      );
    }
  }

  return {
    ok: true,
    csv: [header, ...lines].join('\n'),
    exportedWithOverride: pkg.sawExportBlocked && confirmed,
    warningsCs: pkg.warningsCs,
  };
}
