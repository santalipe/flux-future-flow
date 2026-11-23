import { useMemo, useState } from "react";
import { ChevronDown, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { installmentBreakdown } from "@/lib/finance/installment-breakdown";
import { useBrl } from "@/lib/finance/money";
import type { CardEntry, Category } from "@/lib/finance/types";

export function InstallmentsCard({ entries, categories, month, onEdit }: {
  entries: CardEntry[]; categories: Category[]; month: string; onEdit: (entry: CardEntry) => void;
}) {
  const brl = useBrl();
  const [open, setOpen] = useState(false);
  const [closedGroups, setClosedGroups] = useState<Record<string, boolean>>({});
  const breakdown = useMemo(() => installmentBreakdown(entries, categories, month), [entries, categories, month]);
  const monthName = new Date(`${month}-01T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  return (
    <section aria-label="Composição das parcelas" className="overflow-hidden rounded-3xl border bg-card shadow-soft">
      <Button variant="ghost" onClick={() => setOpen((v) => !v)} aria-expanded={open}
        className="h-auto min-h-16 w-full justify-start gap-3 rounded-none px-4 py-3 text-left whitespace-normal">
        <Layers className="text-muted-foreground" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">Parcelas</span>
          <span className="block text-[10px] font-normal capitalize text-muted-foreground">{monthName} · {breakdown.count} {breakdown.count === 1 ? "item" : "itens"}</span>
        </span>
        <span className="shrink-0 text-sm font-semibold tabular-nums">{brl(breakdown.total)}</span>
        <ChevronDown className={`text-muted-foreground transition-transform duration-300 motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
      </Button>
      {open && (
        <div className="border-t">
          <div className="grid grid-cols-2 gap-3 border-b px-4 py-3 text-[11px]">
            <div><span className="block text-muted-foreground">Já usado</span><span className="font-semibold tabular-nums">{brl(breakdown.used)}</span></div>
            <div className="text-right"><span className="block text-muted-foreground">Planejado</span><span className="font-semibold tabular-nums">{brl(breakdown.planned)}</span></div>
          </div>
          {breakdown.count === 0 && <p className="px-4 py-5 text-xs text-muted-foreground">Nenhuma parcela nesta fatura.</p>}
          {breakdown.invoices.map((invoice) => (
            <div key={invoice.id} className="border-b last:border-b-0">
              <div className="flex items-center justify-between gap-3 bg-muted/30 px-4 py-3">
                <div className="min-w-0"><h3 className="break-words text-xs font-semibold">{invoice.name}</h3><span className="text-[10px] text-muted-foreground">{invoice.count} {invoice.count === 1 ? "item" : "itens"} · {invoice.categories.length} {invoice.categories.length === 1 ? "categoria" : "categorias"}</span></div>
                <span className="shrink-0 text-xs font-semibold tabular-nums">{brl(invoice.total)}</span>
              </div>
              {invoice.categories.map((category) => {
                const key = `${invoice.id}:${category.id}`;
                const expanded = !closedGroups[key];
                return (
                  <div key={category.id} className="border-t border-border/50">
                    <Button variant="ghost" className="h-auto min-h-10 w-full justify-start rounded-none px-4 py-2 text-left whitespace-normal"
                      aria-expanded={expanded} onClick={() => setClosedGroups((prev) => ({ ...prev, [key]: expanded }))}>
                      <ChevronDown className={`text-muted-foreground transition-transform motion-reduce:transition-none ${expanded ? "" : "-rotate-90"}`} />
                      <span className="min-w-0 flex-1 break-words text-xs">{category.name}</span>
                      <span className="shrink-0 text-xs tabular-nums">{brl(category.total)}</span>
                    </Button>
                    {expanded && <ul className="pb-2">
                      {category.entries.map((entry) => (
                        <li key={entry.id}>
                          <Button variant="ghost" onClick={() => onEdit(entry)} className="h-auto min-h-11 w-full justify-start gap-3 rounded-none px-4 py-2 text-left whitespace-normal">
                            <span className="min-w-0 flex-1 pl-6">
                              <span className="block break-words text-xs font-normal">{entry.description}</span>
                              <span className="block text-[10px] font-normal text-muted-foreground">{entry.status === "usado" ? "Já usado" : "Planejado"}</span>
                            </span>
                            <span className="shrink-0 text-xs font-medium tabular-nums">{brl(entry.amount)}</span>
                          </Button>
                        </li>
                      ))}
                    </ul>}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}