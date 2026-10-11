import { useRef, useState, type ReactNode } from "react";
import { Check, Pencil, Undo2 } from "lucide-react";

const ACTIONS_WIDTH = 176;
const COMPLETE_WIDTH = 96;
const COMPLETE_THRESHOLD = 64;

/**
 * Linha com ações escondidas: arraste da direita para a esquerda para revelar.
 * Arrastando da esquerda para a direita, marca/desmarca como concluído.
 * No desktop, o hover também revela as ações.
 */
export function SwipeRow({
  actions,
  children,
  onSwipeRight,
  onSwipeLeft,
  done = false,
}: {
  actions?: ReactNode;
  children: ReactNode;
  onSwipeRight?: () => void;
  /** Quando definido, o arraste para a esquerda dispara esta ação em vez de revelar botões. */
  onSwipeLeft?: () => void;
  done?: boolean;
}) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number; base: number } | null>(null);
  const locked = useRef<"none" | "x" | "y">("none");
  const leftMax = onSwipeLeft ? COMPLETE_WIDTH : ACTIONS_WIDTH;

  function onPointerDown(e: React.PointerEvent) {
    if (e.pointerType === "mouse") return;
    start.current = { x: e.clientX, y: e.clientY, base: offset };
    locked.current = "none";
    setDragging(true);
  }

  function onPointerMove(e: React.PointerEvent) {
    if (!start.current) return;
    const dx = e.clientX - start.current.x;
    const dy = e.clientY - start.current.y;
    if (locked.current === "none") {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      locked.current = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    }
    if (locked.current !== "x") return;
    const max = onSwipeRight ? COMPLETE_WIDTH : 0;
    const raw = start.current.base + dx;
    // Resistência elástica além dos limites
    const rubber = (over: number) => over * 0.35;
    const next = raw > max ? max + rubber(raw - max) : raw < -leftMax ? -leftMax - rubber(-leftMax - raw) : raw;
    setOffset(next);
  }

  function onPointerUp() {
    if (!start.current) return;
    const released = offset;
    start.current = null;
    setDragging(false);
    if (onSwipeRight && released >= COMPLETE_THRESHOLD) {
      if (navigator.vibrate) navigator.vibrate(8);
      setOffset(window.innerWidth);
      window.setTimeout(() => { onSwipeRight(); setOffset(0); }, 260);
      return;
    }
    if (onSwipeLeft) {
      if (released <= -COMPLETE_THRESHOLD) {
        if (navigator.vibrate) navigator.vibrate(8);
        setOffset(-window.innerWidth);
        window.setTimeout(() => { onSwipeLeft(); setOffset(0); }, 260);
      } else setOffset(0);
      return;
    }
    setOffset(released < -ACTIONS_WIDTH / 2 ? -ACTIONS_WIDTH : 0);
  }


  const armed = offset >= COMPLETE_THRESHOLD;

  return (
    <li className="group relative overflow-hidden">
      {onSwipeRight && (
        <div
          className={`absolute inset-y-0 left-0 flex items-center pl-4 transition-colors ${
            armed ? "bg-income-soft" : "bg-muted/60"
          }`}
          style={{ width: COMPLETE_WIDTH }}
          aria-hidden
        >
          <span
            className={`h-8 w-8 grid place-items-center rounded-full transition-all ${
              armed ? "bg-income text-background scale-110" : "bg-card text-muted-foreground"
            }`}
          >
            {done ? <Undo2 className="h-4 w-4" /> : <Check className="h-4 w-4" />}
          </span>
        </div>
      )}
      {onSwipeLeft && (dragging || offset !== 0) ? (
        <div
          className={`absolute inset-y-0 right-0 flex items-center justify-end pr-4 transition-colors ${
            offset <= -COMPLETE_THRESHOLD ? "bg-muted" : "bg-muted/60"
          }`}
          style={{ width: COMPLETE_WIDTH }}
          aria-hidden
        >
          <span className="h-8 w-8 grid place-items-center rounded-full bg-card text-muted-foreground">
            <Pencil className="h-4 w-4" />
          </span>
        </div>
      ) : onSwipeLeft ? null : (
        <div
          className="absolute inset-y-0 right-0 flex items-center justify-end gap-1 pr-1 pl-6"
          style={{ width: ACTIONS_WIDTH }}
          onClick={() => setOffset(0)}
        >
          {actions}
        </div>
      )}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className={`relative ${onSwipeLeft && offset === 0 && !dragging ? "" : "bg-card"} ${dragging ? "" : "transition-transform duration-[420ms] ease-[cubic-bezier(0.34,1.4,0.5,1)]"} ${onSwipeLeft ? "" : "sm:group-hover:-translate-x-[176px]"}`}
        style={{ transform: `translateX(${offset}px)`, touchAction: "pan-y" }}
      >

        {children}
      </div>
    </li>
  );
}
