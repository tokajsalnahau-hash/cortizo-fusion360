import { useState } from 'react';
import { CheckCircle2, ChevronRight, Info, ShieldAlert, Wrench, X } from 'lucide-react';

export interface CortizoHardwareModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
}

export function CortizoHardwareModal({ isOpen, onClose }: CortizoHardwareModalProps) {
  const [selectedSystem, setSelectedSystem] = useState<string>('COR-4200');

  if (!isOpen) return null;

  const systems = [
    {
      id: 'COR-4200',
      name: 'COR 4200 Posuvný systém',
      family: 'sliding',
      depthMm: '70 mm (rám) / 45 mm (křídlo)',
      glazingMm: 'až 28 mm (dvojsklo i trojsklo)',
      uw: 'od 1.2 W/m²K',
      description:
        'Posuvný systém s přerušeným tepelným mostem. Nabízí 2- a 3-kolejnicový rám, nerezové vyměnitelné kolejnice a labyrintový středový profil o šířce pouhých 60 mm. Vhodné pro velkoformátová přední pole zimních zahrad do hmotnosti křídla 300 kg.',
      hardware: [
        'Tandemové pojezdové vozíky s nerezovými jehlovými ložisky',
        'Labyrintové kartáčkové těsnění s polypropylenovým jádrem',
        'Vícebodový hákový posuvný zámek s bezpečnostním dorazem',
      ],
      cuts: 'Řezy 45° na pokos pro rám i křídla, srážky pro prořez pily 4 mm',
    },
    {
      id: 'COR-VISION-PLUS',
      name: 'COR Vision & COR Vision Plus',
      family: 'sliding',
      depthMm: '116 mm / 180 mm (skrytý rám v podlaze)',
      glazingMm: 'až 54 mm (velkoformátové trojsklo)',
      uw: 'od 0.9 W/m²K',
      description:
        'Minimalistický bezrámový posuvný systém s pohledovou šířkou středového sloupku jen 20–25 mm. Automatický upgrade pro nadlimitní rozpony a výšky křídel nad 2700 mm (až 700 kg / motorizované křídlo).',
      hardware: [
        'Nerezové ložiskové pojezdy v integrovaném rámu (až 700 kg)',
        'Motorizovaný pohon s čidly přivření a koncovými dorazy',
        'Vícebodové zavírací táhlo se skrytou klikou',
      ],
      cuts: 'Řezy 90° tupé s těsnícími rohy a CNC výřezy odvodňovacích komor',
    },
    {
      id: 'COR-70',
      name: 'COR 70 Okenní a obvodový systém',
      family: 'window',
      depthMm: '70 mm (rám) / 78 mm (křídlo)',
      glazingMm: 'až 54 mm (izolační trojsklo)',
      uw: 'od 0.8 W/m²K',
      description:
        'Prémiový okenní profil s 34mm polyamidovými izolačními můstky PA66 GF25 a středovým těsněním z koextrudovaného EPDM. Slouží jako nosné obvodové svislé stěny zimní zahrady, rohy a fixní i otevíravě-sklopná okna.',
      hardware: [
        'Kování pro Euro-drážku 16 mm s mikroventilací',
        'Lisovací a šroubovací rohovníky z hliníkové slitiny',
        'T-spojky příček s odvodňovacím těsněním',
      ],
      cuts: '45° pokosové spoje, 90° tupé spoje příček a sloupků',
    },
    {
      id: 'COR-70-IND',
      name: 'COR 70 Industrial (Loftový vzhled)',
      family: 'window',
      depthMm: '70 mm',
      glazingMm: 'až 54 mm',
      uw: 'od 0.85 W/m²K',
      description:
        'Designová varianta COR 70 se zkosenými hranami a subtilním pohledovým rámem evokujícím historické ocelové prosklené konstrukce a oranžérie.',
      hardware: ['Skryté kování, stylové retro kliky a zkosené zasklívací lišty'],
      cuts: 'Ostré pokosové spoje 45° s kontrolou lícování zkosení',
    },
    {
      id: 'MILLENNIUM-PLUS',
      name: 'Millennium Plus 70 / 80 Vchodové dveře',
      family: 'door',
      depthMm: '70 mm / 80 mm',
      glazingMm: 'až 64 mm',
      uw: 'od 0.9 W/m²K',
      description:
        'Vysoce zátěžový dveřní systém pro frekventované vstupy do zimních zahrad a teras. Možnost otevírání dovnitř i ven, bezbariérový práh a automatická padací těsnící lišta pro nulovou infiltraci vzduchu a vody.',
      hardware: [
        '3/5bodový bezpečnostní hákový zámek Cortizo 301052',
        'Třídílné zátěžové panty Dr. Hahn / WALA (nosnost 200 kg)',
        'Automatická padací lišta prahu s nastavitelným chodem',
      ],
      cuts: '45° rohy s vysokopevnostními rohovníky, odtokové drážky prahu',
    },
    {
      id: 'COR-ROOF',
      name: 'COR 2000 & COR Roof Střešní systém',
      family: 'facade_roof',
      depthMm: 'Krokve 50×120 mm / Žlab 140 mm',
      glazingMm: 'až 44 mm (bezpečnostní ESG/VSG)',
      uw: 'od 1.0 W/m²K',
      description:
        'Komplexní střešní konstrukce pro zimní zahrady, verandy a světlíky. Umožňuje sklony střechy od 5° do 45°. Obsahuje integrovaný nosný okapový žlab s čely, pozednici se stěnovým odkapem a krokve s vnitřní dutinou pro přídavnou ocelovou výztuhu proti průhybu od sněhu.',
      hardware: [
        'Přítlačné hliníkové lišty s nerez šrouby A2 DIN 7981 po 250 mm',
        'Zaklapávací krycí klapačky RAL 7016 / Elox',
        'Střešní větrací světlík s nůžkami Hautau FL 190',
      ],
      cuts: 'Krokve pod úhlem sklonu střechy (typicky 10°–15°), pozednice a žlab 90°',
    },
    {
      id: 'COR-60',
      name: 'COR 60 Standardní okenní systém',
      family: 'window',
      depthMm: '60 mm (rám) / 68 mm (křídlo)',
      glazingMm: 'až 48 mm',
      uw: 'od 1.0 W/m²K',
      description:
        'Univerzální systém s 25mm přerušeným tepelným mostem. Používá se pro ekonomičtější varianty menších konstrukcí (limit výšky 2400 mm, šířky 4000 mm; při překročení systém provede automatický upgrade na COR 70).',
      hardware: ['Standardní okenní kování s obvodovým čepovým zamykáním', 'Rohovníky komor 28 mm'],
      cuts: '45° pokosové řezy',
    },
    {
      id: 'MILLENNIUM-2000',
      name: 'Millennium 2000 Dveřní řada',
      family: 'door',
      depthMm: '45 mm (bez PTM)',
      glazingMm: 'až 30 mm',
      uw: 'pro vnitřní předěly',
      description:
        'Ekonomické dveřní řešení bez tepelného mostu pro vnitřní dělicí příčky mezi zimní zahradou a obytným prostorem domu.',
      hardware: ['Jednobodové a tříbodové zámky, válcové panty'],
      cuts: '45° pokosové spoje',
    },
  ];

  const current = systems.find((s) => s.id === selectedSystem) ?? systems[0]!;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="hw-title"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm select-none"
    >
      <div className="relative flex max-h-[86vh] w-[920px] flex-col border border-[#2d3340] bg-[#181b22] text-[#cbd5e1] shadow-2xl">
        {/* Záhlaví */}
        <div className="flex h-10 items-center justify-between border-b border-[#2d3340] bg-[#14161c] px-4">
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-[#0098ff]" />
            <h2 id="hw-title" className="text-xs font-bold uppercase tracking-wider text-[#f1f5f9]">
              Katalog hliníkových systémů a kování Cortizo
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

        {/* Tělo - dva sloupce */}
        <div className="flex flex-1 overflow-hidden">
          {/* Levý panel - seznam systémů */}
          <div className="w-[290px] border-r border-[#2d3340] bg-[#14161c] p-2 overflow-y-auto space-y-1">
            <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#64748b]">
              Certifikované řady Cortizo
            </div>
            {systems.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedSystem(s.id)}
                className={`flex w-full cursor-pointer items-center justify-between px-2.5 py-2 text-left text-xs transition-colors border ${
                  selectedSystem === s.id
                    ? 'border-[#0098ff] bg-[#1c2536] text-[#0098ff] font-bold'
                    : 'border-transparent text-[#cbd5e1] hover:bg-[#202530]'
                }`}
              >
                <div className="truncate">
                  <div className="truncate">{s.name}</div>
                  <div className={`text-[10px] ${selectedSystem === s.id ? 'text-[#7dd3fc]' : 'text-[#64748b]'}`}>
                    {s.depthMm}
                  </div>
                </div>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" />
              </button>
            ))}

            {/* Upozornění na striktní vyřazení COR 70 HO */}
            <div className="mt-3 border border-amber-500/40 bg-amber-950/40 p-2 text-[10.5px] text-amber-200">
              <div className="flex items-center gap-1 font-bold text-amber-400 mb-0.5">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>COR 70 HO striktně vyřazen</span>
              </div>
              Systém COR 70 HO (skryté křídlo) je v Cortizo DAG pravidlech blokován pro zimní zahrady z důvodu nedostatečného osazení těsnění a statiky krokví.
            </div>
          </div>

          {/* Pravý panel - detail vybraného systému */}
          <div className="flex-1 overflow-y-auto p-5 text-xs space-y-4 bg-[#181b22]">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#f1f5f9]">{current.name}</h3>
                <span className="border border-emerald-500/40 bg-emerald-950/50 px-2 py-0.5 text-[10.5px] font-bold text-emerald-400">
                  Certifikováno Cortizo
                </span>
              </div>
              <p className="mt-1.5 text-xs text-[#94a3b8] leading-relaxed">{current.description}</p>
            </div>

            {/* Klíčové parametry */}
            <div className="grid grid-cols-3 gap-3 border border-[#2d3340] bg-[#14161c] p-3 text-[11px]">
              <div>
                <span className="text-[#64748b]">Stavební hloubka:</span>
                <div className="font-bold text-[#f1f5f9] mt-0.5">{current.depthMm}</div>
              </div>
              <div>
                <span className="text-[#64748b]">Rozsah zasklení:</span>
                <div className="font-bold text-[#f1f5f9] mt-0.5">{current.glazingMm}</div>
              </div>
              <div>
                <span className="text-[#64748b]">Tepelná izolace Uw:</span>
                <div className="font-bold text-emerald-400 mt-0.5">{current.uw}</div>
              </div>
            </div>

            {/* Specifikace kování */}
            <div>
              <h4 className="mb-1.5 font-bold uppercase tracking-wider text-[11px] text-[#94a3b8]">
                Kompatibilní kování a mechanismy:
              </h4>
              <ul className="space-y-1.5">
                {current.hardware.map((hw, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-[#cbd5e1]">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0098ff] mt-0.5" />
                    <span>{hw}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Řezy a příprava výroby */}
            <div>
              <h4 className="mb-1.5 font-bold uppercase tracking-wider text-[11px] text-[#94a3b8]">
                Řezy profilů a technologické operace:
              </h4>
              <div className="border border-[#2d3340] bg-[#14161c] p-2.5 text-[#cbd5e1] font-mono text-[11px]">
                {current.cuts}
              </div>
            </div>

            {/* Detaily o odvodnění a těsnění */}
            <div className="flex items-center gap-2 border border-[#0098ff]/35 bg-[#112233] p-2.5 text-[11px] text-[#bae6fd]">
              <Info className="h-4 w-4 shrink-0 text-[#0098ff]" />
              <span>
                Všechny profily obsahují certifikované odvodňovací drážky pro CNC frézování s krytkami pro odvod kondenzátu ven z konstrukce.
              </span>
            </div>
          </div>
        </div>

        {/* Patička */}
        <div className="flex h-12 items-center justify-end border-t border-[#2d3340] bg-[#14161c] px-4">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer bg-[#0098ff] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#007acc]"
          >
            Zavřít katalog
          </button>
        </div>
      </div>
    </div>
  );
}
