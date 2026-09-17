import { useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import {
  centsToNumber, maskCents, monthNamesLong, onlyDigits,
} from "@/lib/finance/calc";
import { useBrl } from "@/lib/finance/money";
import { addMonthsKey, cardMonthOptions } from "@/lib/finance/cards";
import { useFinance } from "@/lib/finance/store";
import type { CardEntry } from "@/lib/finance/types";

export type NewCardEntry = Omit<CardEntry, "id">;

type Mode = "unico" | "parcelado" | "mensal";

const groupId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `card-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function CardEntryForm({
  cards, defaultCardId, month, onAdd, onDone, defaultStatus = "usado",
}: {
  cards: { id: string; name: string }[];
  defaultCardId: string;
  month: string;
  onAdd: (entries: NewCardEntry[]) => void;
  onDone?: () => void;
  defaultStatus?: CardEntry["status"];
}) {
  const { categories } = useFinance();
  const brl = useBrl();
  const [description, setDescription] = useState("");
  const [digits, setDigits] = useState("");
  const [status, setStatus] = useState<CardEntry["status"]>(defaultStatus);
  const [cardId, setCardId] = useState(defaultCardId);
  const [selectedMonth, setSelectedMonth] = useState(month);
  const [categoryId, setCategoryId] = useState("");
  const [mode, setMode] = useState<Mode>("unico");
  const [count, setCount] = useState(2);

  useEffect(() => setSelectedMonth(month), [month]);
  useEffect(() => setCardId(defaultCardId), [defaultCardId]);

  const monthOptions = useMemo(() => cardMonthOptions(), []);
  const itemCategories = useMemo(
    () => categories.filter((c) => !c.isCard && (c.kind === "despesa" || c.kind === "both")),
    [categories],
  );


  const effectiveCard = cards.some((c) => c.id === cardId) ? cardId : defaultCardId;
  const amount = centsToNumber(digits);
  const selectedIndex = Math.max(0, monthOptions.findIndex((m) => m.key === selectedMonth));
  const maxCount = Math.max(1, monthOptions.length - selectedIndex);
  const times = mode === "unico" ? 1 : Math.max(1, Math.min(maxCount, count));
  const perMonth = mode === "parcelado" ? Math.round((amount / times) * 100) / 100 : amount;

  const submit = () => {
    const base = description.trim() || (status === "usado" ? "Gasto" : "Previsto");
    const series = times > 1 ? groupId() : undefined;
    const entries: NewCardEntry[] = Array.from({ length: times }, (_, i) => ({
      cardId: effectiveCard,
      month: addMonthsKey(selectedMonth, i),
      description: mode === "parcelado" ? `${base} ${i + 1}/${times}` : base,
      amount: perMonth,
      categoryId: categoryId || undefined,
      // parcelas/repetições futuras entram como previsto
      status: i === 0 ? status : "previsto",
      groupId: series,
    }));
    onAdd(entries);
    setDescription("");
    setDigits("");
    setMode("unico");
    setCategoryId("");
    onDone?.();
  };

  return (
    <div className="space-y-3">
      <input
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="Ex.: mercado, farmácia, assinatura"
        className="w-full rounded-2xl border bg-background px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
      />
      <div className="flex gap-2">
        <input
          inputMode="numeric"
          value={digits ? maskCents(digits) : ""}
          onFocus={() => setDigits("")}
          onChange={(e) => setDigits(onlyDigits(e.target.value))}
          placeholder="R$ 0,00"
          className="flex-1 min-w-0 rounded-2xl border bg-background px-4 py-2.5 text-sm tabular-nums outline-none focus:ring-2 focus:ring-ring"
        />
        <select
          value={effectiveCard}
          onChange={(e) => setCardId(e.target.value)}
          className="rounded-2xl border bg-background px-3 py-2.5 text-sm outline-none"
        >
          {cards.map((c) => (
            <option key={c.id} value={c.id}>{c.name.replace("Cartão ", "")}</option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <select
          value={selectedMonth}
          onChange={(e) => setSelectedMonth(e.target.value)}
          className="min-w-0 rounded-2xl border bg-background px-3 py-2.5 text-sm capitalize outline-none"
          aria-label="Fatura"
        >
          {monthOptions.map((m) => (
            <option key={m.key} value={m.key} className="capitalize">
              {monthNamesLong[m.month]?.toLowerCase()} {m.year}
            </option>
          ))}
        </select>
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className="min-w-0 rounded-2xl border bg-background px-3 py-2.5 text-sm outline-none"
          aria-label="Categoria"
        >
          <option value="">Sem categoria</option>
          {itemCategories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>

      <div className="flex gap-2">
        {(["usado", "previsto"] as const).map((s) => (
          <button
            key={s}
            onClick={() => setStatus(s)}
            className={`press flex-1 rounded-full border px-3 py-2 text-xs font-medium transition-colors ${
              status === s ? "bg-foreground text-background border-transparent" : "bg-muted/40 text-muted-foreground"
            }`}
          >
            {s === "usado" ? "já gastei" : "ainda vou gastar"}
          </button>
        ))}
      </div>

      <div className="flex gap-2">
        {([["unico", "único"], ["parcelado", "parcelar"], ["mensal", "repetir mensal"]] as const).map(
          ([value, label]) => (
            <button
              key={value}
              onClick={() => setMode(value)}
              className={`press flex-1 rounded-full border px-2 py-2 text-[11px] font-medium transition-colors ${
                mode === value ? "bg-foreground text-background border-transparent" : "bg-muted/40 text-muted-foreground"
              }`}
            >
              {label}
            </button>
          ),
        )}
      </div>

      {mode !== "unico" && (
        <div className="rounded-2xl bg-muted/40 p-3 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">
              {mode === "parcelado" ? "Número de parcelas" : "Repetir por (meses)"}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCount((c) => Math.max(1, c - 1))}
                className="press h-7 w-7 rounded-full border bg-background text-sm"
              >
                −
              </button>
              <input
                inputMode="numeric"
                value={String(times)}
                onChange={(e) => setCount(Math.max(1, Math.min(maxCount, Number(onlyDigits(e.target.value)) || 1)))}
                className="w-12 rounded-lg border bg-background py-1 text-center text-sm tabular-nums outline-none"
              />
              <button
                onClick={() => setCount((c) => Math.min(maxCount, c + 1))}
                className="press h-7 w-7 rounded-full border bg-background text-sm"
              >
                +
              </button>
            </div>
          </div>
          <div className="text-[11px] text-muted-foreground">
            {times}× de {brl(perMonth)} · {monthNamesLong[Number(selectedMonth.slice(5, 7)) - 1]?.toLowerCase()} a{" "}
            {monthNamesLong[Number(addMonthsKey(selectedMonth, times - 1).slice(5, 7)) - 1]?.toLowerCase()}
          </div>
        </div>
      )}

      <button
        disabled={amount <= 0}
        onClick={submit}
        className="press flex w-full items-center justify-center gap-1.5 rounded-full bg-foreground px-4 py-2.5 text-sm font-medium text-background disabled:opacity-40"
      >
        <Plus className="h-4 w-4" /> adicionar
      </button>
    </div>
  );
}
