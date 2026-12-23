import { useState } from 'react';
import { CloudRain, Cpu, FileCode, Layers, RefreshCcw, ShieldAlert, Sparkles, Terminal, X } from 'lucide-react';
import { generateCortizoIzosFusion360PythonScript } from '../cortizoCadExport';
import type { WinterGardenParams } from '../../render/FusionSceneManager';

interface ModalBaseProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
}

interface CfdWizardModalProps extends ModalBaseProps {
  readonly params: WinterGardenParams;
}

/**
 * 1. Průvodce CFD simulací proudění vody a přípravou pro SimScale (Win / macOS)
 */
export function CfdSimScaleWizardModal({ isOpen, onClose, params }: CfdWizardModalProps) {
  const [activeStep, setActiveStep] = useState<1 | 2 | 3 | 4>(1);

  if (!isOpen) return null;

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex h-[620px] w-full max-w-3xl flex-col border border-[#0098ff] bg-[#14161c] text-[#f1f5f9] shadow-2xl">
        {/* Hlavička */}
        <div className="flex items-center justify-between border-b border-[#242934] bg-[#1a1d26] px-4 py-3">
          <div className="flex items-center gap-2">
            <CloudRain className="h-5 w-5 text-[#38bdf8]" />
            <div>
              <h2 className="text-sm font-bold tracking-wide">
                Průvodce CFD prouděním vody a exportem do SimScale [SimScale &amp; Boundary Fill]
              </h2>
              <p className="text-[11px] text-[#94a3b8]">
                Fusion 360 (Win &amp; macOS) — příprava vnitřního objemu a cloudový výpočet
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer text-[#94a3b8] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Kroky */}
        <div className="grid grid-cols-4 border-b border-[#242934] bg-[#181b22] text-xs font-semibold">
          {[
            { id: 1, title: '1. Zaslepení otvorů [Patch]' },
            { id: 2, title: '2. Vnitřní objem [Boundary Fill]' },
            { id: 3, title: '3. Export STEP [Export]' },
            { id: 4, title: '4. Výpočet v SimScale' },
          ].map((step) => (
            <button
              key={step.id}
              type="button"
              onClick={() => setActiveStep(step.id as any)}
              className={`cursor-pointer px-3 py-2.5 text-center transition-colors ${
                activeStep === step.id
                  ? 'border-b-2 border-[#0098ff] bg-[#1f293d] text-[#0098ff]'
                  : 'text-[#94a3b8] hover:bg-[#1a1d26] hover:text-[#f1f5f9]'
              }`}
            >
              {step.title}
            </button>
          ))}
        </div>

        {/* Obsah kroku */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs leading-relaxed">
          {activeStep === 1 && (
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[#38bdf8]">
                Krok 1: Vodotěsné uzavření vstupů a výstupů (Patch / Extrude)
              </h3>
              <p className="text-[#cbd5e1]">
                Fusion 360 interně v modulu Simulace [Simulation] řeší pouze pevnostní, tepelné a modální analýzy.
                Pro simulaci proudění vody je nutné připravit čistě uzavřenou dutinu.
              </p>
              <div className="rounded border border-[#2d3340] bg-[#181b22] p-3 space-y-2">
                <div className="font-semibold text-white">Postup v rozhraní Fusion 360:</div>
                <ul className="list-disc pl-5 space-y-1 text-[#cbd5e1]">
                  <li>
                    Aktivujte pracovní prostředí Povrchy [Surface] nebo Tělesa [Solid].
                  </li>
                  <li>
                    Zvolte nástroj <span className="text-[#0098ff] font-semibold">Záplata [Patch]</span> (nebo vytvořte tenké těleso přes Vysunutí [Extrude] jako Nové těleso [New Body]).
                  </li>
                  <li>
                    Vyberte obrysy na vstupních a výstupních hrdlech okapu, svodu nebo profilu Cortizo ({params.widthMm} &times; {params.depthMm} mm).
                  </li>
                  <li>
                    Zkontrolujte, že vznikla hermeticky uzavřená obálka bez úniků.
                  </li>
                </ul>
              </div>
            </div>
          )}

          {activeStep === 2 && (
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[#38bdf8]">
                Krok 2: Vygenerování vnitřního objemu kapaliny (Boundary Fill)
              </h3>
              <p className="text-[#cbd5e1]">
                Nástroj Vyplnění hranic [Boundary Fill] automaticky detekuje uzavřenou dutinu uvnitř obálky.
              </p>
              <div className="rounded border border-[#2d3340] bg-[#181b22] p-3 space-y-2">
                <div className="font-semibold text-white">Postup krok za krokem:</div>
                <ul className="list-disc pl-5 space-y-1 text-[#cbd5e1]">
                  <li>
                    V menu zvolte <span className="text-[#0098ff] font-semibold">Vytvořit &gt; Vyplnění hranic [Create &gt; Boundary Fill]</span>.
                  </li>
                  <li>
                    Označte všechna ohraničující tělesa a záplaty jako nástroje (Tools).
                  </li>
                  <li>
                    V dialogu zaškrtněte sekci <span className="text-white font-semibold">Výběr buněk [Select Cells]</span> a klikněte do vnitřní dutiny (objem vody zmodrá).
                  </li>
                  <li>
                    Jako Operaci [Operation] zvolte <span className="text-white font-semibold">Nové těleso [New Body]</span> (ideálně v nové komponentě dle pravidla R.U.L.E. #1).
                  </li>
                </ul>
              </div>
            </div>
          )}

          {activeStep === 3 && (
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[#38bdf8]">
                Krok 3: Export geometrie do formátu STEP (.step)
              </h3>
              <p className="text-[#cbd5e1]">
                Pro import do cloudu SimScale (fungujícího na Windows i macOS přes libovolný moderní prohlížeč) vyexportujeme čistý CAD model.
              </p>
              <div className="rounded border border-[#2d3340] bg-[#181b22] p-3 space-y-2">
                <div className="font-semibold text-white">Exportní postup:</div>
                <ul className="list-disc pl-5 space-y-1 text-[#cbd5e1]">
                  <li>
                    Zvolte <span className="text-[#0098ff] font-semibold">Soubor &gt; Exportovat [File &gt; Export]</span> (Ctrl + Alt + S / Cmd + Option + S).
                  </li>
                  <li>
                    Jako Typ souboru [Type] vyberte <span className="text-white font-semibold">STEP Files (*.step, *.stp)</span>.
                  </li>
                  <li>
                    Uložte soubor s názvem <span className="font-mono text-[#38bdf8]">Cortizo_WaterFlow_Sestava.step</span> na lokální disk.
                  </li>
                </ul>
              </div>
            </div>
          )}

          {activeStep === 4 && (
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[#38bdf8]">
                Krok 4: Nastavení a výpočet v SimScale (multiplatformní CFD)
              </h3>
              <p className="text-[#cbd5e1]">
                SimScale běží v prohlížeči a poskytuje profesionální CFD solvery (OpenFOAM) pro simulaci vody a povětrnostních vlivů.
              </p>
              <div className="rounded border border-[#2d3340] bg-[#181b22] p-3 space-y-2">
                <div className="font-semibold text-white">Simulační workflow v SimScale:</div>
                <ul className="list-disc pl-5 space-y-1 text-[#cbd5e1]">
                  <li>
                    Založte nový projekt na <span className="font-mono text-[#38bdf8]">simscale.com</span> a importujte vyexportovaný STEP soubor.
                  </li>
                  <li>
                    Založte studii <span className="text-white font-semibold">Incompressible (CFD)</span>.
                  </li>
                  <li>
                    Vnitřnímu tělesu vody přiřaďte materiálovou vlastnost <span className="text-white font-semibold">Voda [Water]</span> (hustota 1000 kg/m³, viskozita).
                  </li>
                  <li>
                    Nastavte okrajové podmínky: rychlost nebo objemový průtok na vstupu (např. déšť 50 l/m²/h) a atmosférický tlak na výstupu.
                  </li>
                  <li>
                    Spusťte síťování [Mesh] a cloudový výpočet [Simulation Run].
                  </li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* Patička */}
        <div className="flex items-center justify-between border-t border-[#242934] bg-[#181b22] px-6 py-3">
          <div className="text-[11px] text-[#94a3b8]">
            Krok {activeStep} ze 4 · Kompatibilní s Windows a macOS
          </div>
          <div className="flex gap-2">
            {activeStep > 1 && (
              <button
                type="button"
                onClick={() => setActiveStep((s) => (s - 1) as any)}
                className="cursor-pointer border border-[#2d3340] bg-[#1f232d] px-3 py-1.5 text-xs font-semibold text-[#f1f5f9] hover:bg-[#282e3d]"
              >
                Předchozí
              </button>
            )}
            {activeStep < 4 ? (
              <button
                type="button"
                onClick={() => setActiveStep((s) => (s + 1) as any)}
                className="cursor-pointer bg-[#0098ff] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#007acc]"
              >
                Další krok
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer bg-[#10b981] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#059669]"
              >
                Dokončit průvodce
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

interface DiagnosticsModalProps extends ModalBaseProps {
  readonly onNotify: (msg: string) => void;
}

/**
 * 2. Panel Diagnostika grafiky, oprava bílé obrazovky a vymazání mezipaměti
 */
export function GraphicsDiagnosticsModal({ isOpen, onClose, onNotify }: DiagnosticsModalProps) {
  if (!isOpen) return null;

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex h-[560px] w-full max-w-2xl flex-col border border-[#0098ff] bg-[#14161c] text-[#f1f5f9] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#242934] bg-[#1a1d26] px-4 py-3">
          <div className="flex items-center gap-2">
            <Cpu className="h-5 w-5 text-[#f59e0b]" />
            <div>
              <h2 className="text-sm font-bold tracking-wide">
                Diagnostika grafiky a řešení pádů / bílé obrazovky [Graphics Diagnostics &amp; Cache]
              </h2>
              <p className="text-[11px] text-[#94a3b8]">
                Windows (DirectX 11) &amp; macOS (OpenGL / Metal) optimalizace
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer text-[#94a3b8] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs leading-relaxed">
          <div className="rounded border border-[#f59e0b]/40 bg-[#f59e0b]/10 p-3 flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-[#f59e0b] shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-[#f59e0b]">Nouzová oprava při zamrznutí nebo bílé obrazovce:</div>
              <div className="text-[#cbd5e1] mt-0.5">
                Postupujte podle níže uvedených oficiálních kroků Autodesk Fusion pro obnovení stability vykreslování v prohlížeči nebo desktopové aplikaci.
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="rounded border border-[#2d3340] bg-[#181b22] p-3.5 space-y-2">
              <div className="font-bold text-white flex items-center justify-between">
                <span>1. Změna grafického ovladače [Graphics driver]</span>
                <span className="font-mono text-[10px] text-[#94a3b8]">Předvolby &gt; Obecné [Preferences &gt; General]</span>
              </div>
              <p className="text-[#cbd5e1]">
                Přepněte z automatického výběru na:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-[#cbd5e1]">
                <li><strong className="text-white">Windows:</strong> Nastavit na <span className="text-[#0098ff] font-semibold">DirectX 11</span> (případně DirectX 9 pro starší GPU).</li>
                <li><strong className="text-white">macOS:</strong> Nastavit na <span className="text-[#0098ff] font-semibold">OpenGL</span> (nebo Metal podle verze macOS).</li>
              </ul>
            </div>

            <div className="rounded border border-[#2d3340] bg-[#181b22] p-3.5 space-y-2">
              <div className="font-bold text-white flex items-center justify-between">
                <span>2. Omezení grafických efektů [Limit effects]</span>
                <span className="font-mono text-[10px] text-[#94a3b8]">Nápověda &gt; Diagnostika grafiky</span>
              </div>
              <p className="text-[#cbd5e1]">
                Zvolte <span className="text-white font-semibold">Nápověda &gt; Podpora a diagnostika &gt; Diagnostika grafiky [Help &gt; Support and Diagnostics &gt; Graphics Diagnostics]</span> a zaškrtněte <span className="text-[#0098ff] font-semibold">Omezení efektů pro optimalizaci výkonu [Limit effects to optimize performance]</span>. Tím se vypnou náročné stíny, ambientní okluze a odlesky.
              </p>
            </div>

            <div className="rounded border border-[#2d3340] bg-[#181b22] p-3.5 space-y-2">
              <div className="font-bold text-white flex items-center justify-between">
                <span>3. Vymazání mezipaměti [Clear Cache Data]</span>
                <span className="font-mono text-[10px] text-[#94a3b8]">Nápověda &gt; Podpora a diagnostika</span>
              </div>
              <p className="text-[#cbd5e1]">
                Klikněte na <span className="text-white font-semibold">Vymazat data mezipaměti [Clear Cache Data]</span> a restartujte aplikaci, což vyřeší poškozené shader cache a texture cache.
              </p>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.removeItem('cortizo_cache_checkpoint');
                    sessionStorage.clear();
                    onNotify('Mezipaměť a lokální cache byly úspěšně vymazány.');
                  } catch {
                    onNotify('Chyba při mazání mezipaměti.');
                  }
                }}
                className="cursor-pointer mt-2 inline-flex items-center gap-1.5 rounded bg-[#2563eb] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1d4ed8]"
              >
                <RefreshCcw className="h-3.5 w-3.5" />
                Vymazat mezipaměť a resetovat scénu teď
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end border-t border-[#242934] bg-[#181b22] px-6 py-3">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer bg-[#2d3340] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#3a4254]"
          >
            Zavřít diagnostiku
          </button>
        </div>
      </div>
    </div>
  );
}

interface PythonMcpModalProps extends ModalBaseProps {
  readonly params: WinterGardenParams;
  readonly onNotify: (msg: string) => void;
}

/**
 * 3. Generátor Python skriptů pro Fusion API (`adsk.core` / `adsk.fusion`) a návod na MCP Server
 */
export function FusionMcpPythonModal({ isOpen, onClose, params, onNotify }: PythonMcpModalProps) {
  const [activeTab, setActiveTab] = useState<'script' | 'mcp'>('script');
  const [copied, setCopied] = useState(false);

  const pythonCode = generateCortizoIzosFusion360PythonScript(params);

  if (!isOpen) return null;

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex h-[660px] w-full max-w-4xl flex-col border border-[#0098ff] bg-[#14161c] text-[#f1f5f9] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#242934] bg-[#1a1d26] px-4 py-3">
          <div className="flex items-center gap-2">
            <Terminal className="h-5 w-5 text-[#10b981]" />
            <div>
              <h2 className="text-sm font-bold tracking-wide">
                Fusion Python API (`adsk.core`, `adsk.fusion`) &amp; Fusion MCP Server
              </h2>
              <p className="text-[11px] text-[#94a3b8]">
                Automatizace, generování 3D sestav a AI propojení
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer text-[#94a3b8] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex border-b border-[#242934] bg-[#181b22] text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('script')}
            className={`cursor-pointer px-4 py-2.5 transition-colors ${
              activeTab === 'script'
                ? 'border-b-2 border-[#0098ff] bg-[#1f293d] text-[#0098ff]'
                : 'text-[#94a3b8] hover:bg-[#1a1d26] hover:text-[#f1f5f9]'
            }`}
          >
            Generátor Python skriptu (.py)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('mcp')}
            className={`cursor-pointer px-4 py-2.5 transition-colors ${
              activeTab === 'mcp'
                ? 'border-b-2 border-[#0098ff] bg-[#1f293d] text-[#0098ff]'
                : 'text-[#94a3b8] hover:bg-[#1a1d26] hover:text-[#f1f5f9]'
            }`}
          >
            Nastavení Fusion MCP Serveru
          </button>
        </div>

        <div className="flex-1 overflow-hidden flex flex-col p-4">
          {activeTab === 'script' ? (
            <div className="flex-1 flex flex-col space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#cbd5e1]">
                  Skript vygenerovaný pro aktuální rozměry zimní zahrady ({params.widthMm} &times; {params.frontHeightMm} mm) a zvolené sklo IZOS.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(pythonCode);
                    setCopied(true);
                    onNotify('Python skript zkopírován do schránky.');
                    setTimeout(() => setCopied(false), 2500);
                  }}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded bg-[#0098ff] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#007acc]"
                >
                  <FileCode className="h-3.5 w-3.5" />
                  {copied ? 'Zkopírováno!' : 'Kopírovat Python skript'}
                </button>
              </div>

              <div className="rounded border border-[#2d3340] bg-[#0d0f14] p-3 text-[11px] font-mono text-[#38bdf8] flex-1 overflow-y-auto whitespace-pre">
                {pythonCode}
              </div>

              <div className="rounded border border-[#2d3340] bg-[#181b22] p-3 text-xs space-y-1 text-[#cbd5e1]">
                <div className="font-semibold text-white">Postup spuštění ve Fusion 360 (Win &amp; Mac):</div>
                <div>1. Stiskněte <span className="font-mono text-[#38bdf8]">Shift + S</span> (nebo nabídka Skripty a doplňky [Scripts and Add-Ins]).</div>
                <div>2. Klikněte na <span className="text-white font-semibold">Vytvořit [Create]</span> a vyberte jazyk Python.</div>
                <div>3. Vložte kód do editoru a zvolte <span className="text-white font-semibold">Spustit [Run]</span>.</div>
              </div>
            </div>
          ) : (
            <div className="space-y-4 text-xs leading-relaxed overflow-y-auto p-2">
              <h3 className="text-sm font-bold text-[#38bdf8]">
                Propojení s AI asistenty přes Fusion MCP Server
              </h3>
              <p className="text-[#cbd5e1]">
                Model Context Protocol (MCP) server umožňuje externím nástrojům a AI modelům bezpečně komunikovat s běžící instancí Autodesk Fusion pro automatické čtení parametrů, spouštění skriptů a kontrolu modelu.
              </p>

              <div className="rounded border border-[#2d3340] bg-[#181b22] p-4 space-y-3">
                <div className="font-bold text-white">Postup aktivace ve Fusion 360:</div>
                <ol className="list-decimal pl-5 space-y-2 text-[#cbd5e1]">
                  <li>
                    Otevřete předvolby: <span className="text-white font-semibold">Předvolby &gt; Obecné &gt; API [Preferences &gt; General &gt; API]</span>.
                  </li>
                  <li>
                    Vyhledejte sekci <span className="text-[#0098ff] font-semibold">Fusion MCP Server</span> a zaškrtněte možnost spuštění při startu aplikace.
                  </li>
                  <li>
                    Zadejte port (výchozí <span className="font-mono text-[#38bdf8]">3000</span> nebo <span className="font-mono text-[#38bdf8]">8765</span>) pro lokální WebSocket komunikaci.
                  </li>
                  <li>
                    Aplikace se automaticky propojí s AI Copilotem v tomto rozhraní.
                  </li>
                </ol>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end border-t border-[#242934] bg-[#181b22] px-6 py-3">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer bg-[#2d3340] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#3a4254]"
          >
            Zavřít
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * 4. Návod na pravidlo R.U.L.E. #1 pro sestavy (Assemblies)
 */
export function AssemblyRule1GuideModal({ isOpen, onClose }: ModalBaseProps) {
  if (!isOpen) return null;

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex h-[520px] w-full max-w-2xl flex-col border border-[#0098ff] bg-[#14161c] text-[#f1f5f9] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#242934] bg-[#1a1d26] px-4 py-3">
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-[#0098ff]" />
            <div>
              <h2 className="text-sm font-bold tracking-wide">
                Zlaté pravidlo R.U.L.E. #1 pro sestavy ve Fusion 360 [Assemblies]
              </h2>
              <p className="text-[11px] text-[#94a3b8]">
                Struktura komponent, ukotvení a vazby na Win &amp; macOS
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer text-[#94a3b8] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs leading-relaxed">
          <div className="rounded border border-[#0098ff]/40 bg-[#0098ff]/10 p-3 flex items-start gap-3">
            <Sparkles className="h-5 w-5 text-[#0098ff] shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-[#0098ff]">R.U.L.E. #1: Never create bodies in the root component!</div>
              <div className="text-[#cbd5e1] mt-0.5">
                Vždy nejprve vytvořte novou komponentu, aktivujte ji a teprve potom v ní tvořte geometrii.
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="rounded border border-[#2d3340] bg-[#181b22] p-3.5 space-y-2">
              <div className="font-bold text-white">1. Vytvoření a aktivace komponenty [New Component]</div>
              <p className="text-[#cbd5e1]">
                Zvolte <span className="text-[#0098ff] font-semibold">Sestavit &gt; Nová komponenta [Assemble &gt; New Component]</span>. Ujistěte se, že je zaškrtnuto Aktivovat [Activate]. Každý díl (rám, křídlo, sklo) musí žít ve vlastní komponentě.
              </p>
            </div>

            <div className="rounded border border-[#2d3340] bg-[#181b22] p-3.5 space-y-2">
              <div className="font-bold text-white">2. Ukotvení základního dílu [Ground]</div>
              <p className="text-[#cbd5e1]">
                Hlavní rám sestavy nesmí ve vesmíru "plavat". Klikněte pravým tlačítkem na komponentu v prohlížeči (Browser) a zvolte <span className="text-[#0098ff] font-semibold">Ukotvit [Ground]</span> (nebo Ground to Parent).
              </p>
            </div>

            <div className="rounded border border-[#2d3340] bg-[#181b22] p-3.5 space-y-2">
              <div className="font-bold text-white">3. Kinematické vazby [Joint &amp; As-built Joint]</div>
              <p className="text-[#cbd5e1]">
                Pro propojení dílů používejte <span className="text-[#0098ff] font-semibold">Spoj [Joint – J / J]</span> pro volné díly, nebo <span className="text-[#0098ff] font-semibold">Spoj na místě [As-built Joint – Shift + J / Shift + J]</span> pro díly, které již sedí na své pozici.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end border-t border-[#242934] bg-[#181b22] px-6 py-3">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer bg-[#0098ff] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#007acc]"
          >
            Rozumím pravidlům
          </button>
        </div>
      </div>
    </div>
  );
}
