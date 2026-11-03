import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { AppShell } from "@/components/finance/AppShell";
import { FilterDock, HomeDockRow } from "@/components/finance/FilterDock";
import { QuickAddTrigger } from "@/components/finance/QuickAddFab";
import { ScenariosPanel } from "@/components/finance/ScenariosPanel";
import { useFinance } from "@/lib/finance/store";
import { projectMonths } from "@/lib/finance/calc";
import { useBrl } from "@/lib/finance/money";

export const Route = createFileRoute("/evolucao")({
  head: () => ({
    meta: [
      { title: "Simulações · Ora" },
      {
        name: "description",
        content: "Simule cenários de receitas e despesas e veja o saldo final planejado até dezembro de 2027.",
      },
      { property: "og:title", content: "Simulações · Ora" },
      {
        property: "og:description",
        content: "Simule cenários de receitas e despesas e veja o saldo final planejado até dezembro de 2027.",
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
  const months = useMemo(() => projectMonths(state), [state]);
  const final = months[months.length - 1]?.saldoFinal ?? 0;

  return (
    <AppShell subtitle="Projeção" title="Simulações">
      <section className="rounded-3xl bg-hero text-hero-foreground p-5 shadow-card">
        <div className="text-[10px] uppercase tracking-[0.18em] opacity-60">Saldo final planejado</div>
        <div className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{brl(final)}</div>
      </section>

      <ScenariosPanel />
      <FilterDock>
        <HomeDockRow>
          <QuickAddTrigger dock />
        </HomeDockRow>
      </FilterDock>
    </AppShell>
  );
}
