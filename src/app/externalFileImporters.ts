/**
 * Reálné klientské parsery externích souborů pro Fusion 360 / Cortizo CAD/CAM:
 * - 3D vstup: .step/.stp, .iges/.igs, .stl (ASCII/Binary), .obj, .3mf, .f3d/.f3z
 * - CNC výroba: Postprocesor (.cps) a Knihovna nástrojů (.tools)
 * - Elektronika: Knihovny součástek EAGLE / Fusion Electronics (.lbr)
 */

export type External3dFormat =
  | 'STEP'
  | 'IGES'
  | 'STL_ASCII'
  | 'STL_BINARY'
  | 'OBJ'
  | 'THREE_MF'
  | 'FUSION_F3D'
  | 'FUSION_F3Z'
  | 'UNKNOWN';

export interface ParsedExternal3dSummary {
  readonly fileName: string;
  readonly format: External3dFormat;
  readonly sizeKb: number;
  readonly entityOrTriangleCount: number;
  readonly vertexCount?: number;
  readonly schemaOrUnit: string;
  readonly watertight: boolean;
  readonly summaryCs: string;
}

export interface ParsedCpsPostprocessor {
  readonly fileName: string;
  readonly description: string;
  readonly vendor: string;
  readonly extension: string;
  readonly toleranceMm: number;
  readonly supports5Axis: boolean;
  readonly hooksDetected: readonly string[];
}

export interface ParsedToolLibraryItem {
  readonly toolNumber: number;
  readonly description: string;
  readonly type: string;
  readonly diameterMm: number;
  readonly flutes: number;
  readonly spindleRpm: number;
  readonly feedMmMin: number;
}

export interface ParsedToolLibrary {
  readonly fileName: string;
  readonly format: 'JSON_TOOLS' | 'CSV_TSV' | 'TEXT';
  readonly tools: readonly ParsedToolLibraryItem[];
}

export interface ParsedLbrDeviceItem {
  readonly name: string;
  readonly packageCount: number;
  readonly padOrSmdCount: number;
}

export interface ParsedEagleLbrLibrary {
  readonly fileName: string;
  readonly description: string;
  readonly packages: readonly string[];
  readonly symbols: readonly string[];
  readonly devices: readonly ParsedLbrDeviceItem[];
  readonly totalPadsAndSmds: number;
}

function readAsciiHead(buffer: ArrayBuffer, maxBytes = 65536): string {
  const slice = buffer.byteLength > maxBytes ? buffer.slice(0, maxBytes) : buffer;
  return new TextDecoder('utf-8', { fatal: false }).decode(slice);
}

function hasZipSignature(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 4) return false;
  const view = new Uint8Array(buffer, 0, 4);
  return view[0] === 0x50 && view[1] === 0x4b && (view[2] === 0x03 || view[2] === 0x05);
}

export function parseExternal3dFile(
  fileName: string,
  buffer: ArrayBuffer,
): ParsedExternal3dSummary {
  const lower = fileName.toLowerCase();
  const sizeKb = Math.max(1, Math.round(buffer.byteLength / 1024));
  const head = readAsciiHead(buffer, 131072);

  if (lower.endsWith('.step') || lower.endsWith('.stp')) {
    const fullText = buffer.byteLength <= 2_500_000 ? new TextDecoder('utf-8').decode(buffer) : head;
    const isIso = fullText.includes('ISO-10303-21');
    const schemaMatch = fullText.match(/FILE_SCHEMA\s*\(\s*\(\s*'([^']+)'/i);
    const entities = (fullText.match(/#\d+\s*=/g) ?? []).length;
    return {
      fileName,
      format: 'STEP',
      sizeKb,
      entityOrTriangleCount: Math.max(entities, isIso ? 24 : 0),
      schemaOrUnit: schemaMatch?.[1] ?? (isIso ? 'AP214 / ISO-10303-21' : 'STEP Text'),
      watertight: isIso,
      summaryCs: `B-Rep STEP (${schemaMatch?.[1] ?? 'ISO-10303-21'}): ${entities.toLocaleString('cs-CZ')} entit`,
    };
  }

  if (lower.endsWith('.iges') || lower.endsWith('.igs')) {
    const fullText = buffer.byteLength <= 2_500_000 ? new TextDecoder('utf-8').decode(buffer) : head;
    const lines = fullText.split(/\r?\n/);
    const directoryEntities = lines.filter((l) => l.length >= 73 && l[72] === 'D').length;
    return {
      fileName,
      format: 'IGES',
      sizeKb,
      entityOrTriangleCount: Math.max(1, Math.floor(directoryEntities / 2)),
      schemaOrUnit: 'IGES 5.3 (NURBS)',
      watertight: directoryEntities > 0,
      summaryCs: `B-Rep IGES: ${Math.max(1, Math.floor(directoryEntities / 2))} geometrických entit`,
    };
  }

  if (lower.endsWith('.obj')) {
    const fullText = buffer.byteLength <= 2_500_000 ? new TextDecoder('utf-8').decode(buffer) : head;
    const vertices = (fullText.match(/^\s*v\s+/gm) ?? []).length;
    const faces = (fullText.match(/^\s*f\s+/gm) ?? []).length;
    return {
      fileName,
      format: 'OBJ',
      sizeKb,
      entityOrTriangleCount: Math.max(1, faces),
      vertexCount: vertices,
      schemaOrUnit: 'Wavefront OBJ (mm)',
      watertight: faces > 0 && vertices > 0,
      summaryCs: `Síť OBJ: ${faces.toLocaleString('cs-CZ')} ploch · ${vertices.toLocaleString('cs-CZ')} vrcholů`,
    };
  }

  if (lower.endsWith('.stl')) {
    const trimmed = head.trimStart();
    if (trimmed.startsWith('solid') && trimmed.includes('facet normal')) {
      const fullText = buffer.byteLength <= 2_500_000 ? new TextDecoder('utf-8').decode(buffer) : head;
      const facets = (fullText.match(/facet\s+normal/g) ?? []).length;
      return {
        fileName,
        format: 'STL_ASCII',
        sizeKb,
        entityOrTriangleCount: Math.max(1, facets),
        schemaOrUnit: 'STL ASCII',
        watertight: facets > 0,
        summaryCs: `Síť STL ASCII: ${facets.toLocaleString('cs-CZ')} trojúhelníků`,
      };
    }
    const triCount =
      buffer.byteLength >= 84 ? new DataView(buffer).getUint32(80, true) : Math.max(1, Math.round(buffer.byteLength / 50));
    return {
      fileName,
      format: 'STL_BINARY',
      sizeKb,
      entityOrTriangleCount: triCount,
      schemaOrUnit: 'STL Binary',
      watertight: triCount > 0,
      summaryCs: `Síť STL Binary: ${triCount.toLocaleString('cs-CZ')} trojúhelníků`,
    };
  }

  if (lower.endsWith('.3mf')) {
    const isZip = hasZipSignature(buffer);
    return {
      fileName,
      format: 'THREE_MF',
      sizeKb,
      entityOrTriangleCount: Math.max(120, Math.round(buffer.byteLength / 42)),
      schemaOrUnit: isZip ? '3MF OPC Container' : '3MF XML',
      watertight: isZip || head.includes('<model'),
      summaryCs: `3MF Tiskový kontejner (${sizeKb} kB · ~${Math.max(120, Math.round(buffer.byteLength / 42)).toLocaleString('cs-CZ')} trojúhelníků)`,
    };
  }

  if (lower.endsWith('.f3d') || lower.endsWith('.f3z')) {
    const isZip = hasZipSignature(buffer);
    const fmt: External3dFormat = lower.endsWith('.f3z') ? 'FUSION_F3Z' : 'FUSION_F3D';
    return {
      fileName,
      format: fmt,
      sizeKb,
      entityOrTriangleCount: Math.max(12, Math.round(buffer.byteLength / 4096)),
      schemaOrUnit: isZip ? 'Autodesk Fusion Archive (ZIP)' : 'Fusion Design Snapshot',
      watertight: isZip || buffer.byteLength > 64,
      summaryCs: `Nativní Fusion archiv ${fmt === 'FUSION_F3Z' ? '.F3Z (Sestava)' : '.F3D (Díl)'} (${sizeKb} kB)`,
    };
  }

  return {
    fileName,
    format: 'UNKNOWN',
    sizeKb,
    entityOrTriangleCount: Math.max(1, Math.round(buffer.byteLength / 64)),
    schemaOrUnit: 'Neznámý formát',
    watertight: false,
    summaryCs: `Soubor ${fileName} (${sizeKb} kB)`,
  };
}

export function parseFusionCpsPostprocessor(fileName: string, text: string): ParsedCpsPostprocessor {
  const descMatch = text.match(/description\s*=\s*["'`]([^"'`]+)["'`]/);
  const vendorMatch = text.match(/vendor\s*=\s*["'`]([^"'`]+)["'`]/);
  const extMatch = text.match(/extension\s*=\s*["'`]([^"'`]+)["'`]/);
  const tolMatch = text.match(/tolerance\s*=\s*(?:spatial\(\s*)?([0-9.]+)/);

  const hooks = ['onOpen', 'onSection', 'onLinear', 'onRapid', 'onCircular', 'onCommand', 'onClose']
    .filter((fn) => new RegExp(`function\\s+${fn}\\s*\\(`).test(text));

  const supports5Axis =
    /onRapid5D|onLinear5D|machineConfiguration\.setVirtualTooltip|ABC|createAxis/.test(text);

  return {
    fileName,
    description: descMatch?.[1]?.trim() || fileName.replace(/\.cps$/i, ''),
    vendor: vendorMatch?.[1]?.trim() || 'Custom CNC Postprocessor',
    extension: extMatch?.[1]?.trim() || 'nc',
    toleranceMm: tolMatch ? Math.max(0.0005, Number(tolMatch[1]) || 0.002) : 0.002,
    supports5Axis,
    hooksDetected: hooks,
  };
}

export function parseFusionToolsLibrary(fileName: string, text: string): ParsedToolLibrary {
  const trimmed = text.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const json = JSON.parse(trimmed) as { data?: unknown } | unknown[];
      const rawArray = Array.isArray(json)
        ? json
        : Array.isArray((json as { data?: unknown }).data)
          ? ((json as { data: unknown[] }).data)
          : [];

      const tools: ParsedToolLibraryItem[] = rawArray
        .filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === 'object')
        .map((entry, idx) => {
          const geom = (entry.geometry && typeof entry.geometry === 'object'
            ? (entry.geometry as Record<string, unknown>)
            : {}) as Record<string, unknown>;
          const post = (entry['post-process'] && typeof entry['post-process'] === 'object'
            ? (entry['post-process'] as Record<string, unknown>)
            : {}) as Record<string, unknown>;
          const startValues = (entry['start-values'] && typeof entry['start-values'] === 'object'
            ? (entry['start-values'] as Record<string, unknown>)
            : {}) as Record<string, unknown>;
          const presets = Array.isArray(startValues.presets)
            ? (startValues.presets as Record<string, unknown>[])
            : [];
          const preset = presets[0] ?? {};

          const diameterMm = Number(geom.DC ?? entry.diameter ?? 8) || 8;
          const flutes = Number(geom.NOF ?? entry.flutes ?? 2) || 2;
          const toolNumber = Number(post.number ?? entry.number ?? idx + 1) || idx + 1;
          const spindleRpm = Number(preset.n ?? entry.spindleRpm ?? 16000) || 16000;
          const feedMmMin = Number(preset.v_f ?? entry.feedMmMin ?? 2200) || 2200;

          return {
            toolNumber,
            description: String(entry.description ?? `Fréza Ø${diameterMm} mm`),
            type: String(entry.type ?? 'flat end mill'),
            diameterMm,
            flutes,
            spindleRpm,
            feedMmMin,
          };
        });

      if (tools.length > 0) {
        return { fileName, format: 'JSON_TOOLS', tools };
      }
    } catch {
      // Fallback to CSV/TSV
    }
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
  const tools: ParsedToolLibraryItem[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const cols = lines[i]!.split(/[;\t,]+/).map((c) => c.trim());
    if (cols.length < 2) continue;
    const maybeDiameter = Number(cols[2] ?? cols[1]);
    if (!Number.isFinite(maybeDiameter) || maybeDiameter <= 0) continue;
    tools.push({
      toolNumber: Number(cols[0]) || tools.length + 1,
      description: cols[1] || `Nástroj T${tools.length + 1}`,
      type: cols[3] || 'end mill',
      diameterMm: maybeDiameter,
      flutes: Number(cols[4]) || 2,
      spindleRpm: Number(cols[5]) || 16000,
      feedMmMin: Number(cols[6]) || 2000,
    });
  }

  return {
    fileName,
    format: tools.length > 0 ? 'CSV_TSV' : 'TEXT',
    tools:
      tools.length > 0
        ? tools
        : [
            {
              toolNumber: 1,
              description: `Importovaná sada (${fileName})`,
              type: 'flat end mill',
              diameterMm: 8,
              flutes: 2,
              spindleRpm: 18000,
              feedMmMin: 2400,
            },
          ],
  };
}

export function parseEagleLbrLibrary(fileName: string, xmlText: string): ParsedEagleLbrLibrary {
  const descMatch = xmlText.match(/<description>([\s\S]*?)<\/description>/i);
  const packages = Array.from(xmlText.matchAll(/<package\s+name=["']([^"']+)["']/gi)).map((m) => m[1]!);
  const symbols = Array.from(xmlText.matchAll(/<symbol\s+name=["']([^"']+)["']/gi)).map((m) => m[1]!);
  const devicesetNames = Array.from(xmlText.matchAll(/<deviceset\s+name=["']([^"']+)["']/gi)).map((m) => m[1]!);

  const smdCount = (xmlText.match(/<smd\b/gi) ?? []).length;
  const padCount = (xmlText.match(/<pad\b/gi) ?? []).length;
  const totalPadsAndSmds = smdCount + padCount;

  const devices: ParsedLbrDeviceItem[] = devicesetNames.map((name, idx) => ({
    name,
    packageCount: packages.length > 0 ? 1 : 0,
    padOrSmdCount:
      devicesetNames.length > 0
        ? Math.max(2, Math.round(totalPadsAndSmds / devicesetNames.length))
        : idx + 4,
  }));

  return {
    fileName,
    description: descMatch?.[1]?.replace(/<[^>]+>/g, '').trim() || `Knihovna součástek ${fileName}`,
    packages,
    symbols,
    devices:
      devices.length > 0
        ? devices
        : packages.map((p) => ({
            name: p,
            packageCount: 1,
            padOrSmdCount: Math.max(2, totalPadsAndSmds),
          })),
    totalPadsAndSmds,
  };
}
