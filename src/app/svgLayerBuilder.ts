import DOMPurify from 'dompurify';
import type { WinterGardenParams } from '../render/FusionSceneManager';

export interface SvgLayerInfo {
  readonly id: string;
  readonly label: string;
  readonly visible: boolean;
}

export interface EditableSvgTextItem {
  readonly index: number;
  readonly text: string;
}

const FINISH_COLOR_MAP: Record<WinterGardenParams['finish'], string> = {
  'ral-7016': '#3a4149',
  anodized: '#b8c4cf',
  'ral-9016': '#e2e8f0',
  woodgrain: '#7c5333',
};

export function generateParametricWinterGardenSvg(params: WinterGardenParams): string {
  const frameColor = FINISH_COLOR_MAP[params.finish] ?? '#3a4149';
  const glassFill = params.glassType === 'triple-vsg' ? '#7dd3fc' : '#bae6fd';
  const vbW = 760;
  const vbH = 440;
  const scaleX = 520 / Math.max(2000, params.widthMm);
  const scaleY = 250 / Math.max(2200, params.ridgeHeightMm);
  const scale = Math.min(scaleX, scaleY);

  const drawW = Math.round(params.widthMm * scale);
  const drawFrontH = Math.round(params.frontHeightMm * scale);
  const drawRidgeH = Math.round(params.ridgeHeightMm * scale);
  const ox = Math.round((vbW - drawW) * 0.5);
  const groundY = 365;
  const frontTopY = groundY - drawFrontH;
  const ridgeTopY = groundY - drawRidgeH;

  const sashes = Math.max(2, Math.min(6, params.frontSliderSashes));
  const sashW = drawW / sashes;
  const rafters = Math.max(2, Math.min(18, params.rafterCount));

  const sashMarkup = Array.from({ length: sashes }, (_, idx) => {
    const sx = ox + idx * sashW;
    return `<rect x="${(sx + 6).toFixed(1)}" y="${(frontTopY + 8).toFixed(1)}" width="${Math.max(8, sashW - 12).toFixed(1)}" height="${Math.max(12, drawFrontH - 16).toFixed(1)}" fill="${glassFill}" fill-opacity="0.45" stroke="${frameColor}" stroke-width="2.5" />`;
  }).join('\n    ');

  const rafterMarkup = Array.from({ length: rafters }, (_, idx) => {
    const t = rafters === 1 ? 0 : idx / (rafters - 1);
    const rx = ox + t * drawW;
    return `<line x1="${rx.toFixed(1)}" y1="${frontTopY}" x2="${rx.toFixed(1)}" y2="${ridgeTopY}" stroke="${frameColor}" stroke-width="2.4" />`;
  }).join('\n    ');

  const slopeDeg = (
    (Math.atan2(Math.max(50, params.ridgeHeightMm - params.frontHeightMm), Math.max(500, params.depthMm)) *
      180) /
    Math.PI
  ).toFixed(1);

  const raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbW} ${vbH}" width="${vbW}" height="${vbH}">
  <g id="layer-background" data-label="Pozadí a terén">
    <rect x="0" y="0" width="${vbW}" height="${vbH}" fill="#0f141c" />
    <line x1="60" y1="${groundY}" x2="${vbW - 60}" y2="${groundY}" stroke="#475569" stroke-width="2" />
    <rect x="${ox - 24}" y="${groundY}" width="${drawW + 48}" height="18" fill="#1e293b" stroke="#334155" stroke-width="1" />
  </g>
  <g id="layer-glass" data-label="Zasklení IZOS">
    <polygon points="${ox},${frontTopY} ${ox + drawW},${frontTopY} ${ox + drawW},${ridgeTopY} ${ox},${ridgeTopY}" fill="${glassFill}" fill-opacity="0.22" stroke="#38bdf8" stroke-width="1" />
    ${sashMarkup}
  </g>
  <g id="layer-structure" data-label="Hliníková konstrukce Cortizo">
    <rect x="${ox}" y="${frontTopY}" width="10" height="${drawFrontH}" fill="${frameColor}" />
    <rect x="${ox + drawW - 10}" y="${frontTopY}" width="10" height="${drawFrontH}" fill="${frameColor}" />
    <rect x="${ox}" y="${frontTopY - 8}" width="${drawW}" height="10" fill="${frameColor}" />
    <rect x="${ox}" y="${ridgeTopY - 8}" width="${drawW}" height="10" fill="${frameColor}" />
    ${rafterMarkup}
  </g>
  <g id="layer-dimensions" data-label="Kóty a osy">
    <line x1="${ox}" y1="${groundY + 34}" x2="${ox + drawW}" y2="${groundY + 34}" stroke="#38bdf8" stroke-width="1.4" />
    <line x1="${ox}" y1="${groundY + 26}" x2="${ox}" y2="${groundY + 42}" stroke="#38bdf8" stroke-width="1.4" />
    <line x1="${ox + drawW}" y1="${groundY + 26}" x2="${ox + drawW}" y2="${groundY + 42}" stroke="#38bdf8" stroke-width="1.4" />
    <line x1="${ox - 34}" y1="${groundY}" x2="${ox - 34}" y2="${frontTopY}" stroke="#38bdf8" stroke-width="1.4" />
    <line x1="${ox + drawW + 34}" y1="${groundY}" x2="${ox + drawW + 34}" y2="${ridgeTopY}" stroke="#f59e0b" stroke-width="1.4" />
  </g>
  <g id="layer-labels" data-label="Popisy a razítko">
    <text x="${vbW * 0.5}" y="38" fill="#f8fafc" font-family="monospace" font-size="16" font-weight="bold" text-anchor="middle">CORTIZO &amp; IZOS — POHLED ČELNÍ (SVG VRSTVY)</text>
    <text x="${vbW * 0.5}" y="${groundY + 52}" fill="#7dd3fc" font-family="monospace" font-size="12" text-anchor="middle">Šířka: ${params.widthMm} mm | Hloubka: ${params.depthMm} mm | Krokve: ${rafters} ks</text>
    <text x="${ox - 42}" y="${(groundY + frontTopY) * 0.5}" fill="#7dd3fc" font-family="monospace" font-size="11" text-anchor="end">H1 ${params.frontHeightMm} mm</text>
    <text x="${ox + drawW + 42}" y="${(groundY + ridgeTopY) * 0.5}" fill="#fbbf24" font-family="monospace" font-size="11" text-anchor="start">H2 ${params.ridgeHeightMm} mm</text>
    <text x="${vbW * 0.5}" y="${vbH - 12}" fill="#94a3b8" font-family="monospace" font-size="10" text-anchor="middle">Sklon střechy: ${slopeDeg}° | Sklo: ${params.glassType} | Povrch: ${params.finish.toUpperCase()}</text>
  </g>
</svg>`;

  return DOMPurify.sanitize(raw, { USE_PROFILES: { svg: true } });
}

export function extractSvgLayers(svgMarkup: string): SvgLayerInfo[] {
  const clean = DOMPurify.sanitize(svgMarkup, { USE_PROFILES: { svg: true } });
  const parser = new DOMParser();
  const doc = parser.parseFromString(clean, 'image/svg+xml');
  const groups = Array.from(doc.querySelectorAll('svg > g[id]'));
  return groups.map((g) => ({
    id: g.getAttribute('id') ?? 'layer',
    label: g.getAttribute('data-label') || g.getAttribute('id') || 'Vrstva',
    visible: g.getAttribute('display') !== 'none',
  }));
}

export function extractSvgTexts(svgMarkup: string): EditableSvgTextItem[] {
  const clean = DOMPurify.sanitize(svgMarkup, { USE_PROFILES: { svg: true } });
  const parser = new DOMParser();
  const doc = parser.parseFromString(clean, 'image/svg+xml');
  return Array.from(doc.querySelectorAll('text')).map((el, index) => ({
    index,
    text: el.textContent ?? '',
  }));
}

export function applySvgEdits(
  svgMarkup: string,
  layerOrder: readonly string[],
  hiddenLayerIds: ReadonlySet<string>,
  textOverrides: Readonly<Record<number, string>>,
  accentColor: string,
): string {
  const clean = DOMPurify.sanitize(svgMarkup, { USE_PROFILES: { svg: true } });
  const parser = new DOMParser();
  const doc = parser.parseFromString(clean, 'image/svg+xml');
  const svg = doc.querySelector('svg');
  if (!svg) return clean;

  const groupsById = new Map<string, Element>();
  for (const g of Array.from(svg.querySelectorAll(':scope > g[id]'))) {
    const id = g.getAttribute('id');
    if (id) groupsById.set(id, g);
  }
  for (const id of layerOrder) {
    const g = groupsById.get(id);
    if (g) {
      g.setAttribute('display', hiddenLayerIds.has(id) ? 'none' : 'inline');
      svg.appendChild(g);
    }
  }

  const texts = Array.from(svg.querySelectorAll('text'));
  texts.forEach((el, idx) => {
    if (Object.prototype.hasOwnProperty.call(textOverrides, idx)) {
      el.textContent = textOverrides[idx] ?? '';
    }
  });

  const dimsGroup = groupsById.get('layer-dimensions');
  if (dimsGroup && /^#[0-9a-fA-F]{6}$/.test(accentColor)) {
    for (const line of Array.from(dimsGroup.querySelectorAll('line'))) {
      line.setAttribute('stroke', accentColor);
    }
  }

  return DOMPurify.sanitize(new XMLSerializer().serializeToString(svg), {
    USE_PROFILES: { svg: true },
  });
}
