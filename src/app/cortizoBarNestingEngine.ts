import type { WinterGardenParams } from '../render/FusionSceneManager';
import { computeFootprintGeometryMetrics, type DagCuttingOpNode } from './cortizoDagProductionBridge';
import { loadRemnantsWarehouse } from './cortizoRemnantWarehouse';

export const STANDARD_STOCK_BAR_MM = 6500;

export interface NestedBarCutPiece {
  readonly partName: string;
  readonly netLengthMm: number;
  readonly grossLengthMm: number;
}

export interface StockBarPlan {
  readonly barNumber: number;
  readonly profileId: string;
  readonly stockLengthMm: number;
  readonly trimMm: number;
  readonly cuts: readonly NestedBarCutPiece[];
  readonly usedMm: number;
  readonly wasteMm: number;
  readonly utilizationPct: number;
}

export interface RemnantCutReuse {
  readonly remnantId: string;
  readonly profileId: string;
  readonly originalLengthMm: number;
  readonly cutPieceName: string;
  readonly netLengthMm: number;
  readonly grossLengthMm: number;
  readonly remainingWasteMm: number;
}

export interface BarNesting6500Result {
  readonly stockLengthMm: number;
  readonly trimMm: number;
  readonly sawKerfMm: number;
  readonly bars: readonly StockBarPlan[];
  readonly remnantsUsed: readonly RemnantCutReuse[];
  readonly totalBars6500Mm: number;
  readonly totalUsedMm: number;
  readonly totalWasteMm: number;
  readonly overallUtilizationPct: number;
}

/**
 * First-Fit Decreasing (FFD) 1D optimalizace nářezu tyčí Cortizo 6500 mm
 * s prioritním čerpáním ze skladu odřezků (Remnant Warehouse) a ořezem konců tyče.
 */
export function optimize6500MmBarNesting(
  cuttingList: readonly Pick<DagCuttingOpNode, 'targetProfileId' | 'targetPartName' | 'netLengthMm'>[],
  sawKerfMm = 4,
  trimMm = 100,
): BarNesting6500Result {
  const usableCapacityMm = STANDARD_STOCK_BAR_MM - Math.max(0, trimMm);
  const warehouseRemnants = [...loadRemnantsWarehouse()];

  const remnantsUsed: RemnantCutReuse[] = [];
  const piecesByProfile = new Map<string, { partName: string; netLengthMm: number; grossLengthMm: number }[]>();

  // Seřazení sestupně dle čisté délky (FFD)
  const sortedPieces = [...cuttingList].sort((a, b) => b.netLengthMm - a.netLengthMm);

  for (const piece of sortedPieces) {
    const netLen = Math.max(50, Math.round(piece.netLengthMm));
    const grossLen = netLen + sawKerfMm;

    // 1. Zkusit najít vhodný zbytek ve skladu (přesná shoda nebo rodina profilů)
    const remIdx = warehouseRemnants.findIndex(
      (r) =>
        (r.profileId === piece.targetProfileId ||
          piece.targetProfileId.startsWith(r.profileId) ||
          r.profileId.startsWith(piece.targetProfileId)) &&
        r.lengthMm >= grossLen,
    );

    if (remIdx >= 0) {
      const rem = warehouseRemnants[remIdx]!;
      warehouseRemnants.splice(remIdx, 1);
      remnantsUsed.push({
        remnantId: rem.id,
        profileId: piece.targetProfileId,
        originalLengthMm: rem.lengthMm,
        cutPieceName: piece.targetPartName,
        netLengthMm: netLen,
        grossLengthMm: grossLen,
        remainingWasteMm: Math.round(rem.lengthMm - grossLen),
      });
      continue;
    }

    const bucket = piecesByProfile.get(piece.targetProfileId) ?? [];
    bucket.push({
      partName: piece.targetPartName,
      netLengthMm: netLen,
      grossLengthMm: grossLen,
    });
    piecesByProfile.set(piece.targetProfileId, bucket);
  }

  const bars: StockBarPlan[] = [];
  let globalBarIndex = 1;

  for (const [profileId, items] of piecesByProfile.entries()) {
    const openBins: { cuts: NestedBarCutPiece[]; usedMm: number }[] = [];

    for (const item of items) {
      const clampedGross = Math.min(usableCapacityMm, item.grossLengthMm);
      let placed = false;
      for (const bin of openBins) {
        if (bin.usedMm + clampedGross <= usableCapacityMm) {
          bin.cuts.push({
            partName: item.partName,
            netLengthMm: item.netLengthMm,
            grossLengthMm: item.grossLengthMm,
          });
          bin.usedMm += clampedGross;
          placed = true;
          break;
        }
      }
      if (!placed) {
        openBins.push({
          cuts: [
            {
              partName: item.partName,
              netLengthMm: item.netLengthMm,
              grossLengthMm: item.grossLengthMm,
            },
          ],
          usedMm: clampedGross,
        });
      }
    }

    for (const bin of openBins) {
      const usedMm = Math.min(usableCapacityMm, Math.round(bin.usedMm));
      const wasteMm = Math.max(0, STANDARD_STOCK_BAR_MM - usedMm);
      const utilizationPct = Math.round((usedMm / STANDARD_STOCK_BAR_MM) * 1000) / 10;
      bars.push({
        barNumber: globalBarIndex++,
        profileId,
        stockLengthMm: STANDARD_STOCK_BAR_MM,
        trimMm,
        cuts: bin.cuts,
        usedMm,
        wasteMm,
        utilizationPct,
      });
    }
  }

  const totalUsedMm = bars.reduce((s, b) => s + b.usedMm, 0);
  const totalWasteMm = bars.reduce((s, b) => s + b.wasteMm, 0);
  const totalStockMm = bars.length * STANDARD_STOCK_BAR_MM;
  const overallUtilizationPct =
    totalStockMm > 0 ? Math.round((totalUsedMm / totalStockMm) * 1000) / 10 : 100;

  return {
    stockLengthMm: STANDARD_STOCK_BAR_MM,
    trimMm,
    sawKerfMm,
    bars,
    remnantsUsed,
    totalBars6500Mm: bars.length,
    totalUsedMm,
    totalWasteMm,
    overallUtilizationPct,
  };
}

export interface GlazierPaneSpec {
  readonly id: string;
  readonly code: string;
  readonly positionCs: string;
  readonly compositionCs: string;
  readonly qty: number;
  readonly widthMm: number;
  readonly heightMm: number;
  readonly shapeNoteCs: string;
  readonly areaM2: number;
  readonly ug: string;
  readonly safetyClass: string;
}

export interface GlazierGlassOrder {
  readonly panes: readonly GlazierPaneSpec[];
  readonly totalPanesCount: number;
  readonly totalAreaM2: number;
}

/**
 * Výrobní objednávkový rozpis tabulí skla pro sklenáře (včetně L-tvaru a zkosených nároží).
 */
export function computeGlazierGlassOrder(params: WinterGardenParams): GlazierGlassOrder {
  const metrics = computeFootprintGeometryMetrics(params);
  const isTriple = params.glassType !== 'double-vsg';
  const ug = isTriple ? '0.6 W/m²K' : '1.1 W/m²K';
  const roofComposition = isTriple
    ? '6 ESG / 16 Ar / 4 / 16 Ar / 44.2 VSG (Solární + bezpečnostní)'
    : '6 ESG / 16 Ar / 44.2 VSG';
  const wallComposition = isTriple
    ? '44.2 VSG / 14 Ar / 4 / 14 Ar / 44.2 VSG'
    : '44.2 VSG / 16 Ar / 44.2 VSG';

  const deltaH = Math.max(120, params.ridgeHeightMm - params.frontHeightMm);
  const mainRafterSpanMm = Math.round(Math.sqrt(params.depthMm ** 2 + deltaH ** 2));
  const roofBays = Math.max(1, params.rafterCount - 1);
  const roofBayWidthMm = Math.max(300, Math.round(params.widthMm / roofBays - 54));
  const roofBayHeightMm = Math.max(600, mainRafterSpanMm - 80);

  const panes: GlazierPaneSpec[] = [
    {
      id: 'glass-roof-main',
      code: 'GL-ROOF-MAIN',
      positionCs: 'Střešní pole hlavní sestavy (COR Roof)',
      compositionCs: roofComposition,
      qty: roofBays,
      widthMm: roofBayWidthMm,
      heightMm: roofBayHeightMm,
      shapeNoteCs: metrics.shape === 'angled' ? 'Pravoúhlé + 1× zkosený okap vpravo' : 'Pravoúhlé (leštěné hrany)',
      areaM2: Math.round(((roofBayWidthMm * roofBayHeightMm * roofBays) / 1_000_000) * 100) / 100,
      ug,
      safetyClass: 'P2A / ČSN EN 12600 1B1',
    },
  ];

  if (metrics.shape === 'l-shape' && metrics.wingRafterCount > 1) {
    const wingBays = Math.max(1, metrics.wingRafterCount - 1);
    const wingPaneW = Math.max(300, Math.round(metrics.safeWingWidthMm / wingBays - 54));
    const wingPaneH = Math.max(600, metrics.wingRafterSpanMm - 80);
    panes.push({
      id: 'glass-roof-wing',
      code: 'GL-ROOF-LWING',
      positionCs: 'Střešní pole bočního L-křídla',
      compositionCs: roofComposition,
      qty: wingBays,
      widthMm: wingPaneW,
      heightMm: wingPaneH,
      shapeNoteCs: 'Pravoúhlé L-křídlo (napojení úžlabí)',
      areaM2: Math.round(((wingPaneW * wingPaneH * wingBays) / 1_000_000) * 100) / 100,
      ug,
      safetyClass: 'P2A / ČSN EN 12600 1B1',
    });
  }

  const sliderSpanW =
    metrics.shape === 'angled'
      ? Math.max(1200, params.widthMm - metrics.safeChamferWidthMm - 160)
      : Math.max(1400, params.widthMm - 160);
  const sashGlassW = Math.max(450, Math.round(sliderSpanW / Math.max(2, params.frontSliderSashes) - 96));
  const sashGlassH = Math.max(1200, params.frontHeightMm - 160);

  panes.push({
    id: 'glass-slider-front',
    code: 'GL-COR4200-SASH',
    positionCs: 'Čelní posuvná křídla (COR 4200)',
    compositionCs: wallComposition,
    qty: params.frontSliderSashes,
    widthMm: sashGlassW,
    heightMm: sashGlassH,
    shapeNoteCs: 'Obdélníkové (komora křídla 28–36 mm)',
    areaM2: Math.round(((sashGlassW * sashGlassH * params.frontSliderSashes) / 1_000_000) * 100) / 100,
    ug,
    safetyClass: '1B1 / Kaleno ESG+VSG',
  });

  const sideLeftW = Math.max(600, params.depthMm - 160);
  const sideAvgH = Math.max(1200, Math.round((params.frontHeightMm + params.ridgeHeightMm) / 2 - 120));
  panes.push({
    id: 'glass-side-left-trapezoid',
    code: 'GL-COR70-TRAP-L',
    positionCs: 'Levá boční stěna COR 70 (lichoběžník)',
    compositionCs: wallComposition,
    qty: 1,
    widthMm: sideLeftW,
    heightMm: params.ridgeHeightMm - 120,
    shapeNoteCs: `Lichoběžník H1=${params.frontHeightMm - 120} mm -> H2=${params.ridgeHeightMm - 120} mm`,
    areaM2: Math.round(((sideLeftW * sideAvgH) / 1_000_000) * 100) / 100,
    ug,
    safetyClass: '1B1 / VSG',
  });

  if (metrics.shape === 'angled') {
    const chamferDiagW = Math.round(
      Math.sqrt(metrics.safeChamferWidthMm ** 2 + metrics.safeChamferDepthMm ** 2) - 140,
    );
    const chamferH = params.frontHeightMm - 140;
    panes.push({
      id: 'glass-angled-chamfer',
      code: 'GL-COR70-CHAMFER',
      positionCs: 'Zkosené nároží (fixní tabule COR 70)',
      compositionCs: wallComposition,
      qty: 1,
      widthMm: Math.max(400, chamferDiagW),
      heightMm: chamferH,
      shapeNoteCs: `Šikmý roh ${metrics.safeChamferWidthMm}×${metrics.safeChamferDepthMm} mm`,
      areaM2: Math.round(((Math.max(400, chamferDiagW) * chamferH) / 1_000_000) * 100) / 100,
      ug,
      safetyClass: '1B1 / VSG',
    });
  }

  const doorGlassH = Math.min(2020, Math.max(1500, params.frontHeightMm - 240));
  panes.push({
    id: 'glass-door-millennium',
    code: 'GL-MILL-DOOR',
    positionCs: 'Vchodové dveře Millennium Plus + horní nadsvětlík',
    compositionCs: wallComposition,
    qty: 2,
    widthMm: 820,
    heightMm: doorGlassH,
    shapeNoteCs: '1× obdélníkové dveřní + 1× lichoběžníkový nadsvětlík',
    areaM2: Math.round(((820 * doorGlassH * 1.32) / 1_000_000) * 100) / 100,
    ug,
    safetyClass: 'P2A / Bezpečnostní',
  });

  const totalPanesCount = panes.reduce((s, p) => s + p.qty, 0);
  const totalAreaM2 = Math.round(panes.reduce((s, p) => s + p.areaM2, 0) * 100) / 100;

  return {
    panes,
    totalPanesCount,
    totalAreaM2,
  };
}
