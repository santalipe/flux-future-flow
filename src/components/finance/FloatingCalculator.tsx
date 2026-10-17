import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Calculator, Check, Copy, Delete, History, X } from "lucide-react";

type Op = "+" | "-" | "×" | "÷";

type CalcState = {
  open: boolean;
  display: string;
  acc: number | null;
  op: Op | null;
  fresh: boolean;
  history: string[];
};

const STORAGE_KEY = "calc-session-v1";

const initialState: CalcState = {
  open: false,
  display: "0",
  acc: null,
  op: null,
  fresh: true,
  history: [],
};

// Estado vive fora do componente: sobrevive à troca de páginas.
let state: CalcState = initialState;
let hydrated = false;
const listeners = new Set<() => void>();

function hydrate() {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (raw) state = { ...initialState, ...(JSON.parse(raw) as CalcState) };
  } catch {
    /* ignora storage indisponível */
  }
}

function setState(patch: Partial<CalcState>) {
  state = { ...state, ...patch };
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* ignora storage indisponível */
  }
  listeners.forEach((l) => l());
}

function useCalcState() {
  hydrate();
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    l();
    return () => {
      listeners.delete(l);
    };
  }, []);
  return state;
}

function fmt(n: number): string {
  if (!Number.isFinite(n)) return "Erro";
  const abs = Math.abs(n);
  const str = abs >= 1e12 ? n.toExponential(6) : String(Math.round(n * 1e10) / 1e10);
  const [int, dec] = str.split(".");
  const intFmt = Number(int).toLocaleString("pt-BR");
  return dec !== undefined ? `${intFmt},${dec}` : intFmt;
}

// Visor: sempre em reais, com exatamente 2 casas de centavos.
function fmtDisplay(raw: string): string {
  if (raw === "Erro") return "Erro";
  const neg = raw.startsWith("-");
  const [intPart, decPart = ""] = raw.replace("-", "").split(",");
  const intFmt = Number(intPart || "0").toLocaleString("pt-BR");
  const dec = `${decPart}00`.slice(0, 2);
  return `${neg ? "-" : ""}R$ ${intFmt},${dec}`;
}

// Linhas de histórico e operação pendente, também em reais.
function fmtCurrency(n: number): string {
  if (!Number.isFinite(n)) return "Erro";
  const s = Math.abs(n).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${n < 0 ? "-" : ""}R$ ${s}`;
}

// Texto para copiar: número puro, sem símbolo e sem separador de milhar.
function copyText(raw: string): string {
  if (raw === "Erro") return "";
  const neg = raw.startsWith("-");
  const [intPart, decPart = ""] = raw.replace("-", "").split(",");
  const dec = `${decPart}00`.slice(0, 2);
  return `${neg ? "-" : ""}${intPart || "0"},${dec}`;
}

const toNumber = (s: string) => Number(s.replace(/\./g, "").replace(",", ".")) || 0;

function apply(a: number, b: number, o: Op): number {
  switch (o) {
    case "+": return a + b;
    case "-": return a - b;
    case "×": return a * b;
    case "÷": return b === 0 ? NaN : a / b;
  }
}

export function FloatingCalculator() {
  const { open, display, acc, op, fresh, history } = useCalcState();
  const [showHistory, setShowHistory] = useState(false);
  const [copied, setCopied] = useState(false);

  // Animação de toque: reinicia o quique elástico no botão pressionado.
  const keyRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const fireKey = useCallback((idx: number, onPress: () => void) => {
    const el = keyRefs.current[idx];
    if (el) {
      el.classList.remove("calc-key-fired");
      void el.offsetWidth; // força reinício da animação em toques rápidos
      el.classList.add("calc-key-fired");
    }
    try { navigator.vibrate?.(6); } catch { /* sem vibração */ }
    onPress();
  }, []);

  const copyDisplay = useCallback(() => {
    if (state.display === "Erro") return;
    const text = copyText(state.display);
    try {
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
    } catch {
      /* ignora clipboard indisponível */
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  }, []);

  // Entrada contínua: os dígitos entram pelos centavos (1 → 0,01 · 15 → 0,15 · 1500 → 15,00).
  const pressDigit = useCallback((d: string) => {
    if (d === ",") return;
    const cur = state.display;
    const fresh = state.fresh || cur === "Erro";
    const neg = !fresh && cur.startsWith("-");
    const base = fresh ? 0 : Math.round(Math.abs(toNumber(cur)) * 100);
    if (String(base).length >= 12) return;
    const cents = base * 10 + Number(d);
    const str = `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, "0")}`;
    setState({ display: neg ? `-${str}` : str, fresh: false });
  }, []);

  const pressOp = useCallback((o: Op) => {
    const cur = toNumber(state.display);
    if (state.acc !== null && state.op && !state.fresh) {
      const r = apply(state.acc, cur, state.op);
      setState({
        acc: Number.isNaN(r) ? null : r,
        display: Number.isNaN(r) ? "Erro" : fmt(r),
        op: o,
        fresh: true,
      });
      return;
    }
    setState({ acc: cur, op: o, fresh: true });
  }, []);

  const pressEqual = useCallback(() => {
    if (state.acc === null || !state.op) return;
    const b = toNumber(state.display);
    const r = apply(state.acc, b, state.op);
    const line = `${fmtCurrency(state.acc)} ${state.op} ${fmtCurrency(b)} = ${Number.isNaN(r) ? "Erro" : fmtCurrency(r)}`;
    setState({
      display: Number.isNaN(r) ? "Erro" : fmt(r),
      acc: null,
      op: null,
      fresh: true,
      history: [line, ...state.history].slice(0, 30),
    });
  }, []);

  const clear = useCallback(() => {
    setState({ display: "0", acc: null, op: null, fresh: true });
  }, []);

  const backspace = useCallback(() => {
    const cur = state.display;
    if (state.fresh || cur === "Erro") {
      setState({ display: "0" });
      return;
    }
    const neg = cur.startsWith("-");
    const cents = Math.floor(Math.round(Math.abs(toNumber(cur)) * 100) / 10);
    const str = `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, "0")}`;
    setState({ display: neg && cents > 0 ? `-${str}` : str });
  }, []);

  const toggleSign = useCallback(() => {
    const cur = state.display;
    if (cur === "0" || cur === "Erro") return;
    setState({ display: cur.startsWith("-") ? cur.slice(1) : `-${cur}` });
  }, []);

  const percent = useCallback(() => {
    setState({ display: fmt(toNumber(state.display) / 100) });
  }, []);

  // Teclado físico (desktop) — ativo enquanto a calculadora está aberta
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!openRef.current) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      const k = e.key;
      if (/^[0-9]$/.test(k)) pressDigit(k);
      else if ((e.metaKey || e.ctrlKey) && (k === "c" || k === "C")) copyDisplay();
            else if (k === "+") pressOp("+");
      else if (k === "-") pressOp("-");
      else if (k === "*" || k === "x" || k === "X") pressOp("×");
      else if (k === "/") pressOp("÷");
      else if (k === "Enter" || k === "=") pressEqual();
      else if (k === "Backspace") backspace();
      else if (k === "Escape") setState({ open: false });
      else if (k === "Delete" || k === "c" || k === "C") clear();
      else if (k === "%") percent();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pressDigit, pressOp, pressEqual, backspace, clear, percent, copyDisplay]);

  type Key = { label: string; onPress: () => void; tone?: string; span?: boolean; digit?: boolean };
  useEffect(() => {
    document.documentElement.toggleAttribute("data-calc-open", open);
    return () => document.documentElement.removeAttribute("data-calc-open");
  }, [open]);

  const keys = useMemo<Key[]>(
    () => [
      { label: "C", onPress: clear, tone: "text-expense" },
      { label: "±", onPress: toggleSign, tone: "text-muted-foreground" },
      { label: "%", onPress: percent, tone: "text-muted-foreground" },
      { label: "÷", onPress: () => pressOp("÷"), tone: "text-info" },
      { label: "7", onPress: () => pressDigit("7"), digit: true },
      { label: "8", onPress: () => pressDigit("8"), digit: true },
      { label: "9", onPress: () => pressDigit("9"), digit: true },
      { label: "×", onPress: () => pressOp("×"), tone: "text-info" },
      { label: "4", onPress: () => pressDigit("4"), digit: true },
      { label: "5", onPress: () => pressDigit("5"), digit: true },
      { label: "6", onPress: () => pressDigit("6"), digit: true },
      { label: "-", onPress: () => pressOp("-"), tone: "text-info" },
      { label: "1", onPress: () => pressDigit("1"), digit: true },
      { label: "2", onPress: () => pressDigit("2"), digit: true },
      { label: "3", onPress: () => pressDigit("3"), digit: true },
      { label: "+", onPress: () => pressOp("+"), tone: "text-info" },
      { label: "0", onPress: () => pressDigit("0"), digit: true },
      { label: "00", onPress: () => { pressDigit("0"); pressDigit("0"); }, digit: true },
      { label: "=", onPress: pressEqual, tone: "bg-primary text-primary-foreground" },
    ],
    [clear, toggleSign, percent, pressOp, pressDigit, pressEqual]
  );

  return (
    <>
      {/* Botão flutuante — visível em paisagem (celular) e desktop */}
      <button
        type="button"
        aria-label={open ? "Fechar calculadora" : "Abrir calculadora"}
        title="Calculadora"
        onClick={() => setState({ open: !state.open })}
        className="press fixed z-40 hidden landscape:grid lg:grid right-[calc(max(env(safe-area-inset-right),16px)+56px)] lg:right-[max(env(safe-area-inset-right),20px)] top-1/2 -translate-y-1/2 h-11 w-11 place-items-center rounded-full border bg-card/90 text-muted-foreground shadow-card backdrop-blur hover:text-foreground"
      >
        <Calculator className="h-5 w-5" />
      </button>

      {open && (
        <div
          className="fixed inset-y-0 right-0 z-50 hidden landscape:block lg:block w-[300px] animate-in fade-in slide-in-from-right-8 duration-300"
          role="dialog"
          aria-label="Calculadora"
        >
          <div className="flex h-full flex-col border-l bg-card/95 p-3 pr-[max(env(safe-area-inset-right),12px)] shadow-card backdrop-blur-xl">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Calculadora
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Copiar resultado"
                  title="Copiar resultado"
                  onClick={copyDisplay}
                  className={`press grid h-7 w-7 place-items-center rounded-full transition-colors ${
                    copied ? "text-primary" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  aria-label="Histórico"
                  onClick={() => setShowHistory((v) => !v)}
                  className={`press grid h-7 w-7 place-items-center rounded-full hover:text-foreground ${
                    showHistory ? "text-foreground" : "text-muted-foreground"
                  }`}
                >
                  <History className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Apagar"
                  onClick={backspace}
                  className="press grid h-7 w-7 place-items-center rounded-full text-muted-foreground hover:text-foreground"
                >
                  <Delete className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Fechar"
                  onClick={() => setState({ open: false })}
                  className="press grid h-7 w-7 place-items-center rounded-full text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {showHistory && (
              <div className="mb-2 max-h-32 overflow-y-auto rounded-2xl bg-muted/40 px-3 py-2">
                {history.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground">Sem contas nesta sessão.</p>
                ) : (
                  <ul className="space-y-1">
                    {history.map((h, i) => (
                      <li key={`${i}-${h}`}>
                        <button
                          type="button"
                          onClick={() => {
                            const res = h.split("=").pop()!.trim();
                            setState({ display: res, acc: null, op: null, fresh: true });
                          }}
                          className="w-full truncate text-right text-[11px] tabular-nums text-muted-foreground hover:text-foreground"
                        >
                          {h}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {history.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setState({ history: [] })}
                    className="mt-1 w-full text-right text-[10px] uppercase tracking-wider text-muted-foreground hover:text-foreground"
                  >
                    Limpar
                  </button>
                )}
              </div>
            )}

            <div className="mb-3 mt-auto rounded-2xl bg-muted/60 px-3 py-2.5 text-right">
              <div className="h-4 text-[11px] text-muted-foreground tabular-nums">
                {acc !== null && op ? `${fmtCurrency(acc)} ${op}` : "\u00A0"}
              </div>
              <div
                className="truncate text-2xl font-semibold tabular-nums tracking-tight"
                aria-live="polite"
              >
                {fmtDisplay(display)}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5 [&>button]:h-[clamp(2.75rem,9vh,3.75rem)]">
              {keys.map((k, idx) => (
                <button
                  key={k.label}
                  ref={(el) => { keyRefs.current[idx] = el; }}
                  type="button"
                  onClick={() => fireKey(idx, k.onPress)}
                  onAnimationEnd={() => keyRefs.current[idx]?.classList.remove("calc-key-fired")}
                  className={`calc-key grid h-12 place-items-center rounded-2xl ${
                    k.span ? "col-span-2" : ""
                  } ${
                    k.tone?.includes("bg-primary")
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : k.digit
                        ? "bg-muted/60 hover:bg-muted"
                        : "bg-muted/25 hover:bg-muted/60"
                  } ${
                    k.digit && !k.tone?.includes("bg-primary")
                      ? "text-lg font-semibold"
                      : "text-[15px] font-medium"
                  } ${k.tone && !k.tone.includes("bg-primary") ? k.tone : ""}`}
                >
                  {k.label}
                </button>
              ))}
            </div>
            <p className="mt-2 hidden px-1 text-[10px] text-muted-foreground lg:block">
              Teclado: números, + - * / Enter, Backspace, Esc
            </p>
          </div>
        </div>
      )}
    </>
  );
}
