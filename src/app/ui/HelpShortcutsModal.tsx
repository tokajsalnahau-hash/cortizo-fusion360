import { HelpCircle, Keyboard, Mouse, Sparkles, X } from 'lucide-react';

export interface HelpShortcutsModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
}

const KEYBOARD_SHORTCUTS: ReadonlyArray<{ readonly key: string; readonly actionCs: string; readonly tipCs: string }> = [
  { key: 'S', actionCs: 'Paleta příkazů (Search Box)', tipCs: 'Rychlé vyhledání libovolného nástroje pod kurzorem' },
  { key: 'L', actionCs: 'Nová 2D Skica (Line)', tipCs: 'Otevře parametrický editor profilů' },
  { key: 'E', actionCs: 'Vysunutí profilu (Extrude)', tipCs: 'CSG operace Join / Cut v 3D' },
  { key: 'I', actionCs: '3D Měření (Measure)', tipCs: 'Klikněte na 2 body pro přesnou vzdálenost v mm' },
  { key: 'X', actionCs: 'Řez sestavou (Section)', tipCs: 'Vnitřní řez komorami a spárou ČSN 74 6077' },
  { key: 'M', actionCs: 'Transform Gizmo (Move / Rotate)', tipCs: 'Přepíná posun, rotaci a vypnutí gizma' },
  { key: 'F / H', actionCs: 'Přizpůsobit pohled (Fit / Home)', tipCs: 'Plynulý SLERP návrat kamery na celý model' },
  { key: 'Tab', actionCs: 'Režim prezentace (Zákazník)', tipCs: 'Skryje CAD panely pro čistou ukázku klientovi' },
  { key: 'Ctrl+Z / Y', actionCs: 'Zpět / Znovu (Undo / Redo)', tipCs: 'Historie parametrických změn modelu' },
  { key: 'Esc', actionCs: 'Zrušit aktivní nástroj / zavřít okno', tipCs: 'Bezpečný návrat do režimu výběru' },
];

export function HelpShortcutsModal({ isOpen, onClose }: HelpShortcutsModalProps) {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Nápověda a klávesové zkratky"
      data-testid="help-shortcuts-modal"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm select-none"
    >
      <div className="flex max-h-[90vh] w-[760px] max-w-full flex-col border border-[#2d3340] bg-[#14161c] text-[#cbd5e1] shadow-2xl">
        <div className="flex h-11 items-center justify-between border-b border-[#2d3340] bg-[#181b22] px-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-4 w-4 text-[#0098ff]" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#f1f5f9]">
              Rychlá nápověda &amp; Klávesové zkratky (Fusion 360 Ergonomie)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer text-[#64748b] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
          {/* 4-step workflow */}
          <div className="border border-[#0098ff]/35 bg-[#111824] p-3">
            <div className="mb-2 flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[#38bdf8]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Doporučený 4-krokový postup návrhu</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-4 text-[11px]">
              <div className="border border-[#2d3340] bg-[#14161c] p-2">
                <div className="font-mono text-[10px] font-bold text-[#0098ff]">1. ROZMĚRY &amp; OKRES</div>
                <p className="mt-1 text-[#94a3b8]">Zadejte W×D×H, vyberte okres ČR pro sníh a vítr dle ČSN.</p>
              </div>
              <div className="border border-[#2d3340] bg-[#14161c] p-2">
                <div className="font-mono text-[10px] font-bold text-[#0098ff]">2. SKLA &amp; BARVA</div>
                <p className="mt-1 text-[#94a3b8]">Klikněte pravým tlačítkem na sklo IZOS nebo profil RAL.</p>
              </div>
              <div className="border border-[#2d3340] bg-[#14161c] p-2">
                <div className="font-mono text-[10px] font-bold text-[#0098ff]">3. NORMY &amp; SPÁRA</div>
                <p className="mt-1 text-[#94a3b8]">Zkontrolujte připojovací spáru ČSN 74 6077 a statiku IZOS.</p>
              </div>
              <div className="border border-[#2d3340] bg-[#14161c] p-2">
                <div className="font-mono text-[10px] font-bold text-[#0098ff]">4. NABÍDKA &amp; CNC</div>
                <p className="mt-1 text-[#94a3b8]">Exportujte klientskou PDF nabídku nebo výrobní balíček MRP.</p>
              </div>
            </div>
          </div>

          {/* Mouse controls */}
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[#94a3b8]">
              <Mouse className="h-3.5 w-3.5 text-[#0098ff]" />
              <span>Ovládání myší v 3D scéně</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-[11px]">
              <div className="border border-[#2d3340] bg-[#181b22] px-3 py-2">
                <div className="font-bold text-[#f1f5f9]">Levé tlačítko (LMB)</div>
                <div className="text-[#94a3b8]">Výběr dílu / otáčení pohledu / měřicí body</div>
              </div>
              <div className="border border-[#2d3340] bg-[#181b22] px-3 py-2">
                <div className="font-bold text-[#f1f5f9]">Pravé tlačítko (RMB)</div>
                <div className="text-[#94a3b8]">Kontextové menu na dílu nebo radiální Marking Menu na prázdné ploše</div>
              </div>
              <div className="border border-[#2d3340] bg-[#181b22] px-3 py-2">
                <div className="font-bold text-[#f1f5f9]">Kolečko (Scroll)</div>
                <div className="text-[#94a3b8]">Plynulý zoom ke kurzoru · stisk kolečka = posun scény</div>
              </div>
            </div>
          </div>

          {/* Keyboard table */}
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[#94a3b8]">
              <Keyboard className="h-3.5 w-3.5 text-[#0098ff]" />
              <span>Klávesové zkratky</span>
            </div>
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#1c2027] text-left text-[#94a3b8]">
                  <th className="w-28 border border-[#2d3340] px-2.5 py-1.5">Klávesa</th>
                  <th className="border border-[#2d3340] px-2.5 py-1.5">Příkaz</th>
                  <th className="border border-[#2d3340] px-2.5 py-1.5">Tip pro rychlou práci</th>
                </tr>
              </thead>
              <tbody>
                {KEYBOARD_SHORTCUTS.map((row) => (
                  <tr key={row.key} className="hover:bg-[#1c2027]/70">
                    <td className="border border-[#2d3340] px-2.5 py-1.5">
                      <span className="inline-block border border-[#0098ff]/50 bg-[#1c2536] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0098ff]">
                        {row.key}
                      </span>
                    </td>
                    <td className="border border-[#2d3340] px-2.5 py-1.5 font-semibold text-[#f1f5f9]">
                      {row.actionCs}
                    </td>
                    <td className="border border-[#2d3340] px-2.5 py-1.5 text-[#94a3b8]">
                      {row.tipCs}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex items-center justify-end border-t border-[#2d3340] bg-[#181b22] px-4 py-2">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer border border-[#0098ff] bg-[#0098ff] px-4 py-1 text-[11px] font-bold uppercase text-white hover:bg-[#0080d8]"
          >
            Rozumím
          </button>
        </div>
      </div>
    </div>
  );
}
