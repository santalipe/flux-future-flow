import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Pencil, Plus, Trash2, Check, X, Settings2 } from "lucide-react";
import { AppShell } from "@/components/finance/AppShell";
import { useFinance } from "@/lib/finance/store";
import {
  centsToNumber, currentDateParts, dayOfISO, daysInMonth, isoDate, maskCents, monthNamesLong,
  monthOfISO, numberToCents, onlyDigits, yearOfISO,
} from "@/lib/finance/calc";
import { useBrl } from "@/lib/finance/money";
import type { Category, Transaction } from "@/lib/finance/types";

export const Route = createFileRoute("/faturas")({
  head: () => ({
    meta: [
      { title: "Faturas · Ora" },
      { name: "description", content: "Lance a fatura de cada cartão mês a mês e veja o impacto na projeção." },
      { property: "og:title", content: "Faturas · Ora" },
      { property: "og:description", content: "Lance a fatura de cada cartão mês a mês e veja o impacto na projeção." },
    ],
  }),
  component: FaturasPage,
});

function FaturasPage() {
  const brl = useBrl();
  const {
    categories, accounts, transactions,
    addTransaction, updateTransaction, updateTransactionsByCategory, removeTransactions,
    addCategory, updateCategory, removeCategory,
  } = useFinance();
  const cards = useMemo(() => categories.filter((c) => c.isCard), [categories]);
  const { year, month: firstMonth } = useMemo(() => currentDateParts(), []);
  const months = useMemo(
    () => Array.from({ length: 12 - firstMonth }, (_, i) => firstMonth + i),
    [firstMonth],
  );
  const [activeCard, setActiveCard] = useState(cards[0]?.id ?? "");
  const [managing, setManaging] = useState(false);
  const current = cards.find((c) => c.id === activeCard) ?? cards[0];

  const monthGroups = useMemo(() => {
    if (!current) return [] as { month: number; items: Transaction[]; total: number }[];
    return months.map((m) => {
      const items = transactions
        .filter((t) =>
          t.categoryId === current.id
          && t.type === "despesa"
          && !t.scenarioId
          && yearOfISO(t.date) === year
          && monthOfISO(t.date) === m,
        )
        .sort((a, b) => a.date.localeCompare(b.date));
      return { month: m, items, total: items.reduce((s, t) => s + t.amount, 0) };
    });
  }, [months, transactions, current, year]);

  const yearTotal = monthGroups.reduce((s, m) => s + m.total, 0);

  function defaultAccountId() {
    if (!current) return accounts[0]?.id ?? "";
    const key = current.name.toLowerCase().replace("cartão ", "");
    return accounts.find((a) => a.name.toLowerCase().includes(key))?.id ?? accounts[0]?.id ?? "";
  }

  function addInvoice(month: number, amount: number, day = 1) {
    if (!current || amount <= 0) return;
    const accountId = defaultAccountId();
    if (!accountId) return;
    addTransaction({
      type: "despesa",
      description: `Fatura ${current.name.replace("Cartão ", "")}`,
      amount,
      date: isoDate(year, month, Math.min(day, daysInMonth(year, month))),
      categoryId: current.id,
      accountId,
    });
  }

  return (
    <AppShell title="Faturas" subtitle="Cartões · mês a mês">
      <div className="text-xs text-muted-foreground mb-2">
        {cards.length} {cards.length === 1 ? "cartão" : "cartões"}
      </div>

      {cards.length === 0 && (
        <div className="rounded-3xl border bg-card p-6 text-sm text-muted-foreground">
          Nenhum cartão cadastrado. Use “gerenciar cartões” no fim da página para adicionar.
        </div>
      )}

      {cards.length > 0 && (
        <>
          <div className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-1">
            {cards.map((c) => {
              const active = c.id === current?.id;
              return (
                <button
                  key={c.id}
                  onClick={() => setActiveCard(c.id)}
                  className={`shrink-0 flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
                    active ? "border-transparent" : "bg-card text-foreground"
                  }`}
                  style={active ? { background: c.color, color: "#fff" } : undefined}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ background: active ? "rgba(255,255,255,.85)" : c.color }}
                  />
                  {c.name.replace("Cartão ", "")}
                </button>
              );
            })}
          </div>

          <section
            className="rounded-3xl p-6 shadow-card"
            style={{ background: current?.color, color: "#fff" }}
          >
            <div className="text-xs uppercase tracking-wider opacity-70">Total do ano</div>
            <div className="mt-1 text-3xl font-semibold tabular-nums">{brl(yearTotal)}</div>
            <div className="mt-1 text-xs opacity-70">{current?.name} · {months.length} meses restantes</div>
          </section>

          <MonthsTable
            year={year}
            groups={monthGroups}
            onSet={(month, amount, id, day) => {
              if (id) updateTransaction(id, { amount, date: isoDate(year, month, Math.min(day, daysInMonth(year, month))) });
              else addInvoice(month, amount, day);
            }}
            onSetDay={(month, day, ids) => {
              const date = isoDate(year, month, Math.min(day, daysInMonth(year, month)));
              ids.forEach((id) => updateTransaction(id, { date }));
            }}
            onClear={removeTransactions}
          />

          <p className="text-xs text-muted-foreground px-1">
            Cada lançamento vira uma despesa no mês correspondente e afeta a projeção do saldo.
          </p>
        </>
      )}

      <div className="pt-2">
        <button
          onClick={() => setManaging((v) => !v)}
          className={`press inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
            managing ? "bg-foreground text-background border-foreground" : "bg-card text-foreground"
          }`}
        >
          <Settings2 className="h-3.5 w-3.5" />
          {managing ? "concluir" : "gerenciar cartões"}
        </button>
      </div>

      {managing && (
        <ManageCards
          cards={cards}
          onRename={(id, name) => {
            updateCategory(id, { name });
            // todas as faturas do cartão passam a usar o novo nome
            updateTransactionsByCategory(id, {
              description: `Fatura ${name.replace("Cartão ", "")}`,
            });
          }}
          onChangeColor={(id, color) => updateCategory(id, { color })}
          onDelete={(id) => {
            removeCategory(id);
            if (activeCard === id) {
              const rest = cards.filter((c) => c.id !== id);
              setActiveCard(rest[0]?.id ?? "");
            }
          }}
          onCreate={(name) => {
            const color = `#${Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0")}`;
            addCategory({ name, kind: "despesa", color, isCard: true });
          }}
        />
      )}
    </AppShell>
  );
}

function MonthsTable({
  year, groups, onSet, onSetDay, onClear,
}: {
  year: number;
  groups: { month: number; items: Transaction[]; total: number }[];
  onSet: (month: number, amount: number, id: string | undefined, day: number) => void;
  onSetDay: (month: number, day: number, ids: string[]) => void;
  onClear: (ids: string[]) => void;
}) {
  const brl = useBrl();
  const total = groups.reduce((s, g) => s + g.total, 0);
  return (
    <section className="rounded-2xl border bg-card shadow-soft overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
            <th className="text-left font-medium px-4 py-2.5">Mês</th>
            <th className="text-center font-medium px-2 py-2.5">Dia</th>
            <th className="text-right font-medium px-4 py-2.5">Fatura</th>
            <th className="w-10" />
          </tr>
        </thead>
        <tbody className="divide-y">
          {groups.map((g) => (
            <MonthRow key={g.month} year={year} group={g} onSet={onSet} onSetDay={onSetDay} onClear={onClear} />
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t bg-muted/30 font-semibold">
            <td className="px-4 py-3">Total</td>
            <td />
            <td className="px-4 py-3 text-right tabular-nums text-expense">{brl(total)}</td>
            <td />
          </tr>
        </tfoot>
      </table>
    </section>
  );
}

function MonthRow({
  year, group, onSet, onSetDay, onClear,
}: {
  year: number;
  group: { month: number; items: Transaction[]; total: number };
  onSet: (month: number, amount: number, id: string | undefined, day: number) => void;
  onSetDay: (month: number, day: number, ids: string[]) => void;
  onClear: (ids: string[]) => void;
}) {
  const brl = useBrl();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const maxDay = daysInMonth(year, group.month);
  const day = group.items[0] ? dayOfISO(group.items[0].date) : 1;

  function start() {
    setValue(group.total ? numberToCents(group.total) : "");
    setEditing(true);
  }
  function commit() {
    const v = centsToNumber(value);
    if (v > 0) {
      onSet(group.month, v, group.items[0]?.id, day);
      if (group.items.length > 1) onClear(group.items.slice(1).map((t) => t.id));
    } else if (group.items.length) {
      onClear(group.items.map((t) => t.id));
    }
    setEditing(false);
  }

  return (
    <tr className="hover:bg-muted/20">
      <td className="px-4 py-3 capitalize">{monthNamesLong[group.month]}</td>
      <td className="px-1 py-2 text-center">
        <select
          value={day}
          disabled={group.items.length === 0}
          onChange={(e) => onSetDay(group.month, Number(e.target.value), group.items.map((t) => t.id))}
          aria-label="Dia do vencimento"
          className="rounded-lg border bg-background px-1.5 py-1 text-sm tabular-nums disabled:opacity-40"
        >
          {Array.from({ length: maxDay }, (_, i) => i + 1).map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
      </td>
      <td className="px-4 py-2 text-right">
        {editing ? (
          <input
            autoFocus
            inputMode="numeric"
            value={value ? `R$ ${maskCents(value)}` : ""}
            onChange={(e) => setValue(onlyDigits(e.target.value))}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit();
              if (e.key === "Escape") setEditing(false);
            }}
            placeholder="R$ 0,00"
            className="w-32 rounded-lg border bg-background px-2 py-1.5 text-right text-sm font-semibold tabular-nums focus:outline-none"
          />
        ) : (
          <button
            onClick={start}
            className={`tabular-nums font-semibold ${group.total ? "text-expense" : "text-muted-foreground font-normal"}`}
          >
            {group.total ? brl(group.total) : "—"}
          </button>
        )}
      </td>
      <td className="pr-3 py-2 text-right">
        {group.total > 0 && !editing && (
          <button
            onClick={() => onClear(group.items.map((t) => t.id))}
            className="h-8 w-8 grid place-items-center rounded-full hover:bg-expense-soft"
            aria-label="Excluir"
          >
            <Trash2 className="h-3.5 w-3.5 text-expense" />
          </button>
        )}
      </td>
    </tr>
  );
}


function ManageCards({
  cards, onRename, onChangeColor, onDelete, onCreate,
}: {
  cards: Category[];
  onRename: (id: string, name: string) => void;
  onChangeColor: (id: string, color: string) => void;
  onDelete: (id: string) => void;
  onCreate: (name: string) => void;
}) {
  const [newName, setNewName] = useState("");
  return (
    <section className="rounded-3xl border bg-card shadow-soft overflow-hidden">
      <header className="px-4 py-3 bg-muted/40 text-sm font-semibold">Cartões</header>
      <ul className="divide-y">
        {cards.map((c) => (
          <CardRow key={c.id} card={c} onRename={onRename} onChangeColor={onChangeColor} onDelete={onDelete} />
        ))}
        {cards.length === 0 && (
          <li className="px-4 py-3 text-xs text-muted-foreground">Nenhum cartão ainda.</li>
        )}
      </ul>
      <div className="flex items-center gap-2 px-3 py-2 border-t">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Novo cartão (ex.: Cartão XP)"
          className="flex-1 min-w-0 rounded-lg border bg-background px-2 py-1.5 text-sm focus:outline-none"
        />
        <button
          onClick={() => {
            const n = newName.trim();
            if (!n) return;
            onCreate(n);
            setNewName("");
          }}
          className="inline-flex items-center gap-1 rounded-full bg-foreground text-background px-3 py-1.5 text-xs font-medium"
        >
          <Plus className="h-3.5 w-3.5" /> adicionar
        </button>
      </div>
    </section>
  );
}

function CardRow({
  card, onRename, onChangeColor, onDelete,
}: {
  card: Category;
  onRename: (id: string, name: string) => void;
  onChangeColor: (id: string, color: string) => void;
  onDelete: (id: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(card.name);

  function commit() {
    const n = name.trim();
    if (n && n !== card.name) onRename(card.id, n);
    setEditing(false);
  }

  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <label
        className="relative h-6 w-6 rounded-full shrink-0 cursor-pointer ring-1 ring-black/10"
        style={{ background: card.color }}
        aria-label="Cor do cartão"
      >
        <input
          type="color"
          value={card.color}
          onChange={(e) => onChangeColor(card.id, e.target.value)}
          className="sr-only"
        />
      </label>
      {editing ? (
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && commit()}
          className="flex-1 min-w-0 rounded-lg border bg-background px-2 py-1.5 text-sm focus:outline-none"
        />
      ) : (
        <div className="flex-1 min-w-0 text-sm font-medium truncate">{card.name}</div>
      )}
      {editing ? (
        <>
          <button onClick={commit} className="h-8 w-8 grid place-items-center rounded-full hover:bg-muted" aria-label="Salvar">
            <Check className="h-4 w-4 text-income" />
          </button>
          <button
            onClick={() => { setName(card.name); setEditing(false); }}
            className="h-8 w-8 grid place-items-center rounded-full hover:bg-muted" aria-label="Cancelar"
          >
            <X className="h-4 w-4 text-muted-foreground" />
          </button>
        </>
      ) : (
        <>
          <button onClick={() => setEditing(true)} className="h-8 w-8 grid place-items-center rounded-full hover:bg-muted" aria-label="Renomear">
            <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
          </button>
          <button
            onClick={() => {
              if (confirm(`Excluir "${card.name}"? Todas as faturas lançadas serão removidas.`)) {
                onDelete(card.id);
              }
            }}
            className="h-8 w-8 grid place-items-center rounded-full hover:bg-expense-soft" aria-label="Excluir"
          >
            <Trash2 className="h-3.5 w-3.5 text-expense" />
          </button>
        </>
      )}
    </li>
  );
}