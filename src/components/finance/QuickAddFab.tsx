import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Plus, TrendingDown, TrendingUp, CreditCard, ArrowLeftRight } from "lucide-react";
import { TransactionSheet } from "@/components/finance/TransactionSheet";
import { CardActionSheet } from "@/components/finance/CardActionSheet";
import { useFinance } from "@/lib/finance/store";
import { cardCategories, cardMonthOptions, nextMonthKey } from "@/lib/finance/cards";
import { usePersistedState } from "@/lib/use-persisted-state";
import type { TxType } from "@/lib/finance/types";

export type QuickAction = {
  key: string;
  icon: ReactNode;
  label: string;
  tone: string;
  onClick: () => void;
};

type QuickAddCtx = {
  open: boolean;
  setOpen: (v: boolean) => void;
  actions: QuickAction[];
};

const Ctx = createContext<QuickAddCtx | null>(null);

function useQuickAdd() {
  const v = useContext(Ctx);
  if (!v) throw new Error("QuickAddTrigger precisa estar dentro de QuickAddProvider");
  return v;
}

/**
 * Estado global do botão "+": menu radial, formulários de lançamento e de
 * cartão. Montado no AppShell; o gatilho pode ficar flutuante (páginas sem
 * dock) ou dentro do dock de filtros (primeiro botão da linha de meses).
 */
export function QuickAddProvider({ children }: { children: ReactNode }) {
  const state = useFinance();
  const cards = useMemo(() => cardCategories(state), [state]);
  const [month] = usePersistedState<string>(
    "ora.cardMonth",
    nextMonthKey(),
    (v) => typeof v === "string" && cardMonthOptions().some((m) => m.key === v),
  );

  const [open, setOpen] = useState(false);
  const [txType, setTxType] = useState<TxType | null>(null);
  const [cardOpen, setCardOpen] = useState(false);

  const actions: QuickAction[] = useMemo(
    () => [
      { key: "receita", icon: <TrendingUp className="h-4 w-4" />, label: "Receita", tone: "text-income", onClick: () => { setOpen(false); setTxType("receita"); } },
      { key: "despesa", icon: <TrendingDown className="h-4 w-4" />, label: "Despesa", tone: "text-expense", onClick: () => { setOpen(false); setTxType("despesa"); } },
      { key: "transferencia", icon: <ArrowLeftRight className="h-4 w-4" />, label: "Transferência", tone: "text-info", onClick: () => { setOpen(false); setTxType("transferencia"); } },
      ...(cards.length > 0
        ? [{ key: "cartao", icon: <CreditCard className="h-4 w-4" />, label: "Cartão", tone: "text-info", onClick: () => { setOpen(false); setCardOpen(true); } }]
        : []),
    ],
    [cards.length],
  );

  return (
    <Ctx.Provider value={{ open, setOpen, actions }}>
      {children}

      {open && (
        <button
          type="button"
          aria-label="Fechar"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-30 bg-background/40 backdrop-blur-[2px] animate-in fade-in duration-150"
        />
      )}

      {txType && (
        <TransactionSheet
          trigger={<span className="hidden" />}
          defaultType={txType}
          open
          onOpenChange={(v) => { if (!v) setTxType(null); }}
        />
      )}

      <CardActionSheet
        action={cardOpen ? "gasto" : null}
        month={month}
        onClose={() => setCardOpen(false)}
      />
    </Ctx.Provider>
  );
}

/** O botão "+". `dock` = versão compacta, encaixada na linha de filtros. */
export function QuickAddTrigger({ dock = false, extraActions }: { dock?: boolean; extraActions?: QuickAction[] }) {
  const { open, setOpen, actions } = useQuickAdd();
  const allActions = useMemo(
    () => [
      ...actions,
      ...(extraActions ?? []).map((a) => ({ ...a, onClick: () => { setOpen(false); a.onClick(); } })),
    ],
    [actions, extraActions, setOpen],
  );
  const btnRef = useRef<HTMLButtonElement>(null);
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null);

  // O leque de opções abre a partir do centro do botão (posicionamento fixo
  // via portal para não ser cortado pela rolagem da linha do dock).
  useLayoutEffect(() => {
    if (!open) {
      setOrigin(null);
      return;
    }
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    // Na dock, ancora pela borda superior do botão para que a linha de opções
    // (ícones + rótulos) fique inteira acima da dock, sem sobrepor os botões.
    setOrigin({ x: r.left + r.width / 2, y: dock ? r.top : r.top + r.height / 2 });
  }, [open]);

  const trigger = (
    <button
      ref={btnRef}
      type="button"
      aria-label="Novo lançamento"
      title="Novo lançamento"
      onClick={() => setOpen(!open)}
      className={`press relative grid shrink-0 place-items-center rounded-full border border-home-accent bg-home-accent text-home-accent-foreground transition-transform ${
        dock ? "h-10 w-10" : "h-14 w-14"
      }`}
      style={{ transform: open ? "rotate(45deg)" : "none" }}
    >
      <Plus className={dock ? "h-[18px] w-[18px]" : "h-6 w-6"} strokeWidth={2.4} />
    </button>
  );

  return (
    <>
      {dock ? (
        trigger
      ) : (
        <div className="quick-add-fab fixed bottom-[max(env(safe-area-inset-bottom),20px)] right-5 z-40 transition-[right] duration-300">
          {trigger}
        </div>
      )}

      {open && origin && createPortal(
        <div className="pointer-events-none fixed inset-0 z-40">
          {dock ? (
            // Dentro da dock: as opções abrem em linha horizontal, logo acima
            // do botão "+", centralizadas nele sem estourar as bordas da tela.
            (() => {
              const itemW = allActions.length > 4 ? 60 : 64;
              const gap = allActions.length > 4 ? 8 : 12;
              const halfW = (allActions.length * itemW + (allActions.length - 1) * gap) / 2;
              const left = Math.max(halfW + 8, Math.min(origin.x, window.innerWidth - halfW - 8));
              return (
                <div
                  className="absolute flex items-start"
                  style={{ left, top: origin.y, transform: "translate(-50%, calc(-100% - 24px))", gap }}
                >
                  {allActions.map((a) => (
                    <div key={a.key} className="flex flex-col items-center gap-1">
                      <button
                        type="button"
                        aria-label={a.label}
                        onClick={a.onClick}
                        className="pointer-events-auto press grid h-12 w-12 place-items-center rounded-full border bg-card shadow-card animate-in zoom-in-50 fade-in duration-150"
                      >
                        {a.icon}
                      </button>
                      <span className="rounded-full bg-card/90 px-2 py-0.5 text-[10px] font-medium text-muted-foreground shadow-card backdrop-blur">
                        {a.label}
                      </span>
                    </div>
                  ))}
                </div>
              );
            })()
          ) : (
            allActions.map((a, i) => {
              // leque de 90deg a partir do botão; abre para o lado com espaço
              // livre (à direita quando o botão está encostado na esquerda).
              const toRight = origin.x < window.innerWidth / 2;
              const angle = 90 + (i * 90) / Math.max(allActions.length - 1, 1);
              const r = 140;
              const dx = Math.cos((angle * Math.PI) / 180) * r;
              const x = toRight ? -dx : dx;
              const y = -Math.sin((angle * Math.PI) / 180) * r;

              return (
                <div
                  key={a.key}
                  className="absolute flex flex-col items-center gap-1"
                  style={{
                    left: origin.x,
                    top: origin.y,
                    transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`,
                  }}
                >
                  <button
                    type="button"
                    aria-label={a.label}
                    onClick={a.onClick}
                    className="pointer-events-auto press grid h-12 w-12 place-items-center rounded-full border bg-card shadow-card animate-in zoom-in-50 fade-in duration-150"
                  >
                    {a.icon}
                  </button>
                  <span className="rounded-full bg-card/90 px-2 py-0.5 text-[10px] font-medium text-muted-foreground shadow-card backdrop-blur">
                    {a.label}
                  </span>
                </div>
              );
            })
          )}
        </div>,
        document.body,
      )}
    </>
  );
}
