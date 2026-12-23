import type { WinterGardenParams } from '../render/FusionSceneManager';
import { resolveIzosGlassSpec } from '../render/izoGlassCatalog';

export type QuoteVatRate = 12 | 21 | 0;
export type CommercialCurrency = 'CZK' | 'EUR';

export interface CommercialPricingRates {
  readonly aluminumRateCzkPerKg: number;
  readonly roofGlassTripleRateCzkPerM2: number;
  readonly roofGlassDoubleRateCzkPerM2: number;
  readonly wallGlassTripleRateCzkPerM2: number;
  readonly wallGlassDoubleRateCzkPerM2: number;
  readonly sliderSashRateCzk: number;
  readonly hardwareBaseCzk: number;
  readonly fabricationBaseCzk: number;
  readonly installRateCzkPerM2: number;
  readonly transportBaseCzk: number;
  readonly purenitRateCzkPerM: number;
  readonly epdmTapeRateCzkPerM: number;
  readonly vaporFoilRateCzkPerM: number;
  readonly anchorRateCzkPerPcs: number;
}

export const DEFAULT_COMMERCIAL_RATES: CommercialPricingRates = {
  aluminumRateCzkPerKg: 265,
  roofGlassTripleRateCzkPerM2: 4950,
  roofGlassDoubleRateCzkPerM2: 3650,
  wallGlassTripleRateCzkPerM2: 3200,
  wallGlassDoubleRateCzkPerM2: 2350,
  sliderSashRateCzk: 8400,
  hardwareBaseCzk: 12800,
  fabricationBaseCzk: 22500,
  installRateCzkPerM2: 3850,
  transportBaseCzk: 4900,
  purenitRateCzkPerM: 490,
  epdmTapeRateCzkPerM: 135,
  vaporFoilRateCzkPerM: 110,
  anchorRateCzkPerPcs: 185,
};

export const EUR_EXCHANGE_RATE_CZK = 25.0;

export interface CommercialLineItem {
  readonly code: string;
  readonly titleCs: string;
  readonly specCs: string;
  readonly quantity: number;
  readonly unit: string;
  readonly unitPriceCzk: number;
  readonly totalExclVatCzk: number;
}

export interface CommercialPricingBreakdown {
  readonly floorAreaM2: number;
  readonly roofGlassAreaM2: number;
  readonly wallGlassAreaM2: number;
  readonly aluminumWeightKg: number;
  readonly wallPerimeterM: number;
  readonly connectionJointLengthM: number;
  readonly anchorCount: number;
  readonly finishSurchargePercent: number;
  readonly glassOversizeSurchargeCzk: number;
  readonly aluminumCostCzk: number;
  readonly finishSurchargeCzk: number;
  readonly roofGlassCostCzk: number;
  readonly wallGlassCostCzk: number;
  readonly glazingCostCzk: number;
  readonly jointAndAnchorsCostCzk: number;
  readonly hardwareCostCzk: number;
  readonly fabricationAndInstallCostCzk: number;
  readonly transportCostCzk: number;
  readonly baseCostCzk: number;
  readonly marginPercent: number;
  readonly marginCzk: number;
  readonly priceBeforeDiscountCzk: number;
  readonly discountPercent: number;
  readonly discountCzk: number;
  readonly subtotalExclVatCzk: number;
  readonly vatPercent: number;
  readonly vatCzk: number;
  readonly totalInclVatCzk: number;
  readonly eurRate: number;
  readonly lineItems: readonly CommercialLineItem[];
}

function getIzosGlassPriceMultiplier(glassId: string): number {
  switch (glassId) {
    case 'izos-energy-plus':
      return 1.08;
    case 'izos-clearvision':
      return 1.24;
    case 'izos-shadow-sunergy':
      return 1.22;
    case 'izos-shadow-stopsol-bronze':
      return 1.18;
    case 'izos-shadow-parsol-grey':
      return 1.14;
    case 'izos-protect-vsg':
      return 1.28;
    case 'izos-design-matelux':
      return 1.20;
    default:
      return 1.0;
  }
}

export function getFinishSurchargePercent(finish: WinterGardenParams['finish']): number {
  switch (finish) {
    case 'woodgrain':
      return 24;
    case 'anodized':
      return 16;
    case 'ral-9016':
      return 8;
    case 'ral-7016':
    default:
      return 12;
  }
}

export function getFinishLabelCs(finish: WinterGardenParams['finish']): string {
  switch (finish) {
    case 'ral-7016':
      return 'RAL 7016 Antracit (Komaxit Sabia)';
    case 'anodized':
      return 'Elox E6/EV1 (Stříbrný satén)';
    case 'ral-9016':
      return 'RAL 9016 Bílá dopravní (Komaxit)';
    case 'woodgrain':
      return 'Decoroc Dub (Sublimační dekor)';
  }
}

/**
 * Živý výpočet CPQ (Configure-Price-Quote) ze skutečných 3D rozměrů, hmotnosti hliníku,
 * plochy zasklení IZOS, připojovací spáry ČSN 74 6077, montáže a dopravy.
 */
export function calculateLiveCommercialPricing(
  params: WinterGardenParams,
  options?: {
    readonly marginPercent?: number;
    readonly discountPercent?: number;
    readonly vatPercent?: number;
    readonly rates?: Partial<CommercialPricingRates>;
    readonly aluminumWeightKgOverride?: number;
  },
): CommercialPricingBreakdown {
  const rates: CommercialPricingRates = {
    ...DEFAULT_COMMERCIAL_RATES,
    ...options?.rates,
  };

  const marginPercent = Number.isFinite(options?.marginPercent)
    ? Math.max(0, Math.min(120, options!.marginPercent!))
    : 22;
  const discountPercent = Number.isFinite(options?.discountPercent)
    ? Math.max(0, Math.min(40, options!.discountPercent!))
    : 0;
  const vatPercent = Number.isFinite(options?.vatPercent)
    ? Math.max(0, Math.min(30, options!.vatPercent!))
    : 12;

  const wM = Math.max(1.5, params.widthMm / 1000);
  const dM = Math.max(1.2, params.depthMm / 1000);
  const hFrontM = Math.max(1.8, params.frontHeightMm / 1000);
  const hRidgeM = Math.max(hFrontM + 0.15, params.ridgeHeightMm / 1000);
  const riseM = hRidgeM - hFrontM;
  const slopeLenM = Math.sqrt(dM * dM + riseM * riseM);

  const shape = params.footprintShape ?? 'rectangle';
  const wingWM = shape === 'l-shape' ? Math.max(0.8, (params.wingWidthMm ?? 2200) / 1000) : 0;
  const wingDM = shape === 'l-shape' ? Math.max(0.8, (params.wingDepthMm ?? params.depthMm * 0.65) / 1000) : 0;
  const chamferWM = shape === 'angled' ? Math.max(0.3, (params.chamferWidthMm ?? 1100) / 1000) : 0;
  const chamferDM = shape === 'angled' ? Math.max(0.3, (params.chamferDepthMm ?? 1100) / 1000) : 0;

  const floorAreaM2 =
    shape === 'l-shape'
      ? Math.round((wM * dM + wingWM * wingDM) * 100) / 100
      : shape === 'angled'
        ? Math.round((wM * dM - 0.5 * chamferWM * chamferDM) * 100) / 100
        : Math.round(wM * dM * 100) / 100;

  const roofGlassAreaM2 =
    Math.round(
      (shape === 'l-shape'
        ? wM * slopeLenM + wingWM * Math.sqrt(wingDM * wingDM + riseM * riseM * 0.6)
        : shape === 'angled'
          ? (wM * dM - 0.5 * chamferWM * chamferDM) * (slopeLenM / dM)
          : wM * slopeLenM) *
        0.92 *
        100,
    ) / 100;

  const avgSideH = (hFrontM + hRidgeM) / 2;
  const wallGlassAreaM2 =
    Math.round(((wM + wingWM) * hFrontM + 2 * dM * avgSideH) * 0.86 * 100) / 100;

  // Odhad skutečné hmotnosti hliníku AW-6060 T66 (pokud není předán přesný BOM override)
  const estimatedAluKg =
    Math.round(
      (wM * 14.5 +
        dM * 12.8 +
        params.rafterCount * slopeLenM * 4.35 +
        params.frontSliderSashes * hFrontM * 6.8 +
        wingWM * 14.0 +
        (hFrontM * 2 + hRidgeM * 2) * 5.2) *
        1.08 *
        10,
    ) / 10;
  const aluminumWeightKg =
    options?.aluminumWeightKgOverride && options.aluminumWeightKgOverride > 0
      ? Math.round(options.aluminumWeightKgOverride * 10) / 10
      : estimatedAluKg;

  const wallSpec = resolveIzosGlassSpec(params.glassTint, params.glassType, 'wall');
  const roofSpec = resolveIzosGlassSpec(params.roofGlassTint, params.glassType, 'roof');

  const finishSurchargePercent = getFinishSurchargePercent(params.finish);
  const aluminumCostCzk = Math.round(aluminumWeightKg * rates.aluminumRateCzkPerKg);
  const finishSurchargeCzk = Math.round(aluminumCostCzk * (finishSurchargePercent / 100));

  const baseRoofRate =
    params.glassType === 'triple-vsg'
      ? rates.roofGlassTripleRateCzkPerM2
      : rates.roofGlassDoubleRateCzkPerM2;
  const baseWallRate =
    params.glassType === 'triple-vsg'
      ? rates.wallGlassTripleRateCzkPerM2
      : rates.wallGlassDoubleRateCzkPerM2;

  const roofUnitRate = Math.round(baseRoofRate * getIzosGlassPriceMultiplier(roofSpec.id));
  const wallUnitRate = Math.round(baseWallRate * getIzosGlassPriceMultiplier(wallSpec.id));

  // Příplatek za nadrozměr (tabule > 2.8 m² nebo rozpětí pole > 1.0 m)
  const bayWidthM = wM / Math.max(1, params.rafterCount - 1);
  const singleRoofPaneM2 = bayWidthM * slopeLenM;
  const glassOversizeSurchargeCzk =
    singleRoofPaneM2 > 2.8 || bayWidthM > 1.0
      ? Math.round(roofGlassAreaM2 * 680)
      : 0;

  const roofGlassCostCzk = Math.round(roofGlassAreaM2 * roofUnitRate) + glassOversizeSurchargeCzk;
  const wallGlassCostCzk = Math.round(wallGlassAreaM2 * wallUnitRate);
  const glazingCostCzk = roofGlassCostCzk + wallGlassCostCzk;

  // Připojovací spára ČSN 74 6077 (pozednice + 2x styk se zdí + parapet/práh)
  const wallPerimeterM = Math.round((wM + wingWM + 2 * dM) * 10) / 10;
  const connectionJointLengthM = Math.round((wM + wingWM + 2 * hRidgeM + wM * 0.4) * 10) / 10;
  const anchorCount = Math.max(12, Math.ceil(connectionJointLengthM / 0.55));
  const jointAndAnchorsCostCzk = Math.round(
    connectionJointLengthM * (rates.purenitRateCzkPerM + rates.epdmTapeRateCzkPerM + rates.vaporFoilRateCzkPerM) +
      anchorCount * rates.anchorRateCzkPerPcs,
  );

  const hardwareCostCzk = Math.round(
    rates.hardwareBaseCzk + params.frontSliderSashes * rates.sliderSashRateCzk,
  );

  const shapeComplexitySurcharge = shape !== 'rectangle' ? 14500 : 0;
  const fabricationAndInstallCostCzk = Math.round(
    rates.fabricationBaseCzk + floorAreaM2 * rates.installRateCzkPerM2 + shapeComplexitySurcharge,
  );

  const transportCostCzk = Math.round(
    rates.transportBaseCzk + (floorAreaM2 > 22 ? 2900 : 0) + (params.glassType === 'triple-vsg' ? 1800 : 0),
  );

  const baseCostCzk =
    aluminumCostCzk +
    finishSurchargeCzk +
    glazingCostCzk +
    jointAndAnchorsCostCzk +
    hardwareCostCzk +
    fabricationAndInstallCostCzk +
    transportCostCzk;

  const marginCzk = Math.round(baseCostCzk * (marginPercent / 100));
  const priceBeforeDiscountCzk = baseCostCzk + marginCzk;
  const discountCzk = Math.round(priceBeforeDiscountCzk * (discountPercent / 100));
  const subtotalExclVatCzk = Math.max(0, priceBeforeDiscountCzk - discountCzk);
  const vatCzk = Math.round(subtotalExclVatCzk * (vatPercent / 100));
  const totalInclVatCzk = subtotalExclVatCzk + vatCzk;

  const lineItems: CommercialLineItem[] = [
    {
      code: 'ALU-CORTIZO',
      titleCs: 'Hliníková konstrukce Cortizo (COR 70 / COR Roof / COR 4200)',
      specCs: `Slitina AW-6060 T66, ${params.rafterCount}× krokev, půdorys ${shape}`,
      quantity: aluminumWeightKg,
      unit: 'kg',
      unitPriceCzk: rates.aluminumRateCzkPerKg,
      totalExclVatCzk: aluminumCostCzk,
    },
    {
      code: 'SURF-RAL',
      titleCs: 'Povrchová úprava profilů',
      specCs: `${getFinishLabelCs(params.finish)} (+${finishSurchargePercent} % z ceny hliníku)`,
      quantity: 1,
      unit: 'kompl.',
      unitPriceCzk: finishSurchargeCzk,
      totalExclVatCzk: finishSurchargeCzk,
    },
    {
      code: 'GLS-ROOF',
      titleCs: `Střešní zasklení ${roofSpec.shortName}`,
      specCs: `${roofSpec.composition} (Ug ${roofSpec.ug} · g ${roofSpec.g}%)${glassOversizeSurchargeCzk > 0 ? ' + nadrozměr' : ''}`,
      quantity: roofGlassAreaM2,
      unit: 'm²',
      unitPriceCzk: roofUnitRate,
      totalExclVatCzk: roofGlassCostCzk,
    },
    {
      code: 'GLS-WALL',
      titleCs: `Stěnové zasklení ${wallSpec.shortName}`,
      specCs: `${wallSpec.composition} (Ug ${wallSpec.ug} · Lt ${wallSpec.lt}%)`,
      quantity: wallGlassAreaM2,
      unit: 'm²',
      unitPriceCzk: wallUnitRate,
      totalExclVatCzk: wallGlassCostCzk,
    },
    {
      code: 'JOINT-746077',
      titleCs: 'Připojovací spára ČSN 74 6077 & Kotvení',
      specCs: `Purenit podkladní hranol, EPDM páska, parotěsná fólie, ${anchorCount}× kotva`,
      quantity: connectionJointLengthM,
      unit: 'bm',
      unitPriceCzk: Math.round(jointAndAnchorsCostCzk / Math.max(1, connectionJointLengthM)),
      totalExclVatCzk: jointAndAnchorsCostCzk,
    },
    {
      code: 'HW-COR4200',
      titleCs: 'Kování, zámek Cortizo 301052 & pojezdy',
      specCs: `${params.frontSliderSashes}× posuvné křídlo COR 4200, panty Dr. Hahn, okapový žlab`,
      quantity: params.frontSliderSashes,
      unit: 'křídlo',
      unitPriceCzk: rates.sliderSashRateCzk,
      totalExclVatCzk: hardwareCostCzk,
    },
    {
      code: 'FAB-INST',
      titleCs: 'CNC výroba & odborná montáž na místě',
      specCs: `Řezání 45°/90°, doprava materiálu a montáž (${floorAreaM2} m²)`,
      quantity: floorAreaM2,
      unit: 'm²',
      unitPriceCzk: Math.round((fabricationAndInstallCostCzk + transportCostCzk) / Math.max(1, floorAreaM2)),
      totalExclVatCzk: fabricationAndInstallCostCzk + transportCostCzk,
    },
  ];

  return {
    floorAreaM2,
    roofGlassAreaM2,
    wallGlassAreaM2,
    aluminumWeightKg,
    wallPerimeterM,
    connectionJointLengthM,
    anchorCount,
    finishSurchargePercent,
    glassOversizeSurchargeCzk,
    aluminumCostCzk,
    finishSurchargeCzk,
    roofGlassCostCzk,
    wallGlassCostCzk,
    glazingCostCzk,
    jointAndAnchorsCostCzk,
    hardwareCostCzk,
    fabricationAndInstallCostCzk,
    transportCostCzk,
    baseCostCzk,
    marginPercent,
    marginCzk,
    priceBeforeDiscountCzk,
    discountPercent,
    discountCzk,
    subtotalExclVatCzk,
    vatPercent,
    vatCzk,
    totalInclVatCzk,
    eurRate: EUR_EXCHANGE_RATE_CZK,
    lineItems,
  };
}

export function formatCommercialMoney(
  czkAmount: number,
  currency: CommercialCurrency = 'CZK',
): string {
  const val =
    currency === 'EUR'
      ? Math.round((czkAmount / EUR_EXCHANGE_RATE_CZK) * 100) / 100
      : Math.round(czkAmount);
  return new Intl.NumberFormat('cs-CZ', {
    style: 'currency',
    currency,
    maximumFractionDigits: currency === 'EUR' ? 2 : 0,
  }).format(val);
}

/**
 * Vygeneruje samostatný tiskový HTML/PDF dokument klientské cenové nabídky
 * s vloženým snímkem 3D vizualizace, souhrnem norem ČSN a položkovým rozpočtem.
 */
export function buildClientQuoteHtmlDocument(input: {
  readonly quoteNumber: string;
  readonly projectName: string;
  readonly clientName: string;
  readonly companyName: string;
  readonly currency: CommercialCurrency;
  readonly params: WinterGardenParams;
  readonly pricing: CommercialPricingBreakdown;
  readonly viewportScreenshotDataUrl?: string | null;
  readonly csnSummaryLineCs?: string;
}): string {
  const {
    quoteNumber,
    projectName,
    clientName,
    companyName,
    currency,
    params,
    pricing,
    viewportScreenshotDataUrl,
    csnSummaryLineCs,
  } = input;

  const fmt = (v: number) => formatCommercialMoney(v, currency);
  const dateStr = new Date().toLocaleDateString('cs-CZ');
  const wallSpec = resolveIzosGlassSpec(params.glassTint, params.glassType, 'wall');
  const roofSpec = resolveIzosGlassSpec(params.roofGlassTint, params.glassType, 'roof');

  const escapeHtml = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const rowsHtml = pricing.lineItems
    .map(
      (item, idx) => `
      <tr>
        <td>${idx + 1}. <strong>${escapeHtml(item.titleCs)}</strong><br/><span class="muted">${escapeHtml(item.specCs)}</span></td>
        <td class="num">${item.quantity} ${escapeHtml(item.unit)}</td>
        <td class="num">${fmt(item.totalExclVatCzk)}</td>
      </tr>`,
    )
    .join('');

  const screenshotBlock = viewportScreenshotDataUrl
    ? `<div class="hero">
        <img src="${viewportScreenshotDataUrl}" alt="3D Vizualizace zimní zahrady Cortizo a IZOS" />
        <div class="hero-caption">3D Vizualizace navrhované sestavy — ${params.widthMm} × ${params.depthMm} mm (${pricing.floorAreaM2} m²), ${escapeHtml(getFinishLabelCs(params.finish))}</div>
      </div>`
    : '';

  return `<!doctype html>
<html lang="cs">
<head>
<meta charset="utf-8"/>
<title>Klientská cenová nabídka ${escapeHtml(quoteNumber)} — ${escapeHtml(projectName)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; padding: 28px; background: #fff; font-size: 12px; line-height: 1.45; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #0284c7; padding-bottom: 12px; margin-bottom: 16px; }
  .brand { font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #0284c7; }
  h1 { margin: 4px 0 6px; font-size: 21px; color: #0f172a; }
  .meta { text-align: right; font-family: monospace; font-size: 11px; color: #475569; }
  .hero { border: 1px solid #cbd5e1; border-radius: 4px; overflow: hidden; margin-bottom: 16px; background: #f8fafc; }
  .hero img { width: 100%; max-height: 290px; object-fit: cover; display: block; }
  .hero-caption { padding: 6px 10px; font-size: 10.5px; color: #334155; border-top: 1px solid #cbd5e1; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
  .kpi { border: 1px solid #cbd5e1; background: #f8fafc; padding: 8px 10px; }
  .kpi-label { font-size: 9.5px; text-transform: uppercase; color: #64748b; font-weight: 700; }
  .kpi-val { font-size: 13px; font-weight: 700; color: #0f172a; margin-top: 2px; font-family: monospace; }
  .norm-box { border: 1px solid #10b981; background: #ecfdf5; color: #065f46; padding: 8px 12px; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th, td { border: 1px solid #cbd5e1; padding: 7px 9px; text-align: left; vertical-align: top; }
  th { background: #0f172a; color: #fff; font-size: 11px; }
  .num { text-align: right; font-family: monospace; white-space: nowrap; }
  .muted { color: #64748b; font-size: 10.5px; }
  .totals { margin-left: auto; width: 320px; margin-top: 14px; border-top: 2px solid #0f172a; padding-top: 8px; font-family: monospace; }
  .totals-row { display: flex; justify-content: space-between; padding: 3px 0; }
  .totals-grand { font-size: 15px; font-weight: 700; color: #0284c7; border-top: 1px solid #cbd5e1; margin-top: 6px; padding-top: 6px; }
  .footer { margin-top: 20px; border-top: 1px solid #cbd5e1; padding-top: 8px; font-size: 10px; color: #64748b; display: flex; justify-content: space-between; }
  @media print { body { padding: 0; } .no-print { display: none; } }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">${escapeHtml(companyName || 'CORTIZO & IZOS ENGINEERING CZ')}</div>
      <h1>KLIENTSKÁ CENOVÁ NABÍDKA ${escapeHtml(quoteNumber)}</h1>
      <div>Zakázka: <strong>${escapeHtml(projectName)}</strong> · Zákazník: <strong>${escapeHtml(clientName)}</strong></div>
    </div>
    <div class="meta">
      <div>Datum vystavení: ${dateStr}</div>
      <div>Platnost nabídky: 30 dnů</div>
      <div>Měna: ${currency}</div>
    </div>
  </div>

  ${screenshotBlock}

  <div class="grid">
    <div class="kpi"><div class="kpi-label">Půdorys / Plocha</div><div class="kpi-val">${params.widthMm}×${params.depthMm} mm (${pricing.floorAreaM2} m²)</div></div>
    <div class="kpi"><div class="kpi-label">Výška H1 / H2</div><div class="kpi-val">${params.frontHeightMm} / ${params.ridgeHeightMm} mm</div></div>
    <div class="kpi"><div class="kpi-label">Střešní sklo IZOS</div><div class="kpi-val">${escapeHtml(roofSpec.shortName)} (Ug ${roofSpec.ug})</div></div>
    <div class="kpi"><div class="kpi-label">Stěnové sklo IZOS</div><div class="kpi-val">${escapeHtml(wallSpec.shortName)} (Ug ${wallSpec.ug})</div></div>
  </div>

  ${csnSummaryLineCs ? `<div class="norm-box"><strong>Souhrn ČSN / NSZ č. 283/2021 Sb.:</strong> ${escapeHtml(csnSummaryLineCs)}</div>` : ''}

  <table>
    <thead>
      <tr>
        <th>Položka a technická specifikace</th>
        <th class="num">Množství</th>
        <th class="num">Cena bez DPH</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
      ${pricing.marginPercent > 0 ? `<tr><td colspan="2" class="num muted">Obchodní režie a dodavatelská marže (${pricing.marginPercent} %)</td><td class="num">${fmt(pricing.marginCzk)}</td></tr>` : ''}
      ${pricing.discountPercent > 0 ? `<tr><td colspan="2" class="num muted">Klientská sleva (−${pricing.discountPercent} %)</td><td class="num">−${fmt(pricing.discountCzk)}</td></tr>` : ''}
    </tbody>
  </table>

  <div class="totals">
    <div class="totals-row"><span>Celkem bez DPH:</span><strong>${fmt(pricing.subtotalExclVatCzk)}</strong></div>
    <div class="totals-row"><span>DPH (${pricing.vatPercent} %):</span><span>${fmt(pricing.vatCzk)}</span></div>
    <div class="totals-row totals-grand"><span>CELKEM S DPH:</span><span>${fmt(pricing.totalInclVatCzk)}</span></div>
  </div>

  <div class="footer">
    <span>Systém: Cortizo COR 70 / COR 4200 / COR Roof · Zasklení: IZOS</span>
    <span>Vygenerováno v Cortizo &amp; IZOS CAD/CAM Studio</span>
  </div>
</body>
</html>`;
}
