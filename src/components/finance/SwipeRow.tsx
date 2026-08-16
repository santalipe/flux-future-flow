import { useRef, useState, type ReactNode } from "react";

const ACTIONS_WIDTH = 132;

/**
 * Linha com ações escondidas: arraste da direita para a esquerda para revelar.
 * No desktop, o hover também revela.
 */
export function SwipeRow({ actions, children }: { actions: ReactNode; children: ReactNode }) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number; base: number } | null>(null);
  const locked = useRef<"none" | "x" | "y">("none");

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
    const next = Math.max(-ACTIONS_WIDTH, Math.min(0, start.current.base + dx));
    setOffset(next);
  }

  function onPointerUp() {
    if (!start.current) return;
    start.current = null;
    setDragging(false);
    setOffset((o) => (o < -ACTIONS_WIDTH / 2 ? -ACTIONS_WIDTH : 0));
  }

  return (
    <li className="group relative overflow-hidden">
      <div
        className="absolute inset-y-0 right-0 flex items-center gap-1 pr-3 pl-2"
        style={{ width: ACTIONS_WIDTH }}
        onClick={() => setOffset(0)}
      >
        {actions}
      </div>
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className={`relative bg-card ${dragging ? "" : "transition-transform duration-200 ease-out"} sm:group-hover:-translate-x-[132px]`}
        style={{ transform: `translateX(${offset}px)`, touchAction: "pan-y" }}
      >
        {children}
      </div>
    </li>
  );
}
