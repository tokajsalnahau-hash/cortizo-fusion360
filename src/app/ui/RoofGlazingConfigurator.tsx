import { useMemo, useState } from 'react';
import { AlertTriangle, Download, Home } from 'lucide-react';
import {
  ROOF_STRUCTURAL_DISCLAIMER_CS,
  buildRoofGlazingGeometry,
  type RoofGlazingType,
} from '../../extensions/manufacturing/roofGlazingGeometry';
import {
  cuttingListFromRoofRafters,
  exportShapedCuttingListToCsv,
} from '../../extensions/cam/shapedCuttingList';

export interface RoofGlazingConfiguratorProps {
  readonly isDark: boolean;
  readonly onNotifyStatus?: (message: string) => void;
}

function downloadCsv(filename: string, content: string): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Konfigurátor prosklené střechy nad `roofGlazingGeometry.ts`.
 * POZOR: NEPOČÍTÁ statiku ani zatížení sněhem/větrem — zobrazuje povinné upozornění.
 */
export function RoofGlazingConfigurator({ isDark, onNotifyStatus }: RoofGlazingConfiguratorProps) {
  const [roofType, setRoofType] = useState<RoofGlazingType>('mono_pitch');
  const [spanMm, setSpanMm] = useState(3000);
  const [eaveLengthMm, setEaveLengthMm] = useState(4000);
  const [pitchDeg, setPitchDeg] = useState(15);
  const [rafterCount, setRafterCount] = useState(5);
  const [ridgeWidthMm, setRidgeWidthMm] = useState<number | null>(null);
  const [rafterWidthMm, setRafterWidthMm] = useState<number | null>(null);

  const roof = useMemo(
    () =>
      buildRoofGlazingGeometry({
        roofType,
        spanMm,
        eaveLengthMm,
        pitchDeg,
        rafterCount,
        ridgeWidthMm,
        rafterWidthMm,
      }),
    [eaveLengthMm, pitchDeg, rafterCount, rafterWidthMm, ridgeWidthMm, roofType, spanMm],
  );

  const cuttingList = useMemo(
    () =>
      cuttingListFromRoofRafters(roof, {
        rafterCode: null,
        ridgeCode: null,
        eaveCode: null,
      }),
    [roof],
  );

  const borderCls = isDark ? 'border-[#2c3442]' : 'border-slate-300';
  const mutedCls = isDark ? 'text-slate-400' : 'text-slate-600';
  const cardBg = isDark ? 'bg-[#161c26]' : 'bg-slate-50';
  const inputCls = `w-full rounded border px-2 py-1 text-xs font-mono tabular-nums focus:outline-none focus:ring-1 focus:ring-blue-500 ${
    isDark
      ? 'border-[#334054] bg-[#141922] text-slate-100'
      : 'border-slate-300 bg-white text-slate-900'
  }`;

  // SVG boční řez (souřadnice: základna v y=120, vrchol nahoru)
  const svgW = 280;
  const svgH = 140;
  const drawW = 220;
  const drawBaseY = 115;
  const drawStartX = 30;
  const maxDrawRise = 75;
  const scale = Math.min(drawW / Math.max(1, roof.spanMm), maxDrawRise / Math.max(100, roof.riseMm));
  const scaledSpan = roof.spanMm * scale;
  const scaledRise = roof.riseMm * scale;
  const ridgeX = roofType === 'gable_roof' ? drawStartX + scaledSpan / 2 : drawStartX;
  const ridgeY = drawBaseY - scaledRise;

  return (
    <div data-testid="roof-glazing-configurator" className="flex h-full min-h-0 flex-col overflow-y-auto text-xs">
      <div className={`flex items-center gap-2 border-b px-3 py-2 ${borderCls}`}>
        <Home className="h-4 w-4 text-blue-400" aria-hidden="true" />
        <span className="font-semibold">Konfigurátor prosklené střechy</span>
      </div>

      {/* Povinné upozornění: žádná statika, sníh ani vítr */}
      <div
        data-testid="roof-structural-disclaimer"
        className="mx-3 mt-2.5 flex items-start gap-1.5 rounded border border-amber-700/70 bg-amber-950/40 px-2 py-1.5 text-[10px] text-amber-200"
      >
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
        <span>{ROOF_STRUCTURAL_DISCLAIMER_CS}</span>
      </div>

      <section className={`space-y-2 border-b px-3 py-2.5 ${borderCls}`}>
        <label className="block">
          <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Typ střechy</span>
          <select
            value={roofType}
            onChange={(e) => setRoofType(e.target.value as RoofGlazingType)}
            className={`${inputCls} font-sans`}
          >
            <option value="mono_pitch">Pultová střecha</option>
            <option value="gable_roof">Sedlová střecha</option>
          </select>
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Rozpětí (mm)</span>
            <input type="number" min={500} value={spanMm} onChange={(e) => setSpanMm(Number(e.target.value) || 500)} className={inputCls} />
          </label>
          <label className="block">
            <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Délka okapu (mm)</span>
            <input type="number" min={500} value={eaveLengthMm} onChange={(e) => setEaveLengthMm(Number(e.target.value) || 500)} className={inputCls} />
          </label>
          <label className="block">
            <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Sklon (°)</span>
            <input type="number" min={2} max={60} step={0.5} value={pitchDeg} onChange={(e) => setPitchDeg(Number(e.target.value) || 2)} className={inputCls} />
          </label>
          <label className="block">
            <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Počet krokví / strana</span>
            <input type="number" min={2} max={30} value={rafterCount} onChange={(e) => setRafterCount(Number(e.target.value) || 2)} className={inputCls} />
          </label>
          <label className="block">
            <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Šířka hřebene (mm)</span>
            <input
              type="number"
              min={0}
              placeholder="null — katalog"
              value={ridgeWidthMm ?? ''}
              onChange={(e) => setRidgeWidthMm(e.target.value.trim() === '' ? null : Number(e.target.value))}
              className={inputCls}
            />
          </label>
          <label className="block">
            <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Šířka krokve (mm)</span>
            <input
              type="number"
              min={1}
              placeholder="null — katalog"
              value={rafterWidthMm ?? ''}
              onChange={(e) => setRafterWidthMm(e.target.value.trim() === '' ? null : Number(e.target.value))}
              className={inputCls}
            />
          </label>
        </div>
      </section>

      {/* Boční řez SVG */}
      <section className={`border-b px-3 py-2.5 ${borderCls}`}>
        <div className="mb-1 flex items-center justify-between text-[10px]">
          <span className="font-semibold">Boční řez střechy</span>
          <span className={`font-mono tabular-nums ${mutedCls}`}>
            {roof.rafterSlopeLengthMm} mm · {roof.pitchDeg}°
          </span>
        </div>
        <div className={`rounded border p-2 ${borderCls} ${cardBg}`}>
          <svg data-testid="roof-section-svg" viewBox={`0 0 ${svgW} ${svgH}`} className="h-36 w-full">
            <line x1={15} y1={drawBaseY} x2={svgW - 15} y2={drawBaseY} stroke="#475569" strokeDasharray="4 3" />
            {roofType === 'mono_pitch' ? (
              <>
                <line x1={drawStartX} y1={ridgeY} x2={drawStartX + scaledSpan} y2={drawBaseY} stroke="#60a5fa" strokeWidth={4} />
                <line x1={drawStartX} y1={drawBaseY} x2={drawStartX} y2={ridgeY} stroke="#94a3b8" strokeWidth={2} />
                <circle cx={drawStartX} cy={ridgeY} r={3.5} fill="#f59e0b" />
                <circle cx={drawStartX + scaledSpan} cy={drawBaseY} r={3.5} fill="#38bdf8" />
              </>
            ) : (
              <>
                <line x1={drawStartX} y1={drawBaseY} x2={ridgeX} y2={ridgeY} stroke="#60a5fa" strokeWidth={4} />
                <line x1={ridgeX} y1={ridgeY} x2={drawStartX + scaledSpan} y2={drawBaseY} stroke="#60a5fa" strokeWidth={4} />
                <circle cx={ridgeX} cy={ridgeY} r={4} fill="#f59e0b" />
                <circle cx={drawStartX} cy={drawBaseY} r={3.5} fill="#38bdf8" />
                <circle cx={drawStartX + scaledSpan} cy={drawBaseY} r={3.5} fill="#38bdf8" />
              </>
            )}
            <text x={drawStartX + scaledSpan / 2} y={drawBaseY + 14} textAnchor="middle" fill="#94a3b8" fontSize={10}>
              Rozpětí: {roof.spanMm} mm (výška: {roof.riseMm} mm)
            </text>
          </svg>
        </div>
      </section>

      {/* Tabulka polí */}
      <section className={`space-y-1.5 border-b px-3 py-2.5 ${borderCls}`}>
        <div className="flex items-center justify-between">
          <span className="font-semibold">Světlé rozměry polí</span>
          <span className={`font-mono text-[10px] ${mutedCls}`}>{roof.bays.length} polí</span>
        </div>
        <div className={`overflow-x-auto rounded border ${borderCls}`}>
          <table className="w-full text-left text-[10px]">
            <thead className={cardBg}>
              <tr className={`border-b ${borderCls}`}>
                <th className="px-2 py-1">Pole</th>
                <th className="px-2 py-1 text-right">Osová rozteč</th>
                <th className="px-2 py-1 text-right">Světlá šířka</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${borderCls}`}>
              {roof.bays.map((b, i) => (
                <tr key={`${b.side}-${b.bayIndex}-${i}`}>
                  <td className="px-2 py-1">
                    {b.side === 'single' ? `Pole ${b.bayIndex}` : `${b.side === 'left' ? 'L' : 'P'}-${b.bayIndex}`}
                  </td>
                  <td className="px-2 py-1 text-right font-mono tabular-nums">{b.centerSpacingMm} mm</td>
                  <td className="px-2 py-1 text-right font-mono tabular-nums">
                    {b.clearWidthMm != null ? (
                      `${b.clearWidthMm} mm`
                    ) : (
                      <span className="text-amber-400">doplnit z katalogu</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="px-3 py-2.5">
        <button
          type="button"
          onClick={() => {
            downloadCsv(`strecha-${roofType}-rezny-list.csv`, exportShapedCuttingListToCsv(cuttingList));
            onNotifyStatus?.('Exportován řezný list krokví prosklené střechy (CSV).');
          }}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Export řezného listu (CSV)
        </button>
      </section>
    </div>
  );
}
