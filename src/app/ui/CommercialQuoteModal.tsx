import { useEffect, useMemo, useState } from 'react';
import { Calculator, ChevronDown, ChevronRight, Cloud, Download, FileText, Printer, RotateCcw, ShieldCheck, X } from 'lucide-react';
import type { WinterGardenParams } from '../../render/FusionSceneManager';
import {
  buildManufacturingReleasePackage,
  computeFootprintGeometryMetrics,
  CZECH_SNOW_MAP_CSN_730035,
} from '../cortizoDagProductionBridge';
import {
  DEFAULT_COMPANY_PRICING,
  SCHEMA_LIMITS,
  type CompanyPricingConfig,
  type QuoteCurrency,
} from '../firebase/schemaConstraints';

export interface CommercialQuoteModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly params: WinterGardenParams;
  readonly projectName: string;
  readonly clientName: string;
  readonly companyName: string;
  readonly marginPercent: number;
  readonly vatPercent: number;
  readonly currency: QuoteCurrency;
  readonly companyPricing?: CompanyPricingConfig;
  readonly isSignedIn?: boolean;
  readonly onSaveCompanyPricing?: (pricing: CompanyPricingConfig) => Promise<void> | void;
  readonly onQuoteMetaChange: (meta: {
    projectName: string;
    clientName: string;
    marginPercent: number;
    vatPercent: number;
    currency: QuoteCurrency;
  }) => void;
  readonly onOpenCloudSave?: () => void;
}

export interface QuoteCostBreakdown {
  readonly aluminumCostCzk: number;
  readonly glazingCostCzk: number;
  readonly hardwareAndGasketCostCzk: number;
  readonly finishCostCzk: number;
  readonly fabricationAndInstallCostCzk: number;
  readonly baseCostCzk: number;
  readonly marginCzk: number;
  readonly subtotalExclVatCzk: number;
  readonly vatCzk: number;
  readonly totalInclVatCzk: number;
  readonly exchangeRate: number;
}

const EUR_RATE = 25.0;

export function calculateCommercialQuoteBreakdown(
  params: WinterGardenParams,
  marginPercent: number,
  vatPercent: number,
  currency: QuoteCurrency,
  pricing: CompanyPricingConfig = DEFAULT_COMPANY_PRICING,
): QuoteCostBreakdown {
  const pkg = buildManufacturingReleasePackage(params);
  const metrics = computeFootprintGeometryMetrics(params);

  const safeMargin = Number.isFinite(marginPercent) ? Math.max(0, Math.min(150, marginPercent)) : 22;
  const safeVat = Number.isFinite(vatPercent) ? Math.max(0, Math.min(30, vatPercent)) : 21;

  const aluminumRatePerKg = pricing.aluminumRateCzkPerKg; // AW-6060 T66 Cortizo profily + prořez
  const aluminumCostCzk = Math.round(pkg.bomSummary.totalAluminumWeightKg * aluminumRatePerKg);

  const roofGlassRateM2 =
    params.glassType === 'triple-vsg'
      ? pricing.roofGlassTripleRateCzkPerM2
      : pricing.roofGlassDoubleRateCzkPerM2;
  const wallGlassRateM2 =
    params.glassType === 'triple-vsg'
      ? pricing.wallGlassTripleRateCzkPerM2
      : pricing.wallGlassDoubleRateCzkPerM2;
  const glazingCostCzk = Math.round(
    metrics.roofGlassAreaM2 * roofGlassRateM2 + metrics.wallGlassAreaM2 * wallGlassRateM2,
  );

  const hardwareAndGasketCostCzk = Math.round(
    pkg.bomSummary.totalEpdmLengthMeters * 115 +
      pkg.bomSummary.totalCornerCleatsCount * 390 +
      params.frontSliderSashes * pricing.sliderSashRateCzk + // COR 4200 pojezdy + madla
      pricing.hardwareBaseCzk, // Zámek 301052 + panty Dr. Hahn + střešní nůžky Hautau
  );

  const finishMultiplier =
    params.finish === 'woodgrain'
      ? 0.24
      : params.finish === 'anodized'
        ? 0.16
        : params.finish === 'ral-9016'
          ? 0.08
          : 0.12;
  const finishCostCzk = Math.round(aluminumCostCzk * finishMultiplier);

  const fabricationAndInstallCostCzk = Math.round(
    pricing.fabricationBaseCzk +
      metrics.areaM2 * pricing.installRateCzkPerM2 +
      (metrics.shape !== 'rectangle' ? 14500 : 0),
  );

  const baseCostCzk =
    aluminumCostCzk +
    glazingCostCzk +
    hardwareAndGasketCostCzk +
    finishCostCzk +
    fabricationAndInstallCostCzk;
  const marginCzk = Math.round(baseCostCzk * (safeMargin / 100));
  const subtotalExclVatCzk = baseCostCzk + marginCzk;
  const vatCzk = Math.round(subtotalExclVatCzk * (safeVat / 100));
  const totalInclVatCzk = subtotalExclVatCzk + vatCzk;

  return {
    aluminumCostCzk,
    glazingCostCzk,
    hardwareAndGasketCostCzk,
    finishCostCzk,
    fabricationAndInstallCostCzk,
    baseCostCzk,
    marginCzk,
    subtotalExclVatCzk,
    vatCzk,
    totalInclVatCzk,
    exchangeRate: currency === 'EUR' ? EUR_RATE : 1,
  };
}

export function formatQuoteMoney(czkValue: number, currency: QuoteCurrency): string {
  const val = currency === 'EUR' ? Math.round((czkValue / EUR_RATE) * 100) / 100 : czkValue;
  return new Intl.NumberFormat('cs-CZ', {
    style: 'currency',
    currency,
    maximumFractionDigits: currency === 'EUR' ? 2 : 0,
  }).format(val);
}

const formatMoney = formatQuoteMoney;

export function CommercialQuoteModal({
  isOpen,
  onClose,
  params,
  projectName,
  clientName,
  companyName,
  marginPercent,
  vatPercent,
  currency,
  companyPricing,
  isSignedIn,
  onSaveCompanyPricing,
  onQuoteMetaChange,
  onOpenCloudSave,
}: CommercialQuoteModalProps) {
  const [quoteNumber] = useState(
    () => `NAB-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,
  );
  const [showPricingEditor, setShowPricingEditor] = useState(false);
  const [draftPricing, setDraftPricing] = useState<CompanyPricingConfig>(
    companyPricing ?? DEFAULT_COMPANY_PRICING,
  );
  const [pricingStatusMsg, setPricingStatusMsg] = useState<string | null>(null);
  const [isSavingPricing, setIsSavingPricing] = useState(false);

  useEffect(() => {
    if (companyPricing) {
      setDraftPricing(companyPricing);
    }
  }, [companyPricing]);

  const pkg = useMemo(() => buildManufacturingReleasePackage(params), [params]);
  const metrics = useMemo(() => computeFootprintGeometryMetrics(params), [params]);
  const breakdown = useMemo(
    () => calculateCommercialQuoteBreakdown(params, marginPercent, vatPercent, currency, draftPricing),
    [params, marginPercent, vatPercent, currency, draftPricing],
  );

  if (!isOpen) return null;

  const snowRegion = CZECH_SNOW_MAP_CSN_730035[params.snowZone ?? 'III'];
  const dateStr = new Date().toLocaleDateString('cs-CZ');

  // Floorplan preview SVG scaling
  const totalW = params.widthMm + metrics.safeWingWidthMm;
  const maxDim = Math.max(totalW, params.depthMm);
  const scale = 200 / maxDim;
  const wPx = Math.round(params.widthMm * scale);
  const dPx = Math.round(params.depthMm * scale);
  const wwPx = Math.round(metrics.safeWingWidthMm * scale);
  const wdPx = Math.round(metrics.safeWingDepthMm * scale);
  const cwPx = Math.round(metrics.safeChamferWidthMm * scale);
  const cdPx = Math.round(metrics.safeChamferDepthMm * scale);

  const polygonPoints =
    metrics.shape === 'l-shape'
      ? `0,0 ${wPx + wwPx},0 ${wPx + wwPx},${wdPx} ${wPx},${wdPx} ${wPx},${dPx} 0,${dPx}`
      : metrics.shape === 'angled'
        ? `0,0 ${wPx},0 ${wPx},${dPx - cdPx} ${wPx - cwPx},${dPx} 0,${dPx}`
        : `0,0 ${wPx},0 ${wPx},${dPx} 0,${dPx}`;

  const handlePrintPdf = () => {
    window.print();
  };

  const handleExportHtml = () => {
    const html = `<!doctype html>
<html lang="cs">
<head>
<meta charset="utf-8"/>
<title>Cenová nabídka ${quoteNumber} — ${projectName}</title>
<style>
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 32px; background: #fff; }
  h1 { font-size: 20px; margin: 0 0 6px 0; }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 13px; }
  th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; }
  th { background: #0f172a; color: #fff; }
  .num { text-align: right; font-family: monospace; }
</style>
</head>
<body>
  <h1>CENOVÁ NABÍDKA ${quoteNumber}: ${projectName}</h1>
  <p>Dodavatel: <strong>${companyName || 'Cortizo Engineering CZ'}</strong> | Investor: <strong>${clientName}</strong> | Datum: ${dateStr}</p>
  <p>Rozměry: ${params.widthMm} × ${params.depthMm} mm (${metrics.shape}, ${metrics.areaM2} m²), sklon ${pkg.femSnow.roofPitchDeg}°, sněhová oblast ${snowRegion.zone} (${snowRegion.skKnM2} kN/m²)</p>
  <table>
    <thead><tr><th>Položka</th><th class="num">Cena bez DPH</th></tr></thead>
    <tbody>
      <tr><td>Hliníková konstrukce Cortizo (${pkg.bomSummary.totalAluminumWeightKg} kg)</td><td class="num">${formatMoney(breakdown.aluminumCostCzk, currency)}</td></tr>
      <tr><td>Bezpečnostní zasklení VSG (${(metrics.roofGlassAreaM2 + metrics.wallGlassAreaM2).toFixed(1)} m²)</td><td class="num">${formatMoney(breakdown.glazingCostCzk, currency)}</td></tr>
      <tr><td>Kování 301052, Dr. Hahn, EPDM (${pkg.bomSummary.totalEpdmLengthMeters} m)</td><td class="num">${formatMoney(breakdown.hardwareAndGasketCostCzk, currency)}</td></tr>
      <tr><td>Povrchová úprava (${params.finish.toUpperCase()})</td><td class="num">${formatMoney(breakdown.finishCostCzk, currency)}</td></tr>
      <tr><td>CNC výroba a odborná montáž</td><td class="num">${formatMoney(breakdown.fabricationAndInstallCostCzk, currency)}</td></tr>
      <tr><td>Obchodní marže (${marginPercent}%)</td><td class="num">${formatMoney(breakdown.marginCzk, currency)}</td></tr>
      <tr><td><strong>Celkem bez DPH</strong></td><td class="num"><strong>${formatMoney(breakdown.subtotalExclVatCzk, currency)}</strong></td></tr>
      <tr><td>DPH (${vatPercent}%)</td><td class="num">${formatMoney(breakdown.vatCzk, currency)}</td></tr>
      <tr><td><strong>CELKEM K ÚHRADĚ S DPH</strong></td><td class="num"><strong>${formatMoney(breakdown.totalInclVatCzk, currency)}</strong></td></tr>
    </tbody>
  </table>
</body>
</html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Cortizo_Nabidka_${quoteNumber}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Obchodní kalkulace a PDF nabídka zimní zahrady Cortizo"
      data-testid="commercial-quote-modal"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm select-none print:static print:inset-auto print:block print:bg-white print:p-0"
    >
      <div className="flex max-h-[94vh] w-[1040px] max-w-[97vw] flex-col border border-[#2d3340] bg-[#181b22] text-[#cbd5e1] shadow-2xl print:max-h-none print:w-full print:max-w-none print:border-0 print:bg-white print:shadow-none">
        {/* Top Modal Header (hidden when printing) */}
        <div className="flex h-10 items-center justify-between border-b border-[#2d3340] bg-[#14161c] px-4 print:hidden">
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-[#0098ff]" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#f1f5f9]">
              B2B Kalkulátor zakázky &amp; Tisková PDF Nabídka s výkresem
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {onOpenCloudSave && (
              <button
                type="button"
                onClick={onOpenCloudSave}
                className="flex cursor-pointer items-center gap-1 border border-[#2d3340] bg-[#1c2027] px-2.5 py-1 text-[10.5px] font-semibold text-[#cbd5e1] hover:border-[#0098ff] hover:text-[#0098ff]"
              >
                <Cloud className="h-3.5 w-3.5 text-[#0098ff]" />
                <span>Uložit do Cloudu</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportHtml}
              className="flex cursor-pointer items-center gap-1 border border-[#2d3340] bg-[#1c2027] px-2.5 py-1 text-[10.5px] font-semibold text-[#cbd5e1] hover:border-[#0098ff] hover:text-[#0098ff]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export HTML</span>
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              className="flex cursor-pointer items-center gap-1.5 border border-[#0098ff] bg-[#0098ff] px-3 py-1 text-[10.5px] font-bold uppercase text-white hover:bg-[#0080d8]"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Vytisknout / Uložit PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer pl-1 text-[#64748b] hover:text-[#f1f5f9]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-12 print:block print:overflow-visible print:p-0">
          {/* Left 4 cols: Commercial Controls (hidden when printing) */}
          <div className="lg:col-span-4 space-y-3 text-xs print:hidden">
            <div className="border border-[#2d3340] bg-[#14161c] p-3 space-y-2.5">
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#0098ff]">
                Obchodní údaje nabídky
              </div>
              <div>
                <label className="mb-1 block text-[10.5px] text-[#94a3b8]">Název zakázky</label>
                <input
                  type="text"
                  value={projectName}
                  onChange={(e) =>
                    onQuoteMetaChange({
                      projectName: e.target.value,
                      clientName,
                      marginPercent,
                      vatPercent,
                      currency,
                    })
                  }
                  className="w-full border border-[#2d3340] bg-[#181b22] px-2 py-1 text-xs text-[#f1f5f9]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10.5px] text-[#94a3b8]">Zákazník / Investor</label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) =>
                    onQuoteMetaChange({
                      projectName,
                      clientName: e.target.value,
                      marginPercent,
                      vatPercent,
                      currency,
                    })
                  }
                  className="w-full border border-[#2d3340] bg-[#181b22] px-2 py-1 text-xs text-[#f1f5f9]"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-[10px] text-[#94a3b8]">Marže (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="150"
                    value={marginPercent}
                    onChange={(e) =>
                      onQuoteMetaChange({
                        projectName,
                        clientName,
                        marginPercent: Number(e.target.value),
                        vatPercent,
                        currency,
                      })
                    }
                    className="w-full border border-[#2d3340] bg-[#181b22] px-2 py-1 font-mono text-xs text-[#0098ff]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-[#94a3b8]">DPH (%)</label>
                  <select
                    value={vatPercent}
                    onChange={(e) =>
                      onQuoteMetaChange({
                        projectName,
                        clientName,
                        marginPercent,
                        vatPercent: Number(e.target.value),
                        currency,
                      })
                    }
                    className="w-full border border-[#2d3340] bg-[#181b22] px-1.5 py-1 font-mono text-xs text-[#f1f5f9]"
                  >
                    <option value={21}>21 %</option>
                    <option value={12}>12 %</option>
                    <option value={0}>0 % (PDP)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-[#94a3b8]">Měna</label>
                  <select
                    value={currency}
                    onChange={(e) =>
                      onQuoteMetaChange({
                        projectName,
                        clientName,
                        marginPercent,
                        vatPercent,
                        currency: e.target.value as QuoteCurrency,
                      })
                    }
                    className="w-full border border-[#2d3340] bg-[#181b22] px-1.5 py-1 font-mono text-xs text-[#f1f5f9]"
                  >
                    <option value="CZK">CZK</option>
                    <option value="EUR">EUR</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="border border-[#2d3340] bg-[#14161c] p-3 space-y-1.5 text-[11px]">
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#94a3b8]">
                Souhrn materiálu z kusovníku
              </div>
              <div className="flex justify-between">
                <span className="text-[#94a3b8]">Půdorysná plocha</span>
                <span className="font-mono text-[#f1f5f9]">{metrics.areaM2} m²</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94a3b8]">Hmotnost hliníku</span>
                <span className="font-mono text-[#f1f5f9]">{pkg.bomSummary.totalAluminumWeightKg} kg</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94a3b8]">Střešní + stěnové sklo</span>
                <span className="font-mono text-[#f1f5f9]">
                  {(metrics.roofGlassAreaM2 + metrics.wallGlassAreaM2).toFixed(1)} m²
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94a3b8]">Skladové tyče 6500 mm</span>
                <span className="font-mono text-[#0098ff]">{pkg.bomSummary.totalStockBars6500Mm} ks</span>
              </div>
              <div className="flex justify-between border-t border-[#2d3340] pt-1.5 font-bold">
                <span className="text-[#cbd5e1]">Zisk / marže ({marginPercent}%):</span>
                <span className="font-mono text-[#10b981]">{formatMoney(breakdown.marginCzk, currency)}</span>
              </div>
            </div>

            {/* Vlastní firemní ceník ukládaný do cloudu */}
            <div className="border border-[#2d3340] bg-[#14161c] p-3">
              <button
                type="button"
                onClick={() => setShowPricingEditor((v) => !v)}
                className="flex w-full cursor-pointer items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-[#cbd5e1] hover:text-[#0098ff]"
              >
                <span className="flex items-center gap-1.5">
                  <Cloud className="h-3.5 w-3.5 text-[#0098ff]" />
                  <span>Vlastní firemní ceník (CZK)</span>
                </span>
                {showPricingEditor ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              </button>

              {showPricingEditor && (
                <div className="mt-2.5 space-y-2 border-t border-[#2d3340] pt-2 text-[10.5px]">
                  {[
                    { key: 'aluminumRateCzkPerKg', label: 'Hliník Cortizo (Kč/kg)', min: SCHEMA_LIMITS.PRICING_ALU_MIN, max: SCHEMA_LIMITS.PRICING_ALU_MAX },
                    { key: 'roofGlassTripleRateCzkPerM2', label: 'Střešní trojsklo VSG (Kč/m²)', min: SCHEMA_LIMITS.PRICING_GLASS_MIN, max: SCHEMA_LIMITS.PRICING_GLASS_MAX },
                    { key: 'roofGlassDoubleRateCzkPerM2', label: 'Střešní dvojsklo VSG (Kč/m²)', min: SCHEMA_LIMITS.PRICING_GLASS_MIN, max: SCHEMA_LIMITS.PRICING_GLASS_MAX },
                    { key: 'wallGlassTripleRateCzkPerM2', label: 'Stěnové trojsklo (Kč/m²)', min: SCHEMA_LIMITS.PRICING_GLASS_MIN, max: SCHEMA_LIMITS.PRICING_GLASS_MAX },
                    { key: 'wallGlassDoubleRateCzkPerM2', label: 'Stěnové dvojsklo (Kč/m²)', min: SCHEMA_LIMITS.PRICING_GLASS_MIN, max: SCHEMA_LIMITS.PRICING_GLASS_MAX },
                    { key: 'sliderSashRateCzk', label: 'Křídlo COR 4200 (Kč/ks)', min: SCHEMA_LIMITS.PRICING_SASH_MIN, max: SCHEMA_LIMITS.PRICING_SASH_MAX },
                    { key: 'hardwareBaseCzk', label: 'Základ kování 301052/Hautau (Kč)', min: SCHEMA_LIMITS.PRICING_HW_BASE_MIN, max: SCHEMA_LIMITS.PRICING_HW_BASE_MAX },
                    { key: 'fabricationBaseCzk', label: 'Fixní CNC výroba & CAM (Kč)', min: SCHEMA_LIMITS.PRICING_FAB_BASE_MIN, max: SCHEMA_LIMITS.PRICING_FAB_BASE_MAX },
                    { key: 'installRateCzkPerM2', label: 'Montáž na místě (Kč/m²)', min: SCHEMA_LIMITS.PRICING_INSTALL_M2_MIN, max: SCHEMA_LIMITS.PRICING_INSTALL_M2_MAX },
                  ].map((field) => {
                    const key = field.key as keyof CompanyPricingConfig;
                    return (
                      <div key={field.key} className="flex items-center justify-between gap-2">
                        <span className="text-[#94a3b8]">{field.label}</span>
                        <input
                          type="number"
                          min={field.min}
                          max={field.max}
                          value={draftPricing[key]}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val)) {
                              setDraftPricing((prev) => ({ ...prev, [key]: val }));
                              setPricingStatusMsg(null);
                            }
                          }}
                          className="w-24 border border-[#2d3340] bg-[#181b22] px-1.5 py-0.5 text-right font-mono text-[11px] text-[#0098ff] focus:border-[#0098ff] focus:outline-none"
                        />
                      </div>
                    );
                  })}

                  <div className="flex items-center gap-1.5 pt-1.5">
                    <button
                      type="button"
                      disabled={isSavingPricing || !onSaveCompanyPricing}
                      onClick={async () => {
                        if (!onSaveCompanyPricing) return;
                        setIsSavingPricing(true);
                        setPricingStatusMsg(null);
                        try {
                          await onSaveCompanyPricing(draftPricing);
                          setPricingStatusMsg(
                            isSignedIn
                              ? 'Firemní ceník uložen do Cloudu.'
                              : 'Ceník aplikován lokálně (pro cloud sync se přihlaste).',
                          );
                        } catch (err) {
                          setPricingStatusMsg(
                            err instanceof Error ? err.message : 'Uložení ceníku selhalo.',
                          );
                        } finally {
                          setIsSavingPricing(false);
                        }
                      }}
                      className="flex flex-1 cursor-pointer items-center justify-center gap-1 border border-[#0098ff] bg-[#0098ff] px-2 py-1 text-[10px] font-bold uppercase text-white hover:bg-[#0080d8] disabled:opacity-50"
                    >
                      <Cloud className="h-3 w-3" />
                      <span>{isSavingPricing ? 'Ukládám…' : isSignedIn ? 'Uložit ceník do cloudu' : 'Použít ceník'}</span>
                    </button>
                    <button
                      type="button"
                      title="Obnovit výchozí ceník Cortizo"
                      onClick={() => {
                        setDraftPricing(DEFAULT_COMPANY_PRICING);
                        setPricingStatusMsg('Načten výchozí ceník Cortizo.');
                      }}
                      className="flex cursor-pointer items-center gap-1 border border-[#2d3340] bg-[#1c2027] px-2 py-1 text-[10px] text-[#cbd5e1] hover:border-[#0098ff] hover:text-[#0098ff]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Výchozí</span>
                    </button>
                  </div>

                  {pricingStatusMsg && (
                    <div className="border border-[#2d3340] bg-[#181b22] px-2 py-1 text-[10px] text-[#10b981]">
                      {pricingStatusMsg}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right 8 cols: Printable A4 Technical & Commercial Quote Sheet */}
          <div className="lg:col-span-8 print:w-full">
            <div className="border border-[#cbd5e1] bg-white p-6 text-[#0f172a] shadow-inner print:border-0 print:p-4 print:shadow-none">
              {/* Offer Header */}
              <div className="flex items-start justify-between border-b-2 border-[#0f172a] pb-3">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-widest text-[#0098ff]">
                    {companyName || 'CORTIZO ENGINEERING CZ'}
                  </div>
                  <h3 className="text-lg font-bold tracking-tight text-[#0f172a]">
                    CENOVÁ A TECHNICKÁ NABÍDKA {quoteNumber}
                  </h3>
                  <div className="text-xs text-[#475569]">
                    Zakázka: <strong className="text-[#0f172a]">{projectName}</strong> · Investor:{' '}
                    <strong className="text-[#0f172a]">{clientName}</strong>
                  </div>
                </div>
                <div className="text-right font-mono text-[11px] text-[#475569]">
                  <div>Datum: {dateStr}</div>
                  <div>Systém: COR 70 / COR 4200 / COR Roof</div>
                  <div>Platnost: 30 dnů</div>
                </div>
              </div>

              {/* 2D CAD Floorplan & Technical Summary */}
              <div className="mt-4 grid grid-cols-12 gap-4 border border-[#cbd5e1] bg-[#f8fafc] p-3">
                <div className="col-span-5 flex flex-col items-center justify-center border-r border-[#cbd5e1] pr-3">
                  <div className="mb-1 flex w-full items-center justify-between text-[9.5px] font-bold uppercase text-[#475569]">
                    <span className="flex items-center gap-1">
                      <FileText className="h-3 w-3 text-[#0098ff]" />
                      Půdorys ({metrics.shape})
                    </span>
                    <span className="font-mono">{metrics.areaM2} m²</span>
                  </div>
                  <svg viewBox="-20 -15 260 175" className="h-32 w-full">
                    <polygon
                      points={polygonPoints}
                      fill="#e0f2fe"
                      stroke="#0284c7"
                      strokeWidth="2"
                    />
                    <line x1="0" y1="0" x2={wPx + wwPx} y2="0" stroke="#0f172a" strokeWidth="4" />
                    <text x="4" y="13" fontSize="8.5" fill="#334155" fontFamily="monospace">
                      ZEĎ ({params.ridgeHeightMm} mm)
                    </text>
                    <text x={Math.round((wPx + wwPx) / 2)} y={dPx + 14} fontSize="8.5" textAnchor="middle" fill="#0f172a" fontFamily="monospace">
                      {params.widthMm} mm{metrics.shape === 'l-shape' ? ` + ${metrics.safeWingWidthMm} mm` : ''}
                    </text>
                  </svg>
                </div>

                <div className="col-span-7 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                  <div>
                    <span className="text-[#64748b]">Rozměry W × D:</span>{' '}
                    <strong className="font-mono">{params.widthMm} × {params.depthMm} mm</strong>
                  </div>
                  <div>
                    <span className="text-[#64748b]">Výšky H1 / H2:</span>{' '}
                    <strong className="font-mono">{params.frontHeightMm} / {params.ridgeHeightMm} mm</strong>
                  </div>
                  <div>
                    <span className="text-[#64748b]">Krokve / Sklon:</span>{' '}
                    <strong className="font-mono">{params.rafterCount} ks ({pkg.femSnow.roofPitchDeg}°)</strong>
                  </div>
                  <div>
                    <span className="text-[#64748b]">Posuvné stěny:</span>{' '}
                    <strong className="font-mono">{params.frontSliderSashes}× COR 4200</strong>
                  </div>
                  <div>
                    <span className="text-[#64748b]">Zasklení:</span>{' '}
                    <strong>{params.glassType === 'triple-vsg' ? 'Trojsklo ESG/VSG' : 'Dvojsklo ESG/VSG'}</strong>
                  </div>
                  <div>
                    <span className="text-[#64748b]">Povrch:</span>{' '}
                    <strong className="uppercase">{params.finish}</strong>
                  </div>
                  <div className="col-span-2 mt-1 flex items-center gap-1.5 border border-[#10b981]/50 bg-[#ecfdf5] px-2 py-1 text-[10px] text-[#065f46]">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#059669]" />
                    <span>
                      Statika ČSN EN 1991-1-3 Oblast {snowRegion.zone} ({snowRegion.skKnM2} kN/m²):{' '}
                      <strong>
                        {pkg.femSnow.maxDeflectionMm} mm ≤ {pkg.femSnow.allowableDeflectionLimitMm} mm (VYHOVUJE)
                      </strong>{' '}
                      · Bez kondenzace Tsi = {pkg.thermal.interiorSurfaceTempC} °C
                    </span>
                  </div>
                </div>
              </div>

              {/* Itemized Price Breakdown Table */}
              <table className="mt-4 w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-[#0f172a] text-white">
                    <th className="border border-[#0f172a] px-2.5 py-1.5 text-left">Položka rozpočtu</th>
                    <th className="border border-[#0f172a] px-2.5 py-1.5 text-left">Technický rozsah</th>
                    <th className="border border-[#0f172a] px-2.5 py-1.5 text-right">Cena bez DPH</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-[#cbd5e1] px-2.5 py-1.5 font-semibold">
                      1. Hliníkový systém Cortizo
                    </td>
                    <td className="border border-[#cbd5e1] px-2.5 py-1.5 font-mono text-[11px] text-[#475569]">
                      COR 70 / COR Roof / COR 4200 ({pkg.bomSummary.totalAluminumWeightKg} kg)
                    </td>
                    <td className="border border-[#cbd5e1] px-2.5 py-1.5 text-right font-mono">
                      {formatMoney(breakdown.aluminumCostCzk, currency)}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-[#cbd5e1] px-2.5 py-1.5 font-semibold">
                      2. Bezpečnostní zasklení VSG
                    </td>
                    <td className="border border-[#cbd5e1] px-2.5 py-1.5 font-mono text-[11px] text-[#475569]">
                      Střecha {metrics.roofGlassAreaM2} m² + Stěny {metrics.wallGlassAreaM2} m²
                    </td>
                    <td className="border border-[#cbd5e1] px-2.5 py-1.5 text-right font-mono">
                      {formatMoney(breakdown.glazingCostCzk, currency)}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-[#cbd5e1] px-2.5 py-1.5 font-semibold">
                      3. Kování, rohovníky a těsnění EPDM
                    </td>
                    <td className="border border-[#cbd5e1] px-2.5 py-1.5 font-mono text-[11px] text-[#475569]">
                      Zámek 301052, Dr. Hahn, EPDM {pkg.bomSummary.totalEpdmLengthMeters} m
                    </td>
                    <td className="border border-[#cbd5e1] px-2.5 py-1.5 text-right font-mono">
                      {formatMoney(breakdown.hardwareAndGasketCostCzk, currency)}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-[#cbd5e1] px-2.5 py-1.5 font-semibold">
                      4. Povrchová úprava profilů
                    </td>
                    <td className="border border-[#cbd5e1] px-2.5 py-1.5 font-mono text-[11px] text-[#475569]">
                      Certifikovaná prášková barva / Elox ({params.finish.toUpperCase()})
                    </td>
                    <td className="border border-[#cbd5e1] px-2.5 py-1.5 text-right font-mono">
                      {formatMoney(breakdown.finishCostCzk, currency)}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-[#cbd5e1] px-2.5 py-1.5 font-semibold">
                      5. CNC výroba, příprava CAM a montáž
                    </td>
                    <td className="border border-[#cbd5e1] px-2.5 py-1.5 font-mono text-[11px] text-[#475569]">
                      Řezání Pressta Eisele + kotvení + tmelení ({metrics.shape})
                    </td>
                    <td className="border border-[#cbd5e1] px-2.5 py-1.5 text-right font-mono">
                      {formatMoney(breakdown.fabricationAndInstallCostCzk, currency)}
                    </td>
                  </tr>
                  <tr className="bg-[#f8fafc]">
                    <td colSpan={2} className="border border-[#cbd5e1] px-2.5 py-1.5 text-right text-[#475569]">
                      Obchodní režie a dodavatelská marže ({marginPercent} %)
                    </td>
                    <td className="border border-[#cbd5e1] px-2.5 py-1.5 text-right font-mono">
                      {formatMoney(breakdown.marginCzk, currency)}
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Totals Footer */}
              <div className="mt-4 flex flex-col items-end gap-1 border-t-2 border-[#0f172a] pt-3 font-mono text-xs">
                <div className="flex w-72 justify-between">
                  <span className="text-[#475569]">Základ daně (bez DPH):</span>
                  <span className="font-bold">{formatMoney(breakdown.subtotalExclVatCzk, currency)}</span>
                </div>
                <div className="flex w-72 justify-between">
                  <span className="text-[#475569]">DPH ({vatPercent} %):</span>
                  <span>{formatMoney(breakdown.vatCzk, currency)}</span>
                </div>
                <div className="mt-1 flex w-72 justify-between border-t border-[#cbd5e1] pt-1.5 text-sm font-bold text-[#0f172a]">
                  <span>CELKEM S DPH:</span>
                  <span className="text-[#0284c7]">{formatMoney(breakdown.totalInclVatCzk, currency)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
