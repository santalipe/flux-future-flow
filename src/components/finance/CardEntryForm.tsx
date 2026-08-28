import { useState } from "react";
import { Plus } from "lucide-react";
import {
  centsToNumber, maskCents, monthNamesLong, onlyDigits,
} from "@/lib/finance/calc";
import { useBrl } from "@/lib/finance/money";
import { addMonthsKey } from "@/lib/finance/cards";
import type { CardEntry } from "@/lib/finance/types";

export type NewCardEntry = Omit<CardEntry, "id">;

type Mode = "unico" | "parcelado" | "mensal";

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
  const brl = useBrl();
  const [description, setDescription] = useState("");
  const [digits, setDigits] = useState("");
  const [status, setStatus] = useState<CardEntry["status"]>(defaultStatus);
  const [cardId, setCardId] = useState(defaultCardId);
  const [mode, setMode] = useState<Mode>("unico");
  const [count, setCount] = useState(2);


  const effectiveCard = cards.some((c) => c.id === cardId) ? cardId : defaultCardId;
  const amount = centsToNumber(digits);
  const times = mode === "unico" ? 1 : Math.max(2, Math.min(48, count));
  const perMonth = mode === "parcelado" ? Math.round((amount / times) * 100) / 100 : amount;

  const submit = () => {
    const base = description.trim() || (status === "usado" ? "Gasto" : "Previsto");
    const entries: NewCardEntry[] = Array.from({ length: times }, (_, i) => ({
      cardId: effectiveCard,
      month: addMonthsKey(month, i),
      description: mode === "parcelado" ? `${base} ${i + 1}/${times}` : base,
      amount: perMonth,
      // parcelas/repetições futuras entram como previsto
      status: i === 0 ? status : "previsto",
    }));
    onAdd(entries);
    setDescription("");
    setDigits("");
    setMode("unico");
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
                onClick={() => setCount((c) => Math.max(2, c - 1))}
                className="press h-7 w-7 rounded-full border bg-background text-sm"
              >
                −
              </button>
              <input
                inputMode="numeric"
                value={String(times)}
                onChange={(e) => setCount(Math.max(2, Math.min(48, Number(onlyDigits(e.target.value)) || 2)))}
                className="w-12 rounded-lg border bg-background py-1 text-center text-sm tabular-nums outline-none"
              />
              <button
                onClick={() => setCount((c) => Math.min(48, c + 1))}
                className="press h-7 w-7 rounded-full border bg-background text-sm"
              >
                +
              </button>
            </div>
          </div>
          <div className="text-[11px] text-muted-foreground">
            {times}× de {brl(perMonth)} · {monthNamesLong[Number(month.slice(5, 7)) - 1]?.toLowerCase()} a{" "}
            {monthNamesLong[Number(addMonthsKey(month, times - 1).slice(5, 7)) - 1]?.toLowerCase()}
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
