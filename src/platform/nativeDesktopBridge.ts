import { invoke } from '@tauri-apps/api/core';
import { open as openDialog, save as saveDialog } from '@tauri-apps/plugin-dialog';
import { readTextFile } from '@tauri-apps/plugin-fs';

export interface SerialPortInfoDto {
  readonly portName: string;
  readonly portType: string;
  readonly description: string;
}

export interface SaveFileOptions {
  readonly defaultFilename: string;
  readonly content: string | Uint8Array;
  readonly mimeType?: string;
  readonly filters?: ReadonlyArray<{
    readonly name: string;
    readonly extensions: string[];
  }>;
}

export interface ManufacturingFolderExportPayload {
  readonly projectName: string;
  readonly bomCsv: string;
  readonly izosOrderSpec: string;
  readonly dxfData: string;
  readonly stlBytes: Uint8Array;
}

export interface ManufacturingFolderResult {
  readonly mode: 'desktop' | 'web';
  readonly targetPathOrName: string;
  readonly fileCount: number;
}

export function isNativeDesktop(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    (window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__,
  );
}

function toUint8Array(content: string | Uint8Array): Uint8Array {
  if (content instanceof Uint8Array) return content;
  return new TextEncoder().encode(content);
}

function triggerBrowserDownload(
  filename: string,
  content: string | Uint8Array,
  mimeType = 'application/octet-stream',
): void {
  if (typeof document === 'undefined') return;
  const bytes = toUint8Array(content);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Unified export saver: uses OS native dialog + Rust file writer in Tauri Desktop,
 * or falls back cleanly to browser Blob download in Web mode.
 */
export async function saveFileSmart(
  options: SaveFileOptions,
): Promise<{ readonly saved: boolean; readonly pathOrFilename: string; readonly native: boolean }> {
  const { defaultFilename, content, mimeType, filters } = options;

  if (isNativeDesktop()) {
    const selectedPath = await saveDialog({
      title: `Uložit ${defaultFilename}`,
      defaultPath: defaultFilename,
      filters: filters ? filters.map((f) => ({ name: f.name, extensions: [...f.extensions] })) : undefined,
    });

    if (!selectedPath) {
      return { saved: false, pathOrFilename: defaultFilename, native: true };
    }

    const bytes = Array.from(toUint8Array(content));
    await invoke('save_native_cad_file', {
      path: selectedPath,
      data: bytes,
    });
    return { saved: true, pathOrFilename: selectedPath, native: true };
  }

  triggerBrowserDownload(defaultFilename, content, mimeType);
  return { saved: true, pathOrFilename: defaultFilename, native: false };
}

/**
 * Opens a .fcad / .fcad.json project file via OS native open dialog in Tauri Desktop.
 */
export async function openProjectFileNative(): Promise<{
  readonly filename: string;
  readonly content: string;
} | null> {
  if (!isNativeDesktop()) return null;

  const picked = await openDialog({
    title: 'Otevřít CAD projekt (.fcad / .json)',
    multiple: false,
    filters: [{ name: 'Cortizo CAD Projekt', extensions: ['fcad', 'json'] }],
  });

  if (!picked || Array.isArray(picked)) return null;
  const content = await readTextFile(picked);
  const filename = picked.split(/[\\/]/).pop() ?? picked;
  return { filename, content };
}

/**
 * Exports a complete manufacturing directory (`Zakazka_<Nazev>/`) with IZOS glass sheet,
 * Cortizo BOM CSV, 2D DXF drawings, and 3D binary STL. Falls back to multi-file download in Web mode.
 */
export async function exportManufacturingFolder(
  payload: ManufacturingFolderExportPayload,
): Promise<ManufacturingFolderResult | null> {
  if (isNativeDesktop()) {
    const pickedFolder = await openDialog({
      title: 'Vyberte cílovou složku pro výrobní balíček zakázky',
      directory: true,
      multiple: false,
    });
    if (!pickedFolder || Array.isArray(pickedFolder)) {
      return null;
    }

    const fullBomCsv = `${payload.bomCsv}\n\n# --- IZOS GLASS SPECIFICATION ---\n${payload.izosOrderSpec}`;
    const createdDir = await invoke<string>('generate_order_package', {
      folderPath: pickedFolder,
      projectName: payload.projectName,
      bomCsv: fullBomCsv,
      dxfData: payload.dxfData,
      stlBytes: Array.from(payload.stlBytes),
    });

    return {
      mode: 'desktop',
      targetPathOrName: createdDir,
      fileCount: 4,
    };
  }

  // Web Browser Fallback: download individual production files
  const safeBase = payload.projectName.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'Zakazka_Cortizo';
  triggerBrowserDownload(`${safeBase}_BOM_Cortizo.csv`, payload.bomCsv, 'text/csv;charset=utf-8;');
  triggerBrowserDownload(`${safeBase}_IZOS_Sklo.txt`, payload.izosOrderSpec, 'text/plain;charset=utf-8;');
  triggerBrowserDownload(`${safeBase}_Vykres.dxf`, payload.dxfData, 'application/dxf');
  triggerBrowserDownload(`${safeBase}_Model3D.stl`, payload.stlBytes, 'application/octet-stream');

  return {
    mode: 'web',
    targetPathOrName: `${safeBase} (4 soubory)`,
    fileCount: 4,
  };
}

export async function getConnectedMachines(): Promise<readonly SerialPortInfoDto[]> {
  if (!isNativeDesktop()) {
    return [];
  }
  return invoke<SerialPortInfoDto[]>('list_serial_ports');
}

export async function sendGcodeToMachine(
  portName: string,
  baudRate: number,
  gcode: string,
): Promise<{ readonly linesSent: number; readonly bytesSent: number }> {
  if (!isNativeDesktop()) {
    throw new Error('Přímý sériový USB přenos G-kódu vyžaduje nativní desktopovou aplikaci.');
  }
  return invoke<{ readonly linesSent: number; readonly bytesSent: number }>(
    'stream_gcode_to_cnc',
    {
      portName,
      baudRate,
      gcode,
    },
  );
}

export async function readCliFileOpen(): Promise<{
  readonly path: string;
  readonly filename: string;
  readonly contentBase64OrUtf8: string;
} | null> {
  if (!isNativeDesktop()) return null;
  return invoke<{
    readonly path: string;
    readonly filename: string;
    readonly contentBase64OrUtf8: string;
  } | null>('handle_cli_file_open');
}
