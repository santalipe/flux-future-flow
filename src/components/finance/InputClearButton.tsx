import { useEffect, useState } from "react";
import { X } from "lucide-react";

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

  useEffect(() => {
    const onIn = (e: FocusEvent) => setField(isClearable(e.target) ? e.target : null);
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
    const tick = () => {
      setRect(field.getBoundingClientRect());
      setHasValue(field.value.length > 0);
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [field]);

  if (!field || !rect || !hasValue || rect.width < 48) return null;

  const clear = () => {
    const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(field, "");
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.focus();
  };

  const size = 20;
  const top = field instanceof HTMLTextAreaElement ? rect.top + 6 : rect.top + rect.height / 2 - size / 2;
  return (
    <button
      type="button"
      aria-label="Apagar"
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
      onClick={clear}
      style={{ position: "fixed", top, left: rect.right - size - 6, width: size, height: size, zIndex: 2147483000 }}
      className="grid place-items-center rounded-full bg-muted-foreground/25 text-foreground/70 backdrop-blur-sm"
    >
      <X className="h-3 w-3" />
    </button>
  );
}
