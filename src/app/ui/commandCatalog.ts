import type { CommandRibbonTabId, WorkspaceId } from '../stores/uiStore';

/**
 * Datový registr pásu příkazů specializovaný pro okna a dveře Cortizo.
 */

export type CommandIconKey =
  | 'box'
  | 'cylinder'
  | 'sphere'
  | 'pen-tool'
  | 'move'
  | 'layers'
  | 'sparkles'
  | 'scissors'
  | 'link'
  | 'compass'
  | 'ruler'
  | 'eye'
  | 'upload'
  | 'download'
  | 'mouse-pointer'
  | 'filter'
  | 'grid'
  | 'wrench'
  | 'sheet'
  | 'triangle';

export interface CommandItemSpec {
  readonly id: string;
  readonly label: string;
  readonly icon: CommandIconKey;
  readonly status: 'ready';
  readonly tooltip: string;
  readonly hasDropdown?: boolean;
}

export interface CommandGroupSpec {
  readonly id: string;
  readonly label: string;
  readonly commands: readonly CommandItemSpec[];
}

export interface CommandTabSpec {
  readonly id: CommandRibbonTabId;
  readonly label: string;
  readonly groups: readonly CommandGroupSpec[];
}

export interface WorkspaceSpec {
  readonly id: WorkspaceId;
  readonly label: string;
}

export const WORKSPACE_CATALOG: readonly WorkspaceSpec[] = [
  { id: 'design', label: 'Návrh' },
];

function cmd(
  id: string,
  label: string,
  icon: CommandIconKey,
  tooltip: string,
): CommandItemSpec {
  return {
    id,
    label,
    icon,
    status: 'ready',
    tooltip,
  };
}

export const COMMAND_TAB_CATALOG: readonly CommandTabSpec[] = [
  {
    id: 'solid',
    label: 'Sestava',
    groups: [
      {
        id: 'cfg-presets',
        label: 'Typ prvku',
        commands: [
          cmd('preset-window', 'Okno', 'box', 'Jednokřídlé otevíravé okno COR 70'),
          cmd('preset-balcony', 'Balkonové', 'box', 'Balkonové dveře s nízkým prahem a madlem'),
          cmd('preset-double', 'Dvoukřídlé', 'layers', 'Dvoukřídlé okno se středovým sloupkem'),
          cmd('preset-fixed-sash', 'Fix + křídlo', 'grid', 'Pevné pole a otevíravé křídlo'),
          cmd('preset-triple', '3-polové', 'grid', 'Třípolová okenní sestava (Fix + křídlo + Fix)'),
          cmd('preset-sliding', 'Posuvné', 'move', 'Dvoukřídlé posuvné dveře COR 4200'),
          cmd('preset-hs-portal', 'HS-portál', 'move', 'Zdvihově-posuvný HS-portál pro velké otvory'),
          cmd('preset-corner-90', 'Roh 90°', 'layers', 'Rohové napojení dvou prosklených křídel v 90°'),
        ],
      },
      {
        id: 'cfg-context',
        label: 'Kontext 3D',
        commands: [
          cmd('toggle-wall', 'Stavební otvor', 'box', 'Zobrazit omítku, parapet a kotvy'),
          cmd('toggle-drip', 'Okapnice', 'sheet', 'Venkovní hliníková okapnice'),
          cmd('toggle-blind', 'Žaluzie', 'layers', 'Venkovní žaluzie Z-90'),
          cmd('toggle-screen', 'Síť', 'grid', 'Venkovní síť proti hmyzu'),
          cmd('toggle-muntins', 'Příčky', 'grid', 'Meziskelní příčky 2×1'),
        ],
      },
      {
        id: 'cfg-view',
        label: 'Zobrazení',
        commands: [
          cmd('toggle-dims', '3D kóty', 'ruler', 'Zapnout/vypnout živé kóty rámu'),
          cmd('open-drawing', '2D výkres', 'sheet', 'Čelný pohled, řez profilem a nářez'),
        ],
      },
      {
        id: 'cfg-extended',
        label: 'Rozšířené prvky',
        commands: [
          cmd('tool-calculator', 'Kalkulátor BOM', 'wrench', 'Goniometrické řezy, sklo, rastr, kování a kusovník Cortizo'),
          cmd('tool-new_product', 'Nový výrobek', 'layers', 'Vybrat typ výrobku z katalogu'),
          cmd('tool-shaped', 'Atyp', 'triangle', 'Atypické okno/dveře se 3D náhledem'),
          cmd('tool-roof', 'Střecha', 'grid', 'Konfigurátor prosklené střechy'),
          cmd('tool-corner', 'Rohy', 'link', 'Rohová napojení a spojovníky'),
          cmd('tool-hardware', 'Kování', 'wrench', 'Kompatibilita kování'),
        ],
      },
      {
        id: 'cfg-cad-tools',
        label: 'Skica a parametry',
        commands: [
          cmd('tool-sketch', 'Skicář 2D', 'pen-tool', 'Interaktivní 2D skicář s 3D Extrude/Revolve'),
          cmd('tool-params', 'Parametry', 'filter', 'Dialog Change Parameters (bezpečný AST parser)'),
          cmd('tool-cmd', 'Příkaz', 'mouse-pointer', 'Příkazový řádek ve stylu AutoCAD'),
        ],
      },
      {
        id: 'cfg-inspect',
        label: 'Měření a řez',
        commands: [
          cmd('measure-distance', 'Vzdálenost', 'ruler', 'Změřit 3D vzdálenost mezi 2 body / hranami'),
          cmd('measure-angle', 'Úhel', 'compass', 'Změřit úhel ∠ABC (3 body)'),
          cmd('measure-area', 'Plocha', 'grid', 'Změřit plochu polygonu (3+ body)'),
          cmd('tool-section', 'Řez/Měření', 'scissors', 'Řezová rovina a styl zobrazení'),
        ],
      },
    ],
  },
  {
    id: 'surface',
    label: 'Křídla',
    groups: [
      {
        id: 'sash-motion',
        label: 'Kinematika',
        commands: [
          cmd('sash-closed', 'Zavřít', 'box', 'Vrátit křídla do zavřené polohy'),
          cmd('sash-open', 'Otevřít', 'move', 'Plynule otevřít křídlo dovnitř'),
          cmd('sash-tilt', 'Sklopit', 'triangle', 'Sklopná ventilace'),
          cmd('sash-micro', 'Mikro', 'sparkles', 'Mikroventilace (štěrbina)'),
          cmd('sash-slide', 'Posunout', 'move', 'Posunout posuvné křídlo po kolejnici'),
        ],
      },
      {
        id: 'sash-hardware',
        label: 'Kliky a detaily',
        commands: [
          cmd('handle-standard', 'Klika standard', 'wrench', 'Klasická okenní klika'),
          cmd('handle-security', 'Klika se zámkem', 'link', 'Bezpečnostní klika s klíčem'),
          cmd('handle-long', 'Nerez madlo', 'pen-tool', 'Dlouhé architektonické madlo'),
        ],
      },
    ],
  },
  {
    id: 'mesh',
    label: 'Fyzika',
    groups: [
      {
        id: 'phys-analysis',
        label: 'Stavební fyzika',
        commands: [
          cmd('solid-analysis', 'Termoanalýza', 'eye', 'Spustit výpočet napětí a teplot'),
          cmd('compare-variants', 'Porovnat A/B', 'layers', 'Porovnání dvou variant okna vedle sebe (cena a Uw)'),
          cmd('open-drawing', 'Tepelný řez', 'layers', '2D řez profilem s hodnotou Uw'),
          cmd('solid-plane', 'Mřížka / ISO', 'compass', 'Přepnout mřížku a srovnat pohled'),
        ],
      },
    ],
  },
  {
    id: 'sheet',
    label: 'Zakázka',
    groups: [
      {
        id: 'order-actions',
        label: 'Pozice a nabídka',
        commands: [
          cmd('order-add', '+ Do zakázky', 'box', 'Uložit aktuální okno jako novou pozici'),
          cmd('order-open-orders', 'Seznam zakázek', 'layers', 'Správa více zakázek, stavů, archivu a záloh'),
          cmd('order-open-quote', 'Cenová nabídka', 'sheet', 'Otevřít tisknutelnou nabídku s DPH'),
          cmd('order-open-workshop', 'Výrobní štítek', 'wrench', 'Štítek pro dílnu a seznam kování'),
          cmd('order-open-dossier', 'Balíček PDF', 'sheet', 'Tisk kompletní dokumentace zakázky'),
        ],
      },
      {
        id: 'order-io',
        label: 'Zaměření & soubory',
        commands: [
          cmd('solid-import', 'Laser zaměření', 'upload', 'Importovat protokol ze zaměření'),
          cmd('solid-export', 'Uložit projekt', 'download', 'Uložit projekt do souboru JSON'),
        ],
      },
    ],
  },
  {
    id: 'utilities',
    label: 'Výroba',
    groups: [
      {
        id: 'mfg-actions',
        label: 'CAM a kusovník',
        commands: [
          cmd('solid-cut', '5-osý CAM', 'scissors', 'Generovat CAM dráhy pro obrábění'),
          cmd('open-bom', 'Kusovník & řez', 'layers', 'Zobrazit kusovník aktuální pozice'),
          cmd('order-open-cutting', 'Nářez 6000 mm', 'scissors', 'Globální optimalizace nářezu celé zakázky'),
          cmd('order-open-workshop', 'Seznam kování', 'wrench', 'Otevřít kontrolní list kování'),
          cmd('tool-hardware', 'Kontrola kování', 'wrench', 'Kontrola kompatibility kování'),
        ],
      },
    ],
  },
];
