import { useMemo, useState } from 'react';
import { Plus, SlidersHorizontal } from 'lucide-react';
import { UserParametersEngine, type UserParameterDef } from '../userParametersEngine';

export interface ChangeParametersPanelProps {
  readonly isDark: boolean;
  readonly onApplyParameterValues?: (values: Readonly<Record<string, number>>) => void;
}

const DEFAULT_PARAMS: readonly UserParameterDef[] = [
  { id: 'sirka_ramu', label: 'Šířka rámu', expression: '1200', unit: 'mm', min: 300, max: 6000 },
  { id: 'vyska_ramu', label: 'Výška rámu', expression: '1500', unit: 'mm', min: 300, max: 4000 },
  { id: 'hloubka_profilu', label: 'Hloubka profilu', expression: '70', unit: 'mm', min: 30, max: 300 },
  {
    id: 'plocha_okna_m2',
    label: 'Plocha okna',
    expression: '(sirka_ramu * vyska_ramu) / 1000000',
    unit: 'ratio',
  },
];

/**
 * Dialog Change Parameters nad `UserParametersEngine`.
 * Všechny výrazy jsou vyhodnocovány bezpečným AST parserem bez `eval()`.
 */
export function ChangeParametersPanel({
  isDark,
  onApplyParameterValues,
}: ChangeParametersPanelProps) {
  const [params, setParams] = useState<UserParameterDef[]>([...DEFAULT_PARAMS]);
  const [newId, setNewId] = useState('');
  const [newExpr, setNewExpr] = useState('');
  const [newUnit, setNewUnit] = useState<NonNullable<UserParameterDef['unit']>>('mm');

  const evalResult = useMemo(() => {
    const engine = new UserParametersEngine();
    for (const p of params) {
      engine.defineParameter(p);
    }
    return engine.evaluate();
  }, [params]);

  const handleExpressionChange = (id: string, expression: string) => {
    setParams((prev) => prev.map((p) => (p.id === id ? { ...p, expression } : p)));
  };

  const handleAddParam = () => {
    const id = newId.trim();
    const expr = newExpr.trim();
    if (!id || !expr) return;
    setParams((prev) => [
      ...prev,
      { id, label: id, expression: expr, unit: newUnit },
    ]);
    setNewId('');
    setNewExpr('');
  };

  const borderCls = isDark ? 'border-[#2c3442]' : 'border-slate-300';
  const mutedCls = isDark ? 'text-slate-400' : 'text-slate-600';
  const inputCls = isDark
    ? 'border-[#334054] bg-[#141922] text-slate-100'
    : 'border-slate-300 bg-white text-slate-900';

  return (
    <div data-testid="change-parameters-panel" className="flex h-full min-h-0 flex-col overflow-y-auto text-xs">
      <div className={`flex items-center justify-between border-b px-3 py-2 ${borderCls}`}>
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <SlidersHorizontal className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
          Change Parameters
        </span>
        <span className={`text-[10px] ${mutedCls}`}>Bezpečný AST parser (bez eval)</span>
      </div>

      {evalResult.errors.length > 0 && (
        <div className="border-b border-rose-700/60 bg-rose-950/40 px-3 py-2 text-[10px] text-rose-200">
          {evalResult.errors.map((err, i) => (
            <div key={i}>{err}</div>
          ))}
        </div>
      )}

      <div className="flex-1 divide-y divide-slate-700/40 px-3">
        {params.map((p) => {
          const val = evalResult.values[p.id];
          return (
            <div key={p.id} className="space-y-1 py-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-medium">{p.id}</span>
                <span className="font-mono text-[11px] text-emerald-400">
                  {val !== undefined ? `${Math.round(val * 1000) / 1000}` : '—'}{' '}
                  {p.unit === 'ratio' ? '' : p.unit ?? ''}
                </span>
              </div>
              <input
                type="text"
                aria-label={`Výraz pro ${p.id}`}
                value={p.expression}
                onChange={(e) => handleExpressionChange(p.id, e.target.value)}
                className={`w-full rounded border px-2 py-1 font-mono text-[11px] ${inputCls}`}
              />
            </div>
          );
        })}
      </div>

      <section className={`space-y-1.5 border-t px-3 py-2.5 ${borderCls}`}>
        <div className={`text-[10px] font-semibold uppercase ${mutedCls}`}>Nový parametr</div>
        <div className="grid grid-cols-3 gap-1">
          <input
            type="text"
            placeholder="nazev_id"
            value={newId}
            onChange={(e) => setNewId(e.target.value)}
            className={`col-span-2 rounded border px-2 py-1 font-mono text-[11px] ${inputCls}`}
          />
          <select
            value={newUnit}
            onChange={(e) => setNewUnit(e.target.value as NonNullable<UserParameterDef['unit']>)}
            className={`rounded border px-1 py-1 text-[11px] ${inputCls}`}
          >
            <option value="mm">mm</option>
            <option value="deg">deg</option>
            <option value="count">count</option>
            <option value="ratio">ratio</option>
          </select>
        </div>
        <div className="flex gap-1">
          <input
            type="text"
            placeholder="např. sirka_ramu - 120"
            value={newExpr}
            onChange={(e) => setNewExpr(e.target.value)}
            className={`flex-1 rounded border px-2 py-1 font-mono text-[11px] ${inputCls}`}
          />
          <button
            type="button"
            onClick={handleAddParam}
            className="inline-flex cursor-pointer items-center gap-1 rounded bg-slate-700 px-2 py-1 text-[11px] text-white hover:bg-slate-600"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            Přidat
          </button>
        </div>
        <button
          type="button"
          onClick={() => onApplyParameterValues?.(evalResult.values)}
          disabled={!evalResult.valid}
          className="w-full cursor-pointer rounded bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-40"
        >
          Použít parametry
        </button>
      </section>
    </div>
  );
}
