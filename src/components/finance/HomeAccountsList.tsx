import { LandscapeProjectionChart } from "./LandscapeProjectionChart";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Pencil, Plus, Settings2, Trash2, X } from "lucide-react";
import { useFinance } from "@/lib/finance/store";
import { accountBalances, centsToNumber, maskCents, onlyDigits } from "@/lib/finance/calc";
import { useBrl } from "@/lib/finance/money";
import { displayColor, useIsDark } from "@/lib/finance/display-color";
import { BalanceProjectionChart, type ProjectionPoint } from "@/components/finance/BalanceProjectionChart";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { SyncCard } from "@/components/finance/SyncCard";

const palette = ["#8a05be", "#ec7000", "#5b6cff", "#22c55e", "#f97316", "#0ea5e9", "#ef4444", "#8a8f98"];

const stop = (e: { preventDefault: () => void; stopPropagation: () => void }) => { e.preventDefault(); e.stopPropagation(); };

const stampLabel = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

/** Contas do card de saldo: toque na linha edita o saldo; o círculo troca a cor. */
export function HomeAccountsList() {
  const state = useFinance();
  const brl = useBrl();
  const isDark = useIsDark();
  const [picking, setPicking] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [digits, setDigits] = useState("");
  const rows = accountBalances(state);

  const save = (id: string) => {
    if (digits) state.updateAccount(id, { initialBalance: centsToNumber(digits) });
    setEditing(null);
  };

  return (
    <div onClick={stop}>
      <ul className="-mx-3">
        {rows.map(({ account, balance }) => (
          <li key={account.id} className="flex h-10 items-center gap-2.5 px-3">
            <button
              type="button"
              onClick={(e) => { stop(e); setPicking(picking === account.id ? null : account.id); }}
              aria-label={`Trocar cor de ${account.name}`}
              className="press h-4 w-4 shrink-0 rounded-full ring-1 ring-foreground/10"
              style={{ background: displayColor(account.color, isDark) }}
            />
            {picking === account.id ? (
              <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-2 overflow-x-auto">
                {palette.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={c}
                    onClick={(e) => { stop(e); state.updateAccount(account.id, { color: c }); setPicking(null); }}
                    className={`press h-6 w-6 shrink-0 rounded-full ${account.color === c ? "ring-2 ring-foreground ring-offset-1 ring-offset-card" : ""}`}
                    style={{ background: displayColor(c, isDark) }}
                  />
                ))}
              </div>
            ) : editing === account.id ? (
              <form onSubmit={(e) => { stop(e); save(account.id); }} className="flex min-w-0 flex-1 items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-sm">{account.name}</span>
                <input
                  autoFocus
                  inputMode="numeric"
                  value={digits ? maskCents(digits) : ""}
                  placeholder={brl(balance)}
                  onChange={(e) => setDigits(onlyDigits(e.target.value))}
                  onBlur={() => save(account.id)}
                  className="w-28 rounded-lg bg-muted px-2 py-1 text-right text-sm tabular-nums outline-none focus:ring-1 focus:ring-foreground/30"
                />
              </form>
            ) : (
              <button
                type="button"
                onClick={(e) => { stop(e); setDigits(""); setEditing(account.id); }}
                aria-label={`Editar saldo de ${account.name}`}
                className="press flex h-full min-w-0 flex-1 items-center gap-2 text-left"
              >
                <span className="min-w-0 flex-1 truncate text-sm">{account.name}</span>
                {account.balanceUpdatedAt && (
                  <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground/70">
                    {stampLabel(account.balanceUpdatedAt)}
                  </span>
                )}
                <span className="shrink-0 text-sm font-semibold tabular-nums">{brl(balance)}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Botão discreto que abre a janela de contas (renomear, excluir, incluir). */
export function ManageAccountsButton() {
  const [manage, setManage] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={(e) => { stop(e); setManage(true); }}
        aria-label="Gerenciar contas"
        className="press inline-flex items-center justify-center rounded-full border border-current/20 p-1.5 opacity-70 hover:opacity-100"
      >
        <Settings2 className="h-3.5 w-3.5" />
      </button>
      <ManageAccountsSheet open={manage} onOpenChange={setManage} />
    </>
  );
}

function ManageAccountsSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const state = useFinance();
  const isDark = useIsDark();
  const [name, setName] = useState("");
  const [digits, setDigits] = useState("");

  const add = () => {
    if (!name.trim()) return;
    state.addAccount({
      name: name.trim(),
      initialBalance: centsToNumber(digits),
      color: palette[state.accounts.length % palette.length],
      kind: "conta",
    });
    setName(""); setDigits("");
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-3xl">
        <SheetHeader>
          <SheetTitle>Contas</SheetTitle>
        </SheetHeader>
        <ul className="mt-3">
          {state.accounts.map((a) => (
            <li key={a.id} className="flex h-10 items-center gap-2.5">
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: displayColor(a.color, isDark) }} />
              <input
                defaultValue={a.name}
                onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== a.name) state.updateAccount(a.id, { name: v }); }}
                aria-label="Nome da conta"
                className="min-w-0 flex-1 bg-transparent text-sm outline-none focus:underline"
              />
              <button
                type="button"
                onClick={() => state.removeAccount(a.id)}
                aria-label={`Excluir ${a.name}`}
                className="press grid h-8 w-8 place-items-center rounded-full hover:bg-expense-soft"
              >
                <Trash2 className="h-3.5 w-3.5 text-expense" />
              </button>
            </li>
          ))}
        </ul>
        <form onSubmit={(e) => { e.preventDefault(); add(); }} className="mt-3 flex items-center gap-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nova conta" className="flex-1" />
          <Input
            inputMode="numeric"
            value={digits ? maskCents(digits) : ""}
            onChange={(e) => setDigits(onlyDigits(e.target.value))}
            placeholder="R$ 0,00"
            className="w-28 text-right tabular-nums"
          />
          <Button type="submit" size="icon" className="shrink-0 rounded-full" aria-label="Adicionar conta">
            <Plus className="h-4 w-4" />
          </Button>
        </form>
        <div className="mt-5">
          <SyncCard />
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Gráfico da projeção sempre na horizontal, em tela cheia. */
export function ChartFullscreen({ data, goal, onGoalChange, onClose }: { data: ProjectionPoint[]; goal: number; onGoalChange?: (v: number) => void; onClose: () => void }) {
  const [portrait, setPortrait] = useState(false);
  const [editingGoal, setEditingGoal] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(orientation: portrait)");
    const apply = () => setPortrait(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void>; unlock?: () => void };
    document.documentElement.requestFullscreen?.().then(() => o.lock?.("landscape")).catch(() => {});
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      mq.removeEventListener("change", apply);
      document.body.style.overflow = prev;
      try { o.unlock?.(); } catch { /* noop */ }
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, []);

  const box = portrait
    ? { width: "100dvh", height: "100dvw", transform: "translate(-50%, -50%) rotate(90deg)", left: "50%", top: "50%" }
    : { width: "100dvw", height: "100dvh", transform: "translate(-50%, -50%)", left: "50%", top: "50%" };

  return createPortal(
    <div className="fixed inset-0 z-[100] bg-background">
      <div className="absolute flex flex-col" style={{ ...box, padding: "max(16px, env(safe-area-inset-top)) max(28px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom)) max(28px, env(safe-area-inset-left))" }}>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar gráfico"
          className="press absolute right-4 top-4 z-10 grid h-9 w-9 place-items-center rounded-full bg-muted"
        >
          <X className="h-4 w-4" />
        </button>
        {onGoalChange && (
          <div className="absolute left-7 top-4 z-10">
            {editingGoal ? (
              <input
                autoFocus
                type="tel"
                inputMode="numeric"
                defaultValue={goal > 0 ? String(Math.round(goal)) : ""}
                placeholder="Meta em R$"
                onBlur={(e) => {
                  const v = Number(e.target.value.replace(/\D/g, ""));
                  onGoalChange(Number.isFinite(v) ? v : 0);
                  setEditingGoal(false);
                }}
                onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
                className="h-9 w-32 rounded-full border border-current/20 bg-transparent px-3 text-sm outline-none tabular-nums"
              />
            ) : (
              <button
                type="button"
                onClick={() => setEditingGoal(true)}
                className="press inline-flex items-center gap-1 rounded-full border border-current/20 px-2.5 py-1 text-[11px] opacity-70 hover:opacity-100"
              >
                <Pencil className="h-2.5 w-2.5" /> {goal > 0 ? "editar meta" : "definir meta"}
              </button>
            )}
          </div>
        )}
        <div className={`flex min-h-0 flex-1 ${onGoalChange ? "pt-10" : ""}`}>
          <LandscapeProjectionChart data={data} goal={goal} />
        </div>
      </div>
    </div>,
    document.body,
  );
}
