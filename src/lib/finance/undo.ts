import { toast } from "sonner";
import type { CardEntry, Transaction } from "./types";

/**
 * Marca/desmarca um lançamento como concluído mostrando um aviso com a opção de desfazer.
 */
export function toggleDoneWithUndo(t: Transaction, toggle: (id: string) => void) {
  const wasDone = !!t.done;
  toggle(t.id);
  toast[wasDone ? "message" : "success"](
    wasDone ? "Lançamento reaberto" : "Lançamento concluído",
    {
      description: t.description,
      action: {
        label: "Desfazer",
        onClick: () => toggle(t.id),
      },
      duration: 6000,
    },
  );
}

export function removeTransactionsWithUndo(
  items: Transaction[],
  remove: (ids: string[]) => void,
  restore: (items: Transaction[]) => void,
) {
  if (items.length === 0) return;
  const snapshot = items.map((t) => ({ ...t, tags: t.tags ? [...t.tags] : undefined }));
  remove(snapshot.map((t) => t.id));
  toast.message(snapshot.length === 1 ? "Lançamento excluído" : "Lançamentos excluídos", {
    description: snapshot.length === 1 ? snapshot[0]?.description : `${snapshot.length} itens removidos`,
    action: { label: "Desfazer", onClick: () => restore(snapshot) },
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
  toast.message(snapshot.length === 1 ? "Item excluído" : "Itens excluídos", {
    description: snapshot.length === 1 ? snapshot[0]?.description : `${snapshot.length} itens removidos`,
    action: { label: "Desfazer", onClick: () => restore(snapshot) },
    duration: 7000,
  });
}
