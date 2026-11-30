import { useRef, useState } from "react";
import { Check, ChevronDown, GripVertical, Plus, X } from "lucide-react";
import { useFinance } from "@/lib/finance/store";
import { usePersistedState } from "@/lib/use-persisted-state";
import { cn } from "@/lib/utils";
import { LongPressText } from "@/components/finance/LongPressText";

/** Checklist "a considerar": discreto, colapsado por padrão. */
export function ConsiderCard() {
  const { tasks = [], addTask, toggleTask, updateTask, removeTask, reorderTasks } = useFinance();
  const [open, setOpen] = usePersistedState<boolean>(
    "ora.tasksOpen",
    false,
    (v) => typeof v === "boolean",
  );
  const [draft, setDraft] = useState("");
  // Edição do texto: a linha vira campo de digitação; Enter/fora da linha grava, Esc cancela.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const pending = tasks.filter((t) => !t.done).length;
  // Feitos vão para o fim; a ordem de quem ainda importa é preservada.
  const sorted = [...tasks].sort((a, b) => Number(a.done) - Number(b.done));
  // Arrastar: ordem provisória enquanto o dedo se move; grava ao soltar.
  const [dragIds, setDragIds] = useState<string[] | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const ordered = dragIds
    ? dragIds.map((id) => byId.get(id)).filter((t): t is NonNullable<typeof t> => !!t)
    : sorted;

  const onGripDown = (e: React.PointerEvent, id: string) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragging(id);
    setDragIds(sorted.map((t) => t.id));
  };
  const onGripMove = (e: React.PointerEvent) => {
    if (!dragging || !dragIds || !listRef.current) return;
    const items = Array.from(listRef.current.children) as HTMLElement[];
    let target = items.length - 1;
    for (let i = 0; i < items.length; i++) {
      const r = items[i].getBoundingClientRect();
      if (e.clientY < r.top + r.height / 2) { target = i; break; }
    }
    const from = dragIds.indexOf(dragging);
    if (from === target) return;
    const next = dragIds.filter((x) => x !== dragging);
    next.splice(target, 0, dragging);
    setDragIds(next);
  };
  const onGripUp = () => {
    if (dragIds) reorderTasks(dragIds);
    setDragging(null);
    setDragIds(null);
  };

  const submit = () => {
    const text = draft.trim();
    if (!text) return;
    addTask(text);
    setDraft("");
  };

  const startEdit = (id: string, text: string) => {
    setEditingId(id);
    setEditText(text);
  };
  const commitEdit = () => {
    if (!editingId) return;
    updateTask(editingId, editText);
    setEditingId(null);
    setEditText("");
  };
  const cancelEdit = () => {
    setEditingId(null);
    setEditText("");
  };

  return (
    <div className="overflow-hidden rounded-3xl border bg-card shadow-soft">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="press flex w-full items-center gap-3 px-5 py-3.5 text-left"
      >
        <span className="flex-1 text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
          a considerar
        </span>
        {pending > 0 && (
          <span className="rounded-full bg-muted/60 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-muted-foreground">
            {pending}
          </span>
        )}
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-300 motion-reduce:transition-none",
            open && "rotate-180",
          )}
        />
      </button>

      <div
        className={cn(
          "grid transition-[grid-template-rows] duration-300 motion-reduce:transition-none",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="min-h-0 overflow-hidden">
          {tasks.length === 0 && (
            <div className="px-5 pb-1 text-sm text-muted-foreground/70">
              Nada por enquanto.
            </div>
          )}
          <ul ref={listRef} className="px-2 pb-1">
            {ordered.map((t) => (
              <li
                key={t.id}
                className={cn(
                  "flex min-h-10 items-center gap-3 rounded-xl px-3 py-1 transition-colors hover:bg-muted/40",
                  dragging === t.id && "bg-muted/60 shadow-soft",
                )}
              >
                <span
                  onPointerDown={(e) => onGripDown(e, t.id)}
                  onPointerMove={onGripMove}
                  onPointerUp={onGripUp}
                  onPointerCancel={onGripUp}
                  aria-label="Arrastar para reordenar"
                  className="-ml-2 shrink-0 cursor-grab touch-none p-1 text-muted-foreground/30 active:cursor-grabbing"
                >
                  <GripVertical className="h-3.5 w-3.5" />
                </span>
                <button
                  type="button"
                  onClick={() => toggleTask(t.id)}
                  aria-pressed={t.done}
                  aria-label={t.done ? "Marcar como pendente" : "Concluir"}
                  className={cn(
                    "press grid h-5 w-5 shrink-0 place-items-center rounded-full border transition-colors",
                    t.done
                      ? "border-transparent bg-foreground text-background"
                      : "border-muted-foreground/40",
                  )}
                >
                  {t.done && <Check className="h-3 w-3" />}
                </button>
                {editingId === t.id ? (
                  <input
                    autoFocus
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    onBlur={commitEdit}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        commitEdit();
                      } else if (e.key === "Escape") {
                        e.preventDefault();
                        cancelEdit();
                      }
                    }}
                    aria-label="Editar item"
                    className="min-w-0 flex-1 bg-transparent text-sm outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => startEdit(t.id, t.text)}
                    aria-label="Editar texto do item"
                    className="min-w-0 flex-1 text-left"
                  >
                    <LongPressText
                      text={t.text}
                      className={cn("w-full text-sm", t.done && "text-muted-foreground line-through")}
                    />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => removeTask(t.id)}
                  aria-label="Remover item"
                  className="press shrink-0 rounded-full p-1 text-muted-foreground/40 transition-colors hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
            className="flex items-center gap-2 px-5 pb-4 pt-1"
          >
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="adicionar…"
              aria-label="Novo item a considerar"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/60"
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              aria-label="Adicionar item"
              className="press rounded-full border border-current/15 p-1.5 text-muted-foreground transition-opacity disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
