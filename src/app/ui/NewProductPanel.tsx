import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Layers, PlusCircle } from 'lucide-react';
import {
  buildProductInputSchema,
  getInitialProductFormValues,
  getProductTypeById,
  groupProductTypesByCategory,
  type ProductTypeDefinition,
} from '../../data/systems/productTypes';
import { useUiStore } from '../stores/uiStore';

export interface NewProductPanelProps {
  readonly isDark: boolean;
  readonly onCreateProduct?: (
    productType: ProductTypeDefinition,
    values: Readonly<Record<string, number | string | null>>,
  ) => void;
}

/**
 * Panel „Nový výrobek“ nad `PRODUCT_TYPES` (`src/data/systems/productTypes.ts`).
 * - Seskupuje typy podle kategorií: okna, dveře, posuvné, střechy, atypické, rohovníky/spojovníky.
 * - Po výběru vykreslí formulář podle `requiredInputs` a validuje ho Zodem.
 * - Čísla v mm; chybějící katalogové údaje jsou označeny viditelným štítkem „doplnit z katalogu“.
 * - Výběr typu se ukládá přes `useUiStore`.
 */
export function NewProductPanel({ isDark, onCreateProduct }: NewProductPanelProps) {
  const selectedId = useUiStore((s) => s.selectedProductTypeId);
  const setSelectedId = useUiStore((s) => s.setSelectedProductTypeId);
  const setStatusMessage = useUiStore((s) => s.setStatusMessage);

  const grouped = useMemo(() => groupProductTypesByCategory(), []);
  const activeType = useMemo(() => getProductTypeById(selectedId), [selectedId]);

  const [formValues, setFormValues] = useState<Record<string, number | string | null>>(() =>
    activeType ? getInitialProductFormValues(activeType) : {},
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submittedOk, setSubmittedOk] = useState<string | null>(null);

  const handleSelectType = (type: ProductTypeDefinition) => {
    setSelectedId(type.id);
    setFormValues(getInitialProductFormValues(type));
    setErrors({});
    setSubmittedOk(null);
    setStatusMessage(`Nový výrobek: vybrán typ „${type.nameCs}“.`);
  };

  const handleValidateAndSubmit = () => {
    if (!activeType) return;
    const schema = buildProductInputSchema(activeType);
    const parsed = schema.safeParse(formValues);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'root');
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      setSubmittedOk(null);
      return;
    }

    setErrors({});
    const missingCatalog = activeType.requiredInputs.filter(
      (f) => f.isCatalogField && (formValues[f.key] == null || formValues[f.key] === ''),
    );
    const msg =
      missingCatalog.length > 0
        ? `Výrobek „${activeType.nameCs}“ připraven s upozorněním: ${missingCatalog.length} polí doplnit z katalogu.`
        : `Výrobek „${activeType.nameCs}“ validován a připraven.`;
    setSubmittedOk(msg);
    setStatusMessage(msg);
    onCreateProduct?.(activeType, formValues);
  };

  const borderCls = isDark ? 'border-[#2c3442]' : 'border-slate-300';
  const mutedCls = isDark ? 'text-slate-400' : 'text-slate-600';
  const cardBg = isDark ? 'bg-[#161c26]' : 'bg-slate-50';
  const inputCls = `w-full rounded border px-2 py-1 text-xs font-mono tabular-nums focus:outline-none focus:ring-1 focus:ring-blue-500 ${
    isDark
      ? 'border-[#334054] bg-[#141922] text-slate-100'
      : 'border-slate-300 bg-white text-slate-900'
  }`;

  return (
    <div data-testid="new-product-panel" className="flex h-full min-h-0 flex-col overflow-y-auto text-xs">
      <div className={`flex items-center gap-2 border-b px-3 py-2 ${borderCls}`}>
        <Layers className="h-4 w-4 text-blue-400" aria-hidden="true" />
        <span className="font-semibold">Nový výrobek</span>
      </div>

      {/* Kategorie a typy výrobků */}
      <div className={`space-y-2.5 border-b px-3 py-2.5 ${borderCls}`}>
        {grouped.map(({ category, items }) => (
          <div key={category.id} data-testid={`category-${category.id}`}>
            <div className={`mb-1 text-[10px] font-semibold uppercase tracking-wider ${mutedCls}`}>
              {category.labelCs}
            </div>
            <div className="space-y-1">
              {items.map((item) => {
                const isSelected = activeType?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`product-type-${item.id}`}
                    onClick={() => handleSelectType(item)}
                    className={`w-full cursor-pointer rounded border px-2 py-1.5 text-left transition-colors ${
                      isSelected
                        ? 'border-blue-500 bg-blue-950/50 text-blue-100'
                        : `${borderCls} ${cardBg} hover:border-slate-500`
                    }`}
                  >
                    <div className="font-medium leading-tight">{item.nameCs}</div>
                    <div className={`mt-0.5 text-[10px] ${isSelected ? 'text-blue-200/80' : mutedCls}`}>
                      {item.descriptionCs}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Dynamický formulář podle requiredInputs */}
      {activeType ? (
        <section data-testid="new-product-form" className="space-y-2 px-3 py-2.5">
          <div>
            <h3 className="font-semibold">{activeType.nameCs}</h3>
            <p className={`text-[10px] ${mutedCls}`}>Rodina: {activeType.familyId}</p>
          </div>

          {activeType.requiredInputs.map((field) => {
            const val = formValues[field.key] ?? null;
            const isMissingCatalog = field.isCatalogField && (val == null || val === '');
            const errorMsg = errors[field.key];

            return (
              <div key={field.key} className="space-y-0.5">
                <div className="flex items-center justify-between gap-1">
                  <label htmlFor={`np-${field.key}`} className="text-[11px] font-medium">
                    {field.labelCs}
                    {field.unit === 'mm' ? ' (mm)' : field.unit === 'deg' ? ' (°)' : ''}
                    {field.required && <span className="ml-0.5 text-rose-400">*</span>}
                  </label>
                  {isMissingCatalog && (
                    <span
                      data-testid={`catalog-missing-${field.key}`}
                      className="inline-flex items-center gap-0.5 rounded bg-amber-950/70 px-1.5 py-0.5 text-[9px] font-semibold text-amber-300"
                    >
                      <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                      doplnit z katalogu
                    </span>
                  )}
                </div>

                {field.kind === 'select' ? (
                  <select
                    id={`np-${field.key}`}
                    value={typeof val === 'string' ? val : ''}
                    onChange={(e) => {
                      setFormValues((prev) => ({ ...prev, [field.key]: e.target.value }));
                      setSubmittedOk(null);
                    }}
                    className={`${inputCls} font-sans`}
                  >
                    {(field.options ?? []).map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.labelCs}
                      </option>
                    ))}
                  </select>
                ) : field.kind === 'number' ? (
                  <input
                    id={`np-${field.key}`}
                    type="number"
                    min={field.min}
                    max={field.max}
                    step={field.step ?? 1}
                    placeholder={field.isCatalogField ? 'null — doplnit z katalogu' : ''}
                    value={typeof val === 'number' && Number.isFinite(val) ? val : ''}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      setFormValues((prev) => ({
                        ...prev,
                        [field.key]: raw === '' ? null : Number(raw),
                      }));
                      setSubmittedOk(null);
                    }}
                    className={inputCls}
                  />
                ) : (
                  <input
                    id={`np-${field.key}`}
                    type="text"
                    placeholder={field.isCatalogField ? 'doplnit z katalogu' : ''}
                    value={typeof val === 'string' ? val : ''}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setFormValues((prev) => ({
                        ...prev,
                        [field.key]: raw.trim() === '' ? null : raw,
                      }));
                      setSubmittedOk(null);
                    }}
                    className={`${inputCls} font-sans`}
                  />
                )}

                {field.catalogNoteCs && isMissingCatalog && (
                  <p className={`text-[9px] ${mutedCls}`}>{field.catalogNoteCs}</p>
                )}
                {errorMsg && (
                  <p role="alert" className="text-[10px] text-rose-400">
                    {errorMsg}
                  </p>
                )}
              </div>
            );
          })}

          {submittedOk && (
            <div
              role="status"
              className="flex items-start gap-1.5 rounded border border-emerald-700/60 bg-emerald-950/40 px-2 py-1.5 text-[10px] text-emerald-300"
            >
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{submittedOk}</span>
            </div>
          )}

          <button
            type="button"
            data-testid="new-product-submit"
            onClick={handleValidateAndSubmit}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
          >
            <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Vytvořit / ověřit výrobek
          </button>
        </section>
      ) : (
        <p className={`px-3 py-4 text-center text-[11px] ${mutedCls}`}>
          Vyberte typ výrobku ze seznamu výše pro zobrazení vstupního formuláře.
        </p>
      )}
    </div>
  );
}
