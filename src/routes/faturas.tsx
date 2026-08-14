import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Pencil, Plus, Trash2, Check, X, Settings2 } from "lucide-react";
import { AppShell } from "@/components/finance/AppShell";
import { useFinance } from "@/lib/finance/store";
import { brl, currentDateParts, isoDate, monthNamesLong } from "@/lib/finance/calc";
import type { Transaction } from "@/lib/finance/types";
import type { Category } from "@/lib/finance/types";

export const Route = createFileRoute("/faturas")({
  head: () => ({ meta: [{ title: "Faturas · Ora" }] }),
  component: FaturasPage,
});

function FaturasPage() {
  const {
    categories, accounts, transactions,
    addTransaction, updateTransaction, removeTransaction,
    addCategory, updateCategory, removeCategory,
  } = useFinance();
  const cards = categories.filter((c) => c.isCard);
  const now = currentDateParts();
  const months = Array.from({ length: 12 - now.month }, (_, i) => now.month + i);
  const [activeCard, setActiveCard] = useState(cards[0]?.id ?? "");
  const [managing, setManaging] = useState(false);
  const current = cards.find((c) => c.id === activeCard) ?? cards[0];

  const monthGroups = useMemo(() => {
    if (!current) return [] as { month: number; items: Transaction[]; total: number }[];
    return months.map((m) => {
      const items = transactions
        .filter((t) => {
          if (t.categoryId !== current.id || t.type !== "despesa") return false;
          if (t.scenarioId) return false;
          const [y, mm] = t.date.split("-").map(Number);
          return y === now.year && mm - 1 === m;
        })
        .sort((a, b) => a.date.localeCompare(b.date));
      return { month: m, items, total: items.reduce((s, t) => s + t.amount, 0) };
    });
  }, [months, transactions, current, now.year]);

  const yearTotal = monthGroups.reduce((s, m) => s + m.total, 0);

  function defaultAccountId() {
    if (!current) return accounts[0]?.id ?? "";
    const key = current.name.toLowerCase().replace("cartão ", "");
    return accounts.find((a) => a.name.toLowerCase().includes(key))?.id ?? accounts[0]?.id ?? "";
  }

  function addInvoice(month: number, amount: number, description: string) {
    if (!current || amount <= 0) return;
    const accountId = defaultAccountId();
    if (!accountId) return;
    addTransaction({
      type: "despesa",
      description: description.trim() || `Fatura ${current.name.replace("Cartão ", "")}`,
      amount,
      date: isoDate(now.year, month, 10),
      categoryId: current.id,
      accountId,
    });
  }

  return (
    <AppShell title="Faturas" subtitle="Cartões · mês a mês">
      <div className="flex items-center justify-between -mb-1">
        <div className="text-xs text-muted-foreground">
          {cards.length} {cards.length === 1 ? "cartão" : "cartões"}
        </div>
        <button
          onClick={() => setManaging((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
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
            const prev = categories.find((c) => c.id === id);
            updateCategory(id, { name });
            const shortNew = name.replace("Cartão ", "");
            const shortOld = prev?.name.replace("Cartão ", "") ?? "";
            // mantém as faturas geradas automaticamente com o nome atualizado
            transactions.forEach((t) => {
              if (t.categoryId !== id) return;
              if (t.description === `Fatura ${shortOld}` || t.description === prev?.name) {
                updateTransaction(t.id, { description: `Fatura ${shortNew}` });
              }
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

      {cards.length === 0 && (
        <div className="rounded-3xl border bg-card p-6 text-sm text-muted-foreground">
          Nenhum cartão cadastrado. Toque em “gerenciar cartões” para adicionar.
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
                    active ? "bg-foreground text-background border-foreground" : "bg-card text-foreground"
                  }`}
                >
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} />
                  {c.name.replace("Cartão ", "")}
                </button>
              );
            })}
          </div>

          <section className="rounded-3xl bg-foreground text-background p-6 shadow-card">
            <div className="text-xs uppercase tracking-wider opacity-70">Total do ano</div>
            <div className="mt-1 text-3xl font-semibold tabular-nums">{brl(yearTotal)}</div>
            <div className="mt-1 text-xs opacity-70">{current?.name} · {months.length} meses restantes</div>
          </section>

          <div className="space-y-3">
            {monthGroups.map(({ month, items, total }) => (
              <MonthBlock
                key={month}
                label={monthNamesLong[month]}
                total={total}
                items={items}
                onAdd={(amount, desc) => addInvoice(month, amount, desc)}
                onEdit={(id, amount, desc) => updateTransaction(id, { amount, description: desc })}
                onDelete={(id) => removeTransaction(id)}
              />
            ))}
          </div>

          <p className="text-xs text-muted-foreground px-1">
            Cada lançamento vira uma despesa no mês correspondente e afeta a projeção do saldo.
          </p>
        </>
      )}
    </AppShell>
  );
}

function MonthBlock({
  label, total, items, onAdd, onEdit, onDelete,
}: {
  label: string;
  total: number;
  items: Transaction[];
  onAdd: (amount: number, desc: string) => void;
  onEdit: (id: string, amount: number, desc: string) => void;
  onDelete: (id: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [newAmount, setNewAmount] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState("");
  const [editDesc, setEditDesc] = useState("");

  function commitAdd() {
    const v = Number(newAmount.replace(",", "."));
    if (!Number.isNaN(v) && v > 0) onAdd(v, newDesc);
    setNewAmount(""); setNewDesc(""); setAdding(false);
  }
  function startEdit(t: Transaction) {
    setEditingId(t.id); setEditAmount(String(t.amount)); setEditDesc(t.description);
  }
  function commitEdit() {
    if (!editingId) return;
    const v = Number(editAmount.replace(",", "."));
    if (!Number.isNaN(v) && v > 0) onEdit(editingId, v, editDesc);
    setEditingId(null);
  }

  return (
    <section className="rounded-3xl border bg-card shadow-soft overflow-hidden">
      <header className="flex items-center justify-between px-4 py-3 bg-muted/40">
        <div className="text-sm font-semibold capitalize">{label}</div>
        <div className="text-sm font-semibold tabular-nums text-expense">{brl(total)}</div>
      </header>

      {items.length === 0 && !adding && (
        <div className="px-4 py-3 text-xs text-muted-foreground">Nenhuma fatura neste mês.</div>
      )}

      {items.length > 0 && (
        <ul className="divide-y">
          {items.map((t) =>
            editingId === t.id ? (
              <li key={t.id} className="flex items-center gap-2 px-3 py-2">
                <input
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  placeholder="Descrição"
                  className="flex-1 min-w-0 rounded-lg border bg-background px-2 py-1.5 text-sm focus:outline-none"
                />
                <input
                  inputMode="decimal"
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value.replace(",", "."))}
                  placeholder="0"
                  className="w-24 rounded-lg border bg-background px-2 py-1.5 text-right text-sm font-semibold tabular-nums focus:outline-none"
                />
                <button onClick={commitEdit} className="h-8 w-8 grid place-items-center rounded-full hover:bg-muted" aria-label="Salvar">
                  <Check className="h-4 w-4 text-income" />
                </button>
                <button onClick={() => setEditingId(null)} className="h-8 w-8 grid place-items-center rounded-full hover:bg-muted" aria-label="Cancelar">
                  <X className="h-4 w-4 text-muted-foreground" />
                </button>
              </li>
            ) : (
              <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium truncate">{t.description}</div>
                </div>
                <div className="text-sm font-semibold tabular-nums text-expense">−{brl(t.amount)}</div>
                <div className="flex items-center gap-1">
                  <button onClick={() => startEdit(t)} className="h-8 w-8 grid place-items-center rounded-full hover:bg-muted" aria-label="Editar">
                    <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                  </button>
                  <button onClick={() => onDelete(t.id)} className="h-8 w-8 grid place-items-center rounded-full hover:bg-expense-soft" aria-label="Excluir">
                    <Trash2 className="h-3.5 w-3.5 text-expense" />
                  </button>
                </div>
              </li>
            ),
          )}
        </ul>
      )}

      {adding ? (
        <div className="flex items-center gap-2 px-3 py-2 border-t">
          <input
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Descrição (opcional)"
            className="flex-1 min-w-0 rounded-lg border bg-background px-2 py-1.5 text-sm focus:outline-none"
          />
          <input
            autoFocus
            inputMode="decimal"
            value={newAmount}
            onChange={(e) => setNewAmount(e.target.value.replace(",", "."))}
            placeholder="0"
            className="w-24 rounded-lg border bg-background px-2 py-1.5 text-right text-sm font-semibold tabular-nums focus:outline-none"
          />
          <button onClick={commitAdd} className="h-8 w-8 grid place-items-center rounded-full hover:bg-muted" aria-label="Adicionar">
            <Check className="h-4 w-4 text-income" />
          </button>
          <button
            onClick={() => { setAdding(false); setNewAmount(""); setNewDesc(""); }}
            className="h-8 w-8 grid place-items-center rounded-full hover:bg-muted"
            aria-label="Cancelar"
          >
            <X className="h-4 w-4 text-muted-foreground" />
          </button>
        </div>
      ) : (
        <button
          onClick={() => setAdding(true)}
          className="w-full flex items-center justify-center gap-1 px-4 py-3 text-xs font-medium text-muted-foreground hover:text-foreground border-t"
        >
          <Plus className="h-3.5 w-3.5" /> adicionar fatura
        </button>
      )}
    </section>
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