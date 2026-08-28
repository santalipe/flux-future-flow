import { toast } from "sonner";
import type { Transaction } from "./types";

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
