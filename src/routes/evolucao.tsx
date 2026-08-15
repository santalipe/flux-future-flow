import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/finance/AppShell";
import { useFinance } from "@/lib/finance/store";
import { brl, brlShort, projectMonths } from "@/lib/finance/calc";

export const Route = createFileRoute("/evolucao")({
  head: () => ({
    meta: [
      { title: "Evolução do saldo · Ora" },
      {
        name: "description",
        content: "Receitas, despesas, saldo mensal e saldo acumulado mês a mês até dezembro.",
      },
      { property: "og:title", content: "Evolução do saldo · Ora" },
      {
        property: "og:description",
        content: "Receitas, despesas, saldo mensal e saldo acumulado mês a mês até dezembro.",
      },
    ],
  }),
  component: EvolucaoPage,
});

function EvolucaoPage() {
  const state = useFinance();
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
    <AppShell
      subtitle="Projeção"
      title="Evolução do saldo"
      action={
        <Link
          to="/"
          aria-label="Voltar"
          className="flex h-9 w-9 items-center justify-center rounded-full border bg-card text-muted-foreground transition-all hover:text-foreground press"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
      }
    >
      <section className="rounded-3xl bg-hero text-hero-foreground p-5 shadow-card">
        <div className="text-[10px] uppercase tracking-[0.18em] opacity-60">Saldo final planejado</div>
        <div className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{brl(final)}</div>
      </section>

      <section className="rounded-3xl border bg-card p-4 shadow-soft">
        <table className="w-full table-fixed text-[10.5px] leading-none">
          <thead className="text-[9px] uppercase text-muted-foreground">
            <tr>
              <th className="w-[14%] pb-1.5 text-left font-medium">Mês</th>
              <th className="w-[20%] pb-1.5 text-right font-medium">Rec.</th>
              <th className="w-[20%] pb-1.5 text-right font-medium">Desp.</th>
              <th className="w-[21%] pb-1.5 text-right font-medium">Saldo</th>
              <th className="w-[25%] pb-1.5 text-right font-medium">Acum.</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/40">
            {months.map((m) => (
              <tr key={m.month} className="transition-colors hover:bg-muted/25">
                <td className="py-1.5 font-medium text-muted-foreground">{m.label}</td>
                <td className="py-1.5 text-right tabular-nums text-income">{brlShort(m.receitas)}</td>
                <td className="py-1.5 text-right tabular-nums text-expense">{brlShort(m.despesas)}</td>
                <td
                  className={`py-1.5 text-right tabular-nums ${m.saldoFinal - m.saldoInicial >= 0 ? "text-income" : "text-expense"}`}
                >
                  {brlShort(m.saldoFinal - m.saldoInicial)}
                </td>
                <td className="py-1.5 text-right font-semibold tabular-nums">{brlShort(m.saldoFinal)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="text-[10px] font-semibold uppercase">
            <tr>
              <td className="border-t pt-1.5 text-muted-foreground">Tot.</td>
              <td className="border-t pt-1.5 text-right tabular-nums text-income">{brlShort(totals.receitas)}</td>
              <td className="border-t pt-1.5 text-right tabular-nums text-expense">{brlShort(totals.despesas)}</td>
              <td className="border-t pt-1.5 text-right tabular-nums">{brlShort(totals.saldo)}</td>
              <td className="border-t pt-1.5 text-right tabular-nums">{brlShort(final)}</td>
            </tr>
          </tfoot>
        </table>
      </section>
    </AppShell>
  );
}