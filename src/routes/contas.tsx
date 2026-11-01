import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AppShell } from "@/components/finance/AppShell";
import { FilterDock, HomeDockRow } from "@/components/finance/FilterDock";
import { QuickAddTrigger } from "@/components/finance/QuickAddFab";
import { SyncCard } from "@/components/finance/SyncCard";
import { PluggyConnectLink } from "@/components/finance/PluggyConnectLink";
import { useFinance } from "@/lib/finance/store";
import { accountBalances, centsToNumber, maskCents, numberToCents, onlyDigits } from "@/lib/finance/calc";
import { useBrl } from "@/lib/finance/money";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useKeyboardInset, scrollFieldIntoView } from "@/lib/use-keyboard-inset";

const kinds = [
  { value: "conta", label: "Conta" },
  { value: "cartao", label: "Cartão" },
  { value: "investimento", label: "Investimento" },
  { value: "carteira", label: "Carteira" },
] as const;

const palette = ["#8a05be", "#ec7000", "#5b6cff", "#22c55e", "#f97316", "#0ea5e9", "#ef4444", "#8a8f98"];

export const Route = createFileRoute("/contas")({
  head: () => ({
    meta: [
      { title: "Contas · Ora" },
      { name: "description", content: "Suas contas, cartões e investimentos com saldo atualizado." },
      { property: "og:title", content: "Contas · Ora" },
      { property: "og:description", content: "Suas contas, cartões e investimentos com saldo atualizado." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Contas,
});

function Contas() {
  const state = useFinance();
  const brl = useBrl();
  const kb = useKeyboardInset();
  const balances = accountBalances(state);
  const total = balances.reduce((s, b) => s + b.balance, 0);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [initial, setInitial] = useState("");
  const [kind, setKind] = useState<(typeof kinds)[number]["value"]>("conta");
  const [color, setColor] = useState(palette[0]);
  const [editId, setEditId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState(palette[0]);

  const editing = state.accounts.find((a) => a.id === editId) ?? null;
  const openEdit = (id: string, _current: number, name: string, color: string) => {
    setEditId(id);
    setEditValue("");
    setEditName(name);
    setEditColor(color);
  };
  const saveEdit = () => {
    if (!editId) return;
    const v = centsToNumber(editValue);
    state.updateAccount(editId, { name: editName.trim(), initialBalance: v, color: editColor });
    setEditId(null);
  };

  const create = () => {
    if (!name.trim()) return;
    state.addAccount({
      name: name.trim(),
      initialBalance: centsToNumber(initial),
      color,
      kind,
    });
    setName(""); setInitial(""); setOpen(false);
  };

  return (
    <AppShell
      subtitle="Patrimônio"
      title="Contas"
      action={
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <button className="h-10 w-10 rounded-full bg-foreground text-background grid place-items-center shadow-soft">
              <Plus className="h-5 w-5" />
            </button>
          </SheetTrigger>
          <SheetContent side="bottom" className="rounded-t-3xl">
            <SheetHeader>
              <SheetTitle>Nova conta</SheetTitle>
            </SheetHeader>
            <div className="mt-4 space-y-4">
              <div className="space-y-2">
                <Label>Nome</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Nubank" />
              </div>
              <div className="space-y-2">
                <Label>Saldo atual</Label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">R$</span>
                  <Input
                    inputMode="numeric"
                    className="pl-9 tabular-nums"
                    value={initial ? maskCents(initial) : ""}
                    onFocus={() => setInitial("")}
                    onChange={(e) => setInitial(onlyDigits(e.target.value))}
                    placeholder="0,00"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Tipo</Label>
                <div className="grid grid-cols-4 gap-2">
                  {kinds.map((k) => (
                    <button
                      key={k.value}
                      onClick={() => setKind(k.value)}
                      className={`px-2 py-2 rounded-xl text-xs font-medium border ${kind === k.value ? "bg-foreground text-background border-transparent" : "bg-muted text-muted-foreground border-transparent"}`}
                    >
                      {k.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <Label>Cor</Label>
                <div className="flex gap-2 flex-wrap">
                  {palette.map((c) => (
                    <button
                      key={c}
                      onClick={() => setColor(c)}
                      className={`h-8 w-8 rounded-full transition-all ${color === c ? "ring-2 ring-offset-2 ring-foreground" : ""}`}
                      style={{ background: c }}
                      aria-label={c}
                    />
                  ))}
                </div>
              </div>
              <Button onClick={create} className="w-full h-12 rounded-2xl">Adicionar conta</Button>
            </div>
          </SheetContent>
        </Sheet>
      }
    >
      <div className="rounded-3xl bg-hero text-hero-foreground p-6 shadow-card">
        <div className="text-xs uppercase tracking-wider opacity-70">Patrimônio total</div>
        <div className="mt-1 text-4xl font-semibold tabular-nums">{brl(total)}</div>
        <div className="mt-2 text-xs opacity-70">{balances.length} contas</div>
      </div>

      <div className="space-y-3">
        {balances.map(({ account, balance }) => {
          const pct = total > 0 ? (balance / total) * 100 : 0;
          return (
            <div
              key={account.id}
              role="button"
              tabIndex={0}
              onClick={() => openEdit(account.id, account.initialBalance, account.name, account.color)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  openEdit(account.id, account.initialBalance, account.name, account.color);
                }
              }}
              className="press cursor-pointer rounded-3xl border bg-card p-5 shadow-soft hover:bg-muted/20"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="h-11 w-11 rounded-2xl shrink-0" style={{ background: account.color }} />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{account.name}</div>
                    <div className="text-xs text-muted-foreground capitalize">{account.kind ?? "conta"}</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-base font-semibold tabular-nums">{brl(balance)}</div>
                  <div className="text-xs text-muted-foreground">{pct.toFixed(0)}% do total</div>
                </div>
              </div>
              <div className="mt-3 h-1.5 rounded-full bg-muted overflow-hidden">
                <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, pct))}%`, background: account.color }} />
              </div>
              <div className="mt-3 flex items-center justify-end gap-2">
                <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <Pencil className="h-3 w-3" /> toque para editar
                </span>
                <button
                  onClick={(e) => { e.stopPropagation(); state.removeAccount(account.id); }}
                  className="h-8 w-8 grid place-items-center rounded-full hover:bg-expense-soft"
                  aria-label="Excluir"
                >
                  <Trash2 className="h-3.5 w-3.5 text-expense" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <Sheet open={!!editId} onOpenChange={(v) => !v && setEditId(null)}>
        <SheetContent
          side="bottom"
          className="rounded-t-3xl max-h-[85dvh] overflow-y-auto"
          style={{ paddingBottom: kb > 0 ? kb + 16 : undefined }}
        >
          <SheetHeader>
            <SheetTitle>Atualizar saldo{editing ? ` · ${editing.name}` : ""}</SheetTitle>
          </SheetHeader>
          <div className="mt-4 space-y-4">
            <p className="text-xs text-muted-foreground">
              Atualize o nome e o saldo atual desta conta. A projeção passa a considerar esse valor como ponto de partida do mês corrente.
            </p>
            <div className="space-y-2">
              <Label>Nome</Label>
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Ex.: Nubank"
              />
            </div>
            <div className="space-y-2">
              <Label>Saldo atual</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">R$</span>
                <Input
                  autoFocus
                  onFocus={(e) => { setEditValue(""); scrollFieldIntoView(e.currentTarget); }}
                  inputMode="numeric"
                  className="pl-9 tabular-nums"
                  value={maskCents(editValue)}
                  onChange={(e) => setEditValue(onlyDigits(e.target.value))}
                  placeholder="0,00"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Cor</Label>
              <div className="flex gap-2 flex-wrap">
                {palette.map((c) => (
                  <button
                    key={c}
                    onClick={() => setEditColor(c)}
                    className={`h-8 w-8 rounded-full transition-all ${editColor === c ? "ring-2 ring-offset-2 ring-foreground" : ""}`}
                    style={{ background: c }}
                    aria-label={c}
                  />
                ))}
              </div>
            </div>
            <Button onClick={saveEdit} className="w-full h-12 rounded-2xl">Salvar</Button>
          </div>
        </SheetContent>
      </Sheet>

      <SyncCard />
      <PluggyConnectLink />
      <FilterDock>
        <HomeDockRow>
          <QuickAddTrigger dock />
          <Button variant="outline" className="press h-10 shrink-0 rounded-full px-4 text-xs" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> Nova conta
          </Button>
        </HomeDockRow>
      </FilterDock>
    </AppShell>
  );
}