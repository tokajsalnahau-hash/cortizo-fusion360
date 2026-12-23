import type { WinterGardenParams } from '../render/FusionSceneManager';
import {
  IZOS_GLASS_CATALOG,
  resolveIzosGlassSpec,
  type IzosGlassId,
} from '../render/izoGlassCatalog';
import { calculateFemSnowLoadDeflection } from '../app/cortizoDagProductionBridge';

export type IzosValidationSeverity = 'ok' | 'warning' | 'critical';

export interface IzosPanelAnalysis {
  readonly id: string;
  readonly location: 'wall' | 'roof';
  readonly labelCs: string;
  readonly glassId: IzosGlassId;
  readonly glassName: string;
  readonly widthMm: number;
  readonly heightMm: number;
  readonly areaM2: number;
  readonly aspectRatio: number;
  readonly paneWeightKg: number;
  readonly issues: readonly {
    readonly code: string;
    readonly severity: 'warning' | 'critical';
    readonly messageCs: string;
  }[];
}

export interface IzosValidationReport {
  readonly overallSeverity: IzosValidationSeverity;
  readonly isCompliant: boolean;
  readonly panels: readonly IzosPanelAnalysis[];
  readonly maxSinglePaneWeightKg: number;
  readonly maxPanelAreaM2: number;
  readonly alertsCs: readonly {
    readonly code: string;
    readonly severity: 'warning' | 'critical';
    readonly messageCs: string;
  }[];
  readonly recommendedWallGlassId: IzosGlassId;
  readonly recommendedRoofGlassId: IzosGlassId;
}

const SINGLE_PANE_AREA_4MM_LIMIT_M2 = 2.2;
const SINGLE_PANE_EDGE_4MM_LIMIT_MM = 2200;
const SLIDING_CARRIAGE_WEIGHT_WARN_KG = 85;

function isLaminatedSafetyGlass(glassId: IzosGlassId): boolean {
  const spec = IZOS_GLASS_CATALOG.find((g) => g.id === glassId);
  if (!spec) return false;
  if (glassId === 'izos-protect-vsg') return true;
  return /VSG|Stratobel|44\.2|55\.2/i.test(spec.composition) || /VSG/i.test(spec.name);
}

function isThin4MmAnnealedGlass(glassId: IzosGlassId): boolean {
  const spec = IZOS_GLASS_CATALOG.find((g) => g.id === glassId);
  if (!spec) return true;
  return /^4\s/i.test(spec.composition.trim()) && !/ESG|6\s/i.test(spec.composition);
}

/**
 * Automated IZOS structural, static & safety glazing validator.
 * Evaluates every wall slider/side bay and roof bay against 4mm static limit (2.2 m² / 2200 mm),
 * laminated safety roof glazing requirement (VSG 44.2/55.2), and Cortizo carriage 85 kg limit.
 */
export function validateIzosGlazingStructure(
  params: WinterGardenParams,
): IzosValidationReport {
  const wallSpec = resolveIzosGlassSpec(params.glassTint, params.glassType, 'wall');
  const roofSpec = resolveIzosGlassSpec(params.roofGlassTint, params.glassType, 'roof');
  const fem = calculateFemSnowLoadDeflection(params);

  const panels: IzosPanelAnalysis[] = [];
  const alertMap = new Map<
    string,
    { readonly code: string; readonly severity: 'warning' | 'critical'; readonly messageCs: string }
  >();

  const pushAlert = (
    code: string,
    severity: 'warning' | 'critical',
    messageCs: string,
  ) => {
    if (!alertMap.has(code)) {
      alertMap.set(code, { code, severity, messageCs });
    }
  };

  // 1) Front sliding bays (COR 4200)
  const frontSashCount = Math.max(2, params.frontSliderSashes);
  const frontPaneW = Math.round((params.widthMm - 160) / frontSashCount);
  const frontPaneH = Math.max(1200, params.frontHeightMm - 140);
  const frontAreaM2 = Math.round(((frontPaneW * frontPaneH) / 1_000_000) * 100) / 100;
  const frontWeightKg = Math.round(frontAreaM2 * wallSpec.weightKgM2 * 10) / 10;

  const frontIssues: { code: string; severity: 'warning' | 'critical'; messageCs: string }[] = [];
  if (
    isThin4MmAnnealedGlass(wallSpec.id) &&
    (frontAreaM2 > SINGLE_PANE_AREA_4MM_LIMIT_M2 ||
      Math.max(frontPaneW, frontPaneH) > SINGLE_PANE_EDGE_4MM_LIMIT_MM)
  ) {
    const msg =
      '⚠️ Statický limit 4mm skla překročen — doporučeno přepnout na kalené sklo 6mm ESG';
    frontIssues.push({ code: 'WALL_4MM_STATIC_LIMIT', severity: 'warning', messageCs: msg });
    pushAlert('WALL_4MM_STATIC_LIMIT', 'warning', msg);
  }
  if (frontWeightKg > SLIDING_CARRIAGE_WEIGHT_WARN_KG) {
    const msg = `⚠️ Hmotnost posuvného křídla (${frontWeightKg} kg) překračuje 85 kg — nutné tandemové vozíky COR 4200 Heavy (300 kg)`;
    frontIssues.push({ code: 'CARRIAGE_LOAD_85KG', severity: 'warning', messageCs: msg });
    pushAlert('CARRIAGE_LOAD_85KG', 'warning', msg);
  }

  panels.push({
    id: 'wall_front_slider',
    location: 'wall',
    labelCs: `Čelní posuv (${frontSashCount}× křídlo)`,
    glassId: wallSpec.id,
    glassName: wallSpec.shortName,
    widthMm: frontPaneW,
    heightMm: frontPaneH,
    areaM2: frontAreaM2,
    aspectRatio: Math.round((Math.max(frontPaneW, frontPaneH) / Math.max(1, Math.min(frontPaneW, frontPaneH))) * 100) / 100,
    paneWeightKg: frontWeightKg,
    issues: frontIssues,
  });

  // 2) Side fixed wall bays (COR 70)
  const sideDivisions = params.depthMm > 3400 ? 3 : 2;
  const sidePaneW = Math.round((params.depthMm - 180) / sideDivisions);
  const sidePaneH = Math.round((params.frontHeightMm + params.ridgeHeightMm) * 0.5 - 160);
  const sideAreaM2 = Math.round(((sidePaneW * sidePaneH) / 1_000_000) * 100) / 100;
  const sideWeightKg = Math.round(sideAreaM2 * wallSpec.weightKgM2 * 10) / 10;
  const sideIssues: { code: string; severity: 'warning' | 'critical'; messageCs: string }[] = [];

  if (
    isThin4MmAnnealedGlass(wallSpec.id) &&
    (sideAreaM2 > SINGLE_PANE_AREA_4MM_LIMIT_M2 ||
      Math.max(sidePaneW, sidePaneH) > SINGLE_PANE_EDGE_4MM_LIMIT_MM)
  ) {
    const msg =
      '⚠️ Statický limit 4mm skla překročen — doporučeno přepnout na kalené sklo 6mm ESG';
    sideIssues.push({ code: 'WALL_4MM_STATIC_LIMIT', severity: 'warning', messageCs: msg });
    pushAlert('WALL_4MM_STATIC_LIMIT', 'warning', msg);
  }

  panels.push({
    id: 'wall_side_bay',
    location: 'wall',
    labelCs: `Boční stěny (${sideDivisions}× pole)`,
    glassId: wallSpec.id,
    glassName: wallSpec.shortName,
    widthMm: sidePaneW,
    heightMm: sidePaneH,
    areaM2: sideAreaM2,
    aspectRatio: Math.round((Math.max(sidePaneW, sidePaneH) / Math.max(1, Math.min(sidePaneW, sidePaneH))) * 100) / 100,
    paneWeightKg: sideWeightKg,
    issues: sideIssues,
  });

  // 3) Roof glazing bays (COR Roof)
  const roofBays = Math.max(1, params.rafterCount - 1);
  const roofPaneW = Math.max(400, Math.round(params.widthMm / roofBays) - 55);
  const roofPaneL = fem.rafterSpanMm;
  const roofAreaM2 = Math.round(((roofPaneW * roofPaneL) / 1_000_000) * 100) / 100;
  const roofWeightKg = Math.round(roofAreaM2 * roofSpec.weightKgM2 * 10) / 10;
  const roofIssues: { code: string; severity: 'warning' | 'critical'; messageCs: string }[] = [];

  if (!isLaminatedSafetyGlass(roofSpec.id)) {
    const msg =
      '🛑 Bezpečnostní norma: Střešní zasklení vyžaduje lepené bezpečnostní sklo VSG 44.2 / 55.2';
    roofIssues.push({ code: 'ROOF_VSG_REQUIRED', severity: 'critical', messageCs: msg });
    pushAlert('ROOF_VSG_REQUIRED', 'critical', msg);
  }

  if (
    isThin4MmAnnealedGlass(roofSpec.id) &&
    (roofAreaM2 > SINGLE_PANE_AREA_4MM_LIMIT_M2 ||
      Math.max(roofPaneW, roofPaneL) > SINGLE_PANE_EDGE_4MM_LIMIT_MM)
  ) {
    const msg =
      '⚠️ Statický limit 4mm skla překročen — doporučeno přepnout na kalené sklo 6mm ESG';
    roofIssues.push({ code: 'ROOF_4MM_STATIC_LIMIT', severity: 'warning', messageCs: msg });
    pushAlert('ROOF_4MM_STATIC_LIMIT', 'warning', msg);
  }

  if (roofWeightKg > SLIDING_CARRIAGE_WEIGHT_WARN_KG) {
    const msg = `⚠️ Střešní tabule (${roofWeightKg} kg) vyžaduje vakuovou manipulační techniku při montáži`;
    roofIssues.push({ code: 'ROOF_HANDLING_WEIGHT', severity: 'warning', messageCs: msg });
    pushAlert('ROOF_HANDLING_WEIGHT', 'warning', msg);
  }

  panels.push({
    id: 'roof_bay',
    location: 'roof',
    labelCs: `Střešní pole (${roofBays}× pole · sníh ${fem.snowCharacteristicSkKnM2} kN/m²)`,
    glassId: roofSpec.id,
    glassName: roofSpec.shortName,
    widthMm: roofPaneW,
    heightMm: roofPaneL,
    areaM2: roofAreaM2,
    aspectRatio: Math.round((Math.max(roofPaneW, roofPaneL) / Math.max(1, Math.min(roofPaneW, roofPaneL))) * 100) / 100,
    paneWeightKg: roofWeightKg,
    issues: roofIssues,
  });

  const alertsCs = Array.from(alertMap.values());
  const hasCritical = alertsCs.some((a) => a.severity === 'critical');
  const hasWarning = alertsCs.some((a) => a.severity === 'warning');

  const wallNeeds6mmEsg =
    frontAreaM2 > SINGLE_PANE_AREA_4MM_LIMIT_M2 ||
    Math.max(frontPaneW, frontPaneH) > SINGLE_PANE_EDGE_4MM_LIMIT_MM ||
    sideAreaM2 > SINGLE_PANE_AREA_4MM_LIMIT_M2 ||
    Math.max(sidePaneW, sidePaneH) > SINGLE_PANE_EDGE_4MM_LIMIT_MM;

  const recommendedWallGlassId: IzosGlassId =
    wallNeeds6mmEsg && isThin4MmAnnealedGlass(wallSpec.id)
      ? 'izos-shadow-sunergy-clear'
      : wallSpec.id;

  const recommendedRoofGlassId: IzosGlassId = !isLaminatedSafetyGlass(roofSpec.id)
    ? fem.snowCharacteristicSkKnM2 >= 1.5
      ? 'izos-protect-vsg'
      : 'izos-protect-vsg'
    : roofSpec.id;

  return {
    overallSeverity: hasCritical ? 'critical' : hasWarning ? 'warning' : 'ok',
    isCompliant: !hasCritical && !hasWarning,
    panels,
    maxSinglePaneWeightKg: Math.max(...panels.map((p) => p.paneWeightKg)),
    maxPanelAreaM2: Math.max(...panels.map((p) => p.areaM2)),
    alertsCs,
    recommendedWallGlassId,
    recommendedRoofGlassId,
  };
}

/**
 * Computes patched WinterGardenParams upgrading wall/roof IZOS glass to compliant ESG / VSG specifications.
 */
export function buildAutoFixedIzosParams(
  params: WinterGardenParams,
): Partial<WinterGardenParams> {
  const report = validateIzosGlazingStructure(params);
  const next: Partial<WinterGardenParams> = {
    glassTint: report.recommendedWallGlassId,
    roofGlassTint: report.recommendedRoofGlassId,
    glassType: 'triple-vsg',
  };

  // If front slider sash weight is excessively high (>110kg), also recommend 3 or 4 sashes
  const frontPanel = report.panels.find((p) => p.id === 'wall_front_slider');
  if (frontPanel && frontPanel.paneWeightKg > 110 && params.frontSliderSashes < 3) {
    return { ...next, frontSliderSashes: params.widthMm > 5000 ? 4 : 3 };
  }
  return next;
}
