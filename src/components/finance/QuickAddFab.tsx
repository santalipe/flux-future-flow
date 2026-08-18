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
    if (isHome) {
      setChooser(true);
      return;
    }
    if (!longPressed.current) void router.navigate({ to: "/" });
  };

  return (
    <>
      <button
        type="button"
        aria-label={isHome ? "Novo lançamento" : "Voltar para o início (segure para lançar)"}
        title={isHome ? "Novo lançamento" : "Toque: início · Segure: novo lançamento"}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerLeave={clear}
        onPointerCancel={clear}
        onContextMenu={(e) => e.preventDefault()}
        className="press fixed bottom-[max(env(safe-area-inset-bottom),20px)] right-5 z-40 grid h-14 w-14 place-items-center rounded-full border bg-card/90 text-foreground shadow-card backdrop-blur"
      >
        {isHome ? <Plus className="h-6 w-6" strokeWidth={2.4} /> : <Home className="h-5 w-5" strokeWidth={2.2} />}
      </button>

      <Dialog open={chooser} onOpenChange={setChooser}>
        <DialogContent className="max-w-sm rounded-3xl">
          <DialogHeader>
            <DialogTitle>O que você quer lançar?</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <ChooserItem
              icon={<TrendingUp className="h-5 w-5" />}
              tone="text-income"
              label="Receita"
              hint="Entrada prevista"
              onClick={() => { setChooser(false); setTxType("receita"); }}
            />
            <ChooserItem
              icon={<TrendingDown className="h-5 w-5" />}
              tone="text-expense"
              label="Despesa"
              hint="Saída prevista"
              onClick={() => { setChooser(false); setTxType("despesa"); }}
            />
            {cards.length > 0 && (
              <ChooserItem
                icon={<CreditCard className="h-5 w-5" />}
                tone="text-info"
                label="Despesa de cartão"
                hint={`Fatura de ${monthNamesLong[Number(month.slice(5, 7)) - 1]?.toLowerCase() ?? ""}`}
                onClick={() => { setChooser(false); setCardOpen(true); }}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>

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

function ChooserItem({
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
