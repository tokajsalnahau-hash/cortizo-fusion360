import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Bot,
  Box,
  Compass,
  Download,
  Eye,
  FileSpreadsheet,
  Maximize2,
  Move,
  PackageCheck,
  Palette,
  Pencil,
  Repeat,
  Ruler,
  Scissors,
  Search,
  SlidersHorizontal,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import {
  CAD_COMMANDS_REGISTRY,
  fuzzyMatchCommand,
  getToolInstructionPrompt,
  useShortcutStore,
  type CadCommandDescriptor,
} from '../stores/shortcutStore';
import { FusionIconExtrude, FusionIconMiterCut } from './FusionIcons';

export interface ShortcutCommandItem extends CadCommandDescriptor {
  readonly icon?: ReactNode;
  readonly run: () => void;
}

export interface ShortcutSearchBoxProps {
  readonly commands: readonly ShortcutCommandItem[];
}

function getIconForCommandId(id: string): ReactNode {
  switch (id) {
    case 'sketch':
    case 'sketch-rect':
    case 'sketch-circle':
    case 'sketch-dim':
      return <Pencil className="h-3.5 w-3.5 text-[#0098ff]" />;
    case 'extrude':
      return <FusionIconExtrude size={14} className="text-[#0098ff]" />;
    case 'measure':
      return <Ruler className="h-3.5 w-3.5 text-[#38bdf8]" />;
    case 'section':
      return <Scissors className="h-3.5 w-3.5 text-[#0098ff]" />;
    case 'move':
      return <Move className="h-3.5 w-3.5 text-[#0098ff]" />;
    case 'toggle-edges':
      return <Eye className="h-3.5 w-3.5 text-[#cbd5e1]" />;
    case 'home-view':
      return <Maximize2 className="h-3.5 w-3.5 text-[#0098ff]" />;
    case 'parameters':
      return <SlidersHorizontal className="h-3.5 w-3.5 text-[#0098ff]" />;
    case 'export-stl':
      return <Download className="h-3.5 w-3.5 text-[#10b981]" />;
    case 'bom':
      return <FileSpreadsheet className="h-3.5 w-3.5 text-[#cbd5e1]" />;
    case 'cnc':
      return <FusionIconMiterCut size={14} className="text-[#0098ff]" />;
    case 'color-cycling':
      return <Palette className="h-3.5 w-3.5 text-[#a78bfa]" />;
    default:
      return <Box className="h-3.5 w-3.5 text-[#0098ff]" />;
  }
}

/**
 * Autodesk Fusion 360 `S`-Key Floating Command Palette anchored to cursorPosition
 */
export function ShortcutSearchBox({ commands }: ShortcutSearchBoxProps) {
  const isOpen = useShortcutStore((s) => s.isShortcutBoxOpen);
  const cursorPosition = useShortcutStore((s) => s.cursorPosition);
  const closeShortcutBox = useShortcutStore((s) => s.closeShortcutBox);
  const recordCommand = useShortcutStore((s) => s.recordCommand);

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const filtered = useMemo(
    () => commands.filter((cmd) => fuzzyMatchCommand(query, cmd)),
    [commands, query],
  );

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setSelectedIndex(0);
    const t = window.setTimeout(() => inputRef.current?.focus(), 10);
    return () => window.clearTimeout(t);
  }, [isOpen]);

  useEffect(() => {
    if (selectedIndex >= filtered.length) {
      setSelectedIndex(Math.max(0, filtered.length - 1));
    }
  }, [filtered.length, selectedIndex]);

  useEffect(() => {
    if (!isOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        closeShortcutBox();
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    return () => window.removeEventListener('mousedown', onMouseDown);
  }, [isOpen, closeShortcutBox]);

  if (!isOpen) return null;

  const winW = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const winH = typeof window !== 'undefined' ? window.innerHeight : 800;
  const clampedX = Math.max(16, Math.min(winW - 368, cursorPosition.x - 165));
  const clampedY = Math.max(115, Math.min(winH - 360, cursorPosition.y - 18));

  const executeItem = (cmd: ShortcutCommandItem) => {
    recordCommand(cmd.id, cmd.label, cmd.shortcut);
    cmd.run();
    closeShortcutBox();
  };

  return (
    <div
      ref={containerRef}
      data-testid="fusion-shortcut-search-box"
      style={{ left: clampedX, top: clampedY }}
      className="pointer-events-auto fixed z-50 w-[352px] border border-[#0098ff] bg-[#14161c]/95 text-xs text-[#f1f5f9] shadow-2xl backdrop-blur-md select-none"
    >
      <div className="flex items-center justify-between border-b border-[#242934] bg-[#181b22] px-2.5 py-1.5">
        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#0098ff]">
          <Search className="h-3.5 w-3.5" />
          <span>Design Shortcuts [S]</span>
        </div>
        <button
          type="button"
          onClick={closeShortcutBox}
          aria-label="Zavřít Shortcut Box"
          className="cursor-pointer text-[#94a3b8] hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="p-2">
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelectedIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setSelectedIndex((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setSelectedIndex((i) =>
                filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0,
              );
            } else if (e.key === 'Enter') {
              e.preventDefault();
              const chosen = filtered[selectedIndex];
              if (chosen) executeItem(chosen);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              closeShortcutBox();
            }
          }}
          placeholder="Hledat příkaz (skica, extrude, řez, stl, measure, fx)…"
          className="w-full border border-[#2d3340] bg-[#181b22] px-2.5 py-1.5 text-xs text-[#f1f5f9] focus:border-[#0098ff] focus:outline-none"
        />
      </div>

      <div className="max-h-64 divide-y divide-[#242934] overflow-y-auto px-1 pb-1">
        {filtered.length === 0 ? (
          <div className="px-3 py-4 text-center text-[11px] text-[#64748b]">
            Žádný odpovídající CAD příkaz.
          </div>
        ) : (
          filtered.map((cmd, idx) => {
            const isSelected = idx === selectedIndex;
            return (
              <button
                key={cmd.id}
                type="button"
                onMouseEnter={() => setSelectedIndex(idx)}
                onClick={() => executeItem(cmd)}
                className={`flex w-full cursor-pointer items-center justify-between gap-2 px-2 py-1.5 text-left transition-colors ${
                  isSelected ? 'bg-[#1c2536] text-[#0098ff]' : 'text-[#cbd5e1] hover:bg-[#1c2027]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center border border-[#2d3340] bg-[#181b22]">
                    {cmd.icon ?? getIconForCommandId(cmd.id)}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-semibold">{cmd.label}</div>
                    <div className="truncate text-[9.5px] text-[#64748b]">
                      {cmd.category} · {cmd.description}
                    </div>
                  </div>
                </div>
                {cmd.shortcut && (
                  <span className="shrink-0 border border-[#2d3340] bg-[#181b22] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#94a3b8]">
                    {cmd.shortcut}
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

export interface RadialMarkingMenuProps {
  readonly onRepeatLast: () => void;
  readonly onSectionAnalysis: () => void;
  readonly onExtrude: () => void;
  readonly onExportStl: () => void;
  readonly onMeasure: () => void;
  readonly onToggleEdges: () => void;
  readonly onCreateSketch: () => void;
  readonly onOpenParameters: () => void;
  readonly onMiter45: () => void;
  readonly onOpenBom: () => void;
  readonly onOpenMrp: () => void;
  readonly onOpenHardware: () => void;
  readonly onOpenAiAssistant: () => void;
  readonly selectedPartId: string | null;
}

/**
 * Fusion 360 8-Way Radial Pie Marking Menu around right-click cursor
 */
export function RadialMarkingMenu({
  onRepeatLast,
  onSectionAnalysis,
  onExtrude,
  onExportStl,
  onMeasure,
  onToggleEdges,
  onCreateSketch,
  onOpenParameters,
  onMiter45,
  onOpenBom,
  onOpenMrp,
  onOpenHardware,
  onOpenAiAssistant,
  selectedPartId,
}: RadialMarkingMenuProps) {
  const markingMenuState = useShortcutStore((s) => s.markingMenuState);
  const lastExecutedCommand = useShortcutStore((s) => s.lastExecutedCommand);
  const closeMarkingMenu = useShortcutStore((s) => s.closeMarkingMenu);
  const recordCommand = useShortcutStore((s) => s.recordCommand);

  const menuRef = useRef<HTMLDivElement | null>(null);
  const [hoveredSector, setHoveredSector] = useState<number | null>(null);

  useEffect(() => {
    if (!markingMenuState.isOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (e.button === 2) return;
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        closeMarkingMenu();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMarkingMenu();
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [markingMenuState.isOpen, closeMarkingMenu]);

  if (!markingMenuState.isOpen) return null;

  const winW = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const winH = typeof window !== 'undefined' ? window.innerHeight : 800;
  const clampedX = Math.max(150, Math.min(winW - 150, markingMenuState.x));
  const clampedY = Math.max(150, Math.min(winH - 280, markingMenuState.y));

  const lastMeta = lastExecutedCommand
    ? CAD_COMMANDS_REGISTRY.find((c) => c.id === lastExecutedCommand)
    : null;

  // Exact 8 clockwise sectors from North (Top):
  // N (0), NE (1), E (2), SE (3), S (4), SW (5), W (6), NW (7)
  const sectors: ReadonlyArray<{
    readonly id: string;
    readonly label: string;
    readonly shortcut?: string;
    readonly icon: ReactNode;
    readonly run: () => void;
  }> = [
    {
      id: 'repeat-last',
      label: lastMeta ? `Opakovat: ${lastMeta.label.split('(')[0]!.trim()}` : 'Repeat Last',
      icon: <Repeat className="h-3.5 w-3.5" />,
      run: onRepeatLast,
    },
    {
      id: 'section',
      label: 'Řez (Section)',
      icon: <Scissors className="h-3.5 w-3.5" />,
      run: onSectionAnalysis,
    },
    {
      id: 'extrude',
      label: 'Extrude',
      shortcut: 'E',
      icon: <FusionIconExtrude size={14} />,
      run: onExtrude,
    },
    {
      id: 'export-stl',
      label: 'Export STL',
      icon: <Download className="h-3.5 w-3.5" />,
      run: onExportStl,
    },
    {
      id: 'measure',
      label: 'Measure',
      shortcut: 'I',
      icon: <Ruler className="h-3.5 w-3.5" />,
      run: onMeasure,
    },
    {
      id: 'toggle-edges',
      label: 'B-Rep Hrany',
      icon: <Eye className="h-3.5 w-3.5" />,
      run: onToggleEdges,
    },
    {
      id: 'sketch',
      label: 'Skica 2D',
      shortcut: 'L',
      icon: <Pencil className="h-3.5 w-3.5" />,
      run: onCreateSketch,
    },
    {
      id: 'parameters',
      label: 'Parametry fx',
      icon: <SlidersHorizontal className="h-3.5 w-3.5" />,
      run: onOpenParameters,
    },
  ];

  const radiusPx = 96;

  return (
    <div
      ref={menuRef}
      data-testid="fusion360-marking-menu"
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      className="pointer-events-auto fixed z-50 select-none font-sans"
      style={{ left: clampedX, top: clampedY }}
    >
      {/* 8-směrové radiální pie menu */}
      <div className="relative -translate-x-1/2 -translate-y-1/2 h-[236px] w-[236px]">
        <svg
          viewBox="-118 -118 236 236"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <circle
            cx="0"
            cy="0"
            r="112"
            fill="rgba(20, 22, 28, 0.90)"
            stroke="#2d3340"
            strokeWidth="1.5"
          />
          {sectors.map((_, idx) => {
            const angleDeg = -90 + idx * 45;
            const startRad = ((angleDeg - 22.5) * Math.PI) / 180;
            const endRad = ((angleDeg + 22.5) * Math.PI) / 180;
            const rIn = 24;
            const rOut = 111;
            const x1 = Math.cos(startRad) * rIn;
            const y1 = Math.sin(startRad) * rIn;
            const x2 = Math.cos(startRad) * rOut;
            const y2 = Math.sin(startRad) * rOut;
            const x3 = Math.cos(endRad) * rOut;
            const y3 = Math.sin(endRad) * rOut;
            const x4 = Math.cos(endRad) * rIn;
            const y4 = Math.sin(endRad) * rIn;
            const d = `M ${x1} ${y1} L ${x2} ${y2} A ${rOut} ${rOut} 0 0 1 ${x3} ${y3} L ${x4} ${y4} A ${rIn} ${rIn} 0 0 0 ${x1} ${y1} Z`;
            return (
              <path
                key={idx}
                d={d}
                fill={hoveredSector === idx ? 'rgba(0, 152, 255, 0.28)' : 'transparent'}
                stroke="#242934"
                strokeWidth="1"
              />
            );
          })}
        </svg>

        <button
          type="button"
          onClick={closeMarkingMenu}
          title="Zavřít Marking Menu (ESC)"
          className="absolute left-1/2 top-1/2 z-10 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#3b4354] bg-[#181b22] text-[10px] font-bold text-[#94a3b8] shadow hover:border-[#0098ff] hover:bg-[#0098ff] hover:text-white"
        >
          ESC
        </button>

        {sectors.map((sec, idx) => {
          const angleRad = ((-90 + idx * 45) * Math.PI) / 180;
          const x = 118 + Math.cos(angleRad) * radiusPx;
          const y = 118 + Math.sin(angleRad) * radiusPx;
          return (
            <button
              key={sec.id}
              type="button"
              onMouseEnter={() => setHoveredSector(idx)}
              onMouseLeave={() => setHoveredSector(null)}
              onClick={() => {
                if (sec.id !== 'repeat-last') {
                  recordCommand(sec.id, sec.label, sec.shortcut);
                }
                sec.run();
                closeMarkingMenu();
              }}
              style={{ left: x, top: y }}
              className="group absolute z-10 flex max-w-[120px] -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center gap-1 border border-[#2d3340] bg-[#1c2027]/95 px-2 py-1 text-[9.5px] font-semibold text-[#e2e8f0] shadow-lg transition-colors hover:border-[#0098ff] hover:bg-[#0098ff] hover:text-white"
            >
              <span className="shrink-0 text-[#0098ff] group-hover:text-white">{sec.icon}</span>
              <span className="truncate">{sec.label}</span>
              {sec.shortcut && (
                <span className="shrink-0 font-mono text-[8.5px] text-[#94a3b8] group-hover:text-white/90">
                  [{sec.shortcut}]
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Doplňkový kontextový blok Cortizo */}
      <div className="-translate-x-1/2 -mt-4 w-60 border border-[#2d3340] bg-[#181b22]/96 p-1 text-[10.5px] shadow-2xl backdrop-blur-md">
        {selectedPartId && (
          <div className="border-b border-[#2d3340] px-2 py-1 text-[10px] text-[#94a3b8]">
            Díl: <span className="font-mono text-[#0098ff]">{selectedPartId}</span>
          </div>
        )}
        <button
          type="button"
          onClick={() => {
            onOpenMrp();
            closeMarkingMenu();
          }}
          className="flex w-full cursor-pointer items-center gap-2 px-2 py-1 text-left font-bold text-[#0098ff] hover:bg-[#0098ff] hover:text-white"
        >
          <PackageCheck className="h-3.5 w-3.5" />
          <span>1-Click Výrobní balíček (MRP)</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onMiter45();
            closeMarkingMenu();
          }}
          className="flex w-full cursor-pointer items-center gap-2 px-2 py-1 text-left text-[#cbd5e1] hover:bg-[#20242d] hover:text-[#0098ff]"
        >
          <FusionIconMiterCut size={13} />
          <span>Pily 45° / G-kód CNC</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onOpenBom();
            closeMarkingMenu();
          }}
          className="flex w-full cursor-pointer items-center gap-2 px-2 py-1 text-left text-[#cbd5e1] hover:bg-[#20242d] hover:text-[#0098ff]"
        >
          <FileSpreadsheet className="h-3.5 w-3.5" />
          <span>Kusovník BOM &amp; Složení IZOS</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onOpenHardware();
            closeMarkingMenu();
          }}
          className="flex w-full cursor-pointer items-center gap-2 px-2 py-1 text-left text-[#cbd5e1] hover:bg-[#20242d] hover:text-[#0098ff]"
        >
          <Wrench className="h-3.5 w-3.5" />
          <span>Kování Cortizo 301052</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onOpenAiAssistant();
            closeMarkingMenu();
          }}
          className="flex w-full cursor-pointer items-center gap-2 px-2 py-1 text-left font-semibold text-[#ff7f00] hover:bg-[#ff7f00] hover:text-white"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Engineering Copilot (AI)</span>
        </button>
      </div>
    </div>
  );
}

export interface CadTooltipProps {
  readonly commandId?: string;
  readonly title?: string;
  readonly shortcut?: string;
  readonly description?: string;
  readonly stepByStep?: readonly string[];
  readonly proTip?: string;
  readonly children: ReactNode;
}

/**
 * Rich Interactive Fusion 360 Tooltip Wrapper (350ms hover popover card)
 */
export function CadTooltip({
  commandId,
  title,
  shortcut,
  description,
  stepByStep,
  proTip,
  children,
}: CadTooltipProps) {
  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 116, left: 16 });
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const setHoverPrompt = useShortcutStore((s) => s.setHoverPrompt);

  const registryEntry = commandId
    ? CAD_COMMANDS_REGISTRY.find((c) => c.id === commandId)
    : undefined;

  const resolvedTitle = title ?? registryEntry?.label ?? '';
  const resolvedShortcut = shortcut ?? registryEntry?.shortcut;
  const resolvedDesc = description ?? registryEntry?.description ?? '';
  const resolvedSteps = stepByStep ?? registryEntry?.stepByStep ?? [];
  const resolvedTip = proTip ?? registryEntry?.proTip;

  const handleEnter = () => {
    if (resolvedTitle) {
      setHoverPrompt(
        resolvedShortcut
          ? `${resolvedTitle} [${resolvedShortcut}]: ${resolvedDesc}`
          : `${resolvedTitle}: ${resolvedDesc}`,
      );
    }
    const rect = wrapperRef.current?.getBoundingClientRect();
    if (rect) {
      const popoverW = 288;
      const clampedLeft = Math.max(
        8,
        Math.min(window.innerWidth - popoverW - 8, rect.left),
      );
      const estimatedBottom = rect.bottom + 200;
      const top =
        estimatedBottom > window.innerHeight - 12 && rect.top > 180
          ? Math.max(8, rect.top - 180)
          : rect.bottom + 6;
      setCoords({ top, left: clampedLeft });
    }
    timerRef.current = window.setTimeout(() => setVisible(true), 350);
  };

  const handleLeave = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setVisible(false);
    setHoverPrompt(null);
  };

  return (
    <div
      ref={wrapperRef}
      className="relative inline-flex"
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
    >
      {children}
      {visible && resolvedTitle && (
        <div
          role="tooltip"
          style={{ top: coords.top, left: coords.left }}
          className="pointer-events-none fixed z-50 w-72 border border-[#0098ff]/75 bg-[#14161c]/98 p-3 text-left text-[11px] text-[#cbd5e1] shadow-2xl backdrop-blur-md"
        >
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="font-bold text-[#f1f5f9]">{resolvedTitle}</span>
            {resolvedShortcut && (
              <span className="border border-[#0098ff]/50 bg-[#1c2536] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#0098ff]">
                {resolvedShortcut}
              </span>
            )}
          </div>
          {resolvedDesc && <p className="text-[10.5px] leading-snug text-[#94a3b8]">{resolvedDesc}</p>}
          {resolvedSteps.length > 0 && (
            <ul className="mt-2 space-y-0.5 border-t border-[#242934] pt-1.5 text-[10px] text-[#cbd5e1]">
              {resolvedSteps.slice(0, 3).map((step, i) => (
                <li key={i} className="flex gap-1.5">
                  <span className="font-mono text-[#0098ff]">{i + 1}.</span>
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          )}
          {resolvedTip && (
            <div className="mt-2 border-t border-[#242934] pt-1.5 text-[10px] text-amber-300">
              Pro-Tip: {resolvedTip}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export interface GuidedStatusBarProps {
  readonly cursorCoords: readonly [number, number, number];
  readonly statusMessage: string | null;
}

/**
 * Live Guided Bottom Prompt Bar above the timeline
 */
export function GuidedStatusBar({ cursorCoords, statusMessage }: GuidedStatusBarProps) {
  const activeTool = useShortcutStore((s) => s.activeTool);
  const measureStep = useShortcutStore((s) => s.measureStep);
  const hoverPrompt = useShortcutStore((s) => s.hoverPrompt);
  const lastExecutedCommand = useShortcutStore((s) => s.lastExecutedCommand);

  const lastMeta = lastExecutedCommand
    ? CAD_COMMANDS_REGISTRY.find((c) => c.id === lastExecutedCommand)
    : null;
  const toolPrompt = getToolInstructionPrompt(activeTool, measureStep);
  const displayedPrompt =
    hoverPrompt ??
    (activeTool !== 'select' ? toolPrompt : statusMessage ?? toolPrompt);

  return (
    <div
      data-testid="guided-status-bar"
      className="pointer-events-auto absolute bottom-11 left-[260px] z-20 flex max-w-[calc(100vw-570px)] items-center gap-2.5 border border-[#2d3340] bg-[#181b22]/94 px-2.5 py-1 text-[10px] font-mono tabular-nums text-[#94a3b8] shadow-lg backdrop-blur"
    >
      <span className="inline-flex items-center gap-1 border border-[#0098ff]/50 bg-[#1c2536] px-1.5 py-0.5 font-sans text-[9.5px] font-bold uppercase text-[#0098ff]">
        <Compass className="h-3 w-3" />
        {activeTool}
      </span>
      <span className="whitespace-nowrap">
        X: {cursorCoords[0]} · Y: {cursorCoords[1]} · Z: {cursorCoords[2]} mm
      </span>
      <span className="text-[#3c4456]">|</span>
      <span
        className="truncate font-sans text-[10.5px] font-medium text-[#e2e8f0]"
        title={displayedPrompt}
      >
        {displayedPrompt}
      </span>
      {lastMeta && (
        <>
          <span className="hidden xl:inline text-[#3c4456]">|</span>
          <span className="hidden xl:inline whitespace-nowrap text-[9.5px] text-[#64748b]">
            Poslední: <strong className="text-[#94a3b8]">{lastMeta.label}</strong>
          </span>
        </>
      )}
    </div>
  );
}

export { Bot };
