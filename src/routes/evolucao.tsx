import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { AppShell } from "@/components/finance/AppShell";
import { FilterDock, HomeDockRow } from "@/components/finance/FilterDock";
import { QuickAddTrigger } from "@/components/finance/QuickAddFab";
import { Button } from "@/components/ui/button";
import { List, SlidersHorizontal } from "lucide-react";
import { ScenariosPanel } from "@/components/finance/ScenariosPanel";
import { useFinance } from "@/lib/finance/store";
import { projectMonths } from "@/lib/finance/calc";
import { useBrl, useBrlShort } from "@/lib/finance/money";

export const Route = createFileRoute("/evolucao")({
  head: () => ({
    meta: [
      { title: "Evolução do saldo · Ora" },
      {
        name: "description",
        content: "Receitas, despesas, saldo mensal e saldo acumulado mês a mês até dezembro de 2027.",
      },
      { property: "og:title", content: "Evolução do saldo · Ora" },
      {
        property: "og:description",
        content: "Receitas, despesas, saldo mensal e saldo acumulado mês a mês até dezembro de 2027.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: EvolucaoPage,
});

function EvolucaoPage() {
  const state = useFinance();
  const brl = useBrl();
  const brlShort = useBrlShort();
  const months = useMemo(() => projectMonths(state), [state]);
  const totals = useMemo(
    () =>
      months.reduce(
        (acc, m) => ({
          receitas: acc.receitas + m.receitas,
          despesas: acc.despesas + m.despesas,
          saldo: acc.saldo + (m.saldoFinal - m.saldoInicial),
        }),
        { receitas: 0, despesas: 0, saldo: 0 },
      ),
    [months],
  );
  const final = months[months.length - 1]?.saldoFinal ?? 0;

  return (
    <AppShell subtitle="Projeção" title="Evolução do saldo">
      <section className="rounded-3xl bg-hero text-hero-foreground p-5 shadow-card">
        <div className="text-[10px] uppercase tracking-[0.18em] opacity-60">Saldo final planejado</div>
        <div className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{brl(final)}</div>
      </section>

      <section id="evolucao-projecao" className="scroll-mt-6 rounded-3xl border bg-card p-5 shadow-soft overflow-hidden">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Lançamentos Futuros Planejados
          <br />
          Não Concluídos
        </h2>
        <table className="w-full table-fixed text-[11px] leading-tight">
          <thead className="text-[10px] uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="w-[15%] pb-2.5 pt-0.5 text-left font-semibold">Mês</th>
              <th className="w-[20%] pb-2.5 pt-0.5 text-right font-semibold">Rec.</th>
              <th className="w-[20%] pb-2.5 pt-0.5 text-right font-semibold">Desp.</th>
              <th className="w-[22%] pb-2.5 pt-0.5 text-right font-semibold">Saldo</th>
              <th className="w-[23%] pb-2.5 pt-0.5 text-right font-semibold">Acum.</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {months.map((m) => {
              const monthly = m.saldoFinal - m.saldoInicial;
              return (
                <tr key={m.rel} className="transition-colors hover:bg-muted/30">
                  <td className="py-2.5 font-medium text-muted-foreground">{m.label}</td>
                  <td className="py-2.5 text-right tabular-nums text-income">{brlShort(m.receitas)}</td>
                  <td className="py-2.5 text-right tabular-nums text-expense">{brlShort(m.despesas)}</td>
                  <td className={`py-2.5 text-right tabular-nums ${monthly >= 0 ? "text-income" : "text-expense"}`}>
                    {brlShort(monthly)}
                  </td>
                  <td className="py-2.5 text-right font-semibold tabular-nums">{brlShort(m.saldoFinal)}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="text-[10px] font-bold uppercase tracking-wide">
            <tr>
              <td className="border-t border-border/70 pt-2.5 text-muted-foreground">Total</td>
              <td className="border-t border-border/70 pt-2.5 text-right tabular-nums text-income">{brlShort(totals.receitas)}</td>
              <td className="border-t border-border/70 pt-2.5 text-right tabular-nums text-expense">{brlShort(totals.despesas)}</td>
              <td className="border-t border-border/70 pt-2.5 text-right tabular-nums">{brlShort(totals.saldo)}</td>
              <td className="border-t border-border/70 pt-2.5 text-right tabular-nums">{brlShort(final)}</td>
            </tr>
          </tfoot>
        </table>
      </section>

      <div id="evolucao-cenarios" className="scroll-mt-6"><ScenariosPanel /></div>
      <FilterDock>
        <HomeDockRow>
          <QuickAddTrigger dock />
          <Button variant="outline" className="press h-10 shrink-0 rounded-full px-4 text-xs" onClick={() => document.getElementById("evolucao-projecao")?.scrollIntoView({ behavior: "smooth" })}>
            <List className="h-4 w-4" /> Projeção
          </Button>
          <Button variant="outline" className="press h-10 shrink-0 rounded-full px-4 text-xs" onClick={() => document.getElementById("evolucao-cenarios")?.scrollIntoView({ behavior: "smooth" })}>
            <SlidersHorizontal className="h-4 w-4" /> Cenários
          </Button>
        </HomeDockRow>
      </FilterDock>
    </AppShell>
  );
}