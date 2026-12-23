import { useState } from 'react';
import {
  Box,
  CircleDot,
  Eye,
  EyeOff,
  FastForward,
  Layers,
  Move3d,
  PenTool,
  Play,
  RotateCcw,
  Scissors,
  SkipBack,
  SkipForward,
  Square,
  Terminal,
  Trash2,
  Wrench,
} from 'lucide-react';
import type { FeatureTimelineItem } from '../featureTimelineStore';

export interface TimelineFeature {
  readonly id: string;
  readonly name: string;
  readonly kind: 'sketch' | 'extrude' | 'cut' | 'roof' | 'door' | 'hardware' | 'gasket' | 'glass';
  readonly step: number;
}

export interface TimelineBarProps {
  readonly activeStep: number;
  readonly onStepChange: (step: number) => void;
  readonly onExecuteCommand?: (cmd: string) => void;
  readonly csgFeatures?: readonly FeatureTimelineItem[];
  readonly onToggleSuppressCsg?: (id: string) => void;
  readonly onDeleteCsg?: (id: string) => void;
}

export function TimelineBar({
  activeStep,
  onStepChange,
  onExecuteCommand,
  csgFeatures = [],
  onToggleSuppressCsg,
  onDeleteCsg,
}: TimelineBarProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [cmdText, setCmdText] = useState('');

  const features: readonly TimelineFeature[] = [
    { id: 'f_1', name: '1. Půdorysná skica', kind: 'sketch', step: 1 },
    { id: 'f_2', name: '2. Sloupky COR 70', kind: 'extrude', step: 2 },
    { id: 'f_3', name: '3. Pozednice & Hřeben', kind: 'roof', step: 3 },
    { id: 'f_4', name: '4. Krokve 50×120', kind: 'roof', step: 4 },
    { id: 'f_5', name: '5. Posuv COR 4200', kind: 'cut', step: 5 },
    { id: 'f_6', name: '6. Dveře Millennium+', kind: 'door', step: 6 },
    { id: 'f_7', name: '7. Kování 301052', kind: 'hardware', step: 7 },
    { id: 'f_8', name: '8. Rohovníky & Odtok', kind: 'hardware', step: 8 },
    { id: 'f_9', name: '9. EPDM těsnění', kind: 'gasket', step: 9 },
    { id: 'f_10', name: '10. Trojsklo VSG/ESG', kind: 'glass', step: 10 },
  ];

  const totalSteps = features.length;

  const handleStepPrev = () => {
    onStepChange(Math.max(1, activeStep - 1));
  };

  const handleStepNext = () => {
    onStepChange(Math.min(totalSteps, activeStep + 1));
  };

  const handlePlay = () => {
    setIsPlaying(true);
    let s = 1;
    const timer = setInterval(() => {
      onStepChange(s);
      s++;
      if (s > totalSteps) {
        clearInterval(timer);
        setIsPlaying(false);
      }
    }, 500);
  };

  const handleCmdSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cmdText.trim()) return;
    onExecuteCommand?.(cmdText.trim().toUpperCase());
    setCmdText('');
  };

  const getIcon = (kind: TimelineFeature['kind'], isCurrent: boolean) => {
    const cls = `h-3 w-3 shrink-0 ${isCurrent ? 'text-[#0098ff]' : 'text-[#94a3b8]'}`;
    switch (kind) {
      case 'sketch':
        return <PenTool className={cls} />;
      case 'extrude':
        return <Move3d className={cls} />;
      case 'cut':
        return <Scissors className={cls} />;
      case 'roof':
        return <Layers className={cls} />;
      case 'door':
        return <Square className={cls} />;
      case 'hardware':
        return <Wrench className={cls} />;
      case 'gasket':
        return <CircleDot className={cls} />;
      case 'glass':
        return <Box className={cls} />;
    }
  };

  return (
    <div
      data-testid="timeline-bar"
      className="pointer-events-auto absolute bottom-0 left-0 right-0 z-30 flex h-9 items-center justify-between border-t border-[#2d3340] bg-[#14161c]/95 px-2 text-xs text-[#cbd5e1] shadow-2xl select-none backdrop-blur-sm"
    >
      {/* 1. Playback ovládání */}
      <div className="flex items-center gap-1 border-r border-[#2d3340] pr-2 shrink-0">
        <button
          type="button"
          title="Zpět na začátek (Home)"
          onClick={() => onStepChange(1)}
          className="flex h-6 w-6 cursor-pointer items-center justify-center text-[#94a3b8] hover:bg-[#202530] hover:text-[#0098ff]"
        >
          <SkipBack className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          title="Krok zpět"
          onClick={handleStepPrev}
          disabled={activeStep <= 1}
          className="flex h-6 w-6 cursor-pointer items-center justify-center text-[#94a3b8] hover:bg-[#202530] hover:text-[#0098ff] disabled:opacity-25"
        >
          <RotateCcw className="h-3 w-3" />
        </button>

        <button
          type="button"
          title="Přehrát historii konstrukce"
          onClick={handlePlay}
          disabled={isPlaying}
          className="flex h-6 w-6 cursor-pointer items-center justify-center border border-[#0098ff]/40 bg-[#1c2330] text-[#0098ff] hover:bg-[#0098ff] hover:text-white"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
        </button>

        <button
          type="button"
          title="Krok vpřed"
          onClick={handleStepNext}
          disabled={activeStep >= totalSteps}
          className="flex h-6 w-6 cursor-pointer items-center justify-center text-[#94a3b8] hover:bg-[#202530] hover:text-[#0098ff] disabled:opacity-25"
        >
          <FastForward className="h-3 w-3" />
        </button>

        <button
          type="button"
          title="Na konec"
          onClick={() => onStepChange(totalSteps)}
          className="flex h-6 w-6 cursor-pointer items-center justify-center text-[#94a3b8] hover:bg-[#202530] hover:text-[#0098ff]"
        >
          <SkipForward className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* 2. Osa operací s ostrým jezdcem Fusion History Marker */}
      <div className="flex flex-1 items-center gap-1 overflow-x-auto px-2">
        {features.map((feat) => {
          const isDone = feat.step <= activeStep;
          const isCurrent = feat.step === activeStep;

          return (
            <div key={feat.id} className="relative flex items-center shrink-0">
              <button
                type="button"
                onClick={() => onStepChange(feat.step)}
                title={feat.name}
                className={`flex cursor-pointer items-center gap-1 border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap transition-colors ${
                  isCurrent
                    ? 'border-[#0098ff] bg-[#1c2536] text-[#0098ff] font-bold'
                    : isDone
                      ? 'border-[#2d3340] bg-[#181b22] text-[#cbd5e1] hover:bg-[#202530]'
                      : 'border-dashed border-[#2d3340] bg-[#14161c] text-[#64748b] opacity-55'
                }`}
              >
                {getIcon(feat.kind, isCurrent)}
                <span>{feat.name}</span>
              </button>

              {/* Fusion History Marker */}
              {isCurrent && (
                <div
                  title="Historie modelu (History Marker)"
                  className="ml-1 h-5 w-0.5 bg-[#0098ff]"
                />
              )}
            </div>
          );
        })}

        {csgFeatures.filter((f) => f.csgSpec).length > 0 && (
          <div className="ml-1 flex items-center gap-1 border-l border-[#2d3340] pl-2 shrink-0">
            {csgFeatures
              .filter((f) => f.csgSpec)
              .map((feat) => (
                <div
                  key={feat.id}
                  data-testid={`timeline-csg-${feat.id}`}
                  className={`flex items-center gap-1 border px-1.5 py-0.5 text-[10px] font-mono ${
                    feat.suppressed
                      ? 'border-dashed border-[#475569] bg-[#14161c] text-[#64748b] line-through'
                      : 'border-[#0098ff]/60 bg-[#172233] text-[#7dd3fc]'
                  }`}
                  title={feat.paramsSummary}
                >
                  <Scissors className="h-2.5 w-2.5 shrink-0" />
                  <span className="max-w-[130px] truncate">{feat.name}</span>
                  {onToggleSuppressCsg && (
                    <button
                      type="button"
                      onClick={() => onToggleSuppressCsg(feat.id)}
                      title={feat.suppressed ? 'Obnovit prvek (Unsuppress)' : 'Potlačit prvek (Suppress)'}
                      className="cursor-pointer p-0.5 text-[#94a3b8] hover:text-white"
                    >
                      {feat.suppressed ? <EyeOff className="h-2.5 w-2.5" /> : <Eye className="h-2.5 w-2.5" />}
                    </button>
                  )}
                  {onDeleteCsg && (
                    <button
                      type="button"
                      onClick={() => onDeleteCsg(feat.id)}
                      title="Smazat CSG prvek a přestavět model"
                      className="cursor-pointer p-0.5 text-[#94a3b8] hover:text-rose-400"
                    >
                      <Trash2 className="h-2.5 w-2.5" />
                    </button>
                  )}
                </div>
              ))}
          </div>
        )}
      </div>

      {/* 3. CAD Příkazová řádka (AutoCAD / Fusion CLI) */}
      <form
        onSubmit={handleCmdSubmit}
        className="hidden sm:flex items-center gap-1.5 border-l border-[#2d3340] pl-2 shrink-0"
      >
        <Terminal className="h-3.5 w-3.5 text-[#0098ff]" />
        <input
          type="text"
          value={cmdText}
          onChange={(e) => setCmdText(e.target.value)}
          placeholder="Příkaz: FIT, BOM, CNC, MRP, AI, CONFIG, GRID..."
          className="w-56 border border-[#2d3340] bg-[#181b22] px-2 py-0.5 font-mono text-[10.5px] text-[#f1f5f9] placeholder:text-[#64748b] focus:border-[#0098ff] focus:outline-none"
        />
      </form>
    </div>
  );
}
