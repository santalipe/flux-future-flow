import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { AppShell } from "@/components/finance/AppShell";
import { TransactionSheet } from "@/components/finance/TransactionSheet";
import { useFinance } from "@/lib/finance/store";
import { brl, projectMonths } from "@/lib/finance/calc";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { FlaskConical, Plus, Sparkles, Trash2 } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";

export const Route = createFileRoute("/simulacoes")({
  head: () => ({
    meta: [
      { title: "Simulações · Ora" },
      { name: "description", content: "Crie cenários e veja o impacto no seu patrimônio sem alterar o plano oficial." },
      { property: "og:title", content: "Simulações · Ora" },
      { property: "og:description", content: "Crie cenários e veja o impacto no seu patrimônio sem alterar o plano oficial." },
    ],
  }),
  component: Simulacoes,
});

const paletteColors = ["#5b6cff", "#22c55e", "#f97316", "#ec4899", "#14b8a6", "#a855f7"];

function Simulacoes() {
  const state = useFinance();
  const { scenarios, toggleScenario, addScenario, removeScenario } = state;

  // Projeção com cenários vs. plano oficial
  const withScenarios = useMemo(() => projectMonths(state), [state]);
  const baseline = useMemo(
    () => projectMonths({
      accounts: state.accounts,
      categories: state.categories,
      transactions: state.transactions,
      scenarios: [],
    }),
    [state.accounts, state.categories, state.transactions],
  );

  const dec = withScenarios[withScenarios.length - 1];
  const decBase = baseline[baseline.length - 1];
  const diff = (dec?.saldoFinal ?? 0) - (decBase?.saldoFinal ?? 0);

  const chartData = useMemo(() => withScenarios.map((m, i) => ({
    name: m.label,
    Cenário: Math.round(m.saldoFinal),
    Oficial: Math.round(baseline[i]?.saldoFinal ?? 0),
  })), [withScenarios, baseline]);

  const [name, setName] = useState("");
  const [open, setOpen] = useState(false);

  const create = () => {
    if (!name.trim()) return;
    addScenario({
      name: name.trim(),
      color: paletteColors[scenarios.length % paletteColors.length],
    });
    setName("");
    setOpen(false);
  };

  return (
    <AppShell
      subtitle="Laboratório"
      title="Simulações"
      action={
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <button className="h-10 w-10 rounded-full bg-foreground text-background grid place-items-center shadow-soft">
              <Plus className="h-5 w-5" />
            </button>
          </SheetTrigger>
          <SheetContent side="bottom" className="rounded-t-3xl">
            <SheetHeader>
              <SheetTitle>Novo cenário</SheetTitle>
            </SheetHeader>
            <div className="mt-4 space-y-3">
              <Input placeholder="Ex.: Comprar carro em setembro" value={name} onChange={(e) => setName(e.target.value)} />
              <p className="text-xs text-muted-foreground">
                Depois de criar, use o + para adicionar receitas ou despesas dentro do cenário. Ative com o switch para ver o impacto.
              </p>
              <Button onClick={create} className="w-full h-12 rounded-2xl">Criar cenário</Button>
            </div>
          </SheetContent>
        </Sheet>
      }
    >
      <div className="rounded-3xl bg-hero text-hero-foreground p-6 shadow-card">
        <div className="flex items-center gap-2 text-xs uppercase tracking-wider opacity-70">
          <Sparkles className="h-3.5 w-3.5" /> Impacto em dezembro
        </div>
        <div className="mt-2 text-4xl font-semibold tracking-tight tabular-nums">
          {diff >= 0 ? "+" : ""}{brl(diff)}
        </div>
        <div className="mt-1 text-xs opacity-70">
          Oficial {brl(decBase?.saldoFinal ?? 0)} → Com cenários {brl(dec?.saldoFinal ?? 0)}
        </div>
        <div className="h-32 mt-4 -mx-2">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 5, right: 8, left: 8, bottom: 0 }}>
              <defs>
                <linearGradient id="sc" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity={0.4} />
                  <stop offset="100%" stopColor="#ffffff" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "rgba(255,255,255,0.6)" }} />
              <Tooltip contentStyle={{ borderRadius: 12, background: "#0b0b0f", border: "none", fontSize: 12 }} formatter={(v: number) => brl(v)} />
              <Area type="monotone" dataKey="Oficial" stroke="rgba(255,255,255,0.35)" strokeDasharray="4 4" fill="transparent" />
              <Area type="monotone" dataKey="Cenário" stroke="#ffffff" strokeWidth={2} fill="url(#sc)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="space-y-3">
        {scenarios.length === 0 && (
          <div className="rounded-3xl border bg-card p-8 text-center shadow-soft">
            <FlaskConical className="mx-auto h-8 w-8 text-muted-foreground" />
            <div className="mt-2 text-sm font-medium">Nenhum cenário ainda</div>
            <div className="text-xs text-muted-foreground">Toque no + para simular decisões futuras.</div>
          </div>
        )}
        {scenarios.map((s) => {
          const scTxs = state.transactions.filter((t) => t.scenarioId === s.id);
          const totalIn = scTxs.filter((t) => t.type === "receita").reduce((x, t) => x + t.amount, 0);
          const totalOut = scTxs.filter((t) => t.type === "despesa").reduce((x, t) => x + t.amount, 0);
          return (
            <div key={s.id} className={`rounded-3xl border bg-card p-5 shadow-soft transition-all ${s.enabled ? "ring-1 ring-foreground/20" : ""}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
                    <div className="text-sm font-semibold truncate">{s.name}</div>
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {scTxs.length} lançamento{scTxs.length === 1 ? "" : "s"}
                    {totalIn > 0 && <> · <span className="text-income">+{brl(totalIn)}</span></>}
                    {totalOut > 0 && <> · <span className="text-expense">−{brl(totalOut)}</span></>}
                  </div>
                </div>
                <Switch checked={s.enabled} onCheckedChange={() => toggleScenario(s.id)} />
              </div>
              <div className="mt-3 flex items-center gap-2">
                <TransactionSheet
                  scenarioId={s.id}
                  trigger={
                    <button className="flex-1 h-9 rounded-xl bg-muted text-xs font-medium hover:bg-muted/70 transition-colors">
                      + Adicionar ao cenário
                    </button>
                  }
                />
                <button
                  onClick={() => removeScenario(s.id)}
                  className="h-9 w-9 grid place-items-center rounded-xl hover:bg-expense-soft"
                  aria-label="Excluir cenário"
                >
                  <Trash2 className="h-4 w-4 text-expense" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </AppShell>
  );
}