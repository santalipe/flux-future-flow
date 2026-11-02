import { useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Plus, Upload } from "lucide-react";
import { toast } from "sonner";
import { SwipeRow } from "@/components/finance/SwipeRow";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFinance } from "@/lib/finance/store";
import { useBrl } from "@/lib/finance/money";
import { usePersistedState } from "@/lib/use-persisted-state";
import { mergePurchases, parseInvoiceCsv, type CsvPurchase } from "@/lib/finance/csv-import";
import type { Category } from "@/lib/finance/types";

/** Compras da fatura (importadas por CSV no mês selecionado) — swipe para associar a uma categoria do planejamento. */
export function PurchasesCard({ cards, month }: { cards: Category[]; month: string }) {
  const state = useFinance();
  const brl = useBrl();
  const fetchFn = useServerFn(listCsvPurchases);
  const [open, setOpen] = usePersistedState<boolean>("ora.purchasesCardOpen", true);
  const [cardId, setCardId] = usePersistedState<string>("ora.purchasesCardId", cards[0]?.id ?? "");
  const [assigned, setAssigned] = usePersistedState<Record<string, string>>("ora.purchasesAssigned", {});
  const [picking, setPicking] = useState<CsvPurchase | null>(null);
  const [newCat, setNewCat] = useState("");
  const [showDone, setShowDone] = useState(false);

  const [byMonth, setByMonth] = usePersistedState<Record<string, CsvPurchase[]>>("ora.csvPurchases", {});
  const fileRef = useRef<HTMLInputElement>(null);

  const onFile = async (file: File) => {
    try {
      const incoming = parseInvoiceCsv(await file.text());
      if (incoming.length === 0) { toast.error("Nenhuma compra encontrada no arquivo"); return; }
      const { merged, added, kept } = mergePurchases(byMonth[month] ?? [], incoming);
      const label = new Date(`${month}-01T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
      if (added === 0) { toast(`Nada novo — ${kept} compras já estavam na fatura de ${label}`); return; }
      if (!window.confirm(`${incoming.length} compras lidas. ${kept} já cadastradas, ${added} novas serão adicionadas à fatura de ${label}. Confirmar?`)) return;
      setByMonth({ ...byMonth, [month]: merged });
      toast.success(`${added} compras adicionadas`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível ler o arquivo");
    }
  };

  const card = cards.find((c) => c.id === cardId) ?? cards[0];
  const monthItems = [...(byMonth[month] ?? [])].sort((a, b) => b.date.localeCompare(a.date));
  const pending = monthItems.filter((p) => !assigned[p.id]);
  const done = monthItems.filter((p) => assigned[p.id]);

  const planned = useMemo(() => {
    if (!card) return { planned: [] as Category[], extra: [] as Category[] };
    const ids = new Set(
      state.cardEntries
        .filter((e) => e.cardId === card.id && e.month === month && e.status === "previsto" && e.categoryId)
        .map((e) => e.categoryId!),
    );
    const cats = state.categories.filter((c) => !c.isCard && c.kind === "despesa");
    return { planned: cats.filter((c) => ids.has(c.id)), extra: cats.filter((c) => !ids.has(c.id)) };
  }, [state, card, month]);

  const assign = (p: CsvPurchase, cat: Category) => {
    if (!card) return;
    state.addCardEntry({
      cardId: card.id, categoryId: cat.id, month, description: p.description,
      amount: p.amount, status: "usado",
    });
    setAssigned({ ...assigned, [p.id]: cat.name });
    setPicking(null);
    setNewCat("");
    toast.success(`${p.description} → ${cat.name}`);
  };

  const createAndAssign = () => {
    const name = newCat.trim();
    if (!name || !picking) return;
    const color = `#${Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0")}`;
    const id = state.addCategory({ name, kind: "despesa", color } as Omit<Category, "id">);
    assign(picking, { id, name, kind: "despesa", color } as Category);
  };

  const fmt = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

  const Row = ({ p }: { p: CsvPurchase }) => (
    <div className="flex items-center gap-3 px-5 py-2.5 bg-card">
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{p.description}</div>
        <div className="truncate text-[10px] text-muted-foreground">
          {fmt(p.date)}
          {assigned[p.id] && <span className="text-foreground/70"> · {assigned[p.id]}</span>}
        </div>
      </div>
      <span className="text-sm tabular-nums whitespace-nowrap">{brl(p.amount)}</span>
    </div>
  );

  return (
    <section className="rounded-3xl border bg-card shadow-soft overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-5 py-4">
        <button type="button" onClick={() => setOpen(!open)} className="press flex flex-1 items-center gap-2 text-left">
          <span className="text-xs uppercase tracking-wider text-muted-foreground font-medium">Compras da fatura</span>
          {pending.length > 0 && (
            <span className="rounded-full bg-muted px-1.5 text-[10px] tabular-nums">{pending.length}</span>
          )}
        </button>
        <button type="button" aria-label="Importar CSV" onClick={() => fileRef.current?.click()} className="press flex items-center gap-1 p-1 text-[11px] text-muted-foreground">
          <Upload className="h-3.5 w-3.5" /> CSV
        </button>
        <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
        <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </div>
      {open && (
        <div className="pb-2">
          {cards.length > 1 && (
            <div className="flex gap-1.5 overflow-x-auto px-5 pb-2">
              {cards.map((c) => (
                <button key={c.id} type="button" onClick={() => setCardId(c.id)}
                  className={`press rounded-full px-2.5 py-1 text-[11px] whitespace-nowrap ${c.id === card?.id ? "bg-foreground text-background" : "bg-muted text-muted-foreground"}`}>
                  {c.name.replace("Cartão ", "")}
                </button>
              ))}
            </div>
          )}
          {monthItems.length === 0 ? (
            <p className="px-5 py-3 text-xs text-muted-foreground">Nenhuma compra nesta fatura. Toque em CSV para importar.</p>
          ) : (
            <>
              <ul>
                {pending.map((p) => (
                  <li key={p.id}>
                    <SwipeRow onSwipeLeft={() => setPicking(p)}>
                      <button type="button" className="w-full text-left" onClick={() => setPicking(p)}>
                        <Row p={p} />
                      </button>
                    </SwipeRow>
                  </li>
                ))}
              </ul>
              {done.length > 0 && (
                <>
                  <button type="button" onClick={() => setShowDone(!showDone)}
                    className="press flex w-full items-center gap-1 px-5 py-2 text-[11px] text-muted-foreground">
                    <Check className="h-3 w-3" /> {done.length} categorizadas
                    <ChevronDown className={`h-3 w-3 transition-transform ${showDone ? "rotate-180" : ""}`} />
                  </button>
                  {showDone && <ul className="opacity-60">{done.map((p) => <li key={p.id}><Row p={p} /></li>)}</ul>}
                </>
              )}
            </>
          )}
        </div>
      )}

      <Sheet open={!!picking} onOpenChange={(o) => !o && setPicking(null)}>
        <SheetContent side="bottom" className="rounded-t-3xl max-h-[80vh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="text-base">
              {picking?.description} <span className="text-muted-foreground font-normal">{picking && brl(picking.amount)}</span>
            </SheetTitle>
          </SheetHeader>
          <div className="space-y-4 py-3">
            {planned.planned.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {planned.planned.map((c) => (
                  <Button key={c.id} variant="secondary" size="sm" className="rounded-full" onClick={() => picking && assign(picking, c)}>
                    <span className="mr-1.5 h-2 w-2 rounded-full" style={{ background: c.color }} />{c.name}
                  </Button>
                ))}
              </div>
            )}
            <div>
              <p className="mb-2 text-[11px] uppercase tracking-wider text-muted-foreground">Sem planejamento</p>
              <div className="flex flex-wrap gap-2">
                {planned.extra.map((c) => (
                  <Button key={c.id} variant="ghost" size="sm" className="rounded-full border" onClick={() => picking && assign(picking, c)}>
                    {c.name}
                  </Button>
                ))}
              </div>
              <div className="mt-3 flex gap-2">
                <Input value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="Nova categoria" />
                <Button size="icon" onClick={createAndAssign} disabled={!newCat.trim()} aria-label="Criar categoria">
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </section>
  );
}
