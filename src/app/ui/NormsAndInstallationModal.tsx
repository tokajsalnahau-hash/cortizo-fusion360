import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpenCheck,
  CheckCircle2,
  Download,
  Layers,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Thermometer,
  Wind,
  X,
} from 'lucide-react';
import type { CzechSnowZoneId, WinterGardenParams } from '../../render/FusionSceneManager';
import {
  CZECH_SNOW_ZONE_SPECS,
  CZECH_WIND_ZONE_SPECS,
  evaluateFullCzechNorms,
  type ComplianceTrafficLight,
  type CzechWindZoneId,
} from '../../engineering/CzechNormsEngine';
import {
  buildNormsAndInstallationHtmlReport,
  computeEpdmAndDrainageSpec,
  generateGlazingBlockingSvg,
  generateSevenPhaseInstallationProtocol,
  type GlazingSystemDiagramType,
} from '../../engineering/InstallationManualGenerator';
import { saveFileSmart } from '../../platform/nativeDesktopBridge';
import { useDiagnosticsStore } from '../stores/diagnosticsStore';

export interface NormsAndInstallationModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly params: WinterGardenParams;
  readonly onUpdateParams: (next: Partial<WinterGardenParams>) => void;
}

function TrafficBadge({ light }: { readonly light: ComplianceTrafficLight }) {
  if (light === 'pass') {
    return (
      <span className="inline-flex items-center gap-1 border border-[#10b981]/50 bg-[#10b981]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#34d399]">
        <CheckCircle2 className="h-3 w-3" />
        SPLŇUJE ČSN / NSZ
      </span>
    );
  }
  if (light === 'warning') {
    return (
      <span className="inline-flex items-center gap-1 border border-[#f59e0b]/50 bg-[#f59e0b]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#fbbf24]">
        <AlertTriangle className="h-3 w-3" />
        VYŽADUJE UPŘESNĚNÍ
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 border border-[#ef4444]/60 bg-[#ef4444]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#fca5a5]">
      <ShieldAlert className="h-3 w-3" />
      KRITICKÁ NESHODA
    </span>
  );
}

export function NormsAndInstallationModal({
  isOpen,
  onClose,
  params,
  onUpdateParams,
}: NormsAndInstallationModalProps) {
  const [activeTab, setActiveTab] = useState<'norms' | 'glazing' | 'manual'>('norms');
  const [diagramType, setDiagramType] = useState<GlazingSystemDiagramType>('sliding');
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const boundaryDistanceM = params.boundaryDistanceM ?? 2.5;
  const wallSillHeightMm = params.wallSillHeightMm ?? 0;
  const isHeatedSpace = params.isHeatedSpace ?? true;
  const windZone: CzechWindZoneId = params.windZone ?? 'II';

  const report = useMemo(
    () =>
      evaluateFullCzechNorms(params, {
        boundaryDistanceM,
        wallSillHeightMm,
        isHeatedSpace,
        windZone,
      }),
    [params, boundaryDistanceM, wallSillHeightMm, isHeatedSpace, windZone],
  );

  const epdmSpec = useMemo(() => computeEpdmAndDrainageSpec(params), [params]);
  const protocolSteps = useMemo(() => generateSevenPhaseInstallationProtocol(params), [params]);
  const blockingSvg = useMemo(
    () =>
      generateGlazingBlockingSvg(
        diagramType,
        Math.round(params.widthMm / Math.max(2, params.frontSliderSashes)),
        params.frontHeightMm,
      ),
    [diagramType, params.frontHeightMm, params.frontSliderSashes, params.widthMm],
  );

  if (!isOpen) return null;

  const handleExportHtmlReport = async () => {
    const html = buildNormsAndInstallationHtmlReport(params, report, diagramType);
    const filename = `Cortizo_IZOS_Posudek_CSN_Montaz_${params.widthMm}x${params.depthMm}.html`;
    try {
      const res = await saveFileSmart({
        defaultFilename: filename,
        content: html,
        mimeType: 'text/html;charset=utf-8',
        filters: [{ name: 'HTML Tisková sestava (PDF)', extensions: ['html'] }],
      });
      if (res.saved) {
        setExportStatus(`Technologický posudek uložen: ${res.pathOrFilename}`);
        useDiagnosticsStore.getState().pushToast({
          level: 'success',
          title: 'Posudek ČSN & Montáž exportován',
          message: `Soubor "${res.pathOrFilename}" připraven pro stavbu i tisk PDF.`,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      useDiagnosticsStore.getState().pushToast({
        level: 'error',
        title: 'Chyba exportu posudku',
        message: msg,
      });
    }
  };

  return (
    <div
      data-testid="norms-installation-modal"
      role="dialog"
      aria-modal="true"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 font-sans select-none backdrop-blur-sm"
    >
      <div className="flex h-[88vh] w-[96vw] max-w-6xl flex-col border border-[#2d3340] bg-[#14161c] text-[#cbd5e1] shadow-2xl">
        {/* Hlavička */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2d3340] bg-[#181b22] px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <Scale className="h-4 w-4 text-[#0098ff]" />
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#f1f5f9]">
                Česká legislativa (NSZ č. 283/2021 Sb.), Normy ČSN/EN &amp; Technologický postup montáže
              </h2>
              <p className="text-[10.5px] text-[#94a3b8]">
                ČSN EN 1991-1-3/4 · ČSN 74 3305 · ČSN EN 12600 · ČSN EN 12488 · ČSN 74 6077 · ČSN 73 0540-2
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <TrafficBadge light={report.overallLight} />
            <button
              type="button"
              onClick={() => void handleExportHtmlReport()}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-[#0098ff] bg-[#0098ff] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#0284c7]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Exportovat Technologický postup montáže &amp; Posudek ČSN (HTML/PDF)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Zavřít Normy ČSN a Montáž"
              className="cursor-pointer border border-[#2d3340] bg-[#1c2027] p-1.5 text-[#94a3b8] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Karty */}
        <div className="flex items-center gap-1 border-b border-[#2d3340] bg-[#181b22] px-4 py-1.5 text-xs">
          {[
            { id: 'norms', label: '1. Legislativa NSZ & Normy ČSN/EN', icon: ShieldCheck },
            { id: 'glazing', label: '2. Podložkování skel (EN 12488) & EPDM', icon: Layers },
            { id: 'manual', label: '3. Montážní postup na stavbě (7 fází)', icon: BookOpenCheck },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as 'norms' | 'glazing' | 'manual')}
                className={`inline-flex cursor-pointer items-center gap-1.5 border px-3 py-1 font-semibold transition-colors ${
                  active
                    ? 'border-[#0098ff] bg-[#1c2536] text-[#0098ff]'
                    : 'border-transparent text-[#94a3b8] hover:bg-[#20242d] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
          {exportStatus && (
            <span className="ml-auto font-mono text-[10px] text-[#34d399]">{exportStatus}</span>
          )}
        </div>

        {/* Obsah */}
        <div className="custom-scrollbar flex-1 overflow-y-auto p-4">
          {activeTab === 'norms' && (
            <div className="space-y-4">
              {/* Vstupní okrajové podmínky */}
              <div className="grid grid-cols-1 gap-3 border border-[#2d3340] bg-[#181b22] p-3 md:grid-cols-5">
                <label className="space-y-1 text-[11px]">
                  <span className="block font-semibold text-[#94a3b8]">Sněhová oblast ČR</span>
                  <select
                    value={params.snowZone ?? 'III'}
                    onChange={(e) =>
                      onUpdateParams({ snowZone: e.target.value as CzechSnowZoneId })
                    }
                    className="w-full border border-[#2d3340] bg-[#14161c] px-2 py-1 text-xs text-[#0098ff]"
                  >
                    {CZECH_SNOW_ZONE_SPECS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-[11px]">
                  <span className="block font-semibold text-[#94a3b8]">Větrová oblast ČR</span>
                  <select
                    value={windZone}
                    onChange={(e) =>
                      onUpdateParams({ windZone: e.target.value as CzechWindZoneId })
                    }
                    className="w-full border border-[#2d3340] bg-[#14161c] px-2 py-1 text-xs text-[#0098ff]"
                  >
                    {CZECH_WIND_ZONE_SPECS.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-[11px]">
                  <span className="block font-semibold text-[#94a3b8]">Odstup od hranice (m)</span>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step={0.1}
                    value={boundaryDistanceM}
                    onChange={(e) =>
                      onUpdateParams({ boundaryDistanceM: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full border border-[#2d3340] bg-[#14161c] px-2 py-1 font-mono text-xs text-[#0098ff]"
                  />
                </label>

                <label className="space-y-1 text-[11px]">
                  <span className="block font-semibold text-[#94a3b8]">Výška parapetu (mm)</span>
                  <input
                    type="number"
                    min={0}
                    max={1500}
                    step={50}
                    value={wallSillHeightMm}
                    onChange={(e) =>
                      onUpdateParams({ wallSillHeightMm: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full border border-[#2d3340] bg-[#14161c] px-2 py-1 font-mono text-xs text-[#0098ff]"
                  />
                </label>

                <label className="space-y-1 text-[11px]">
                  <span className="block font-semibold text-[#94a3b8]">Energetický režim</span>
                  <select
                    value={isHeatedSpace ? 'heated' : 'seasonal'}
                    onChange={(e) =>
                      onUpdateParams({ isHeatedSpace: e.target.value === 'heated' })
                    }
                    className="w-full border border-[#2d3340] bg-[#14161c] px-2 py-1 text-xs text-[#e2e8f0]"
                  >
                    <option value="heated">Vytápěná (Uw ≤ 1.1)</option>
                    <option value="seasonal">Nevytápěná / Sezónní</option>
                  </select>
                </label>
              </div>

              {/* 4 posudkové karty */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {/* 1. NSZ č. 283/2021 Sb. */}
                <div className="border border-[#2d3340] bg-[#181b22] p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#f1f5f9]">
                      Nový stavební zákon (č. 283/2021 Sb.)
                    </span>
                    <TrafficBadge light={report.buildingAct.trafficLight} />
                  </div>
                  <div className="border border-[#2d3340] bg-[#14161c] p-2.5 text-xs font-semibold text-[#38bdf8]">
                    {report.buildingAct.statusHeadlineCs}
                  </div>
                  <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
                    <div className="border border-[#2d3340] bg-[#14161c] p-1.5">
                      Plocha: <strong className="text-white">{report.buildingAct.areaM2} m²</strong>
                    </div>
                    <div className="border border-[#2d3340] bg-[#14161c] p-1.5">
                      Výška: <strong className="text-white">{report.buildingAct.maxHeightM} m</strong>
                    </div>
                    <div className="border border-[#2d3340] bg-[#14161c] p-1.5">
                      Odstup: <strong className="text-white">{report.buildingAct.boundaryDistanceM} m</strong>
                    </div>
                  </div>
                  <ul className="space-y-1 text-[11px] text-[#94a3b8]">
                    <li>• {report.buildingAct.legalBasisCs}</li>
                    {report.buildingAct.reasonsCs.map((r, i) => (
                      <li key={i} className="text-[#cbd5e1]">
                        • {r}
                      </li>
                    ))}
                  </ul>
                </div>

                {/* 2. Sníh & Vítr */}
                <div className="border border-[#2d3340] bg-[#181b22] p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#f1f5f9]">
                      <Wind className="h-3.5 w-3.5 text-[#0098ff]" />
                      Zatížení sněhem &amp; větrem (ČSN EN 1991-1-3/4)
                    </span>
                    <TrafficBadge light={report.structuralLoad.trafficLight} />
                  </div>
                  <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                    <div className="border border-[#2d3340] bg-[#14161c] p-1.5">
                      Sníh sk: <strong className="text-white">{report.structuralLoad.skKnM2} kN/m²</strong> · Vítr{' '}
                      <strong className="text-white">{report.structuralLoad.windSpeedMs} m/s</strong>
                    </div>
                    <div className="border border-[#2d3340] bg-[#14161c] p-1.5">
                      Průhyb krokve:{' '}
                      <strong className="text-[#38bdf8]">{report.structuralLoad.deflectionMm} mm</strong> / limit{' '}
                      {report.structuralLoad.limitL200Mm} mm
                    </div>
                  </div>
                  <p className="text-[11px] leading-snug text-[#cbd5e1]">
                    {report.structuralLoad.summaryCs} (Bezpečnost L/200:{' '}
                    <strong>{report.structuralLoad.safetyFactor}×</strong>, rozpětí {report.structuralLoad.rafterSpanMm} mm, rozteč{' '}
                    {report.structuralLoad.rafterSpacingMm} mm).
                  </p>
                </div>

                {/* 3. Bezpečnostní sklo */}
                <div className="border border-[#2d3340] bg-[#181b22] p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#f1f5f9]">
                      Bezpečnostní zasklení (ČSN 74 3305 &amp; EN 12600)
                    </span>
                    <TrafficBadge
                      light={
                        report.safetyGlazing.roofSafetyLight === 'fail' ||
                        report.safetyGlazing.wallSafetyLight === 'fail'
                          ? 'fail'
                          : report.safetyGlazing.wallSafetyLight === 'warning' ||
                              report.safetyGlazing.roofSafetyLight === 'warning'
                            ? 'warning'
                            : 'pass'
                      }
                    />
                  </div>
                  {report.safetyGlazing.alertsCs.length === 0 ? (
                    <div className="border border-[#10b981]/30 bg-[#10b981]/10 p-2 text-[11px] text-[#6ee7b7]">
                      Stěnové i střešní zasklení IZOS plně vyhovuje požadavkům ochrany proti propadnutí i pádu skla nad hlavou.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {report.safetyGlazing.alertsCs.map((a, idx) => (
                        <div
                          key={idx}
                          className="border border-[#f59e0b]/40 bg-[#241c10] p-2 text-[11px] text-[#fde68a]"
                        >
                          {a}
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateParams({
                            glassTint: 'izos-shadow-sunergy-clear',
                            roofGlassTint: 'izos-protect-vsg',
                            glassType: 'triple-vsg',
                          })
                        }
                        className="cursor-pointer border border-[#f59e0b] bg-[#f59e0b]/20 px-2.5 py-1 text-[10.5px] font-bold text-[#fde68a] hover:bg-[#f59e0b] hover:text-black"
                      >
                        Nasazení bezpečnostního VSG 44.2 (Stěny + Střecha)
                      </button>
                    </div>
                  )}
                </div>

                {/* 4. Tepelná ochrana & 3-úrovňová spára */}
                <div className="border border-[#2d3340] bg-[#181b22] p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#f1f5f9]">
                      <Thermometer className="h-3.5 w-3.5 text-[#0098ff]" />
                      Tepelná technika &amp; Spára (ČSN 73 0540-2 / 74 6077)
                    </span>
                    <TrafficBadge light={report.thermalAndJoint.trafficLight} />
                  </div>
                  <p className="text-[11px] text-[#cbd5e1]">{report.thermalAndJoint.summaryCs}</p>
                  <div className="space-y-1">
                    {report.thermalAndJoint.jointLevelsCs.map((lvl) => (
                      <div
                        key={lvl.level}
                        className="border border-[#2d3340] bg-[#14161c] p-1.5 text-[10.5px]"
                      >
                        <div className="font-semibold text-[#38bdf8]">
                          Úroveň {lvl.level}: {lvl.zoneCs} ({lvl.standardRef})
                        </div>
                        <div className="text-[#94a3b8]">{lvl.productSpecCs}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'glazing' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border border-[#2d3340] bg-[#181b22] p-3">
                <div className="text-xs font-bold text-[#f1f5f9]">
                  Schéma zasklívacích podložek dle ČSN EN 12488 &amp; Směrnice IZOS:
                </div>
                <div className="flex gap-1.5">
                  {(
                    [
                      { id: 'fixed', label: 'Pevné zasklení (COR 70)' },
                      { id: 'tilt-turn', label: 'Otevíravě-sklopné (OS)' },
                      { id: 'sliding', label: 'Posuvné dveře (COR 4200 / Vision)' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setDiagramType(item.id)}
                      className={`cursor-pointer border px-2.5 py-1 text-[11px] font-semibold ${
                        diagramType === item.id
                          ? 'border-[#0098ff] bg-[#0098ff] text-white'
                          : 'border-[#2d3340] bg-[#14161c] text-[#cbd5e1] hover:border-[#0098ff]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div
                  className="border border-[#2d3340] bg-[#0f131a] p-2"
                  dangerouslySetInnerHTML={{ __html: blockingSvg }}
                />

                <div className="space-y-3 border border-[#2d3340] bg-[#181b22] p-3.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#0098ff]">
                    EPDM Těsnění, Silikonování &amp; Odvodnění
                  </div>
                  <div className="border border-[#f59e0b]/40 bg-[#241c10] p-2 text-[11px] text-[#fde68a]">
                    {epdmSpec.drainageNoteCs}
                  </div>
                  <div className="divide-y divide-[#2d3340] border border-[#2d3340] bg-[#14161c]">
                    {epdmSpec.gaskets.map((g) => (
                      <div key={g.profileCode} className="p-2 text-[11px]">
                        <div className="flex items-center justify-between font-semibold text-[#f1f5f9]">
                          <span>
                            {g.profileCode} · {g.nameCs}
                          </span>
                          <span className="font-mono text-[#38bdf8]">{g.totalLengthMeters} bm</span>
                        </div>
                        <div className="mt-0.5 text-[10px] text-[#94a3b8]">{g.placementNoteCs}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'manual' && (
            <div className="space-y-3">
              {protocolSteps.map((step) => (
                <div
                  key={step.phaseNumber}
                  className="border border-[#2d3340] bg-[#181b22] p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2d3340] pb-2">
                    <span className="font-bold text-[#f1f5f9]">{step.titleCs}</span>
                    <span className="border border-[#2d3340] bg-[#14161c] px-2 py-0.5 font-mono text-[10px] text-[#38bdf8]">
                      {step.normRef}
                    </span>
                  </div>
                  <div className="my-2 border border-[#0098ff]/30 bg-[#0d1c2e] px-2.5 py-1.5 text-[11px] text-[#93c5fd]">
                    <strong>Kritická kontrola:</strong> {step.criticalCheckCs}
                  </div>
                  <ul className="space-y-1 pl-4 text-[11px] text-[#cbd5e1] list-disc">
                    {step.stepsCs.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
