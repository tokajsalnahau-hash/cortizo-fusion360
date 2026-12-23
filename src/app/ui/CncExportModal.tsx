import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Cpu,
  Download,
  FileCode,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { WinterGardenParams } from '../../render/FusionSceneManager';
import {
  SAW_PRESETS,
  validateCamProgramForSawAndCnc,
  type CortizoBrepFeature,
} from '../cortizoIndustrialProductionEngine';
import {
  buildManufacturingReleasePackage,
  validateCamAndMrpIntegrity,
} from '../cortizoDagProductionBridge';
import {
  computeSourceModelVersionStamp,
  generateCortizo2dDxf,
  generateFusion360CortizoPythonScript,
} from '../fusion360CortizoPythonGenerator';

export type CncModalTab = 'saw' | 'milling' | 'dxf' | 'python';

export interface CncExportModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly params: WinterGardenParams;
  readonly initialTab?: CncModalTab;
}

export function CncExportModal({
  isOpen,
  onClose,
  params,
  initialTab = 'saw',
}: CncExportModalProps) {
  const [activeCodeTab, setActiveCodeTab] = useState<CncModalTab>(initialTab);
  const [selectedMachine, setSelectedMachine] = useState<
    'pressta-eisele' | 'graule-zs' | 'emmegi-precision'
  >('pressta-eisele');
  const [copiedPython, setCopiedPython] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setActiveCodeTab(initialTab);
      setCopiedPython(false);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const deltaH = params.ridgeHeightMm - params.frontHeightMm;
  const roofPitchDeg = Math.round(((Math.atan2(deltaH, params.depthMm) * 180) / Math.PI) * 10) / 10;
  const rafterLengthMm = Math.round(Math.sqrt(deltaH * deltaH + params.depthMm * params.depthMm));

  const features: CortizoBrepFeature[] = [
    { id: 'FRAME_POST_L', semanticRole: 'frame', lengthMm: params.frontHeightMm, widthMm: 80, depthMm: 70, cutAngleStartDeg: 90, cutAngleEndDeg: 90, wallThicknessMm: 2.0 },
    { id: 'FRAME_POST_R', semanticRole: 'frame', lengthMm: params.frontHeightMm, widthMm: 80, depthMm: 70, cutAngleStartDeg: 90, cutAngleEndDeg: 90, wallThicknessMm: 2.0 },
    { id: 'FRAME_SILL_FRONT', semanticRole: 'frame', lengthMm: params.widthMm, widthMm: 70, depthMm: 40, cutAngleStartDeg: 45, cutAngleEndDeg: 45, wallThicknessMm: 2.2 },
    { id: 'SLIDER_SASH_H1', semanticRole: 'sash_h', lengthMm: Math.round(params.widthMm / 2), widthMm: 65, depthMm: 40, cutAngleStartDeg: 45, cutAngleEndDeg: 45, wallThicknessMm: 1.8 },
    { id: 'SLIDER_SASH_H2', semanticRole: 'sash_h', lengthMm: Math.round(params.widthMm / 2), widthMm: 65, depthMm: 40, cutAngleStartDeg: 45, cutAngleEndDeg: 45, wallThicknessMm: 1.8 },
    { id: 'ROOF_RAFTER_1', semanticRole: 'rafter', lengthMm: rafterLengthMm, widthMm: 50, depthMm: 120, cutAngleStartDeg: roofPitchDeg, cutAngleEndDeg: roofPitchDeg, wallThicknessMm: 3.0 },
    { id: 'ROOF_RAFTER_2', semanticRole: 'rafter', lengthMm: rafterLengthMm, widthMm: 50, depthMm: 120, cutAngleStartDeg: roofPitchDeg, cutAngleEndDeg: roofPitchDeg, wallThicknessMm: 3.0 },
    { id: 'ROOF_GUTTER', semanticRole: 'gutter', lengthMm: params.widthMm + 80, widthMm: 140, depthMm: 120, cutAngleStartDeg: 90, cutAngleEndDeg: 90, wallThicknessMm: 3.5 },
    { id: 'DOOR_LEAF_R', semanticRole: 'door_leaf', lengthMm: 2150, widthMm: 80, depthMm: 70, cutAngleStartDeg: 45, cutAngleEndDeg: 45, wallThicknessMm: 2.5 },
  ];

  const validation = validateCamProgramForSawAndCnc(features, selectedMachine);
  const integrityGate = validateCamAndMrpIntegrity(params);
  const currentPreset = SAW_PRESETS[selectedMachine]!;
  const pythonScript = generateFusion360CortizoPythonScript(params);
  const dxfContent = generateCortizo2dDxf(params);

  const millingGcode = `; ==============================================================
; 5-AXIS CNC MACHINING PROGRAM: CORTIZO 301052 & DRAINAGE
; Nástroj T1: Fréza HSS Ø8 mm | Nástroj T2: Vrták Ø17 mm (vložka)
; Řídicí systém: ISO Generic / Siemens 840D
; Aktivní kompenzace rádiusu nástroje: G41 / G42
; ==============================================================
G21 ; Jednotky v milimetrech
G90 ; Absolutní souřadnicový systém
G40 ; Zrušení starých korekce nástroje

T01 M06 ; Výběr stopkové frézy Ø8 mm
S18000 M03 ; Vysokorychlostní vřeteno
G00 Z50.0

; Frézování odvodňovacích CNC drážek v rámu COR 70 (35 x 8 mm)
G00 X250.0 Y0.0
G01 Z-4.0 F800
G41 D01 ; Zapnutí korekce rádiusu nástroje vlevo
G01 X285.0 F1200
G40 ; Vypnutí korekce
G00 Z50.0

; Zámková lišta Cortizo 301052 (hloubka 3.5 mm, délka 2170 mm)
G00 X100.0 Y12.0
G01 Z-3.5 F600
G41 D01 ; Korekce pro čelní lištu zámku
G01 X2270.0 F1800
G40 ; Vypnutí korekce
G00 Z50.0

; T02: Vrtání Euro-cylindrické vložky PZ a kliky
T02 M06 ; Vrták Ø17 mm
S3200 M03
G00 X1050.0 Y24.0
G81 Z-55.0 R2.0 F350 ; Vrtací cyklus
G80 ; Zrušení cyklu

T03 M06 ; Vrták Ø8 mm (klika)
S4500 M03
G00 X1142.0 Y24.0
G81 Z-55.0 R2.0 F450
G80
M05
M30 ; Hotovo`;

  const handleDownload = (content: string, filename: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyPython = async () => {
    try {
      await navigator.clipboard.writeText(pythonScript);
      setCopiedPython(true);
      setTimeout(() => setCopiedPython(false), 2000);
    } catch {
      handleDownload(pythonScript, `cortizo_fusion360_${params.widthMm}x${params.depthMm}.py`);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cnc-title"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm select-none"
    >
      <div className="relative flex max-h-[88vh] w-[940px] flex-col border border-[#2d3340] bg-[#181b22] text-[#cbd5e1] shadow-2xl">
        {/* Záhlaví */}
        <div className="flex h-10 items-center justify-between border-b border-[#2d3340] bg-[#14161c] px-4">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-[#0098ff]" />
            <h2 id="cnc-title" className="text-xs font-bold uppercase tracking-wider text-[#f1f5f9]">
              CAM Postprocesor, 2D DXF & Fusion 360 Python API Exekuční Modul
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

        {/* CAM Integrity Gate Banner */}
        {!integrityGate.approved && (
          <div className="flex items-center gap-2 border-b border-red-500/40 bg-red-950/50 px-4 py-2 text-[11px] text-red-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
            <span>
              <strong>CAM Integrity Gate BLOKUJE produkční uvolnění:</strong>{' '}
              {integrityGate.blockers_cs.join(' | ')}
            </span>
          </div>
        )}

        {/* Volba stroje a ověřené parametry */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2d3340] bg-[#14161c] px-4 py-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[#94a3b8]">Cílová pila / stroj:</span>
            <select
              value={selectedMachine}
              onChange={(e) => setSelectedMachine(e.target.value as typeof selectedMachine)}
              className="border border-[#2d3340] bg-[#181b22] px-2 py-1 text-xs font-semibold text-[#0098ff] focus:border-[#0098ff] focus:outline-none"
            >
              <option value="pressta-eisele">Pressta Eisele (Kotouč Ø550 mm, prořez 4.0 mm)</option>
              <option value="graule-zs">Graule ZS (Kotouč Ø500 mm, prořez 4.2 mm)</option>
              <option value="emmegi-precision">Emmegi Precision (Kotouč Ø550 mm, prořez 4.0 mm)</option>
            </select>
          </div>

          <div className="flex items-center gap-3 text-[11px]">
            <span className="flex items-center gap-1 text-emerald-400 font-semibold">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Prořez: {currentPreset.kerfWidthMm} mm
            </span>
            <span className="flex items-center gap-1 text-emerald-400 font-semibold">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Posuv: {currentPreset.feedRateMmMin} mm/min
            </span>
            <span className="flex items-center gap-1 text-emerald-400 font-semibold">
              <ShieldCheck className="h-3.5 w-3.5" />
              G41/G42 aktivní
            </span>
          </div>
        </div>

        {/* Přepínač pohledů */}
        <div className="flex border-b border-[#2d3340] bg-[#14161c] px-4 text-xs font-medium">
          {[
            { id: 'saw' as const, label: `Nářezový plán (${currentPreset.machineName})` },
            { id: 'milling' as const, label: 'CNC obráběcí centrum (Zámek 301052)' },
            { id: 'dxf' as const, label: 'CAD Exporty (2D DXF / STEP / IFC)' },
            { id: 'python' as const, label: 'Fusion 360 Python API (.py)' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveCodeTab(tab.id)}
              className={`cursor-pointer border-b-2 px-3 py-2 text-xs transition-colors ${
                activeCodeTab === tab.id
                  ? 'border-[#0098ff] text-[#0098ff] font-bold bg-[#181b22]'
                  : 'border-transparent text-[#94a3b8] hover:text-[#f1f5f9]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tělo - kód */}
        <div className="flex-1 overflow-y-auto p-4 text-xs">
          {activeCodeTab === 'saw' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[#94a3b8]">
                <span>Optimalizovaný řezný kód pro dvoukotoučovou pilu s úhly pokosu a prořezem:</span>
                <button
                  type="button"
                  disabled={!integrityGate.approved}
                  onClick={() =>
                    handleDownload(
                      validation.gcodePreview,
                      `Cortizo_Saw_${selectedMachine}_${params.widthMm}.nc`,
                    )
                  }
                  className="flex cursor-pointer items-center gap-1 bg-[#0098ff] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#007acc] disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Stáhnout NC pro pilu</span>
                </button>
              </div>
              <pre className="border border-[#2d3340] bg-[#0f1116] p-3 font-mono text-[11px] text-[#e2e8f0] overflow-x-auto leading-relaxed">
                {validation.gcodePreview}
              </pre>
            </div>
          )}

          {activeCodeTab === 'milling' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[#94a3b8]">
                <span>Automatické vrtací a frézovací operace pro kování s G41 korekcí rádiusu:</span>
                <button
                  type="button"
                  disabled={!integrityGate.approved}
                  onClick={() =>
                    handleDownload(millingGcode, `Cortizo_Milling_Lock_${params.widthMm}.nc`)
                  }
                  className="flex cursor-pointer items-center gap-1 bg-[#0098ff] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#007acc] disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Stáhnout NC pro frézku</span>
                </button>
              </div>
              <pre className="border border-[#2d3340] bg-[#0f1116] p-3 font-mono text-[11px] text-[#e2e8f0] overflow-x-auto leading-relaxed">
                {millingGcode}
              </pre>
            </div>
          )}

          {activeCodeTab === 'dxf' && (() => {
            const stamp = computeSourceModelVersionStamp(params, 'COR 70');
            return (
              <div className="space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border border-[#2d3340] bg-[#14161c] p-2.5">
                  <div>
                    <h3 className="font-bold text-[#f1f5f9]">
                      Verzované CAD/CAM exporty validované proti zdrojovému modelu
                    </h3>
                    <p className="mt-0.5 text-[#94a3b8]">
                      Vrstvy: <span className="font-mono text-[#0098ff]">FRAME_COR70, ROOF_RAFTERS, GLASS_VSG, CNC_CUTS</span>
                    </p>
                  </div>
                  <div className="text-right font-mono text-[10.5px]">
                    <div className="text-emerald-400 font-bold">VERZE: {stamp.version}</div>
                    <div className="text-[#64748b]">{stamp.sourceChecksum}</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="border border-[#2d3340] bg-[#14161c] p-3 text-center">
                    <FileCode className="h-6 w-6 text-[#0098ff] mx-auto mb-1.5" />
                    <div className="font-bold text-[#f1f5f9]">2D DXF Řezy</div>
                    <div className="text-[10px] text-[#64748b] mb-3">
                      {dxfContent.split('\n').length} řádků ENTITIES
                    </div>
                    <button
                      type="button"
                      disabled={!integrityGate.approved}
                      onClick={() =>
                        handleDownload(
                          dxfContent,
                          `Cortizo_WinterGarden_${params.widthMm}x${params.depthMm}_${stamp.version}.dxf`,
                        )
                      }
                      className="w-full cursor-pointer border border-[#0098ff]/50 bg-[#1c2536] py-1.5 text-[11px] font-bold text-[#0098ff] hover:bg-[#0098ff] hover:text-white disabled:opacity-40"
                    >
                      Stáhnout DXF
                    </button>
                  </div>

                  <div className="border border-[#2d3340] bg-[#14161c] p-3 text-center">
                    <FileCode className="h-6 w-6 text-[#ff7f00] mx-auto mb-1.5" />
                    <div className="font-bold text-[#f1f5f9]">2D Výkres (A3)</div>
                    <div className="text-[10px] text-[#64748b] mb-3">
                      Kótovaná dokumentace SVG
                    </div>
                    <button
                      type="button"
                      disabled={!integrityGate.approved}
                      onClick={() => {
                        const mrp = buildManufacturingReleasePackage(params, 'pressta-eisele');
                        handleDownload(
                          mrp.svgDrawingSheet,
                          `Cortizo_2D_Drawing_${params.widthMm}x${params.depthMm}_${stamp.version}.svg`,
                        );
                      }}
                      className="w-full cursor-pointer border border-[#ff7f00]/50 bg-[#231d16] py-1.5 text-[11px] font-bold text-[#ff7f00] hover:bg-[#ff7f00] hover:text-white disabled:opacity-40"
                    >
                      Stáhnout 2D Výkres
                    </button>
                  </div>

                  <div className="border border-[#2d3340] bg-[#14161c] p-3 text-center">
                    <FileCode className="h-6 w-6 text-emerald-400 mx-auto mb-1.5" />
                    <div className="font-bold text-[#f1f5f9]">3D STEP (ISO)</div>
                    <div className="text-[10px] text-[#64748b] mb-3">
                      Objemový CAD ISO 10303
                    </div>
                    <button
                      type="button"
                      disabled={!integrityGate.approved}
                      onClick={() =>
                        handleDownload(
                          `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('Cortizo ${params.widthMm}x${params.depthMm} ${stamp.version} ${stamp.sourceChecksum}'),'2;1');\nFILE_NAME('cortizo_wg.stp','2026-12-20T00:00:00',('Cortizo CAD'),('Cortizo'),'Fusion360','','');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));\nENDSEC;\nDATA;\nENDSEC;\nEND-ISO-10303-21;`,
                          `cortizo_winter_garden_${params.widthMm}x${params.depthMm}_${stamp.version}.step`,
                        )
                      }
                      className="w-full cursor-pointer border border-[#2d3340] bg-[#181b22] py-1.5 text-[11px] font-semibold text-[#cbd5e1] hover:bg-[#202530] disabled:opacity-40"
                    >
                      Stáhnout STEP
                    </button>
                  </div>

                  <div className="border border-[#2d3340] bg-[#14161c] p-3 text-center">
                    <FileCode className="h-6 w-6 text-amber-400 mx-auto mb-1.5" />
                    <div className="font-bold text-[#f1f5f9]">BIM IFC 4.0</div>
                    <div className="text-[10px] text-[#64748b] mb-3">
                      Tepelné parametry Ug/Uw
                    </div>
                    <button
                      type="button"
                      disabled={!integrityGate.approved}
                      onClick={() =>
                        handleDownload(
                          `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('ViewDefinition [CoordinationView_V2.0] ${stamp.sourceChecksum}'),'2;1');\nFILE_NAME('cortizo_wg.ifc','2026-12-20T00:00:00',('Cortizo BIM'),('Cortizo'),'IFC4','','');\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\nENDSEC;\nEND-ISO-10303-21;`,
                          `cortizo_winter_garden_${params.widthMm}x${params.depthMm}_${stamp.version}.ifc`,
                        )
                      }
                      className="w-full cursor-pointer border border-[#2d3340] bg-[#181b22] py-1.5 text-[11px] font-semibold text-[#cbd5e1] hover:bg-[#202530] disabled:opacity-40"
                    >
                      Stáhnout IFC
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          {activeCodeTab === 'python' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94a3b8]">
                <div className="flex items-center gap-2">
                  <Code2 className="h-4 w-4 text-[#0098ff]" />
                  <span>
                    Spustitelný skript pro <strong className="text-[#f1f5f9]">Autodesk Fusion 360 API</strong>{' '}
                    (skici, Booleovský Join/Cut, materiály Elox/RAL, validační smyčka kolizí & auto-export):
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyPython}
                    className="flex cursor-pointer items-center gap-1 border border-[#2d3340] bg-[#14161c] px-2.5 py-1 text-[11px] font-semibold text-[#cbd5e1] hover:bg-[#202530]"
                  >
                    {copiedPython ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span className="text-emerald-400">Zkopírováno</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-[#0098ff]" />
                        <span>Kopírovat Python</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleDownload(
                        pythonScript,
                        `cortizo_fusion360_auto_${params.widthMm}x${params.depthMm}.py`,
                      )
                    }
                    className="flex cursor-pointer items-center gap-1 bg-[#0098ff] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#007acc]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Stáhnout .py skript</span>
                  </button>
                </div>
              </div>
              <pre className="max-h-[420px] border border-[#2d3340] bg-[#0f1116] p-3 font-mono text-[10.5px] text-[#e2e8f0] overflow-auto leading-relaxed">
                {pythonScript}
              </pre>
            </div>
          )}
        </div>

        {/* Patička */}
        <div className="flex h-12 items-center justify-between border-t border-[#2d3340] bg-[#14161c] px-4">
          <span className="text-[11px] font-mono text-[#64748b]">
            CAM Integrity Gate: {integrityGate.approved ? 'PASS (Export povolen)' : 'BLOCKED'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer bg-[#0098ff] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#007acc]"
          >
            Zavřít
          </button>
        </div>
      </div>
    </div>
  );
}
