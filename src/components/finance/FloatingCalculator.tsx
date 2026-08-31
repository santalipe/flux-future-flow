import { useCallback, useMemo, useRef, useState } from "react";
import { Calculator, Delete, X } from "lucide-react";

type Op = "+" | "-" | "×" | "÷";

function fmt(n: number): string {
  if (!Number.isFinite(n)) return "Erro";
  const abs = Math.abs(n);
  const str = abs >= 1e12 ? n.toExponential(6) : String(Math.round(n * 1e10) / 1e10);
  const [int, dec] = str.split(".");
  const intFmt = Number(int).toLocaleString("pt-BR");
  return dec !== undefined ? `${intFmt},${dec}` : intFmt;
}

export function FloatingCalculator() {
  const [open, setOpen] = useState(false);
  const [display, setDisplay] = useState("0");
  const [acc, setAcc] = useState<number | null>(null);
  const [op, setOp] = useState<Op | null>(null);
  const [fresh, setFresh] = useState(true); // próximo dígito substitui o display
  const displayRef = useRef(display);
  displayRef.current = display;

  const toNumber = (s: string) => Number(s.replace(/\./g, "").replace(",", ".")) || 0;
  const toStr = (n: number) => fmt(n);

  const apply = useCallback(
    (a: number, b: number, o: Op): number => {
      switch (o) {
        case "+": return a + b;
        case "-": return a - b;
        case "×": return a * b;
        case "÷": return b === 0 ? NaN : a / b;
      }
    },
    []
  );

  const pressDigit = useCallback((d: string) => {
    setDisplay((cur) => {
      if (fresh || cur === "0" || cur === "Erro") {
        setFresh(false);
        return d === "," ? "0," : d;
      }
      if (d === "," && cur.includes(",")) return cur;
      if (cur.replace("-", "").replace(",", "").length >= 12) return cur;
      return cur + d;
    });
  }, [fresh]);

  const pressOp = useCallback(
    (o: Op) => {
      const cur = toNumber(displayRef.current);
      if (acc !== null && op && !fresh) {
        const r = apply(acc, cur, op);
        setAcc(Number.isNaN(r) ? null : r);
        setDisplay(Number.isNaN(r) ? "Erro" : toStr(r));
      } else {
        setAcc(cur);
      }
      setOp(o);
      setFresh(true);
    },
    [acc, op, fresh, apply]
  );

  const pressEqual = useCallback(() => {
    if (acc === null || !op) return;
    const r = apply(acc, toNumber(displayRef.current), op);
    setDisplay(Number.isNaN(r) ? "Erro" : toStr(r));
    setAcc(null);
    setOp(null);
    setFresh(true);
  }, [acc, op, apply]);

  const clear = useCallback(() => {
    setDisplay("0");
    setAcc(null);
    setOp(null);
    setFresh(true);
  }, []);

  const backspace = useCallback(() => {
    setDisplay((cur) => {
      if (fresh || cur === "Erro") return "0";
      const next = cur.slice(0, -1);
      return next === "" || next === "-" ? "0" : next;
    });
  }, [fresh]);

  const toggleSign = useCallback(() => {
    setDisplay((cur) => {
      if (cur === "0" || cur === "Erro") return cur;
      return cur.startsWith("-") ? cur.slice(1) : `-${cur}`;
    });
  }, []);

  const percent = useCallback(() => {
    setDisplay((cur) => {
      const n = toNumber(cur) / 100;
      return toStr(n);
    });
  }, []);

  type Key = { label: string; onPress: () => void; tone?: string; span?: boolean };
  const keys = useMemo<Key[]>(
    () =>
      [
        { label: "C", onPress: clear, tone: "text-expense", span: false },
        { label: "±", onPress: toggleSign, tone: "text-muted-foreground", span: false },
        { label: "%", onPress: percent, tone: "text-muted-foreground", span: false },
        { label: "÷", onPress: () => pressOp("÷"), tone: "text-info", span: false },
        { label: "7", onPress: () => pressDigit("7") },
        { label: "8", onPress: () => pressDigit("8") },
        { label: "9", onPress: () => pressDigit("9") },
        { label: "×", onPress: () => pressOp("×"), tone: "text-info" },
        { label: "4", onPress: () => pressDigit("4") },
        { label: "5", onPress: () => pressDigit("5") },
        { label: "6", onPress: () => pressDigit("6") },
        { label: "-", onPress: () => pressOp("-"), tone: "text-info" },
        { label: "1", onPress: () => pressDigit("1") },
        { label: "2", onPress: () => pressDigit("2") },
        { label: "3", onPress: () => pressDigit("3") },
        { label: "+", onPress: () => pressOp("+"), tone: "text-info" },
        { label: "0", onPress: () => pressDigit("0"), span: true },
        { label: ",", onPress: () => pressDigit(",") },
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
        onClick={() => setOpen((v) => !v)}
        className="press fixed z-40 hidden landscape:grid lg:grid right-[max(env(safe-area-inset-right),16px)] top-1/2 -translate-y-1/2 h-11 w-11 place-items-center rounded-full border bg-card/90 text-muted-foreground shadow-card backdrop-blur hover:text-foreground"
      >
        <Calculator className="h-5 w-5" />
      </button>

      {open && (
        <div
          className="fixed z-50 hidden landscape:block lg:block right-[max(env(safe-area-inset-right),16px)] top-1/2 -translate-y-1/2 animate-in fade-in slide-in-from-right-4 duration-200"
          role="dialog"
          aria-label="Calculadora"
        >
          <div className="w-[248px] rounded-3xl border bg-card/95 p-3 shadow-card backdrop-blur-xl">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Calculadora
              </span>
              <div className="flex items-center gap-1">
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
                  onClick={() => setOpen(false)}
                  className="press grid h-7 w-7 place-items-center rounded-full text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mb-3 rounded-2xl bg-muted/60 px-3 py-2.5 text-right">
              <div className="h-4 text-[11px] text-muted-foreground tabular-nums">
                {acc !== null && op ? `${fmt(acc)} ${op}` : "\u00A0"}
              </div>
              <div className="truncate text-2xl font-semibold tabular-nums tracking-tight" aria-live="polite">
                {display}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {keys.map((k) => (
                <button
                  key={k.label}
                  type="button"
                  onClick={k.onPress}
                  className={`press grid h-11 place-items-center rounded-2xl text-[15px] font-medium transition-colors ${
                    "span" in k && k.span ? "col-span-2" : ""
                  } ${
                    k.tone?.includes("bg-primary")
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "bg-muted/40 hover:bg-muted"
                  } ${k.tone && !k.tone.includes("bg-primary") ? k.tone : ""}`}
                >
                  {k.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
