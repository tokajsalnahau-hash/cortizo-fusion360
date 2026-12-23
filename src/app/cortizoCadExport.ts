import * as THREE from 'three';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import type { WinterGardenParams } from '../render/FusionSceneManager';
import { resolveIzosGlassSpec } from '../render/izoGlassCatalog';
import { saveFileSmart, exportManufacturingFolder, type ManufacturingFolderResult } from '../platform/nativeDesktopBridge';
import type { UserParameterDef } from './userParametersEngine';
import type { FeatureTimelineItem } from './featureTimelineStore';
import type { CortizoKernelSnapshot } from './cortizoCadKernelEngine';
import { computeFootprintGeometryMetrics } from './cortizoDagProductionBridge';

function dxfLine(layer: string, x1: number, y1: number, x2: number, y2: number, color = 7): string {
  return [
    '0', 'LINE',
    '8', layer,
    '62', String(color),
    '10', x1.toFixed(2), '20', y1.toFixed(2), '30', '0.0',
    '11', x2.toFixed(2), '21', y2.toFixed(2), '31', '0.0',
  ].join('\n');
}

function dxfRect(layer: string, x: number, y: number, w: number, h: number, color = 7): string {
  return [
    dxfLine(layer, x, y, x + w, y, color),
    dxfLine(layer, x + w, y, x + w, y + h, color),
    dxfLine(layer, x + w, y + h, x, y + h, color),
    dxfLine(layer, x, y + h, x, y, color),
  ].join('\n');
}

function dxfText(layer: string, x: number, y: number, height: number, text: string, color = 7): string {
  const safe = text.replace(/[^\x20-\x7E]/g, (ch) => {
    const map: Record<string, string> = {
      á: 'a', č: 'c', ď: 'd', é: 'e', ě: 'e', í: 'i', ň: 'n', ó: 'o', ř: 'r', š: 's', ť: 't', ú: 'u', ů: 'u', ý: 'y', ž: 'z',
      Á: 'A', Č: 'C', Ď: 'D', É: 'E', Ě: 'E', Í: 'I', Ň: 'N', Ó: 'O', Ř: 'R', Š: 'S', Ť: 'T', Ú: 'U', Ů: 'U', Ý: 'Y', Ž: 'Z',
      '×': 'x', '–': '-', '—': '-', '°': 'deg', 'Ø': 'D', '²': '2', '·': '-',
    };
    return map[ch] ?? '_';
  });
  return [
    '0', 'TEXT',
    '8', layer,
    '62', String(color),
    '10', x.toFixed(2), '20', y.toFixed(2), '30', '0.0',
    '40', height.toFixed(1),
    '1', safe,
  ].join('\n');
}

function dxfCircle(layer: string, cx: number, cy: number, r: number, color = 1): string {
  return [
    '0', 'CIRCLE',
    '8', layer,
    '62', String(color),
    '10', cx.toFixed(2), '20', cy.toFixed(2), '30', '0.0',
    '40', r.toFixed(2),
  ].join('\n');
}

/**
 * Vygeneruje validní ASCII AutoCAD DXF (AC1009 / R12) s vrstvami FRAME, SASH, GLASS, DIMS a CNC_HOLES.
 * Souřadnice jsou v reálných milimetrech (1:1).
 */
export function exportElevationToDxf(snapshot: CortizoKernelSnapshot): string {
  const { hlavniRam: f, kridlo: s } = snapshot.hierarchy;
  const W = f.sirkaMm;
  const H = f.delkaMm;
  const B = f.barWidthMm;
  const botB = f.includeThreshold ? Math.max(20, Math.round(B * 0.44)) : B;
  const entities: string[] = [];

  // Obvodový rám
  entities.push(dxfRect('FRAME', 0, 0, W, H, 7));
  entities.push(dxfRect('FRAME', B, botB, W - 2 * B, H - B - botB, 7));

  const lowerTopY = f.includeFanlight ? H - f.fanlightHeightMm - B : H - B;
  const lowerH = Math.max(100, lowerTopY - botB);

  // Nadsvětlík
  if (f.includeFanlight && f.fanlightHeightMm > 0) {
    entities.push(dxfRect('FRAME', B, lowerTopY, W - 2 * B, B, 7));
    entities.push(dxfRect('GLASS', B + 8, lowerTopY + B + 8, W - 2 * B - 16, f.fanlightHeightMm - B - 16, 4));
  }

  // Křídla a zasklení
  const innerW = W - 2 * B;
  if (f.sashLayout === 'double-sash' || f.sashLayout === 'fixed-plus-sash') {
    const midX = W * 0.5;
    entities.push(dxfRect('FRAME', midX - B * 0.5, botB, B, lowerH, 7));
    const lw = innerW * 0.5 - B * 0.5;
    entities.push(dxfRect('GLASS', B + 8, botB + 8, lw - 16, lowerH - 16, 4));
    entities.push(dxfRect('SASH', midX + B * 0.5 + 4, botB + 4, lw - 8, lowerH - 8, 3));
    entities.push(dxfRect('GLASS', midX + B * 0.5 + 44, botB + 44, lw - 88, lowerH - 88, 4));
  } else if (f.sashLayout === 'double-sliding' || f.sashLayout === 'hs-portal') {
    const leafW = innerW * 0.54;
    entities.push(dxfRect('SASH', B + 4, botB + 4, leafW, lowerH - 8, 3));
    entities.push(dxfRect('GLASS', B + 44, botB + 44, leafW - 80, lowerH - 88, 4));
    entities.push(dxfRect('SASH', W - B - leafW - 4, botB + 4, leafW, lowerH - 8, 3));
    entities.push(dxfRect('GLASS', W - B - leafW + 36, botB + 44, leafW - 80, lowerH - 88, 4));
  } else if (f.sashLayout === 'triple-bay') {
    const sideW = innerW * 0.26;
    const centerW = innerW - 2 * sideW - 2 * B;
    entities.push(dxfRect('GLASS', B + 8, botB + 8, sideW - 16, lowerH - 16, 4));
    entities.push(dxfRect('FRAME', B + sideW, botB, B, lowerH, 7));
    entities.push(dxfRect('SASH', B + sideW + B + 4, botB + 4, Math.max(80, centerW - 8), lowerH - 8, 3));
    entities.push(dxfRect('GLASS', B + sideW + B + 44, botB + 44, Math.max(40, centerW - 88), lowerH - 88, 4));
    entities.push(dxfRect('FRAME', W - B - sideW - B, botB, B, lowerH, 7));
    entities.push(dxfRect('GLASS', W - B - sideW + 8, botB + 8, sideW - 16, lowerH - 16, 4));
  } else if (f.sashLayout === 'corner-90') {
    const postW = Math.round(B * 1.4);
    const frontW = Math.max(200, innerW - postW);
    entities.push(dxfRect('SASH', B + 4, botB + 4, frontW - 8, lowerH - 8, 3));
    entities.push(dxfRect('GLASS', B + 44, botB + 44, frontW - 88, lowerH - 88, 4));
    entities.push(dxfRect('FRAME', W - B - postW, botB, postW, lowerH, 2));
    entities.push(dxfText('DIMS', W - B - postW - 10, botB + lowerH * 0.5, 28, 'ROH 90', 2));
  } else {
    entities.push(dxfRect('SASH', B + 4, botB + 4, innerW - 8, lowerH - 8, 3));
    entities.push(dxfRect('GLASS', B + 44, botB + 44, innerW - 88, lowerH - 88, 4));
  }

  // CNC otvory (klika, odvodnění, panty)
  for (const op of snapshot.cncOperations) {
    if (op.kind === 'handle' || op.kind === 'hinge') {
      entities.push(dxfCircle('CNC_HOLES', op.xMm, op.yMm, Math.max(8, op.widthMm * 0.6), 1));
    } else {
      entities.push(dxfRect('CNC_HOLES', op.xMm - op.widthMm * 0.5, op.yMm - op.heightMm * 0.5, op.widthMm, op.heightMm, 1));
    }
    entities.push(dxfText('CNC_HOLES', op.xMm + 18, op.yMm - 8, 22, op.code, 1));
  }

  // Kóty
  const dimOff = 140;
  entities.push(dxfLine('DIMS', 0, H + dimOff, W, H + dimOff, 5));
  entities.push(dxfLine('DIMS', 0, H + 20, 0, H + dimOff + 30, 5));
  entities.push(dxfLine('DIMS', W, H + 20, W, H + dimOff + 30, 5));
  entities.push(dxfText('DIMS', W * 0.5 - 120, H + dimOff + 22, 48, `${W} mm`, 5));

  entities.push(dxfLine('DIMS', W + dimOff, 0, W + dimOff, H, 5));
  entities.push(dxfLine('DIMS', W + 20, 0, W + dimOff + 30, 0, 5));
  entities.push(dxfLine('DIMS', W + 20, H, W + dimOff + 30, H, 5));
  entities.push(dxfText('DIMS', W + dimOff + 25, H * 0.5, 48, `${H} mm`, 5));

  // Titulek
  entities.push(
    dxfText(
      'DIMS',
      0,
      -120,
      46,
      `CORTIZO ${f.profileId} | ${W}x${H} mm | Kridlo ${s.sirkaMm}x${s.vyskaMm} mm | Uw ${snapshot.thermalPhysics.uwWPerM2K}`,
      7,
    ),
  );
  entities.push(
    dxfText(
      'DIMS',
      0,
      -190,
      34,
      `EXT ${snapshot.profileFinish.code} / INT ${snapshot.profileFinishInterior.code} | Sklo ${f.glazingThicknessMm} mm | Rev ${snapshot.revision}`,
      7,
    ),
  );

  return [
    '0', 'SECTION', '2', 'HEADER',
    '9', '$ACADVER', '1', 'AC1009',
    '9', '$INSUNITS', '70', '4',
    '0', 'ENDSEC',
    '0', 'SECTION', '2', 'ENTITIES',
    ...entities,
    '0', 'ENDSEC',
    '0', 'EOF',
  ].join('\n');
}

/**
 * Vygeneruje samostatný vektorový SVG výkres (čelný pohled, kóty, CNC body a popisové pole).
 */
export function exportElevationToSvg(snapshot: CortizoKernelSnapshot): string {
  const { hlavniRam: f, kridlo: s } = snapshot.hierarchy;
  const pad = 220;
  const vbW = f.sirkaMm + pad * 2;
  const vbH = f.delkaMm + pad * 2 + 120;
  const B = f.barWidthMm;
  const botB = f.includeThreshold ? Math.max(20, Math.round(B * 0.44)) : B;
  const extColor = snapshot.profileFinish.colorHex;
  const glassColor = snapshot.glassType.colorHex;

  const mapY = (yFromBottom: number) => pad + (f.delkaMm - yFromBottom);
  const ox = pad;

  const cncSvg = snapshot.cncOperations
    .map((op) => {
      const cx = ox + op.xMm;
      const cy = mapY(op.yMm);
      return `<g>
        <circle cx="${cx}" cy="${cy}" r="18" fill="none" stroke="#dc2626" stroke-width="5"/>
        <line x1="${cx - 26}" y1="${cy}" x2="${cx + 26}" y2="${cy}" stroke="#dc2626" stroke-width="3"/>
        <line x1="${cx}" y1="${cy - 26}" x2="${cx}" y2="${cy + 26}" stroke="#dc2626" stroke-width="3"/>
        <text x="${cx + 28}" y="${cy + 10}" font-family="monospace" font-size="34" font-weight="bold" fill="#dc2626">${op.code}</text>
      </g>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbW} ${vbH}" width="1000" height="${Math.round((vbH / vbW) * 1000)}">
  <rect x="0" y="0" width="${vbW}" height="${vbH}" fill="#ffffff"/>
  <rect x="${ox}" y="${pad}" width="${f.sirkaMm}" height="${f.delkaMm}" fill="${extColor}" stroke="#0f172a" stroke-width="8"/>
  <rect x="${ox + B}" y="${pad + B}" width="${f.sirkaMm - 2 * B}" height="${f.delkaMm - B - botB}" fill="${glassColor}" fill-opacity="0.45" stroke="#0f172a" stroke-width="6"/>
  ${cncSvg}
  <line x1="${ox}" y1="${pad - 75}" x2="${ox + f.sirkaMm}" y2="${pad - 75}" stroke="#0284c7" stroke-width="6"/>
  <text x="${ox + f.sirkaMm * 0.5}" y="${pad - 96}" text-anchor="middle" font-family="monospace" font-size="48" font-weight="bold" fill="#0f172a">${f.sirkaMm} mm</text>
  <line x1="${ox + f.sirkaMm + 75}" y1="${pad}" x2="${ox + f.sirkaMm + 75}" y2="${pad + f.delkaMm}" stroke="#0284c7" stroke-width="6"/>
  <text x="${ox + f.sirkaMm + 115}" y="${pad + f.delkaMm * 0.5}" text-anchor="middle" font-family="monospace" font-size="48" font-weight="bold" fill="#0f172a" transform="rotate(90 ${ox + f.sirkaMm + 115} ${pad + f.delkaMm * 0.5})">${f.delkaMm} mm</text>
  <text x="${ox}" y="${pad + f.delkaMm + 110}" font-family="monospace" font-size="40" fill="#0f172a">
    ${f.name} · ${f.sirkaMm}×${f.delkaMm} mm · Křídlo ${s.sirkaMm}×${s.vyskaMm} mm · Uw ${snapshot.thermalPhysics.uwWPerM2K} (${snapshot.thermalPhysics.energyClass}) · EXT ${snapshot.profileFinish.code} / INT ${snapshot.profileFinishInterior.code}
  </text>
</svg>`;
}

/**
 * Vygeneruje komentovaný ISO G-kód (.nc) přímo ze souřadnic CNC otvorů (klika, zámek, odvodnění, panty).
 */
export function exportCncToIsoGCode(snapshot: CortizoKernelSnapshot): string {
  const { hlavniRam: f, kridlo: s } = snapshot.hierarchy;
  const safeZ = 25.0;
  const approachZ = 4.0;
  const lines: string[] = [
    `( CORTIZO CNC ISO G-KOD - ${f.profileId} )`,
    `( SESTAVA: ${f.sirkaMm} x ${f.delkaMm} mm | KRIDLO: ${s.sirkaMm} x ${s.vyskaMm} mm )`,
    `( POVRCH: ${snapshot.profileFinish.code} / ${snapshot.profileFinishInterior.code} | REV: ${snapshot.revision} )`,
    `( OVERTE UPINKY A NULOVY BOD G54 PRED SPUSTENIM NA STROJI )`,
    'G21 ( MILIMETRY )',
    'G90 ( ABSOLUTNI SOURADNICE )',
    'G17 ( ROVINA XY )',
    'G54 ( NULOVY BOD = LEVY DOLNI ROH RAMU )',
    `G00 Z${safeZ.toFixed(1)}`,
  ];

  const byKind = [
    { kind: 'handle' as const, tool: 'T01', label: 'VRTAK Ø10/Ø12 KLIKA', rpm: 6000, feed: 320, depth: -18.0 },
    { kind: 'lock' as const, tool: 'T02', label: 'FREZA Ø8 KAPSA ZAMKU', rpm: 14000, feed: 450, depth: -32.0 },
    { kind: 'drainage' as const, tool: 'T03', label: 'FREZA Ø5 ODVODNENI', rpm: 16000, feed: 520, depth: -12.0 },
    { kind: 'hinge' as const, tool: 'T04', label: 'FREZA Ø10 PANTY', rpm: 12000, feed: 380, depth: -16.0 },
  ];

  let lineNo = 10;
  const emit = (cmd: string) => {
    lines.push(`N${String(lineNo).padStart(4, '0')} ${cmd}`);
    lineNo += 10;
  };

  for (const grp of byKind) {
    const ops = snapshot.cncOperations.filter((op) => op.kind === grp.kind);
    if (ops.length === 0) continue;

    lines.push('');
    lines.push(`( --- ${grp.tool}: ${grp.label} --- )`);
    emit(`${grp.tool} M06`);
    emit(`S${grp.rpm} M03`);

    for (const op of ops) {
      lines.push(`( ${op.code}: ${op.partCs} - ${op.widthMm}x${op.heightMm} mm )`);
      if (op.kind === 'drainage' || op.kind === 'lock') {
        const x1 = op.xMm - Math.max(0, (op.widthMm - 6) * 0.5);
        const x2 = op.xMm + Math.max(0, (op.widthMm - 6) * 0.5);
        const y1 = op.yMm - Math.max(0, (op.heightMm - 6) * 0.5);
        const y2 = op.yMm + Math.max(0, (op.heightMm - 6) * 0.5);
        emit(`G00 X${x1.toFixed(2)} Y${y1.toFixed(2)} Z${safeZ.toFixed(1)}`);
        emit(`G00 Z${approachZ.toFixed(1)}`);
        emit(`G01 Z${grp.depth.toFixed(1)} F${Math.round(grp.feed * 0.6)}`);
        emit(`G01 X${x2.toFixed(2)} Y${y1.toFixed(2)} F${grp.feed}`);
        if (Math.abs(y2 - y1) > 1) {
          emit(`G01 X${x2.toFixed(2)} Y${y2.toFixed(2)}`);
          emit(`G01 X${x1.toFixed(2)} Y${y2.toFixed(2)}`);
          emit(`G01 X${x1.toFixed(2)} Y${y1.toFixed(2)}`);
        }
        emit(`G00 Z${safeZ.toFixed(1)}`);
      } else {
        emit(`G00 X${op.xMm.toFixed(2)} Y${op.yMm.toFixed(2)} Z${safeZ.toFixed(1)}`);
        emit(`G81 X${op.xMm.toFixed(2)} Y${op.yMm.toFixed(2)} Z${grp.depth.toFixed(1)} R${approachZ.toFixed(1)} F${grp.feed}`);
        emit('G80');
        emit(`G00 Z${safeZ.toFixed(1)}`);
      }
    }
  }

  lines.push('');
  emit('M05 ( STOP VRETENE )');
  emit(`G00 Z${safeZ.toFixed(1)}`);
  emit('G00 X0.00 Y0.00');
  emit('M30 ( KONEC PROGRAMU )');
  return lines.join('\n');
}

export interface StlExportResult {
  readonly byteLength: number;
  readonly triangleCount: number;
  readonly buffer: Uint8Array;
}

/**
 * Vyexportuje libovolný Three.js Object3D uzel (např. rootModelGroup sestavy zimní zahrady)
 * do binárního souboru .STL v milimetrovém měřítku 1:1.
 */
export function exportModelToStl(object3d: THREE.Object3D): StlExportResult {
  const exporter = new STLExporter();
  object3d.updateMatrixWorld(true);
  const view = exporter.parse(object3d, { binary: true });
  const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
  const triangleCount =
    view.byteLength >= 84 ? view.getUint32(80, true) : 0;

  return {
    byteLength: view.byteLength,
    triangleCount,
    buffer: bytes,
  };
}

export function downloadModelStl(
  object3d: THREE.Object3D,
  filename = 'Cortizo_Winter_Garden.stl',
): StlExportResult {
  const res = exportModelToStl(object3d);
  const arrayCopy = new Uint8Array(res.buffer.byteLength);
  arrayCopy.set(res.buffer);
  const blob = new Blob([arrayCopy], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return res;
}

export interface IzosGlassOrderSpec {
  readonly wallSpec: ReturnType<typeof resolveIzosGlassSpec>;
  readonly roofSpec: ReturnType<typeof resolveIzosGlassSpec>;
  readonly wallAreaM2: number;
  readonly roofAreaM2: number;
  readonly wallWeightKg: number;
  readonly roofWeightKg: number;
  readonly totalWeightKg: number;
  readonly summaryText: string;
}

export function exportIzosGlassOrderSpec(params: WinterGardenParams): IzosGlassOrderSpec {
  const wallSpec = resolveIzosGlassSpec(params.glassTint, params.glassType, 'wall');
  const roofSpec = resolveIzosGlassSpec(params.roofGlassTint, params.glassType, 'roof');
  const metrics = computeFootprintGeometryMetrics(params);
  const wallWeightKg = Math.round(metrics.wallGlassAreaM2 * wallSpec.weightKgM2);
  const roofWeightKg = Math.round(metrics.roofGlassAreaM2 * roofSpec.weightKgM2);
  const totalWeightKg = wallWeightKg + roofWeightKg;

  const summaryText = [
    `OBJEDNÁVKOVÝ LIST ZASKLENÍ — IZOS SKLO (ČR)`,
    `Sestava: ${params.widthMm} × ${params.depthMm} mm (H1 ${params.frontHeightMm} / H2 ${params.ridgeHeightMm} mm)`,
    ``,
    `1) STĚNOVÉ ZASKLENÍ: ${wallSpec.name}`,
    `   Složení: ${wallSpec.composition}`,
    `   Ug = ${wallSpec.ug} W/m²K | Lt = ${wallSpec.lt}% | g = ${wallSpec.g}% | Plocha ${metrics.wallGlassAreaM2} m² | Hmotnost ${wallWeightKg} kg`,
    ``,
    `2) STŘEŠNÍ ZASKLENÍ: ${roofSpec.name}`,
    `   Složení: ${roofSpec.composition}`,
    `   Ug = ${roofSpec.ug} W/m²K | Lt = ${roofSpec.lt}% | g = ${roofSpec.g}% | Plocha ${metrics.roofGlassAreaM2} m² | Hmotnost ${roofWeightKg} kg`,
    ``,
    `CELKOVÁ PLOCHA SKEL: ${Math.round((metrics.wallGlassAreaM2 + metrics.roofGlassAreaM2) * 100) / 100} m²`,
    `CELKOVÁ HMOTNOST SKEL: ${totalWeightKg} kg`,
  ].join('\n');

  return {
    wallSpec,
    roofSpec,
    wallAreaM2: metrics.wallGlassAreaM2,
    roofAreaM2: metrics.roofGlassAreaM2,
    wallWeightKg,
    roofWeightKg,
    totalWeightKg,
    summaryText,
  };
}

/**
 * Vyexportuje pouze viditelná 3D konstrukční tělesa (bez mřížky, světel, CSS2D popisků,
 * hranových překryvů LineSegments2 a gizmo helperů) do binárního .STL souboru.
 */
export async function exportSceneToBinarySTL(
  sceneGroup: THREE.Object3D,
  filename = 'Cortizo_Winter_Garden_Assembly.stl',
): Promise<{ readonly saved: boolean; readonly pathOrFilename: string; readonly triangleCount: number; readonly byteLength: number }> {
  const cleanGroup = new THREE.Group();
  sceneGroup.updateMatrixWorld(true);

  sceneGroup.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
    if (obj.userData.isBrepEdgeOverlay || obj.userData.isSectionHelper) return;
    if (obj.name.toLowerCase().includes('helper') || obj.name.toLowerCase().includes('gizmo')) return;
    const geom = obj.geometry;
    if (!geom || !geom.getAttribute('position')) return;

    const cloned = new THREE.Mesh(geom.clone(), new THREE.MeshBasicMaterial());
    cloned.geometry.applyMatrix4(obj.matrixWorld);
    cleanGroup.add(cloned);
  });

  const result = exportModelToStl(cleanGroup);

  cleanGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
      else obj.material.dispose();
    }
  });

  const saveRes = await saveFileSmart({
    defaultFilename: filename,
    content: result.buffer,
    mimeType: 'application/octet-stream',
    filters: [{ name: 'Binární STL 3D model', extensions: ['stl'] }],
  });

  return {
    saved: saveRes.saved,
    pathOrFilename: saveRes.pathOrFilename,
    triangleCount: result.triangleCount,
    byteLength: result.byteLength,
  };
}

export interface FcadProjectFile {
  readonly format: 'fcad-project';
  readonly version: '2.4';
  readonly projectName: string;
  readonly clientName: string;
  readonly params: WinterGardenParams;
  readonly userParameters: readonly UserParameterDef[];
  readonly timelineNodes: readonly FeatureTimelineItem[];
  readonly savedAtIso: string;
}

export function serializeFcadProject(
  projectName: string,
  clientName: string,
  params: WinterGardenParams,
  userParameters: readonly UserParameterDef[] = [],
  timelineNodes: readonly FeatureTimelineItem[] = [],
): string {
  const payload: FcadProjectFile = {
    format: 'fcad-project',
    version: '2.4',
    projectName,
    clientName,
    params,
    userParameters,
    timelineNodes,
    savedAtIso: new Date().toISOString(),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseFcadProject(rawJson: string): FcadProjectFile {
  const parsed = JSON.parse(rawJson) as Partial<FcadProjectFile>;
  if (!parsed || typeof parsed !== 'object' || !parsed.params || typeof parsed.params !== 'object') {
    throw new Error('Neplatný formát souboru .fcad.json — chybí parametry modelu.');
  }
  return {
    format: 'fcad-project',
    version: '2.4',
    projectName: typeof parsed.projectName === 'string' && parsed.projectName.trim() ? parsed.projectName : 'Importovaný projekt Cortizo',
    clientName: typeof parsed.clientName === 'string' ? parsed.clientName : 'B2B Investor',
    params: parsed.params,
    userParameters: Array.isArray(parsed.userParameters) ? parsed.userParameters : [],
    timelineNodes: Array.isArray(parsed.timelineNodes) ? parsed.timelineNodes : [],
    savedAtIso: typeof parsed.savedAtIso === 'string' ? parsed.savedAtIso : new Date().toISOString(),
  };
}

export async function exportCompleteOrderPackage(
  projectName: string,
  params: WinterGardenParams,
  sceneGroup: THREE.Object3D,
  dxfData?: string,
): Promise<ManufacturingFolderResult | null> {
  const izos = exportIzosGlassOrderSpec(params);
  const bomCsv = [
    'Typ;Kód;Položka;Hodnota;Jednotka;Poznámka',
    `Profil;COR-70-POST;Rohový sloupek 90°;4;ks;Výška ${params.frontHeightMm}/${params.ridgeHeightMm} mm`,
    `Profil;COR-ROOF-RAFTER;Střešní krokev 50×120 mm;${params.rafterCount};ks;Rozpětí ${params.depthMm} mm`,
    `Sklo;IZOS-WALL;${izos.wallSpec.name};${izos.wallAreaM2};m2;${izos.wallWeightKg} kg`,
    `Sklo;IZOS-ROOF;${izos.roofSpec.name};${izos.roofAreaM2};m2;${izos.roofWeightKg} kg`,
  ].join('\n');

  const safeDxf =
    dxfData ??
    [
      '0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '0', 'ENDSEC',
      '0', 'SECTION', '2', 'ENTITIES',
      dxfRect('FRAME', 0, 0, params.widthMm, params.depthMm, 7),
      dxfText('DIMS', 50, -120, 48, `CORTIZO ${params.widthMm}x${params.depthMm} mm`, 5),
      '0', 'ENDSEC', '0', 'EOF',
    ].join('\n');

  const stlGroup = new THREE.Group();
  sceneGroup.updateMatrixWorld(true);
  sceneGroup.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
    if (obj.userData.isBrepEdgeOverlay || obj.userData.isSectionHelper) return;
    const geom = obj.geometry;
    if (!geom || !geom.getAttribute('position')) return;
    const clone = new THREE.Mesh(geom.clone(), new THREE.MeshBasicMaterial());
    clone.geometry.applyMatrix4(obj.matrixWorld);
    stlGroup.add(clone);
  });
  const stlRes = exportModelToStl(stlGroup);
  stlGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
      else obj.material.dispose();
    }
  });

  return exportManufacturingFolder({
    projectName,
    bomCsv,
    izosOrderSpec: izos.summaryText,
    dxfData: safeDxf,
    stlBytes: stlRes.buffer,
  });
}

export interface Fusion360PythonExportOptions {
  readonly widthMm?: number;
  readonly heightMm?: number;
  readonly frameWidthMm?: number;
  readonly frameDepthMm?: number;
  readonly sashWidthMm?: number;
  readonly glassThicknessMm?: number;
  readonly glassClearanceMm?: number;
  readonly filename?: string;
}

export interface Fusion360PythonExportResult {
  readonly saved: boolean;
  readonly pathOrFilename: string;
  readonly byteLength: number;
  readonly script: string;
}

function estimateGlassThicknessMm(
  composition: string,
  fallbackType: WinterGardenParams['glassType'],
): number {
  let total = 0;
  const re = /(\d+(?:\.\d+)?)\s*(?:Planitherm|Clearvision|Sunergy|Stopsol|Parsol|ESG|Float|VSG|Stratobel|Matelux|Ar)/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(composition)) !== null) {
    const raw = match[1];
    if (!raw) continue;
    if (raw === '44.2') total += 8.76;
    else if (raw === '55.2') total += 10.76;
    else if (raw === '66.2') total += 12.76;
    else total += Number(raw);
  }
  if (total >= 16 && total <= 80) {
    return Math.round(total);
  }
  return fallbackType === 'double-vsg' ? 28 : 44;
}

function pyStringLiteral(value: string): string {
  return JSON.stringify(value.replace(/\r?\n/g, ' '));
}

/**
 * Vygeneruje čistý, spustitelný Python 3 skript pro Autodesk Fusion 360 API (adsk.core / adsk.fusion).
 * Dynamicky dosadí rozměry aktuální 3D sestavy a přesnou skladbu zvoleného zasklení IZOS.
 */
export function generateCortizoIzosFusion360PythonScript(
  params: WinterGardenParams,
  options: Fusion360PythonExportOptions = {},
): string {
  const wallSpec = resolveIzosGlassSpec(params.glassTint, params.glassType, 'wall');
  const roofSpec = resolveIzosGlassSpec(params.roofGlassTint, params.glassType, 'roof');

  const widthMm = Math.round(options.widthMm ?? params.widthMm);
  const heightMm = Math.round(options.heightMm ?? params.frontHeightMm);
  const depthMm = Math.round(params.depthMm);
  const ridgeHeightMm = Math.round(params.ridgeHeightMm);
  const frameWidthMm = Math.round(options.frameWidthMm ?? 70);
  const frameDepthMm = Math.round(options.frameDepthMm ?? 75);
  const sashWidthMm = Math.round(options.sashWidthMm ?? 65);
  const glassThicknessMm = Math.round(
    options.glassThicknessMm ?? estimateGlassThicknessMm(wallSpec.composition, params.glassType),
  );
  const glassClearanceMm = Math.round(options.glassClearanceMm ?? 5);

  const lines: string[] = [
    '# -*- coding: utf-8 -*-',
    '"""',
    'Cortizo & IZOS Parametric Architectural Assembly — Autodesk Fusion 360 API Script',
    `Rozměry sestavy : ${widthMm} x ${heightMm} mm (hloubka ${depthMm} mm, hřeben ${ridgeHeightMm} mm)`,
    `Stěnové sklo    : ${wallSpec.name} | ${wallSpec.composition}`,
    `Střešní sklo    : ${roofSpec.name} | ${roofSpec.composition}`,
    'Spuštění        : Shift + S -> Scripts and Add-Ins -> Scripts -> Run',
    '"""',
    'import adsk.core',
    'import adsk.fusion',
    'import traceback',
    '',
    '',
    `IZOS_WALL_NAME = ${pyStringLiteral(wallSpec.name)}`,
    `IZOS_WALL_COMPOSITION = ${pyStringLiteral(wallSpec.composition)}`,
    `IZOS_WALL_UG = ${wallSpec.ug}`,
    `IZOS_WALL_LT = ${wallSpec.lt}`,
    `IZOS_WALL_G = ${wallSpec.g}`,
    `IZOS_WALL_WEIGHT_KG_M2 = ${wallSpec.weightKgM2}`,
    '',
    `IZOS_ROOF_NAME = ${pyStringLiteral(roofSpec.name)}`,
    `IZOS_ROOF_COMPOSITION = ${pyStringLiteral(roofSpec.composition)}`,
    `IZOS_ROOF_UG = ${roofSpec.ug}`,
    `IZOS_ROOF_LT = ${roofSpec.lt}`,
    `IZOS_ROOF_G = ${roofSpec.g}`,
    `IZOS_ROOF_WEIGHT_KG_M2 = ${roofSpec.weightKgM2}`,
    '',
    `CORTIZO_FINISH = ${pyStringLiteral(params.finish.toUpperCase())}`,
    `CORTIZO_RAFTER_COUNT = ${Math.round(params.rafterCount)}`,
    `CORTIZO_SLIDER_SASHES = ${Math.round(params.frontSliderSashes)}`,
    '',
    '',
    'def add_param(user_params, name, value_mm, comment):',
    '    val_input = adsk.core.ValueInput.createByString(f"{value_mm} mm")',
    '    return user_params.add(name, val_input, "mm", comment)',
    '',
    '',
    'def create_offset_plane(comp, offset_cm):',
    '    plane_input = comp.constructionPlanes.createInput()',
    '    plane_input.setByOffset(',
    '        comp.xYConstructionPlane,',
    '        adsk.core.ValueInput.createByReal(offset_cm),',
    '    )',
    '    return comp.constructionPlanes.add(plane_input)',
    '',
    '',
    'def extrude_polygon(comp, plane, points_2d, depth_value_input, body_name):',
    '    sketch = comp.sketches.add(plane)',
    '    sketch.name = f"Skica_{body_name}"',
    '    lines = sketch.sketchCurves.sketchLines',
    '    pts = [adsk.core.Point3D.create(x, y, 0.0) for (x, y) in points_2d]',
    '    for i in range(len(pts)):',
    '        lines.addByTwoPoints(pts[i], pts[(i + 1) % len(pts)])',
    '',
    '    prof = sketch.profiles.item(0)',
    '    extrudes = comp.features.extrudeFeatures',
    '    ext_input = extrudes.createInput(',
    '        prof, adsk.fusion.FeatureOperations.NewBodyFeatureOperation',
    '    )',
    '    ext_input.setDistanceExtent(False, depth_value_input)',
    '    body = extrudes.add(ext_input).bodies.item(0)',
    '    body.name = body_name',
    '    return body',
    '',
    '',
    'def add_mitered_rect_frame(comp, plane, x0, y0, w, h, bar_w, depth_input, prefix):',
    '    """Vytvoří 4 samostatné profily s přesnými 45°/45° pokosy (lichoběžníkové čelo)."""',
    '    x1 = x0 + w',
    '    y1 = y0 + h',
    '    bars = [',
    '        (',
    '            f"{prefix}_Spodni",',
    '            [(x0, y0), (x1, y0), (x1 - bar_w, y0 + bar_w), (x0 + bar_w, y0 + bar_w)],',
    '        ),',
    '        (',
    '            f"{prefix}_Horni",',
    '            [(x0, y1), (x0 + bar_w, y1 - bar_w), (x1 - bar_w, y1 - bar_w), (x1, y1)],',
    '        ),',
    '        (',
    '            f"{prefix}_Levy",',
    '            [(x0, y0), (x0 + bar_w, y0 + bar_w), (x0 + bar_w, y1 - bar_w), (x0, y1)],',
    '        ),',
    '        (',
    '            f"{prefix}_Pravy",',
    '            [(x1, y0), (x1, y1), (x1 - bar_w, y1 - bar_w), (x1 - bar_w, y0 + bar_w)],',
    '        ),',
    '    ]',
    '    return [extrude_polygon(comp, plane, poly, depth_input, name) for name, poly in bars]',
    '',
    '',
    'def try_assign_material(app, bodies, lib_names, mat_names):',
    '    for lib_name in lib_names:',
    '        lib = app.materialLibraries.itemByName(lib_name)',
    '        if not lib:',
    '            continue',
    '        for mat_name in mat_names:',
    '            mat = lib.materials.itemByName(mat_name)',
    '            if mat:',
    '                for body in bodies:',
    '                    body.material = mat',
    '                return',
    '',
    '',
    'def run(context):',
    '    ui = None',
    '    try:',
    '        app = adsk.core.Application.get()',
    '        ui = app.userInterface',
    '',
    '        # 1. INICIALIZACE DOKUMENTU A DESIGNU',
    '        app.documents.add(adsk.core.DocumentTypes.FusionDesignDocumentType)',
    '        design = adsk.fusion.Design.cast(app.activeProduct)',
    '        design.designType = adsk.fusion.DesignTypes.ParametricDesignType',
    '        design.fusionUnitsManager.distanceDisplayUnits = (',
    '            adsk.fusion.DistanceUnits.MillimeterDistanceUnits',
    '        )',
    '        root_comp = design.rootComponent',
    '        root_comp.name = "Cortizo_IZOS_Assembly"',
    '',
    '        # =====================================================================',
    '        # FÁZE 1: UŽIVATELSKÉ PARAMETRY (svázané s aktuální 3D scénou)',
    '        # =====================================================================',
    '        user_params = design.userParameters',
    `        add_param(user_params, "Cortizo_Sirka", ${widthMm}, "Celková šířka prvku Cortizo")`,
    `        add_param(user_params, "Cortizo_Vyska", ${heightMm}, "Celková výška prvku Cortizo")`,
    `        add_param(user_params, "Cortizo_Hloubka_Sestavy", ${depthMm}, "Hloubka zimní zahrady")`,
    `        add_param(user_params, "Cortizo_Vyska_Hrebene", ${ridgeHeightMm}, "Výška hřebene u domu")`,
    `        add_param(user_params, "Cortizo_Ram_Sirka", ${frameWidthMm}, "Pohledová šířka rámu Cortizo")`,
    `        add_param(user_params, "Cortizo_Ram_Hloubka", ${frameDepthMm}, "Stavební hloubka rámu Cortizo")`,
    `        add_param(user_params, "Cortizo_Kridlo_Sirka", ${sashWidthMm}, "Pohledová šířka křídla Cortizo")`,
    `        add_param(user_params, "Cortizo_Sklo_Tloustka", ${glassThicknessMm}, f"Tloušťka skla {IZOS_WALL_NAME}")`,
    `        add_param(user_params, "Cortizo_Sklo_Vule", ${glassClearanceMm}, "Obvodová vůle pro uložení skla")`,
    '',
    '        # Interní jednotky Fusion 360 API jsou v centimetrech (1 cm = 10 mm)',
    '        w = user_params.itemByName("Cortizo_Sirka").value',
    '        h = user_params.itemByName("Cortizo_Vyska").value',
    '        fw = user_params.itemByName("Cortizo_Ram_Sirka").value',
    '        fd = user_params.itemByName("Cortizo_Ram_Hloubka").value',
    '        kw = user_params.itemByName("Cortizo_Kridlo_Sirka").value',
    '        gt = user_params.itemByName("Cortizo_Sklo_Tloustka").value',
    '        gc = user_params.itemByName("Cortizo_Sklo_Vule").value',
    '',
    '        sash_gap = 0.5       # 5 mm funkční spára mezi rámem a křídlem',
    '        sash_depth = max(3.0, fd - 0.8)',
    '        rebate_bite = 1.5    # 15 mm hloubka zasklívací polodrážky',
    '        bead_w = 1.6         # 16 mm pohledová šířka zasklívací lišty',
    '        bead_d = 1.8         # 18 mm hloubka zasklívací lišty',
    '        epdm_t = 0.4         # 4 mm tloušťka EPDM těsnění',
    '        epdm_d = 0.8         # 8 mm hloubka EPDM těsnění',
    '',
    '        # =====================================================================',
    '        # FÁZE 2: STRUKTURA SESTAVY (Assembly Tree)',
    '        # =====================================================================',
    '        sub_names = [',
    '            "01_Ram_Sestava",',
    '            "02_Kridlo_Sestava",',
    '            "03_Zasklivaci_Listy",',
    '            "04_EPDM_Tesneni",',
    '            "05_Izolacni_Sklo",',
    '            "06_Spojovaci_Material",',
    '        ]',
    '        sub_comps = {}',
    '        for name in sub_names:',
    '            occ = root_comp.occurrences.addNewComponent(adsk.core.Matrix3D.create())',
    '            occ.component.name = name',
    '            sub_comps[name] = occ.component',
    '',
    '        # =====================================================================',
    '        # FÁZE 3: DUTÝ RÁM (4× 45° pokos) A VNITŘNÍ KŘÍDLO (4× 45° pokos)',
    '        # =====================================================================',
    '        ram_comp = sub_comps["01_Ram_Sestava"]',
    '        ram_bodies = add_mitered_rect_frame(',
    '            ram_comp,',
    '            ram_comp.xYConstructionPlane,',
    '            0.0,',
    '            0.0,',
    '            w,',
    '            h,',
    '            fw,',
    '            adsk.core.ValueInput.createByString("Cortizo_Ram_Hloubka"),',
    '            "Profil_Ram_Cortizo",',
    '        )',
    '',
    '        sash_x0 = fw + sash_gap',
    '        sash_y0 = fw + sash_gap',
    '        sash_w = max(2.0 * kw + 10.0, w - 2.0 * (fw + sash_gap))',
    '        sash_h = max(2.0 * kw + 10.0, h - 2.0 * (fw + sash_gap))',
    '        sash_z = (fd - sash_depth) * 0.5',
    '',
    '        kridlo_comp = sub_comps["02_Kridlo_Sestava"]',
    '        sash_plane = create_offset_plane(kridlo_comp, sash_z)',
    '        kridlo_bodies = add_mitered_rect_frame(',
    '            kridlo_comp,',
    '            sash_plane,',
    '            sash_x0,',
    '            sash_y0,',
    '            sash_w,',
    '            sash_h,',
    '            kw,',
    '            adsk.core.ValueInput.createByReal(sash_depth),',
    '            "Profil_Kridlo_Cortizo",',
    '        )',
    '',
    '        inner_x0 = sash_x0 + kw',
    '        inner_y0 = sash_y0 + kw',
    '        inner_w = sash_w - 2.0 * kw',
    '        inner_h = sash_h - 2.0 * kw',
    '',
    '        # =====================================================================',
    '        # FÁZE 4: ZASKLÍVACÍ LIŠTY (90°/90°), EPDM TĚSNĚNÍ A IZOLAČNÍ SKLO IZOS',
    '        # =====================================================================',
    '        glass_z = (fd - gt) * 0.5',
    '        glass_overlap = max(0.0, rebate_bite - gc)',
    '        gx0 = inner_x0 - glass_overlap',
    '        gy0 = inner_y0 - glass_overlap',
    '        gw = inner_w + 2.0 * glass_overlap',
    '        gh = inner_h + 2.0 * glass_overlap',
    '',
    '        sklo_comp = sub_comps["05_Izolacni_Sklo"]',
    '        glass_plane = create_offset_plane(sklo_comp, glass_z)',
    '        sklo_body = extrude_polygon(',
    '            sklo_comp,',
    '            glass_plane,',
    '            [(gx0, gy0), (gx0 + gw, gy0), (gx0 + gw, gy0 + gh), (gx0, gy0 + gh)],',
    '            adsk.core.ValueInput.createByString("Cortizo_Sklo_Tloustka"),',
    '            "IZOS_Izolacni_Sklo",',
    '        )',
    '',
    '        listy_comp = sub_comps["03_Zasklivaci_Listy"]',
    '        bead_plane = create_offset_plane(listy_comp, glass_z + gt)',
    '        bead_d_in = adsk.core.ValueInput.createByReal(bead_d)',
    '        bead_bodies = [',
    '            extrude_polygon(',
    '                listy_comp,',
    '                bead_plane,',
    '                [',
    '                    (inner_x0, inner_y0),',
    '                    (inner_x0 + inner_w, inner_y0),',
    '                    (inner_x0 + inner_w, inner_y0 + bead_w),',
    '                    (inner_x0, inner_y0 + bead_w),',
    '                ],',
    '                bead_d_in,',
    '                "Zasklivaci_Lista_Spodni",',
    '            ),',
    '            extrude_polygon(',
    '                listy_comp,',
    '                bead_plane,',
    '                [',
    '                    (inner_x0, inner_y0 + inner_h - bead_w),',
    '                    (inner_x0 + inner_w, inner_y0 + inner_h - bead_w),',
    '                    (inner_x0 + inner_w, inner_y0 + inner_h),',
    '                    (inner_x0, inner_y0 + inner_h),',
    '                ],',
    '                bead_d_in,',
    '                "Zasklivaci_Lista_Horni",',
    '            ),',
    '            extrude_polygon(',
    '                listy_comp,',
    '                bead_plane,',
    '                [',
    '                    (inner_x0, inner_y0 + bead_w),',
    '                    (inner_x0 + bead_w, inner_y0 + bead_w),',
    '                    (inner_x0 + bead_w, inner_y0 + inner_h - bead_w),',
    '                    (inner_x0, inner_y0 + inner_h - bead_w),',
    '                ],',
    '                bead_d_in,',
    '                "Zasklivaci_Lista_Leva",',
    '            ),',
    '            extrude_polygon(',
    '                listy_comp,',
    '                bead_plane,',
    '                [',
    '                    (inner_x0 + inner_w - bead_w, inner_y0 + bead_w),',
    '                    (inner_x0 + inner_w, inner_y0 + bead_w),',
    '                    (inner_x0 + inner_w, inner_y0 + inner_h - bead_w),',
    '                    (inner_x0 + inner_w - bead_w, inner_y0 + inner_h - bead_w),',
    '                ],',
    '                bead_d_in,',
    '                "Zasklivaci_Lista_Prava",',
    '            ),',
    '        ]',
    '',
    '        epdm_comp = sub_comps["04_EPDM_Tesneni"]',
    '        epdm_ext_plane = create_offset_plane(epdm_comp, max(0.0, glass_z - epdm_d))',
    '        epdm_int_plane = create_offset_plane(epdm_comp, glass_z + gt)',
    '        epdm_d_in = adsk.core.ValueInput.createByReal(epdm_d)',
    '        epdm_bodies = []',
    '        for tag, pl in (("Vnejsi", epdm_ext_plane), ("Vnitrni", epdm_int_plane)):',
    '            epdm_bodies.extend(',
    '                add_mitered_rect_frame(',
    '                    epdm_comp,',
    '                    pl,',
    '                    inner_x0,',
    '                    inner_y0,',
    '                    inner_w,',
    '                    inner_h,',
    '                    epdm_t,',
    '                    epdm_d_in,',
    '                    f"EPDM_{tag}",',
    '                )',
    '            )',
    '',
    '        # =====================================================================',
    '        # FÁZE 5: 4 ROHOVÉ HLINÍKOVÉ L-SPOJKY V UZLECH RÁMU',
    '        # =====================================================================',
    '        spoj_comp = sub_comps["06_Spojovaci_Material"]',
    '        cleat_plane = create_offset_plane(spoj_comp, 1.0)',
    '        cleat_arm = 5.5',
    '        cleat_t = 1.6',
    '        cleat_d_in = adsk.core.ValueInput.createByReal(max(2.0, fd - 2.0))',
    '        inset = 1.2',
    '        corners = [',
    '            (',
    '                "01_BL",',
    '                [',
    '                    (inset, inset),',
    '                    (inset + cleat_arm, inset),',
    '                    (inset + cleat_arm, inset + cleat_t),',
    '                    (inset + cleat_t, inset + cleat_t),',
    '                    (inset + cleat_t, inset + cleat_arm),',
    '                    (inset, inset + cleat_arm),',
    '                ],',
    '            ),',
    '            (',
    '                "02_BR",',
    '                [',
    '                    (w - inset, inset),',
    '                    (w - inset, inset + cleat_arm),',
    '                    (w - inset - cleat_t, inset + cleat_arm),',
    '                    (w - inset - cleat_t, inset + cleat_t),',
    '                    (w - inset - cleat_arm, inset + cleat_t),',
    '                    (w - inset - cleat_arm, inset),',
    '                ],',
    '            ),',
    '            (',
    '                "03_TR",',
    '                [',
    '                    (w - inset, h - inset),',
    '                    (w - inset - cleat_arm, h - inset),',
    '                    (w - inset - cleat_arm, h - inset - cleat_t),',
    '                    (w - inset - cleat_t, h - inset - cleat_t),',
    '                    (w - inset - cleat_t, h - inset - cleat_arm),',
    '                    (w - inset, h - inset - cleat_arm),',
    '                ],',
    '            ),',
    '            (',
    '                "04_TL",',
    '                [',
    '                    (inset, h - inset),',
    '                    (inset, h - inset - cleat_arm),',
    '                    (inset + cleat_t, h - inset - cleat_arm),',
    '                    (inset + cleat_t, h - inset - cleat_t),',
    '                    (inset + cleat_arm, h - inset - cleat_t),',
    '                    (inset + cleat_arm, h - inset),',
    '                ],',
    '            ),',
    '        ]',
    '        cleat_bodies = [',
    '            extrude_polygon(',
    '                spoj_comp, cleat_plane, poly, cleat_d_in, f"Rohova_Spojka_L_{label}"',
    '            )',
    '            for label, poly in corners',
    '        ]',
    '',
    '        # Přiřazení fyzikálních materiálů (Glass / Aluminum / Rubber)',
    '        try_assign_material(',
    '            app,',
    '            [sklo_body],',
    '            ["Autodesk Material Library", "Fusion 360 Material Library"],',
    '            ["Glass", "Glass - Clear"],',
    '        )',
    '        try_assign_material(',
    '            app,',
    '            ram_bodies + kridlo_bodies + bead_bodies + cleat_bodies,',
    '            ["Autodesk Material Library", "Fusion 360 Material Library"],',
    '            ["Aluminum", "Aluminum - Anodized Glossy (Grey)"],',
    '        )',
    '        try_assign_material(',
    '            app,',
    '            epdm_bodies,',
    '            ["Autodesk Material Library", "Fusion 360 Material Library"],',
    '            ["Rubber", "Rubber - Soft"],',
    '        )',
    '',
    '        # =====================================================================',
    '        # FÁZE 6: VÝROBNÍ BOM & OBJEDNÁVKOVÝ LIST DO IZOSu',
    '        # =====================================================================',
    '        w_mm = w * 10.0',
    '        h_mm = h * 10.0',
    '        sash_w_mm = sash_w * 10.0',
    '        sash_h_mm = sash_h * 10.0',
    '        bead_h_len_mm = inner_w * 10.0',
    '        bead_v_len_mm = (inner_h - 2.0 * bead_w) * 10.0',
    '        glass_w_mm = gw * 10.0',
    '        glass_h_mm = gh * 10.0',
    '        glass_t_mm = gt * 10.0',
    '        glass_area_m2 = (glass_w_mm * glass_h_mm) / 1_000_000.0',
    '        glass_weight_kg = glass_area_m2 * IZOS_WALL_WEIGHT_KG_M2',
    '        glazing_perim_m = (2.0 * (inner_w + inner_h) * 10.0) / 1000.0',
    '        frame_perim_m = (2.0 * (w_mm + h_mm)) / 1000.0',
    '',
    '        bom_report = (',
    '            "=====================================================================\\n"',
    '            "CORTIZO & IZOS - VÝROBNÍ BOM A NÁŘEZOVÝ PLÁN\\n"',
    '            "=====================================================================\\n"',
    '            f"Povrchová úprava: {CORTIZO_FINISH} | Krokve: {CORTIZO_RAFTER_COUNT} ks | Křídla posuv: {CORTIZO_SLIDER_SASHES} ks\\n"',
    '            "\\n1. NÁŘEZOVÝ PLÁN HLINÍKOVÝCH PROFILŮ (DÍLNA):\\n"',
    '            f"   - Rám H/S             : 2 ks | Délka: {w_mm:.1f} mm | Úhly: 45° / 45°\\n"',
    '            f"   - Rám L/P             : 2 ks | Délka: {h_mm:.1f} mm | Úhly: 45° / 45°\\n"',
    '            f"   - Křídlo H/S          : 2 ks | Délka: {sash_w_mm:.1f} mm | Úhly: 45° / 45°\\n"',
    '            f"   - Křídlo L/P          : 2 ks | Délka: {sash_h_mm:.1f} mm | Úhly: 45° / 45°\\n"',
    '            f"   - Zasklívací lišta H/S: 2 ks | Délka: {bead_h_len_mm:.1f} mm | Úhly: 90° / 90°\\n"',
    '            f"   - Zasklívací lišta L/P: 2 ks | Délka: {bead_v_len_mm:.1f} mm | Úhly: 90° / 90°\\n"',
    '            "\\n2. OBJEDNÁVKA ZASKLENÍ (IZOS):\\n"',
    '            f"   - Stěnové sklo        : {IZOS_WALL_NAME}\\n"',
    '            f"   - Skladba stěny       : {IZOS_WALL_COMPOSITION}\\n"',
    '            f"   - Rozměr skla (čistý) : {glass_w_mm:.1f} mm x {glass_h_mm:.1f} mm x {glass_t_mm:.1f} mm\\n"',
    '            f"   - Parametry           : Ug={IZOS_WALL_UG} W/m2K | Lt={IZOS_WALL_LT}% | g={IZOS_WALL_G}%\\n"',
    '            f"   - Plocha / Hmotnost   : {glass_area_m2:.2f} m2 / {glass_weight_kg:.1f} kg\\n"',
    '            f"   - Střešní sklo (ref.) : {IZOS_ROOF_NAME}\\n"',
    '            f"   - Skladba střechy     : {IZOS_ROOF_COMPOSITION}\\n"',
    '            "\\n3. TĚSNĚNÍ A PRYŽE (EPDM):\\n"',
    '            f"   - Zasklívací vnější EPDM    : {glazing_perim_m:.2f} m\\n"',
    '            f"   - Zasklívací vnitřní EPDM   : {glazing_perim_m:.2f} m\\n"',
    '            f"   - Dorazové/středové těsnění : {frame_perim_m:.2f} m\\n"',
    '            "\\n4. SPOJOVACÍ MATERIÁL A DOPLŇKY:\\n"',
    '            "   - Hliníková rohová spojka (L-rohovník): 4 ks\\n"',
    '            "   - Spojovací kolíky / nerezové šrouby  : 16 ks\\n"',
    '            "   - Odvodňovací krytky rámu             : 2 ks\\n"',
    '            "====================================================================="',
    '        )',
    '',
    '        print(bom_report)',
    '        ui.messageBox(bom_report, "Cortizo & IZOS - BOM a objednávka skel")',
    '',
    '    except Exception:',
    '        if ui:',
    '            ui.messageBox(',
    '                f"Chyba při generování sestavy Cortizo & IZOS:\\n{traceback.format_exc()}"',
    '            )',
    '',
  ];

  return lines.join('\n');
}

/**
 * Vygeneruje a rovnou stáhne čistý soubor `Cortizo_IZOS_Assembly.py` pro Autodesk Fusion 360 API.
 */
export async function exportFusion360PythonScript(
  params: WinterGardenParams,
  options: Fusion360PythonExportOptions = {},
): Promise<Fusion360PythonExportResult> {
  const filename = options.filename ?? 'Cortizo_IZOS_Assembly.py';
  const script = generateCortizoIzosFusion360PythonScript(params, options);
  const saveRes = await saveFileSmart({
    defaultFilename: filename,
    content: script,
    mimeType: 'text/x-python;charset=utf-8',
    filters: [{ name: 'Autodesk Fusion 360 Python Script', extensions: ['py'] }],
  });

  return {
    saved: saveRes.saved,
    pathOrFilename: saveRes.pathOrFilename,
    byteLength: new TextEncoder().encode(script).byteLength,
    script,
  };
}


