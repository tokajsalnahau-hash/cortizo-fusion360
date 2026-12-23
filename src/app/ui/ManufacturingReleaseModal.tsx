import { useState } from 'react';
import {
  X,
  Download,
  PackageCheck,
  FileCode,
  FileSpreadsheet,
  Image,
  ShieldCheck,
  ShieldAlert,
  Cpu,
  Layers,
  CheckCircle2,
} from 'lucide-react';
import type { WinterGardenParams } from '../../render/FusionSceneManager';
import {
  buildManufacturingReleasePackage,
  type ManufacturingReleasePackageData,
} from '../cortizoDagProductionBridge';
import { optimize6500MmBarNesting } from '../cortizoBarNestingEngine';

export interface ManufacturingReleaseModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly params: WinterGardenParams;
}

type TabType = 'drawing' | 'nc-code' | 'bom' | 'remnants' | 'fem-digital-twin';

/**
 * Autodesk Fusion 360 Manufacturing Release Package Modal (1-Click MRP Generator)
 * Sdružuje výrobní výkresy (SVG), NC data pro pily Pressta Eisele/Graule,
 * kusovník s odečtem EPDM a statické digitální dvojče.
 */
export function ManufacturingReleaseModal({
  isOpen,
  onClose,
  params,
}: ManufacturingReleaseModalProps) {
  const [activeTab, setActiveTab] = useState<TabType>('drawing');
  const [selectedMachine, setSelectedMachine] = useState<'pressta-eisele' | 'graule-zs'>('pressta-eisele');
  const [downloadSuccessMessage, setDownloadSuccessMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const mrpData: ManufacturingReleasePackageData = buildManufacturingReleasePackage(params, selectedMachine);
  const { integrityGate, cuttingList, epdmCalculations, remnantPlan, femSnow, thermal } = mrpData;

  const handleDownloadFile = (filename: string, content: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    setDownloadSuccessMessage(`Soubor "${filename}" byl úspěšně stažen.`);
    setTimeout(() => setDownloadSuccessMessage(null), 3000);
  };

  const handleDownloadFullPackage = () => {
    const jsonStr = JSON.stringify(mrpData, null, 2);
    handleDownloadFile(`MRP_Cortizo_WinterGarden_${params.widthMm}x${params.depthMm}.json`, jsonStr, 'application/json');
  };

  const activeGcode =
    selectedMachine === 'pressta-eisele' ? mrpData.gcodePresstaEisele : mrpData.gcodeGrauleZs;

  return (
    <div
      data-testid="fusion360-manufacturing-release-modal"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 font-sans select-none backdrop-blur-xs"
    >
      <div className="flex h-[90vh] w-[95vw] max-w-6xl flex-col border border-[#2d3340] bg-[#14161c] text-[#cbd5e1] shadow-2xl">
        {/* Hlavička okna ve stylu Fusion 360 */}
        <div className="flex items-center justify-between border-b border-[#2d3340] bg-[#181b22] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <PackageCheck size={18} className="text-[#0098ff]" />
            <span className="font-bold tracking-wider uppercase text-sm text-[#e2e8f0]">
              Manufacturing Release Package (MRP) — Cortizo Výrobní Balíček
            </span>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5 font-mono text-xs">
              <span className="text-[#94a3b8]">Integrity Gate:</span>
              {integrityGate.approved ? (
                <span className="flex items-center gap-1 border border-[#10b981]/40 bg-[#10b981]/20 px-2 py-0.5 font-bold text-[#10b981]">
                  <ShieldCheck size={13} />
                  SCHVÁLENO PRO DÍLNU
                </span>
              ) : (
                <span className="flex items-center gap-1 border border-[#ef4444]/40 bg-[#ef4444]/20 px-2 py-0.5 font-bold text-[#ef4444]">
                  <ShieldAlert size={13} />
                  EXPORT BLOKOVÁN
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="text-[#94a3b8] hover:text-white focus:outline-none"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Notifikace o stažení */}
        {downloadSuccessMessage && (
          <div className="flex items-center gap-2 bg-[#10b981]/20 border-b border-[#10b981]/40 px-4 py-1.5 text-xs text-[#6ee7b7]">
            <CheckCircle2 size={14} />
            <span>{downloadSuccessMessage}</span>
          </div>
        )}

        {/* Navigační záložky */}
        <div className="flex items-center justify-between border-b border-[#2d3340] bg-[#1c2027] px-4">
          <div className="flex space-x-1">
            <button
              type="button"
              onClick={() => setActiveTab('drawing')}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
                activeTab === 'drawing'
                  ? 'border-[#0098ff] bg-[#14161c] text-[#0098ff]'
                  : 'border-transparent text-[#94a3b8] hover:text-white'
              }`}
            >
              <Image size={13} />
              <span>Výrobní výkres (SVG / A3)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('nc-code')}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
                activeTab === 'nc-code'
                  ? 'border-[#0098ff] bg-[#14161c] text-[#0098ff]'
                  : 'border-transparent text-[#94a3b8] hover:text-white'
              }`}
            >
              <FileCode size={13} />
              <span>NC Kódy pro pily (G-kód)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('bom')}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
                activeTab === 'bom'
                  ? 'border-[#0098ff] bg-[#14161c] text-[#0098ff]'
                  : 'border-transparent text-[#94a3b8] hover:text-white'
              }`}
            >
              <FileSpreadsheet size={13} />
              <span>Kusovník &amp; EPDM (BOM)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('remnants')}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
                activeTab === 'remnants'
                  ? 'border-[#0098ff] bg-[#14161c] text-[#0098ff]'
                  : 'border-transparent text-[#94a3b8] hover:text-white'
              }`}
            >
              <Cpu size={13} />
              <span>Sklad zbytků &amp; MES (-{remnantPlan.totalWasteReductionPercentage}%)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('fem-digital-twin')}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
                activeTab === 'fem-digital-twin'
                  ? 'border-[#0098ff] bg-[#14161c] text-[#0098ff]'
                  : 'border-transparent text-[#94a3b8] hover:text-white'
              }`}
            >
              <ShieldCheck size={13} />
              <span>Digitální dvojče &amp; FEM Sníh</span>
            </button>
          </div>

          {/* 1-Click tlačítko pro stažení kompletního balíčku */}
          <button
            type="button"
            disabled={!integrityGate.approved}
            onClick={handleDownloadFullPackage}
            className={`flex items-center gap-1.5 px-3 py-1 font-bold uppercase tracking-wider text-xs border ${
              integrityGate.approved
                ? 'border-[#0098ff] bg-[#0098ff] text-white hover:bg-[#0080d8]'
                : 'cursor-not-allowed border-[#2d3340] bg-[#14161c] text-[#64748b]'
            }`}
          >
            <Download size={13} />
            <span>1-Click Stáhnout kompletní MRP</span>
          </button>
        </div>

        {/* Hlavní obsahová plocha */}
        <div className="custom-scrollbar flex-1 overflow-y-auto p-4">
          {/* TAB 1: Výrobní výkres (SVG) */}
          {activeTab === 'drawing' && (
            <div className="flex flex-col h-full space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#94a3b8]">
                  Vektorový dílenský výkres dle ISO 2768-m s kótami, úhly řezu a razítkem:
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleDownloadFile(
                      `Vyrobni_Vykres_Cortizo_${params.widthMm}x${params.depthMm}.svg`,
                      mrpData.svgDrawingSheet,
                      'image/svg+xml',
                    )
                  }
                  className="flex items-center gap-1.5 border border-[#2d3340] bg-[#1c2027] px-2.5 py-1 text-xs text-[#0098ff] hover:bg-[#20242d]"
                >
                  <Download size={12} />
                  <span>Stáhnout výkres (.SVG)</span>
                </button>
              </div>

              {/* Náhled SVG výkresu v rámu */}
              <div
                className="min-h-[420px] w-full border border-[#2d3340] bg-white p-2 overflow-auto"
                dangerouslySetInnerHTML={{ __html: mrpData.svgDrawingSheet }}
              />

              {/* Section View A-A (Šrafovaný řez) & Detail View (Zvětšení 5:1) pro prostředí DRAWING */}
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <div className="border border-[#2d3340] bg-white p-3 text-slate-900">
                  <div className="mb-1.5 flex items-center justify-between border-b border-slate-200 pb-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                      Section View A-A · Šrafovaný řez pozednicí a krokví COR Roof (M 1:2)
                    </span>
                    <span className="font-mono text-[10px] text-sky-700">ISO 128-50 Hatch</span>
                  </div>
                  <svg viewBox="0 0 420 180" className="h-44 w-full" role="img" aria-label="Section View A-A">
                    <defs>
                      <pattern id="hatchAlA" width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
                        <line x1="0" y1="0" x2="0" y2="6" stroke="#0284c7" strokeWidth="1.2" />
                      </pattern>
                      <pattern id="hatchPa66B" width="5" height="5" patternTransform="rotate(-45 0 0)" patternUnits="userSpaceOnUse">
                        <line x1="0" y1="0" x2="0" y2="5" stroke="#dc2626" strokeWidth="1.1" />
                      </pattern>
                    </defs>
                    {/* Linie řezu A-A */}
                    <line x1="15" y1="90" x2="405" y2="90" stroke="#dc2626" strokeDasharray="8 3 2 3" strokeWidth="1.2" />
                    <text x="18" y="84" fontSize="10" fontWeight="bold" fill="#dc2626">A</text>
                    <text x="394" y="84" fontSize="10" fontWeight="bold" fill="#dc2626">A</text>
                    {/* Vnější hliníková komora (šrafování modré) */}
                    <rect x="60" y="34" width="110" height="112" fill="url(#hatchAlA)" stroke="#0f172a" strokeWidth="1.6" />
                    <rect x="76" y="50" width="78" height="80" fill="#ffffff" stroke="#0f172a" strokeWidth="1" />
                    {/* Tepelný most PA66 GF25 (šrafování červené opačný úhel) */}
                    <rect x="170" y="42" width="44" height="96" fill="url(#hatchPa66B)" stroke="#7f1d1d" strokeWidth="1.2" />
                    {/* Vnitřní hliníková komora */}
                    <rect x="214" y="34" width="110" height="112" fill="url(#hatchAlA)" stroke="#0f172a" strokeWidth="1.6" />
                    <rect x="230" y="50" width="78" height="80" fill="#ffffff" stroke="#0f172a" strokeWidth="1" />
                    <text x="192" y="160" textAnchor="middle" fontSize="9.5" fontFamily="monospace" fill="#0f172a">
                      ŘEZ A-A · COR 70 / COR ROOF ({params.finish.toUpperCase()})
                    </text>
                  </svg>
                </div>

                <div className="border border-[#2d3340] bg-white p-3 text-slate-900">
                  <div className="mb-1.5 flex items-center justify-between border-b border-slate-200 pb-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                      Detail View B · Zvětšený detail zasklívací drážky &amp; EPDM (Měřítko 5:1)
                    </span>
                    <span className="font-mono text-[10px] text-emerald-700">Tolerance ±0.1 mm</span>
                  </div>
                  <svg viewBox="0 0 420 180" className="h-44 w-full" role="img" aria-label="Detail View 5:1">
                    {/* Kruhový výřez detailu */}
                    <circle cx="155" cy="90" r="72" fill="#f8fafc" stroke="#0284c7" strokeWidth="1.8" strokeDasharray="6 3" />
                    {/* Trojsklo */}
                    <rect x="115" y="28" width="14" height="82" fill="#38bdf8" fillOpacity="0.45" stroke="#0284c7" strokeWidth="1.2" />
                    <rect x="139" y="28" width="14" height="82" fill="#38bdf8" fillOpacity="0.45" stroke="#0284c7" strokeWidth="1.2" />
                    <rect x="163" y="28" width="14" height="82" fill="#38bdf8" fillOpacity="0.45" stroke="#0284c7" strokeWidth="1.2" />
                    {/* EPDM klínové těsnění */}
                    <polygon points="103,75 115,75 115,112 98,112" fill="#18181b" />
                    <polygon points="177,75 189,75 194,112 177,112" fill="#18181b" />
                    {/* Podložka a drenáž */}
                    <rect x="108" y="112" width="76" height="14" fill="#64748b" stroke="#0f172a" strokeWidth="1" />
                    <line x1="177" y1="88" x2="255" y2="58" stroke="#0f172a" strokeWidth="1" />
                    <text x="260" y="61" fontSize="9.5" fontFamily="monospace" fill="#0f172a">
                      Izolační trojsklo {params.glassType}
                    </text>
                    <line x1="186" y1="98" x2="255" y2="95" stroke="#0f172a" strokeWidth="1" />
                    <text x="260" y="98" fontSize="9.5" fontFamily="monospace" fill="#0f172a">
                      Těsnění EPDM-261115 (5:1)
                    </text>
                    <line x1="182" y1="120" x2="255" y2="128" stroke="#0f172a" strokeWidth="1" />
                    <text x="260" y="131" fontSize="9.5" fontFamily="monospace" fill="#0f172a">
                      Odvodňovací můstek &amp; výztuha
                    </text>
                  </svg>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: NC Kódy pro pily */}
          {activeTab === 'nc-code' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="text-xs text-[#94a3b8]">Cílová dvoulaločná / pokosová pila:</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setSelectedMachine('pressta-eisele')}
                      className={`px-3 py-1 text-xs font-semibold border ${
                        selectedMachine === 'pressta-eisele'
                          ? 'border-[#0098ff] bg-[#0098ff]/20 text-[#0098ff]'
                          : 'border-[#2d3340] bg-[#181b22] text-[#94a3b8]'
                      }`}
                    >
                      Pressta Eisele (Kotouč 550mm, prořez 4.0mm)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedMachine('graule-zs')}
                      className={`px-3 py-1 text-xs font-semibold border ${
                        selectedMachine === 'graule-zs'
                          ? 'border-[#0098ff] bg-[#0098ff]/20 text-[#0098ff]'
                          : 'border-[#2d3340] bg-[#181b22] text-[#94a3b8]'
                      }`}
                    >
                      Graule ZS (Kotouč 500mm, prořez 4.2mm)
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    handleDownloadFile(
                      `SawData_${selectedMachine}_${params.widthMm}x${params.depthMm}.nc`,
                      activeGcode,
                      'text/plain',
                    )
                  }
                  className="flex items-center gap-1.5 border border-[#2d3340] bg-[#1c2027] px-2.5 py-1 text-xs text-[#0098ff] hover:bg-[#20242d]"
                >
                  <Download size={12} />
                  <span>Stáhnout NC data (.NC)</span>
                </button>
              </div>

              {/* Okno s G-kódem */}
              <pre className="h-[460px] overflow-auto border border-[#2d3340] bg-[#0d1017] p-3 font-mono text-xs text-[#38bdf8] leading-relaxed">
                {activeGcode}
              </pre>
            </div>
          )}

          {/* TAB 3: Kusovník & EPDM (BOM) */}
          {activeTab === 'bom' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#94a3b8]">
                  Přesný výrobní kusovník s hrubou řeznou délkou, úhly a odečteným EPDM těsněním:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const csvRows = [
                      'Pol;Název dílu;Katalogový kód;Čistá délka [mm];Hrubá délka [mm];Úhel začátek [°];Úhel konec [°];Pila',
                      ...cuttingList.map(
                        (c, i) =>
                          `${i + 1};${c.targetPartName};${c.targetProfileId};${c.netLengthMm};${c.grossLengthMm};${c.angleStartDeg};${c.angleEndDeg};${c.sawMachine}`,
                      ),
                    ].join('\n');
                    handleDownloadFile(`BOM_Cortizo_${params.widthMm}x${params.depthMm}.csv`, csvRows, 'text/csv');
                  }}
                  className="flex items-center gap-1.5 border border-[#2d3340] bg-[#1c2027] px-2.5 py-1 text-xs text-[#0098ff] hover:bg-[#20242d]"
                >
                  <Download size={12} />
                  <span>Exportovat CSV (.CSV)</span>
                </button>
              </div>

              {/* Tabulka řezaných hliníkových profilů */}
              <div className="border border-[#2d3340] bg-[#181b22]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#2d3340] bg-[#1c2027] text-[#94a3b8]">
                      <th className="p-2">#</th>
                      <th className="p-2">Název dílu</th>
                      <th className="p-2">Profil Cortizo</th>
                      <th className="p-2 text-right">Čistá délka</th>
                      <th className="p-2 text-right">Hrubá (prořez)</th>
                      <th className="p-2 text-center">Úhly řezu</th>
                      <th className="p-2">Stroj / Kerf</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2d3340]/60">
                    {cuttingList.map((cut, idx) => (
                      <tr key={cut.id} className="hover:bg-[#20242d]">
                        <td className="p-2 text-[#64748b]">{idx + 1}</td>
                        <td className="p-2 font-semibold text-[#e2e8f0]">{cut.targetPartName}</td>
                        <td className="p-2 font-mono text-[#0098ff]">{cut.targetProfileId}</td>
                        <td className="p-2 text-right font-mono text-[#cbd5e1]">{cut.netLengthMm} mm</td>
                        <td className="p-2 text-right font-mono font-bold text-[#10b981]">
                          {cut.grossLengthMm} mm
                        </td>
                        <td className="p-2 text-center font-mono text-[#ff7f00]">
                          {cut.angleStartDeg}° / {cut.angleEndDeg}°
                        </td>
                        <td className="p-2 text-[#94a3b8]">{cut.sawMachine} (4.0mm)</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Sekce EPDM těsnění */}
              <div className="border border-[#2d3340] bg-[#181b22] p-3">
                <div className="mb-2 font-bold uppercase tracking-wider text-xs text-[#0098ff] flex items-center gap-1.5">
                  <Layers size={14} />
                  <span>Výpočet EPDM těsnění s odečtem rohovníků (4 × 42 mm = 168 mm)</span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  {epdmCalculations.map((calc) => (
                    <div key={calc.profileId} className="border border-[#2d3340] bg-[#14161c] p-2.5 space-y-1">
                      <div className="font-semibold text-[#e2e8f0]">{calc.gasketNameCs}</div>
                      <div className="text-[10px] text-[#64748b]">Kód: {calc.gasketCode}</div>
                      <div className="flex justify-between text-[#94a3b8]">
                        <span>Teoretický obvod:</span>
                        <span className="font-mono">{calc.perimeterTheoreticalMm} mm</span>
                      </div>
                      <div className="flex justify-between text-[#ff7f00]">
                        <span>Odečet rohovníků:</span>
                        <span className="font-mono">-{calc.cornerDeductionMm} mm</span>
                      </div>
                      <div className="flex justify-between text-[#10b981]">
                        <span>Montážní rezerva (+1.5%):</span>
                        <span className="font-mono">+{calc.thermalCompensationMm} mm</span>
                      </div>
                      <div className="flex justify-between border-t border-[#2d3340] pt-1 font-bold text-[#0098ff]">
                        <span>Čistá délka těsnění:</span>
                        <span className="font-mono">{calc.netGasketMeters} m ({calc.netGasketLengthMm} mm)</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: Sklad zbytků & MES */}
          {activeTab === 'remnants' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="border border-[#10b981]/40 bg-[#10b981]/10 p-3">
                  <div className="text-[11px] text-[#94a3b8]">Ušetřené skladové tyče (6500mm):</div>
                  <div className="font-mono text-2xl font-bold text-[#10b981]">
                    +{remnantPlan.stockBarsSaved} ks
                  </div>
                </div>
                <div className="border border-[#0098ff]/40 bg-[#0098ff]/10 p-3">
                  <div className="text-[11px] text-[#94a3b8]">Použité odřezky z remaku:</div>
                  <div className="font-mono text-2xl font-bold text-[#0098ff]">
                    {remnantPlan.remnantsReused.length} ks
                  </div>
                </div>
                <div className="border border-[#ff7f00]/40 bg-[#ff7f00]/10 p-3">
                  <div className="text-[11px] text-[#94a3b8]">Snížení odpadu profilů:</div>
                  <div className="font-mono text-2xl font-bold text-[#ff7f00]">
                    -{remnantPlan.totalWasteReductionPercentage} %
                  </div>
                </div>
              </div>

              <div className="border border-[#2d3340] bg-[#181b22] p-3">
                <div className="mb-2 font-bold uppercase text-xs text-[#e2e8f0]">
                  Alokace řezaných kusů proti skladu zbytků
                </div>
                {remnantPlan.remnantsReused.length > 0 ? (
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#2d3340] text-[#94a3b8]">
                        <th className="p-2">ID Odřezku</th>
                        <th className="p-2">Profil</th>
                        <th className="p-2 text-right">Původní délka</th>
                        <th className="p-2 text-right">Vyříznutý kus</th>
                        <th className="p-2 text-right">Zbývající zbytek</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#2d3340]">
                      {remnantPlan.remnantsReused.map((r) => (
                        <tr key={r.remnantId} className="hover:bg-[#20242d]">
                          <td className="p-2 font-mono text-[#0098ff]">{r.remnantId}</td>
                          <td className="p-2 text-[#cbd5e1]">{r.profileCode}</td>
                          <td className="p-2 text-right font-mono text-[#94a3b8]">{r.remnantLengthMm} mm</td>
                          <td className="p-2 text-right font-mono font-bold text-[#10b981]">{r.cutPieceLengthMm} mm</td>
                          <td className="p-2 text-right font-mono text-[#ff7f00]">{r.remainingWasteMm} mm</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="p-3 text-center text-xs text-[#94a3b8]">
                    Všechny kusy budou nařezány ze standardních skladových tyčí 6500 mm. Vzniklé odřezky budou automaticky zaevidovány do skladu zbytků pro příští zakázku.
                  </div>
                )}
              </div>

              {/* Grafický nářezový plán 6500 mm skladových tyčí */}
              <div className="border border-[#2d3340] bg-[#181b22] p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-bold uppercase text-xs text-[#e2e8f0]">
                    1D Grafický nářezový plán tyčí 6500 mm (prořez 4 mm, ořez konců 100 mm)
                  </span>
                  <span className="font-mono text-xs text-[#0098ff]">
                    Celkové využití: {optimize6500MmBarNesting(cuttingList, 4, 100).overallUtilizationPct} %
                  </span>
                </div>
                <div className="space-y-2">
                  {optimize6500MmBarNesting(cuttingList, 4, 100).bars.map((bar) => (
                    <div key={bar.barNumber} className="border border-[#2d3340] bg-[#14161c] p-2">
                      <div className="mb-1 flex items-center justify-between text-[10.5px]">
                        <span className="font-mono font-bold text-[#e2e8f0]">
                          Tyč #{bar.barNumber} · <span className="text-[#0098ff]">{bar.profileId}</span>
                        </span>
                        <span className="font-mono text-[#94a3b8]">
                          Využití <strong className="text-[#10b981]">{bar.utilizationPct} %</strong> · Zbytek {bar.wasteMm} mm
                        </span>
                      </div>
                      <div className="flex h-6 w-full border border-[#2d3340] bg-[#0d1017]">
                        {bar.cuts.map((cut, cIdx) => (
                          <div
                            key={`${bar.barNumber}-${cIdx}`}
                            style={{ width: `${Math.max(4, (cut.grossLengthMm / bar.stockLengthMm) * 100)}%` }}
                            title={`${cut.partName}: ${cut.netLengthMm} mm`}
                            className="flex items-center justify-center overflow-hidden border-r border-[#14161c] bg-[#0098ff]/30 px-1 font-mono text-[9.5px] text-[#e0f2fe]"
                          >
                            <span className="truncate">{cut.netLengthMm}</span>
                          </div>
                        ))}
                        {bar.wasteMm > 0 && (
                          <div
                            style={{ width: `${(bar.wasteMm / bar.stockLengthMm) * 100}%` }}
                            className="flex items-center justify-center overflow-hidden bg-[#1c2027] px-1 font-mono text-[9px] text-[#64748b]"
                          >
                            <span className="truncate">{bar.wasteMm}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: Digitální dvojče & FEM Sníh */}
          {activeTab === 'fem-digital-twin' && (
            <div className="space-y-4">
              <div className="border border-[#2d3340] bg-[#181b22] p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-[#2d3340] pb-2">
                  <div className="font-bold text-sm text-[#e2e8f0]">
                    Statická FEM Analýza krokví pod sněhovým zatížením (ČSN EN 1991-1-3 / Eurokód 1)
                  </div>
                  <span
                    className={`font-mono text-xs font-bold px-2 py-0.5 border ${
                      femSnow.isSafe
                        ? 'border-[#10b981]/40 bg-[#10b981]/20 text-[#10b981]'
                        : 'border-[#ef4444]/40 bg-[#ef4444]/20 text-[#ef4444]'
                    }`}
                  >
                    {femSnow.isSafe ? 'VYHOVUJE NORMĚ' : 'PŘEKROČEN LIMIT'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[#94a3b8]">
                      <span>Rozpětí krokve (L):</span>
                      <span className="font-mono text-[#cbd5e1]">{femSnow.rafterSpanMm} mm</span>
                    </div>
                    <div className="flex justify-between text-[#94a3b8]">
                      <span>Rozteč mezi krokvemi:</span>
                      <span className="font-mono text-[#cbd5e1]">{femSnow.rafterSpacingMm} mm</span>
                    </div>
                    <div className="flex justify-between text-[#94a3b8]">
                      <span>Sklon střechy (α):</span>
                      <span className="font-mono text-[#cbd5e1]">{femSnow.roofPitchDeg}°</span>
                    </div>
                    <div className="flex justify-between text-[#94a3b8]">
                      <span>Tvarový součinitel (μ1):</span>
                      <span className="font-mono text-[#cbd5e1]">{femSnow.shapeCoefficientMu1}</span>
                    </div>
                    <div className="flex justify-between text-[#94a3b8]">
                      <span>Liniové zatížení sněhem (q):</span>
                      <span className="font-mono text-[#cbd5e1]">{femSnow.designSnowLoadQKnM} kN/m</span>
                    </div>
                  </div>

                  <div className="space-y-1.5 border-l border-[#2d3340] pl-4">
                    <div className="flex justify-between text-[#94a3b8]">
                      <span>Moment setrvačnosti (Ix):</span>
                      <span className="font-mono text-[#cbd5e1]">{femSnow.momentOfInertiaIxCm4} cm⁴</span>
                    </div>
                    <div className="flex justify-between text-[#94a3b8]">
                      <span>Modul pružnosti (E):</span>
                      <span className="font-mono text-[#cbd5e1]">{femSnow.youngsModulusMpa} MPa (AW-6060 T66)</span>
                    </div>
                    <div className="flex justify-between text-[#94a3b8]">
                      <span>Max. vypočtený průhyb:</span>
                      <span
                        className={`font-mono font-bold ${
                          femSnow.isSafe ? 'text-[#10b981]' : 'text-[#ef4444]'
                        }`}
                      >
                        {femSnow.maxDeflectionMm} mm
                      </span>
                    </div>
                    <div className="flex justify-between text-[#94a3b8]">
                      <span>Limit průhybu (L/200):</span>
                      <span className="font-mono text-[#cbd5e1]">{femSnow.allowableDeflectionLimitMm} mm</span>
                    </div>
                    <div className="flex justify-between border-t border-[#2d3340] pt-1 text-[#94a3b8]">
                      <span>Bezpečnostní faktor:</span>
                      <span className="font-mono font-bold text-[#0098ff]">{femSnow.safetyFactor}x</span>
                    </div>
                  </div>
                </div>

                <div
                  className={`border p-2.5 text-xs ${
                    femSnow.isSafe
                      ? 'border-[#10b981]/30 bg-[#10b981]/10 text-[#6ee7b7]'
                      : 'border-[#ef4444]/40 bg-[#ef4444]/15 text-[#fca5a5]'
                  }`}
                >
                  {femSnow.statusMessageCs}
                </div>
              </div>

              {/* Tepelný most PA66 */}
              <div className="border border-[#2d3340] bg-[#181b22] p-4 space-y-2">
                <div className="font-bold text-sm text-[#e2e8f0]">
                  Certifikát tepelných mostů a rizika kondenzace (ČSN 73 0540-2)
                </div>
                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div className="border border-[#2d3340] bg-[#14161c] p-2">
                    <div className="text-[#94a3b8]">Polyamidový pásek:</div>
                    <div className="font-bold text-[#0098ff]">{thermal.thermalBreakType} ({thermal.thermalBreakWidthMm} mm)</div>
                  </div>
                  <div className="border border-[#2d3340] bg-[#14161c] p-2">
                    <div className="text-[#94a3b8]">Vnitřní povrchová teplota:</div>
                    <div className="font-bold text-[#10b981]">{thermal.interiorSurfaceTempC} °C (Rosný bod: {thermal.dewPointTempC} °C)</div>
                  </div>
                  <div className="border border-[#2d3340] bg-[#14161c] p-2">
                    <div className="text-[#94a3b8]">Teplotní faktor f_Rsi:</div>
                    <div className="font-bold text-[#10b981]">{thermal.temperatureFactorF_Rsi} ≥ 0.70</div>
                  </div>
                </div>
                <div className="border border-[#10b981]/30 bg-[#10b981]/10 p-2 text-xs text-[#6ee7b7]">
                  {thermal.isCompliantCs}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
