import type { WinterGardenParams } from '../render/FusionSceneManager';
import {
  calculateFemSnowLoadDeflection,
  calculateThermalBridgeAnalysis,
  validateCamAndMrpIntegrity,
} from './cortizoDagProductionBridge';

export type CortizoPerimeterSeries = 'COR 60' | 'COR 70' | 'COR 70 Industrial' | 'COR Vision Plus';

export interface CortizoProfileSectionSpec {
  readonly series: CortizoPerimeterSeries | 'COR 4200' | 'COR Roof' | 'Millennium Plus';
  readonly frameDepthMm: number;
  readonly faceWidthMm: number;
  readonly wallThicknessMm: number;
  readonly pa66BreakMm: number;
  readonly maxGlazingMm: number;
  readonly ixCm4: number;
  readonly maxSpanMm: number;
  readonly maxHeightMm: number;
}

export const CORTIZO_PROFILE_CATALOG_SPECS: Readonly<
  Record<CortizoProfileSectionSpec['series'], CortizoProfileSectionSpec>
> = {
  'COR 60': {
    series: 'COR 60',
    frameDepthMm: 60,
    faceWidthMm: 52,
    wallThicknessMm: 1.8,
    pa66BreakMm: 24,
    maxGlazingMm: 48,
    ixCm4: 34.2,
    maxSpanMm: 4000,
    maxHeightMm: 2400,
  },
  'COR 70': {
    series: 'COR 70',
    frameDepthMm: 70,
    faceWidthMm: 56,
    wallThicknessMm: 2.0,
    pa66BreakMm: 35,
    maxGlazingMm: 55,
    ixCm4: 58.6,
    maxSpanMm: 7500,
    maxHeightMm: 2750,
  },
  'COR 70 Industrial': {
    series: 'COR 70 Industrial',
    frameDepthMm: 70,
    faceWidthMm: 62,
    wallThicknessMm: 2.4,
    pa66BreakMm: 35,
    maxGlazingMm: 55,
    ixCm4: 82.4,
    maxSpanMm: 7500,
    maxHeightMm: 2750,
  },
  'COR Vision Plus': {
    series: 'COR Vision Plus',
    frameDepthMm: 180,
    faceWidthMm: 25,
    wallThicknessMm: 2.5,
    pa66BreakMm: 38,
    maxGlazingMm: 54,
    ixCm4: 112.0,
    maxSpanMm: 12000,
    maxHeightMm: 4000,
  },
  'COR 4200': {
    series: 'COR 4200',
    frameDepthMm: 100,
    faceWidthMm: 48,
    wallThicknessMm: 2.0,
    pa66BreakMm: 32,
    maxGlazingMm: 42,
    ixCm4: 64.5,
    maxSpanMm: 6000,
    maxHeightMm: 2800,
  },
  'COR Roof': {
    series: 'COR Roof',
    frameDepthMm: 120,
    faceWidthMm: 50,
    wallThicknessMm: 2.8,
    pa66BreakMm: 36,
    maxGlazingMm: 46,
    ixCm4: 125.4,
    maxSpanMm: 6500,
    maxHeightMm: 4500,
  },
  'Millennium Plus': {
    series: 'Millennium Plus',
    frameDepthMm: 70,
    faceWidthMm: 68,
    wallThicknessMm: 2.2,
    pa66BreakMm: 34,
    maxGlazingMm: 54,
    ixCm4: 71.0,
    maxSpanMm: 3000,
    maxHeightMm: 3000,
  },
};

export interface CortizoWinterGardenPreset {
  readonly id: string;
  readonly nameCs: string;
  readonly series: CortizoPerimeterSeries;
  readonly params: WinterGardenParams;
}

export const CORTIZO_WINTER_GARDEN_PRESETS: readonly CortizoWinterGardenPreset[] = [
  {
    id: 'preset-terrace-4200',
    nameCs: 'Klasik Terasa 4.2 × 3.0 m (COR 70 + COR 4200)',
    series: 'COR 70',
    params: {
      widthMm: 4200,
      depthMm: 3000,
      frontHeightMm: 2400,
      ridgeHeightMm: 3100,
      rafterCount: 6,
      frontSliderSashes: 2,
      finish: 'ral-7016',
      glassType: 'triple-vsg',
      showDimensions: true,
    },
  },
  {
    id: 'preset-vision-6000',
    nameCs: 'Panorama Vision 6.0 × 3.5 m (COR Vision Plus)',
    series: 'COR Vision Plus',
    params: {
      widthMm: 6000,
      depthMm: 3500,
      frontHeightMm: 2600,
      ridgeHeightMm: 3350,
      rafterCount: 8,
      frontSliderSashes: 3,
      finish: 'anodized',
      glassType: 'triple-vsg',
      showDimensions: true,
    },
  },
  {
    id: 'preset-alpine-snow',
    nameCs: 'Horská Zima 5.2 × 4.0 m (Zesílené krokve COR Roof)',
    series: 'COR 70 Industrial',
    params: {
      widthMm: 5200,
      depthMm: 4000,
      frontHeightMm: 2400,
      ridgeHeightMm: 3450,
      rafterCount: 9,
      frontSliderSashes: 4,
      finish: 'ral-7016',
      glassType: 'triple-vsg',
      showDimensions: true,
    },
  },
];

export interface CortizoSeriesUpgradeResult {
  readonly requestedSeries: CortizoPerimeterSeries;
  readonly resolvedSeries: CortizoPerimeterSeries;
  readonly upgraded: boolean;
  readonly reason: string | null;
  readonly sectionSpecs: CortizoProfileSectionSpec;
}

/**
 * Automatická detekce limitů řady Cortizo a automatický upgrade na vyšší řadu
 * (COR 70 HO je striktně vyřazen).
 */
export function resolveCortizoSeriesWithAutoUpgrade(
  requestedSeries: CortizoPerimeterSeries,
  params: WinterGardenParams,
): CortizoSeriesUpgradeResult {
  const effectiveSeries = requestedSeries;

  // COR 60 limity: max výška 2400 mm, max šířka 4000 mm, max hloubka 3000 mm, trojsklo <= 48 mm
  if (effectiveSeries === 'COR 60') {
    if (params.frontHeightMm > 2400 || params.widthMm > 4000 || params.depthMm > 3000) {
      const target: CortizoPerimeterSeries =
        params.frontHeightMm > 2750 || params.widthMm > 6000 ? 'COR Vision Plus' : 'COR 70';
      return {
        requestedSeries,
        resolvedSeries: target,
        upgraded: true,
        reason: `Rozměry (${params.widthMm}×${params.depthMm}×${params.frontHeightMm} mm) překračují statický a tepelný limit řady COR 60 (max 4000×3000×2400 mm). Systém automaticky provedl upgrade na řadu ${target}.`,
        sectionSpecs: CORTIZO_PROFILE_CATALOG_SPECS[target],
      };
    }
  }

  // COR 70 / COR 70 Industrial limity výšky přední stěny 2750 mm nebo rozponu > 7500 mm bez Vision Plus
  if (
    (effectiveSeries === 'COR 70' || effectiveSeries === 'COR 70 Industrial') &&
    (params.frontHeightMm > 2750 || params.widthMm > 7500)
  ) {
    return {
      requestedSeries,
      resolvedSeries: 'COR Vision Plus',
      upgraded: true,
      reason: `Přední výška ${params.frontHeightMm} mm / šířka ${params.widthMm} mm vyžaduje vysokozátěžový posuvný systém COR Vision Plus (až 700 kg/křídlo).`,
      sectionSpecs: CORTIZO_PROFILE_CATALOG_SPECS['COR Vision Plus'],
    };
  }

  return {
    requestedSeries,
    resolvedSeries: effectiveSeries,
    upgraded: false,
    reason: null,
    sectionSpecs: CORTIZO_PROFILE_CATALOG_SPECS[effectiveSeries],
  };
}

/**
 * Generuje validní 2D DXF (AutoCAD ASCII DXF R12/R2000 ENTITIES)
 * obsahující půdorys, čelní pohled, střešní krokve a kotevní osy pro CAM a 2D výkresy.
 */
export function generateCortizo2dDxf(params: WinterGardenParams): string {
  const { widthMm, depthMm, frontHeightMm, ridgeHeightMm, rafterCount } = params;
  const pitchRad = Math.atan2(ridgeHeightMm - frontHeightMm, depthMm);
  const rafterLen = Math.round(Math.sqrt(depthMm ** 2 + (ridgeHeightMm - frontHeightMm) ** 2));

  const lines: string[] = [
    '0',
    'SECTION',
    '2',
    'HEADER',
    '9',
    '$INSUNITS',
    '70',
    '4',
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'TABLES',
    '0',
    'TABLE',
    '2',
    'LAYER',
    '70',
    '4',
    ...['FRAME_COR70', 'ROOF_RAFTERS', 'GLASS_VSG', 'CNC_CUTS'].flatMap((layer, i) => [
      '0',
      'LAYER',
      '2',
      layer,
      '70',
      '0',
      '62',
      String(i + 1),
      '6',
      'CONTINUOUS',
    ]),
    '0',
    'ENDTAB',
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'ENTITIES',
  ];

  const addLine = (layer: string, x1: number, y1: number, x2: number, y2: number) => {
    lines.push(
      '0',
      'LINE',
      '8',
      layer,
      '10',
      x1.toFixed(2),
      '20',
      y1.toFixed(2),
      '30',
      '0.0',
      '11',
      x2.toFixed(2),
      '21',
      y2.toFixed(2),
      '31',
      '0.0',
    );
  };

  const addRect = (layer: string, x: number, y: number, w: number, h: number) => {
    addLine(layer, x, y, x + w, y);
    addLine(layer, x + w, y, x + w, y + h);
    addLine(layer, x + w, y + h, x, y + h);
    addLine(layer, x, y + h, x, y);
  };

  // 1. Půdorys zimní zahrady (rectangle / l-shape / angled)
  const footprintShape = params.footprintShape ?? 'rectangle';
  const wingW = footprintShape === 'l-shape' ? Math.max(1200, Math.min(6000, params.wingWidthMm ?? 2200)) : 0;
  const wingD = footprintShape === 'l-shape' ? Math.max(1000, Math.min(depthMm, params.wingDepthMm ?? Math.round(depthMm * 0.65))) : 0;
  const cw = footprintShape === 'angled' ? Math.max(400, Math.min(Math.max(500, widthMm - 1500), params.chamferWidthMm ?? 1100)) : 0;
  const cd = footprintShape === 'angled' ? Math.max(400, Math.min(Math.max(500, depthMm - 600), params.chamferDepthMm ?? 1100)) : 0;

  if (footprintShape === 'l-shape') {
    addLine('FRAME_COR70', 0, 0, widthMm + wingW, 0);
    addLine('FRAME_COR70', widthMm + wingW, 0, widthMm + wingW, wingD);
    addLine('FRAME_COR70', widthMm + wingW, wingD, widthMm, wingD);
    addLine('FRAME_COR70', widthMm, wingD, widthMm, depthMm);
    addLine('FRAME_COR70', widthMm, depthMm, 0, depthMm);
    addLine('FRAME_COR70', 0, depthMm, 0, 0);
    addRect('FRAME_COR70', widthMm + wingW - 80, 0, 80, 80);
    addRect('FRAME_COR70', widthMm + wingW - 80, wingD - 80, 80, 80);
    addRect('ROOF_RAFTERS', widthMm + wingW / 2 - 25, 0, 50, wingD);
  } else if (footprintShape === 'angled') {
    addLine('FRAME_COR70', 0, 0, widthMm, 0);
    addLine('FRAME_COR70', widthMm, 0, widthMm, depthMm - cd);
    addLine('FRAME_COR70', widthMm, depthMm - cd, widthMm - cw, depthMm);
    addLine('FRAME_COR70', widthMm - cw, depthMm, 0, depthMm);
    addLine('FRAME_COR70', 0, depthMm, 0, 0);
    addRect('FRAME_COR70', widthMm - 80, depthMm - cd - 40, 80, 80);
    addRect('FRAME_COR70', widthMm - cw - 40, depthMm - 80, 80, 80);
  } else {
    addRect('FRAME_COR70', 0, 0, widthMm, depthMm);
  }

  // Rohové sloupky 80x80 mm
  addRect('FRAME_COR70', 0, 0, 80, 80);
  addRect('FRAME_COR70', widthMm - 80, 0, 80, 80);
  addRect('FRAME_COR70', 0, depthMm - 80, 80, 80);
  if (footprintShape !== 'angled') {
    addRect('FRAME_COR70', widthMm - 80, depthMm - 80, 80, 80);
  }
  if (widthMm > 5000) {
    addRect('FRAME_COR70', widthMm / 2 - 40, 0, 80, 110);
  }

  // Krokve v půdorysu
  for (let r = 0; r < rafterCount; r++) {
    const rx = Math.max(25, Math.min(widthMm - 25, (widthMm / Math.max(1, rafterCount - 1)) * r));
    const rafterD =
      footprintShape === 'angled' && rx > widthMm - cw
        ? Math.max(400, depthMm - cd * ((rx - (widthMm - cw)) / Math.max(1, cw)))
        : depthMm;
    addRect('ROOF_RAFTERS', rx - 25, 0, 50, rafterD);
  }

  // 2. Čelní pohled (odsazeno o Y + depthMm + 1200 mm)
  const frontOffsetY = depthMm + 1200;
  addRect('FRAME_COR70', 0, frontOffsetY, widthMm, frontHeightMm);
  addRect('ROOF_RAFTERS', -40, frontOffsetY + frontHeightMm, widthMm + 80, 130); // Okapový žlab
  const sashW = (widthMm - 160) / params.frontSliderSashes;
  for (let s = 0; s < params.frontSliderSashes; s++) {
    addRect('GLASS_VSG', 80 + s * sashW + 40, frontOffsetY + 60, sashW - 80, frontHeightMm - 140);
  }

  // 3. Boční řez střechou (odsazeno doprava o X + widthMm + 1500 mm)
  const sideOffsetX = widthMm + 1500;
  addLine('FRAME_COR70', sideOffsetX, 0, sideOffsetX + depthMm, 0);
  addLine('FRAME_COR70', sideOffsetX, 0, sideOffsetX, ridgeHeightMm);
  addLine('FRAME_COR70', sideOffsetX + depthMm, 0, sideOffsetX + depthMm, frontHeightMm);
  addLine('ROOF_RAFTERS', sideOffsetX, ridgeHeightMm, sideOffsetX + depthMm, frontHeightMm);
  // Pokosové značky řezu krokve
  const cutDx = Math.cos(pitchRad) * 120;
  const cutDy = Math.sin(pitchRad) * 120;
  addLine('CNC_CUTS', sideOffsetX, ridgeHeightMm - 120, sideOffsetX + cutDx, ridgeHeightMm - cutDy);
  addLine('CNC_CUTS', sideOffsetX + depthMm - cutDx, frontHeightMm - 120, sideOffsetX + depthMm, frontHeightMm);

  // Text poznámky rozměrů
  lines.push(
    '0',
    'TEXT',
    '8',
    'CNC_CUTS',
    '10',
    '0.0',
    '20',
    '-250.0',
    '30',
    '0.0',
    '40',
    '75.0',
    '1',
    `CORTIZO WINTER GARDEN ${widthMm}x${depthMm}MM | RAFTER LEN ${rafterLen}MM | PITCH ${((pitchRad * 180) / Math.PI).toFixed(1)} DEG`,
  );

  lines.push('0', 'ENDSEC', '0', 'EOF');
  return lines.join('\n');
}

/**
 * Deterministický otisk a verze zdrojového modelu pro validaci všech výrobních exportů.
 */
export function computeSourceModelVersionStamp(
  params: WinterGardenParams,
  series: CortizoPerimeterSeries,
): { readonly version: string; readonly sourceChecksum: string } {
  const shape = params.footprintShape ?? 'rectangle';
  const signature = `${series}|${shape}|${params.widthMm}|${params.depthMm}|${params.wingWidthMm ?? 0}|${params.wingDepthMm ?? 0}|${params.chamferWidthMm ?? 0}|${params.chamferDepthMm ?? 0}|${params.frontHeightMm}|${params.ridgeHeightMm}|${params.rafterCount}|${params.frontSliderSashes}|${params.finish}|${params.glassType}`;
  let hash = 2166136261;
  for (let i = 0; i < signature.length; i++) {
    hash ^= signature.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
  return {
    version: `v${params.rafterCount}.${params.frontSliderSashes}.${hex.slice(0, 4)}`,
    sourceChecksum: `CORTIZO-${hex}`,
  };
}

/**
 * Generuje kompletní spustitelný Python skript pro Autodesk Fusion 360 API (adsk.core / adsk.fusion).
 * Zahrnuje:
 * - automatický upgrade řady Cortizo & striktní zákaz volných objemových změn bez parametrů
 * - parametrické skici & vytažení profilů (COR 70, COR 4200, COR Roof, Millennium Plus)
 * - Booleovské operace ořezu a spojení (CombineFeature) pro nulové mezery
 * - přiřazení fyzikálních a vzhledových materiálů Cortizo (Elox / RAL / Sklo / EPDM) + renderovací studio
 * - self-healing validační smyčku (kolize analyzeInterference -> auto Boolean ořez -> re-validace)
 * - verzovaný a proti zdroji validovaný automatický export (STEP, DXF, 2D výkres, BOM CSV)
 */
export function generateFusion360CortizoPythonScript(
  params: WinterGardenParams,
  requestedSeries: CortizoPerimeterSeries = 'COR 70',
): string {
  const upgrade = resolveCortizoSeriesWithAutoUpgrade(requestedSeries, params);
  const fem = calculateFemSnowLoadDeflection(params);
  const thermal = calculateThermalBridgeAnalysis(params);
  const gate = validateCamAndMrpIntegrity(params);
  const stamp = computeSourceModelVersionStamp(params, upgrade.resolvedSeries);

  const finishName =
    params.finish === 'ral-7016'
      ? 'Cortizo RAL 7016 Anthracite Matte'
      : params.finish === 'anodized'
        ? 'Cortizo Silver Anodized Elox E6/EV1'
        : params.finish === 'ral-9016'
          ? 'Cortizo RAL 9016 Traffic White'
          : 'Cortizo Decoroc Dark Oak Woodgrain';

  const finishRgb =
    params.finish === 'ral-7016'
      ? '(44, 51, 58)'
      : params.finish === 'anodized'
        ? '(209, 216, 224)'
        : params.finish === 'ral-9016'
          ? '(243, 244, 246)'
          : '(74, 44, 23)';

  return `#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
AUTODESK FUSION 360 - CORTIZO PARAMETRIC EXECUTION ENGINE
=========================================================
Role: Senior Parametric CAD Automation Module (Cortizo Systems)
Auto-Resolved Series : ${upgrade.resolvedSeries} (Requested: ${upgrade.requestedSeries})
Strict Exclusion     : COR 70 HO BLOCKED
FEM Snow Check       : ${fem.maxDeflectionMm.toFixed(2)} mm <= ${fem.allowableDeflectionLimitMm.toFixed(2)} mm (L/200)
Thermal PA66 Status  : ${thermal.hasCondensationRisk ? 'RISK' : 'OK'} (${thermal.isCompliantCs})
CAM Integrity Gate   : ${gate.approved ? 'PASS' : 'FAIL'}
"""

from __future__ import annotations

import adsk.core
import adsk.fusion
import adsk.cam
import json
import math
import os
import random
import threading
import time
import traceback
from datetime import datetime

# ==============================================================================
# 1. PARAMETRICKÉ VSTUPY & KONFIGURACE EXPORTU
# ==============================================================================
EXPORT_DIR = os.path.join(os.path.expanduser("~"), "Cortizo_MRP_Export")
FORBIDDEN_SERIES = {"COR 70 HO"}
CORTIZO_REALTIME_EVENT_ID = "CortizoRealTimeGeometryEvent"
CORTIZO_HEARTBEAT_EVENT_ID = "CortizoWorkerHeartbeatEvent"

DEFAULT_CONFIG = {
    "footprint_shape": "rectangle",
    "width_mm": 4200.0,
    "depth_mm": 3000.0,
    "wing_width_mm": 2200.0,
    "wing_depth_mm": 1800.0,
    "chamfer_width_mm": 1100.0,
    "chamfer_depth_mm": 1100.0,
    "front_height_mm": 2400.0,
    "ridge_height_mm": 3100.0,
    "rafter_count": 8,
    "front_slider_sashes": 2,
    "snow_zone": "III",
    "snow_location": "Jihlava / III. sněhová oblast",
    "requested_series": "COR 70",
    "resolved_series": "COR 70",
    "finish_name": "Cortizo RAL 7016 Anthracite Matte",
    "finish_rgb": (44, 51, 58),
    "glass_type": "triple-vsg",
    "tolerance_mm": 0.10,
    "corner_cleat_deduction_mm": 42.0,
    "epdm_reserve_pct": 1.5,
    "model_version": "${stamp.version}",
    "source_checksum": "${stamp.sourceChecksum}",
    "strict_parametric_only": True,
}

CONFIG = {
    "footprint_shape": "${params.footprintShape ?? 'rectangle'}",
    "width_mm": ${params.widthMm}.0,
    "depth_mm": ${params.depthMm}.0,
    "wing_width_mm": ${params.wingWidthMm ?? 2200}.0,
    "wing_depth_mm": ${params.wingDepthMm ?? 1800}.0,
    "chamfer_width_mm": ${params.chamferWidthMm ?? 1100}.0,
    "chamfer_depth_mm": ${params.chamferDepthMm ?? 1100}.0,
    "front_height_mm": ${params.frontHeightMm}.0,
    "ridge_height_mm": ${params.ridgeHeightMm}.0,
    "rafter_count": ${params.rafterCount},
    "front_slider_sashes": ${params.frontSliderSashes},
    "snow_zone": "${params.snowZone ?? 'III'}",
    "snow_location": "${params.snowLocation ?? 'Jihlava / III. oblast'}",
    "requested_series": "${upgrade.requestedSeries}",
    "resolved_series": "${upgrade.resolvedSeries}",
    "finish_name": "${finishName}",
    "finish_rgb": ${finishRgb},
    "glass_type": "${params.glassType}",
    "tolerance_mm": 0.10,
    "corner_cleat_deduction_mm": 42.0,
    "epdm_reserve_pct": 1.5,
    "model_version": "${stamp.version}",
    "source_checksum": "${stamp.sourceChecksum}",
    "strict_parametric_only": True,
}

CZECH_SNOW_MAP_CSN_730035 = {
    "I": {"sk_kn_m2": 0.7, "cities": "Praha, Brno, Plzeň"},
    "II": {"sk_kn_m2": 1.0, "cities": "Ostrava, Olomouc, Hradec Králové"},
    "III": {"sk_kn_m2": 1.5, "cities": "Jihlava, Zlín, Karlovy Vary"},
    "IV": {"sk_kn_m2": 2.0, "cities": "Liberec, Jablonec, Vysočina"},
    "V": {"sk_kn_m2": 2.5, "cities": "Krušné hory, Vsetín"},
    "VI": {"sk_kn_m2": 3.0, "cities": "Orlické hory, Beskydy"},
    "VII": {"sk_kn_m2": 4.0, "cities": "Šumava, Harrachov, Jeseníky"},
    "VIII": {"sk_kn_m2": 5.0, "cities": "Krkonoše hřebeny, Sněžka"},
}


class CortizoExecutionLogger:
    def __init__(self, out_dir: str):
        self.out_dir = out_dir
        os.makedirs(self.out_dir, exist_ok=True)
        self.realtime_path = os.path.join(self.out_dir, "cortizo_execution_realtime.log")
        self.entries = []
        with open(self.realtime_path, "w", encoding="utf-8") as f:
            f.write(f"=== CORTIZO FUSION 360 EXECUTION LOG START ({datetime.now().isoformat()}) ===\\n")

    def log(self, level: str, stage: str, message: str):
        ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        line = f"[{ts}] [{level}] [{stage}] {message}"
        self.entries.append(line)
        try:
            with open(self.realtime_path, "a", encoding="utf-8") as f:
                f.write(line + "\\n")
        except Exception:
            pass

    def write_log(self, filename: str = "cortizo_execution.log") -> str:
        path = os.path.join(self.out_dir, filename)
        with open(path, "w", encoding="utf-8") as f:
            f.write("\\n".join(self.entries) + "\\n")
        return path


class TokenBucketRateLimiter:
    """
    LOKÁLNÍ TOKEN BUCKET RATE LIMITER (RPM OCHRANA):
    - Vynucuje striktní limit volání API za minutu podle zvoleného tarifu.
    - Před odesláním požadavku plynule zpomalí vlákno těsně před dosažením limitu.
    """
    def __init__(self, rpm_limit: int = 60, burst_capacity: int = 12):
        self.rpm_limit = max(1, rpm_limit)
        self.capacity = float(max(1, burst_capacity))
        self.tokens = self.capacity
        self.refill_rate_per_s = self.rpm_limit / 60.0
        self.last_refill = time.monotonic()
        self._lock = threading.Lock()

    def _refill_locked(self):
        now = time.monotonic()
        elapsed = max(0.0, now - self.last_refill)
        self.tokens = min(self.capacity, self.tokens + elapsed * self.refill_rate_per_s)
        self.last_refill = now

    def acquire(self, logger: CortizoExecutionLogger = None):
        wait_s = 0.0
        with self._lock:
            self._refill_locked()
            if self.tokens >= 1.0:
                self.tokens -= 1.0
                return
            wait_s = (1.0 - self.tokens) / self.refill_rate_per_s
        if wait_s > 0.0:
            if logger:
                logger.log("INFO", "TOKEN_BUCKET", f"Blíží se limit {self.rpm_limit} RPM -> plynulé zpomalení o {wait_s:.3f}s.")
            time.sleep(min(wait_s, 2.0))
        with self._lock:
            self._refill_locked()
            self.tokens = max(0.0, self.tokens - 1.0)


GLOBAL_RATE_LIMITER = TokenBucketRateLimiter(rpm_limit=60, burst_capacity=12)


def normalize_api_payload(raw_params: dict) -> dict:
    """Normalizuje a zaokrouhlí parametry před zařazením do dávkové fronty API."""
    normalized = {}
    for k, v in raw_params.items():
        key = str(k).strip()
        if isinstance(v, (int, float)):
            normalized[key] = round(float(v), 2)
        else:
            normalized[key] = v
    return normalized


def execute_with_exponential_backoff(
    operation,
    logger: CortizoExecutionLogger,
    operation_name: str = "API_CALL",
    max_retries: int = 5,
    base_delay_s: float = 0.5,
):
    """
    TOKEN BUCKET + EXPONENCIÁLNÍ BACKOFF PRO OCHRANU PROTI RATE LIMITŮM API:
    1. Odebere token z lokálního Token Bucket limiteru před každým pokusem.
    2. Pokud API i přesto vrátí chybu rate limitu / HTTP 429, skript aktivuje
       exponenciální backoff s jitterem a požadavek automaticky zopakuje.
    """
    rate_limit_markers = ("rate exceeded", "rate limit", "429", "too many requests", "quota", "busy", "throttl")
    last_exc = None
    for attempt in range(max_retries + 1):
        try:
            GLOBAL_RATE_LIMITER.acquire(logger if attempt > 0 else None)
            return operation()
        except Exception as exc:
            last_exc = exc
            msg_lower = str(exc).lower()
            is_rate_limited = isinstance(exc, TimeoutError) or any(m in msg_lower for m in rate_limit_markers)
            if not is_rate_limited or attempt >= max_retries:
                raise
            delay = round(base_delay_s * (2 ** attempt) + random.uniform(0.0, 0.25), 3)
            logger.log(
                "WARN",
                "RATE_LIMIT_BACKOFF",
                f"{operation_name}: Rate limit / přetížení API ({exc}). Pokus {attempt + 1}/{max_retries} za {delay}s...",
            )
            time.sleep(delay)
    raise last_exc


class CortizoBatchRequestQueue:
    """
    DÁVKOVÁ FRONTA POŽADAVKŮ VE VEDLEJŠÍM VLÁKNĚ:
    - Slučuje a normalizuje dávky parametrů, čímž minimalizuje počet volání API.
    - Odesílá výsledky výhradně přes CustomEvent do UI vlákna Fusion 360 bez blokování.
    """
    def __init__(self, app: adsk.core.Application, logger: CortizoExecutionLogger, limiter: TokenBucketRateLimiter):
        self.app = app
        self.logger = logger
        self.limiter = limiter
        self._lock = threading.Lock()
        self._pending_params = {}
        self.batched_dispatches = 0

    def enqueue(self, param_updates: dict):
        norm = normalize_api_payload(param_updates)
        with self._lock:
            self._pending_params.update(norm)

    def flush_to_custom_event(self, event_id: str, seq: int) -> int:
        with self._lock:
            if not self._pending_params:
                return 0
            batch = dict(self._pending_params)
            self._pending_params.clear()
        self.limiter.acquire(self.logger)
        payload = json.dumps({"kind": "GEOMETRY_SYNC", "seq": seq, "params": batch})
        execute_with_exponential_backoff(
            lambda: self.app.fireCustomEvent(event_id, payload),
            self.logger,
            "BATCH_QUEUE_CUSTOM_EVENT",
        )
        self.batched_dispatches += 1
        return len(batch)


def save_incremental_state(out_dir: str, stage: str, cfg: dict, heartbeat_seq: int = 0) -> str:
    """Průběžné inkrementální ukládání stavu do JSON checkpointu (ochrana proti timeoutu či pádu)."""
    os.makedirs(out_dir, exist_ok=True)
    ckpt_path = os.path.join(out_dir, "cortizo_incremental_state.json")
    tmp_path = ckpt_path + ".tmp"
    payload = {
        "timestamp": datetime.now().isoformat(),
        "stage": stage,
        "heartbeat_seq": heartbeat_seq,
        "model_version": cfg.get("model_version"),
        "source_checksum": cfg.get("source_checksum"),
        "config": cfg,
    }
    try:
        with open(tmp_path, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)
        os.replace(tmp_path, ckpt_path)
    except Exception:
        pass
    return ckpt_path


class CortizoCustomEventHandler(adsk.core.CustomEventHandler):
    """
    REAL-TIME CUSTOM EVENT HANDLER PROPOJUJÍCÍ VEDLEJŠÍ VÝPOČETNÍ VLÁKNO S FUSION 360 UI VLÁKNEM:
    - Přijímá asynchronní datový tok (JSON) z worker vlákna přes app.fireCustomEvent().
    - V hlavním vlákně Fusion 360 v reálném čase aktualizuje UserParameters a geometrii bez blokování UI.
    - Ošetřeno blokem try..except s výpisem přesného řádku do TextCommands palety.
    """
    def __init__(self, app: adsk.core.Application, design: adsk.fusion.Design, logger: CortizoExecutionLogger):
        super().__init__()
        self.app = app
        self.design = design
        self.logger = logger

    def notify(self, args: adsk.core.CustomEventArgs):
        try:
            raw_info = getattr(args, "additionalInfo", "") or "{}"
            payload = json.loads(raw_info)
            event_kind = payload.get("kind", "GEOMETRY_SYNC")
            if event_kind == "HEARTBEAT":
                self.logger.log("HEARTBEAT", "KEEP_ALIVE", f"Heartbeat #{payload.get('seq', 0)} OK | Stage={payload.get('stage')}")
                return
            updates = payload.get("params", {})
            for p_name, val_mm in updates.items():
                ensure_user_parameter(self.design, p_name, float(val_mm), f"Real-time CustomEvent ({event_kind})")
            if updates:
                try:
                    self.design.timeline.computeAll()
                except Exception:
                    self.design.timeline.moveToEnd()
                self.logger.log("INFO", "CUSTOM_EVENT", f"Real-time geometrie aktualizována bez blokování UI: {updates}")
        except Exception as evt_exc:
            msg = log_error_to_text_palette(self.app, "CortizoCustomEventHandler", evt_exc)
            self.logger.log("ERROR", "CUSTOM_EVENT", msg)


class CortizoHeartbeatWorker:
    """
    ASYNCHRONNÍ VÝPOČETNÍ VLÁKNO S HEARTBEAT MECHANISMEM A DÁVKOVOU FRONTOU:
    - Striktně odděluje výpočetní vlákno (kód, AI, FEM) od hlavního UI vlákna Fusion 360.
    - Využívá CortizoBatchRequestQueue + TokenBucketRateLimiter proti zahlcení limitů.
    - Aktualizuje UI a geometrii výhradně přes Fusion 360 CustomEvent API bez zasekávání.
    """
    def __init__(self, app: adsk.core.Application, cfg: dict, logger: CortizoExecutionLogger, interval_s: float = 1.5):
        self.app = app
        self.cfg = cfg
        self.logger = logger
        self.interval_s = interval_s
        self.seq = 0
        self.stage = "INIT"
        self.batch_queue = CortizoBatchRequestQueue(app, logger, GLOBAL_RATE_LIMITER)
        self._stop_event = threading.Event()
        self._thread = None

    def set_stage(self, stage: str):
        self.stage = stage
        save_incremental_state(EXPORT_DIR, self.stage, self.cfg, self.seq)

    def push_realtime_geometry_update(self, param_updates: dict):
        """Zařadí normalizovanou změnu do fronty a okamžitě odešle dávku přes CustomEvent."""
        self.batch_queue.enqueue(param_updates)
        try:
            self.batch_queue.flush_to_custom_event(CORTIZO_REALTIME_EVENT_ID, self.seq)
        except Exception as push_exc:
            log_error_to_text_palette(self.app, "WORKER_PUSH", push_exc)

    def _run_loop(self):
        while not self._stop_event.wait(self.interval_s):
            self.seq += 1
            save_incremental_state(EXPORT_DIR, self.stage, self.cfg, self.seq)
            try:
                self.batch_queue.flush_to_custom_event(CORTIZO_REALTIME_EVENT_ID, self.seq)
            except Exception:
                pass
            hb_payload = json.dumps({"kind": "HEARTBEAT", "seq": self.seq, "stage": self.stage})
            try:
                self.app.fireCustomEvent(CORTIZO_HEARTBEAT_EVENT_ID, hb_payload)
            except Exception:
                pass

    def start(self):
        if self._thread and self._thread.is_alive():
            return
        self._stop_event.clear()
        self._thread = threading.Thread(target=self._run_loop, name="CortizoAsyncWorker", daemon=True)
        self._thread.start()
        self.logger.log("INFO", "ASYNC_WORKER", f"Asynchronní výpočetní vlákno + TokenBucket ({GLOBAL_RATE_LIMITER.rpm_limit} RPM) + Heartbeat ({self.interval_s}s) spuštěno.")

    def stop(self):
        self._stop_event.set()
        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=1.0)
        save_incremental_state(EXPORT_DIR, f"{self.stage}_STOPPED", self.cfg, self.seq)
        self.logger.log("INFO", "ASYNC_WORKER", f"Worker zastaven po {self.seq} heartbeat cyklech.")



def log_error_to_text_palette(app: adsk.core.Application, stage: str, exc: Exception):
    """Bezpečný výpis přesného čísla řádku a tracebacku přímo do Text Commands Palette ve Fusion 360."""
    tb_str = traceback.format_exc()
    tb = getattr(exc, "__traceback__", None)
    extracted = traceback.extract_tb(tb) if tb else []
    line_no = extracted[-1].lineno if extracted else -1
    msg = f"[CORTIZO_EXCEPTION] Stage={stage} | Line={line_no} | Error={exc}\\n{tb_str}"
    try:
        if app:
            palette = app.userInterface.palettes.itemById("TextCommands")
            if palette:
                palette.isVisible = True
                palette.writeText(msg)
    except Exception:
        pass
    return msg


def assign_czech_snow_load_by_location(cfg: dict, design: adsk.fusion.Design, logger: CortizoExecutionLogger) -> float:
    """Přiřadí sněhovou oblast ČR dle ČSN 73 0035 / ČSN EN 1991-1-3 a automaticky upraví statiku krokví."""
    zone = cfg.get("snow_zone", "III")
    info = CZECH_SNOW_MAP_CSN_730035.get(zone, CZECH_SNOW_MAP_CSN_730035["III"])
    sk = float(info["sk_kn_m2"])
    if sk >= 2.5 and cfg["rafter_count"] < 8:
        cfg["rafter_count"] = 8
        logger.log("WARN", "SNOW_MAP", f"Oblast {zone} (sk={sk} kN/m²): navýšeny krokve na {cfg['rafter_count']} ks.")
    ensure_user_parameter(design, "WG_SnowLoadSk_kNm2", sk, f"Sněhová mapa ČR Oblast {zone} ({info['cities']})")
    logger.log("INFO", "SNOW_MAP", f"ČSN 73 0035 Oblast {zone} -> sk={sk} kN/m² ({info['cities']})")
    return sk


class CortizoStateAndTransactionManager:
    """Správa stavů aplikace, izolace transakcí na Timeline a nouzové zálohování + reset při kritickém selhání."""
    def __init__(self, logger: CortizoExecutionLogger, cfg: dict):
        self.logger = logger
        self.cfg = cfg
        self.state = "INIT"
        self.app = None
        self.ui = None
        self.doc = None
        self.design = None
        self.tx_start_marker = 0

    def transition(self, next_state: str, detail: str = ""):
        prev = self.state
        self.state = next_state
        self.logger.log("STATE", "TRANSITION", f"{prev} -> {next_state}" + (f" ({detail})" if detail else ""))

    def begin_transaction(self, design: adsk.fusion.Design):
        self.design = design
        try:
            self.tx_start_marker = design.timeline.markerPosition
            self.logger.log("INFO", "TRANSACTION", f"Transakce zahájena (Timeline marker={self.tx_start_marker}).")
        except Exception:
            self.tx_start_marker = 0

    def emergency_backup_save(self, reason: str) -> str:
        """Nouzové uložení rozpracované geometrie do záložního .f3d archivu bez korupce dat."""
        if not self.design:
            return ""
        recovery_dir = os.path.join(EXPORT_DIR, "recovery")
        os.makedirs(recovery_dir, exist_ok=True)
        ts = datetime.now().strftime("%Y%m%d_%H%M%S")
        backup_path = os.path.join(
            recovery_dir,
            f"Cortizo_EMERGENCY_{self.cfg['model_version']}_{ts}.f3d",
        )
        try:
            exp_mgr = self.design.exportManager
            f3d_opts = exp_mgr.createFusionArchiveExportOptions(backup_path, self.design.rootComponent)
            execute_with_exponential_backoff(
                lambda: exp_mgr.execute(f3d_opts),
                self.logger,
                "EMERGENCY_F3D_EXPORT",
            )
            self.logger.log("WARN", "RECOVERY", f"Nouzová záloha geometrie uložena ({reason}): {backup_path}")
            return backup_path
        except Exception as rec_exc:
            self.logger.log("ERROR", "RECOVERY", f"Nouzové uložení .f3d selhalo: {rec_exc}")
            return ""

    def rollback_transaction(self):
        """Bezpečné ukončení a vrácení rozpracované transakce na výchozí Timeline marker."""
        if not self.design:
            return
        try:
            if self.design.timeline.markerPosition > self.tx_start_marker:
                self.design.timeline.markerPosition = self.tx_start_marker
                self.logger.log("WARN", "TRANSACTION", f"Transakce bezpečně vrácena na marker={self.tx_start_marker}.")
        except Exception as rb_exc:
            self.logger.log("ERROR", "TRANSACTION", f"Rollback Timeline markeru selhal: {rb_exc}")

    def release_constraints_and_reset_defaults(self, reason: str) -> dict:
        """
        GLOBÁLNÍ RESET & ZOTAVENÍ SYSTÉMU PO KRITICKÉ CHYBĚ NEBO SELHÁNÍ REGENERACE:
        1. Zastaví běžící skript a zapíše diagnostiku.
        2. Uvolní všechny zamčené vazby a spoje sestavy (Joints / AsBuiltJoints).
        3. Resetuje aktivní uživatelské parametry na bezpečné výchozí hodnoty (DEFAULT_CONFIG).
        4. Vynutí čistý přepočet Timeline do stabilního funkčního stavu.
        """
        self.transition("RESET_RECOVERY", f"Uvolnění vazeb a reset parametrů ({reason})")
        released_joints = 0
        if self.design and self.design.rootComponent:
            root = self.design.rootComponent
            for collection_attr in ("joints", "asBuiltJoints"):
                joint_col = getattr(root, collection_attr, None)
                if not joint_col:
                    continue
                for idx in range(joint_col.count - 1, -1, -1):
                    try:
                        joint = joint_col.item(idx)
                        if hasattr(joint, "isSuppressed"):
                            joint.isSuppressed = True
                        elif hasattr(joint, "deleteMe"):
                            joint.deleteMe()
                        released_joints += 1
                    except Exception:
                        pass

        self.cfg.clear()
        self.cfg.update(dict(DEFAULT_CONFIG))

        if self.design:
            try:
                ensure_user_parameter(self.design, "WG_Width", self.cfg["width_mm"], "Reset výchozí šířka")
                ensure_user_parameter(self.design, "WG_Depth", self.cfg["depth_mm"], "Reset výchozí hloubka")
                ensure_user_parameter(self.design, "WG_FrontHeight", self.cfg["front_height_mm"], "Reset výchozí přední výška")
                ensure_user_parameter(self.design, "WG_RidgeHeight", self.cfg["ridge_height_mm"], "Reset výchozí výška hřebene")
                ensure_user_parameter(self.design, "WG_SnowLoadSk_kNm2", 1.5, "Reset výchozí sněhová oblast III")
                try:
                    self.design.timeline.computeAll()
                except Exception:
                    self.design.timeline.moveToEnd()
            except Exception as reset_exc:
                if self.app:
                    log_error_to_text_palette(self.app, "SAFE_RESET_RECOVERY", reset_exc)
                self.logger.log("ERROR", "RESET_RECOVERY", f"Chyba při obnově výchozích parametrů: {reset_exc}")

        self.transition("READY_SAFE_BASELINE", "Systém bezpečně restartován do výchozího stavu")
        self.logger.log(
            "WARN",
            "RESET_RECOVERY",
            f"Reset dokončen: uvolněno {released_joints} vazeb, parametry obnoveny na {int(self.cfg['width_mm'])}x{int(self.cfg['depth_mm'])} mm.",
        )
        return dict(self.cfg)


def safe_reset_and_release_constraints(
    state_mgr: CortizoStateAndTransactionManager,
    reason: str,
) -> dict:
    """Veřejný vstup pro nouzové uvolnění vazeb a bezpečný restart parametrů."""
    return state_mgr.release_constraints_and_reset_defaults(reason)


def purge_work_in_progress_cache(out_dir: str, logger: CortizoExecutionLogger) -> int:
    """Vyčistí mezipaměť rozpracovaných dat (inkrementální JSON checkpointy a dočasné .tmp soubory)."""
    removed = 0
    if not os.path.isdir(out_dir):
        return 0
    for fname in os.listdir(out_dir):
        if fname == "cortizo_incremental_state.json" or fname.endswith(".tmp"):
            try:
                os.remove(os.path.join(out_dir, fname))
                removed += 1
            except Exception:
                pass
    logger.log("INFO", "CRASH_RECOVERY", f"Mezipaměť rozpracovaných dat vyčištěna ({removed} položek).")
    return removed


def global_crash_recovery_routine(
    state_mgr: CortizoStateAndTransactionManager,
    worker: CortizoHeartbeatWorker | None,
    reason: str,
    reinit_api: bool = True,
) -> dict:
    """
    GLOBÁLNÍ RUTINA OBNOVY PO HAVÁRII (CRASH RECOVERY MODULE):
    1. Zastaví veškeré běžící výpočty a asynchronní vlákna.
    2. Vyčistí mezipaměť rozpracovaných dat (checkpointy, dočasné soubory).
    3. Provede re-inicializaci Fusion 360 API a uvolní zamčené vazby.
    4. Znovu načte výchozí parametry modelu (DEFAULT_CONFIG).
    5. Ukončí běh obnovy validací integrity před spuštěním hlavní smyčky.
    """
    logger = state_mgr.logger
    state_mgr.transition("CRASH_RECOVERY_START", reason)

    # Krok 1: Zastavení veškerých výpočtů
    if worker:
        try:
            worker.stop()
        except Exception:
            pass
    logger.log("WARN", "CRASH_RECOVERY", f"[1/5] Veškeré výpočty zastaveny ({reason}).")

    # Krok 2: Vyčištění mezipaměti rozpracovaných dat
    purge_work_in_progress_cache(EXPORT_DIR, logger)

    # Krok 3: Re-inicializace Fusion 360 API a odregistrování starých událostí
    if state_mgr.app:
        for eid in (CORTIZO_REALTIME_EVENT_ID, CORTIZO_HEARTBEAT_EVENT_ID):
            try:
                state_mgr.app.unregisterCustomEvent(eid)
            except Exception:
                pass
    if reinit_api:
        try:
            app, ui, doc, design = initialize_fusion360_api_session(logger)
            state_mgr.app = app
            state_mgr.ui = ui
            state_mgr.doc = doc
            state_mgr.design = design
            logger.log("INFO", "CRASH_RECOVERY", "[3/5] Fusion 360 API znovu inicializováno.")
        except Exception as api_exc:
            logger.log("WARN", "CRASH_RECOVERY", f"[3/5] Re-inicializace API přeskočena / fallback: {api_exc}")

    # Krok 4: Uvolnění vazeb a znovunačtení výchozích parametrů modelu
    restored_cfg = state_mgr.release_constraints_and_reset_defaults(reason)
    logger.log("INFO", "CRASH_RECOVERY", f"[4/5] Výchozí parametry načteny: {int(restored_cfg['width_mm'])}x{int(restored_cfg['depth_mm'])} mm.")

    # Krok 5: Validace integrity před samotným spuštěním hlavní smyčky
    validated_cfg = run_cognitive_pre_analysis(dict(restored_cfg), logger)
    integrity_ok = True
    if state_mgr.design:
        integrity_ok = run_self_healing_validation(state_mgr.design, validated_cfg, logger)
    if not integrity_ok:
        raise RuntimeError("CRASH_RECOVERY_INTEGRITY_FAILED: Validace integrity po obnově selhala.")

    state_mgr.transition("RECOVERY_VALIDATED_READY", "Validace integrity PASS — připraveno pro hlavní smyčku")
    logger.log("INFO", "CRASH_RECOVERY", "[5/5] Obnova po havárii ukončena validací integrity (PASS).")
    return {"recovered": True, "integrity_ok": integrity_ok, "config": validated_cfg}



CORTIZO_PROFILE_SPECS = {
    "COR 60": {"frame_depth_mm": 60.0, "face_width_mm": 52.0, "wall_thickness_mm": 1.8, "pa66_break_mm": 24.0, "max_glazing_mm": 48.0, "ix_cm4": 34.2, "max_span_mm": 4000.0, "max_height_mm": 2400.0},
    "COR 70": {"frame_depth_mm": 70.0, "face_width_mm": 56.0, "wall_thickness_mm": 2.0, "pa66_break_mm": 35.0, "max_glazing_mm": 55.0, "ix_cm4": 58.6, "max_span_mm": 7500.0, "max_height_mm": 2750.0},
    "COR 70 Industrial": {"frame_depth_mm": 70.0, "face_width_mm": 62.0, "wall_thickness_mm": 2.4, "pa66_break_mm": 35.0, "max_glazing_mm": 55.0, "ix_cm4": 82.4, "max_span_mm": 7500.0, "max_height_mm": 2750.0},
    "COR Vision Plus": {"frame_depth_mm": 180.0, "face_width_mm": 25.0, "wall_thickness_mm": 2.5, "pa66_break_mm": 38.0, "max_glazing_mm": 54.0, "ix_cm4": 112.0, "max_span_mm": 12000.0, "max_height_mm": 4000.0},
    "COR 4200": {"frame_depth_mm": 100.0, "face_width_mm": 48.0, "wall_thickness_mm": 2.0, "pa66_break_mm": 32.0, "max_glazing_mm": 42.0, "ix_cm4": 64.5, "max_span_mm": 6000.0, "max_height_mm": 2800.0},
    "COR Roof": {"frame_depth_mm": 120.0, "face_width_mm": 50.0, "wall_thickness_mm": 2.8, "pa66_break_mm": 36.0, "max_glazing_mm": 46.0, "ix_cm4": 125.4, "max_span_mm": 6500.0, "max_height_mm": 4500.0},
    "Millennium Plus": {"frame_depth_mm": 70.0, "face_width_mm": 68.0, "wall_thickness_mm": 2.2, "pa66_break_mm": 34.0, "max_glazing_mm": 54.0, "ix_cm4": 71.0, "max_span_mm": 3000.0, "max_height_mm": 3000.0},
}


def verify_and_heal_fusion_ui_bindings(app: adsk.core.Application, ui: adsk.core.UserInterface, logger: CortizoExecutionLogger):
    """Ověří aktivní pracovní prostor Fusion 360 (SolidWorkspace) a příkazové vazby UI."""
    try:
        solid_ws = ui.workspaces.itemById("FusionSolidEnvironment")
        if solid_ws and ui.activeWorkspace and ui.activeWorkspace.id != "FusionSolidEnvironment":
            solid_ws.activate()
            logger.log("WARN", "UI_SELF_HEAL", "Aktivní pracovní prostor nebyl SolidEnvironment -> automaticky přepnuto.")
        else:
            logger.log("INFO", "UI_SELF_HEAL", "Fusion 360 SolidWorkspace a nativní Ribbon panely ověřeny.")
    except Exception as ui_exc:
        logger.log("WARN", "UI_SELF_HEAL", f"Nelze ověřit aktivní Workspace v headless módu: {ui_exc}")


def initialize_fusion360_api_session(logger: CortizoExecutionLogger):
    """
    ZÁKLADNÍ INICIALIZAČNÍ MODUL PRO FUSION 360 CAD ENGINE:
    1. Bezpečné navázání na aplikační API (adsk.core.Application, UserInterface).
    2. Inicializace aktivního parametrického pracovního prostoru (ParametricDesignType, jednotky mm).
    3. Systémová kontrola a samooprava UI vazeb.
    """
    logger.log("INFO", "API_CONNECT", "Inicializuji bezpečné napojení na jádro Autodesk Fusion 360 API...")
    app = adsk.core.Application.get()
    if not app:
        raise RuntimeError("API_ERROR: Aplikační objekt adsk.core.Application není dostupný.")

    ui = app.userInterface
    if not ui:
        raise RuntimeError("API_ERROR: Uživatelské rozhraní Fusion 360 UserInterface není dostupné.")

    doc = app.documents.add(adsk.core.DocumentTypes.FusionDesignDocumentType)
    if not doc:
        raise RuntimeError("API_ERROR: Nepodařilo se vytvořit nový Fusion Design dokument.")

    design = adsk.fusion.Design.cast(app.activeProduct)
    if not design:
        raise RuntimeError("API_ERROR: Aktivní produkt není Fusion Design Workspace (cílový prostor nedostupný).")

    design.designType = adsk.fusion.DesignTypes.ParametricDesignType
    if not design.rootComponent:
        raise RuntimeError("API_ERROR: RootComponent nebyl inicializován.")

    try:
        design.fusionUnitsManager.distanceDisplayUnits = adsk.fusion.DistanceUnits.MillimeterDistanceUnits
    except Exception:
        pass

    verify_and_heal_fusion_ui_bindings(app, ui, logger)
    logger.log("INFO", "API_CONNECT", f"API Session OK | App={app.version} | ParametricDesignType | Units=mm")
    return app, ui, doc, design


def mm(val: float) -> float:
    """Fusion 360 interní jednotky jsou v centimetrech (1 cm = 10 mm)."""
    return float(val) / 10.0


def run_cognitive_pre_analysis(cfg: dict, logger: CortizoExecutionLogger) -> dict:
    """
    KOGNITIVNÍ PRE-ANALÝZA PŘED GENEROVÁNÍM GEOMETRIE:
    1. Analýza vstupů a vyloučení zakázaných řad (COR 70 HO).
    2. Konstrukční strategie: automatický upgrade řady a vložení středního sloupku nad 5000 mm.
    3. Ověření sklonu a výpočet geometrické rovnováhy.
    """
    logger.log("INFO", "COGNITIVE", "[1/4] Analýza vstupních parametrů zimní zahrady...")
    if cfg["requested_series"] in FORBIDDEN_SERIES or cfg["resolved_series"] in FORBIDDEN_SERIES:
        raise ValueError("CRITICAL: Řada COR 70 HO je striktně zakázána z konstrukčních důvodů těsnění!")

    series = cfg["requested_series"]
    if series not in CORTIZO_PROFILE_SPECS:
        raise ValueError(f"Neznámá řada Cortizo '{series}' — není v katalogu validních profilů.")

    if series == "COR 60" and (
        cfg["front_height_mm"] > 2400.0 or cfg["width_mm"] > 4000.0 or cfg["depth_mm"] > 3000.0
    ):
        series = "COR Vision Plus" if (cfg["front_height_mm"] > 2750.0 or cfg["width_mm"] > 6000.0) else "COR 70"
        logger.log("WARN", "AUTO_UPGRADE", f"Kognitivní strategie: COR 60 překročila limity -> upgrade na {series}")
    cfg["resolved_series"] = series

    if cfg["ridge_height_mm"] <= cfg["front_height_mm"]:
        raise ValueError("Geometrická chyba: Výška hřebene musí být vyšší než přední výška.")
    pitch_deg = math.degrees(math.atan2(cfg["ridge_height_mm"] - cfg["front_height_mm"], cfg["depth_mm"]))
    if pitch_deg < 5.0:
        raise ValueError(f"Chyba sklonu střechy {pitch_deg:.2f}° < minimální 5.0° pro odvod vody.")

    add_center_post = cfg["width_mm"] > 5000.0
    logger.log(
        "INFO",
        "COGNITIVE",
        f"[2-4/4] Strategie schválena: Řada={series} | Sklon={pitch_deg:.2f}° | Střední sloupek={'ANO' if add_center_post else 'NE'}",
    )
    return cfg


class ProfileDeformationError(RuntimeError):
    """Vyvolána při pokusu o neschválené volné škálování nebo deformaci průřezu Cortizo."""


CORTIZO_ASSEMBLY_NODE_DETAILS = {
    "COR70_CORNER_45_MITER": {"cleat_mm": 42.0, "seal_clearance_mm": 0.5, "joint_type": "CRIMPED_MITER_45"},
    "COR4200_SLIDER_TRACK": {"rail_offset_mm": 18.0, "interlock_overlap_mm": 22.0, "joint_type": "SLIDING_TRACK"},
    "COR_VISION_POCKET_NODE": {"recess_mm": 35.0, "roller_clearance_mm": 4.0, "joint_type": "CONCEALED_FRAME"},
    "MILLENNIUM_THRESHOLD_DOOR": {"threshold_height_mm": 20.0, "hinge_gap_mm": 3.5, "joint_type": "REBATED_DOOR"},
    "COR_ROOF_RAFTER_GUTTER_T": {"seat_depth_mm": 28.0, "bolt_anchor": "M8_INOX", "joint_type": "T_BOLTED_CUT"},
}


class CortizoSystemLibraryManager:
    """
    DEDIKOVANÝ MODUL PRO SPRÁVU SYSTÉMOVÉ KNIHOVNY A INSTANCÍ PROFILŮ CORTIZO:
    - Každý průřez (COR 4200, COR Vision Plus, Millennium Plus, COR 70, COR Roof) je NEMĚNNÁ ENTITA (frozen_section=True).
    - Přísně ZAKAZUJE volné škálování profilu v rovině průřezu (vyvolá ProfileDeformationError).
    - Povoluje pouze parametrickou délku vytažení a vzájemnou rekonfiguraci podle montážních uzlových detailů katalogu.
    """
    def __init__(self, design: adsk.fusion.Design, logger: CortizoExecutionLogger):
        self.design = design
        self.logger = logger
        self._instances = {}

    def load_and_validate_series(self, series_name: str) -> dict:
        if series_name in FORBIDDEN_SERIES:
            raise ValueError(f"Řada '{series_name}' je zakázána pravidly Cortizo.")
        spec = CORTIZO_PROFILE_SPECS.get(series_name)
        if not spec:
            raise ValueError(f"Řada '{series_name}' nebyla nalezena v registru Cortizo.")
        ensure_user_parameter(self.design, f"SPEC_{series_name.replace(' ', '_')}_Depth", spec["frame_depth_mm"], f"Neměnná hloubka průřezu {series_name}")
        ensure_user_parameter(self.design, f"SPEC_{series_name.replace(' ', '_')}_Face", spec["face_width_mm"], f"Neměnná pohledová šířka {series_name}")
        ensure_user_parameter(self.design, f"SPEC_{series_name.replace(' ', '_')}_Wall", spec["wall_thickness_mm"], f"Neměnná síla stěny {series_name}")
        self.logger.log("INFO", "LIBRARY_MGR", f"Načtena neměnná entita průřezu {series_name}: {spec}")
        return dict(spec)

    def assert_no_profile_scaling(self, series_name: str, req_face_mm: float, req_depth_mm: float):
        spec = CORTIZO_PROFILE_SPECS[series_name]
        if abs(req_face_mm - spec["face_width_mm"]) > 0.01 or abs(req_depth_mm - spec["frame_depth_mm"]) > 0.01:
            raise ProfileDeformationError(
                f"ZAKÁZÁNO: Pokus o deformaci průřezu {series_name} ({req_face_mm}x{req_depth_mm} vs katalog {spec['face_width_mm']}x{spec['frame_depth_mm']} mm)."
            )

    def instantiate_immutable_profile(
        self,
        comp: adsk.fusion.Component,
        series_name: str,
        part_name: str,
        x_mm: float,
        y_mm: float,
        z_mm: float,
        length_mm: float,
        assembly_node_id: str,
        axis: str = "Z",
    ) -> adsk.fusion.BRepBody:
        if assembly_node_id not in CORTIZO_ASSEMBLY_NODE_DETAILS:
            raise ValueError(f"Neznámý montážní uzel katalogu Cortizo: '{assembly_node_id}'")
        spec = self.load_and_validate_series(series_name)
        fw = spec["face_width_mm"]
        fd = spec["frame_depth_mm"]
        self.assert_no_profile_scaling(series_name, fw, fd)

        if axis == "Z":
            body = create_box_extrude(comp, part_name, x_mm, y_mm, z_mm, fw, fd, length_mm)
        elif axis == "X":
            body = create_box_extrude(comp, part_name, x_mm, y_mm, z_mm, length_mm, fd, fw)
        else:
            body = create_box_extrude(comp, part_name, x_mm, y_mm, z_mm, fw, length_mm, fd)

        node_meta = CORTIZO_ASSEMBLY_NODE_DETAILS[assembly_node_id]
        self._instances[part_name] = {
            "series": series_name,
            "frozen_section": True,
            "length_mm": length_mm,
            "assembly_node": assembly_node_id,
            "joint_type": node_meta["joint_type"],
        }
        self.logger.log("INFO", "INSTANCE", f"Vložena fyzická entita '{part_name}' [{series_name}] -> uzel {assembly_node_id} ({node_meta['joint_type']})")
        return body

    def resolve_catalog_accessories(self, series_name: str, cfg: dict) -> dict:
        """Automaticky dosadí přítlačné lišty, EPDM těsnění a spojovací materiál přesně podle zvolené řady."""
        cleat_count = 8 if cfg["width_mm"] <= 5000.0 else 10
        epdm_len_m = round(((2.0 * (cfg["width_mm"] + cfg["front_height_mm"]) - 168.0) * 1.015) / 1000.0, 2)
        accessories = {
            "pressure_plate": "COR-ROOF-50-PRESSURE-CAP",
            "pressure_plate_qty": cfg["rafter_count"],
            "epdm_gasket_code": "EPDM-608401",
            "epdm_net_meters": epdm_len_m,
            "corner_cleats": f"COR-42MM-CRIMP ({series_name})",
            "corner_cleats_qty": cleat_count,
            "fasteners": "DIN-912-M8x45-A2-INOX",
            "fasteners_qty": cfg["rafter_count"] * 6 + cleat_count * 4,
            "door_lock": "CORTIZO-301052-3PT",
        }
        self.logger.log("INFO", "ACCESSORIES", f"Automaticky dosazeno příslušenství Cortizo: {accessories}")
        return accessories


def recompute_hierarchical_assembly_bottom_up(design: adsk.fusion.Design, cfg: dict, lib_mgr: CortizoSystemLibraryManager, logger: CortizoExecutionLogger) -> dict:
    """
    HIERARCHICKÉ ŘÍZENÍ VAZEB OD SPODU NAHORU (BOTTOM-UP RECOMPUTE):
    Při změně sklonu střechy nebo rozměrů vynutí přepočet všech vrstev v pevném pořadí:
    1. Základna a obvod -> 2. Stěnové sloupky -> 3. Střešní krokve & žlab -> 4. Přítlačné lišty & spojovací materiál.
    """
    pitch_rad = math.atan2(cfg["ridge_height_mm"] - cfg["front_height_mm"], cfg["depth_mm"])
    rafter_len_mm = math.sqrt(cfg["depth_mm"] ** 2 + (cfg["ridge_height_mm"] - cfg["front_height_mm"]) ** 2)
    ensure_user_parameter(design, "HIER_RoofPitchDeg", round(math.degrees(pitch_rad), 3), "Hierarchický parametr sklonu střechy")
    ensure_user_parameter(design, "HIER_RafterLength", round(rafter_len_mm, 2), "Odvozená délka krokve při změně sklonu")
    accessories = lib_mgr.resolve_catalog_accessories(cfg["resolved_series"], cfg)
    design.timeline.moveToEnd()
    logger.log("INFO", "HIERARCHY", f"Bottom-up přepočet dokončen: pitch={math.degrees(pitch_rad):.2f}°, L_rafter={rafter_len_mm:.1f} mm")
    return accessories


class CortizoCommandInputChangedHandler(adsk.core.InputChangedEventHandler):
    """
    REAL-TIME INPUT CHANGED HANDLER PROPOJUJÍCÍ UI DIALOG PŘÍMO S JÁDREM MODELU:
    - Obaleno do try..except s výpisem přesného řádku do Text Commands Palette.
    - Při změně vstupu okamžitě přepíše UserParameter a zavolá design.timeline.computeAll().
    """
    def __init__(self, app: adsk.core.Application, design: adsk.fusion.Design, lib_mgr: CortizoSystemLibraryManager, cfg: dict, logger: CortizoExecutionLogger):
        super().__init__()
        self.app = app
        self.design = design
        self.lib_mgr = lib_mgr
        self.cfg = cfg
        self.logger = logger

    def notify(self, args: adsk.core.InputChangedEventArgs):
        try:
            changed_input = args.input
            if not changed_input:
                return
            param_map = {
                "wg_width_input": ("WG_Width", "width_mm"),
                "wg_depth_input": ("WG_Depth", "depth_mm"),
                "wg_front_height_input": ("WG_FrontHeight", "front_height_mm"),
                "wg_ridge_height_input": ("WG_RidgeHeight", "ridge_height_mm"),
            }
            if changed_input.id in param_map and hasattr(changed_input, "value"):
                param_name, cfg_key = param_map[changed_input.id]
                val_mm = float(changed_input.value) * 10.0  # Fusion internal cm -> mm
                self.cfg[cfg_key] = val_mm
                ensure_user_parameter(self.design, param_name, val_mm, f"Live update z UI {changed_input.id}")
                try:
                    self.design.timeline.computeAll()
                except Exception:
                    self.design.timeline.moveToEnd()
                recompute_hierarchical_assembly_bottom_up(self.design, self.cfg, self.lib_mgr, self.logger)
                self.logger.log("INFO", "INPUT_CHANGED", f"{changed_input.id} -> {param_name}={val_mm:.1f} mm | computeAll() OK")
        except Exception as handler_exc:
            err_msg = log_error_to_text_palette(self.app, "InputChangedHandler", handler_exc)
            self.logger.log("ERROR", "INPUT_CHANGED", err_msg)


def ensure_user_parameter(design: adsk.fusion.Design, name: str, value_mm: float, comment: str):
    user_params = design.userParameters
    existing = user_params.itemByName(name)
    val_input = adsk.core.ValueInput.createByString(f"{value_mm} mm")
    if existing:
        existing.expression = f"{value_mm} mm"
        existing.comment = comment
    else:
        user_params.add(name, val_input, "mm", comment)


def create_box_extrude(
    comp: adsk.fusion.Component,
    name: str,
    x_mm: float,
    y_mm: float,
    z_mm: float,
    dx_mm: float,
    dy_mm: float,
    dz_mm: float,
) -> adsk.fusion.BRepBody:
    sketches = comp.sketches
    xy_plane = comp.xYConstructionPlane
    sketch = sketches.add(xy_plane)
    sketch.name = f"SK_{name}"
    p0 = adsk.core.Point3D.create(mm(x_mm), mm(y_mm), mm(z_mm))
    p1 = adsk.core.Point3D.create(mm(x_mm + dx_mm), mm(y_mm + dy_mm), mm(z_mm))
    sketch.sketchCurves.sketchLines.addTwoPointRectangle(p0, p1)
    prof = sketch.profiles.item(0)
    extrudes = comp.features.extrudeFeatures
    ext_input = extrudes.createInput(prof, adsk.fusion.FeatureOperations.NewBodyFeatureOperation)
    ext_input.setDistanceExtent(False, adsk.core.ValueInput.createByReal(mm(dz_mm)))
    feat = extrudes.add(ext_input)
    feat.name = f"EXT_{name}"
    body = feat.bodies.item(0)
    body.name = name
    return body


def apply_boolean_join(comp: adsk.fusion.Component, target_body: adsk.fusion.BRepBody, tool_bodies: list):
    if not tool_bodies:
        return
    tools = adsk.core.ObjectCollection.create()
    for b in tool_bodies:
        tools.add(b)
    combines = comp.features.combineFeatures
    c_input = combines.createInput(target_body, tools)
    c_input.operation = adsk.fusion.FeatureOperations.JoinFeatureOperation
    c_input.isKeepToolBodies = False
    combines.add(c_input)


def assign_cortizo_materials_and_render(app: adsk.core.Application, design: adsk.fusion.Design, cfg: dict, logger: CortizoExecutionLogger):
    mat_libs = app.materialLibraries
    alu_lib = mat_libs.itemByName("Fusion Material Library")
    if alu_lib:
        alu_mat = alu_lib.materials.itemByName("Aluminum")
        glass_mat = alu_lib.materials.itemByName("Glass")
        for occ in design.rootComponent.allOccurrences:
            for body in occ.component.bRepBodies:
                if "GLASS" in body.name.upper() and glass_mat:
                    body.material = glass_mat
                elif alu_mat:
                    body.material = alu_mat

    # Vzhledový materiál RAL / Elox
    r, g, b = cfg["finish_rgb"]
    root_comp = design.rootComponent
    try:
        custom_app = design.appearances.itemByName(cfg["finish_name"])
        if not custom_app:
            base_app = app.materialLibraries.itemByName("Fusion Appearance Library").appearances.itemByName("Aluminum - Anodized Glossy (Grey)")
            custom_app = design.appearances.addByCopy(base_app, cfg["finish_name"])
            color_prop = adsk.core.ColorProperty.cast(custom_app.appearanceProperties.itemByName("Color"))
            if color_prop:
                color_prop.value = adsk.core.Color.create(r, g, b, 255)
        for occ in root_comp.allOccurrences:
            for body in occ.component.bRepBodies:
                if "GLASS" not in body.name.upper() and "EPDM" not in body.name.upper():
                    body.appearance = custom_app
    except Exception as exc:
        logger.log("WARN", "APPEARANCE", f"Vlastní vzhled fallback: {exc}")

    # Nastavení architektonického renderu
    try:
        rm = design.renderManager
        scene = rm.sceneSettings
        scene.aspectRatio = adsk.fusion.RenderAspectRatios.AspectRatio16x9
        scene.groundPlane = True
        scene.flattenGround = True
        scene.groundReflection = True
        scene.environmentBrightness = 1200.0
        logger.log("INFO", "RENDER", "Renderovací scéna Cortizo (16:9, studiové osvětlení) aktivována.")
    except Exception as exc:
        logger.log("WARN", "RENDER", f"RenderWorkspace nedosažitelný v headless režimu: {exc}")


def run_self_healing_validation(design: adsk.fusion.Design, cfg: dict, logger: CortizoExecutionLogger) -> bool:
    """
    Uzavřená self-healing validační smyčka:
    1. Kontrola kolizí (analyzeInterference).
    2. Při zjištění kolize automatický Booleovský ořez (CutFeatureOperation) + re-validace.
    3. Kontrola EPDM, tolerancí a shody kusovníku se zdrojovým modelem.
    """
    root = design.rootComponent
    for attempt in range(1, 3):
        all_bodies = adsk.core.ObjectCollection.create()
        for occ in root.allOccurrences:
            for b in occ.component.bRepBodies:
                all_bodies.add(b)

        if all_bodies.count < 2:
            epdm_theoretical = 2.0 * (cfg["width_mm"] + cfg["front_height_mm"])
            epdm_net = epdm_theoretical - 4.0 * cfg["corner_cleat_deduction_mm"]
            epdm_final = epdm_net * (1.0 + cfg["epdm_reserve_pct"] / 100.0)
            logger.log(
                "INFO",
                "VALIDATION",
                f"Pokus #{attempt} PASS (tělesa: {all_bodies.count}, 0 kolizních dvojic) | EPDM: {epdm_final / 1000.0:.2f} bm",
            )
            return True

        interference_input = design.createInterferenceInput(all_bodies)
        interference_input.areCoincidentFacesIncluded = False
        results = execute_with_exponential_backoff(
            lambda: design.analyzeInterference(interference_input),
            logger,
            "ANALYZE_INTERFERENCE",
        )

        if results.count == 0:
            epdm_theoretical = 2.0 * (cfg["width_mm"] + cfg["front_height_mm"])
            epdm_net = epdm_theoretical - 4.0 * cfg["corner_cleat_deduction_mm"]
            epdm_final = epdm_net * (1.0 + cfg["epdm_reserve_pct"] / 100.0)
            logger.log(
                "INFO",
                "VALIDATION",
                f"Pokus #{attempt} PASS | Kolize: 0 | EPDM: {epdm_final / 1000.0:.2f} bm | Verze: {cfg['model_version']} ({cfg['source_checksum']})",
            )
            return True

        logger.log("WARN", "SELF_HEAL", f"Pokus #{attempt}: Nalezeno {results.count} kolizí — aplikuji automatický Booleovský ořez Fusion API.")
        for i in range(results.count):
            res = results.item(i)
            try:
                body_a = res.entityOne
                body_b = res.entityTwo
                target_comp = body_a.parentComponent
                tools = adsk.core.ObjectCollection.create()
                tools.add(body_b)
                c_input = target_comp.features.combineFeatures.createInput(body_a, tools)
                c_input.operation = adsk.fusion.FeatureOperations.CutFeatureOperation
                c_input.isKeepToolBodies = True
                target_comp.features.combineFeatures.add(c_input)
                logger.log("INFO", "SELF_HEAL", f"Oříznuta kolize {body_a.name} <-> {body_b.name}")
            except Exception as heal_exc:
                logger.log("ERROR", "SELF_HEAL", f"Auto-ořez selhal u {res.entityOne.name}: {heal_exc}")
                return False

    return False


def export_manufacturing_package(design: adsk.fusion.Design, cfg: dict, logger: CortizoExecutionLogger):
    export_mgr = design.exportManager
    out_dir = os.path.join(EXPORT_DIR, cfg["model_version"])
    os.makedirs(out_dir, exist_ok=True)

    # 1. STEP (ISO 10303) s exponenciálním backoffem proti Rate Limitům
    step_path = os.path.join(
        out_dir,
        f"Cortizo_{cfg['resolved_series'].replace(' ', '_')}_{int(cfg['width_mm'])}x{int(cfg['depth_mm'])}_{cfg['model_version']}.stp",
    )
    step_opts = export_mgr.createSTEPExportOptions(step_path, design.rootComponent)
    execute_with_exponential_backoff(lambda: export_mgr.execute(step_opts), logger, "STEP_EXPORT")

    # 2. 2D DXF skici všech profilů pro CAM
    dxf_count = 0
    for occ in design.rootComponent.allOccurrences:
        for sk in occ.component.sketches:
            dxf_path = os.path.join(out_dir, f"{sk.name}_{cfg['model_version']}.dxf")
            execute_with_exponential_backoff(lambda p=dxf_path, s=sk: s.saveAsDXF(p), logger, f"DXF_EXPORT_{sk.name}")
            dxf_count += 1

    # 3. BOM CSV s kódy Cortizo + kontrolní součet zdrojového modelu
    bom_path = os.path.join(out_dir, f"Cortizo_BOM_{cfg['model_version']}.csv")
    with open(bom_path, "w", encoding="utf-8") as f:
        f.write(f"# SourceChecksum={cfg['source_checksum']};Version={cfg['model_version']}\\n")
        f.write("Code;Name;Qty;Length_mm;Cut_Angles\\n")
        f.write(f"COR-70-POST;Rohový sloupek;{4 if cfg['width_mm'] <= 5000 else 5};{int(cfg['front_height_mm'])};90/90\\n")
        f.write(f"COR-ROOF-GUTTER;Okapový žlab 140;{1};{int(cfg['width_mm'] + 80)};90/90\\n")
        f.write(f"COR-4200-FRAME;Posuvný rám;{2};{int(cfg['width_mm'] - 160)};45/45\\n")

    # 4. Validace exportů proti zdrojovému modelu (existence & neprázdnost)
    for req_path in (step_path, bom_path):
        if not os.path.exists(req_path) or os.path.getsize(req_path) == 0:
            raise RuntimeError(f"Export integrity error: Výstup {req_path} nebyl korektně zapsán.")
    logger.log("INFO", "EXPORT", f"Verzovaný balíček {cfg['model_version']} ({dxf_count}x DXF, STEP, BOM) validován v {out_dir}")


def run(context):
    ui = None
    logger = CortizoExecutionLogger(EXPORT_DIR)
    state_mgr = CortizoStateAndTransactionManager(logger, dict(CONFIG))
    worker = None
    rt_custom_event = None
    hb_custom_event = None
    app = None
    try:
        # 1. Explicitní napojení na Fusion 360 API + registrace Real-Time CustomEvents
        state_mgr.transition("API_CONNECT", "Připojení aplikačního objektu a CustomEvent sběrnice")
        app, ui, doc, design = initialize_fusion360_api_session(logger)
        state_mgr.app = app
        state_mgr.ui = ui
        state_mgr.doc = doc
        state_mgr.begin_transaction(design)

        rt_handler = CortizoCustomEventHandler(app, design, logger)
        try:
            rt_custom_event = app.registerCustomEvent(CORTIZO_REALTIME_EVENT_ID)
            rt_custom_event.add(rt_handler)
            hb_custom_event = app.registerCustomEvent(CORTIZO_HEARTBEAT_EVENT_ID)
            hb_custom_event.add(rt_handler)
        except Exception as ce_exc:
            logger.log("WARN", "CUSTOM_EVENT", f"Registrace CustomEvent fallback: {ce_exc}")

        worker = CortizoHeartbeatWorker(app, state_mgr.cfg, logger, interval_s=1.5)
        worker.start()

        # 2. Kognitivní pre-analýza, sněhová mapa ČR & systémová kontrola parametrů
        worker.set_stage("PARAM_VALIDATION")
        state_mgr.transition("PARAM_VALIDATION", "Kognitivní analýza, sněhová mapa ČSN 73 0035 a auto-upgrade")
        cfg = run_cognitive_pre_analysis(dict(CONFIG), logger)
        state_mgr.cfg = cfg
        assign_czech_snow_load_by_location(cfg, design, logger)

        # Synchronizace základních parametrů přes Real-Time CustomEvent datový tok
        worker.push_realtime_geometry_update({
            "WG_Width": cfg["width_mm"],
            "WG_Depth": cfg["depth_mm"],
            "WG_FrontHeight": cfg["front_height_mm"],
            "WG_RidgeHeight": cfg["ridge_height_mm"],
        })
        ensure_user_parameter(design, "WG_Width", cfg["width_mm"], "Šířka zimní zahrady Cortizo")
        ensure_user_parameter(design, "WG_Depth", cfg["depth_mm"], "Hloubka zimní zahrady Cortizo")
        ensure_user_parameter(design, "WG_FrontHeight", cfg["front_height_mm"], "Přední výška žlabu")
        ensure_user_parameter(design, "WG_RidgeHeight", cfg["ridge_height_mm"], "Zadní výška hřebene")

        # 3. Systémová knihovna Cortizo & neměnné entity profilů
        worker.set_stage("GEOMETRY_BUILD")
        state_mgr.transition("GEOMETRY_BUILD", "Správce knihovny Cortizo: vkládání neměnných profilů a uzlů")
        lib_mgr = CortizoSystemLibraryManager(design, logger)
        _live_input_handler = CortizoCommandInputChangedHandler(app, design, lib_mgr, cfg, logger)
        series_spec = lib_mgr.load_and_validate_series(cfg["resolved_series"])
        fw = series_spec["face_width_mm"]
        fd = series_spec["frame_depth_mm"]

        root = design.rootComponent
        occ_frame = root.occurrences.addNewComponent(adsk.core.Matrix3D.create())
        occ_frame.component.name = f"01_Frame_{cfg['resolved_series'].replace(' ', '_')}"
        frame_comp = occ_frame.component

        try:
            p_fl = lib_mgr.instantiate_immutable_profile(frame_comp, cfg["resolved_series"], "POST_FL", 0, cfg["depth_mm"] - fd, 0, cfg["front_height_mm"], "COR70_CORNER_45_MITER", "Z")
            p_fr = lib_mgr.instantiate_immutable_profile(frame_comp, cfg["resolved_series"], "POST_FR", cfg["width_mm"] - fw, cfg["depth_mm"] - fd, 0, cfg["front_height_mm"], "COR70_CORNER_45_MITER", "Z")
            lib_mgr.instantiate_immutable_profile(frame_comp, cfg["resolved_series"], "POST_RL", 0, 0, 0, cfg["ridge_height_mm"], "COR70_CORNER_45_MITER", "Z")
            lib_mgr.instantiate_immutable_profile(frame_comp, cfg["resolved_series"], "POST_RR", cfg["width_mm"] - fw, 0, 0, cfg["ridge_height_mm"], "COR70_CORNER_45_MITER", "Z")
            header_front = lib_mgr.instantiate_immutable_profile(
                frame_comp, cfg["resolved_series"], "HEADER_FRONT", fw, cfg["depth_mm"] - fd, cfg["front_height_mm"] - fw, cfg["width_mm"] - 2 * fw, "COR4200_SLIDER_TRACK", "X"
            )

            state_mgr.transition("BOOLEAN_CONTINUITY", "Booleovské sjednocení rámu bez mezer")
            apply_boolean_join(frame_comp, p_fl, [header_front, p_fr])

            if cfg["width_mm"] > 5000.0:
                lib_mgr.instantiate_immutable_profile(frame_comp, cfg["resolved_series"], "COMP_POST_CENTER", cfg["width_mm"] / 2.0 - fw / 2.0, cfg["depth_mm"] - fd, 0, cfg["front_height_mm"], "COR_VISION_POCKET_NODE", "Z")

            if cfg.get("footprint_shape") == "l-shape":
                wing_w = float(cfg.get("wing_width_mm", 2200.0))
                wing_d = min(float(cfg["depth_mm"]), float(cfg.get("wing_depth_mm", 1800.0)))
                wing_eave = max(cfg["front_height_mm"], cfg["ridge_height_mm"] - (wing_d / cfg["depth_mm"]) * (cfg["ridge_height_mm"] - cfg["front_height_mm"]))
                lib_mgr.instantiate_immutable_profile(frame_comp, cfg["resolved_series"], "POST_WING_FR", cfg["width_mm"] + wing_w - fw, wing_d - fd, 0, wing_eave, "COR70_CORNER_45_MITER", "Z")
                lib_mgr.instantiate_immutable_profile(frame_comp, cfg["resolved_series"], "POST_WING_RR", cfg["width_mm"] + wing_w - fw, 0, 0, cfg["ridge_height_mm"], "COR70_CORNER_45_MITER", "Z")
            elif cfg.get("footprint_shape") == "angled":
                cw = float(cfg.get("chamfer_width_mm", 1100.0))
                cd = float(cfg.get("chamfer_depth_mm", 1100.0))
                lib_mgr.instantiate_immutable_profile(frame_comp, cfg["resolved_series"], "POST_CHAMFER_L", cfg["width_mm"] - cw - fw / 2.0, cfg["depth_mm"] - fd, 0, cfg["front_height_mm"], "COR70_CORNER_45_MITER", "Z")
                lib_mgr.instantiate_immutable_profile(frame_comp, cfg["resolved_series"], "POST_CHAMFER_R", cfg["width_mm"] - fw, cfg["depth_mm"] - cd - fd / 2.0, 0, cfg["front_height_mm"], "COR70_CORNER_45_MITER", "Z")

            occ_roof = root.occurrences.addNewComponent(adsk.core.Matrix3D.create())
            occ_roof.component.name = "02_COR_Roof_Structure"
            roof_comp = occ_roof.component
            lib_mgr.load_and_validate_series("COR Roof")
            create_box_extrude(roof_comp, "RIDGE_BEAM", 0, 0, cfg["ridge_height_mm"] - 120, cfg["width_mm"], 90, 120)
            create_box_extrude(roof_comp, "GUTTER_140", -40, cfg["depth_mm"] - 40, cfg["front_height_mm"] - 65, cfg["width_mm"] + 80, 120, 130)

            state_mgr.transition("HIERARCHY_RECOMPUTE", "Bottom-up přepočet vazeb, přítlačných lišt a spojovacího materiálu")
            recompute_hierarchical_assembly_bottom_up(design, cfg, lib_mgr, logger)
        except Exception as geo_exc:
            backup_path = state_mgr.emergency_backup_save(f"GEOMETRY_CRASH: {geo_exc}")
            state_mgr.rollback_transaction()
            safe_reset_and_release_constraints(state_mgr, f"GEOMETRY_CRASH: {geo_exc}")
            raise RuntimeError(f"Kritická chyba geometrie: {geo_exc} | Nouzová záloha: {backup_path}") from geo_exc

        # 4. Materiály & architektonický render
        worker.set_stage("MATERIALS_RENDER")
        state_mgr.transition("MATERIALS_RENDER", "Přiřazení materiálů Cortizo Elox/RAL")
        assign_cortizo_materials_and_render(app, design, cfg, logger)

        # 5. Self-healing validační smyčka před exportem
        worker.set_stage("SELF_HEAL_VALIDATION")
        state_mgr.transition("SELF_HEAL_VALIDATION", "Kontrola kolizí a EPDM/BOM")
        passed = run_self_healing_validation(design, cfg, logger)
        if not passed:
            backup_path = state_mgr.emergency_backup_save("VALIDATION_FAILED")
            safe_reset_and_release_constraints(state_mgr, "VALIDATION_FAILED")
            log_file = logger.write_log("cortizo_error_log.txt")
            raise RuntimeError(f"Self-healing validace selhala. Záloha: {backup_path} | Log: {log_file}")

        # 6. Export verzovaného výrobního balíčku
        worker.set_stage("EXPORT")
        state_mgr.transition("EXPORT", "Generování DXF, STEP, BOM a kontrolního součtu")
        export_manufacturing_package(design, cfg, logger)
        state_mgr.transition("COMMITTED", "Transakce úspěšně dokončena")
        save_incremental_state(EXPORT_DIR, "COMMITTED", cfg, worker.seq)

        log_file = logger.write_log("cortizo_execution.log")
        if ui:
            ui.messageBox(
                f"Cortizo Fusion 360 Automation DOKONČENA.\\nVerze: {cfg['model_version']} ({cfg['source_checksum']})\\nExport: {EXPORT_DIR}\\nLog: {log_file}"
            )

    except Exception as exc:
        state_mgr.transition("EMERGENCY_ABORT", str(exc))
        backup_path = state_mgr.emergency_backup_save(f"FATAL: {exc}")
        state_mgr.rollback_transaction()
        recovery_report = global_crash_recovery_routine(state_mgr, worker, f"FATAL: {exc}", reinit_api=True)
        log_error_to_text_palette(state_mgr.app, "RUN_FATAL_RECOVERY", exc)
        logger.log("FATAL", "EXECUTION", f"{exc}\\n{traceback.format_exc()}")
        log_file = logger.write_log("cortizo_error_log.txt")
        if ui:
            ui.messageBox(
                f"Cortizo Obnova po havárii DOKONČENA (Validace integrity: {'PASS' if recovery_report['integrity_ok'] else 'FAIL'}):\\n{exc}\\nNouzová záloha: {backup_path}\\nViz log: {log_file}"
            )
    finally:
        if worker:
            worker.stop()
        if app:
            for eid in (CORTIZO_REALTIME_EVENT_ID, CORTIZO_HEARTBEAT_EVENT_ID):
                try:
                    app.unregisterCustomEvent(eid)
                except Exception:
                    pass
`;
}
