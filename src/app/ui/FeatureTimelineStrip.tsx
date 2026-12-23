import { useEffect, useState } from 'react';
import {
  Box,
  Eye,
  EyeOff,
  GripVertical,
  PenTool,
  RotateCw,
  Trash2,
  Triangle,
  Wrench,
} from 'lucide-react';
import type { FeatureTimelineItem, FeatureTimelineKind } from '../featureTimelineStore';

export interface FeatureTimelineStripProps {
  readonly isDark: boolean;
  readonly items: readonly FeatureTimelineItem[];
  readonly selectedId: string | null;
  readonly onSelect: (id: string) => void;
  readonly onReorder: (fromId: string, toId: string) => void;
  readonly onToggleSuppress: (id: string) => void;
  readonly onEdit: (item: FeatureTimelineItem) => void;
  readonly onDelete: (id: string) => void;
}

function renderKindIcon(kind: FeatureTimelineKind) {
  switch (kind) {
    case 'shaped_frame':
      return <Triangle className="h-3 w-3 shrink-0 text-amber-400" aria-hidden="true" />;
    case 'sketch_extrude':
      return <PenTool className="h-3 w-3 shrink-0 text-cyan-400" aria-hidden="true" />;
    case 'sketch_revolve':
      return <RotateCw className="h-3 w-3 shrink-0 text-emerald-400" aria-hidden="true" />;
    case 'window':
    default:
      return <Box className="h-3 w-3 shrink-0 text-blue-400" aria-hidden="true" />;
  }
}

/**
 * Spodní časová osa historie prvků ve stylu Fusion 360:
 * - přetažení (drag & drop) změní pořadí,
 * - ikona oka potlačí / aktivuje prvek,
 * - dvojklik otevře úpravu parametrů prvku,
 * - pravé tlačítko otevře kontextové menu (Potlačit/Aktivovat, Upravit, Smazat).
 */
export function FeatureTimelineStrip({
  isDark,
  items,
  selectedId,
  onSelect,
  onReorder,
  onToggleSuppress,
  onEdit,
  onDelete,
}: FeatureTimelineStripProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{
    readonly item: FeatureTimelineItem;
    readonly x: number;
    readonly y: number;
  } | null>(null);

  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    const onKey = (evt: KeyboardEvent) => {
      if (evt.key === 'Escape') close();
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [ctxMenu]);

  const barCls = isDark
    ? 'border-[#2c3442] bg-[#12161e]/95 text-slate-200'
    : 'border-slate-300 bg-white/95 text-slate-800';
  const itemBaseCls = isDark
    ? 'border-[#334054] bg-[#19202c] hover:border-blue-500/70'
    : 'border-slate-300 bg-slate-50 hover:border-blue-500/70';

  return (
    <>
      <div
        data-testid="feature-timeline-strip"
        aria-label="Časová osa historie prvků"
        className={`flex h-9 shrink-0 items-center gap-1.5 overflow-x-auto border-t px-2.5 text-[11px] ${barCls}`}
      >
        <span className="shrink-0 pr-1 font-semibold tracking-tight opacity-70">Historie</span>
        <div className="flex min-w-0 items-center gap-1.5">
          {items.map((item) => {
            const isSelected = selectedId === item.id;
            const isDropTarget = dragOverId === item.id && draggingId !== item.id;
            return (
              <div
                key={item.id}
                draggable
                data-testid={`timeline-item-${item.id}`}
                title={`${item.name} — ${item.paramsSummary}${
                  item.volumeMm3 != null
                    ? ` · ${Math.round(item.volumeMm3).toLocaleString('cs-CZ')} mm³`
                    : ''
                }${item.warningLabelCs ? `\n${item.warningLabelCs}` : ''}\nDvojklik: upravit · Pravý klik: menu · Přetažením změnit pořadí`}
                onDragStart={(evt) => {
                  setDraggingId(item.id);
                  evt.dataTransfer.effectAllowed = 'move';
                  evt.dataTransfer.setData('text/plain', item.id);
                }}
                onDragOver={(evt) => {
                  evt.preventDefault();
                  evt.dataTransfer.dropEffect = 'move';
                  if (dragOverId !== item.id) setDragOverId(item.id);
                }}
                onDragLeave={() => {
                  if (dragOverId === item.id) setDragOverId(null);
                }}
                onDrop={(evt) => {
                  evt.preventDefault();
                  const fromId = draggingId ?? evt.dataTransfer.getData('text/plain');
                  setDraggingId(null);
                  setDragOverId(null);
                  if (fromId && fromId !== item.id) {
                    onReorder(fromId, item.id);
                  }
                }}
                onDragEnd={() => {
                  setDraggingId(null);
                  setDragOverId(null);
                }}
                onClick={() => onSelect(item.id)}
                onDoubleClick={() => onEdit(item)}
                onContextMenu={(evt) => {
                  evt.preventDefault();
                  evt.stopPropagation();
                  onSelect(item.id);
                  setCtxMenu({ item, x: evt.clientX, y: evt.clientY });
                }}
                className={`group flex h-6 shrink-0 cursor-grab items-center gap-1 rounded border px-1.5 transition-colors active:cursor-grabbing ${itemBaseCls} ${
                  isSelected ? 'ring-1 ring-blue-500 border-blue-500' : ''
                } ${isDropTarget ? 'border-cyan-400 ring-1 ring-cyan-400' : ''} ${
                  item.suppressed ? 'opacity-45 line-through' : ''
                }`}
              >
                <GripVertical className="h-3 w-3 shrink-0 opacity-40" aria-hidden="true" />
                {renderKindIcon(item.kind)}
                <span className="max-w-[140px] truncate font-medium">{item.name}</span>
                {item.approximate && (
                  <span
                    className="rounded bg-amber-950/80 px-1 text-[9px] font-semibold text-amber-300"
                    title={item.warningLabelCs ?? undefined}
                  >
                    náhrada
                  </span>
                )}
                <button
                  type="button"
                  data-testid={`timeline-eye-${item.id}`}
                  aria-label={item.suppressed ? `Aktivovat ${item.name}` : `Potlačit ${item.name}`}
                  onClick={(evt) => {
                    evt.stopPropagation();
                    onToggleSuppress(item.id);
                  }}
                  className="ml-0.5 cursor-pointer rounded p-0.5 opacity-70 hover:bg-slate-600/40 hover:opacity-100"
                >
                  {item.suppressed ? (
                    <EyeOff className="h-3 w-3 text-slate-400" aria-hidden="true" />
                  ) : (
                    <Eye className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {ctxMenu && (
        <div
          role="menu"
          data-testid="timeline-context-menu"
          style={{
            left: `${Math.min(ctxMenu.x, (typeof window !== 'undefined' ? window.innerWidth : 1024) - 180)}px`,
            top: `${Math.max(12, ctxMenu.y - 104)}px`,
          }}
          className={`fixed z-50 w-44 rounded-md border py-1 text-xs shadow-2xl ${
            isDark
              ? 'border-[#334054] bg-[#1a202b] text-slate-100'
              : 'border-slate-300 bg-white text-slate-900'
          }`}
          onClick={(evt) => evt.stopPropagation()}
        >
          <button
            type="button"
            role="menuitem"
            data-testid="timeline-ctx-suppress"
            onClick={() => {
              onToggleSuppress(ctxMenu.item.id);
              setCtxMenu(null);
            }}
            className="flex w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left hover:bg-blue-600/25"
          >
            {ctxMenu.item.suppressed ? (
              <Eye className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            ) : (
              <EyeOff className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            )}
            {ctxMenu.item.suppressed ? 'Aktivovat' : 'Potlačit'}
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="timeline-ctx-edit"
            onClick={() => {
              onEdit(ctxMenu.item);
              setCtxMenu(null);
            }}
            className="flex w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left hover:bg-blue-600/25"
          >
            <Wrench className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
            Upravit parametry
          </button>
          {ctxMenu.item.id !== 'base-window' && (
            <button
              type="button"
              role="menuitem"
              data-testid="timeline-ctx-delete"
              onClick={() => {
                onDelete(ctxMenu.item.id);
                setCtxMenu(null);
              }}
              className="flex w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left text-rose-400 hover:bg-rose-600/20"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Smazat
            </button>
          )}
        </div>
      )}
    </>
  );
}
