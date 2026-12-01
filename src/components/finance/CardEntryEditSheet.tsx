import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";

import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { CardCategorySelect } from "@/components/finance/CardCategorySelect";
import { ExtrasGroup } from "@/components/finance/ExtrasGroup";
import { centsToNumber, maskCents, numberToCents, onlyDigits } from "@/lib/finance/calc";
import { cardEntrySeriesCount } from "@/lib/finance/cards";
import { isCardBudget } from "@/lib/finance/card-planning";
import type { CardEntry, Category } from "@/lib/finance/types";

export type EntryScope = "one" | "future" | "all";

/** Edita um item de fatura: descrição, valor, status, categoria, cartão e exclusão. */
export function CardEntryEditSheet({
  entry, entries, categories, cards, onUpdate, onRemove, onClose,
}: {
  entry: CardEntry | null;
  entries: CardEntry[];
  categories: Category[];
  cards: Category[];
  onUpdate: (entry: CardEntry, patch: Partial<CardEntry>, scope: EntryScope) => void;
  onRemove: (entry: CardEntry, scope: EntryScope) => void;
  onClose: () => void;
}) {
  const [description, setDescription] = useState("");
  const [digits, setDigits] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [cardId, setCardId] = useState("");
  const [scope, setScope] = useState<EntryScope>("future");
  const [removing, setRemoving] = useState(false);
  const [status, setStatus] = useState<CardEntry["status"]>("usado");

  useEffect(() => {
    if (!entry) return;
    setDescription(entry.description);
    setDigits(numberToCents(Math.abs(entry.amount)));
    setCategoryId(entry.categoryId ?? "");
    setCardId(entry.cardId);
    setScope("future");
    setRemoving(false);
    setStatus(entry.status);
  }, [entry]);

  if (!entry) return null;
  const isBudget = isCardBudget(entry, categories);
  const hasGroup = cardEntrySeriesCount(entry, entries) > 1;

  const save = () => {
    const abs = centsToNumber(digits);
    if (!description.trim() || abs <= 0) return;
    // Estornos continuam negativos ao editar, para seguir descontando da categoria.
    const amount = entry.amount < 0 ? -abs : abs;
    onUpdate(
      entry,
      {
        description: description.trim(), amount,
        categoryId: categoryId || undefined,
        cardId: cardId || entry.cardId,
        ...(isBudget ? { plannedKind: "budget" as const } : { status, plannedKind: "expense" as const }),
      },
      hasGroup ? scope : "one",
    );
    onClose();
  };

  const remove = (s: EntryScope) => {
    onRemove(entry, s);
    setRemoving(false);
    onClose();
  };

  return (
    <Sheet open onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent side="bottom" className="rounded-t-3xl max-h-[85dvh] overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{isBudget ? "Editar orçamento" : "Editar gasto no cartão"}</SheetTitle>
        </SheetHeader>
        <div className="mt-4 space-y-3">
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-2xl border bg-background px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
            placeholder="Descrição"
          />
          <input
            inputMode="numeric"
            value={digits ? `R$ ${maskCents(digits)}` : ""}
            onFocus={() => setDigits("")}
            onChange={(e) => setDigits(onlyDigits(e.target.value))}
            className="w-full rounded-2xl border bg-background px-4 py-2.5 text-sm font-semibold tabular-nums outline-none focus:ring-2 focus:ring-ring"
            placeholder="R$ 0,00"
          />

          {!isBudget && (
            <div className="flex gap-2" role="group" aria-label="Uso da despesa">
              {([["usado", "já gastei"], ["previsto", "ainda vou gastar"]] as const).map(([value, label]) => (
                <Button key={value} type="button" variant="ghost" aria-pressed={status === value}
                  onClick={() => setStatus(value)}
                  className={`flex-1 rounded-full border text-xs ${status === value ? "bg-foreground text-background border-transparent hover:bg-foreground/90 hover:text-background" : "bg-muted/40 text-muted-foreground"}`}>
                  {label}
                </Button>
              ))}
            </div>
          )}

          <ExtrasGroup hint={Boolean(categoryId)}>
            {!isBudget && cards.length > 1 && (
              <div className="space-y-1.5">
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Cartão</div>
                <div className="flex flex-wrap gap-2">
                  {cards.map((c) => {
                    const active = cardId === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setCardId(c.id)}
                        className={`press inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-medium transition-colors ${
                          active ? "border-transparent text-white" : "bg-card text-foreground"
                        }`}
                        style={active
                          ? { background: c.color, borderColor: c.color, boxShadow: `0 4px 14px ${c.color}59` }
                          : undefined}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={active
                            ? { background: "#fff", boxShadow: "0 0 0 2px rgba(255,255,255,0.35)" }
                            : { background: c.color }}
                        />
                        {c.name.replace("Cartão ", "")}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <CardCategorySelect value={categoryId} onChange={setCategoryId} />
          </ExtrasGroup>

          {hasGroup && (
            <div className="rounded-2xl bg-muted/60 p-3 space-y-2">
              <div className="text-sm font-medium">Aplicar alteração em</div>
              <p className="text-[11px] text-muted-foreground">Itens com o mesmo nome neste cartão.</p>
              <div className="grid grid-cols-3 gap-2">
                {([
                  ["one", "Só este"], ["future", "Este e próximos"], ["all", "Todos"],
                ] as const).map(([v, label]) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setScope(v)}
                    className={`rounded-xl px-2 py-2 text-[11px] font-medium transition-all ${
                      scope === v ? "bg-foreground text-background" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <Button onClick={save} className="h-12 w-full rounded-2xl">Salvar alterações</Button>
          <Button
            variant="ghost"
            onClick={() => (hasGroup ? setRemoving(true) : remove("one"))}
            className="h-11 w-full rounded-2xl text-expense hover:text-expense"
          >
            <Trash2 className="mr-2 h-4 w-4" /> Excluir item
          </Button>
        </div>

        <AlertDialog open={removing} onOpenChange={setRemoving}>
          <AlertDialogContent className="max-w-sm rounded-3xl">
            <AlertDialogHeader>
              <AlertDialogTitle>Excluir item</AlertDialogTitle>
              <AlertDialogDescription>
                Aplicar a exclusão também nos itens com o mesmo nome nas outras faturas?
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="grid gap-2">
              <Button variant="outline" className="h-11 rounded-2xl justify-start" onClick={() => remove("one")}>Só este</Button>
              <Button variant="outline" className="h-11 rounded-2xl justify-start" onClick={() => remove("future")}>Somente os futuros</Button>
              <Button variant="destructive" className="h-11 rounded-2xl justify-start" onClick={() => remove("all")}>Todos os lançamentos</Button>
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel className="rounded-2xl">Cancelar</AlertDialogCancel>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </SheetContent>
    </Sheet>
  );
}
