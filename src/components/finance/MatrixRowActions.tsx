import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useFinance } from "@/lib/finance/store";
import { removeTransactionsWithUndo } from "@/lib/finance/undo";
import type { Transaction } from "@/lib/finance/types";

type Scope = "one" | "future" | "all";

/**
 * Ações reveladas ao deslizar uma linha da matriz: editar e excluir,
 * com escopo (só este mês, este e os próximos, todos os meses).
 */
export function MatrixRowActions({
  base,
  series,
  onEdit,
}: {
  base: Transaction;
  series: Transaction[];
  onEdit: () => void;
}) {
  const state = useFinance();
  const [open, setOpen] = useState(false);
  const multi = series.length > 1;

  const removeScope = (scope: Scope) => {
    const targets =
      scope === "one"
        ? [base]
        : scope === "all"
          ? series
          : series.filter((t) => t.date >= base.date);
    removeTransactionsWithUndo(targets, state.removeTransactions, state.restoreTransactions);
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={onEdit}
        aria-label="Editar lançamento"
        className="h-8 w-8 grid place-items-center rounded-full bg-muted"
      >
        <Pencil className="h-4 w-4 text-muted-foreground" />
      </button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <button
          type="button"
          onClick={() => (multi ? setOpen(true) : removeScope("one"))}
          aria-label="Excluir lançamento"
          className="h-8 w-8 grid place-items-center rounded-full bg-expense-soft"
        >
          <Trash2 className="h-4 w-4 text-expense" />
        </button>
        <AlertDialogContent className="max-w-sm rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir lançamento</AlertDialogTitle>
            <AlertDialogDescription>
              Escolha se a exclusão vale só para este mês ou também para os demais.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="grid gap-2">
            <Button variant="outline" className="h-11 rounded-2xl justify-start" onClick={() => removeScope("one")}>
              Só este mês
            </Button>
            <Button variant="outline" className="h-11 rounded-2xl justify-start" onClick={() => removeScope("future")}>
              Este e os próximos meses
            </Button>
            <Button variant="destructive" className="h-11 rounded-2xl justify-start" onClick={() => removeScope("all")}>
              Todos os meses
            </Button>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-2xl">Cancelar</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
