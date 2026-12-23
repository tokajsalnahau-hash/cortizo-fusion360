import { useEffect, useRef } from 'react';
import {
  Eye,
  Layers,
  Palette,
  Ruler,
  Scissors,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { WinterGardenParams } from '../../render/FusionSceneManager';
import type { IzosGlassId } from '../../render/izoGlassCatalog';

export type RaycastContextTargetType =
  | 'izo-glass-wall'
  | 'izo-glass-roof'
  | 'cortizo-profile'
  | 'house-wall'
  | 'empty-space';

export interface ContextActionMenuState {
  readonly isOpen: boolean;
  readonly x: number;
  readonly y: number;
  readonly targetType: RaycastContextTargetType;
  readonly partId: string | null;
}

export interface ContextActionMenuProps {
  readonly state: ContextActionMenuState;
  readonly currentFinish: WinterGardenParams['finish'];
  readonly currentWallGlass: IzosGlassId;
  readonly currentRoofGlass: IzosGlassId;
  readonly showJointDetail: boolean;
  readonly onClose: () => void;
  readonly onChangeWallGlass: (id: IzosGlassId) => void;
  readonly onChangeRoofGlass: (id: IzosGlassId) => void;
  readonly onChangeFinish: (finish: WinterGardenParams['finish']) => void;
  readonly onToggleJointDetail: () => void;
  readonly onOpenNormsModal: () => void;
  readonly onStartMeasure: () => void;
  readonly onToggleSection: () => void;
  readonly onIsolateTarget: (target: string) => void;
}

const QUICK_IZOS_OPTIONS: ReadonlyArray<{ readonly id: IzosGlassId; readonly label: string; readonly swatch: string }> = [
  { id: 'izos-energy-plus', label: 'Energy+ (Ug 0.5)', swatch: '#cbe5ec' },
  { id: 'izos-clearvision', label: 'Clearvision (Extra čiré)', swatch: '#eef8fc' },
  { id: 'izos-shadow-stopsol-bronze', label: 'Stopsol Bronze', swatch: '#8b6f5c' },
  { id: 'izos-protect-vsg', label: 'Protect VSG (Bezpeč.)', swatch: '#c5dde6' },
  { id: 'izos-design-matelux', label: 'Matelux (Mléčné)', swatch: '#e5ecee' },
];

const QUICK_RAL_OPTIONS: ReadonlyArray<{
  readonly id: WinterGardenParams['finish'];
  readonly label: string;
  readonly swatch: string;
}> = [
  { id: 'ral-7016', label: 'RAL 7016 Antracit', swatch: '#383e42' },
  { id: 'anodized', label: 'Elox E6/EV1', swatch: '#c5ccd4' },
  { id: 'ral-9016', label: 'RAL 9016 Bílá', swatch: '#f3f4f6' },
  { id: 'woodgrain', label: 'Decoroc Dub', swatch: '#8d5324' },
];

/**
 * Kontextové pravé tlačítko (Object-Aware Right-Click Menu) v 3D scéně.
 * Pro prázdné místo se používá radiální 8-směrové Marking Menu.
 */
export function ContextActionMenu({
  state,
  currentFinish,
  currentWallGlass,
  currentRoofGlass,
  showJointDetail,
  onClose,
  onChangeWallGlass,
  onChangeRoofGlass,
  onChangeFinish,
  onToggleJointDetail,
  onOpenNormsModal,
  onStartMeasure,
  onToggleSection,
  onIsolateTarget,
}: ContextActionMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!state.isOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (e.button === 2) return;
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [state.isOpen, onClose]);

  if (!state.isOpen || state.targetType === 'empty-space') return null;

  const winW = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const winH = typeof window !== 'undefined' ? window.innerHeight : 800;
  const left = Math.max(12, Math.min(winW - 270, state.x));
  const top = Math.max(12, Math.min(winH - 360, state.y));

  const isGlass = state.targetType === 'izo-glass-wall' || state.targetType === 'izo-glass-roof';
  const isRoofGlass = state.targetType === 'izo-glass-roof';
  const isProfile = state.targetType === 'cortizo-profile';
  const isHouse = state.targetType === 'house-wall';

  const headerTitle = isRoofGlass
    ? 'Střešní sklo IZOS'
    : isGlass
      ? 'Stěnové sklo IZOS'
      : isProfile
        ? 'Hliníkový profil Cortizo'
        : 'Fasáda domu & spára';

  return (
    <div
      ref={menuRef}
      data-testid="object-context-menu"
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      style={{ left, top }}
      className="pointer-events-auto fixed z-50 w-64 border border-[#0098ff]/60 bg-[#14161c]/98 p-1.5 text-[11px] text-[#e2e8f0] shadow-2xl backdrop-blur-md select-none"
    >
      <div className="mb-1 flex items-center justify-between border-b border-[#2d3340] px-2 py-1">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 font-bold text-[#0098ff]">
            <Sparkles className="h-3 w-3 shrink-0" />
            <span className="truncate">{headerTitle}</span>
          </div>
          {state.partId && (
            <div className="truncate font-mono text-[9.5px] text-[#94a3b8]">{state.partId}</div>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer p-0.5 text-[#64748b] hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Inline IZOS Glass Switcher */}
      {isGlass && (
        <div className="mb-1 border-b border-[#2d3340] pb-1.5">
          <div className="px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-[#94a3b8]">
            Přepnout zasklení IZOS
          </div>
          {QUICK_IZOS_OPTIONS.map((opt) => {
            const active = (isRoofGlass ? currentRoofGlass : currentWallGlass) === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  if (isRoofGlass) onChangeRoofGlass(opt.id);
                  else onChangeWallGlass(opt.id);
                  onClose();
                }}
                className={`flex w-full cursor-pointer items-center justify-between px-2 py-1 text-left transition-colors ${
                  active
                    ? 'bg-[#1c2536] font-bold text-[#0098ff]'
                    : 'text-[#cbd5e1] hover:bg-[#202530] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span
                    className="h-3 w-3 border border-white/30"
                    style={{ backgroundColor: opt.swatch }}
                  />
                  <span>{opt.label}</span>
                </span>
                {active && <span className="font-mono text-[10px]">✓</span>}
              </button>
            );
          })}
        </div>
      )}

      {/* Inline Cortizo RAL/Elox Switcher */}
      {isProfile && (
        <div className="mb-1 border-b border-[#2d3340] pb-1.5">
          <div className="flex items-center gap-1 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-[#94a3b8]">
            <Palette className="h-3 w-3" />
            <span>Povrchová úprava Cortizo</span>
          </div>
          {QUICK_RAL_OPTIONS.map((ral) => {
            const active = currentFinish === ral.id;
            return (
              <button
                key={ral.id}
                type="button"
                onClick={() => {
                  onChangeFinish(ral.id);
                  onClose();
                }}
                className={`flex w-full cursor-pointer items-center justify-between px-2 py-1 text-left transition-colors ${
                  active
                    ? 'bg-[#1c2536] font-bold text-[#0098ff]'
                    : 'text-[#cbd5e1] hover:bg-[#202530] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span
                    className="h-3 w-3 border border-white/30"
                    style={{ backgroundColor: ral.swatch }}
                  />
                  <span>{ral.label}</span>
                </span>
                {active && <span className="font-mono text-[10px]">✓</span>}
              </button>
            );
          })}
        </div>
      )}

      {/* Kontextové akce */}
      <div className="space-y-0.5">
        {(isProfile || isHouse) && (
          <button
            type="button"
            onClick={() => {
              onToggleJointDetail();
              onClose();
            }}
            className="flex w-full cursor-pointer items-center justify-between px-2 py-1 text-left text-[#cbd5e1] hover:bg-[#202530] hover:text-[#0098ff]"
          >
            <span className="flex items-center gap-2">
              <Layers className="h-3.5 w-3.5 text-[#D99B26]" />
              <span>Detail spáry ČSN 74 6077</span>
            </span>
            <span className="font-mono text-[9.5px] text-[#94a3b8]">
              {showJointDetail ? 'ZAP' : 'VYP'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            onOpenNormsModal();
            onClose();
          }}
          className="flex w-full cursor-pointer items-center gap-2 px-2 py-1 text-left text-[#cbd5e1] hover:bg-[#202530] hover:text-[#10b981]"
        >
          <ShieldCheck className="h-3.5 w-3.5 text-[#10b981]" />
          <span>{isGlass ? 'Ověřit normu ČSN 74 3305' : 'Normy ČSN & Montáž'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onStartMeasure();
            onClose();
          }}
          className="flex w-full cursor-pointer items-center justify-between px-2 py-1 text-left text-[#cbd5e1] hover:bg-[#202530] hover:text-[#38bdf8]"
        >
          <span className="flex items-center gap-2">
            <Ruler className="h-3.5 w-3.5 text-[#38bdf8]" />
            <span>Měřit vzdálenost</span>
          </span>
          <span className="font-mono text-[9.5px] text-[#94a3b8]">[I]</span>
        </button>

        {(isProfile || isHouse) && (
          <button
            type="button"
            onClick={() => {
              onToggleSection();
              onClose();
            }}
            className="flex w-full cursor-pointer items-center justify-between px-2 py-1 text-left text-[#cbd5e1] hover:bg-[#202530] hover:text-[#0098ff]"
          >
            <span className="flex items-center gap-2">
              <Scissors className="h-3.5 w-3.5 text-[#0098ff]" />
              <span>Řez sestavou (Section)</span>
            </span>
            <span className="font-mono text-[9.5px] text-[#94a3b8]">[X]</span>
          </button>
        )}

        {(isGlass || isProfile) && (
          <button
            type="button"
            onClick={() => {
              onIsolateTarget(
                isGlass ? 'category:glass' : state.partId || 'category:frame',
              );
              onClose();
            }}
            className="flex w-full cursor-pointer items-center gap-2 border-t border-[#2d3340] px-2 pt-1.5 pb-1 text-left font-semibold text-[#fbbf24] hover:bg-[#241c10]"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{isGlass ? 'Izolovat pouze skla' : 'Izolovat tento profil'}</span>
          </button>
        )}
      </div>
    </div>
  );
}
