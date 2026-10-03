import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useFinance } from "@/lib/finance/store";
import { brl, centsToNumber, maskCents, monthNames, numberToCents, onlyDigits } from "@/lib/finance/calc";
import { useBrl, useBrlShort } from "@/lib/finance/money";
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

const hexToRgb = (hex: string): [number, number, number] => {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((ch) => ch + ch).join("") : h;
  const n = parseInt(full.slice(0, 6) || "000000", 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** No modo noturno, cores muito escuras (ex.: cartão preto) somem no fundo: clareia-as. */
const displayColor = (hex: string, dark: boolean) => {
  if (!dark) return hex;
  const [r, g, b] = hexToRgb(hex);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  if (lum >= 80) return hex;
  const t = Math.max(0, Math.min(1, (110 - lum) / 110)) * 0.65;
  const mix = (v: number) => Math.round(v + (255 - v) * t);
  return `#${[mix(r), mix(g), mix(b)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
};

/** Detecta o tema escuro (classe .dark no <html>) mesmo quando ele muda sozinho. */
function useIsDark() {
  const [isDark, setIsDark] = useState(false);
  useEffect(() => {
    const el = document.documentElement;
    const sync = () => setIsDark(el.classList.contains("dark"));
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(el, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);
  return isDark;
}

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
  const brl = useBrl();
  const brlShort = useBrlShort();
  const isDark = useIsDark();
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

  /** Parte de baixo do card tintada com a cor do último cartão da lista. */
  const lastCard = cards[cards.length - 1];
  const bottomTint = lastCard ? displayColor(lastCard.color, isDark) : null;

  return (
    <div className="border-t border-hero-foreground/10">

      {/* Cabeçalho: chips de mês no lugar do título + seta de expandir */}
      <div className="flex items-center gap-1 pr-3 pl-3">
        <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-2.5">
          {cardMonthOptions().map((m) => {
            const active = m.key === month;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => {
                  onMonthChange(m.key);
                }}
                className={`press shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-medium tabular-nums transition-all ${
                  active
                    ? "border-transparent bg-foreground text-background"
                    : "border-transparent bg-muted/50 text-muted-foreground"
                }`}
                aria-pressed={active}
              >
                {monthNames[m.month]}/{String(m.year).slice(2)}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-label="Faturas por cartão"
          className="press shrink-0 rounded-full p-1.5 hover:bg-hero-foreground/5"
        >
          <ChevronDown className={`h-4 w-4 text-hero-foreground/60 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      </div>

      {open && (
        <ul
          className="divide-y divide-hero-foreground/10 border-t border-hero-foreground/10 pb-2"
          style={bottomTint ? { backgroundColor: `${bottomTint}${isDark ? "1A" : "14"}` } : undefined}
        >

          {cards.map((c) => {
            const s = cardSummary(state, month, c.id);
            const stamp = fmtStamp(stamps[`${c.id}|${month}`]);
            const isEditing = editing === c.id;
            const pct = Math.min(100, Math.round(s.usedPct));
            const simPct = Math.min(100, Math.round(s.simulatedPct));
            const prevW = Math.max(0, simPct - pct);
            const over = s.remaining < 0;
            const color = displayColor(c.color, isDark);
            const fillAlpha = isDark ? "59" : "47";
            const trailAlpha = isDark ? "26" : "14";
            const stripeAlpha = isDark ? "40" : "2B";
            const usedRaw = brl(s.used);
            const comma = usedRaw.lastIndexOf(",");
            const usedWhole = comma === -1 ? usedRaw : usedRaw.slice(0, comma);
            const usedCents = comma === -1 ? "" : usedRaw.slice(comma);
            return (
              <li key={c.id}>
                {isEditing ? (
                  <form
                    onSubmit={(e) => { e.preventDefault(); save(c.id); }}
                    className="flex items-center gap-2 px-4 py-2.5"
                  >
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-hero-foreground">
                      {c.name.replace("Cartão ", "")}
                    </span>
                    <input
                      autoFocus
                      inputMode="numeric"
                      value={digits ? maskCents(digits) : ""}
                      placeholder="R$ 0,00"
                      onChange={(e) => setDigits(onlyDigits(e.target.value))}
                      onClick={() => setDigits("")}
                      onBlur={() => save(c.id)}
                      className="w-24 rounded-lg bg-hero-foreground/10 px-2 py-1 text-right text-xs tabular-nums text-hero-foreground outline-none focus:ring-1 focus:ring-hero-foreground/40"
                    />
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => { setDigits(s.used > 0 ? numberToCents(s.used) : ""); setEditing(c.id); }}
                    className="press relative w-full overflow-hidden bg-hero-foreground/[0.04] px-4 py-3 text-left"
                    aria-label={`Atualizar valor já usado do cartão ${c.name.replace("Cartão ", "")}`}
                  >
                    {/* A linha inteira é a barra de progresso: usado (sólido) + previsto (listrado) */}
                    <span aria-hidden className="absolute inset-0">
                      <span
                        className={`absolute inset-y-0 left-0 transition-[width] duration-500 ease-out ${prevW === 0 ? "rounded-r-full" : ""}`}
                        style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${color}${fillAlpha}, ${color}${trailAlpha})` }}
                      />
                      {prevW > 0 && (
                        <span
                          className="absolute inset-y-0 transition-[left,width] duration-500 ease-out"
                          style={{
                            left: `${pct}%`,
                            width: `${prevW}%`,
                            backgroundImage: `repeating-linear-gradient(135deg, ${color}${stripeAlpha} 0 4px, transparent 4px 9px)`,
                          }}
                        />
                      )}
                    </span>
                    <span className="relative flex min-w-0 items-center gap-2">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ background: color, boxShadow: `0 0 0 3px ${color}22` }}
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-hero-foreground">
                          {c.name.replace("Cartão ", "")}
                        </span>
                        <span className="block truncate text-[10px] leading-tight tabular-nums text-hero-foreground/55">
                          Ainda cabe{" "}
                          <span className={over ? "font-semibold text-expense" : "font-semibold text-hero-foreground/80"}>
                            {brlShort(s.remaining)}
                          </span>
                          {" "}· {brlShort(s.planned)} previstos
                        </span>
                      </span>
                      <span
                        className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums"
                        style={{ backgroundColor: `${color}1F`, color }}
                      >
                        {pct}%
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block text-sm font-semibold tabular-nums text-hero-foreground">
                          {usedWhole}
                          {usedCents && (
                            <span className="text-[9px] font-medium opacity-70">{usedCents}</span>
                          )}
                        </span>
                        {stamp && (
                          <span className="block text-[8px] leading-tight tabular-nums text-hero-foreground/40">{stamp}</span>
                        )}
                      </span>
                    </span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
