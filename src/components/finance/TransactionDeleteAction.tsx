import { Trash2 } from "lucide-react";
import { useMemo, useState } from "react";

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

export function transactionScopeItems(
  base: Transaction,
  items: Transaction[],
  scope: Scope,
) {
  if (!base.groupId || scope === "one") return [base];
  return items.filter((t) => {
    if (t.groupId !== base.groupId) return false;
    if (scope === "all") return true;
    return t.date >= base.date;
  });
}

export function TransactionDeleteButton({
  transaction,
  className = "h-9 w-9 grid place-items-center rounded-full bg-expense-soft",
}: {
  transaction: Transaction;
  className?: string;
}) {
  const state = useFinance();
  const [open, setOpen] = useState(false);
  const groupCount = useMemo(
    () => transaction.groupId
      ? state.transactions.filter((t) => t.groupId === transaction.groupId).length
      : 0,
    [state.transactions, transaction.groupId],
  );
  const hasGroup = groupCount > 1;

  const removeScope = (scope: Scope) => {
    const targets = transactionScopeItems(transaction, state.transactions, scope);
    removeTransactionsWithUndo(targets, state.removeTransactions, state.restoreTransactions);
    setOpen(false);
  };

  if (!hasGroup) {
    return (
      <button
        type="button"
        onClick={() => removeScope("one")}
        aria-label="Excluir"
        className={className}
      >
        <Trash2 className="h-4 w-4 text-expense" />
      </button>
    );
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Excluir"
        className={className}
      >
        <Trash2 className="h-4 w-4 text-expense" />
      </button>
      <AlertDialogContent className="max-w-sm rounded-3xl">
        <AlertDialogHeader>
          <AlertDialogTitle>Excluir lançamento</AlertDialogTitle>
          <AlertDialogDescription>
            Escolha se a exclusão vale só para este mês ou também para a série.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="grid gap-2">
          <Button variant="outline" className="h-11 rounded-2xl justify-start" onClick={() => removeScope("one")}>
            Só este
          </Button>
          <Button variant="outline" className="h-11 rounded-2xl justify-start" onClick={() => removeScope("future")}>
            Este e próximos
          </Button>
          <Button variant="destructive" className="h-11 rounded-2xl justify-start" onClick={() => removeScope("all")}>
            Todos da série
          </Button>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel className="rounded-2xl">Cancelar</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}