import { useEffect, useState } from 'react';
import { Camera, Film, Pause, Play, RotateCcw, SunMedium } from 'lucide-react';
import type { WinterGardenParams } from '../../render/FusionSceneManager';

export interface RenderAnimationBarProps {
  readonly mode: 'RENDER' | 'ANIMATION';
  readonly params: WinterGardenParams;
  readonly explodeRatio: number;
  readonly activeHdriPreset: 'studio' | 'daylight' | 'night';
  readonly onChangeExplode: (ratio: number) => void;
  readonly onSelectHdriPreset: (preset: 'studio' | 'daylight' | 'night') => void;
  readonly onChangeFinish: (finish: WinterGardenParams['finish']) => void;
  readonly onUpdateKinematics: (kin: {
    readonly houseContext?: boolean;
    readonly sliderOpenRatio?: number;
    readonly ventOpenRatio?: number;
    readonly screenBlindRatio?: number;
    readonly ledLightsOn?: boolean;
  }) => void;
  readonly onCapturePng: () => void;
}

const FINISH_SWATCHES: readonly {
  readonly id: WinterGardenParams['finish'];
  readonly label: string;
  readonly swatch: string;
}[] = [
  { id: 'ral-7016', label: 'RAL 7016', swatch: '#374151' },
  { id: 'anodized', label: 'Elox Stříbro', swatch: '#9ca3af' },
  { id: 'ral-9016', label: 'RAL 9016', swatch: '#e5e7eb' },
  { id: 'woodgrain', label: 'Dekor Dub', swatch: '#78350f' },
];

export function RenderAnimationBar({
  mode,
  params,
  explodeRatio,
  activeHdriPreset,
  onChangeExplode,
  onSelectHdriPreset,
  onChangeFinish,
  onUpdateKinematics,
  onCapturePng,
}: RenderAnimationBarProps) {
  const [isPlayingChoreography, setIsPlayingChoreography] = useState(false);

  useEffect(() => {
    if (!isPlayingChoreography || mode !== 'ANIMATION') return;

    let rafId = 0;
    const startMs = performance.now();

    const step = (now: number) => {
      const elapsedSec = (now - startMs) / 1000;
      const cycle = (Math.sin(elapsedSec * 0.9 - Math.PI / 2) + 1) * 0.5; // 0..1 smooth wave
      const explodeWave = Math.max(0, Math.sin(elapsedSec * 0.55 - 0.6)) * 0.85;

      onUpdateKinematics({
        sliderOpenRatio: Math.round(cycle * 100) / 100,
        ventOpenRatio: Math.round(cycle * 100) / 100,
        screenBlindRatio: Math.round(Math.max(0, 1 - cycle * 1.4) * 100) / 100,
        ledLightsOn: cycle > 0.45,
      });
      onChangeExplode(Math.round(explodeWave * 100) / 100);

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlayingChoreography, mode]);

  const handleResetPose = () => {
    setIsPlayingChoreography(false);
    onChangeExplode(0);
    onUpdateKinematics({
      sliderOpenRatio: 0,
      ventOpenRatio: 0,
      screenBlindRatio: 0,
    });
  };

  return (
    <div
      data-testid="fusion-render-animation-bar"
      className="pointer-events-auto absolute bottom-12 left-1/2 z-30 flex -translate-x-1/2 flex-wrap items-center gap-3 border border-[#2d3340] bg-[#14161c]/95 px-4 py-2 text-xs text-[#cbd5e1] shadow-2xl"
    >
      {mode === 'RENDER' ? (
        <>
          <div className="flex items-center gap-1.5 pr-2 border-r border-[#2d3340]">
            <SunMedium className="h-4 w-4 text-[#0098ff]" />
            <span className="font-bold uppercase tracking-wider text-[#f1f5f9]">
              HDRI Prostředí:
            </span>
          </div>

          <div className="flex items-center gap-1">
            {(
              [
                { id: 'studio', label: 'Ateliér (Studio)' },
                { id: 'daylight', label: 'Denní slunce' },
                { id: 'night', label: 'Večerní + LED' },
              ] as const
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectHdriPreset(preset.id)}
                className={`cursor-pointer border px-2.5 py-1 text-[11px] font-semibold ${
                  activeHdriPreset === preset.id
                    ? 'border-[#0098ff] bg-[#1c2536] text-[#0098ff]'
                    : 'border-[#2d3340] bg-[#1c2027] text-[#cbd5e1] hover:border-[#0098ff]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 border-l border-[#2d3340] pl-3">
            <span className="text-[10px] uppercase text-[#94a3b8]">Povrch:</span>
            {FINISH_SWATCHES.map((sw) => (
              <button
                key={sw.id}
                type="button"
                title={sw.label}
                onClick={() => onChangeFinish(sw.id)}
                className={`flex cursor-pointer items-center gap-1 border px-2 py-1 text-[10px] font-medium ${
                  params.finish === sw.id
                    ? 'border-[#0098ff] bg-[#1c2536] text-white'
                    : 'border-[#2d3340] bg-[#1c2027] text-[#94a3b8]'
                }`}
              >
                <span
                  className="inline-block h-2.5 w-2.5 border border-white/20"
                  style={{ backgroundColor: sw.swatch }}
                />
                <span>{sw.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onCapturePng}
            className="ml-1 flex cursor-pointer items-center gap-1.5 border border-[#0098ff] bg-[#0098ff] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#0080d8]"
          >
            <Camera className="h-3.5 w-3.5" />
            <span>In-Canvas Render (.PNG)</span>
          </button>
        </>
      ) : (
        <>
          <div className="flex items-center gap-1.5 pr-2 border-r border-[#2d3340]">
            <Film className="h-4 w-4 text-[#0098ff]" />
            <span className="font-bold uppercase tracking-wider text-[#f1f5f9]">
              Rozpad &amp; Animace:
            </span>
          </div>

          <label className="flex items-center gap-2 text-[11px]">
            <span className="text-[#94a3b8]">Auto Explode</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(explodeRatio * 100)}
              onChange={(e) => {
                setIsPlayingChoreography(false);
                onChangeExplode(Number(e.target.value) / 100);
              }}
              className="w-32 accent-[#0098ff]"
            />
            <span className="w-9 font-mono text-[#0098ff]">{Math.round(explodeRatio * 100)}%</span>
          </label>

          <button
            type="button"
            onClick={() => setIsPlayingChoreography((p) => !p)}
            className={`flex cursor-pointer items-center gap-1.5 border px-3 py-1 text-[11px] font-bold ${
              isPlayingChoreography
                ? 'border-amber-500 bg-amber-600 text-white'
                : 'border-[#0098ff] bg-[#0098ff] text-white hover:bg-[#0080d8]'
            }`}
          >
            {isPlayingChoreography ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                <span>Pozastavit scénář</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                <span>Přehrát animaci sestavy</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleResetPose}
            className="flex cursor-pointer items-center gap-1 border border-[#2d3340] bg-[#1c2027] px-2.5 py-1 text-[11px] font-semibold text-[#cbd5e1] hover:border-[#0098ff]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Složit (Reset)</span>
          </button>
        </>
      )}
    </div>
  );
}
