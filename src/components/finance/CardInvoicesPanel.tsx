import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useFinance } from "@/lib/finance/store";
import { brl, centsToNumber, maskCents, monthNames, onlyDigits } from "@/lib/finance/calc";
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
        <ul className="border-t border-hero-foreground/10 pb-2">


          {cards.map((c) => {
            const s = cardSummary(state, month, c.id);
            const stamp = fmtStamp(stamps[`${c.id}|${month}`]);
            const isEditing = editing === c.id;
            const pct = Math.min(100, Math.round(s.usedPct));
            const simPct = Math.min(100, Math.round(s.simulatedPct));
            const prevW = Math.max(0, simPct - pct);
            const over = s.remaining < 0;
            const color = displayColor(c.color, isDark);
            const stripeAlpha = isDark ? "40" : "2B";
            const railColor = over ? "var(--hero-expense)" : color;
            const usedRaw = brl(s.used);
            const comma = usedRaw.lastIndexOf(",");
            const usedWhole = comma === -1 ? usedRaw : usedRaw.slice(0, comma);
            const usedCents = comma === -1 ? "" : usedRaw.slice(comma);
            const short = c.name.replace("Cartão ", "");
            return (
              <li key={c.id}>
                {isEditing ? (
                  <form
                    onSubmit={(e) => { e.preventDefault(); save(c.id); }}
                    className="flex items-center gap-2 px-4 py-2.5"
                  >
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-hero-foreground">
                      {short}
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
                    onClick={() => { setDigits(""); setEditing(c.id); }}
                    className="press group block w-full px-4 pt-2.5 pb-2 text-left"
                    aria-label={`Atualizar valor já usado do cartão ${short}`}
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[8px] font-bold tabular-nums transition-colors"
                        style={{ backgroundColor: `${color}1f`, color }}
                        aria-hidden
                      >
                        {simPct}%
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-hero-foreground">
                        {short}
                      </span>
                      {/* valor usado em formato de botão */}
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-hero-foreground/[0.07] px-2.5 py-[3px] ring-1 ring-hero-foreground/10 transition-[background-color,transform] duration-200 group-hover:bg-hero-foreground/[0.13] group-active:scale-[0.96]">
                        <span className="text-[8px] font-medium uppercase tracking-[0.08em] text-hero-foreground/45">
                          usado
                        </span>
                        <span className="text-xs font-semibold tabular-nums text-hero-foreground">
                          {usedWhole}
                          {usedCents && (
                            <span className="text-[9px] font-medium opacity-70">{usedCents}</span>
                          )}
                        </span>
                      </span>
                    </span>

                    <span className="mt-1 flex items-center gap-1 pl-8 text-[10px] leading-tight tabular-nums text-hero-foreground/55">
                      <span>Disponível</span>
                      <span className={over ? "font-semibold text-expense" : "font-semibold text-hero-foreground/80"}>
                        {brlShort(s.remaining)}
                      </span>
                      <span>· {brlShort(s.planned)} previstos</span>
                      {stamp && <span className="ml-auto text-hero-foreground/35">{stamp}</span>}
                    </span>

                    {/* trilha fina: vira a linha que separa os cartões */}
                    <span aria-hidden className="relative mt-2 block h-[2px] rounded-full bg-hero-foreground/10">
                      <span
                        className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-500 ease-out"
                        style={{ width: `${pct}%`, background: railColor }}
                      />
                      {prevW > 0 && (
                        <span
                          className="absolute inset-y-0 transition-[left,width] duration-500 ease-out"
                          style={{
                            left: `${pct}%`,
                            width: `${prevW}%`,
                            backgroundImage: `repeating-linear-gradient(90deg, ${color}${stripeAlpha} 0 3px, transparent 3px 7px)`,
                          }}
                        />
                      )}
                      {pct > 0 && (
                        <span
                          className="absolute top-1/2 h-[6px] w-[6px] -translate-x-1/2 -translate-y-1/2 rounded-full transition-[left] duration-500 ease-out"
                          style={{
                            left: `${pct}%`,
                            background: railColor,
                            boxShadow: `0 0 8px color-mix(in oklab, ${railColor} 60%, transparent)`,
                          }}
                        />
                      )}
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
