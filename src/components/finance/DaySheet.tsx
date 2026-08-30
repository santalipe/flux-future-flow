import { useEffect, useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useFinance } from "@/lib/finance/store";
import { dayOfISO, daysInMonth, isoDate, monthNamesLong } from "@/lib/finance/calc";
import type { Transaction } from "@/lib/finance/types";

/** Ajusta apenas o dia (vencimento) de um lançamento. */
export function DaySheet({
  transaction,
  onClose,
}: {
  transaction: Transaction | null;
  onClose: () => void;
}) {
  const { updateTransactionScope } = useFinance();
  const [day, setDay] = useState(1);

  useEffect(() => {
    if (transaction) setDay(dayOfISO(transaction.date));
  }, [transaction]);

  if (!transaction) return null;

  const year = Number(transaction.date.slice(0, 4));
  const month = Number(transaction.date.slice(5, 7)) - 1;
  const max = daysInMonth(year, month);

  function save() {
    // Aplica o novo dia neste lançamento e em todos os meses futuros do mesmo item.
    updateTransactionScope(
      transaction!.id,
      { date: isoDate(year, month, Math.min(day, max)) },
      "future",
    );
    onClose();
  }

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="bottom" className="rounded-t-3xl">
        <SheetHeader className="text-left">
          <SheetTitle className="text-xl">Mudar o dia</SheetTitle>
          <p className="text-sm text-muted-foreground">
            {transaction.description} · {monthNamesLong[month]?.toLowerCase()}
          </p>
        </SheetHeader>
        <div className="mt-4 grid grid-cols-7 gap-1.5">
          {Array.from({ length: max }, (_, i) => i + 1).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDay(d)}
              className={`h-10 rounded-xl text-sm font-medium tabular-nums border transition-all ${
                d === day
                  ? "bg-foreground text-background border-transparent"
                  : "bg-card text-muted-foreground hover:bg-muted/50"
              }`}
            >
              {d}
            </button>
          ))}
        </div>
        <p className="mt-4 text-xs text-muted-foreground">
          O dia será aplicado também nos meses futuros deste mesmo lançamento.
        </p>
        <Button className="mt-3 w-full h-12 rounded-2xl" onClick={save}>
          Salvar dia {day}
        </Button>
      </SheetContent>
    </Sheet>
  );
}
