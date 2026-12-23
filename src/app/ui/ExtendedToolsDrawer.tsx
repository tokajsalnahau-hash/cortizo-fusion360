import { useState } from 'react';
import {
  CornerDownRight,
  Home,
  Layers,
  PenTool,
  Scissors,
  SlidersHorizontal,
  Terminal,
  Triangle,
  Wrench,
  X,
} from 'lucide-react';
import { NewProductPanel } from './NewProductPanel';
import {
  ShapedFrameEditor,
  type ShapedFrame3DBuildSummary,
} from './ShapedFrameEditor';
import type { ShapedFrameGeometryResult } from '../../extensions/manufacturing/shapedFrameGeometry';
import { RoofGlazingConfigurator } from './RoofGlazingConfigurator';
import { CornerCouplingConfigurator } from './CornerCouplingConfigurator';
import {
  HardwareCompatibilityPanel,
  type ActiveHardwareProfileContext,
} from './HardwareCompatibilityPanel';
import { Sketch2DEditor, type FinishedSketchProfile } from './Sketch2DEditor';
import { ChangeParametersPanel } from './ChangeParametersPanel';
import { CommandLinePanel } from './CommandLinePanel';
import { SectionMeasurePanel } from './SectionMeasurePanel';
import { CortizoEngineeringCalculator } from './CortizoEngineeringCalculator';

export type ExtendedToolTabId =
  | 'calculator'
  | 'new_product'
  | 'shaped'
  | 'roof'
  | 'corner'
  | 'hardware'
  | 'sketch'
  | 'params'
  | 'cmd'
  | 'section';

import type {
  DispatchedCommandCategory,
  SyncedModuleTarget,
} from '../cortizoCommandDispatcher';

export interface ExtendedToolsDrawerProps {
  readonly isDark: boolean;
  readonly activeTab: ExtendedToolTabId;
  readonly onTabChange: (tab: ExtendedToolTabId) => void;
  readonly onClose: () => void;
  readonly hardwareContext: ActiveHardwareProfileContext;
  readonly syncedWidthMm?: number;
  readonly syncedHeightMm?: number;
  readonly syncedSystemCode?: string;
  readonly syncedGlazingThicknessMm?: number;
  readonly syncedWallThicknessMm?: number;
  readonly onSyncAssemblyParams?: (patch: {
    readonly widthMm?: number;
    readonly heightMm?: number;
    readonly systemCode?: string;
    readonly glazingThicknessMm?: number;
    readonly wallThicknessMm?: number;
  }) => void;
  readonly onLogDispatchedAction?: (
    commandId: string,
    labelCs: string,
    category: DispatchedCommandCategory,
    targets: readonly SyncedModuleTarget[],
    messageCs: string,
  ) => void;
  readonly onApplyUserParameters?: (values: Readonly<Record<string, number>>) => void;
  readonly onNotifyStatus?: (message: string) => void;
  readonly onFinishSketch?: (profile: FinishedSketchProfile) => void;
  readonly onShowShapedFrameIn3D?: (
    geometry: ShapedFrameGeometryResult,
    profileCode: string | null,
    visibleWidthMm: number | null,
  ) => Promise<ShapedFrame3DBuildSummary>;
  readonly onSectionCutChange?: (axis: 'off' | 'x' | 'y' | 'z', ratio: number) => void;
  readonly onDisplayStyleChange?: (style: 'shaded' | 'wireframe' | 'shaded_edges') => void;
  readonly onLookAtSelected?: () => void;
  readonly onToggleProjection?: () => void;
  readonly onGizmoModeChange?: (mode: 'off' | 'translate' | 'rotate') => void;
  readonly onExecuteCommandLine?: (commandName: string, args: readonly string[]) => string | void;
}

const TABS: ReadonlyArray<{ id: ExtendedToolTabId; label: string; icon: typeof Layers }> = [
  { id: 'calculator', label: 'Kalkulátor BOM', icon: Wrench },
  { id: 'new_product', label: 'Nový výrobek', icon: Layers },
  { id: 'shaped', label: 'Atyp', icon: Triangle },
  { id: 'roof', label: 'Střecha', icon: Home },
  { id: 'corner', label: 'Rohy', icon: CornerDownRight },
  { id: 'hardware', label: 'Kování', icon: Wrench },
  { id: 'sketch', label: 'Skicář 2D', icon: PenTool },
  { id: 'params', label: 'Parametry', icon: SlidersHorizontal },
  { id: 'cmd', label: 'Příkaz', icon: Terminal },
  { id: 'section', label: 'Řez/Měření', icon: Scissors },
];

/**
 * Sjednocený postranní panel rozšířených nástrojů Cortizo:
 * Nový výrobek, Atypická okna/dveře, Prosklená střecha, Rohy/spojovníky,
 * Kompatibilita kování (+ hardware_prep), 2D skicář, Change Parameters,
 * AutoCAD příkazový řádek a Řez/Měření.
 */
export function ExtendedToolsDrawer({
  isDark,
  activeTab,
  onTabChange,
  onClose,
  hardwareContext,
  syncedWidthMm,
  syncedHeightMm,
  syncedSystemCode,
  syncedGlazingThicknessMm,
  syncedWallThicknessMm,
  onSyncAssemblyParams,
  onLogDispatchedAction,
  onApplyUserParameters,
  onNotifyStatus,
  onFinishSketch,
  onShowShapedFrameIn3D,
  onSectionCutChange,
  onDisplayStyleChange,
  onLookAtSelected,
  onToggleProjection,
  onGizmoModeChange,
  onExecuteCommandLine,
}: ExtendedToolsDrawerProps) {
  const [selectedProductNote, setSelectedProductNote] = useState<string | null>(null);
  const borderCls = isDark ? 'border-[#2c3442]' : 'border-slate-300';
  const bgCls = isDark ? 'bg-[#12161d] text-slate-100' : 'bg-white text-slate-900';

  return (
    <aside
      data-testid="extended-tools-drawer"
      aria-label="Rozšířené nástroje Cortizo"
      className={`fixed top-14 right-0 bottom-8 z-40 flex w-[380px] max-w-[92vw] flex-col border-l shadow-2xl ${borderCls} ${bgCls}`}
    >
      <div className={`flex items-center justify-between border-b px-2 py-1.5 ${borderCls}`}>
        <div className="flex flex-wrap gap-1">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onTabChange(id)}
              className={`inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[10px] font-medium transition-colors ${
                activeTab === id
                  ? 'bg-blue-600 text-white'
                  : isDark
                    ? 'text-slate-300 hover:bg-slate-800'
                    : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-3 w-3" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-label="Zavřít panel nástrojů"
          onClick={onClose}
          className="cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {selectedProductNote && activeTab === 'new_product' && (
        <div className="border-b border-blue-700/50 bg-blue-950/30 px-3 py-1 text-[10px] text-blue-200">
          {selectedProductNote}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-hidden">
        {activeTab === 'calculator' && (
          <CortizoEngineeringCalculator
            isDark={isDark}
            syncedWidthMm={syncedWidthMm}
            syncedHeightMm={syncedHeightMm}
            syncedSystemCode={syncedSystemCode}
            syncedGlazingThicknessMm={syncedGlazingThicknessMm}
            syncedWallThicknessMm={syncedWallThicknessMm}
            onSyncAssemblyParams={onSyncAssemblyParams}
            onLogDispatchedAction={onLogDispatchedAction}
            onNotifyStatus={onNotifyStatus}
            onShowShapedFrameIn3D={onShowShapedFrameIn3D}
          />
        )}
        {activeTab === 'new_product' && (
          <NewProductPanel
            isDark={isDark}
            onCreateProduct={(type) => {
              setSelectedProductNote(`Poslední vybraný typ: ${type.nameCs} (${type.familyId})`);
              if (type.id === 'window_shaped' || type.id === 'door_shaped') {
                onTabChange('shaped');
              } else if (type.id === 'roof_glazed') {
                onTabChange('roof');
              } else if (type.id === 'corner_coupling') {
                onTabChange('corner');
              }
            }}
          />
        )}
        {activeTab === 'shaped' && (
          <ShapedFrameEditor
            isDark={isDark}
            onNotifyStatus={onNotifyStatus}
            onShowIn3D={onShowShapedFrameIn3D}
          />
        )}
        {activeTab === 'roof' && (
          <RoofGlazingConfigurator isDark={isDark} onNotifyStatus={onNotifyStatus} />
        )}
        {activeTab === 'corner' && <CornerCouplingConfigurator isDark={isDark} />}
        {activeTab === 'hardware' && (
          <div className="h-full overflow-y-auto">
            <HardwareCompatibilityPanel
              isDark={isDark}
              context={hardwareContext}
              onNotifyStatus={onNotifyStatus}
            />
          </div>
        )}
        {activeTab === 'sketch' && (
          <Sketch2DEditor isDark={isDark} onFinishSketch={onFinishSketch} />
        )}
        {activeTab === 'params' && (
          <ChangeParametersPanel
            isDark={isDark}
            onApplyParameterValues={(values) => {
              onApplyUserParameters?.(values);
              const count = Object.keys(values).length;
              onNotifyStatus?.(`Aplikováno ${count} parametrů do 3D modelu, 2D náhledu a kusovníku.`);
            }}
          />
        )}
        {activeTab === 'cmd' && (
          <CommandLinePanel
            isDark={isDark}
            onExecuteCommand={(cmd, args) =>
              onExecuteCommandLine?.(cmd, args) ?? `Příkaz ${cmd} předán aplikaci.`
            }
          />
        )}
        {activeTab === 'section' && (
          <SectionMeasurePanel
            isDark={isDark}
            onSectionCutChange={onSectionCutChange}
            onDisplayStyleChange={onDisplayStyleChange}
            onLookAtSelected={onLookAtSelected}
            onToggleProjection={onToggleProjection}
            onGizmoModeChange={onGizmoModeChange}
          />
        )}
      </div>
    </aside>
  );
}
