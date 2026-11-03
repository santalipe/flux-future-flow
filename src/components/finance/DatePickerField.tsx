import { useState } from "react";
import { ptBR } from "date-fns/locale";
import { CalendarIcon } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { isoDate, monthNamesLong } from "@/lib/finance/calc";

function parseISO(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

function toISO(date: Date): string {
  return isoDate(date.getFullYear(), date.getMonth(), date.getDate());
}

export function formatDateShort(iso: string): string {
  const d = parseISO(iso);
  const day = String(d.getDate()).padStart(2, "0");
  const month = monthNamesLong[d.getMonth()]?.slice(0, 3).toLowerCase() ?? "";
  return `${day} ${month} ${d.getFullYear()}`;
}

/**
 * Campo de data padronizado do app: botão que abre um calendário em popover.
 * Semana começa na segunda-feira e meses têm delimitação clara (dias de fora
 * do mês aparecem apagados). Valor sempre em ISO (yyyy-mm-dd).
 */
export function DatePickerField({
  value,
  onChange,
  minDate,
  maxDate,
  className,
  "aria-label": ariaLabel = "Data",
}: {
  value: string;
  onChange: (iso: string) => void;
  minDate?: string;
  maxDate?: string;
  className?: string;
  "aria-label"?: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = value ? parseISO(value) : undefined;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={ariaLabel}
          className={cn(
            "flex h-11 w-full items-center gap-2 rounded-xl border bg-background px-3 text-left text-sm tabular-nums transition-colors hover:bg-muted/40",
            className,
          )}
        >
          <CalendarIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="truncate">{value ? formatDateShort(value) : "Escolher data"}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          locale={ptBR}
          weekStartsOn={1}
          selected={selected}
          defaultMonth={selected}
          onSelect={(d) => {
            if (d) onChange(toISO(d));
            setOpen(false);
          }}
          disabled={[
            ...(minDate ? [{ before: parseISO(minDate) }] : []),
            ...(maxDate ? [{ after: parseISO(maxDate) }] : []),
          ]}
          className="p-3 pointer-events-auto"
        />
      </PopoverContent>
    </Popover>
  );
}
