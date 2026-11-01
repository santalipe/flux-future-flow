import { useEffect, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFinance } from "@/lib/finance/store";
import { brl, centsToNumber, maskCents, monthNames, onlyDigits } from "@/lib/finance/calc";
import { useBrl } from "@/lib/finance/money";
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
  children,
}: {
  month: string;
  onMonthChange: (key: string) => void;
  baseYear: number;
  open: boolean;
  onToggle: () => void;
  minimal?: boolean;
  children?: ReactNode;
}) {
  const state = useFinance();
  const brl = useBrl();
  const navigate = useNavigate();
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
    <div className="relative">


      {/* Cabeçalho: chips de mês no lugar do título + seta de expandir */}
      <div className="flex items-center gap-1 border-b border-hero-foreground/10 pr-3 pl-3">
        <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-2.5">
          {cardMonthOptions().map((m) => {
            const active = m.key === month;
            return (
              <Button
                variant="ghost"
                key={m.key}
                type="button"
                onClick={() => {
                  onMonthChange(m.key);
                }}
                className={`press h-auto shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-medium tabular-nums transition-all ${
                  active
                    ? "border-transparent bg-foreground text-background"
                    : "border-transparent bg-muted/50 text-muted-foreground"
                }`}
                aria-pressed={active}
              >
                {monthNames[m.month]}/{String(m.year).slice(2)}
              </Button>
            );
          })}
        </div>
        <Button
          variant="ghost"
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-label="Faturas por cartão"
          className="press h-auto shrink-0 rounded-full p-1.5 hover:bg-hero-foreground/5"
        >
          <ChevronDown className={`h-4 w-4 text-hero-foreground/60 transition-transform ${open ? "rotate-180" : ""}`} />
        </Button>
      </div>

      {children}

      {open && (
        <ul className="border-t border-hero-foreground/10 pt-2 pb-2">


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
              <li key={c.id} style={{ "--invoice-color": color } as CSSProperties}>
                {isEditing ? (
                  <form
                    onSubmit={(e) => { e.preventDefault(); save(c.id); }}
                    className="flex h-[41px] items-center gap-2 px-3"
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
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => navigate({ to: "/cartoes", search: { card: c.id, month } })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        navigate({ to: "/cartoes", search: { card: c.id, month } });
                      }
                    }}
                    className="press group flex h-[41px] w-full cursor-pointer items-center gap-2.5 rounded-none px-3 text-left"
                    aria-label={`Abrir faturas do cartão ${short}`}
                  >
                    {/* valor usado: botão alto à esquerda — só ele abre a edição */}
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setDigits(""); setEditing(c.id); }}
                      className="invoice-used-value inline-flex h-[28px] shrink-0 items-center rounded-full px-3 ring-1 ring-hero-foreground/10 transition-[background-color,transform] duration-200 active:scale-[0.96]"
                      aria-label={`Atualizar valor já usado do cartão ${short}`}
                    >
                      <span className="text-sm font-semibold tabular-nums text-hero-foreground">
                        {usedWhole}
                        {usedCents && (
                          <span className="text-[9px] font-medium opacity-70">{usedCents}</span>
                        )}
                      </span>
                    </button>

                    {/* nome + trilha fina que parte do botão */}
                    <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <span className="truncate text-[11px] font-medium leading-none text-hero-foreground/70">
                        {short}
                      </span>
                      <span className="flex items-center gap-2">
                        <span aria-hidden className="relative block h-[2px] flex-1 rounded-full bg-hero-foreground/10">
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
                        {stamp && (
                          <span className="shrink-0 text-[9px] leading-none tabular-nums text-hero-foreground/25">
                            {stamp}
                          </span>
                        )}
                      </span>
                    </span>
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
