import { create } from 'zustand';
import { parseSystemYaml } from '../../data/configurator/yamlParser';
import {
  DEFAULT_HARDWARE_CATALOG,
  hardwareCatalogEntrySchema,
  type HardwareCatalogEntry,
} from '../../data/hardware/browser';

export const HARDWARE_STORAGE_KEY = 'cad808_hardware_layer_v1';

export interface HardwarePersistedState {
  readonly schemaVersion: 1;
  readonly customItems: readonly HardwareCatalogEntry[];
  readonly selectedHardwareIds: readonly string[];
  readonly grooveBySystem: Readonly<Record<string, string>>;
}

export interface HardwareStoreState {
  readonly customItems: readonly HardwareCatalogEntry[];
  readonly selectedHardwareIds: readonly string[];
  readonly grooveBySystem: Readonly<Record<string, string>>;
  readonly weightOverrideKg: number | null;
  readonly depthOverrideMm: number | null;

  getMergedCatalog: () => readonly HardwareCatalogEntry[];
  setGrooveForSystem: (systemCode: string, grooveId: string) => void;
  setWeightOverrideKg: (weightKg: number | null) => void;
  setDepthOverrideMm: (depthMm: number | null) => void;
  toggleSelectedHardware: (hardwareId: string) => void;
  upsertCustomItem: (
    item: HardwareCatalogEntry,
  ) => { readonly ok: true } | { readonly ok: false; readonly errorCs: string };
  deleteCustomItem: (hardwareId: string) => void;
  importHardwareText: (
    rawText: string,
    fileName?: string,
  ) => { readonly ok: true; readonly importedCount: number } | { readonly ok: false; readonly errorCs: string };
  resetCustomCatalog: () => void;
}

const DEFAULT_PERSISTED_STATE: HardwarePersistedState = {
  schemaVersion: 1,
  customItems: [],
  selectedHardwareIds: ['hw_tilt_turn_std'],
  grooveBySystem: {},
};

export function serializeHardwareState(state: HardwarePersistedState): string {
  return JSON.stringify(state);
}

export function deserializeHardwareState(raw: string | null): HardwarePersistedState {
  if (!raw) return DEFAULT_PERSISTED_STATE;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return DEFAULT_PERSISTED_STATE;
    }
    const obj = parsed as Record<string, unknown>;
    const rawItems = Array.isArray(obj['customItems']) ? obj['customItems'] : [];
    const validItems: HardwareCatalogEntry[] = [];
    for (const candidate of rawItems) {
      const check = hardwareCatalogEntrySchema.safeParse(candidate);
      if (check.success) {
        validItems.push({ ...check.data, isCustom: true });
      }
    }
    const rawSelected = Array.isArray(obj['selectedHardwareIds']) ? obj['selectedHardwareIds'] : [];
    const selectedHardwareIds = rawSelected.filter((id): id is string => typeof id === 'string');
    const rawGrooves =
      obj['grooveBySystem'] && typeof obj['grooveBySystem'] === 'object'
        ? (obj['grooveBySystem'] as Record<string, unknown>)
        : {};
    const grooveBySystem: Record<string, string> = { ...DEFAULT_PERSISTED_STATE.grooveBySystem };
    for (const [k, v] of Object.entries(rawGrooves)) {
      if (typeof v === 'string' && v.trim().length > 0) {
        grooveBySystem[k] = v;
      }
    }
    return {
      schemaVersion: 1,
      customItems: validItems,
      selectedHardwareIds:
        selectedHardwareIds.length > 0 ? selectedHardwareIds : DEFAULT_PERSISTED_STATE.selectedHardwareIds,
      grooveBySystem,
    };
  } catch {
    return DEFAULT_PERSISTED_STATE;
  }
}

function loadFromLocalStorage(): HardwarePersistedState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return DEFAULT_PERSISTED_STATE;
  }
  try {
    return deserializeHardwareState(window.localStorage.getItem(HARDWARE_STORAGE_KEY));
  } catch {
    return DEFAULT_PERSISTED_STATE;
  }
}

function saveToLocalStorage(state: HardwarePersistedState): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(HARDWARE_STORAGE_KEY, serializeHardwareState(state));
  } catch {
    // Tiché ignorování při zaplněném nebo blokovaném localStorage
  }
}

export function mergeHardwareCatalogs(
  defaults: readonly HardwareCatalogEntry[],
  custom: readonly HardwareCatalogEntry[],
): readonly HardwareCatalogEntry[] {
  const byId = new Map<string, HardwareCatalogEntry>();
  for (const item of defaults) {
    byId.set(item.id, item);
  }
  for (const item of custom) {
    byId.set(item.id, { ...item, isCustom: true });
  }
  return Array.from(byId.values());
}

const initialPersisted = loadFromLocalStorage();

export const useHardwareStore = create<HardwareStoreState>((set, get) => ({
  customItems: initialPersisted.customItems,
  selectedHardwareIds: initialPersisted.selectedHardwareIds,
  grooveBySystem: initialPersisted.grooveBySystem,
  weightOverrideKg: null,
  depthOverrideMm: null,

  getMergedCatalog: () => mergeHardwareCatalogs(DEFAULT_HARDWARE_CATALOG, get().customItems),

  setGrooveForSystem: (systemCode, grooveId) => {
    set((state) => {
      const nextGrooves = { ...state.grooveBySystem, [systemCode]: grooveId };
      saveToLocalStorage({
        schemaVersion: 1,
        customItems: state.customItems,
        selectedHardwareIds: state.selectedHardwareIds,
        grooveBySystem: nextGrooves,
      });
      return { grooveBySystem: nextGrooves };
    });
  },

  setWeightOverrideKg: (weightKg) => set({ weightOverrideKg: weightKg }),

  setDepthOverrideMm: (depthMm) => set({ depthOverrideMm: depthMm }),

  toggleSelectedHardware: (hardwareId) => {
    set((state) => {
      const exists = state.selectedHardwareIds.includes(hardwareId);
      const nextSelected = exists
        ? state.selectedHardwareIds.filter((id) => id !== hardwareId)
        : [...state.selectedHardwareIds, hardwareId];
      saveToLocalStorage({
        schemaVersion: 1,
        customItems: state.customItems,
        selectedHardwareIds: nextSelected,
        grooveBySystem: state.grooveBySystem,
      });
      return { selectedHardwareIds: nextSelected };
    });
  },

  upsertCustomItem: (candidate) => {
    const validated = hardwareCatalogEntrySchema.safeParse({ ...candidate, isCustom: true });
    if (!validated.success) {
      const firstIssue = validated.error.issues[0];
      return {
        ok: false,
        errorCs: firstIssue
          ? `Neplatný údaj (${firstIssue.path.join('.')}): ${firstIssue.message}`
          : 'Neplatný záznam kování.',
      };
    }
    const cleanItem: HardwareCatalogEntry = { ...validated.data, isCustom: true };
    set((state) => {
      const filtered = state.customItems.filter((i) => i.id !== cleanItem.id);
      const nextCustom = [...filtered, cleanItem];
      const nextSelected = state.selectedHardwareIds.includes(cleanItem.id)
        ? state.selectedHardwareIds
        : [...state.selectedHardwareIds, cleanItem.id];
      saveToLocalStorage({
        schemaVersion: 1,
        customItems: nextCustom,
        selectedHardwareIds: nextSelected,
        grooveBySystem: state.grooveBySystem,
      });
      return { customItems: nextCustom, selectedHardwareIds: nextSelected };
    });
    return { ok: true };
  },

  deleteCustomItem: (hardwareId) => {
    set((state) => {
      const nextCustom = state.customItems.filter((i) => i.id !== hardwareId);
      const nextSelected = state.selectedHardwareIds.filter((id) => id !== hardwareId);
      saveToLocalStorage({
        schemaVersion: 1,
        customItems: nextCustom,
        selectedHardwareIds: nextSelected,
        grooveBySystem: state.grooveBySystem,
      });
      return { customItems: nextCustom, selectedHardwareIds: nextSelected };
    });
  },

  importHardwareText: (rawText, fileName = 'hardware.yaml') => {
    const trimmed = rawText.trim();
    if (!trimmed) {
      return { ok: false, errorCs: 'Soubor je prázdný.' };
    }
    let parsedData: unknown;
    const isJson = fileName.toLowerCase().endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[');
    if (isJson) {
      try {
        parsedData = JSON.parse(trimmed);
      } catch (err) {
        return {
          ok: false,
          errorCs: `Chyba JSON v "${fileName}": ${err instanceof Error ? err.message : 'neplatný formát'}`,
        };
      }
    } else {
      const yamlRes = parseSystemYaml(trimmed);
      if (!yamlRes.ok) {
        return {
          ok: false,
          errorCs: `Chyba YAML v "${fileName}": ${yamlRes.issue.message_cs}`,
        };
      }
      parsedData = yamlRes.data;
    }

    const candidates = Array.isArray(parsedData) ? parsedData : [parsedData];
    const validEntries: HardwareCatalogEntry[] = [];
    for (const candidate of candidates) {
      const res = hardwareCatalogEntrySchema.safeParse(candidate);
      if (!res.success) {
        const first = res.error.issues[0];
        return {
          ok: false,
          errorCs: `Neplatné schéma v "${fileName}" (${first?.path.join('.') ?? 'root'}): ${first?.message ?? 'chyba'}`,
        };
      }
      validEntries.push({ ...res.data, isCustom: true });
    }

    if (validEntries.length === 0) {
      return { ok: false, errorCs: 'Soubor neobsahuje žádnou položku kování.' };
    }

    set((state) => {
      const byId = new Map(state.customItems.map((i) => [i.id, i]));
      const nextSelected = new Set(state.selectedHardwareIds);
      for (const entry of validEntries) {
        byId.set(entry.id, entry);
        nextSelected.add(entry.id);
      }
      const nextCustom = Array.from(byId.values());
      const nextSelectedArr = Array.from(nextSelected);
      saveToLocalStorage({
        schemaVersion: 1,
        customItems: nextCustom,
        selectedHardwareIds: nextSelectedArr,
        grooveBySystem: state.grooveBySystem,
      });
      return { customItems: nextCustom, selectedHardwareIds: nextSelectedArr };
    });

    return { ok: true, importedCount: validEntries.length };
  },

  resetCustomCatalog: () => {
    saveToLocalStorage(DEFAULT_PERSISTED_STATE);
    set({
      customItems: DEFAULT_PERSISTED_STATE.customItems,
      selectedHardwareIds: DEFAULT_PERSISTED_STATE.selectedHardwareIds,
      grooveBySystem: DEFAULT_PERSISTED_STATE.grooveBySystem,
      weightOverrideKg: null,
      depthOverrideMm: null,
    });
  },
}));
