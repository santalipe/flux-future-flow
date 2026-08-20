import { useMemo, useRef, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { Home, Plus, TrendingDown, TrendingUp, CreditCard } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TransactionSheet } from "@/components/finance/TransactionSheet";
import { CardEntryForm } from "@/components/finance/CardEntryForm";
import { useFinance } from "@/lib/finance/store";
import { cardCategories, nextMonthKey } from "@/lib/finance/cards";
import { monthNamesLong } from "@/lib/finance/calc";
import type { TxType } from "@/lib/finance/types";

const LONG_PRESS_MS = 420;

export function QuickAddFab({ isHome }: { isHome: boolean }) {
  const state = useFinance();
  const router = useRouter();
  const cards = useMemo(() => cardCategories(state), [state]);
  const month = useMemo(() => nextMonthKey(), []);

  const [chooser, setChooser] = useState(false);
  const [txType, setTxType] = useState<TxType | null>(null);
  const [cardOpen, setCardOpen] = useState(false);

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  const onPointerDown = () => {
    longPressed.current = false;
    if (isHome) return;
    clear();
    timer.current = setTimeout(() => {
      longPressed.current = true;
      setChooser(true);
    }, LONG_PRESS_MS);
  };

  const onPointerUp = () => {
    clear();
    if (chooser) {
      setChooser(false);
      return;
    }
    if (isHome) {
      setChooser(true);
      return;
    }
    if (!longPressed.current) void router.navigate({ to: "/" });
  };

  const actions = [
    { key: "receita", icon: <TrendingUp className="h-5 w-5" />, label: "Receita", tone: "text-income", onClick: () => { setChooser(false); setTxType("receita"); } },
    { key: "despesa", icon: <TrendingDown className="h-5 w-5" />, label: "Despesa", tone: "text-expense", onClick: () => { setChooser(false); setTxType("despesa"); } },
    ...(cards.length > 0
      ? [{ key: "cartao", icon: <CreditCard className="h-5 w-5" />, label: "Cartão", tone: "text-info", onClick: () => { setChooser(false); setCardOpen(true); } }]
      : []),
  ];

  return (
    <>
      {chooser && (
        <button
          type="button"
          aria-label="Fechar"
          onClick={() => setChooser(false)}
          className="fixed inset-0 z-30 bg-background/40 backdrop-blur-[2px] animate-in fade-in duration-150"
        />
      )}

      <div className="fixed bottom-[max(env(safe-area-inset-bottom),20px)] right-5 z-40">
        {actions.map((a, i) => {
          // leque de 90deg (para cima -> para a esquerda)
          const angle = 90 + (i * 90) / Math.max(actions.length - 1, 1);
          const r = 104;
          const x = -Math.cos((angle * Math.PI) / 180) * r * -1;
          const y = -Math.sin((angle * Math.PI) / 180) * r;
          return (
            <div
              key={a.key}
              className="absolute left-1/2 top-1/2 flex flex-col items-center gap-1"
              style={{
                transform: chooser
                  ? `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(1)`
                  : "translate(-50%, -50%) scale(0.4)",
                opacity: chooser ? 1 : 0,
                pointerEvents: chooser ? "auto" : "none",
                transition: `transform 260ms cubic-bezier(.2,.9,.25,1.1) ${chooser ? i * 40 : 0}ms, opacity 200ms ease ${chooser ? i * 40 : 0}ms`,
              }}
            >
              <button
                type="button"
                aria-label={a.label}
                onClick={a.onClick}
                className={`press grid h-12 w-12 place-items-center rounded-full border bg-card shadow-card ${a.tone}`}
              >
                {a.icon}
              </button>
              <span className="rounded-full bg-card/90 px-2 py-0.5 text-[10px] font-medium text-muted-foreground shadow-card backdrop-blur">
                {a.label}
              </span>
            </div>
          );
        })}

        <button
          type="button"
          aria-label={isHome ? "Novo lançamento" : "Voltar para o início (segure para lançar)"}
          title={isHome ? "Novo lançamento" : "Toque: início · Segure: novo lançamento"}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerLeave={clear}
          onPointerCancel={clear}
          onContextMenu={(e) => e.preventDefault()}
          className="press relative grid h-14 w-14 place-items-center rounded-full border bg-card/90 text-foreground shadow-card backdrop-blur transition-transform"
          style={{ transform: chooser ? "rotate(45deg)" : "none" }}
        >
          {chooser || isHome ? <Plus className="h-6 w-6" strokeWidth={2.4} /> : <Home className="h-5 w-5" strokeWidth={2.2} />}
        </button>
      </div>

      {txType && (
        <TransactionSheet
          trigger={<span className="hidden" />}
          defaultType={txType}
          open
          onOpenChange={(v) => { if (!v) setTxType(null); }}
        />
      )}

      <Dialog open={cardOpen} onOpenChange={setCardOpen}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle>
              Lançar na fatura de {monthNamesLong[Number(month.slice(5, 7)) - 1]?.toLowerCase() ?? ""}
            </DialogTitle>
          </DialogHeader>
          {cards.length > 0 && (
            <CardEntryForm
              cards={cards.map((c) => ({ id: c.id, name: c.name }))}
              defaultCardId={cards[0]!.id}
              month={month}
              onAdd={(entries) => entries.forEach(state.addCardEntry)}
              onDone={() => setCardOpen(false)}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function _UnusedChooserItem({
  icon, label, hint, tone, onClick,
}: {
  icon: React.ReactNode;
  label: string;
  hint: string;
  tone: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="press flex w-full items-center gap-3 rounded-2xl border bg-card px-4 py-3 text-left hover:bg-muted/40"
    >
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted/60 ${tone}`}>{icon}</span>
      <span className="min-w-0">
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
    </button>
  );
}
