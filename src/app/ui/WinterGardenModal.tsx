import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Sliders, X } from 'lucide-react';
import type { WinterGardenParams } from '../../render/FusionSceneManager';
import {
  IZOS_GLASS_CATALOG,
  VIEWPORT_THEMES,
  resolveIzosGlassSpec,
  resolveViewportThemeSpec,
  type IzosGlassId,
  type ViewportThemeId,
} from '../../render/izoGlassCatalog';
import { computeFootprintGeometryMetrics } from '../cortizoDagProductionBridge';
import {
  CORTIZO_WINTER_GARDEN_PRESETS,
  resolveCortizoSeriesWithAutoUpgrade,
  type CortizoPerimeterSeries,
} from '../fusion360CortizoPythonGenerator';
import {
  CZECH_DISTRICTS_SNOW_DATABASE,
  recommendOptimalStructureForDistrict,
} from '../czechSnowDistricts';

export interface WinterGardenModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly currentParams: WinterGardenParams;
  readonly onApplyParams: (params: WinterGardenParams) => void;
}

export function WinterGardenModal({
  isOpen,
  onClose,
  currentParams,
  onApplyParams,
}: WinterGardenModalProps) {
  const [params, setParams] = useState<WinterGardenParams>(currentParams);
  const [requestedSeries, setRequestedSeries] = useState<CortizoPerimeterSeries>('COR 70');

  useEffect(() => {
    if (isOpen) {
      setParams(currentParams);
    }
  }, [isOpen, currentParams]);

  if (!isOpen) return null;

  const deltaH = params.ridgeHeightMm - params.frontHeightMm;
  const pitchDeg = Math.round(((Math.atan2(deltaH, params.depthMm) * 180) / Math.PI) * 10) / 10;
  const rafterSpacing = Math.round(params.widthMm / Math.max(1, params.rafterCount - 1));
  const upgradeInfo = resolveCortizoSeriesWithAutoUpgrade(requestedSeries, params);
  const spanNeedsCenterPost = params.widthMm > 5000;
  const footprintMetrics = computeFootprintGeometryMetrics(params);
  const wallGlassSpec = resolveIzosGlassSpec(params.glassTint, params.glassType, 'wall');
  const roofGlassSpec = resolveIzosGlassSpec(params.roofGlassTint, params.glassType, 'roof');
  const activeThemeSpec = resolveViewportThemeSpec(params.viewportTheme);
  const totalGlassWeightKg = Math.round(
    footprintMetrics.wallGlassAreaM2 * wallGlassSpec.weightKgM2 +
      footprintMetrics.roofGlassAreaM2 * roofGlassSpec.weightKgM2,
  );

  const handleSave = () => {
    // Automatický upgrade řady při překročení limitů + dopočet minimálního spádu / počtu krokví
    const nextRafters =
      params.widthMm > 5500 && params.rafterCount < 7 ? 7 : params.rafterCount;
    onApplyParams({
      ...params,
      rafterCount: nextRafters,
    });
    if (upgradeInfo.upgraded) {
      setRequestedSeries(upgradeInfo.resolvedSeries);
    }
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wg-title"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm select-none"
    >
      <div className="relative flex max-h-[90vh] w-[680px] flex-col border border-[#2d3340] bg-[#181b22] text-[#cbd5e1] shadow-2xl">
        {/* Záhlaví ve stylu Fusion 360 Dark Dialog */}
        <div className="flex h-10 items-center justify-between border-b border-[#2d3340] bg-[#14161c] px-4">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[#0098ff]" />
            <h2 id="wg-title" className="text-xs font-bold uppercase tracking-wider text-[#f1f5f9]">
              Parametrický konfigurátor Cortizo (Automatická kontrola limitů)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer text-[#64748b] hover:text-[#f1f5f9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tělo formuláře */}
        <div className="flex-1 overflow-y-auto p-5 text-xs space-y-4">
          {/* 0. Správa presetů */}
          <div>
            <h3 className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-[#94a3b8]">
              0. Rychlé tovární presety Cortizo
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {CORTIZO_WINTER_GARDEN_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setParams(preset.params);
                    setRequestedSeries(preset.series);
                  }}
                  className="cursor-pointer border border-[#2d3340] bg-[#14161c] px-2.5 py-1.5 text-left text-[10.5px] font-medium text-[#cbd5e1] transition-colors hover:border-[#0098ff] hover:text-[#0098ff]"
                >
                  {preset.nameCs}
                </button>
              ))}
            </div>
          </div>

          {/* 1. Hlavní rozměry */}
          <div>
            <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-[#94a3b8]">
              1. Celkové rozměry konstrukce (mm)
            </h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] text-[#94a3b8]">Šířka (W mm)</label>
                <input
                  type="number"
                  min="2000"
                  max="12000"
                  step="100"
                  value={params.widthMm}
                  onChange={(e) => setParams({ ...params, widthMm: Number(e.target.value) })}
                  className="w-full border border-[#2d3340] bg-[#14161c] px-2 py-1.5 font-mono text-xs tabular-nums text-[#f1f5f9] focus:border-[#0098ff] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#94a3b8]">Hloubka (D mm)</label>
                <input
                  type="number"
                  min="1500"
                  max="6000"
                  step="100"
                  value={params.depthMm}
                  onChange={(e) => setParams({ ...params, depthMm: Number(e.target.value) })}
                  className="w-full border border-[#2d3340] bg-[#14161c] px-2 py-1.5 font-mono text-xs tabular-nums text-[#f1f5f9] focus:border-[#0098ff] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#94a3b8]">Přední výška (mm)</label>
                <input
                  type="number"
                  min="1800"
                  max="3500"
                  step="50"
                  value={params.frontHeightMm}
                  onChange={(e) => setParams({ ...params, frontHeightMm: Number(e.target.value) })}
                  className="w-full border border-[#2d3340] bg-[#14161c] px-2 py-1.5 font-mono text-xs tabular-nums text-[#f1f5f9] focus:border-[#0098ff] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#94a3b8]">Výška hřebene (mm)</label>
                <input
                  type="number"
                  min="2200"
                  max="4500"
                  step="50"
                  value={params.ridgeHeightMm}
                  onChange={(e) => setParams({ ...params, ridgeHeightMm: Number(e.target.value) })}
                  className="w-full border border-[#2d3340] bg-[#14161c] px-2 py-1.5 font-mono text-xs tabular-nums text-[#f1f5f9] focus:border-[#0098ff] focus:outline-none"
                />
              </div>
            </div>

            {/* Vypočtený sklon střechy & rozteč */}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border border-[#2d3340] bg-[#14161c] px-3 py-2 text-[11px] text-[#94a3b8]">
              <span>
                Vypočtený sklon střechy:{' '}
                <strong className={`font-mono ${pitchDeg < 5 ? 'text-red-400' : 'text-[#0098ff]'}`}>
                  {pitchDeg}°
                </strong>{' '}
                {pitchDeg < 5 ? '(CHYBA: Min. doporučený sklon 5°)' : '(Optimální)'}
              </span>
              <span>
                Rozteč krokví: <strong className="font-mono text-[#f1f5f9]">{rafterSpacing} mm</strong>
              </span>
              {spanNeedsCenterPost && (
                <span className="text-amber-400 font-semibold">
                  + Automatický středový statický sloupek (&gt;5 m)
                </span>
              )}
            </div>

            {/* Atypický půdorys (Obdélník / L-tvar / Zkosený roh) */}
            <div className="mt-3 border border-[#2d3340] bg-[#14161c] p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wide text-[#94a3b8]">
                  Tvar půdorysu sestavy
                </span>
                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: 'rectangle', label: 'Obdélník' },
                      { id: 'l-shape', label: 'Půdorys do L' },
                      { id: 'angled', label: 'Zkosený roh' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setParams({
                          ...params,
                          footprintShape: opt.id,
                          wingWidthMm: params.wingWidthMm ?? 2200,
                          wingDepthMm: params.wingDepthMm ?? Math.round(params.depthMm * 0.65),
                          chamferWidthMm: params.chamferWidthMm ?? 1100,
                          chamferDepthMm: params.chamferDepthMm ?? 1100,
                        })
                      }
                      className={`cursor-pointer border px-2.5 py-1 text-[10.5px] font-bold ${
                        (params.footprintShape ?? 'rectangle') === opt.id
                          ? 'border-[#0098ff] bg-[#0098ff] text-white'
                          : 'border-[#2d3340] bg-[#181b22] text-[#94a3b8] hover:text-[#f1f5f9]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {(params.footprintShape ?? 'rectangle') === 'l-shape' && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="mb-1 block text-[10.5px] text-[#94a3b8]">Šířka L-křídla (mm)</label>
                    <input
                      type="number"
                      min="1200"
                      max="6000"
                      step="100"
                      value={params.wingWidthMm ?? 2200}
                      onChange={(e) => setParams({ ...params, wingWidthMm: Number(e.target.value) })}
                      className="w-full border border-[#2d3340] bg-[#181b22] px-2 py-1 font-mono text-xs text-[#f1f5f9]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10.5px] text-[#94a3b8]">Hloubka L-křídla (mm)</label>
                    <input
                      type="number"
                      min="1000"
                      max={params.depthMm}
                      step="100"
                      value={params.wingDepthMm ?? Math.round(params.depthMm * 0.65)}
                      onChange={(e) => setParams({ ...params, wingDepthMm: Number(e.target.value) })}
                      className="w-full border border-[#2d3340] bg-[#181b22] px-2 py-1 font-mono text-xs text-[#f1f5f9]"
                    />
                  </div>
                </div>
              )}

              {(params.footprintShape ?? 'rectangle') === 'angled' && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="mb-1 block text-[10.5px] text-[#94a3b8]">Šířka zkosení (mm)</label>
                    <input
                      type="number"
                      min="400"
                      max={Math.max(500, params.widthMm - 1500)}
                      step="50"
                      value={params.chamferWidthMm ?? 1100}
                      onChange={(e) => setParams({ ...params, chamferWidthMm: Number(e.target.value) })}
                      className="w-full border border-[#2d3340] bg-[#181b22] px-2 py-1 font-mono text-xs text-[#f1f5f9]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10.5px] text-[#94a3b8]">Hloubka zkosení (mm)</label>
                    <input
                      type="number"
                      min="400"
                      max={Math.max(500, params.depthMm - 600)}
                      step="50"
                      value={params.chamferDepthMm ?? 1100}
                      onChange={(e) => setParams({ ...params, chamferDepthMm: Number(e.target.value) })}
                      className="w-full border border-[#2d3340] bg-[#181b22] px-2 py-1 font-mono text-xs text-[#f1f5f9]"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 2. Výběr obvodové řady Cortizo & Auto-upgrade */}
          <div>
            <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-[#94a3b8]">
              2. Profilová řada Cortizo (COR 70 HO blokován)
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[11px] text-[#94a3b8]">Zvolený obvodový systém</label>
                <select
                  value={requestedSeries}
                  onChange={(e) => setRequestedSeries(e.target.value as CortizoPerimeterSeries)}
                  className="w-full border border-[#2d3340] bg-[#14161c] px-2 py-1.5 text-xs text-[#f1f5f9] focus:border-[#0098ff] focus:outline-none"
                >
                  <option value="COR 60">COR 60 (ekonomický, max 4000×2400 mm)</option>
                  <option value="COR 70">COR 70 (standard zimní zahrady, PA66 34mm)</option>
                  <option value="COR 70 Industrial">COR 70 Industrial (loftový profil)</option>
                  <option value="COR Vision Plus">COR Vision Plus (velkoformát &gt; 2750 mm)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#94a3b8]">Aktivní řada po validaci</label>
                <div className="flex h-[30px] items-center justify-between border border-[#2d3340] bg-[#14161c] px-2.5 font-mono text-xs">
                  <span className="font-bold text-[#0098ff]">{upgradeInfo.resolvedSeries}</span>
                  <span className="text-[10px] text-emerald-400">
                    {upgradeInfo.upgraded ? 'AUTO-UPGRADE' : 'V LIMITU'}
                  </span>
                </div>
              </div>
            </div>

            {upgradeInfo.upgraded && upgradeInfo.reason && (
              <div className="mt-2 flex items-start gap-2 border border-amber-500/50 bg-amber-950/40 p-2.5 text-[11px] text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                <span>{upgradeInfo.reason}</span>
              </div>
            )}
          </div>

          {/* 3. Střešní krokve, lokalita ČR a sklo */}
          <div>
            <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-[#94a3b8]">
              3. Okres ČR (ČSN Sníh), Střešní krokve (COR Roof) &amp; Posuv (COR 4200)
            </h3>
            <div className="mb-2.5 flex items-center gap-2 border border-[#2d3340] bg-[#14161c] p-2">
              <label className="text-[10.5px] font-semibold text-[#94a3b8] whitespace-nowrap">
                Lokalita / Okres ČR:
              </label>
              <select
                value={params.districtCode ?? ''}
                onChange={(e) => {
                  const rec = recommendOptimalStructureForDistrict(e.target.value, params);
                  if (rec) {
                    setParams({
                      ...params,
                      districtCode: rec.district.code,
                      snowZone: rec.district.snowZone,
                      snowLocation: rec.district.districtName,
                      rafterCount: rec.recommendedRafterCount,
                      glassType: rec.recommendedGlassType,
                    });
                  }
                }}
                className="flex-1 border border-[#2d3340] bg-[#181b22] px-2 py-1 text-xs text-[#0098ff] focus:border-[#0098ff] focus:outline-none"
              >
                <option value="">-- Vybrat okres ČR pro automatický návrh krokví &amp; skla --</option>
                {CZECH_DISTRICTS_SNOW_DATABASE.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.districtName} — Oblast {d.snowZone} ({d.regionName})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-[11px] text-[#94a3b8]">Počet krokví</label>
                <select
                  value={params.rafterCount}
                  onChange={(e) => setParams({ ...params, rafterCount: Number(e.target.value) })}
                  className="w-full border border-[#2d3340] bg-[#14161c] px-2 py-1.5 text-xs text-[#f1f5f9] focus:border-[#0098ff] focus:outline-none"
                >
                  {[4, 5, 6, 7, 8, 9, 10, 12, 14].map((cnt) => (
                    <option key={cnt} value={cnt}>
                      {cnt} krokví
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-[#94a3b8]">Střešní zasklení</label>
                <select
                  value={params.glassType}
                  onChange={(e) => setParams({ ...params, glassType: e.target.value as WinterGardenParams['glassType'] })}
                  className="w-full border border-[#2d3340] bg-[#14161c] px-2 py-1.5 text-xs text-[#f1f5f9] focus:border-[#0098ff] focus:outline-none"
                >
                  <option value="triple-vsg">Trojsklo ESG/VSG (0.6)</option>
                  <option value="double-vsg">Dvojsklo ESG/VSG (1.1)</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-[#94a3b8]">Posuvná křídla</label>
                <select
                  value={params.frontSliderSashes}
                  onChange={(e) => setParams({ ...params, frontSliderSashes: Number(e.target.value) })}
                  className="w-full border border-[#2d3340] bg-[#14161c] px-2 py-1.5 text-xs text-[#f1f5f9] focus:border-[#0098ff] focus:outline-none"
                >
                  <option value={2}>2 křídla (COR 4200)</option>
                  <option value={3}>3 křídla (3-kolejnice)</option>
                  <option value={4}>4 křídla (štulp)</option>
                </select>
              </div>
            </div>
          </div>

          {/* 3B. Zasklení IZOS SKLO (Stěna & Střecha odděleně) */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-[11px] font-bold uppercase tracking-wide text-[#94a3b8]">
                4. Zasklení IZOS SKLO (Optické a tepelné parametry)
              </h3>
              <span className="border border-[#2d3340] bg-[#14161c] px-2 py-0.5 font-mono text-[10.5px] text-[#38bdf8]">
                Celková hmotnost skel: <strong>{totalGlassWeightKg} kg</strong> (
                {footprintMetrics.wallGlassAreaM2 + footprintMetrics.roofGlassAreaM2} m²)
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="border border-[#2d3340] bg-[#14161c] p-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[#e2e8f0]">Stěnové zasklení IZOS</span>
                  <span
                    className="h-3.5 w-6 border border-white/25"
                    style={{ backgroundColor: wallGlassSpec.swatchHex }}
                  />
                </div>
                <select
                  value={wallGlassSpec.id}
                  onChange={(e) => setParams({ ...params, glassTint: e.target.value as IzosGlassId })}
                  className="w-full border border-[#2d3340] bg-[#181b22] px-2 py-1 text-xs text-[#0098ff] focus:border-[#0098ff] focus:outline-none"
                >
                  {IZOS_GLASS_CATALOG.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
                <div className="font-mono text-[10px] text-[#94a3b8]">{wallGlassSpec.composition}</div>
                <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                  <span className="border border-[#10b981]/40 bg-[#10b981]/10 px-1.5 py-0.5 text-[#6ee7b7]">
                    Ug {wallGlassSpec.ug} W/m²K
                  </span>
                  <span className="border border-[#38bdf8]/40 bg-[#38bdf8]/10 px-1.5 py-0.5 text-[#7dd3fc]">
                    Lt {wallGlassSpec.lt}%
                  </span>
                  <span className="border border-[#f59e0b]/40 bg-[#f59e0b]/10 px-1.5 py-0.5 text-[#fcd34d]">
                    g {wallGlassSpec.g}%
                  </span>
                  <span className="border border-[#2d3340] bg-[#181b22] px-1.5 py-0.5 text-[#cbd5e1]">
                    {wallGlassSpec.weightKgM2} kg/m²
                  </span>
                </div>
              </div>

              <div className="border border-[#2d3340] bg-[#14161c] p-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[#e2e8f0]">Střešní zasklení IZOS</span>
                  <span
                    className="h-3.5 w-6 border border-white/25"
                    style={{ backgroundColor: roofGlassSpec.swatchHex }}
                  />
                </div>
                <select
                  value={roofGlassSpec.id}
                  onChange={(e) => setParams({ ...params, roofGlassTint: e.target.value as IzosGlassId })}
                  className="w-full border border-[#2d3340] bg-[#181b22] px-2 py-1 text-xs text-[#0098ff] focus:border-[#0098ff] focus:outline-none"
                >
                  {IZOS_GLASS_CATALOG.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
                <div className="font-mono text-[10px] text-[#94a3b8]">{roofGlassSpec.composition}</div>
                <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                  <span className="border border-[#10b981]/40 bg-[#10b981]/10 px-1.5 py-0.5 text-[#6ee7b7]">
                    Ug {roofGlassSpec.ug} W/m²K
                  </span>
                  <span className="border border-[#38bdf8]/40 bg-[#38bdf8]/10 px-1.5 py-0.5 text-[#7dd3fc]">
                    Lt {roofGlassSpec.lt}%
                  </span>
                  <span className="border border-[#f59e0b]/40 bg-[#f59e0b]/10 px-1.5 py-0.5 text-[#fcd34d]">
                    g {roofGlassSpec.g}%
                  </span>
                  <span className="border border-[#2d3340] bg-[#181b22] px-1.5 py-0.5 text-[#cbd5e1]">
                    {roofGlassSpec.weightKgM2} kg/m²
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 5. Povrchová úprava profilů */}
          <div>
            <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-[#94a3b8]">
              5. Povrchová úprava hliníkových profilů (Elox / RAL)
            </h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { id: 'ral-7016', label: 'Antracit RAL 7016', color: '#2c333a' },
                { id: 'anodized', label: 'Stříbrný elox', color: '#d1d8e0' },
                { id: 'ral-9016', label: 'Bílá RAL 9016', color: '#f3f4f6' },
                { id: 'woodgrain', label: 'Tmavý dub (Decoroc)', color: '#4a2c17' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setParams({ ...params, finish: f.id as WinterGardenParams['finish'] })}
                  className={`flex cursor-pointer items-center gap-2 border p-2 text-left transition-colors ${
                    params.finish === f.id
                      ? 'border-[#0098ff] bg-[#1c2536] text-[#0098ff] font-bold'
                      : 'border-[#2d3340] bg-[#14161c] text-[#cbd5e1] hover:bg-[#202530]'
                  }`}
                >
                  <div
                    className="h-4 w-4 shrink-0 border border-white/25"
                    style={{ backgroundColor: f.color }}
                  />
                  <span className="truncate text-[10.5px]">{f.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 6. Barevné téma pracovní plochy */}
          <div>
            <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-[#94a3b8]">
              6. Barevné téma 3D pracovní plochy (Studio Gradient)
            </h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {Object.values(VIEWPORT_THEMES).map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => setParams({ ...params, viewportTheme: theme.id as ViewportThemeId })}
                  className={`flex cursor-pointer items-center gap-2 border p-2 text-left transition-colors ${
                    activeThemeSpec.id === theme.id
                      ? 'border-[#0098ff] bg-[#1c2536] font-bold text-[#0098ff]'
                      : 'border-[#2d3340] bg-[#14161c] text-[#cbd5e1] hover:bg-[#202530]'
                  }`}
                >
                  <span
                    className="h-4 w-4 shrink-0 border border-white/25"
                    style={{ backgroundColor: theme.swatchHex }}
                  />
                  <span className="truncate text-[10.5px]">{theme.labelCs}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Patička s akcemi */}
        <div className="flex h-12 items-center justify-between border-t border-[#2d3340] bg-[#14161c] px-5">
          <span className="text-[11px] text-[#64748b] font-mono">
            Aktivní systém: {upgradeInfo.resolvedSeries} · Millennium Plus 70
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer border border-[#2d3340] bg-[#181b22] px-3 py-1.5 text-xs text-[#cbd5e1] hover:bg-[#202530]"
            >
              Zrušit
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="flex cursor-pointer items-center gap-1.5 bg-[#0098ff] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#007acc]"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Přepočítat vazby & Aplikovat do 3D</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
