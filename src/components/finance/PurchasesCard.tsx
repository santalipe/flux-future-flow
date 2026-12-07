import { useEffect, useMemo, useRef, useState } from "react";
import { setCardUsedTotal } from "@/components/finance/CardActionSheet";
import { cardSummary } from "@/lib/finance/cards";
import { Check, ChevronDown, EyeOff, Plus, Trash2, Undo2, Upload } from "lucide-react";
import { toast } from "sonner";
import { SwipeRow } from "@/components/finance/SwipeRow";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFinance } from "@/lib/finance/store";
import { useBrl } from "@/lib/finance/money";
import { usePersistedState } from "@/lib/use-persisted-state";
import { csvFileTotal, invoiceTotal, mergePurchases, parseInvoiceCsv, purchaseDateFields, purchaseGroups, type CsvPurchase } from "@/lib/finance/csv-import";
import type { Category } from "@/lib/finance/types";
import { LongPressText } from "@/components/finance/LongPressText";
import { SmoothDisclosure } from "@/components/ui/smooth-disclosure";

type Assigned = string | { name: string; group: string };

/**
 * Compras da fatura importadas por CSV para o cartão/mês selecionado.
 * Toque: categorizar. Arraste → : desconsiderar. Arraste ← : renomear.
 */
export function PurchasesCard({ card, firstCardId, month }: { card: Category; firstCardId: string; month: string }) {
  const state = useFinance();
  const brl = useBrl();
  const [open, setOpen] = usePersistedState<boolean>("ora.purchasesCardOpen", true);
  const [assigned, setAssigned] = usePersistedState<Record<string, Assigned>>("ora.purchasesAssigned", {});
  const [dismissed, setDismissed] = usePersistedState<Record<string, true>>("ora.purchasesDismissed", {});
  const [renamed, setRenamed] = usePersistedState<Record<string, string>>("ora.purchasesRenamed", {});
  const [byMonth, setByMonth] = usePersistedState<Record<string, CsvPurchase[]>>("ora.csvPurchases", {});
  const [importedAt, setImportedAt] = usePersistedState<Record<string, string>>("ora.csvImportedAt", {});
  // Total bruto do último arquivo importado por cartão/mês, gravado no ato da importação.
  const [fileTotals, setFileTotals] = usePersistedState<Record<string, number>>("ora.csvFileTotal", {});
  // Compras trazidas pela última importação de cada cartão/mês.
  const [fresh, setFresh] = usePersistedState<Record<string, string[]>>("ora.csvNewPurchases", {});
  const [flash, setFlash] = useState<string[]>([]);
  const flashTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(flashTimer.current), []);
  const [picking, setPicking] = useState<CsvPurchase | null>(null);
  const [renaming, setRenaming] = useState<CsvPurchase | null>(null);
  const [renameText, setRenameText] = useState("");
  const [newCat, setNewCat] = useState("");
  const [showDone, setShowDone] = useState(false);
  const [showDismissed, setShowDismissed] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const bucket = `${card.id}|${month}`;
  // Importações antigas (antes da separação por cartão) ficam no primeiro cartão.
  const stored = byMonth[bucket] ?? (card.id === firstCardId ? byMonth[month] ?? [] : []);
  const key = (p: CsvPurchase) => (byMonth[bucket] || card.id !== firstCardId ? `${card.id}|${p.id}` : p.id);
  const nameOf = (p: CsvPurchase) => renamed[key(p)] ?? p.description;
  const catName = (a: Assigned) => (typeof a === "string" ? a : a.name);

  const [shiftReview, setShiftReview] = useState<null | {
    text: string; shifted: { from: CsvPurchase; to: CsvPurchase }[]; added: CsvPurchase[];
    keep: boolean[]; kept: number; total: number; cardLabel: string; label: string;
  }>(null);

  const onFile = async (file: File) => {
    try {
      const text = await file.text();
      const incoming = parseInvoiceCsv(text);
      if (incoming.length === 0) { toast.error("Nenhuma compra encontrada no arquivo"); return; }
      const { merged, added, kept, shifted } = mergePurchases(stored, incoming, 3, (p) => renamed[key(p)]);
      const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
      const shiftText = shifted.length
        ? `\n\n${shifted.length} com data ajustada pelo banco (sem duplicar):\n` +
          shifted.map((s) => `• ${s.from.description} (${s.from.amount.toFixed(2).replace(".", ",")}) ${dm(s.from.date)} → ${dm(s.to.date)}`).join("\n")
        : "";
      const label = new Date(`${month}-01T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
      const cardLabel = card.name.replace("Cartão ", "");
      const now = new Date().toISOString();
      const saveTotal = () => setFileTotals({ ...fileTotals, [bucket]: csvFileTotal(text) });
      if (added.length === 0 && shifted.length === 0) {
        const storageBucket = byMonth[bucket] || card.id !== firstCardId ? bucket : month;
        setByMonth({ ...byMonth, [storageBucket]: merged });
        saveTotal();
        setImportedAt({ ...importedAt, [bucket]: now });
        toast(`Nada novo — ${kept} compras já estavam na fatura ${cardLabel} de ${label}`);
        return;
      }
      if (shifted.length) {
        setShiftReview({ text, shifted, added, keep: shifted.map(() => true), kept, total: incoming.length, cardLabel, label });
        return;
      }
      if (!window.confirm(`${incoming.length} compras lidas. ${kept} já cadastradas, ${added.length} novas serão adicionadas à fatura ${cardLabel} de ${label}.${shiftText}\n\nConfirmar?`)) return;
      applyImport(text, merged, added, shifted.length);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível ler o arquivo");
    }
  };

  const confirmPending = () => {
    if (!shiftReview) return;
    const ok = shiftReview.shifted.filter((_, i) => shiftReview.keep[i]);
    const no = shiftReview.shifted.filter((_, i) => !shiftReview.keep[i]).map((s) => s.to);
    const moved = new Map(ok.map((s) => [s.from.id, s.to]));
    const taken = new Set(stored.map((p) => p.id));
    // Compra recusada entra como nova; garante id único se coincidir.
    const extra = no.map((p) => (taken.has(p.id) ? { ...p, id: `${p.id}#n${Date.now()}` } : p));
    const added = [...shiftReview.added, ...extra];
    const refreshed = mergePurchases(stored, parseInvoiceCsv(shiftReview.text), 3, (p) => renamed[key(p)]).merged;
    const merged = [...stored.map((p) => {
      const incoming = moved.get(p.id) ?? refreshed.find((r) => r.id === p.id && r.date === p.date);
      if (!incoming) return p;
      const { time: _oldTime, ...rest } = p;
      return { ...rest, date: incoming.date, ...(incoming.time ? { time: incoming.time } : {}) };
    }), ...added];
    const text = shiftReview.text;
    setShiftReview(null);
    applyImport(text, merged, added, ok.length);
  };

  const applyImport = (text: string, merged: CsvPurchase[], added: CsvPurchase[], shiftedCount: number) => {
    try {
      const now = new Date().toISOString();
      const saveTotal = () => setFileTotals({ ...fileTotals, [bucket]: csvFileTotal(text) });
      const next = { ...byMonth, [bucket]: merged };
      // Migra chaves antigas do primeiro cartão para o formato por cartão.
      if (!byMonth[bucket] && card.id === firstCardId && byMonth[month]) {
        delete next[month];
        const move = <T,>(rec: Record<string, T>) => {
          const out = { ...rec };
          for (const p of byMonth[month]) if (p.id in out) { out[`${card.id}|${p.id}`] = out[p.id]; delete out[p.id]; }
          return out;
        };
        setAssigned(move(assigned)); setDismissed(move(dismissed)); setRenamed(move(renamed));
      }
      setByMonth(next);
      saveTotal();
      setImportedAt({ ...importedAt, [bucket]: now });
      const addedIds = added.map((p) => p.id);
      setFresh({ ...fresh, [bucket]: addedIds });
      setFlash(addedIds);
      window.clearTimeout(flashTimer.current);
      flashTimer.current = window.setTimeout(() => setFlash([]), 1600);
      toast.success(`${added.length} compras adicionadas${shiftedCount ? `, ${shiftedCount} com data ajustada` : ""}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível ler o arquivo");
    }
  };

  const monthItems = [...stored].sort((a, b) => b.date.localeCompare(a.date));
  const freshIds = new Set(fresh[bucket] ?? []);
  const freshCount = monthItems.filter((p) => freshIds.has(p.id)).length;
  const clearFresh = (p: CsvPurchase) => {
    const list = fresh[bucket];
    if (!list?.includes(p.id)) return;
    setFresh({ ...fresh, [bucket]: list.filter((id) => id !== p.id) });
  };
  const { pending, done, ignored, pendingTotal, ignoredTotal, withoutIgnored } = purchaseGroups(
    monthItems, (p) => Boolean(assigned[key(p)]), (p) => Boolean(dismissed[key(p)]),
  );
  const stamp = importedAt[bucket];
  const usedNow = cardSummary(state, month, card.id).used;
  // Comparação com o "já usado" manual: sempre o total da última fatura importada,
  // somando todas as compras do arquivo — inclusive as dispensadas.
  const invoiceCents = Math.round((fileTotals[bucket] ?? invoiceTotal(monthItems)) * 100);
  const usedCents = Math.round(usedNow * 100);
  // Importação maior que o "já usado" manual: o total do CSV passa a valer.
  useEffect(() => {
    if (monthItems.length > 0 && invoiceCents > usedCents) setCardUsedTotal(state, month, card.id, invoiceCents / 100);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoiceCents, usedCents, month, card.id, monthItems.length]);
  const outdated = monthItems.length > 0 && usedCents > invoiceCents;

  // Recover bank dates for already categorized purchases, without altering finance values.
  useEffect(() => {
    for (const p of stored) {
      const assignment = assigned[key(p)];
      const group = assignment && typeof assignment !== "string" ? assignment.group : `csv:${card.id}|${p.id}`;
      const entry = state.cardEntries.find((e) => e.groupId === group) ?? (typeof assignment === "string"
        ? state.cardEntries.find((e) => e.cardId === card.id && e.month === month && e.status === "usado" && e.amount === p.amount && (e.description === p.description || e.description === nameOf(p)))
        : undefined);
      if (entry && (entry.purchaseDate !== p.date || (entry.purchaseTime || undefined) !== p.time)) {
        state.updateCardEntry(entry.id, { ...purchaseDateFields(p), ...(!p.time && entry.purchaseTime ? { purchaseTime: "" } : {}) });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stored, assigned, renamed, state.cardEntries, card.id, month]);

  const planned = useMemo(() => {
    const ids = new Set(
      state.cardEntries
        .filter((e) => e.month === month && e.status === "previsto" && e.categoryId)
        .map((e) => e.categoryId!),
    );
    const cats = state.categories.filter((c) => !c.isCard && c.kind !== "receita");
    return { planned: cats.filter((c) => ids.has(c.id)), extra: cats.filter((c) => !ids.has(c.id)) };
  }, [state.cardEntries, state.categories, month]);

  const removeEntryFor = (p: CsvPurchase) => {
    const a = assigned[key(p)];
    if (!a) return;
    const entry = typeof a === "string"
      ? state.cardEntries.find((e) => e.cardId === card.id && e.month === month && e.status === "usado" && e.amount === p.amount && (e.description === p.description || e.description === nameOf(p)))
      : state.cardEntries.find((e) => e.groupId === a.group);
    if (entry) state.removeCardEntry(entry.id);
  };

  const assign = (p: CsvPurchase, cat: Category) => {
    removeEntryFor(p);
    clearFresh(p);
    const group = `csv:${card.id}|${p.id}`;
    state.addCardEntry({
      cardId: card.id, categoryId: cat.id, month, description: nameOf(p),
      amount: p.amount, status: "usado", groupId: group,
      ...purchaseDateFields(p),
    });
    setAssigned({ ...assigned, [key(p)]: { name: cat.name, group } });
    const { [key(p)]: _, ...rest } = dismissed;
    setDismissed(rest);
    setPicking(null);
    setNewCat("");
    toast.success(`${nameOf(p)} → ${cat.name}`);
  };

  const unassign = (p: CsvPurchase) => {
    removeEntryFor(p);
    const { [key(p)]: _, ...rest } = assigned;
    setAssigned(rest);
    setPicking(null);
    toast(`${nameOf(p)} voltou para a lista`);
  };

  const dismiss = (p: CsvPurchase) => {
    clearFresh(p);
    setDismissed({ ...dismissed, [key(p)]: true });
    toast(`${nameOf(p)} desconsiderada`, { action: { label: "Desfazer", onClick: () => restore(p) } });
  };
  const restore = (p: CsvPurchase) => {
    setDismissed((d) => { const { [key(p)]: _, ...rest } = d; return rest; });
  };

  const clearIgnored = () => {
    // Mantém a última fatura intacta inclusive nos registros antigos sem total salvo.
    setFileTotals({ ...fileTotals, [bucket]: invoiceCents / 100 });
    const storageBucket = byMonth[bucket] || card.id !== firstCardId ? bucket : month;
    setByMonth({ ...byMonth, [storageBucket]: withoutIgnored });
    const clearedKeys = new Set(ignored.map(key));
    const clearedIds = new Set(ignored.map((p) => p.id));
    setDismissed(Object.fromEntries(Object.entries(dismissed).filter(([k]) => !clearedKeys.has(k))));
    setRenamed(Object.fromEntries(Object.entries(renamed).filter(([k]) => !clearedKeys.has(k))));
    setFresh({ ...fresh, [bucket]: (fresh[bucket] ?? []).filter((id) => !clearedIds.has(id)) });
    setShowDismissed(false);
    setConfirmClear(false);
    toast.success("Lista de desconsideradas limpa");
  };

  const createAndAssign = () => {
    const name = newCat.trim();
    if (!name || !picking) return;
    const color = `#${Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0")}`;
    const id = state.addCategory({ name, kind: "despesa", color } as Omit<Category, "id">);
    assign(picking, { id, name, kind: "despesa", color } as Category);
  };

  const saveRename = () => {
    if (!renaming) return;
    const k = key(renaming);
    const text = renameText.trim();
    const next = { ...renamed };
    if (!text || text === renaming.description) delete next[k]; else next[k] = text;
    setRenamed(next);
    // Mantém o lançamento já categorizado com o novo nome.
    const a = assigned[k];
    if (a && typeof a !== "string") {
      const entry = state.cardEntries.find((e) => e.groupId === a.group);
      if (entry) state.updateCardEntry(entry.id, { description: text || renaming.description });
    }
    setRenaming(null);
  };

  const fmt = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  const openRename = (p: CsvPurchase) => { setRenameText(nameOf(p)); setRenaming(p); };

  const Row = ({ p, tag, isNew, glow }: { p: CsvPurchase; tag?: string; isNew?: boolean; glow?: boolean }) => {
    const changed = renamed[key(p)];
    return (
      <div className={`relative flex min-h-10 items-center gap-2.5 bg-card px-5 py-1 ${glow ? "new-purchase-in" : ""}`}>
        {isNew && <span aria-hidden className="absolute left-2 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-full bg-home-accent" />}
        <span className="w-9 shrink-0 text-[11px] tabular-nums text-muted-foreground">{fmt(p.date).slice(0, 5)}</span>
        <span className="flex min-w-0 flex-1 items-baseline gap-1.5 whitespace-nowrap text-sm font-medium">
          <LongPressText text={nameOf(p)} className="min-w-0 flex-1" />
          {changed && <LongPressText text={p.description} className="min-w-0 max-w-[40%] text-[10px] font-normal text-muted-foreground/60" />}
          {tag && <span className="shrink-0 text-[10px] font-normal text-muted-foreground">· {tag}</span>}
        </span>
        <span className="text-sm font-semibold tabular-nums whitespace-nowrap">{brl(p.amount)}</span>
      </div>
    );
  };

  const stampLabel = stamp
    ? new Date(stamp).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
    : null;

  return (
    <section className="rounded-3xl border bg-card shadow-soft overflow-hidden">
      <div className="flex items-center gap-2 px-5 py-4">
        <button type="button" onClick={() => setOpen(!open)} className="press flex min-w-0 flex-1 items-center gap-2 text-left">
          {open
            ? <span className="min-w-0 whitespace-nowrap"><span className="block text-[10px] text-muted-foreground">Fatura importada</span><span className="text-sm font-semibold tabular-nums">{brl(invoiceCents / 100)}</span></span>
            : <span className="text-sm font-semibold">Compras {card.name.replace("Cartão ", "")}</span>}
          {freshCount > 0 && <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-home-accent" />}
          {outdated && (
            <span className="shrink-0 rounded-full bg-expense/15 px-2 py-0.5 text-[10px] font-semibold text-expense" title={`Já usado: ${brl(usedNow)} · fatura importada: ${brl(invoiceCents / 100)}`}>
              desatualizado
            </span>
          )}
        </button>
        {open && <span className="shrink-0 text-right whitespace-nowrap"><span className="block text-[10px] text-muted-foreground">A categorizar</span><span className="text-sm font-semibold tabular-nums">{brl(pendingTotal)}</span></span>}
        <button type="button" aria-label="Importar CSV" onClick={() => fileRef.current?.click()} className="press p-1 text-muted-foreground/70">
          <Upload className="h-3.5 w-3.5" />
        </button>
        <button type="button" aria-label={open ? "Recolher" : "Expandir"} onClick={() => setOpen(!open)} className="press p-1">
          <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      </div>
      <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
      <SmoothDisclosure open={open}>
        <div className="pb-2">
          {monthItems.length === 0 ? (
            <p className="px-5 py-3 text-xs text-muted-foreground">Nenhuma compra nesta fatura.</p>
          ) : (
            <>
              <ul>
                {pending.map((p) => (
                  <SwipeRow key={p.id} onSwipeRight={() => dismiss(p)} onSwipeLeft={() => openRename(p)}>
                    <button type="button" className="w-full text-left" onClick={() => setPicking(p)}>
                      <Row p={p} isNew={freshIds.has(p.id)} glow={flash.includes(p.id)} />
                    </button>
                  </SwipeRow>
                ))}
              </ul>
              {done.length > 0 && (
                <>
                  <button type="button" onClick={() => setShowDone(!showDone)}
                    className="press flex w-full items-center gap-1 px-5 py-2 text-[11px] text-muted-foreground">
                    <Check className="h-3 w-3" /> {done.length} categorizadas
                    <ChevronDown className={`h-3 w-3 transition-transform ${showDone ? "rotate-180" : ""}`} />
                  </button>
                  <SmoothDisclosure open={showDone}>
                    <ul className="opacity-70">
                      {done.map((p) => (
                        <SwipeRow key={p.id} done onSwipeRight={() => unassign(p)} onSwipeLeft={() => openRename(p)}>
                          <button type="button" className="w-full text-left" onClick={() => setPicking(p)}>
                            <Row p={p} tag={catName(assigned[key(p)])} isNew={freshIds.has(p.id)} glow={flash.includes(p.id)} />
                          </button>
                        </SwipeRow>
                      ))}
                    </ul>
                  </SmoothDisclosure>
                </>
              )}
              {ignored.length > 0 && (
                <>
                  <div className="flex items-center gap-2 px-5 py-1">
                  <Button type="button" variant="ghost" onClick={() => setShowDismissed(!showDismissed)}
                    className="press h-8 min-w-0 flex-1 justify-start gap-1 p-0 text-[11px] text-muted-foreground">
                    <EyeOff className="h-3 w-3" /> {ignored.length} desconsideradas
                    <ChevronDown className={`h-3 w-3 transition-transform ${showDismissed ? "rotate-180" : ""}`} />
                  </Button>
                  <span className="shrink-0 whitespace-nowrap text-xs font-medium tabular-nums">{brl(ignoredTotal)}</span>
                  <Button variant="ghost" size="icon" className="size-7 shrink-0 text-muted-foreground" aria-label="Limpar desconsideradas" title="Limpar desconsideradas" onClick={() => setConfirmClear(true)}><Trash2 className="size-3.5" /></Button>
                  </div>
                  <SmoothDisclosure open={showDismissed}>
                    <ul className="opacity-50">
                      {ignored.map((p) => (
                        <SwipeRow key={p.id} done onSwipeRight={() => restore(p)} onSwipeLeft={() => openRename(p)}>
                          <button type="button" className="w-full text-left line-through decoration-1" onClick={() => restore(p)}>
                            <Row p={p} isNew={freshIds.has(p.id)} glow={flash.includes(p.id)} />
                          </button>
                        </SwipeRow>
                      ))}
                    </ul>
                  </SmoothDisclosure>
                </>
              )}
            </>
          )}
          <p className="px-5 pt-3 pb-1 text-right text-[10px] text-muted-foreground tabular-nums">{stampLabel ? `Atualizado ${stampLabel}` : "Sem importação"}</p>
        </div>
      </SmoothDisclosure>

      <Sheet open={confirmClear} onOpenChange={setConfirmClear}>
        <SheetContent side="bottom" className="rounded-t-3xl">
          <SheetHeader><SheetTitle>Limpar desconsideradas?</SheetTitle></SheetHeader>
          <p className="py-4 text-sm text-muted-foreground">Remover {ignored.length} compras desta lista. As compras categorizadas e o total da última fatura importada permanecem iguais.</p>
          <div className="flex gap-2"><Button variant="outline" className="flex-1" onClick={() => setConfirmClear(false)}>Cancelar</Button><Button variant="destructive" className="flex-1" onClick={clearIgnored}>Limpar lista</Button></div>
        </SheetContent>
      </Sheet>

      <Sheet open={!!shiftReview} onOpenChange={(o) => !o && setShiftReview(null)}>
        <SheetContent side="bottom" className="rounded-t-3xl max-h-[85vh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="text-base">Importar fatura {shiftReview?.cardLabel}</SheetTitle>
          </SheetHeader>
          {shiftReview && (
            <div className="mt-2 space-y-4">
              <p className="text-sm text-muted-foreground">
                {shiftReview.total} compras lidas · {shiftReview.kept} já cadastradas · {shiftReview.added.length} novas
              </p>
              <div>
                <p className="text-xs uppercase tracking-wider text-muted-foreground mb-1">Data ajustada pelo banco</p>
                {shiftReview.shifted.map((s, i) => {
                  const on = shiftReview.keep[i];
                  const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
                  return (
                    <button
                      key={s.from.id}
                      type="button"
                      onClick={() => setShiftReview({ ...shiftReview, keep: shiftReview.keep.map((k, j) => (j === i ? !k : k)) })}
                      className="w-full flex items-center gap-3 min-h-10 py-1 text-left"
                    >
                      <span className={`size-5 shrink-0 rounded-full border flex items-center justify-center ${on ? "bg-primary border-primary text-primary-foreground" : "border-border"}`}>
                        {on && <Check className="size-3" />}
                      </span>
                      <span className="flex-1 min-w-0">
                        <LongPressText text={s.from.description} className="block w-full text-sm" />
                        <span className="block text-[11px] text-muted-foreground">
                          {on ? `mesma compra · ${dm(s.from.date)} → ${dm(s.to.date)}` : `nova compra em ${dm(s.to.date)}`}
                        </span>
                      </span>
                      <span className="text-sm tabular-nums">{s.from.amount.toFixed(2).replace(".", ",")}</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => setShiftReview(null)}>Cancelar</Button>
                <Button className="flex-1" onClick={confirmPending}>Importar</Button>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <Sheet open={!!picking} onOpenChange={(o) => !o && setPicking(null)}>
        <SheetContent side="bottom" className="rounded-t-3xl max-h-[80vh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="text-base">
              {picking && nameOf(picking)} <span className="text-muted-foreground font-normal">{picking && brl(picking.amount)}</span>
            </SheetTitle>
          </SheetHeader>
          <div className="space-y-4 py-3">
            {picking && assigned[key(picking)] && (
              <Button variant="outline" size="sm" className="rounded-full" onClick={() => unassign(picking)}>
                <Undo2 className="mr-1.5 h-3.5 w-3.5" /> Desfazer categorização ({catName(assigned[key(picking)])})
              </Button>
            )}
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

      <Sheet open={!!renaming} onOpenChange={(o) => !o && setRenaming(null)}>
        <SheetContent side="bottom" className="rounded-t-3xl">
          <SheetHeader>
            <SheetTitle className="text-base">Renomear compra</SheetTitle>
          </SheetHeader>
          <div className="space-y-2 py-3">
            <Input autoFocus value={renameText} onChange={(e) => setRenameText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && saveRename()} />
            <p className="text-[11px] text-muted-foreground/70">Original: {renaming?.description}</p>
            <Button className="w-full rounded-full" onClick={saveRename}>Salvar</Button>
          </div>
        </SheetContent>
      </Sheet>
    </section>
  );
}
