import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Folder,
  FolderOpen,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
} from 'lucide-react';
import {
  FusionIconCleat,
  FusionIconComponent,
  FusionIconGasket,
  FusionIconJoint,
  FusionIconManufacture,
  FusionIconOrigin,
  FusionIconSolid,
} from './FusionIcons';

export interface TreeItem {
  readonly id: string;
  readonly name: string;
  readonly category: 'frame' | 'sash' | 'door' | 'roof' | 'glass' | 'gasket' | 'hardware';
  readonly visible: boolean;
}

export interface TreeCategoryGroup {
  readonly id: string;
  readonly name: string;
  readonly categoryKey: 'frame' | 'sash' | 'door' | 'roof' | 'glass' | 'gasket' | 'hardware';
  readonly count: number;
  readonly icon: any;
  readonly items: readonly TreeItem[];
}

export interface BrowserTreeProps {
  readonly documentName: string;
  readonly selectedPartId: string | null;
  readonly categoryVisibility: Readonly<Record<string, boolean>>;
  readonly partVisibility: Readonly<Record<string, boolean>>;
  readonly onSelectPart: (partId: string) => void;
  readonly onToggleCategory: (category: string) => void;
  readonly onTogglePart: (partId: string) => void;
  readonly onSelectView?: (view: 'home' | 'top' | 'front' | 'right') => void;
  readonly onOpenCncOp?: (tab: 'saw' | 'milling') => void;
  readonly sectionAnalysisEnabled?: boolean;
  readonly onToggleSectionAnalysis?: () => void;
  readonly activeSurfaceAnalysisLabel?: string | null;
  readonly onClearSurfaceAnalysis?: () => void;
  readonly isOpen: boolean;
  readonly onToggleOpen: () => void;
}

/**
 * Autodesk Fusion 360 Dark Browser Tree (Ukotvený levý panel, šířka 248px)
 * Ostré 1px okraje (#2d3340), tmavá výplň (#181b22), originální SVG ikony
 * pro komponenty, spoje, skici, CAM operace a složku Analysis.
 */
export function BrowserTree(props: BrowserTreeProps) {
  const [openSettings, setOpenSettings] = useState(false);
  const [openViews, setOpenViews] = useState(true);
  const [openOrigin, setOpenOrigin] = useState(false);
  const [openAnalysis, setOpenAnalysis] = useState(true);
  const [openJoints, setOpenJoints] = useState(false);
  const [openCamOps, setOpenCamOps] = useState(false);

  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({
    frame: true,
    sash: true,
    door: false,
    roof: true,
    hardware: false,
    gasket: false,
    glass: true,
  });

  const toggleFolder = (key: string) => {
    setExpandedFolders((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Cortizo Winter Garden Komponenty
  const categories: readonly TreeCategoryGroup[] = [
    {
      id: 'cat_frame',
      name: 'Rám & Sloupky (COR 70)',
      categoryKey: 'frame',
      count: 8,
      icon: FusionIconComponent,
      items: [
        { id: 'frame_post_front_left', name: 'Rohový sloupek 90° přední L (COR 70)', category: 'frame', visible: true },
        { id: 'frame_post_front_right', name: 'Rohový sloupek 90° přední P (COR 70)', category: 'frame', visible: true },
        { id: 'frame_post_rear_left', name: 'Stěnový sloupek zadní L (COR 70)', category: 'frame', visible: true },
        { id: 'frame_post_rear_right', name: 'Stěnový sloupek zadní P (COR 70)', category: 'frame', visible: true },
        { id: 'frame_base_sill_front', name: 'Podkladový rám & okapnička (COR 2000)', category: 'frame', visible: true },
        { id: 'frame_base_sill_left', name: 'Boční soklový profil levý (COR 70)', category: 'frame', visible: true },
        { id: 'frame_base_sill_right', name: 'Boční soklový profil pravý (COR 70)', category: 'frame', visible: true },
        { id: 'frame_h_coupler_front', name: 'Kompenzační H-spojka dilatace', category: 'frame', visible: true },
      ],
    },
    {
      id: 'cat_sash',
      name: 'Křídla & Posuvy (COR 4200)',
      categoryKey: 'sash',
      count: 6,
      icon: FusionIconSolid,
      items: [
        { id: 'sash_h_bottom_1', name: 'Spodní profil posuvu křídlo L1', category: 'sash', visible: true },
        { id: 'sash_h_top_1', name: 'Horní profil posuvu křídlo L1', category: 'sash', visible: true },
        { id: 'sash_v_right_1', name: 'Labyrintový středový profil křídlo L1', category: 'sash', visible: true },
        { id: 'sash_h_bottom_2', name: 'Spodní profil posuvu křídlo L2', category: 'sash', visible: true },
        { id: 'sash_h_top_2', name: 'Horní profil posuvu křídlo L2', category: 'sash', visible: true },
        { id: 'sash_v_right_2', name: 'Labyrintový středový profil křídlo L2', category: 'sash', visible: true },
      ],
    },
    {
      id: 'cat_door',
      name: 'Dveře & Vchod (Millennium Plus)',
      categoryKey: 'door',
      count: 2,
      icon: FusionIconSolid,
      items: [
        { id: 'door_threshold', name: 'Nízký bezbariérový práh (Millennium)', category: 'door', visible: true },
        { id: 'door_leaf', name: 'Dveřní křídlo otevíravé dovnitř', category: 'door', visible: true },
      ],
    },
    {
      id: 'cat_roof',
      name: 'Střešní krokve & Žlab (COR Roof)',
      categoryKey: 'roof',
      count: 9,
      icon: FusionIconSolid,
      items: [
        { id: 'roof_ridge_beam', name: 'Hřebenový nosník & pozednice u zdi', category: 'roof', visible: true },
        { id: 'roof_gutter', name: 'Integrovaný okapový žlab s čely 140 mm', category: 'roof', visible: true },
        { id: 'roof_downspout', name: 'Hliníková svodová roura Ø80 mm', category: 'roof', visible: true },
        { id: 'roof_rafter_1', name: 'Střešní krokev 50×120 mm #1 (výztuha)', category: 'roof', visible: true },
        { id: 'roof_rafter_2', name: 'Střešní krokev 50×120 mm #2', category: 'roof', visible: true },
        { id: 'roof_rafter_3', name: 'Střešní krokev 50×120 mm #3', category: 'roof', visible: true },
        { id: 'roof_pressure_plate_1', name: 'Přítlačná lišta s EPDM těsněním #1', category: 'roof', visible: true },
        { id: 'roof_pressure_plate_2', name: 'Přítlačná lišta s EPDM těsněním #2', category: 'roof', visible: true },
        { id: 'roof_skylight_vent', name: 'Střešní větrací okno Hautau FL 190', category: 'roof', visible: true },
      ],
    },
    {
      id: 'cat_hardware',
      name: 'Spojovníky & Kování',
      categoryKey: 'hardware',
      count: 7,
      icon: FusionIconCleat,
      items: [
        { id: 'hw_sliding_rail', name: 'Nerezová kolejnice posuvu (COR 4200)', category: 'hardware', visible: true },
        { id: 'hw_cortizo_301052_handle', name: '3-bodový zámek Cortizo 301052 + klika', category: 'hardware', visible: true },
        { id: 'hw_hinge_hahn_350', name: 'Zátěžový pant Dr. Hahn / WALA dolní', category: 'hardware', visible: true },
        { id: 'hw_hinge_hahn_1950', name: 'Zátěžový pant Dr. Hahn / WALA horní', category: 'hardware', visible: true },
        { id: 'hw_roller_left_1', name: 'Tandemový pojezdový vozík posuvu #1', category: 'hardware', visible: true },
        { id: 'hw_corner_cleat_1', name: 'Lisovací rohovník COR 70 komora #1', category: 'hardware', visible: true },
        { id: 'hw_drain_cap_1', name: 'Krytka odvodňovací drážky CNC #1', category: 'hardware', visible: true },
      ],
    },
    {
      id: 'cat_gasket',
      name: 'EPDM Gumy & Těsnění',
      categoryKey: 'gasket',
      count: 3,
      icon: FusionIconGasket,
      items: [
        { id: 'gasket_slider_1', name: 'Klínová a vnější guma křídla L1', category: 'gasket', visible: true },
        { id: 'gasket_slider_2', name: 'Klínová a vnější guma křídla L2', category: 'gasket', visible: true },
        { id: 'gasket_roof_tape_1', name: 'Butylová & EPDM střešní páska #1', category: 'gasket', visible: true },
      ],
    },
    {
      id: 'cat_glass',
      name: 'Skla (Izolační trojsklo)',
      categoryKey: 'glass',
      count: 5,
      icon: FusionIconSolid,
      items: [
        { id: 'glass_slider_1', name: 'Izolační trojsklo posuvné L1 (6-16-4-16-4)', category: 'glass', visible: true },
        { id: 'glass_slider_2', name: 'Izolační trojsklo posuvné L2 (6-16-4-16-4)', category: 'glass', visible: true },
        { id: 'glass_fixed_left', name: 'Boční pevné izolační sklo (COR 70)', category: 'glass', visible: true },
        { id: 'door_glass', name: 'Bezpečnostní sklo vchodových dveří', category: 'glass', visible: true },
        { id: 'glass_roof_bay_1', name: 'Střešní bezpečnostní trojsklo ESG/VSG #1', category: 'glass', visible: true },
      ],
    },
  ];

  if (!props.isOpen) {
    return (
      <button
        type="button"
        title="Otevřít Browser Tree (Prohlížeč modelu)"
        onClick={props.onToggleOpen}
        className="pointer-events-auto absolute top-[110px] left-0 z-30 flex h-8 w-7 cursor-pointer items-center justify-center border-y border-r border-[#2d3340] bg-[#181b22] text-[#94a3b8] transition-colors hover:bg-[#202530] hover:text-[#0098ff]"
      >
        <PanelLeftOpen className="h-4 w-4" />
      </button>
    );
  }

  return (
    <aside
      aria-label="Browser Tree (Fusion 360 Dark)"
      className="pointer-events-auto absolute top-[108px] left-0 z-30 flex h-[calc(100vh-144px)] w-[248px] flex-col overflow-hidden border-r border-[#2d3340] bg-[#181b22] text-[#cbd5e1] shadow-2xl select-none"
    >
      {/* Záhlaví panelu Browser */}
      <div className="flex h-7 items-center justify-between border-b border-[#242934] bg-[#14161c] px-2.5 text-[11px] font-bold text-[#f1f5f9]">
        <div className="flex items-center gap-1.5 truncate">
          <FusionIconSolid size={14} />
          <span className="tracking-wide">BROWSER</span>
        </div>
        <button
          type="button"
          title="Sbalit panel k levému okraji"
          onClick={props.onToggleOpen}
          className="cursor-pointer text-[#64748b] hover:text-[#f1f5f9]"
        >
          <PanelLeftClose className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Kořen a složky */}
      <div className="flex-1 overflow-y-auto px-1.5 py-1 text-[11px]">
        {/* Kořen modelu */}
        <div className="flex items-center gap-1.5 px-1 py-1 font-bold text-[#f1f5f9]">
          <FusionIconComponent size={14} />
          <span className="truncate">{props.documentName}</span>
        </div>

        {/* 1. Document Settings */}
        <div className="mt-0.5">
          <button
            type="button"
            onClick={() => setOpenSettings((o) => !o)}
            className="flex w-full cursor-pointer items-center gap-1 px-1.5 py-0.5 text-left text-[#94a3b8] hover:bg-[#202530] hover:text-[#f1f5f9]"
          >
            {openSettings ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            <Settings className="h-3 w-3 text-[#64748b]" />
            <span className="truncate">Document Settings</span>
          </button>
          {openSettings && (
            <div className="pl-6 text-[10px] text-[#64748b] space-y-0.5 font-mono">
              <div>Jednotky: mm (milimetry)</div>
              <div>Tolerance: ±0.1 mm</div>
              <div>Systém: Cortizo DAG</div>
            </div>
          )}
        </div>

        {/* 2. Named Views */}
        <div className="mt-0.5">
          <button
            type="button"
            onClick={() => setOpenViews((o) => !o)}
            className="flex w-full cursor-pointer items-center gap-1 px-1.5 py-0.5 text-left text-[#94a3b8] hover:bg-[#202530] hover:text-[#f1f5f9]"
          >
            {openViews ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            <Folder className="h-3 w-3 text-[#0098ff]" />
            <span className="truncate">Named Views</span>
          </button>
          {openViews && (
            <div className="pl-6 text-[10.5px] space-y-0.5">
              {[
                { label: 'Home (Izometrie)', view: 'home' as const },
                { label: 'Top (Půdorys)', view: 'top' as const },
                { label: 'Front (Nárys)', view: 'front' as const },
                { label: 'Right (Bokorys)', view: 'right' as const },
              ].map((v) => (
                <button
                  key={v.view}
                  type="button"
                  onClick={() => props.onSelectView?.(v.view)}
                  className="block w-full cursor-pointer px-1 py-0.5 text-left text-[#94a3b8] hover:bg-[#202530] hover:text-[#0098ff]"
                >
                  {v.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 3. Origin (X/Y/Z) */}
        <div className="mt-0.5">
          <button
            type="button"
            onClick={() => setOpenOrigin((o) => !o)}
            className="flex w-full cursor-pointer items-center gap-1 px-1.5 py-0.5 text-left text-[#94a3b8] hover:bg-[#202530] hover:text-[#f1f5f9]"
          >
            {openOrigin ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            <FusionIconOrigin size={12} />
            <span className="truncate">Origin</span>
          </button>
          {openOrigin && (
            <div className="pl-6 text-[10px] text-[#64748b] space-y-0.5 font-mono">
              <div>Počátek (0, 0, 0)</div>
              <div>Rovina XY (Půdorys)</div>
              <div>Rovina XZ (Nárys)</div>
              <div>Rovina YZ (Bokorys)</div>
            </div>
          )}
        </div>

        {/* 3b. Analysis (Řezy & Povrchové mapy) */}
        <div className="mt-0.5">
          <button
            type="button"
            onClick={() => setOpenAnalysis((o) => !o)}
            className="flex w-full cursor-pointer items-center gap-1 px-1.5 py-0.5 text-left text-[#94a3b8] hover:bg-[#202530] hover:text-[#f1f5f9]"
          >
            {openAnalysis ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            <Folder className="h-3 w-3 text-[#f59e0b]" />
            <span className="truncate">Analysis</span>
          </button>
          {openAnalysis && (
            <div className="pl-6 pr-1 text-[10px] space-y-0.5 font-mono">
              <div className="flex items-center justify-between py-0.5">
                <span className={props.sectionAnalysisEnabled ? 'text-[#0098ff]' : 'text-[#64748b]'}>
                  Section1 (Řez)
                </span>
                <button
                  type="button"
                  title="Zapnout/vypnout vizuální řez modelem"
                  onClick={() => props.onToggleSectionAnalysis?.()}
                  className="cursor-pointer text-[#64748b] hover:text-[#0098ff]"
                >
                  {props.sectionAnalysisEnabled ? (
                    <Eye className="h-3 w-3 text-[#0098ff]" />
                  ) : (
                    <EyeOff className="h-3 w-3 text-[#475569]" />
                  )}
                </button>
              </div>
              {props.activeSurfaceAnalysisLabel && (
                <div className="flex items-center justify-between py-0.5">
                  <span className="truncate text-[#f59e0b]">{props.activeSurfaceAnalysisLabel}</span>
                  <button
                    type="button"
                    title="Vypnout barevnou mapu povrchu"
                    onClick={() => props.onClearSurfaceAnalysis?.()}
                    className="cursor-pointer text-[#0098ff] hover:text-white"
                  >
                    <Eye className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 4. Joints (Spoje sestavy) */}
        <div className="mt-0.5">
          <button
            type="button"
            onClick={() => setOpenJoints((o) => !o)}
            className="flex w-full cursor-pointer items-center gap-1 px-1.5 py-0.5 text-left text-[#94a3b8] hover:bg-[#202530] hover:text-[#f1f5f9]"
          >
            {openJoints ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            <FusionIconJoint size={12} />
            <span className="truncate">Joints & Vazby (8)</span>
          </button>
          {openJoints && (
            <div className="pl-6 text-[10px] space-y-0.5 font-mono">
              {[
                { label: 'J1: Rámový roh 45° lisovaný', partId: 'frame_post_front_left' },
                { label: 'J2: T-spoj krokev / žlab', partId: 'roof_gutter' },
                { label: 'J3: Posuvné vedení COR 4200', partId: 'sash_h_bottom_1' },
                { label: 'J4: Závěs dveří Millennium', partId: 'door_leaf' },
              ].map((j) => (
                <button
                  key={j.partId}
                  type="button"
                  onClick={() => props.onSelectPart(j.partId)}
                  className="block w-full cursor-pointer px-1 py-0.5 text-left text-[#94a3b8] hover:bg-[#202530] hover:text-[#0098ff]"
                >
                  {j.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 5. CAM Operace */}
        <div className="mt-0.5">
          <button
            type="button"
            onClick={() => setOpenCamOps((o) => !o)}
            className="flex w-full cursor-pointer items-center gap-1 px-1.5 py-0.5 text-left text-[#94a3b8] hover:bg-[#202530] hover:text-[#f1f5f9]"
          >
            {openCamOps ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            <FusionIconManufacture size={12} />
            <span className="truncate">CAM Operace CNC</span>
          </button>
          {openCamOps && (
            <div className="pl-6 text-[10px] space-y-0.5 font-mono">
              {[
                { label: 'OP1: Pokosový řez pila Pressta', tab: 'saw' as const },
                { label: 'OP2: Frézování zámku 301052', tab: 'milling' as const },
                { label: 'OP3: Odvodňovací CNC drážky', tab: 'milling' as const },
              ].map((op) => (
                <button
                  key={op.label}
                  type="button"
                  onClick={() => props.onOpenCncOp?.(op.tab)}
                  className="block w-full cursor-pointer px-1 py-0.5 text-left text-[#94a3b8] hover:bg-[#202530] hover:text-[#0098ff]"
                >
                  {op.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Dělicí čára */}
        <div className="my-1.5 border-t border-[#242934]" />

        {/* Komponenty Cortizo */}
        <div className="space-y-0.5">
          {categories.map((cat) => {
            const isExpanded = expandedFolders[cat.categoryKey] ?? false;
            const isCatVisible = props.categoryVisibility[cat.categoryKey] !== false;
            const CatIcon = cat.icon;

            return (
              <div key={cat.id}>
                {/* Složka */}
                <div className="group flex items-center justify-between px-1 py-0.5 hover:bg-[#202530]">
                  <button
                    type="button"
                    onClick={() => toggleFolder(cat.categoryKey)}
                    className="flex flex-1 cursor-pointer items-center gap-1 text-left text-[#cbd5e1]"
                  >
                    {isExpanded ? (
                      <ChevronDown className="h-3 w-3 shrink-0 text-[#64748b]" />
                    ) : (
                      <ChevronRight className="h-3 w-3 shrink-0 text-[#64748b]" />
                    )}
                    {isExpanded ? (
                      <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#0098ff]" />
                    ) : (
                      <CatIcon size={14} className="shrink-0" />
                    )}
                    <span className="truncate font-medium">{cat.name}</span>
                  </button>

                  <button
                    type="button"
                    title={isCatVisible ? 'Skrýt kategorii v 3D' : 'Zobrazit kategorii v 3D'}
                    onClick={() => props.onToggleCategory(cat.categoryKey)}
                    className="ml-1 cursor-pointer text-[#64748b] hover:text-[#0098ff]"
                  >
                    {isCatVisible ? (
                      <Eye className="h-3.5 w-3.5 text-[#0098ff]" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5 text-[#475569]" />
                    )}
                  </button>
                </div>

                {/* Prvky */}
                {isExpanded && (
                  <div className="pl-4 pr-1 space-y-0.5">
                    {cat.items.map((item) => {
                      const isSelected = props.selectedPartId === item.id;
                      const isPartVisible = props.partVisibility[item.id] !== false && isCatVisible;

                      return (
                        <div
                          key={item.id}
                          className={`group flex items-center justify-between px-1.5 py-0.5 text-[10.5px] cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-[#0098ff] text-white font-bold'
                              : 'text-[#94a3b8] hover:bg-[#202530] hover:text-[#f1f5f9]'
                          }`}
                          onClick={() => props.onSelectPart(item.id)}
                        >
                          <div className="flex items-center gap-1.5 truncate">
                            <FusionIconComponent size={11} className={isSelected ? 'text-white' : 'text-[#64748b]'} />
                            <span className="truncate" title={item.name}>
                              {item.name}
                            </span>
                          </div>

                          <button
                            type="button"
                            title={isPartVisible ? 'Skrýt prvek' : 'Zobrazit prvek'}
                            onClick={(e) => {
                              e.stopPropagation();
                              props.onTogglePart(item.id);
                            }}
                            className="ml-1 shrink-0 cursor-pointer"
                          >
                            {isPartVisible ? (
                              <Eye className={`h-3 w-3 ${isSelected ? 'text-white' : 'text-[#64748b] hover:text-[#0098ff]'}`} />
                            ) : (
                              <EyeOff className={`h-3 w-3 ${isSelected ? 'text-white' : 'text-[#475569]'}`} />
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Spodní řádek Browseru */}
      <div className="flex h-6 items-center justify-between border-t border-[#242934] bg-[#14161c] px-2 text-[10px] text-[#64748b] font-mono tabular-nums">
        <span>Cortizo B-rep</span>
        <span>{categories.reduce((acc, c) => acc + c.items.length, 0)} těles</span>
      </div>
    </aside>
  );
}
