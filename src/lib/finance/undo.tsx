import { toast } from "sonner";
import { RotateCcw } from "lucide-react";
import type { CardEntry, Transaction } from "./types";

/**
 * Aviso com desfazer: o botão "Desfazer" é um círculo pequeno com a seta de
 * voltar, alinhado ao centro da lateral direita do aviso.
 */
function showUndoToast(opts: {
  title: string;
  description?: string;
  onUndo: () => void;
  duration: number;
}) {
  toast.custom(
    (id) => (
      <div className="flex w-[min(calc(100vw-2.5rem),24rem)] items-center gap-3 rounded-2xl border border-border bg-background py-2.5 pl-4 pr-3 shadow-lg">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold leading-tight text-foreground">{opts.title}</p>
          {opts.description ? (
            <p className="mt-0.5 truncate text-[12px] leading-tight text-muted-foreground">
              {opts.description}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          aria-label="Desfazer"
          title="Desfazer"
          onClick={() => {
            opts.onUndo();
            toast.dismiss(id);
          }}
          className="press grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-foreground transition-colors hover:bg-accent"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
      </div>
    ),
    { duration: opts.duration },
  );
}

/**
 * Marca/desmarca um lançamento como concluído mostrando um aviso com a opção de desfazer.
 */
export function toggleDoneWithUndo(t: Transaction, toggle: (id: string) => void) {
  const wasDone = !!t.done;
  toggle(t.id);
  showUndoToast({
    title: wasDone ? "Lançamento reaberto" : "Lançamento concluído",
    description: t.description,
    onUndo: () => toggle(t.id),
    duration: 6000,
  });
}

export function removeTransactionsWithUndo(
  items: Transaction[],
  remove: (ids: string[]) => void,
  restore: (items: Transaction[]) => void,
) {
  if (items.length === 0) return;
  const snapshot = items.map((t) => ({ ...t, tags: t.tags ? [...t.tags] : undefined }));
  remove(snapshot.map((t) => t.id));
  showUndoToast({
    title: snapshot.length === 1 ? "Lançamento excluído" : "Lançamentos excluídos",
    description:
      snapshot.length === 1 ? snapshot[0]?.description : `${snapshot.length} itens removidos`,
    onUndo: () => restore(snapshot),
    duration: 7000,
  });
}

export function removeCardEntriesWithUndo(
  items: CardEntry[],
  remove: (ids: string[]) => void,
  restore: (items: CardEntry[]) => void,
) {
  if (items.length === 0) return;
  const snapshot = items.map((e) => ({ ...e }));
  remove(snapshot.map((e) => e.id));
  showUndoToast({
    title: snapshot.length === 1 ? "Item excluído" : "Itens excluídos",
    description:
      snapshot.length === 1 ? snapshot[0]?.description : `${snapshot.length} itens removidos`,
    onUndo: () => restore(snapshot),
    duration: 7000,
  });
}
