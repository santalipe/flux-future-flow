import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useFinance } from "@/lib/finance/store";
import { dayOfISO, daysInMonth, horizonEndRel, isoDate, monthNamesLong, todayISO } from "@/lib/finance/calc";
import type { Transaction } from "@/lib/finance/types";

const WEEKDAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/** Agenda mensal para escolher a data (dia/mês) de um lançamento. */
export function DaySheet({
  transaction,
  onClose,
}: {
  transaction: Transaction | null;
  onClose: () => void;
}) {
  const { updateTransactionScope } = useFinance();
  const [day, setDay] = useState(1);
  const [ym, setYm] = useState<[number, number]>([0, 0]);

  useEffect(() => {
    if (!transaction) return;
    setDay(dayOfISO(transaction.date));
    setYm([Number(transaction.date.slice(0, 4)), Number(transaction.date.slice(5, 7)) - 1]);
  }, [transaction]);

  const [year, month] = ym;
  const minAbs = transaction ? Number(transaction.date.slice(0, 4)) * 12 : 0;
  const maxAbs = transaction
    ? minAbs + horizonEndRel(Number(transaction.date.slice(0, 4)))
    : 0;
  const abs = year * 12 + month;
  const max = transaction ? daysInMonth(year, month) : 31;
  const shift = (n: number) => {
    const next = abs + n;
    setYm([Math.floor(next / 12), next % 12]);
  };

  const cells = useMemo(() => {
    if (!transaction) return [] as Array<number | null>;
    const firstWeekday = new Date(Date.UTC(year, month, 1)).getUTCDay();
    return [
      ...Array.from({ length: firstWeekday }, () => null),
      ...Array.from({ length: max }, (_, i) => i + 1),
    ];
  }, [transaction, year, month, max]);

  if (!transaction) return null;

  const today = todayISO();
  const selected = isoDate(year, month, Math.min(day, max));

  function save() {
    // Aplica a data neste lançamento e propaga o dia para os meses futuros do mesmo item.
    updateTransactionScope(transaction!.id, { date: selected }, "future");
    onClose();
  }

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="bottom" className="rounded-t-3xl">
        <SheetHeader className="text-left">
          <SheetTitle className="text-xl">Agenda do lançamento</SheetTitle>
          <p className="truncate text-sm text-muted-foreground">{transaction.description}</p>
        </SheetHeader>

        <div className="mt-4 flex items-center justify-between">
          <button
            type="button"
            aria-label="Mês anterior"
            disabled={abs <= minAbs}
            onClick={() => shift(-1)}
            className="flex h-9 w-9 items-center justify-center rounded-full border bg-card text-muted-foreground transition-colors hover:bg-muted/50 disabled:opacity-30"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="text-center">
            <p className="text-sm font-semibold capitalize">{monthNamesLong[month]}</p>
            <p className="text-[11px] text-muted-foreground tabular-nums">{year}</p>
          </div>
          <button
            type="button"
            aria-label="Próximo mês"
            disabled={abs >= maxAbs}
            onClick={() => shift(1)}
            className="flex h-9 w-9 items-center justify-center rounded-full border bg-card text-muted-foreground transition-colors hover:bg-muted/50 disabled:opacity-30"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[10px] uppercase tracking-wide text-muted-foreground">
          {WEEKDAYS.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>

        <div className="mt-1.5 grid grid-cols-7 gap-1.5">
          {cells.map((d, i) =>
            d === null ? (
              <span key={`x${i}`} />
            ) : (
              <button
                key={d}
                type="button"
                onClick={() => setDay(d)}
                className={`h-10 rounded-xl border text-sm font-medium tabular-nums transition-all ${
                  d === Math.min(day, max)
                    ? "border-transparent bg-foreground text-background"
                    : isoDate(year, month, d) === today
                      ? "border-foreground/30 bg-card text-foreground"
                      : "bg-card text-muted-foreground hover:bg-muted/50"
                }`}
              >
                {d}
              </button>
            ),
          )}
        </div>

        <p className="mt-4 text-xs text-muted-foreground">
          O dia será aplicado também nos meses futuros deste mesmo lançamento.
        </p>
        <Button className="mt-3 h-12 w-full rounded-2xl" onClick={save}>
          Salvar {Math.min(day, max)} de {monthNamesLong[month]?.toLowerCase()}
        </Button>
      </SheetContent>
    </Sheet>
  );
}
