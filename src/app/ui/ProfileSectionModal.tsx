import { useState } from 'react';
import { Eye, Layers, ShieldCheck, Thermometer, X } from 'lucide-react';
import type { WinterGardenParams } from '../../render/FusionSceneManager';
import {
  calculateFemSnowLoadDeflection,
  calculateThermalBridgeAnalysis,
} from '../cortizoDagProductionBridge';
import { CORTIZO_PROFILE_CATALOG_SPECS } from '../fusion360CortizoPythonGenerator';

export type ProfileSectionSystemKey =
  | 'COR 70'
  | 'COR 4200'
  | 'COR Roof'
  | 'Millennium Plus'
  | 'COR Vision Plus';

export interface ProfileSectionModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly params: WinterGardenParams;
}

const SECTION_SYSTEMS: readonly {
  readonly key: ProfileSectionSystemKey;
  readonly title: string;
  readonly subtitle: string;
  readonly uwValue: string;
  readonly ufValue: string;
  readonly gasketCode: string;
  readonly chambers: string;
}[] = [
  {
    key: 'COR 70',
    title: 'COR 70 Industrial / HO-Free',
    subtitle: 'Obvodový rám a boční fixní / otvíravé stěny',
    uwValue: '0.88 W/(m²·K)',
    ufValue: '1.15 W/(m²·K)',
    gasketCode: 'EPDM 608401 + Středové EPDM těsnění',
    chambers: '6 komor AW-6060 T66 + PA66 GF25 (35 mm)',
  },
  {
    key: 'COR 4200',
    title: 'COR 4200 Posuvný systém',
    subtitle: 'Přední bezbariérová kolejnice a posuvná křídla',
    uwValue: '1.08 W/(m²·K)',
    ufValue: '1.60 W/(m²·K)',
    gasketCode: 'Dvojité kartáčkové + EPDM dorazové',
    chambers: 'Kolejnicový rám 100 mm + PA66 GF25 (32 mm)',
  },
  {
    key: 'COR Roof',
    title: 'COR Roof Krokev 120',
    subtitle: 'Nosný střešní profil s přítlačnou lištou a odvodněním',
    uwValue: '0.92 W/(m²·K)',
    ufValue: '1.25 W/(m²·K)',
    gasketCode: '2× EPDM podsklenní + Butylová páska',
    chambers: 'Zesílená ocelová/Al výztužná komora (Ix 125.4 cm⁴)',
  },
  {
    key: 'Millennium Plus',
    title: 'Millennium Plus 70',
    subtitle: 'Vchodové dveře 3-pantové Dr. Hahn + zámek 301052',
    uwValue: '0.95 W/(m²·K)',
    ufValue: '1.35 W/(m²·K)',
    gasketCode: 'Tepelný práh 20 mm + dvojité EPDM',
    chambers: 'Vysokopevnostní dveřní profil 70 mm + PA66 (34 mm)',
  },
  {
    key: 'COR Vision Plus',
    title: 'COR Vision Plus Panorama',
    subtitle: 'Velkoformátový subtilní posuvný portál (pohled 25 mm)',
    uwValue: '0.82 W/(m²·K)',
    ufValue: '1.05 W/(m²·K)',
    gasketCode: 'Quad-seal EPDM + tepelná vložka kapsy',
    chambers: 'Skrytý rám 180 mm + zesílený můstek 38 mm',
  },
];

export function ProfileSectionModal({
  isOpen,
  onClose,
  params,
}: ProfileSectionModalProps) {
  const [selectedSystem, setSelectedSystem] = useState<ProfileSectionSystemKey>('COR 70');
  const [showIsotherms, setShowIsotherms] = useState(true);
  const [showDimensions, setShowDimensions] = useState(true);

  if (!isOpen) return null;

  const meta = SECTION_SYSTEMS.find((s) => s.key === selectedSystem) ?? SECTION_SYSTEMS[0]!;
  const spec = CORTIZO_PROFILE_CATALOG_SPECS[selectedSystem];
  const thermal = calculateThermalBridgeAnalysis(params);
  const fem = calculateFemSnowLoadDeflection(params);
  const isTriple = params.glassType !== 'double-vsg';
  const glassThicknessLabel = isTriple ? '44 mm (VSG 44.2 / Ar 16 / 4 / Ar 16 / 4)' : '28 mm (VSG 44.2 / Ar 16 / 6)';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="2D CAD řezy komorami profilů Cortizo a tepelné izotermy"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm select-none"
    >
      <div className="flex max-h-[92vh] w-[960px] max-w-[96vw] flex-col border border-[#2d3340] bg-[#181b22] text-[#cbd5e1] shadow-2xl">
        {/* Header */}
        <div className="flex h-10 items-center justify-between border-b border-[#2d3340] bg-[#14161c] px-4">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#0098ff]" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#f1f5f9]">
              Detailní 2D řezy komorami Cortizo &amp; FEM tepelné izotermy (ČSN EN ISO 10077-2)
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

        {/* System Switcher & Toggles */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2d3340] bg-[#14161c] px-4 py-2">
          <div className="flex flex-wrap items-center gap-1">
            {SECTION_SYSTEMS.map((sys) => (
              <button
                key={sys.key}
                type="button"
                onClick={() => setSelectedSystem(sys.key)}
                className={`cursor-pointer border px-2.5 py-1 text-[10.5px] font-bold uppercase transition-colors ${
                  selectedSystem === sys.key
                    ? 'border-[#0098ff] bg-[#0098ff] text-white'
                    : 'border-[#2d3340] bg-[#1c2027] text-[#94a3b8] hover:border-[#0098ff] hover:text-[#f1f5f9]'
                }`}
              >
                {sys.key}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowIsotherms((v) => !v)}
              className={`flex cursor-pointer items-center gap-1.5 border px-2.5 py-1 text-[10.5px] font-semibold ${
                showIsotherms
                  ? 'border-[#0098ff] bg-[#1c2536] text-[#0098ff]'
                  : 'border-[#2d3340] bg-[#1c2027] text-[#94a3b8]'
              }`}
            >
              <Thermometer className="h-3.5 w-3.5" />
              <span>Tepelné izotermy</span>
            </button>
            <button
              type="button"
              onClick={() => setShowDimensions((v) => !v)}
              className={`flex cursor-pointer items-center gap-1.5 border px-2.5 py-1 text-[10.5px] font-semibold ${
                showDimensions
                  ? 'border-[#0098ff] bg-[#1c2536] text-[#0098ff]'
                  : 'border-[#2d3340] bg-[#1c2027] text-[#94a3b8]'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>CAD Kóty</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-12">
          {/* Left 8 cols: Detailed 2D CAD Cross-Section SVG */}
          <div className="lg:col-span-8 flex flex-col border border-[#2d3340] bg-[#111318]">
            <div className="flex items-center justify-between border-b border-[#2d3340] bg-[#14161c] px-3 py-1.5 text-[10.5px]">
              <span className="font-bold text-[#f1f5f9]">{meta.title} — Příčný řez A-A (M 1:1)</span>
              <span className="font-mono text-[#0098ff]">
                Hloubka {spec.frameDepthMm} mm · Pohled {spec.faceWidthMm} mm · PA66 {spec.pa66BreakMm} mm
              </span>
            </div>

            <div className="flex-1 flex items-center justify-center p-3">
              <svg
                viewBox="0 0 640 380"
                className="w-full max-h-[410px]"
                role="img"
                aria-label={`Technický 2D řez komorami ${selectedSystem}`}
              >
                <defs>
                  <linearGradient id="isothermField" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#0284c7" stopOpacity="0.24" />
                    <stop offset="38%" stopColor="#38bdf8" stopOpacity="0.16" />
                    <stop offset="52%" stopColor="#10b981" stopOpacity="0.15" />
                    <stop offset="68%" stopColor="#f59e0b" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="#ef4444" stopOpacity="0.24" />
                  </linearGradient>
                  <pattern id="aluHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <line x1="0" y1="0" x2="0" y2="8" stroke="#64748b" strokeWidth="1" opacity="0.45" />
                  </pattern>
                  <pattern id="pa66Hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
                    <line x1="0" y1="0" x2="0" y2="6" stroke="#f59e0b" strokeWidth="1.2" opacity="0.65" />
                  </pattern>
                </defs>

                {/* CAD Grid */}
                <rect x="0" y="0" width="640" height="380" fill="#0f1217" />
                {Array.from({ length: 16 }).map((_, idx) => (
                  <line
                    key={`gx-${idx}`}
                    x1={idx * 40}
                    y1="0"
                    x2={idx * 40}
                    y2="380"
                    stroke="#1e2430"
                    strokeWidth="0.6"
                  />
                ))}
                {Array.from({ length: 10 }).map((_, idx) => (
                  <line
                    key={`gy-${idx}`}
                    x1="0"
                    y1={idx * 40}
                    x2="640"
                    y2={idx * 40}
                    stroke="#1e2430"
                    strokeWidth="0.6"
                  />
                ))}

                {/* Exterior / Interior Labels */}
                <text x="20" y="24" fontSize="11" fontWeight="700" fill="#38bdf8" fontFamily="monospace">
                  EXTERIÉR (-15.0 °C | 80% RH)
                </text>
                <text x="435" y="24" fontSize="11" fontWeight="700" fill="#fca5a5" fontFamily="monospace">
                  INTERIÉR (+20.0 °C | Tdew 12.6 °C)
                </text>

                {/* Thermal Isotherms Backdrop */}
                {showIsotherms && (
                  <g>
                    <rect x="90" y="45" width="460" height="280" fill="url(#isothermField)" />
                    {/* Isotherm contour curves */}
                    <path d="M 195 45 C 215 130, 200 220, 210 325" fill="none" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="5,3" />
                    <text x="172" y="340" fontSize="10" fill="#38bdf8" fontFamily="monospace">-5 °C</text>

                    <path d="M 275 45 C 290 135, 280 215, 288 325" fill="none" stroke="#10b981" strokeWidth="1.8" strokeDasharray="5,3" />
                    <text x="262" y="340" fontSize="10" fill="#10b981" fontFamily="monospace">+5 °C</text>

                    <path d="M 332 45 C 345 135, 336 225, 342 325" fill="none" stroke="#f59e0b" strokeWidth="2" />
                    <text x="310" y="340" fontSize="10" fontWeight="700" fill="#f59e0b" fontFamily="monospace">12.6 °C (Rosný bod)</text>

                    <path d="M 412 45 C 425 140, 415 220, 422 325" fill="none" stroke="#ef4444" strokeWidth="1.5" strokeDasharray="5,3" />
                    <text x="398" y="340" fontSize="10" fill="#fca5a5" fontFamily="monospace">Tsi {thermal.interiorSurfaceTempC} °C</text>
                  </g>
                )}

                {/* OUTER ALUMINUM SHELL (EXTERIOR) */}
                <g>
                  <polygon
                    points="120,170 250,170 250,295 190,295 190,245 120,245"
                    fill="url(#aluHatch)"
                    stroke="#94a3b8"
                    strokeWidth="2"
                  />
                  {/* Inner chambers on outer shell */}
                  <rect x="134" y="182" width="44" height="50" fill="#0f1217" stroke="#64748b" strokeWidth="1.2" />
                  <rect x="188" y="182" width="48" height="50" fill="#0f1217" stroke="#64748b" strokeWidth="1.2" />
                  <rect x="202" y="244" width="34" height="38" fill="#0f1217" stroke="#64748b" strokeWidth="1.2" />

                  {/* Exterior sash / pressure cap */}
                  {selectedSystem === 'COR Roof' ? (
                    <rect x="120" y="75" width="45" height="95" fill="url(#aluHatch)" stroke="#0098ff" strokeWidth="2" />
                  ) : (
                    <polygon
                      points="155,75 248,75 248,155 155,155"
                      fill="url(#aluHatch)"
                      stroke="#94a3b8"
                      strokeWidth="2"
                    />
                  )}
                  <rect x="168" y="88" width="66" height="54" fill="#0f1217" stroke="#64748b" strokeWidth="1.2" />
                </g>

                {/* PA66 GF25 THERMAL BREAK STRIPS (POLYAMIDE) */}
                <g>
                  <rect x="250" y="182" width="128" height="16" fill="url(#pa66Hatch)" stroke="#f59e0b" strokeWidth="1.8" />
                  <rect x="250" y="266" width="128" height="16" fill="url(#pa66Hatch)" stroke="#f59e0b" strokeWidth="1.8" />
                  <rect x="248" y="88" width="130" height="14" fill="url(#pa66Hatch)" stroke="#f59e0b" strokeWidth="1.8" />
                  {/* Polyurethane insulation foam in central chamber */}
                  <rect x="258" y="202" width="112" height="60" fill="#1e293b" stroke="#475569" strokeDasharray="3,3" strokeWidth="1" />
                  <text x="314" y="236" fontSize="9.5" textAnchor="middle" fill="#cbd5e1" fontFamily="monospace">
                    PA66 GF25 ({spec.pa66BreakMm}mm)
                  </text>
                </g>

                {/* INNER ALUMINUM SHELL (INTERIOR) */}
                <g>
                  <polygon
                    points="378,170 505,170 505,295 378,295"
                    fill="url(#aluHatch)"
                    stroke="#e2e8f0"
                    strokeWidth="2"
                  />
                  <rect x="392" y="182" width="46" height="98" fill="#0f1217" stroke="#64748b" strokeWidth="1.2" />
                  <rect x="448" y="182" width="44" height="98" fill="#0f1217" stroke="#64748b" strokeWidth="1.2" />
                  <polygon
                    points="378,75 475,75 475,155 378,155"
                    fill="url(#aluHatch)"
                    stroke="#e2e8f0"
                    strokeWidth="2"
                  />
                  <rect x="392" y="88" width="70" height="54" fill="#0f1217" stroke="#64748b" strokeWidth="1.2" />
                </g>

                {/* GLAZING UNIT (VSG / TRIPLE OR DOUBLE) */}
                <g>
                  {/* Exterior pane */}
                  <rect x="195" y="42" width="16" height="128" fill="#38bdf8" fillOpacity="0.4" stroke="#38bdf8" strokeWidth="1.5" />
                  {/* Argon cavity 1 */}
                  <rect x="211" y="42" width="46" height="128" fill="#0ea5e9" fillOpacity="0.1" stroke="#38bdf8" strokeDasharray="2,2" strokeWidth="0.8" />
                  {isTriple ? (
                    <>
                      {/* Middle pane */}
                      <rect x="257" y="42" width="12" height="128" fill="#38bdf8" fillOpacity="0.35" stroke="#38bdf8" strokeWidth="1.3" />
                      {/* Argon cavity 2 */}
                      <rect x="269" y="42" width="46" height="128" fill="#0ea5e9" fillOpacity="0.1" stroke="#38bdf8" strokeDasharray="2,2" strokeWidth="0.8" />
                      {/* Interior pane */}
                      <rect x="315" y="42" width="16" height="128" fill="#38bdf8" fillOpacity="0.4" stroke="#38bdf8" strokeWidth="1.5" />
                    </>
                  ) : (
                    <rect x="257" y="42" width="18" height="128" fill="#38bdf8" fillOpacity="0.4" stroke="#38bdf8" strokeWidth="1.5" />
                  )}
                </g>

                {/* EPDM GASKETS (BLACK/HIGHLIGHTED) */}
                <g>
                  <rect x="179" y="155" width="16" height="18" fill="#090b0f" stroke="#10b981" strokeWidth="1.5" />
                  <rect x={isTriple ? 331 : 275} y="155" width="16" height="18" fill="#090b0f" stroke="#10b981" strokeWidth="1.5" />
                  <rect x="306" y="158" width="16" height="16" fill="#090b0f" stroke="#10b981" strokeWidth="1.5" />
                  <text x="175" y="150" fontSize="9" fill="#10b981" fontFamily="monospace">EPDM</text>
                </g>

                {/* CAD DIMENSION CALLOUTS */}
                {showDimensions && (
                  <g>
                    {/* Total frame depth */}
                    <line x1="120" y1="312" x2="505" y2="312" stroke="#0098ff" strokeWidth="1.4" />
                    <line x1="120" y1="298" x2="120" y2="320" stroke="#0098ff" strokeWidth="1.4" />
                    <line x1="505" y1="298" x2="505" y2="320" stroke="#0098ff" strokeWidth="1.4" />
                    <text x="312" y="326" fontSize="11" fontWeight="700" textAnchor="middle" fill="#0098ff" fontFamily="monospace">
                      Stavební hloubka rámu = {spec.frameDepthMm} mm
                    </text>

                    {/* Face width */}
                    <line x1="530" y1="75" x2="530" y2="295" stroke="#cbd5e1" strokeWidth="1.2" />
                    <line x1="522" y1="75" x2="538" y2="75" stroke="#cbd5e1" strokeWidth="1.2" />
                    <line x1="522" y1="295" x2="538" y2="295" stroke="#cbd5e1" strokeWidth="1.2" />
                    <text
                      x="546"
                      y="185"
                      fontSize="10.5"
                      fill="#cbd5e1"
                      fontFamily="monospace"
                      transform="rotate(-90 546 185)"
                      textAnchor="middle"
                    >
                      Pohledová šířka {spec.faceWidthMm} mm
                    </text>

                    {/* Wall thickness callout */}
                    <text x="122" y="272" fontSize="9.5" fill="#94a3b8" fontFamily="monospace">
                      Stěna {spec.wallThicknessMm} mm
                    </text>
                  </g>
                )}
              </svg>
            </div>
          </div>

          {/* Right 4 cols: Technical Specs & Condensation Check */}
          <div className="lg:col-span-4 space-y-3 text-xs">
            <div className="border border-[#2d3340] bg-[#14161c] p-3 space-y-2">
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#0098ff]">
                Katalogové parametry profilu
              </div>
              <div className="text-[11px] font-semibold text-[#f1f5f9]">{meta.subtitle}</div>
              <div className="divide-y divide-[#2d3340] pt-1 text-[11px]">
                <div className="flex justify-between py-1">
                  <span className="text-[#94a3b8]">Komorová skladba</span>
                  <span className="font-mono text-right text-[#e2e8f0]">{meta.chambers}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[#94a3b8]">Hloubka profilu</span>
                  <span className="font-mono font-bold text-[#f1f5f9]">{spec.frameDepthMm} mm</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[#94a3b8]">Pohledová šířka</span>
                  <span className="font-mono text-[#f1f5f9]">{spec.faceWidthMm} mm</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[#94a3b8]">Síla stěny AW-6060</span>
                  <span className="font-mono text-[#f1f5f9]">{spec.wallThicknessMm} mm</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[#94a3b8]">Polyamid PA66 GF25</span>
                  <span className="font-mono font-bold text-[#f59e0b]">{spec.pa66BreakMm} mm</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[#94a3b8]">Moment setrvačnosti Ix</span>
                  <span className="font-mono text-[#0098ff]">{spec.ixCm4} cm⁴</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[#94a3b8]">Max. tloušťka skla</span>
                  <span className="font-mono text-[#f1f5f9]">{spec.maxGlazingMm} mm</span>
                </div>
              </div>
            </div>

            <div className="border border-[#2d3340] bg-[#14161c] p-3 space-y-2">
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#0098ff]">
                Tepelná bilance &amp; Izotermy
              </div>
              <div className="divide-y divide-[#2d3340] text-[11px]">
                <div className="flex justify-between py-1">
                  <span className="text-[#94a3b8]">Součinitel rámu Uf</span>
                  <span className="font-mono font-bold text-[#f1f5f9]">{meta.ufValue}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[#94a3b8]">Celkové okno Uw</span>
                  <span className="font-mono font-bold text-[#10b981]">{meta.uwValue}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[#94a3b8]">Lineární činitel Ψ</span>
                  <span className="font-mono text-[#f1f5f9]">{thermal.psiValueWPerMK} W/(m·K)</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[#94a3b8]">Povrchová teplota Tsi</span>
                  <span className="font-mono font-bold text-[#10b981]">{thermal.interiorSurfaceTempC} °C</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[#94a3b8]">Teplotní faktor f_Rsi</span>
                  <span className="font-mono text-[#f1f5f9]">{thermal.temperatureFactorF_Rsi} (norma ≥ 0.70)</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[#94a3b8]">Aktivní zasklení</span>
                  <span className="font-mono text-[10px] text-[#cbd5e1]">{glassThicknessLabel}</span>
                </div>
              </div>
              <div className="border border-[#10b981]/40 bg-[#10b981]/10 p-2 text-[10.5px] text-[#6ee7b7] flex items-start gap-1.5">
                <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-[#10b981]" />
                <span>{thermal.isCompliantCs}</span>
              </div>
            </div>

            <div className="border border-[#2d3340] bg-[#14161c] p-3 space-y-1 text-[10.5px]">
              <div className="font-bold uppercase tracking-wider text-[#94a3b8]">Těsnění &amp; Sníh aktivní sestavy</div>
              <div className="text-[#cbd5e1]">{meta.gasketCode}</div>
              <div className="font-mono text-[#94a3b8]">
                Aktuální průhyb krokví: <span className="text-[#f1f5f9]">{fem.maxDeflectionMm} mm</span> / limit{' '}
                {fem.allowableDeflectionLimitMm} mm
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
