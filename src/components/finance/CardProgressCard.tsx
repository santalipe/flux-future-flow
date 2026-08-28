import { useState, type MouseEvent, type ReactNode } from "react";
import type { CardSummary } from "@/lib/finance/cards";
import { centsToNumber, maskCents, numberToCents, onlyDigits } from "@/lib/finance/calc";
import { useBrl, useBrlShort } from "@/lib/finance/money";

function useFmt(short: boolean) {
  const brl = useBrl();
  const brlShort = useBrlShort();
  const fmt = (n: number) => (short ? brlShort(n) : brl(n));
  const fmtSplit = (n: number) => {
    const raw = fmt(n);
    // Ex: "R$ 1.234,56" -> whole="R$ 1.234" cents=",56"
    const comma = raw.lastIndexOf(",");
    if (comma === -1) return <span>{raw}</span>;
    const whole = raw.slice(0, comma);
    const cents = raw.slice(comma);
    return (
      <span className="tabular-nums tracking-tight">
        {whole}
        <span className="text-[0.65em] opacity-80">{cents}</span>
      </span>
    );
  };
  return { fmt, fmtSplit };
}

export const MANUAL_USED_LABEL = "Valor atual da fatura";

/** Cor por atingimento — apenas verde, amarelo e vermelho (claro/escuro). */
export function gaugeColor(pct: number) {
  if (pct > 100) return "var(--gauge-over)";
  if (pct >= 85) return "var(--gauge-warn)";
  return "var(--gauge-ok)";
}

interface CardProgressCardProps {
  summary: CardSummary;
  /** @deprecated cores de cartão não são mais usadas na barra/valores */
  accent?: string;
  onSetUsed?: (value: number) => void;
  onUsedClick?: (e: MouseEvent<HTMLButtonElement>) => void;
  onForecastClick?: (e: MouseEvent<HTMLButtonElement>) => void;
  onCardClick?: () => void;
  monthLabel?: string;
  className?: string;
  shortValues?: boolean;
}

export function CardProgressCard({ summary, onSetUsed, onUsedClick, onForecastClick, onCardClick, monthLabel, className = "", shortValues = true }: CardProgressCardProps) {
  const { fmtSplit } = useFmt(shortValues);
  const over = summary.remaining < 0;
  const accent = gaugeColor(summary.simulatedPct);
  return (
    <section
      onClick={onCardClick}
      className={`rounded-3xl border bg-card p-5 shadow-card ${onCardClick ? "cursor-pointer" : ""} ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
            Fatura prevista{monthLabel ? ` · ${monthLabel}` : ""}
          </div>
          <div className="mt-0.5 text-3xl font-semibold tabular-nums tracking-tight">
            {fmtSplit(summary.planned)}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Simulado</div>
          <div
            className="text-lg font-semibold tabular-nums tracking-tight"
            style={{ color: accent }}
          >
            {fmtSplit(summary.simulated)}
          </div>
        </div>
      </div>

      <CardProgressBar summary={summary} color={accent} />

      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <Stat label="Já usado" value={summary.used} onSave={onSetUsed} onClick={onUsedClick} short={shortValues} />
        <Stat label="Previsto" value={summary.forecast} onClick={onForecastClick} short={shortValues} />
        <Stat
          label={over ? "Estourou" : "Ainda cabe"}
          value={Math.abs(summary.remaining)}
          toneColor={over ? "var(--gauge-over)" : "var(--gauge-ok)"}
          short={shortValues}
        />
      </div>
    </section>
  );
}

export function CardProgressBar({
  summary,
}: {
  summary: { usedPct: number; simulatedPct: number };
  /** @deprecated a barra usa a cor de atingimento */
  color?: string;
}) {
  const used = Math.min(100, summary.usedPct);
  const forecast = Math.min(100 - used, Math.max(0, summary.simulatedPct - summary.usedPct));
  const tone = gaugeColor(summary.simulatedPct);
  const pct = Math.round(summary.simulatedPct);
  return (
    <div className="mt-4 flex items-center gap-2.5">
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
        <div className="flex h-full">
          <div style={{ width: `${used}%`, background: tone }} />
          <div
            style={{
              width: `${forecast}%`,
              backgroundImage: `repeating-linear-gradient(135deg, ${tone} 0 4px, transparent 4px 8px)`,
              opacity: 0.75,
            }}
          />
        </div>
      </div>
      <span
        className="w-11 shrink-0 text-right text-xs font-semibold tabular-nums"
        style={{ color: tone }}
      >
        {pct}%
      </span>
    </div>
  );
}

function Stat({
  label, value, toneColor, onSave, onClick, short,
}: {
  label: string;
  value: number;
  toneColor?: string;
  onSave?: (value: number) => void;
  onClick?: (e: MouseEvent<HTMLButtonElement>) => void;
  short?: boolean;
}) {
  const { fmt } = useFmt(short ?? true);
  const [editing, setEditing] = useState(false);
  const [digits, setDigits] = useState("");

  const start = () => {
    setDigits("");
    setEditing(true);
  };
  const commit = () => {
    onSave?.(centsToNumber(digits));
    setEditing(false);
  };

  const content = (
    <>
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      {onSave && editing ? (
        <input
          autoFocus
          type="tel"
          inputMode="numeric"
          value={digits ? maskCents(digits) : ""}
          placeholder="R$ 0,00"
          onChange={(e) => setDigits(onlyDigits(e.target.value))}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") setEditing(false);
          }}
          className="mt-0.5 w-full rounded-lg bg-background px-1 py-0.5 text-center text-sm font-semibold tabular-nums outline-none ring-2 ring-ring"
        />
      ) : onSave ? (
        <button
          type="button"
          onClick={onClick ?? start}
          className="press mt-0.5 w-full text-sm font-semibold tabular-nums underline decoration-dotted decoration-muted-foreground/50 underline-offset-4"
        >
          {fmt(value, short ?? true)}
        </button>
      ) : onClick ? (
        <div className="mt-0.5 w-full text-sm font-semibold tabular-nums underline decoration-dotted decoration-muted-foreground/50 underline-offset-4">
          {fmt(value, short ?? true)}
        </div>
      ) : (
        <div className="mt-0.5 text-sm font-semibold tabular-nums" style={toneColor ? { color: toneColor } : undefined}>{fmt(value, short ?? true)}</div>
      )}
    </>
  );

  if (onClick && !onSave) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="rounded-2xl bg-muted/40 px-2 py-2.5 text-center"
      >
        {content}
      </button>
    );
  }

  return <div className="rounded-2xl bg-muted/40 px-2 py-2.5">{content}</div>;
}
