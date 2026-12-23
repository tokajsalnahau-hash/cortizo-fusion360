import { useEffect, useRef } from 'react';
import {
  Maximize2,
  Undo2,
  FileText,
  Sliders,
  Wrench,
  PackageCheck,
  Sparkles,
} from 'lucide-react';
import { FusionIconExtrude, FusionIconMiterCut } from './FusionIcons';

export interface FusionMarkingMenuProps {
  readonly position: { readonly x: number; readonly y: number } | null;
  readonly onClose: () => void;
  readonly onExtrude: () => void;
  readonly onMiter45: () => void;
  readonly onFitView: () => void;
  readonly onUndo: () => void;
  readonly onOpenBom: () => void;
  readonly onOpenMrp: () => void;
  readonly onOpenHardware: () => void;
  readonly onOpenAiAssistant: () => void;
  readonly onOpenConfig: () => void;
  readonly selectedPartId: string | null;
}

/**
 * Autodesk Fusion 360 Radial Marking Menu
 * Zobrazí se po kliknutí pravým tlačítkem na 3D viewportu s přesným kruhovým / směrovým rozložením.
 */
export function FusionMarkingMenu({
  position,
  onClose,
  onExtrude,
  onMiter45,
  onFitView,
  onUndo,
  onOpenBom,
  onOpenMrp,
  onOpenHardware,
  onOpenAiAssistant,
  onOpenConfig,
  selectedPartId,
}: FusionMarkingMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);

  // Zavření při levém kliknutí mimo nebo stisku ESC (pravé tlačítko menu přemístí)
  useEffect(() => {
    if (!position) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (e.button === 2) return;
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [position, onClose]);

  if (!position) return null;

  // Omezení, aby menu nepřeteklo okraj obrazovky
  const clampedX = Math.max(130, Math.min(window.innerWidth - 130, position.x));
  const clampedY = Math.max(130, Math.min(window.innerHeight - 280, position.y));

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
      {/* 1. Kruhové / Směrové navigační prvky Fusion 360 */}
      <div className="relative -translate-x-1/2 -translate-y-1/2 h-44 w-44">
        {/* Pozadí kruhu s křížem */}
        <div className="absolute inset-0 rounded-full border border-[#2d3340] bg-[#14161c]/90 shadow-2xl backdrop-blur-md">
          <div className="absolute left-1/2 top-2 bottom-2 w-px -translate-x-1/2 bg-[#2d3340]/60" />
          <div className="absolute top-1/2 left-2 right-2 h-px -translate-y-1/2 bg-[#2d3340]/60" />
        </div>

        {/* Středový uzel */}
        <div
          onClick={onClose}
          title="Střed (Zavřít menu)"
          className="group absolute left-1/2 top-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center border border-[#2d3340] bg-[#181b22] text-[10px] font-bold text-[#94a3b8] hover:border-[#0098ff] hover:bg-[#0098ff] hover:text-white"
        >
          ESC
        </div>

        {/* SEVER (North): Extrude / Konfigurátor */}
        <button
          type="button"
          onClick={() => {
            onExtrude();
            onClose();
          }}
          className="group absolute left-1/2 top-1 -translate-x-1/2 flex flex-col items-center border border-[#2d3340] bg-[#1c2027] px-2 py-1 text-[10px] font-semibold text-[#cbd5e1] hover:border-[#0098ff] hover:bg-[#0098ff] hover:text-white shadow-md cursor-pointer"
        >
          <FusionIconExtrude size={14} className="text-[#0098ff] group-hover:text-white" />
          <span>Extrude</span>
        </button>

        {/* VÝCHOD (East): Pokos 45° */}
        <button
          type="button"
          onClick={() => {
            onMiter45();
            onClose();
          }}
          className="group absolute right-1 top-1/2 -translate-y-1/2 flex flex-col items-center border border-[#2d3340] bg-[#1c2027] px-2 py-1 text-[10px] font-semibold text-[#cbd5e1] hover:border-[#0098ff] hover:bg-[#0098ff] hover:text-white shadow-md cursor-pointer"
        >
          <FusionIconMiterCut size={14} className="text-[#0098ff] group-hover:text-white" />
          <span>Pokos 45°</span>
        </button>

        {/* JIH (South): Fit View (F) */}
        <button
          type="button"
          onClick={() => {
            onFitView();
            onClose();
          }}
          className="group absolute left-1/2 bottom-1 -translate-x-1/2 flex flex-col items-center border border-[#2d3340] bg-[#1c2027] px-2 py-1 text-[10px] font-semibold text-[#cbd5e1] hover:border-[#0098ff] hover:bg-[#0098ff] hover:text-white shadow-md cursor-pointer"
        >
          <Maximize2 size={13} className="text-[#0098ff] group-hover:text-white" />
          <span>Fit View (F)</span>
        </button>

        {/* ZÁPAD (West): Zpět (Undo) */}
        <button
          type="button"
          onClick={() => {
            onUndo();
            onClose();
          }}
          className="group absolute left-1 top-1/2 -translate-y-1/2 flex flex-col items-center border border-[#2d3340] bg-[#1c2027] px-2 py-1 text-[10px] font-semibold text-[#cbd5e1] hover:border-[#0098ff] hover:bg-[#0098ff] hover:text-white shadow-md cursor-pointer"
        >
          <Undo2 size={13} className="text-[#0098ff] group-hover:text-white" />
          <span>Zpět</span>
        </button>
      </div>

      {/* 2. Vertikální kontextový seznam pod kruhem */}
      <div className="-translate-x-1/2 mt-1 w-56 border border-[#2d3340] bg-[#181b22]/98 p-1 text-[11px] shadow-2xl backdrop-blur-md">
        {selectedPartId && (
          <div className="border-b border-[#2d3340] px-2 py-1 text-[10px] text-[#94a3b8]">
            Prvek: <span className="font-mono text-[#0098ff]">{selectedPartId}</span>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            onOpenMrp();
            onClose();
          }}
          className="flex w-full cursor-pointer items-center gap-2 px-2 py-1.5 text-left font-bold text-[#0098ff] hover:bg-[#0098ff] hover:text-white"
        >
          <PackageCheck size={13} />
          <span>1-Click Výrobní balíček (MRP)</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenAiAssistant();
            onClose();
          }}
          className="flex w-full cursor-pointer items-center gap-2 px-2 py-1.5 text-left font-semibold text-[#ff7f00] hover:bg-[#ff7f00] hover:text-white"
        >
          <Sparkles size={13} />
          <span>Cortizo AI Copilot (Kognitivní)</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenHardware();
            onClose();
          }}
          className="flex w-full cursor-pointer items-center gap-2 px-2 py-1.5 text-left text-[#cbd5e1] hover:bg-[#20242d] hover:text-[#0098ff]"
        >
          <Wrench size={13} />
          <span>Frézování kování (Cortizo 301052)</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenBom();
            onClose();
          }}
          className="flex w-full cursor-pointer items-center gap-2 px-2 py-1.5 text-left text-[#cbd5e1] hover:bg-[#20242d] hover:text-[#0098ff]"
        >
          <FileText size={13} />
          <span>Kusovník &amp; BOM s odečtem EPDM</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenConfig();
            onClose();
          }}
          className="flex w-full cursor-pointer items-center gap-2 px-2 py-1.5 text-left text-[#cbd5e1] hover:bg-[#20242d] hover:text-[#0098ff]"
        >
          <Sliders size={13} />
          <span>Parametry zimní zahrady</span>
        </button>

        <div className="my-1 border-t border-[#2d3340]" />

        <div className="flex items-center justify-between px-2 py-1 text-[10px] text-[#64748b]">
          <span>G-kód prořez: 4.0 mm</span>
          <span className="text-[#10b981] font-mono">Pressta Eisele</span>
        </div>
      </div>
    </div>
  );
}
