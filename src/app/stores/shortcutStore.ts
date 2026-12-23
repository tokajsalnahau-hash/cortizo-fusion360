import { create } from 'zustand';

export type ActiveCadTool =
  | 'select'
  | 'sketch'
  | 'extrude'
  | 'measure'
  | 'section'
  | 'move';

export type CadCommandCategory = 'Design' | 'Inspect' | 'Modify' | 'View' | 'Export';

export interface CadCommandDescriptor {
  readonly id: string;
  readonly label: string;
  readonly shortcut: string;
  readonly category: CadCommandCategory;
  readonly description: string;
  readonly stepByStep: readonly string[];
  readonly proTip: string;
  readonly keywords?: string;
}

export const CAD_COMMANDS_REGISTRY: readonly CadCommandDescriptor[] = [
  {
    id: 'select',
    label: 'Vybrat / Select',
    shortcut: 'Esc',
    category: 'Design',
    description: 'Výchozí nástroj pro výběr těles, profilů, hran a kótovacích bodů v 3D sestavě.',
    stepByStep: [
      'Klikněte na libovolný profil Cortizo nebo sklo IZOS v 3D prostoru.',
      'Podržte Shift pro výběr nebo prohlédnutí sousedních dílů.',
      'V pravém inspektoru si zobrazíte BBox rozměry v mm a materiál.',
    ],
    proTip: 'Pravým tlačítkem nad dílem otevřete radiální Marking Menu.',
    keywords: 'vyber cursor select arrow default',
  },
  {
    id: 'sketch',
    label: 'Vytvořit skicu (Create Sketch)',
    shortcut: 'L',
    category: 'Design',
    description: 'Vytvoří nebo otevře 2D parametrickou skicu půdorysu, čáry či obdélníku zimní zahrady.',
    stepByStep: [
      'Spusťte skicování klávesou L nebo tlačítkem Skica 2D.',
      'Nakreslete profil čarou (L), obdélníkem (R) nebo kružnicí (C).',
      'Zadejte přesné kóty v mm (D) a potvrďte vysunutí (E).',
    ],
    proTip: 'Klávesy L, R, C, D okamžitě přepínají skicovací entity bez hledání v liště.',
    keywords: 'skica sketch line cara kresba 2d',
  },
  {
    id: 'sketch-rect',
    label: 'Obdélník 2D (2-Point Rectangle)',
    shortcut: 'R',
    category: 'Design',
    description: 'Nakreslí parametrický obdélníkový půdorys nebo rám v aktivním 2D editoru skici.',
    stepByStep: [
      'Určete počáteční rohový bod půdorysu.',
      'Táhněte kurzor pro zadání šířky W a hloubky D v mm.',
      'Potvrďte kliknutím nebo stiskněte Tab pro přesné kótování.',
    ],
    proTip: 'Pro rychlou změnu půdorysu celé zimní zahrady použijte konfigurátor (C).',
    keywords: 'obdelnik rectangle pudorys ctverec',
  },
  {
    id: 'sketch-circle',
    label: 'Kružnice 2D (Center Diameter Circle)',
    shortcut: 'C',
    category: 'Design',
    description: 'Vytvoří kruhový otvor pro CNC vrtání nebo definuje obloukový prvek v 2D skici.',
    stepByStep: [
      'Klikněte na střed otvoru či kružnice.',
      'Zadejte průměr Ø v milimetrech.',
      'Potvrďte pro přidání geometrické vazby do skici.',
    ],
    proTip: 'V hlavním 3D prostoru mimo skicu otevře klávesa C také konfigurátor zimní zahrady.',
    keywords: 'kruznice circle otvor vrtani configurator konfigurator',
  },
  {
    id: 'sketch-dim',
    label: 'Kóta skici / Rozměr (Dimension)',
    shortcut: 'D',
    category: 'Design',
    description: 'Přidá přesnou parametrickou kótu vzdálenosti, výšky nebo úhlu mezi dvěma entitami.',
    stepByStep: [
      'Klikněte na hranu nebo dva body profilu.',
      'Přetáhněte kótovací čáru na požadovanou pozici.',
      'Zadejte přesnou hodnotu v milimetrech a potvrďte Enterem.',
    ],
    proTip: 'Kóty lze řídit také matematickými vzorci v tabulce Parametry (fx).',
    keywords: 'kota dimension rozmer delka sirka',
  },
  {
    id: 'extrude',
    label: 'Vysunutí / Konfigurátor (Extrude)',
    shortcut: 'E',
    category: 'Design',
    description: 'Parametrické vytažení Cortizo profilů (COR 70, COR 4200, COR Roof) do 3D prostoru.',
    stepByStep: [
      'Vyberte uzavřený profil nebo otevřete parametrický dialog Extrude.',
      'Nastavte délku vytažení, výšku okapu H1 a sklon hřebene H2.',
      'Potvrďte pro automatický přepočet B-Rep těles, skel IZOS i kusovníku.',
    ],
    proTip: 'Použijte šipky přímo na 3D modelu nebo parametry fx pro asociativní změny.',
    keywords: 'extrude vysunuti profil vyska zimni zahrada',
  },
  {
    id: 'fillet',
    label: 'Zaoblení hran (Fillet)',
    shortcut: 'F',
    category: 'Modify',
    description: 'Aplikuje technologické zaoblení R na hrany hliníkových extruzí a krycích lišt.',
    stepByStep: [
      'Vyberte ostrou hranu nebo rohový spoj profilu v 3D modelu.',
      'Určete poloměr zaoblení R v milimetrech (standardně R2–R5 mm).',
      'Zkontrolujte plynulost přechodu pomocí analýzy Zebra nebo Křivosti.',
    ],
    proTip: 'Pro zobrazení celého modelu na obrazovku použijte klávesu Home nebo H.',
    keywords: 'fillet zaobleni radius srazeni hrana',
  },
  {
    id: 'move',
    label: 'Přesunout / Otočit (Move & Joint)',
    shortcut: 'M',
    category: 'Modify',
    description: 'Umožňuje posuv, natáčení křídel COR 4200 a nastavení kinematických vazeb sestavy.',
    stepByStep: [
      'Vyberte těleso nebo podsestavu (např. posuvné křídlo či roletu).',
      'Tažením šipek nebo posuvníkem nastavte přesný zdvih v mm.',
      'Kontrolujte bezkolizní chod nástrojem Kolize (Interference).',
    ],
    proTip: 'V inspektoru vpravo můžete plynule otevírat posuvné stěny i střešní větrák.',
    keywords: 'move presunout posuv kinematika transform',
  },
  {
    id: 'measure',
    label: 'Měření 3D (Measure)',
    shortcut: 'I',
    category: 'Inspect',
    description: 'Přesné měření 3D vzdálenosti, složek ΔX/ΔY/ΔZ a úhlu mezi dvěma body či hranami.',
    stepByStep: [
      'Aktivujte nástroj Measure klávesou I.',
      'Klikněte na první bod (rovinu, hranu nebo otvor) v 3D scéně.',
      'Klikněte na druhý bod pro zobrazení plovoucí kóty v mm a zkopírování.',
    ],
    proTip: 'Kliknutím na plovoucí 3D štítek vzdálenosti hodnotu ihned zkopírujete do schránky.',
    keywords: 'measure mereni vzdalenost uhel delta pravitko',
  },
  {
    id: 'section',
    label: 'Řez modelem (Section Analysis)',
    shortcut: 'Alt+X',
    category: 'Inspect',
    description: 'Okamžitý rovinný průřez modelem se stencilovým šrafováním řezaných komor a skel.',
    stepByStep: [
      'Zapněte Section Analysis v kartě Inspect nebo Marking Menu.',
      'Zvolte rovinu řezu (Osa X, Y nebo Z).',
      'Posuvníkem plynule projeďte vnitřní strukturou krokví a termomostů.',
    ],
    proTip: 'Kombinujte řez s 2D katalogem komor COR 70 pro ověření osazení skla IZOS.',
    keywords: 'section rez prurez cut plane stencil',
  },
  {
    id: 'toggle-edges',
    label: 'Přepnout B-Rep hrany (Toggle Edges)',
    shortcut: 'Shift+E',
    category: 'View',
    description: 'Přepíná ostré vektorové kontury LineSegments2 (Shaded with Edges / Shaded / Wireframe).',
    stepByStep: [
      'Vyvolejte příkaz pro přepnutí režimu vykreslování hran.',
      'Zkontrolujte plynulost odlesků bez hran nebo technické B-Rep kontury.',
      'Kdykoliv přepněte zpět pro kontrolu lícování profilů.',
    ],
    proTip: 'Pro čistou klientskou prezentaci přepněte horní tlačítko Prezentace.',
    keywords: 'edges hrany shaded wireframe zobrazeni',
  },
  {
    id: 'home-view',
    label: 'Izometrický pohled (SLERP Home)',
    shortcut: 'H',
    category: 'View',
    description: 'Plynulá 300ms SLERP animace kamery do výchozího izometrického pohledu s Zoom-to-Fit.',
    stepByStep: [
      'Stiskněte H nebo Home či klikněte na domeček nad ViewCube.',
      'Kamera plynule dokrouží kolem těžiště sestavy.',
      'Sestava se automaticky vycentruje do 3D viewportu.',
    ],
    proTip: 'Kliknutím na rohy či hrany ViewCube získáte přesný technický pohled.',
    keywords: 'home izometrie pohled camera viewcube slerp fit',
  },
  {
    id: 'color-cycling',
    label: 'Barvy komponent (Color Cycling)',
    shortcut: 'Shift+N',
    category: 'Inspect',
    description: 'Barevně odliší jednotlivé podsestavy (rám, křídla, krokve, kování, skla) pro rychlou orientaci.',
    stepByStep: [
      'Stiskněte Shift+N nebo vyberte Barvy dílů v kartě Inspect.',
      'Ověřte logické rozdělení dílů a návaznost spojů v sestavě.',
      'Opětovným stiskem vrátíte autentický PBR povrch RAL/Elox a skla IZOS.',
    ],
    proTip: 'Skvělé pro kontrolu kusovníku před generováním G-kódu pily.',
    keywords: 'color cycling barvy komponenty podsestavy',
  },
  {
    id: 'parameters',
    label: 'Tabulka parametrů (Change Parameters fx)',
    shortcut: 'fx',
    category: 'Design',
    description: 'Asociativní tabulka proměnných a matematických vzorců propojená přímo s 3D modelem.',
    stepByStep: [
      'Otevřete dialog Parametry fx.',
      'Upravte hodnotu nebo vzorec (např. sirka_ramu = 4800, pocet_krokvi).',
      'Potvrďte pro okamžité přestavění 3D scény i kusovníku.',
    ],
    proTip: 'Všechny vzorce vyhodnocuje bezpečný AST parser bez použití eval().',
    keywords: 'parametry fx vzorce tabulka change parameters',
  },
  {
    id: 'export-stl',
    label: 'Export Binárního STL (3D Tisk)',
    shortcut: 'STL',
    category: 'Export',
    description: 'Vyexportuje kompletní viditelnou geometrii modelu v měřítku 1:1 do binárního souboru .stl.',
    stepByStep: [
      'Skryjte pomocné vrstvy v Browser Tree, které nechcete tisknout.',
      'Spusťte Export STL z horní lišty nebo pravého Marking Menu.',
      'Uložte binární .stl pro slicer (PrusaSlicer / Bambu Studio) nebo CAM.',
    ],
    proTip: 'Pomocná mřížka, světla a 3D štítky jsou z STL exportu automaticky vyloučeny.',
    keywords: 'export stl 3d tisk print mesh binary',
  },
  {
    id: 'bom',
    label: 'Kusovník BOM & Skla IZOS',
    shortcut: 'BOM',
    category: 'Export',
    description: 'Kompletní výrobní kusovník profilů 6500 mm, EPDM těsnění s odečtem a objednávka skel IZOS.',
    stepByStep: [
      'Otevřete okno Kusovník BOM.',
      'Zkontrolujte nářezový plán tyčí a složení stěnových i střešních skel IZOS.',
      'Exportujte CSV podklady pro pilu i sklenářství.',
    ],
    proTip: 'Hmotnost skel v kg i tepelný prostup Ug se počítají živě podle zvolené řady IZOS.',
    keywords: 'bom kusovnik narez izos sklo vaha csv',
  },
  {
    id: 'cnc',
    label: 'CNC Pily & G-kód Postprocesor',
    shortcut: 'CNC',
    category: 'Export',
    description: 'Generuje ISO G-kód pro pily Pressta Eisele / Emmegi a 2D výkresy DXF.',
    stepByStep: [
      'Zvolte cílový stroj (Pressta Eisele, Graule, Emmegi).',
      'Ověřte nářezové úhly 45°/90° a frézovací otvory zámku 301052.',
      'Stáhněte .nc program nebo .dxf dokumentaci.',
    ],
    proTip: 'Pro kompletní výrobní sadu použijte tlačítko 1-Click MRP.',
    keywords: 'cnc gkod cam dxf emmegi pressta eisele pila',
  },
];

export interface CommandHistoryEntry {
  readonly id: string;
  readonly label: string;
  readonly shortcut?: string;
  readonly timestamp: number;
}

export interface ShortcutStoreState {
  readonly activeTool: ActiveCadTool;
  readonly lastExecutedCommand: string | null;
  readonly commandHistory: readonly CommandHistoryEntry[];
  readonly cursorPosition: { readonly x: number; readonly y: number };
  readonly isShortcutBoxOpen: boolean;
  readonly markingMenuState: { readonly isOpen: boolean; readonly x: number; readonly y: number };
  readonly measureStep: 0 | 1 | 2;
  readonly hoverPrompt: string | null;
  readonly guidedPrompt: string;

  readonly setActiveTool: (tool: ActiveCadTool, guidedPrompt?: string) => void;
  readonly setMeasureStep: (step: 0 | 1 | 2) => void;
  readonly recordCommand: (id: string, label?: string, shortcut?: string) => void;
  readonly setCursorPosition: (pos: { readonly x: number; readonly y: number }) => void;
  readonly setGuidedPrompt: (prompt: string) => void;
  readonly setHoverPrompt: (prompt: string | null) => void;
  readonly openShortcutBox: (pos?: { readonly x: number; readonly y: number }) => void;
  readonly closeShortcutBox: () => void;
  readonly toggleShortcutBox: (pos?: { readonly x: number; readonly y: number }) => void;
  readonly openMarkingMenu: (x: number, y: number) => void;
  readonly closeMarkingMenu: () => void;
}

const DEFAULT_GUIDED_PROMPT =
  'Vyberte díl nebo rovinu · Stiskněte [S] pro Command Palette, pravé tlačítko pro Marking Menu, [I] pro Měření 3D';

export const useShortcutStore = create<ShortcutStoreState>((set) => ({
  activeTool: 'select',
  lastExecutedCommand: null,
  commandHistory: [],
  cursorPosition: { x: 480, y: 260 },
  isShortcutBoxOpen: false,
  markingMenuState: { isOpen: false, x: 0, y: 0 },
  measureStep: 0,
  hoverPrompt: null,
  guidedPrompt: DEFAULT_GUIDED_PROMPT,

  setActiveTool: (tool, guidedPrompt) =>
    set((state) => ({
      activeTool: tool,
      measureStep: tool === 'measure' ? state.measureStep : 0,
      guidedPrompt: guidedPrompt ?? state.guidedPrompt,
    })),

  setMeasureStep: (measureStep) => set({ measureStep }),

  recordCommand: (id, label, shortcut) =>
    set((state) => {
      const meta = CAD_COMMANDS_REGISTRY.find((c) => c.id === id);
      const resolvedLabel = label ?? meta?.label ?? id;
      const resolvedShortcut = shortcut ?? meta?.shortcut;
      const entry: CommandHistoryEntry = {
        id,
        label: resolvedLabel,
        shortcut: resolvedShortcut,
        timestamp: Date.now(),
      };
      return {
        lastExecutedCommand: id,
        commandHistory: [entry, ...state.commandHistory.filter((c) => c.id !== id)].slice(0, 15),
      };
    }),

  setCursorPosition: (cursorPosition) => set({ cursorPosition }),

  setGuidedPrompt: (guidedPrompt) => set({ guidedPrompt }),

  setHoverPrompt: (hoverPrompt) => set({ hoverPrompt }),

  openShortcutBox: (pos) =>
    set((state) => ({
      isShortcutBoxOpen: true,
      cursorPosition: pos ?? state.cursorPosition,
    })),

  closeShortcutBox: () =>
    set({
      isShortcutBoxOpen: false,
    }),

  toggleShortcutBox: (pos) =>
    set((state) => ({
      isShortcutBoxOpen: !state.isShortcutBoxOpen,
      cursorPosition: pos ?? state.cursorPosition,
    })),

  openMarkingMenu: (x, y) =>
    set({
      markingMenuState: { isOpen: true, x, y },
      cursorPosition: { x, y },
    }),

  closeMarkingMenu: () =>
    set((state) => ({
      markingMenuState: { ...state.markingMenuState, isOpen: false },
    })),
}));

export function getToolInstructionPrompt(
  tool: ActiveCadTool,
  measureStep: 0 | 1 | 2,
): string {
  switch (tool) {
    case 'measure':
      if (measureStep === 1) {
        return '[MĚŘENÍ (I)] První bod označen — klikněte na druhou entitu pro výpočet vzdálenosti/úhlu, nebo ESC pro zrušení';
      }
      if (measureStep === 2) {
        return '[MĚŘENÍ (I)] Vzdálenost změřena — kliknutím na štítek ji zkopírujete, nebo klikněte další bod pro nové měření';
      }
      return '[MĚŘENÍ (I)] Klikněte na první rovinnou plochu, profil nebo hranu v 3D modelu…';
    case 'sketch':
      return '[SKICA 2D (L)] Kreslete půdorys a profily: Čára [L], Obdélník [R], Kružnice [C], Kóta [D]';
    case 'extrude':
      return '[EXTRUDE (E)] Upravte rozměry sestavy, sklon střechy či vysunutí profilů Cortizo';
    case 'section':
      return '[ŘEZ (SECTION)] Zvolte osu řezu X/Y/Z a táhněte posuvníkem pro kontrolu komor a termomostů';
    case 'move':
      return '[PŘESUN / KINEMATIKA (M)] Ovládejte posuvná křídla COR 4200, střešní větrák nebo táhněte 3D úchyty';
    default:
      return DEFAULT_GUIDED_PROMPT;
  }
}

export function fuzzyMatchCommand(query: string, cmd: CadCommandDescriptor): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystack = `${cmd.label} ${cmd.category} ${cmd.description} ${cmd.keywords ?? ''} ${cmd.shortcut}`.toLowerCase();
  if (haystack.includes(q)) return true;

  let qi = 0;
  for (let i = 0; i < haystack.length && qi < q.length; i++) {
    if (haystack[i] === q[qi]) qi++;
  }
  return qi === q.length;
}
