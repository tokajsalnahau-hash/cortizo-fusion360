import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Download, Eye, EyeOff, RefreshCw } from 'lucide-react';
import type { WinterGardenParams } from '../../render/FusionSceneManager';
import {
  applySvgEdits,
  extractSvgLayers,
  extractSvgTexts,
  generateParametricWinterGardenSvg,
} from '../svgLayerBuilder';

export interface SvgLayersEditorPanelProps {
  readonly params: WinterGardenParams;
}

export function SvgLayersEditorPanel({ params }: SvgLayersEditorPanelProps) {
  const baseSvg = useMemo(() => generateParametricWinterGardenSvg(params), [params]);
  const baseLayers = useMemo(() => extractSvgLayers(baseSvg), [baseSvg]);
  const baseTexts = useMemo(() => extractSvgTexts(baseSvg), [baseSvg]);

  const [layerOrder, setLayerOrder] = useState<string[]>(() => baseLayers.map((l) => l.id));
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() => new Set());
  const [textOverrides, setTextOverrides] = useState<Record<number, string>>({});
  const [accentColor, setAccentColor] = useState('#38bdf8');

  useEffect(() => {
    setLayerOrder(baseLayers.map((l) => l.id));
  }, [baseLayers]);

  const editedSvg = useMemo(
    () => applySvgEdits(baseSvg, layerOrder, hiddenIds, textOverrides, accentColor),
    [baseSvg, layerOrder, hiddenIds, textOverrides, accentColor],
  );

  const toggleLayer = (id: string) => {
    setHiddenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const moveLayer = (id: string, dir: -1 | 1) => {
    setLayerOrder((prev) => {
      const idx = prev.indexOf(id);
      const nextIdx = idx + dir;
      if (idx < 0 || nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      if (!item) return prev;
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const handleDownload = () => {
    const blob = new Blob([editedSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Cortizo_Layers_${params.widthMm}x${params.depthMm}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3 text-xs text-[#cbd5e1]">
      <div className="flex items-center justify-between border border-[#242934] bg-[#161a22] px-2.5 py-1.5 text-[10px]">
        <span className="text-[#94a3b8]">Živé parametrické SVG vrstvy (DOMPurify)</span>
        <div className="flex items-center gap-1.5">
          <input
            type="color"
            value={accentColor}
            onChange={(e) => setAccentColor(e.target.value)}
            title="Barva kót"
            className="h-5 w-6 cursor-pointer border border-[#2d3340] bg-transparent"
          />
          <button
            type="button"
            onClick={() => {
              setHiddenIds(new Set());
              setTextOverrides({});
              setLayerOrder(baseLayers.map((l) => l.id));
              setAccentColor('#38bdf8');
            }}
            className="cursor-pointer border border-[#2d3340] p-1 text-[#94a3b8] hover:text-white"
            title="Obnovit vrstvy"
          >
            <RefreshCw className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="flex cursor-pointer items-center gap-1 border border-[#0098ff] bg-[#0098ff]/20 px-2 py-1 font-semibold text-[#7dd3fc] hover:bg-[#0098ff]/30"
          >
            <Download className="h-3 w-3" />
            .SVG
          </button>
        </div>
      </div>

      <div
        className="overflow-hidden border border-[#2d3340] bg-[#0b0f16] p-1 [&>svg]:h-auto [&>svg]:w-full"
        dangerouslySetInnerHTML={{ __html: editedSvg }}
      />

      <div className="space-y-1">
        <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748b]">
          Vrstvy &lt;g&gt; (pořadí a viditelnost)
        </div>
        {layerOrder.map((id, idx) => {
          const info = baseLayers.find((l) => l.id === id);
          const hidden = hiddenIds.has(id);
          return (
            <div
              key={id}
              className="flex items-center justify-between gap-2 border border-[#242934] bg-[#141820] px-2 py-1 text-[10px]"
            >
              <button
                type="button"
                onClick={() => toggleLayer(id)}
                className="flex cursor-pointer items-center gap-1.5 text-left"
              >
                {hidden ? (
                  <EyeOff className="h-3 w-3 text-[#64748b]" />
                ) : (
                  <Eye className="h-3 w-3 text-[#38bdf8]" />
                )}
                <span className={hidden ? 'text-[#64748b] line-through' : 'text-[#e2e8f0]'}>
                  {info?.label ?? id}
                </span>
              </button>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveLayer(id, -1)}
                  className="cursor-pointer p-0.5 text-[#94a3b8] hover:text-white disabled:opacity-30"
                >
                  <ArrowUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={idx === layerOrder.length - 1}
                  onClick={() => moveLayer(id, 1)}
                  className="cursor-pointer p-0.5 text-[#94a3b8] hover:text-white disabled:opacity-30"
                >
                  <ArrowDown className="h-3 w-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="space-y-1">
        <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748b]">
          Úprava popisků &lt;text&gt;
        </div>
        <div className="max-h-28 space-y-1 overflow-y-auto">
          {baseTexts.map((t) => (
            <input
              key={t.index}
              type="text"
              value={Object.prototype.hasOwnProperty.call(textOverrides, t.index) ? textOverrides[t.index] : t.text}
              onChange={(e) =>
                setTextOverrides((prev) => ({ ...prev, [t.index]: e.target.value }))
              }
              className="w-full border border-[#242934] bg-[#0f131a] px-2 py-1 font-mono text-[10px] text-[#e2e8f0] focus:border-[#0098ff] focus:outline-none"
            />
          ))}
        </div>
      </div>

      <p className="border border-[#f59e0b]/30 bg-[#f59e0b]/10 px-2 py-1 text-[9.5px] text-[#fde68a]">
        AI generování obrázků/SVG přes Nano Banana 3 vyžaduje placený API klíč. Tento editor pracuje zdarma přímo nad živou 3D geometrií Cortizo.
      </p>
    </div>
  );
}
