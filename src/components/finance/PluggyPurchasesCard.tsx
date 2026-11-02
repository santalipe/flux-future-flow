import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronDown, Loader2, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { SwipeRow } from "@/components/finance/SwipeRow";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFinance } from "@/lib/finance/store";
import { useBrl } from "@/lib/finance/money";
import { usePersistedState } from "@/lib/use-persisted-state";
import { listPluggyPurchases, type PluggyPurchase } from "@/lib/pluggy.functions";
import { PLUGGY_ITEM_KEY } from "@/components/finance/PluggyConnectLink";
import type { Category } from "@/lib/finance/types";

/** Compras da fatura (Open Finance) — swipe para associar a uma categoria do planejamento. */
export function PluggyPurchasesCard({ cards, month }: { cards: Category[]; month: string }) {
  const state = useFinance();
  const brl = useBrl();
  const fetchFn = useServerFn(listPluggyPurchases);
  const [open, setOpen] = usePersistedState<boolean>("ora.pluggyCardOpen", true);
  const [cardId, setCardId] = usePersistedState<string>("ora.pluggyCardId", cards[0]?.id ?? "");
  const [assigned, setAssigned] = usePersistedState<Record<string, string>>("ora.pluggyAssigned", {});
  const [picking, setPicking] = useState<PluggyPurchase | null>(null);
  const [newCat, setNewCat] = useState("");
  const [showDone, setShowDone] = useState(false);

  const q = useQuery({
    queryKey: ["pluggy-purchases"],
    queryFn: () => fetchFn({ data: { itemId: localStorage.getItem(PLUGGY_ITEM_KEY) } }),
    staleTime: 5 * 60_000,
  });

  const card = cards.find((c) => c.id === cardId) ?? cards[0];
  const monthItems = (q.data?.items ?? []).filter((p) => p.month === month);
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

  const assign = (p: PluggyPurchase, cat: Category) => {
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

  const fmt = (iso: string) =>
    new Date(iso).toLocaleString("pt-BR", {
      day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo",
    });

  const Row = ({ p }: { p: PluggyPurchase }) => (
    <div className="flex items-center gap-3 px-5 py-2.5 bg-card">
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{p.description}</div>
        <div className="truncate text-[10px] text-muted-foreground">
          {fmt(p.date)}
          {p.installment && ` · ${p.installment}`}
          {p.merchant && <span className="opacity-60"> · {p.merchant}</span>}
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
        <button type="button" aria-label="Atualizar" onClick={() => q.refetch()} className="press p-1 text-muted-foreground">
          {q.isFetching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
        </button>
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
          {q.isLoading ? (
            <p className="px-5 py-3 text-xs text-muted-foreground">Carregando compras…</p>
          ) : q.data?.error ? (
            <p className="px-5 py-3 text-xs text-muted-foreground">
              {q.data.error === "not_connected" || q.data.error === "no_card"
                ? "Conecte o cartão em Contas → Conectar cartão (Open Finance)."
                : "Não foi possível buscar as compras agora."}
            </p>
          ) : monthItems.length === 0 ? (
            <p className="px-5 py-3 text-xs text-muted-foreground">Nenhuma compra nesta fatura.</p>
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
