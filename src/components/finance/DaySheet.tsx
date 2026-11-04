import { useEffect, useState } from "react";
import { ptBR } from "date-fns/locale";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { useFinance } from "@/lib/finance/store";
import { dayOfISO, daysInMonth, horizonEndRel, isoDate, monthNamesLong } from "@/lib/finance/calc";
import type { Transaction } from "@/lib/finance/types";

function parseISO(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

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
  const max = transaction ? daysInMonth(year, month) : 31;

  if (!transaction) return null;

  const selected = isoDate(year, month, Math.min(day, max));
  const minDate = new Date(Math.floor(minAbs / 12), minAbs % 12, 1);
  const maxDate = new Date(
    Math.floor(maxAbs / 12),
    maxAbs % 12,
    daysInMonth(Math.floor(maxAbs / 12), maxAbs % 12),
  );

  function pick(d: Date | undefined) {
    if (!d) return;
    setYm([d.getFullYear(), d.getMonth()]);
    setDay(d.getDate());
  }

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
          <p className="break-words text-sm text-muted-foreground">{transaction.description}</p>
        </SheetHeader>

        <div className="mt-4 flex justify-center">
          <Calendar
            mode="single"
            locale={ptBR}
            weekStartsOn={1}
            selected={parseISO(selected)}
            month={parseISO(isoDate(year, month, 1))}
            onMonthChange={(d) => setYm([d.getFullYear(), d.getMonth()])}
            onSelect={pick}
            disabled={[{ before: minDate }, { after: maxDate }]}
            className="p-0 [--cell-size:2.6rem]"
          />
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
