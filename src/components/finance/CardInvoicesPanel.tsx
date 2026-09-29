import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useFinance } from "@/lib/finance/store";
import { centsToNumber, maskCents, monthNames, numberToCents, onlyDigits } from "@/lib/finance/calc";
import { useBrlShort } from "@/lib/finance/money";
import { cardCategories, cardMonthOptions, cardSummary } from "@/lib/finance/cards";
import { setCardUsedTotal } from "@/components/finance/CardActionSheet";

const STAMP_KEY = "ora.usedStamps";
const readStamps = (): Record<string, string> => {
  try { return JSON.parse(localStorage.getItem(STAMP_KEY) ?? "{}"); } catch { return {}; }
};
const fmtStamp = (iso?: string) => {
  if (!iso) return null;
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} · ${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** Valor já usado de cada cartão no mês selecionado, com edição rápida. */
export function CardInvoicesPanel({
  month,
  onMonthChange,
  open,
  onToggle,
}: {
  month: string;
  onMonthChange: (key: string) => void;
  baseYear: number;
  open: boolean;
  onToggle: () => void;
  minimal?: boolean;
}) {
  const state = useFinance();
  const brlShort = useBrlShort();
  const cards = cardCategories(state);
  const [stamps, setStamps] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [digits, setDigits] = useState("");
  useEffect(() => setStamps(readStamps()), []);

  const save = (cardId: string) => {
    setCardUsedTotal(state, month, cardId, centsToNumber(digits));
    const next = { ...readStamps(), [`${cardId}|${month}`]: new Date().toISOString() };
    localStorage.setItem(STAMP_KEY, JSON.stringify(next));
    setStamps(next);
    setEditing(null);
  };

  return (
    <div className="border-t border-hero-foreground/10">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="press flex w-full items-center justify-between px-5 py-3 text-left hover:bg-hero-foreground/5"
      >
        <div className="text-xs font-medium text-hero-foreground/90">Faturas por cartão</div>
        <ChevronDown className={`h-4 w-4 text-hero-foreground/60 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="pb-4">
          <div className="flex items-center gap-2.5 px-5 pb-1 text-[9px] uppercase tracking-wider text-hero-foreground/45">
            <span className="w-[64px] pl-[18px]">Cartão</span>
            <span className="w-[52px] text-right">Previsto</span>
            <span className="flex-1" />
            <span className="w-[56px] text-right">Cabe</span>
          </div>
          <ul className="px-3">
            {cards.map((c) => {
              const s = cardSummary(state, month, c.id);
              const stamp = fmtStamp(stamps[`${c.id}|${month}`]);
              const isEditing = editing === c.id;
              const base = Math.max(s.planned, s.simulated, 1);
              const usedW = Math.min(100, (s.used / base) * 100);
              const fcW = Math.min(100 - usedW, (s.forecast / base) * 100);
              return (
                <li key={c.id} className="border-b border-hero-foreground/10 last:border-0">
                  {isEditing ? (
                    <form
                      onSubmit={(e) => { e.preventDefault(); save(c.id); }}
                      className="flex items-center gap-2.5 px-2 py-2"
                    >
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: c.color }} />
                      <span className="min-w-0 flex-1 truncate text-xs text-hero-foreground">{c.name.replace("Cartão ", "")}</span>
                      <input
                        autoFocus
                        inputMode="numeric"
                        value={digits ? maskCents(digits) : ""}
                        placeholder="R$ 0,00"
                        onChange={(e) => setDigits(onlyDigits(e.target.value))}
                        onFocus={() => { if (!openedWithTap.current) openedWithTap.current = false; }}
                        onClick={() => setDigits("")}
                        onBlur={() => save(c.id)}
                        className="w-28 rounded-lg bg-hero-foreground/10 px-2 py-1 text-right text-xs tabular-nums text-hero-foreground outline-none focus:ring-1 focus:ring-hero-foreground/40"
                      />
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => { setDigits(s.used > 0 ? numberToCents(s.used) : ""); setEditing(c.id); }}
                      className="press flex w-full items-center gap-2.5 px-2 py-2.5 text-left hover:bg-hero-foreground/5"
                      aria-label={`Atualizar valor já usado de ${c.name}`}
                    >
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: c.color }} />
                      <span className="flex w-[64px] shrink-0 flex-col">
                        <span className="truncate text-xs text-hero-foreground">{c.name.replace("Cartão ", "")}</span>
                        {stamp && <span className="text-[8px] tabular-nums text-hero-foreground/45">{stamp}</span>}
                      </span>
                      <span className="w-[52px] shrink-0 text-right text-[11px] tabular-nums text-hero-foreground/70">{brlShort(s.planned)}</span>
                      <span className="flex h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-hero-foreground/10">
                        <span className="h-full bg-hero-foreground/80" style={{ width: `${usedW}%` }} />
                        <span className="h-full bg-hero-foreground/35" style={{ width: `${fcW}%` }} />
                      </span>
                      <span className={`w-[56px] shrink-0 text-right text-xs font-semibold tabular-nums ${s.remaining < 0 ? "text-expense" : "text-hero-foreground"}`}>{brlShort(s.remaining)}</span>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

export function InvoiceMonthChips({ month, onMonthChange }: { month: string; onMonthChange: (key: string) => void }) {
  const months = cardMonthOptions();
  return (
    <div className="no-scrollbar relative flex gap-1.5 overflow-x-auto px-5 pt-4">
      {months.map((m) => (
        <button
          key={m.key}
          type="button"
          onClick={() => onMonthChange(m.key)}
          className={`press shrink-0 rounded-full px-3 py-1 text-[11px] font-medium tabular-nums transition-colors ${
            m.key === month ? "bg-black text-white" : "bg-black/40 text-white/70"
          }`}
        >
          {monthNames[m.month]}/{String(m.year).slice(2)}
        </button>
      ))}
    </div>
  );
}
