import { useMemo, useState } from "react";
import { ChevronDown, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { installmentBreakdown } from "@/lib/finance/installment-breakdown";
import { useBrl } from "@/lib/finance/money";
import type { CardEntry, Category } from "@/lib/finance/types";
import { LongPressText } from "@/components/finance/LongPressText";
import { SmoothDisclosure } from "@/components/ui/smooth-disclosure";

export function InstallmentsCard({ entries, categories, month, onEdit }: {
  entries: CardEntry[]; categories: Category[]; month: string; onEdit: (entry: CardEntry) => void;
}) {
  const brl = useBrl();
  const [open, setOpen] = useState(false);
  const [closedGroups, setClosedGroups] = useState<Record<string, boolean>>({});
  const breakdown = useMemo(() => installmentBreakdown(entries, categories, month), [entries, categories, month]);
  const showCard = useMemo(
    () => new Set(breakdown.categories.flatMap((c) => c.entries.map((e) => e.cardId))).size > 1,
    [breakdown],
  );
  const cardLabel = (id: string) => categories.find((c) => c.id === id)?.name.replace(/^Cartão\s+/i, "") ?? "";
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
      <SmoothDisclosure open={open}>
        <div className="border-t">
          <div className="grid grid-cols-2 gap-3 border-b px-4 py-3 text-[11px]">
            <div><span className="block text-muted-foreground">Já usado</span><span className="font-semibold tabular-nums">{brl(breakdown.used)}</span></div>
            <div className="text-right"><span className="block text-muted-foreground">Planejado</span><span className="font-semibold tabular-nums">{brl(breakdown.planned)}</span></div>
          </div>
          {breakdown.count === 0 && <p className="px-4 py-5 text-xs text-muted-foreground">Nenhuma parcela nesta fatura.</p>}
          {breakdown.categories.map((category) => {
            const expanded = !closedGroups[category.id];
            return (
              <div key={category.id} className="border-t border-border/50 first:border-t-0">
                <Button variant="ghost" className="h-auto min-h-10 w-full justify-start rounded-none px-4 py-2 text-left whitespace-normal"
                  aria-expanded={expanded} onClick={() => setClosedGroups((prev) => ({ ...prev, [category.id]: expanded }))}>
                  <ChevronDown className={`text-muted-foreground transition-transform motion-reduce:transition-none ${expanded ? "" : "-rotate-90"}`} />
                  <LongPressText text={category.name} className="min-w-0 flex-1 text-xs" />
                  <span className="shrink-0 text-xs tabular-nums">{brl(category.total)}</span>
                </Button>
                <SmoothDisclosure open={expanded}><ul className="pb-2">
                  {category.entries.map((entry) => (
                    <li key={entry.id}>
                      <Button variant="ghost" onClick={() => onEdit(entry)} className="h-auto min-h-11 w-full justify-start gap-3 rounded-none px-4 py-2 text-left whitespace-normal">
                        <span className="min-w-0 flex-1 pl-6">
                          <LongPressText text={entry.description} className="block w-full text-xs font-normal" />
                          <span className="block text-[10px] font-normal text-muted-foreground">
                            {entry.status === "usado" ? "já usado" : "planejado"}{showCard ? ` · ${cardLabel(entry.cardId)}` : ""}
                          </span>
                        </span>
                        <span className="shrink-0 text-xs font-medium tabular-nums">{brl(entry.amount)}</span>
                      </Button>
                    </li>
                  ))}
                </ul></SmoothDisclosure>
              </div>
            );
          })}
        </div>
      </SmoothDisclosure>
    </section>
  );
}
