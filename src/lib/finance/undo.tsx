import { useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { RotateCcw } from "lucide-react";
import type { CardEntry, Transaction } from "./types";

/**
 * Aviso de desfazer: apenas um círculo pequeno com a seta de voltar, fixo no
 * centro direito da tela, com a cor de destaque (accent) de cada tema.
 */
function UndoBubble({ onUndo }: { onUndo: () => void }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-[90]">
      <button
        type="button"
        aria-label="Desfazer"
        title="Desfazer"
        onClick={onUndo}
        className="press pointer-events-auto absolute right-4 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-home-accent text-home-accent-foreground shadow-lg"
      >
        <RotateCcw className="h-5 w-5" />
      </button>
    </div>
  );
}

let active: { container: HTMLDivElement; root: Root; timer: number } | null = null;

function dismissUndoBubble() {
  if (!active) return;
  window.clearTimeout(active.timer);
  active.root.unmount();
  active.container.remove();
  active = null;
}

function showUndoToast(opts: { onUndo: () => void; duration: number }) {
  dismissUndoBubble();
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  active = { container, root, timer: 0 };
  root.render(<UndoBubble onUndo={() => { dismissUndoBubble(); opts.onUndo(); }} />);
  active.timer = window.setTimeout(dismissUndoBubble, opts.duration);
}

/** Some com o círculo quando a aba volta a ficar visível depois de muito tempo. */
function BubbleAutoDismiss() {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (!gone) return;
  }, [gone]);
  return null;
}

/**
 * Marca/desmarca um lançamento como concluído mostrando o círculo de desfazer.
 */
export function toggleDoneWithUndo(t: Transaction, toggle: (id: string) => void) {
  const wasDone = !!t.done;
  toggle(t.id);
  showUndoToast({
    onUndo: () => toggle(t.id),
    duration: 6000,
  });
}

export function removeTransactionsWithUndo(
  items: Transaction[],
  remove: (ids: string[]) => void,
  restore: (items: Transaction[]) => void,
) {
  if (items.length === 0) return;
  const snapshot = items.map((t) => ({ ...t, tags: t.tags ? [...t.tags] : undefined }));
  remove(snapshot.map((t) => t.id));
  showUndoToast({
    onUndo: () => restore(snapshot),
    duration: 7000,
  });
}

export function removeCardEntriesWithUndo(
  items: CardEntry[],
  remove: (ids: string[]) => void,
  restore: (items: CardEntry[]) => void,
) {
  if (items.length === 0) return;
  const snapshot = items.map((e) => ({ ...e }));
  remove(snapshot.map((e) => e.id));
  showUndoToast({
    onUndo: () => restore(snapshot),
    duration: 7000,
  });
}
