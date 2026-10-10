import { createRoot, type Root } from "react-dom/client";
import { useState } from "react";
import { RotateCcw } from "lucide-react";
import type { CardEntry, Transaction } from "./types";

const LEAVE_MS = 340;

/**
 * Aviso de desfazer: círculo pequeno com a seta de voltar, fixo no centro
 * direito da tela. Animação divertida: pulinho elástico na entrada, brilho
 * pulsante, balançinho da seta e giro para trás ao desfazer.
 */
function UndoBubble({ onUndo }: { onUndo: () => void }) {
  const [leaving, setLeaving] = useState(false);
  return (
    <div className="pointer-events-none fixed inset-0 z-[90]">
      <div className="absolute right-4 top-1/2 -translate-y-1/2">
        <button
          type="button"
          aria-label="Desfazer"
          title="Desfazer"
          onClick={() => {
            if (leaving) return;
            setLeaving(true);
            window.setTimeout(onUndo, LEAVE_MS);
          }}
          className={`press pointer-events-auto relative grid h-11 w-11 place-items-center overflow-visible rounded-full bg-home-accent text-home-accent-foreground shadow-lg undo-bubble${leaving ? " undo-bubble-leaving" : ""}`}
        >
          <RotateCcw className="undo-bubble-icon h-5 w-5" />
        </button>
      </div>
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
