import { useEffect, useRef, useState, type ReactNode } from "react";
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
  swipeRightIcon,
  swipeRightLabel,
  done = false,
}: {
  actions?: ReactNode;
  children: ReactNode;
  onSwipeRight?: () => void;
  /** Quando definido, o arraste para a esquerda dispara esta ação em vez de revelar botões. */
  onSwipeLeft?: () => void;
  swipeRightIcon?: ReactNode;
  swipeRightLabel?: string;
  done?: boolean;
}) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [phase, setPhase] = useState<"idle" | "confirming" | "returning">("idle");
  const offsetRef = useRef(0);
  const busy = useRef(false);
  const timers = useRef<number[]>([]);
  const start = useRef<{ x: number; y: number; base: number } | null>(null);
  const locked = useRef<"none" | "x" | "y">("none");
  const leftMax = onSwipeLeft ? COMPLETE_WIDTH : ACTIONS_WIDTH;

  useEffect(() => () => timers.current.forEach(window.clearTimeout), []);

  function moveTo(value: number) {
    offsetRef.current = value;
    setOffset(value);
  }

  function later(callback: () => void, delay: number) {
    timers.current.push(window.setTimeout(callback, delay));
  }

  function onPointerDown(e: React.PointerEvent) {
    if (e.pointerType === "mouse" || busy.current) return;
    start.current = { x: e.clientX, y: e.clientY, base: offsetRef.current };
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
      if (locked.current === "x") e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (locked.current !== "x") return;
    const max = onSwipeRight ? COMPLETE_WIDTH : 0;
    const raw = start.current.base + dx;
    // Resistência elástica além dos limites
    const rubber = (over: number) => 36 * (1 - Math.exp(-over / 100));
    const next = raw > max ? max + rubber(raw - max) : raw < -leftMax ? -leftMax - rubber(-leftMax - raw) : raw;
    moveTo(next);
  }

  function onPointerUp(e: React.PointerEvent) {
    if (!start.current) return;
    const released = offsetRef.current;
    const horizontal = locked.current === "x";
    start.current = null;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (!horizontal) return;
    if (onSwipeRight && released >= COMPLETE_THRESHOLD) {
      busy.current = true;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!reduced) navigator.vibrate?.(12);
      setPhase("confirming");
      moveTo(COMPLETE_WIDTH);
      later(() => {
        setPhase("returning");
        moveTo(0);
        onSwipeRight();
        later(() => { busy.current = false; setPhase("idle"); }, reduced ? 0 : 560);
      }, reduced ? 0 : 360);
      return;
    }
    if (onSwipeLeft) {
      if (released <= -COMPLETE_THRESHOLD) {
        if (navigator.vibrate) navigator.vibrate(8);
        busy.current = true;
        moveTo(-window.innerWidth);
        later(() => { onSwipeLeft(); moveTo(0); busy.current = false; }, 420);
      } else moveTo(0);
      return;
    }
    moveTo(released < -ACTIONS_WIDTH / 2 ? -ACTIONS_WIDTH : 0);
  }

  function onPointerCancel() {
    start.current = null;
    locked.current = "none";
    setDragging(false);
    if (!busy.current) moveTo(0);
  }

  const armed = offset >= COMPLETE_THRESHOLD;

  return (
    <li className="swipe-row group relative overflow-hidden" data-swipe-phase={phase} data-swipe-armed={armed}>
      {onSwipeRight && (
        <div
          className={`swipe-complete-track absolute inset-y-0 left-0 flex items-center justify-center ${offset > 0 || phase === "confirming" ? "opacity-100" : "opacity-0"} ${done ? "text-home-accent" : "text-income"}`}
          style={{ width: COMPLETE_WIDTH }}
          aria-hidden
          title={swipeRightLabel}
        >
          <span
            className={`swipe-complete-icon relative h-9 w-9 grid place-items-center rounded-full ${armed ? (done ? "bg-home-accent text-home-accent-foreground" : "bg-income text-background") : "bg-card text-muted-foreground"}`}
          >
            {swipeRightIcon ?? (done ? <Undo2 className="h-4 w-4" /> : <Check className="h-4 w-4" />)}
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
          onClick={() => moveTo(0)}
        >
          {actions}
        </div>
      )}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onClickCapture={(e) => { if (busy.current) { e.preventDefault(); e.stopPropagation(); } }}
        className={`swipe-row-content relative ${onSwipeLeft && offset === 0 && !dragging ? "" : "bg-card"} ${dragging ? "swipe-dragging" : ""} ${onSwipeLeft ? "" : "sm:group-hover:-translate-x-[176px]"}`}
        style={{ transform: `translateX(${offset}px)`, touchAction: "pan-y" }}
      >

        {children}
      </div>
    </li>
  );
}
