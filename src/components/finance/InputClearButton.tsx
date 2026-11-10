import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { createPortal } from "react-dom";
import { scrollFieldIntoView } from "@/lib/use-keyboard-inset";

const TEXT_TYPES = new Set(["", "text", "search", "tel", "number", "email", "url"]);

type Field = HTMLInputElement | HTMLTextAreaElement;

function isClearable(el: EventTarget | null): el is Field {
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
  if (el instanceof HTMLInputElement) {
    return TEXT_TYPES.has((el.getAttribute("type") ?? "").toLowerCase()) && !el.readOnly && !el.disabled;
  }
  return false;
}

/** Mostra um pequeno "x" no campo focado para apagar o texto/valor. Vale para todos os inputs do app. */
export function InputClearButton() {
  const [field, setField] = useState<Field | null>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [hasValue, setHasValue] = useState(false);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [origin, setOrigin] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const onIn = (e: FocusEvent) => {
      const ok = isClearable(e.target);
      setField(ok ? (e.target as Field) : null);
      if (ok) scrollFieldIntoView(e.target as Field);
    };
    const onOut = () => setTimeout(() => {
      if (!isClearable(document.activeElement)) setField(null);
    }, 0);
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => {
      document.removeEventListener("focusin", onIn);
      document.removeEventListener("focusout", onOut);
    };
  }, []);

  useEffect(() => {
    if (!field) return;
    let raf = 0;
    // Renderiza dentro da janela/folha aberta: fora dela o toque é bloqueado ou fecha a janela.
    const container = (field.closest('[role="dialog"],[role="alertdialog"],[data-vaul-drawer]') as HTMLElement | null) ?? document.body;
    setHost(container);
    const probe = document.createElement("div");
    probe.style.cssText = "position:fixed;top:0;left:0;width:0;height:0;pointer-events:none";
    container.appendChild(probe);
    const tick = () => {
      const o = probe.getBoundingClientRect();
      setOrigin((p) => (p.x === o.left && p.y === o.top ? p : { x: o.left, y: o.top }));
      setRect(field.getBoundingClientRect());
      setHasValue(field.value.length > 0);
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => { cancelAnimationFrame(raf); probe.remove(); };
  }, [field]);

  if (!field || !rect || !host || !hasValue || rect.width < 48) return null;

  const clear = () => {
    const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(field, "");
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.focus({ preventScroll: true });
    try { field.setSelectionRange?.(0, 0); } catch { /* type=number */ }
    scrollFieldIntoView(field);
  };

  const size = 20;
  const top = field instanceof HTMLTextAreaElement ? rect.top + 6 : rect.top + rect.height / 2 - size / 2;
  return createPortal(
    <button
      type="button"
      aria-label="Apagar"
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
      onTouchStart={(e) => e.stopPropagation()}
      data-input-clear
      onClick={clear}
      style={{ position: "fixed", top: top - origin.y, left: rect.right - size - 6 - origin.x, pointerEvents: "auto", width: size, height: size, zIndex: 2147483000 }}
      className="grid place-items-center rounded-full bg-muted-foreground/25 text-foreground/70 backdrop-blur-sm"
    >
      <X className="h-3 w-3" />
    </button>,
    host,
  );
}
