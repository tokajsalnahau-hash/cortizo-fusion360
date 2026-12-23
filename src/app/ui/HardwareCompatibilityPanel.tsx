import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  HelpCircle,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  Wrench,
  XCircle,
} from 'lucide-react';
import {
  HARDWARE_FAMILY_LABELS_CS,
  HARDWARE_GROOVE_OPTIONS,
  HARDWARE_KIND_LABELS_CS,
  buildHardwarePrepReport,
  evaluateHardwareCompatibility,
  exportHardwarePrepToCsv,
  exportHardwarePrepToJson,
  resolveFamilyIdFromSystemCode,
  resolveNominalProfileDepthMm,
  type CompatibilityStatus,
  type HardwareCatalogEntry,
  type HardwareKind,
  type ProfileHardwareSpec,
} from '../../data/hardware/browser';
import { useHardwareStore } from '../stores/hardwareStore';

export interface ActiveHardwareProfileContext {
  readonly systemCode: string;
  readonly sashLayout: string | null;
  readonly sashWidthMm: number;
  readonly sashHeightMm: number;
  readonly sashWeightKg: number | null;
  readonly profileDepthMm: number | null;
}

export interface HardwareCompatibilityPanelProps {
  readonly isDark: boolean;
  readonly context: ActiveHardwareProfileContext;
  readonly onNotifyStatus?: (message: string) => void;
}

type StatusFilter = 'all' | CompatibilityStatus;

function downloadFile(filename: string, content: string, mime: string): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const SYSTEM_PRESETS = [
  'COR 70',
  'COR 60',
  'COR 2000',
  'COR 4200',
  'COR Vision',
] as const;

export function HardwareCompatibilityPanel({
  isDark,
  context,
  onNotifyStatus,
}: HardwareCompatibilityPanelProps) {
  const customItems = useHardwareStore((s) => s.customItems);
  const selectedHardwareIds = useHardwareStore((s) => s.selectedHardwareIds);
  const grooveBySystem = useHardwareStore((s) => s.grooveBySystem);
  const weightOverrideKg = useHardwareStore((s) => s.weightOverrideKg);
  const depthOverrideMm = useHardwareStore((s) => s.depthOverrideMm);
  const getMergedCatalog = useHardwareStore((s) => s.getMergedCatalog);
  const setGrooveForSystem = useHardwareStore((s) => s.setGrooveForSystem);
  const setWeightOverrideKg = useHardwareStore((s) => s.setWeightOverrideKg);
  const setDepthOverrideMm = useHardwareStore((s) => s.setDepthOverrideMm);
  const toggleSelectedHardware = useHardwareStore((s) => s.toggleSelectedHardware);
  const upsertCustomItem = useHardwareStore((s) => s.upsertCustomItem);
  const deleteCustomItem = useHardwareStore((s) => s.deleteCustomItem);
  const importHardwareText = useHardwareStore((s) => s.importHardwareText);
  const resetCustomCatalog = useHardwareStore((s) => s.resetCustomCatalog);

  const [systemOverride, setSystemOverride] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [expandedId, setExpandedId] = useState<string | null>('hw_tilt_turn_std');
  const [showAddForm, setShowAddForm] = useState(false);
  const [feedback, setFeedback] = useState<{ readonly kind: 'ok' | 'err'; readonly text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Form state for adding custom hardware
  const [formId, setFormId] = useState('');
  const [formName, setFormName] = useState('');
  const [formKind, setFormKind] = useState<HardwareKind>('tilt_turn_gear');
  const [formFamily, setFormFamily] = useState('window_turn_tilt');
  const [formGroove, setFormGroove] = useState('cortizo_cor70_cam');
  const [formWeightLimit, setFormWeightLimit] = useState('150');
  const [formMaxWidth, setFormMaxWidth] = useState('1600');
  const [formMaxHeight, setFormMaxHeight] = useState('2400');
  const [formMinDepth, setFormMinDepth] = useState('60');
  const [formPartNumber, setFormPartNumber] = useState('');
  const [formOpName, setFormOpName] = useState('drill_handle_hole');
  const [formOpDepth, setFormOpDepth] = useState('45');
  const [formOpPos, setFormOpPos] = useState('1050');

  const activeSystemCode = systemOverride ?? context.systemCode;
  const effectiveFamilyId = useMemo(
    () =>
      resolveFamilyIdFromSystemCode(
        activeSystemCode,
        systemOverride ? null : context.sashLayout,
      ),
    [activeSystemCode, context.sashLayout, systemOverride],
  );
  const activeGroove = grooveBySystem[activeSystemCode] ?? 'unknown';
  const nominalDepth =
    context.profileDepthMm ?? resolveNominalProfileDepthMm(activeSystemCode);

  const spec: ProfileHardwareSpec = useMemo(
    () => ({
      systemCode: activeSystemCode,
      familyId: effectiveFamilyId,
      sashWidthMm: context.sashWidthMm,
      sashHeightMm: context.sashHeightMm,
      sashWeightKg: weightOverrideKg ?? context.sashWeightKg,
      profileDepthMm: depthOverrideMm ?? nominalDepth,
      grooveType: activeGroove === 'unknown' ? null : activeGroove,
    }),
    [
      activeGroove,
      activeSystemCode,
      context.sashHeightMm,
      context.sashWeightKg,
      context.sashWidthMm,
      depthOverrideMm,
      effectiveFamilyId,
      nominalDepth,
      weightOverrideKg,
    ],
  );

  const catalog = useMemo(() => {
    void customItems;
    return getMergedCatalog();
  }, [customItems, getMergedCatalog]);

  const evaluated = useMemo(
    () =>
      catalog.map((item) => ({
        item,
        result: evaluateHardwareCompatibility(item, spec),
      })),
    [catalog, spec],
  );

  const counts = useMemo(() => {
    let compatible = 0;
    let unknown = 0;
    let incompatible = 0;
    for (const row of evaluated) {
      if (row.result.status === 'compatible') compatible += 1;
      else if (row.result.status === 'unknown') unknown += 1;
      else incompatible += 1;
    }
    return { compatible, unknown, incompatible };
  }, [evaluated]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return evaluated.filter(({ item, result }) => {
      if (statusFilter !== 'all' && result.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.name_cs.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        (item.partNumber ?? '').toLowerCase().includes(q) ||
        (HARDWARE_KIND_LABELS_CS[item.kind] ?? '').toLowerCase().includes(q)
      );
    });
  }, [evaluated, searchQuery, statusFilter]);

  const prepReport = useMemo(
    () => buildHardwarePrepReport(catalog, spec, selectedHardwareIds),
    [catalog, selectedHardwareIds, spec],
  );

  const borderCls = isDark ? 'border-[#2c3442]' : 'border-slate-300';
  const mutedCls = isDark ? 'text-slate-400' : 'text-slate-600';
  const cardBg = isDark ? 'bg-[#161c26]' : 'bg-slate-50';
  const inputCls = `w-full rounded border px-2 py-1 text-xs font-mono tabular-nums focus:outline-none focus:ring-1 focus:ring-blue-500 ${
    isDark
      ? 'border-[#334054] bg-[#141922] text-slate-100'
      : 'border-slate-300 bg-white text-slate-900'
  }`;

  const emitFeedback = (kind: 'ok' | 'err', text: string) => {
    setFeedback({ kind, text });
    onNotifyStatus?.(text);
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const res = importHardwareText(text, file.name);
    if (!res.ok) {
      emitFeedback('err', res.errorCs);
      return;
    }
    emitFeedback('ok', `Importováno položek kování: ${res.importedCount} (${file.name}).`);
  };

  const handleAddCustomSubmit = () => {
    const normalizedId = formId
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (!normalizedId || !formName.trim()) {
      emitFeedback('err', 'Vyplňte ID a český název kování.');
      return;
    }
    const weightLimit = formWeightLimit.trim() === '' ? null : Number(formWeightLimit);
    const maxWidth = formMaxWidth.trim() === '' ? null : Number(formMaxWidth);
    const maxHeight = formMaxHeight.trim() === '' ? null : Number(formMaxHeight);
    const minDepth = formMinDepth.trim() === '' ? null : Number(formMinDepth);
    const opDepth = Number(formOpDepth);
    const opPos = formOpPos.trim() === '' ? null : Number(formOpPos);

    const newItem: HardwareCatalogEntry = {
      schemaVersion: 1,
      id: normalizedId,
      name_cs: formName.trim(),
      name_en: formName.trim(),
      kind: formKind,
      compatibleFamilies: [formFamily],
      compatibleGrooves: formGroove === 'unknown' ? null : [formGroove],
      weightLimit_kg: weightLimit && Number.isFinite(weightLimit) && weightLimit > 0 ? weightLimit : null,
      sashWidthMax_mm: maxWidth && Number.isFinite(maxWidth) && maxWidth > 0 ? maxWidth : null,
      sashHeightMax_mm: maxHeight && Number.isFinite(maxHeight) && maxHeight > 0 ? maxHeight : null,
      minProfileDepth_mm: minDepth && Number.isFinite(minDepth) && minDepth > 0 ? minDepth : null,
      manufacturer: 'Vlastní',
      partNumber: formPartNumber.trim() || null,
      dimensions_mm: {
        width: 20,
        depth: 40,
        length: 1000,
      },
      machiningOps: [
        {
          operation: formOpName || 'custom_machining',
          diameter_mm: formOpName.includes('drill') ? 12 : null,
          width_mm: formOpName.includes('milling') ? 18 : null,
          length_mm: formOpName.includes('milling') ? 160 : null,
          depth_mm: Number.isFinite(opDepth) && opDepth > 0 ? opDepth : 10,
          position_from_bottom_mm: opPos != null && Number.isFinite(opPos) && opPos >= 0 ? opPos : null,
        },
      ],
      source: {
        document: 'Uživatelský záznam',
        pages: [],
        hash: null,
      },
      isCustom: true,
    };

    const res = upsertCustomItem(newItem);
    if (!res.ok) {
      emitFeedback('err', res.errorCs);
      return;
    }
    setShowAddForm(false);
    setFormId('');
    setFormName('');
    setFormPartNumber('');
    setExpandedId(normalizedId);
    emitFeedback('ok', `Uloženo vlastní kování "${newItem.name_cs}" do localStorage.`);
  };

  const statusBadge = (status: CompatibilityStatus) => {
    if (status === 'compatible') {
      return (
        <span className="inline-flex items-center gap-1 rounded bg-emerald-950/70 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
          Kompatibilní
        </span>
      );
    }
    if (status === 'incompatible') {
      return (
        <span className="inline-flex items-center gap-1 rounded bg-rose-950/70 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
          <XCircle className="h-3 w-3" aria-hidden="true" />
          Nekompatibilní
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded bg-amber-950/70 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
        <HelpCircle className="h-3 w-3" aria-hidden="true" />
        Neznámé
      </span>
    );
  };

  return (
    <div data-testid="hardware-compatibility-panel" className="flex flex-col text-xs">
      {/* Kontext aktivního profilu */}
      <section className={`space-y-2 border-b px-3 py-2.5 ${borderCls}`}>
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Aktivní profil a křídlo</h3>
          {(systemOverride || weightOverrideKg != null || depthOverrideMm != null) && (
            <button
              type="button"
              onClick={() => {
                setSystemOverride(null);
                setWeightOverrideKg(null);
                setDepthOverrideMm(null);
              }}
              className={`cursor-pointer text-[10px] underline ${mutedCls}`}
            >
              Obnovit z modelu
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Systém Cortizo</span>
            <select
              aria-label="Systém Cortizo"
              value={activeSystemCode}
              onChange={(e) => setSystemOverride(e.target.value)}
              className={inputCls}
            >
              {SYSTEM_PRESETS.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
              {!SYSTEM_PRESETS.includes(activeSystemCode as (typeof SYSTEM_PRESETS)[number]) && (
                <option value={activeSystemCode}>{activeSystemCode}</option>
              )}
            </select>
          </label>
          <label className="block">
            <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Typ drážky</span>
            <select
              aria-label="Typ drážky profilu"
              data-testid="hardware-groove-select"
              value={activeGroove}
              onChange={(e) => setGrooveForSystem(activeSystemCode, e.target.value)}
              className={inputCls}
            >
              {HARDWARE_GROOVE_OPTIONS.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.labelCs}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Hmotnost křídla (kg)</span>
            <input
              type="number"
              min="1"
              step="1"
              aria-label="Hmotnost křídla (kg)"
              data-testid="hardware-weight-input"
              placeholder="neznámá"
              value={weightOverrideKg ?? context.sashWeightKg ?? ''}
              onChange={(e) => {
                const raw = e.target.value.trim();
                setWeightOverrideKg(raw === '' ? null : Number(raw));
              }}
              className={inputCls}
            />
          </label>
          <label className="block">
            <span className={`mb-0.5 block text-[10px] ${mutedCls}`}>Hloubka profilu (mm)</span>
            <input
              type="number"
              min="20"
              step="1"
              aria-label="Hloubka profilu (mm)"
              data-testid="hardware-depth-input"
              placeholder="neznámá"
              value={depthOverrideMm ?? nominalDepth ?? ''}
              onChange={(e) => {
                const raw = e.target.value.trim();
                setDepthOverrideMm(raw === '' ? null : Number(raw));
              }}
              className={inputCls}
            />
          </label>
        </div>

        <div className={`grid grid-cols-2 gap-x-2 gap-y-0.5 rounded border px-2 py-1.5 text-[10px] ${borderCls} ${cardBg}`}>
          <span className={mutedCls}>Rodina:</span>
          <span className="text-right font-medium">
            {effectiveFamilyId ? (HARDWARE_FAMILY_LABELS_CS[effectiveFamilyId] ?? effectiveFamilyId) : 'Neznámá'}
          </span>
          <span className={mutedCls}>Rozměr křídla:</span>
          <span className="text-right font-mono tabular-nums">
            {Math.round(context.sashWidthMm)} × {Math.round(context.sashHeightMm)} mm
          </span>
        </div>
      </section>

      {/* Souhrn & filtry */}
      <section className={`space-y-2 border-b px-3 py-2 ${borderCls}`}>
        <div className="grid grid-cols-3 gap-1.5 text-center text-[10px]">
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'compatible' ? 'all' : 'compatible')}
            className={`cursor-pointer rounded border px-1.5 py-1 ${
              statusFilter === 'compatible'
                ? 'border-emerald-500 bg-emerald-950/60 text-emerald-200'
                : `${borderCls} ${cardBg} text-emerald-400`
            }`}
          >
            <div className="font-mono text-sm font-semibold tabular-nums">{counts.compatible}</div>
            Kompatibilní
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'unknown' ? 'all' : 'unknown')}
            className={`cursor-pointer rounded border px-1.5 py-1 ${
              statusFilter === 'unknown'
                ? 'border-amber-500 bg-amber-950/60 text-amber-200'
                : `${borderCls} ${cardBg} text-amber-400`
            }`}
          >
            <div className="font-mono text-sm font-semibold tabular-nums">{counts.unknown}</div>
            Neznámé
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'incompatible' ? 'all' : 'incompatible')}
            className={`cursor-pointer rounded border px-1.5 py-1 ${
              statusFilter === 'incompatible'
                ? 'border-rose-500 bg-rose-950/60 text-rose-200'
                : `${borderCls} ${cardBg} text-rose-400`
            }`}
          >
            <div className="font-mono text-sm font-semibold tabular-nums">{counts.incompatible}</div>
            Nekompatibilní
          </button>
        </div>

        <div className="relative">
          <Search className={`pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${mutedCls}`} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Hledat kování, kód, typ…"
            aria-label="Hledat kování"
            className={`${inputCls} pl-7 font-sans`}
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1 rounded bg-blue-600 px-2 py-1 text-[10px] font-medium text-white hover:bg-blue-500"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            Nové kování
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-1 text-[10px] font-medium ${borderCls} hover:bg-slate-700/40`}
          >
            <Upload className="h-3 w-3" aria-hidden="true" />
            Import YAML/JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".yaml,.yml,.json"
            onChange={(e) => {
              void handleImportFile(e);
            }}
            className="hidden"
          />
          {customItems.length > 0 && (
            <button
              type="button"
              onClick={() => {
                resetCustomCatalog();
                emitFeedback('ok', 'Vlastní položky byly odstraněny, katalog obnoven.');
              }}
              className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-1 text-[10px] ${borderCls} ${mutedCls} hover:text-slate-200`}
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset
            </button>
          )}
        </div>

        {feedback && (
          <div
            role="status"
            className={`rounded border px-2 py-1 text-[10px] ${
              feedback.kind === 'ok'
                ? 'border-emerald-700/60 bg-emerald-950/40 text-emerald-300'
                : 'border-rose-700/60 bg-rose-950/40 text-rose-300'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </section>

      {/* Formulář pro přidání vlastního kování */}
      {showAddForm && (
        <section className={`space-y-1.5 border-b px-3 py-2.5 ${borderCls} ${cardBg}`}>
          <h4 className="font-semibold">Přidat vlastní kování</h4>
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="text"
              placeholder="ID (např. hw_roto_nx)"
              value={formId}
              onChange={(e) => setFormId(e.target.value)}
              className={inputCls}
            />
            <input
              type="text"
              placeholder="Obj. kód"
              value={formPartNumber}
              onChange={(e) => setFormPartNumber(e.target.value)}
              className={inputCls}
            />
          </div>
          <input
            type="text"
            placeholder="Název kování (CS)"
            value={formName}
            onChange={(e) => setFormName(e.target.value)}
            className={`${inputCls} font-sans`}
          />
          <div className="grid grid-cols-2 gap-1.5">
            <select
              value={formKind}
              onChange={(e) => setFormKind(e.target.value as HardwareKind)}
              className={`${inputCls} font-sans`}
            >
              {(Object.keys(HARDWARE_KIND_LABELS_CS) as HardwareKind[]).map((k) => (
                <option key={k} value={k}>
                  {HARDWARE_KIND_LABELS_CS[k]}
                </option>
              ))}
            </select>
            <select
              value={formFamily}
              onChange={(e) => setFormFamily(e.target.value)}
              className={`${inputCls} font-sans`}
            >
              {Object.entries(HARDWARE_FAMILY_LABELS_CS).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <select
              value={formGroove}
              onChange={(e) => setFormGroove(e.target.value)}
              className={`${inputCls} font-sans`}
            >
              {HARDWARE_GROOVE_OPTIONS.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.labelCs}
                </option>
              ))}
            </select>
            <input
              type="number"
              placeholder="Nosnost (kg)"
              value={formWeightLimit}
              onChange={(e) => setFormWeightLimit(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <input
              type="number"
              placeholder="Max Š"
              title="Maximální šířka křídla (mm)"
              value={formMaxWidth}
              onChange={(e) => setFormMaxWidth(e.target.value)}
              className={inputCls}
            />
            <input
              type="number"
              placeholder="Max V"
              title="Maximální výška křídla (mm)"
              value={formMaxHeight}
              onChange={(e) => setFormMaxHeight(e.target.value)}
              className={inputCls}
            />
            <input
              type="number"
              placeholder="Min hl."
              title="Minimální hloubka profilu (mm)"
              value={formMinDepth}
              onChange={(e) => setFormMinDepth(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <select
              value={formOpName}
              onChange={(e) => setFormOpName(e.target.value)}
              className={`${inputCls} font-sans`}
            >
              <option value="drill_handle_hole">Vrtání kliky</option>
              <option value="milling_gear_housing">Frézování převodovky</option>
              <option value="milling_carriage_pocket">Kapsa vozíku</option>
              <option value="drill_cylinder_hole">Otvor vložky</option>
            </select>
            <input
              type="number"
              placeholder="Hloubka"
              title="Hloubka obrábění (mm)"
              value={formOpDepth}
              onChange={(e) => setFormOpDepth(e.target.value)}
              className={inputCls}
            />
            <input
              type="number"
              placeholder="Pozice"
              title="Pozice od spodu křídla (mm)"
              value={formOpPos}
              onChange={(e) => setFormOpPos(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className={`cursor-pointer rounded border px-2 py-1 text-[10px] ${borderCls}`}
            >
              Zrušit
            </button>
            <button
              type="button"
              onClick={handleAddCustomSubmit}
              className="cursor-pointer rounded bg-emerald-600 px-2.5 py-1 text-[10px] font-medium text-white hover:bg-emerald-500"
            >
              Uložit kování
            </button>
          </div>
        </section>
      )}

      {/* Seznam kování */}
      <section className={`divide-y border-b ${borderCls}`}>
        {filtered.length === 0 && (
          <p className={`px-3 py-4 text-center text-[11px] ${mutedCls}`}>
            Žádná položka kování neodpovídá filtru.
          </p>
        )}
        {filtered.map(({ item, result }) => {
          const isExpanded = expandedId === item.id;
          const isSelected = selectedHardwareIds.includes(item.id);
          return (
            <div key={item.id} data-testid={`hardware-item-${item.id}`} className="px-3 py-2">
              <div className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => toggleSelectedHardware(item.id)}
                  aria-label={`Zahrnout ${item.name_cs} do hardware_prep`}
                  className="mt-0.5 cursor-pointer accent-blue-500"
                />
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : item.id)}
                    className="flex w-full cursor-pointer items-start justify-between gap-1.5 text-left"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 font-medium leading-tight">
                        {isExpanded ? (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" />
                        )}
                        <span className="truncate">{item.name_cs}</span>
                      </div>
                      <div className={`mt-0.5 pl-4 text-[10px] ${mutedCls}`}>
                        {HARDWARE_KIND_LABELS_CS[item.kind]}
                        {item.partNumber ? ` · ${item.partNumber}` : ''}
                        {item.isCustom ? ' · Vlastní' : ''}
                      </div>
                    </div>
                    <div className="shrink-0">{statusBadge(result.status)}</div>
                  </button>

                  {result.weightUtilizationPct != null && (
                    <div className="mt-1.5 pl-4">
                      <div className="flex justify-between text-[10px]">
                        <span className={mutedCls}>Využití nosnosti</span>
                        <span
                          className={`font-mono tabular-nums ${
                            result.weightUtilizationPct > 100
                              ? 'text-rose-400'
                              : result.weightUtilizationPct > 85
                                ? 'text-amber-400'
                                : 'text-emerald-400'
                          }`}
                        >
                          {result.weightUtilizationPct} %
                        </span>
                      </div>
                      <div className={`mt-0.5 h-1.5 w-full overflow-hidden rounded-full ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`}>
                        <div
                          className={`h-full transition-all ${
                            result.weightUtilizationPct > 100
                              ? 'bg-rose-500'
                              : result.weightUtilizationPct > 85
                                ? 'bg-amber-400'
                                : 'bg-emerald-500'
                          }`}
                          style={{ width: `${Math.min(100, result.weightUtilizationPct)}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {isExpanded && (
                    <div className={`mt-2 space-y-1.5 rounded border p-2 text-[10px] ${borderCls} ${cardBg}`}>
                      {result.checks.map((chk) => (
                        <div key={chk.id} className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-medium">{chk.labelCs}: </span>
                            <span className={mutedCls}>{chk.messageCs}</span>
                          </div>
                          <span
                            className={`shrink-0 font-mono font-semibold ${
                              chk.status === 'ok'
                                ? 'text-emerald-400'
                                : chk.status === 'fail'
                                  ? 'text-rose-400'
                                  : 'text-amber-400'
                            }`}
                          >
                            {chk.status === 'ok' ? 'OK' : chk.status === 'fail' ? 'CHYBA' : 'NEZNÁMÉ'}
                          </span>
                        </div>
                      ))}

                      <div className={`flex items-center justify-between border-t pt-1.5 ${borderCls} ${mutedCls}`}>
                        <span>
                          Zdroj: {item.source.document ?? 'Chybí zdroj'}
                          {item.source.pages.length > 0 ? ` (str. ${item.source.pages.join(', ')})` : ''}
                        </span>
                        {item.isCustom && (
                          <button
                            type="button"
                            onClick={() => {
                              deleteCustomItem(item.id);
                              emitFeedback('ok', `Odstraněno vlastní kování "${item.name_cs}".`);
                            }}
                            className="inline-flex cursor-pointer items-center gap-0.5 text-rose-400 hover:text-rose-300"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            Smazat
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </section>

      {/* Výstup hardware_prep */}
      <section data-testid="hardware-prep-section" className="space-y-2 px-3 py-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-semibold">
            <Wrench className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
            <span>Výstup hardware_prep</span>
          </div>
          <span className={`font-mono text-[10px] tabular-nums ${mutedCls}`}>
            {prepReport.machiningSteps.length} operací
          </span>
        </div>

        {prepReport.blockingWarningsCs.length > 0 && (
          <div className="space-y-1 rounded border border-rose-700/60 bg-rose-950/40 px-2 py-1.5 text-[10px] text-rose-300">
            <div className="flex items-center gap-1 font-semibold">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Varování před výrobou ({prepReport.blockingWarningsCs.length})
            </div>
            <ul className="space-y-0.5 pl-4">
              {prepReport.blockingWarningsCs.slice(0, 4).map((warn, idx) => (
                <li key={idx}>• {warn}</li>
              ))}
            </ul>
          </div>
        )}

        {prepReport.hasUnverifiedData && (
          <div className="rounded border border-amber-700/50 bg-amber-950/30 px-2 py-1 text-[10px] text-amber-300">
            Vybraná sestava obsahuje kování se stavem <strong>Neznámé</strong> — před spuštěním CNC ověřte katalog.
          </div>
        )}

        {prepReport.machiningSteps.length === 0 ? (
          <p className={`text-[10px] ${mutedCls}`}>
            Vyberte alespoň jednu položku kování pro vygenerování obráběcích operací.
          </p>
        ) : (
          <div className={`divide-y rounded border ${borderCls} ${cardBg}`}>
            {prepReport.machiningSteps.map((step, idx) => (
              <div key={`${step.hardwareId}-${step.operation}-${idx}`} className="px-2 py-1.5 text-[10px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{step.operationLabelCs}</span>
                  <span className="font-mono tabular-nums text-blue-300">
                    hl. {step.depthMm} mm
                  </span>
                </div>
                <div className={`mt-0.5 flex flex-wrap gap-x-2 font-mono tabular-nums ${mutedCls}`}>
                  <span>{step.hardwareNameCs}</span>
                  {step.diameterMm != null && <span>Ø {step.diameterMm} mm</span>}
                  {step.widthMm != null && step.lengthMm != null && (
                    <span>
                      {step.widthMm}×{step.lengthMm} mm
                    </span>
                  )}
                  {step.positionFromBottomMm != null && (
                    <span>↑ {step.positionFromBottomMm} mm</span>
                  )}
                </div>
                {step.warningsCs.length > 0 && (
                  <p className="mt-0.5 text-amber-400">{step.warningsCs[0]}</p>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={prepReport.machiningSteps.length === 0}
            onClick={() => {
              downloadFile(
                `hardware-prep-${activeSystemCode.toLowerCase().replace(/\s+/g, '-')}.csv`,
                exportHardwarePrepToCsv(prepReport),
                'text/csv;charset=utf-8',
              );
              emitFeedback('ok', 'Exportován podklad hardware_prep (CSV).');
            }}
            className="inline-flex cursor-pointer items-center justify-center gap-1 rounded bg-blue-600 px-2 py-1.5 text-[11px] font-medium text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export CSV
          </button>
          <button
            type="button"
            disabled={prepReport.machiningSteps.length === 0}
            onClick={() => {
              downloadFile(
                `hardware-prep-${activeSystemCode.toLowerCase().replace(/\s+/g, '-')}.json`,
                exportHardwarePrepToJson(prepReport),
                'application/json;charset=utf-8',
              );
              emitFeedback('ok', 'Exportován podklad hardware_prep (JSON).');
            }}
            className={`inline-flex cursor-pointer items-center justify-center gap-1 rounded border px-2 py-1.5 text-[11px] font-medium ${borderCls} hover:bg-slate-700/40 disabled:cursor-not-allowed disabled:opacity-40`}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export JSON
          </button>
        </div>
      </section>
    </div>
  );
}
