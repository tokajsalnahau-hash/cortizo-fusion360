import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Layers, Printer, Scissors, X } from 'lucide-react';
import type { WinterGardenParams } from '../../render/FusionSceneManager';
import { calculateEpdmGasketNet } from '../cortizoIndustrialProductionEngine';
import { buildManufacturingReleasePackage } from '../cortizoDagProductionBridge';
import { computeGlazierGlassOrder, optimize6500MmBarNesting } from '../cortizoBarNestingEngine';

export interface CortizoBomModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly params: WinterGardenParams;
}

export function CortizoBomModal({ isOpen, onClose, params }: CortizoBomModalProps) {
  const [activeTab, setActiveTab] = useState<'profiles' | 'gaskets' | 'glass' | 'hardware' | 'nesting'>('profiles');

  const mrpData = useMemo(() => buildManufacturingReleasePackage(params), [params]);
  const nestingPlan = useMemo(
    () => optimize6500MmBarNesting(mrpData.cuttingList, 4, 100),
    [mrpData.cuttingList],
  );
  const glassOrder = useMemo(() => computeGlazierGlassOrder(params), [params]);

  if (!isOpen) return null;

  const { widthMm, depthMm, frontHeightMm, ridgeHeightMm, rafterCount } = params;
  const deltaH = ridgeHeightMm - frontHeightMm;
  const rafterLengthMm = Math.round(Math.sqrt(depthMm * depthMm + deltaH * deltaH));
  const pitchDeg = Math.round(((Math.atan2(deltaH, depthMm) * 180) / Math.PI) * 10) / 10;

  // Výpočet kusovníku profilů s přesnými kódy Cortizo
  const profileItems = [
    { code: 'COR-70-POST-80', name: 'Rohový sloupek 90° (COR 70)', qty: 2, lengthMm: frontHeightMm, cutL: '90°', cutR: '90°', weightKg: (frontHeightMm * 2 * 3.4) / 1000 },
    { code: 'COR-70-POST-80', name: 'Stěnový sloupek zadní (COR 70)', qty: 2, lengthMm: ridgeHeightMm, cutL: '90°', cutR: '90°', weightKg: (ridgeHeightMm * 2 * 3.4) / 1000 },
    ...(widthMm > 5000
      ? [{ code: 'COR-70-COMP-80110', name: 'Statický vyztužený sloupek střední (>5 m)', qty: 1, lengthMm: frontHeightMm, cutL: '90°', cutR: '90°', weightKg: (frontHeightMm * 5.1) / 1000 }]
      : []),
    { code: 'COR-2000-SILL', name: 'Podkladový rám & okapnička (COR 2000)', qty: 1, lengthMm: widthMm, cutL: '45°', cutR: '45°', weightKg: (widthMm * 2.1) / 1000 },
    { code: 'COR-70-SILL-SIDE', name: 'Boční soklový & šikmý horní profil L+P (COR 70)', qty: 4, lengthMm: rafterLengthMm - 160, cutL: `${pitchDeg}°`, cutR: '90°', weightKg: (depthMm * 4 * 2.5) / 1000 },
    { code: 'COR-4200-FRAME-2R', name: 'Spodní/horní rám posuvu (COR 4200 2-kolejnice)', qty: 2, lengthMm: widthMm - 160, cutL: '45°', cutR: '45°', weightKg: (widthMm * 2 * 2.8) / 1000 },
    { code: 'COR-4200-SASH-H', name: 'Vodorovné profily křídel posuvu (COR 4200)', qty: params.frontSliderSashes * 2, lengthMm: Math.round((widthMm - 160) / params.frontSliderSashes), cutL: '45°', cutR: '45°', weightKg: 18.5 },
    { code: 'COR-4200-SASH-V', name: 'Svislé profily a labyrint křídel (COR 4200)', qty: params.frontSliderSashes * 2, lengthMm: frontHeightMm - 80, cutL: '45°', cutR: '45°', weightKg: 24.2 },
    { code: 'COR-ROOF-RIDGE', name: 'Hřebenový nosník & pozednice u zdi (COR Roof)', qty: 1, lengthMm: widthMm, cutL: '90°', cutR: '90°', weightKg: (widthMm * 4.8) / 1000 },
    { code: 'COR-ROOF-GUTTER-140', name: 'Integrovaný okapový žlab 140 mm s nosnou komorou', qty: 1, lengthMm: widthMm + 80, cutL: '90°', cutR: '90°', weightKg: (widthMm * 5.6) / 1000 },
    { code: 'COR-ROOF-RAFTER-50120', name: 'Střešní nosná krokev 50×120 mm s dutinou pro výztuhu', qty: rafterCount, lengthMm: rafterLengthMm, cutL: `${pitchDeg}°`, cutR: `${pitchDeg}°`, weightKg: (rafterLengthMm * rafterCount * 4.2) / 1000 },
    { code: 'COR-ROOF-PRESSURE-50', name: 'Hliníková přítlačná lišta s EPDM těsněním', qty: rafterCount, lengthMm: rafterLengthMm, cutL: '90°', cutR: '90°', weightKg: (rafterLengthMm * rafterCount * 0.9) / 1000 },
    { code: 'COR-ROOF-COVER-CAP', name: 'Zaklapávací krycí lišta', qty: rafterCount, lengthMm: rafterLengthMm, cutL: '90°', cutR: '90°', weightKg: (rafterLengthMm * rafterCount * 0.6) / 1000 },
    { code: 'MILL-PLUS-DOOR-FRAME', name: 'Dveřní rám + zárubně Millennium Plus 70', qty: 3, lengthMm: Math.min(2150, frontHeightMm - 120), cutL: '45°', cutR: '45°', weightKg: 16.4 },
    { code: 'MILL-PLUS-DOOR-LEAF', name: 'Dveřní křídlo Millennium Plus 70 dovnitř', qty: 4, lengthMm: Math.min(2100, frontHeightMm - 150), cutL: '45°', cutR: '45°', weightKg: 22.8 },
  ];

  const outerEpdmCalc = calculateEpdmGasketNet('outer_frame', widthMm, frontHeightMm, 42, 1.5);
  const totalRafterMeters = (rafterLengthMm * rafterCount * 2) / 1000;

  const gasketItems = [
    {
      code: 'EPDM-261115',
      name: 'Vnější zasklívací guma COR 70 (odečet rohů 168 mm + rezerva 1.5%)',
      meters: Math.round((outerEpdmCalc.netGasketMeters * 2 + depthMm / 500) * 10) / 10,
      role: 'Obvodové zasklení rámů',
      detail: `Teoretický: ${outerEpdmCalc.perimeterTheoreticalMm} mm, Odečet rohů: -${outerEpdmCalc.cornerDeductionMm} mm, Předpětí: +${outerEpdmCalc.thermalCompensationMm} mm`,
    },
    {
      code: 'EPDM-261124',
      name: 'Vnitřní klínová guma 4–6 mm podle tloušťky skla',
      meters: Math.round((outerEpdmCalc.netGasketMeters * 2 + depthMm / 500) * 10) / 10,
      role: 'Fixace vnitřní zasklívací lišty',
      detail: 'Odečet vnitřních rohových srazů',
    },
    {
      code: 'EPDM-261136',
      name: 'Středové akustické a tepelné těsnění COR 70',
      meters: 24.5,
      role: 'Těsnění rámu a křídla',
      detail: 'Středová komora profilu',
    },
    {
      code: 'BRUSH-PILE-7MM',
      name: 'Těsnicí kartáčky posuvného systému COR 4200 (polypropylen)',
      meters: Math.round(params.frontSliderSashes * 8.5 * 10) / 10,
      role: 'Posuvné labyrinty a horní/dolní vedení',
      detail: 'Dvojitá řada kartáčků',
    },
    {
      code: 'EPDM-ROOF-BUTYL',
      name: 'Butylová páska a EPDM profil pod střešní krokve a skla',
      meters: Math.round((totalRafterMeters + (widthMm * 2) / 1000) * 10) / 10,
      role: 'Střešní hydroizolace krokví a pozednice',
      detail: 'UV odolná butylová páska',
    },
    {
      code: 'GASKET-DROP-SEAL',
      name: 'Automatická padací prahová lišta (Millennium Plus)',
      meters: 1.0,
      role: 'Spodní těsnění vchodových dveří',
      detail: 'Nulová vzduchová filtrace u podlahy',
    },
  ];

  const hardwareItems = [
    { code: 'HW-CORTIZO-301052', name: '3/5bodový bezpečnostní hákový zámek Cortizo 301052', qty: 1, unit: 'ks' },
    { code: 'HW-DR-HAHN-HINGE', name: 'Zátěžový 3-dílný dveřní pant Dr. Hahn / WALA', qty: 3, unit: 'ks' },
    { code: 'HW-HAUTAU-FL190', name: 'Nůžkový mechanismus střešního světlíku Hautau FL 190', qty: 1, unit: 'ks' },
    { code: 'HW-COR-4200-ROLLER', name: 'Nerezový tandemový pojezdový vozík pro COR 4200 (300 kg)', qty: params.frontSliderSashes * 2, unit: 'ks' },
    { code: 'HW-COR-70-CLEAT', name: 'Lisovací hliníkový rohovník komory rámu COR 70', qty: 16, unit: 'ks' },
    { code: 'HW-COR-ROOF-T-JOINT', name: 'T-spojka krokve a nosného žlabu s EPDM vložkou', qty: rafterCount * 2, unit: 'ks' },
    { code: 'SCREW-A2-DIN7981', name: 'Nerezový šroub přítlačné lišty 5.5×38 s těsněním (250 mm)', qty: Math.round((rafterLengthMm / 250) * rafterCount), unit: 'ks' },
    { code: 'DRAIN-CAP-BLACK', name: 'Plastová krytka odvodňovací drážky rámu (černá)', qty: 8, unit: 'ks' },
  ];

  const triggerDownload = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    let csv = 'Typ;Kód;Položka;Množství;Jednotka;Rozměry (mm);Technologická poznámka\n';
    for (const p of profileItems) {
      csv += `Profil;${p.code};"${p.name}";${p.qty};ks;${p.lengthMm};Řezy ${p.cutL}/${p.cutR}\n`;
    }
    for (const g of gasketItems) {
      csv += `Těsnění;${g.code};"${g.name}";${g.meters};bm;-;${g.role} (${g.detail})\n`;
    }
    for (const gl of glassOrder.panes) {
      csv += `Sklo;${gl.code};"${gl.positionCs}";${gl.qty};ks;${gl.widthMm}x${gl.heightMm};${gl.compositionCs} | Ug=${gl.ug} | ${gl.shapeNoteCs}\n`;
    }
    for (const h of hardwareItems) {
      csv += `Kování;${h.code};"${h.name}";${h.qty};${h.unit};-;\n`;
    }

    triggerDownload(`Cortizo_BOM_Zimni_Zahrada_${params.widthMm}x${params.depthMm}.csv`, csv);
  };

  const handleExportGlassCsv = () => {
    let csv = 'Kód;Pozice;Skladba skla;Počet (ks);Šířka (mm);Výška (mm);Tvar / Hrany;Plocha (m2);Ug;Bezpečnost\n';
    for (const gl of glassOrder.panes) {
      csv += `${gl.code};"${gl.positionCs}";"${gl.compositionCs}";${gl.qty};${gl.widthMm};${gl.heightMm};"${gl.shapeNoteCs}";${gl.areaM2};${gl.ug};"${gl.safetyClass}"\n`;
    }
    triggerDownload(`Objednavka_Skla_Cortizo_${params.widthMm}x${params.depthMm}.csv`, csv);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bom-title"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm select-none"
    >
      <div className="relative flex max-h-[86vh] w-[900px] flex-col border border-[#2d3340] bg-[#181b22] text-[#cbd5e1] shadow-2xl">
        {/* Záhlaví */}
        <div className="flex h-10 items-center justify-between border-b border-[#2d3340] bg-[#14161c] px-4">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-[#0098ff]" />
            <h2 id="bom-title" className="text-xs font-bold uppercase tracking-wider text-[#f1f5f9]">
              Výrobní kusovník BOM & Řezný plán Cortizo (Asociativní výstup)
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

        {/* Přepínač záložek */}
        <div className="flex overflow-x-auto border-b border-[#2d3340] bg-[#14161c] px-4 text-xs font-medium">
          {[
            { id: 'profiles', label: `1. Profily (${profileItems.length})` },
            { id: 'gaskets', label: `2. Těsnění EPDM (${gasketItems.length})` },
            { id: 'glass', label: `3. Rozpis skel (${glassOrder.totalPanesCount} tab.)` },
            { id: 'hardware', label: `4. Kování (${hardwareItems.length})` },
            { id: 'nesting', label: `5. Nářezový plán 6500 mm (${nestingPlan.totalBars6500Mm} tyčí)` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as typeof activeTab)}
              className={`cursor-pointer whitespace-nowrap border-b-2 px-3 py-2 text-xs transition-colors ${
                activeTab === t.id
                  ? 'border-[#0098ff] text-[#0098ff] font-bold bg-[#181b22]'
                  : 'border-transparent text-[#94a3b8] hover:text-[#f1f5f9]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tabulka */}
        <div className="flex-1 overflow-y-auto p-4 text-xs">
          {activeTab === 'profiles' && (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#2d3340] bg-[#14161c] text-[10.5px] uppercase text-[#94a3b8]">
                  <th className="p-2">Kód profilu</th>
                  <th className="p-2">Popis prvku</th>
                  <th className="p-2 text-center">Počet</th>
                  <th className="p-2 text-right">Délka (mm)</th>
                  <th className="p-2 text-center">Úhly řezu</th>
                  <th className="p-2 text-right">Hmotnost (kg)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#242934] font-mono text-[11px] tabular-nums">
                {profileItems.map((p, idx) => (
                  <tr key={idx} className="hover:bg-[#202530]">
                    <td className="p-2 font-semibold text-[#0098ff]">{p.code}</td>
                    <td className="p-2 font-sans text-[#e2e8f0]">{p.name}</td>
                    <td className="p-2 text-center">{p.qty} ks</td>
                    <td className="p-2 text-right font-bold text-[#f1f5f9]">{p.lengthMm}</td>
                    <td className="p-2 text-center text-[#94a3b8]">{p.cutL} / {p.cutR}</td>
                    <td className="p-2 text-right text-[#94a3b8]">{p.weightKg.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'gaskets' && (
            <div>
              <div className="mb-3 border border-[#0098ff]/35 bg-[#112233] p-2.5 text-[10.5px] text-[#bae6fd]">
                <strong>Výrobní pravidlo EPDM:</strong> Od teoretického obvodu rámu je automaticky odečteno 4× 42 mm pro rohové spojky a přičtena technologická montážní rezerva +1.5 % pro kompenzaci teplotní roztažnosti pryže.
              </div>
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#2d3340] bg-[#14161c] text-[10.5px] uppercase text-[#94a3b8]">
                    <th className="p-2">Kód těsnění</th>
                    <th className="p-2">Název a specifikace</th>
                    <th className="p-2 text-right">Délka (bm)</th>
                    <th className="p-2">Výpočtové pravidlo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#242934] font-mono text-[11px] tabular-nums">
                  {gasketItems.map((g, idx) => (
                    <tr key={idx} className="hover:bg-[#202530]">
                      <td className="p-2 font-semibold text-[#0098ff]">{g.code}</td>
                      <td className="p-2 font-sans text-[#e2e8f0]">{g.name}</td>
                      <td className="p-2 text-right font-bold text-[#f1f5f9]">{g.meters} bm</td>
                      <td className="p-2 font-sans text-[#94a3b8] text-[10px]">{g.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'glass' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between border border-[#2d3340] bg-[#14161c] px-3 py-2">
                <div className="flex items-center gap-4 text-[11px]">
                  <span className="flex items-center gap-1.5 font-semibold text-[#f1f5f9]">
                    <Layers className="h-3.5 w-3.5 text-[#0098ff]" />
                    <span>Objednávkový rozpis tabulí pro sklenáře</span>
                  </span>
                  <span className="font-mono text-[#94a3b8]">
                    Celkem tabulí: <strong className="text-[#f1f5f9]">{glassOrder.totalPanesCount} ks</strong>
                  </span>
                  <span className="font-mono text-[#94a3b8]">
                    Plocha celkem: <strong className="text-[#0098ff]">{glassOrder.totalAreaM2} m²</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleExportGlassCsv}
                  className="flex cursor-pointer items-center gap-1 border border-[#2d3340] bg-[#1c2027] px-2.5 py-1 text-[10.5px] font-semibold text-[#cbd5e1] hover:border-[#0098ff] hover:text-[#0098ff]"
                >
                  <Download className="h-3 w-3 text-[#0098ff]" />
                  <span>Stáhnout objednávku skla (.CSV)</span>
                </button>
              </div>

              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#2d3340] bg-[#14161c] text-[10.5px] uppercase text-[#94a3b8]">
                    <th className="p-2">Kód</th>
                    <th className="p-2">Pozice &amp; Skladba skla</th>
                    <th className="p-2 text-center">Ks</th>
                    <th className="p-2 text-right">Š × V (mm)</th>
                    <th className="p-2">Tvar / Poznámka</th>
                    <th className="p-2 text-right">Plocha</th>
                    <th className="p-2 text-center">Ug</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#242934] font-mono text-[11px] tabular-nums">
                  {glassOrder.panes.map((gl) => (
                    <tr key={gl.id} className="hover:bg-[#202530]">
                      <td className="p-2 font-semibold text-[#0098ff]">{gl.code}</td>
                      <td className="p-2 font-sans">
                        <div className="font-medium text-[#e2e8f0]">{gl.positionCs}</div>
                        <div className="text-[10px] text-[#94a3b8]">{gl.compositionCs} · {gl.safetyClass}</div>
                      </td>
                      <td className="p-2 text-center font-bold text-[#f1f5f9]">{gl.qty}</td>
                      <td className="p-2 text-right font-bold text-[#f1f5f9]">{gl.widthMm} × {gl.heightMm}</td>
                      <td className="p-2 font-sans text-[10.5px] text-[#cbd5e1]">{gl.shapeNoteCs}</td>
                      <td className="p-2 text-right">{gl.areaM2} m²</td>
                      <td className="p-2 text-center font-semibold text-emerald-400">{gl.ug}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'hardware' && (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#2d3340] bg-[#14161c] text-[10.5px] uppercase text-[#94a3b8]">
                  <th className="p-2">Katalogové číslo</th>
                  <th className="p-2">Popis příslušenství a kování</th>
                  <th className="p-2 text-center">Množství</th>
                  <th className="p-2 text-center">Jednotka</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#242934] font-mono text-[11px] tabular-nums">
                {hardwareItems.map((h, idx) => (
                  <tr key={idx} className="hover:bg-[#202530]">
                    <td className="p-2 font-semibold text-[#0098ff]">{h.code}</td>
                    <td className="p-2 font-sans text-[#e2e8f0]">{h.name}</td>
                    <td className="p-2 text-center font-bold text-[#f1f5f9]">{h.qty}</td>
                    <td className="p-2 text-center text-[#94a3b8]">{h.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'nesting' && (
            <div className="space-y-4">
              <div className="grid grid-cols-4 gap-3">
                <div className="border border-[#2d3340] bg-[#14161c] p-2.5">
                  <div className="text-[10px] uppercase text-[#94a3b8]">Skladové tyče 6500 mm</div>
                  <div className="font-mono text-xl font-bold text-[#0098ff]">{nestingPlan.totalBars6500Mm} ks</div>
                </div>
                <div className="border border-[#2d3340] bg-[#14161c] p-2.5">
                  <div className="text-[10px] uppercase text-[#94a3b8]">Celkové využití tyčí</div>
                  <div className="font-mono text-xl font-bold text-[#10b981]">{nestingPlan.overallUtilizationPct} %</div>
                </div>
                <div className="border border-[#2d3340] bg-[#14161c] p-2.5">
                  <div className="text-[10px] uppercase text-[#94a3b8]">Využité zbytky ze skladu</div>
                  <div className="font-mono text-xl font-bold text-[#f1f5f9]">{nestingPlan.remnantsUsed.length} ks</div>
                </div>
                <div className="border border-[#2d3340] bg-[#14161c] p-2.5">
                  <div className="text-[10px] uppercase text-[#94a3b8]">Prořez &amp; odpad</div>
                  <div className="font-mono text-xl font-bold text-[#94a3b8]">
                    {Math.round(nestingPlan.totalWasteMm / 100) / 10} m
                  </div>
                </div>
              </div>

              {nestingPlan.remnantsUsed.length > 0 && (
                <div className="border border-[#2d3340] bg-[#14161c] p-3">
                  <div className="mb-2 flex items-center gap-1.5 text-[10.5px] font-bold uppercase text-[#10b981]">
                    <Scissors className="h-3.5 w-3.5" />
                    <span>Prioritně spotřebováno ze skladu zbytků (před řezem nových 6500 mm tyčí)</span>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 md:grid-cols-2">
                    {nestingPlan.remnantsUsed.map((rem) => (
                      <div
                        key={rem.remnantId}
                        className="flex items-center justify-between border border-[#2d3340] bg-[#181b22] px-2.5 py-1.5 text-[10.5px]"
                      >
                        <div>
                          <span className="font-mono font-bold text-[#0098ff]">{rem.remnantId}</span>{' '}
                          <span className="text-[#e2e8f0]">→ {rem.cutPieceName}</span>
                        </div>
                        <span className="font-mono text-[#10b981]">
                          {rem.netLengthMm} / {rem.originalLengthMm} mm
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                {nestingPlan.bars.map((bar) => (
                  <div key={bar.barNumber} className="border border-[#2d3340] bg-[#14161c] p-2.5">
                    <div className="mb-1.5 flex items-center justify-between text-[11px]">
                      <div className="flex items-center gap-2">
                        <span className="border border-[#2d3340] bg-[#1c2027] px-1.5 py-0.5 font-mono font-bold text-[#f1f5f9]">
                          TYČ #{bar.barNumber}
                        </span>
                        <span className="font-mono font-semibold text-[#0098ff]">{bar.profileId}</span>
                        <span className="text-[#94a3b8]">(6500 mm, ořez konců {bar.trimMm} mm)</span>
                      </div>
                      <div className="font-mono text-[10.5px]">
                        <span className="text-[#10b981] font-bold">{bar.utilizationPct} %</span>
                        <span className="ml-2 text-[#94a3b8]">Zbytek: {bar.wasteMm} mm</span>
                      </div>
                    </div>

                    {/* Vizuální 1D pruh dělení tyče */}
                    <div className="flex h-7 w-full border border-[#2d3340] bg-[#0d1017]">
                      {bar.cuts.map((cut, cIdx) => {
                        const pct = Math.max(4, (cut.grossLengthMm / bar.stockLengthMm) * 100);
                        return (
                          <div
                            key={`${bar.barNumber}-${cIdx}`}
                            style={{ width: `${pct}%` }}
                            title={`${cut.partName}: čistá ${cut.netLengthMm} mm (hrubá vč. prořezu ${cut.grossLengthMm} mm)`}
                            className="flex items-center justify-center overflow-hidden border-r border-[#14161c] bg-[#0098ff]/25 px-1 font-mono text-[10px] text-[#e0f2fe]"
                          >
                            <span className="truncate">
                              {cut.netLengthMm} mm
                            </span>
                          </div>
                        );
                      })}
                      {bar.wasteMm > 0 && (
                        <div
                          style={{ width: `${(bar.wasteMm / bar.stockLengthMm) * 100}%` }}
                          className="flex items-center justify-center overflow-hidden bg-[#1c2027] px-1 font-mono text-[9.5px] text-[#64748b]"
                        >
                          <span className="truncate">{bar.wasteMm} mm</span>
                        </div>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap gap-2 text-[10px] text-[#94a3b8]">
                      {bar.cuts.map((cut, cIdx) => (
                        <span key={`lbl-${bar.barNumber}-${cIdx}`} className="font-mono">
                          • {cut.partName}: <strong className="text-[#e2e8f0]">{cut.netLengthMm} mm</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Patička */}
        <div className="flex h-12 items-center justify-between border-t border-[#2d3340] bg-[#14161c] px-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="flex cursor-pointer items-center gap-1.5 border border-[#2d3340] bg-[#181b22] px-3 py-1.5 text-xs font-semibold text-[#cbd5e1] hover:bg-[#202530] hover:text-[#0098ff]"
            >
              <Download className="h-3.5 w-3.5 text-[#0098ff]" />
              <span>Stáhnout CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex cursor-pointer items-center gap-1.5 border border-[#2d3340] bg-[#181b22] px-3 py-1.5 text-xs text-[#cbd5e1] hover:bg-[#202530]"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Tisk specifikace</span>
            </button>
          </div>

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
