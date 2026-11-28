import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { createPortal } from "react-dom";
import { scrollFieldIntoView } from "@/lib/use-keyboard-inset";

const TEXT_TYPES = new Set(["", "text", "search", "tel", "number", "email", "url"]);

type Field = HTMLInputElement | HTMLTextAreaElement;

function isClearable(el: EventTarget | null): el is Field {
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
  if (el instanceof HTMLInputElement) {
    return el.dataset.inputClear !== "false" && TEXT_TYPES.has((el.getAttribute("type") ?? "").toLowerCase()) && !el.readOnly && !el.disabled;
  }
  return false;
}

type Item = { field: Field; top: number; left: number; host: HTMLElement };

const SIZE = 20;

/** Mostra um pequeno "x" em todo campo com texto/valor, mesmo sem foco. Tocar apaga e abre o teclado. */
export function InputClearButton() {
  const [items, setItems] = useState<Item[]>([]);

  useEffect(() => {
    let raf = 0;
    let last = "";
    const probes = new Map<HTMLElement, HTMLDivElement>();
    const originOf = (host: HTMLElement) => {
      if (host === document.body) return { x: 0, y: 0 };
      let pr = probes.get(host);
      if (!pr || !pr.isConnected) {
        pr = document.createElement("div");
        pr.style.cssText = "position:fixed;top:0;left:0;width:0;height:0;pointer-events:none";
        host.appendChild(pr);
        probes.set(host, pr);
      }
      const o = pr.getBoundingClientRect();
      return { x: o.left, y: o.top };
    };
    const tick = () => {
      const next: Item[] = [];
      const vh = window.innerHeight;
      document.querySelectorAll<Field>("input, textarea").forEach((field) => {
        if (!isClearable(field) || field.value.length === 0) return;
        const r = field.getBoundingClientRect();
        if (r.width < 48 || r.height === 0 || r.bottom < 0 || r.top > vh) return;
        // Só campos realmente visíveis (não cobertos por uma janela aberta).
        const hit = document.elementFromPoint(r.left + Math.min(12, r.width / 2), r.top + r.height / 2);
        if (!hit || (hit !== field && !field.contains(hit))) return;
        const host = (field.closest('[role="dialog"],[role="alertdialog"],[data-vaul-drawer]') as HTMLElement | null) ?? document.body;
        const o = originOf(host);
        const top = field instanceof HTMLTextAreaElement ? r.top + 6 : r.top + r.height / 2 - SIZE / 2;
        next.push({ field, host, top: top - o.y, left: r.right - SIZE - 6 - o.x });
      });
      const sig = next.map((n) => `${n.top|0},${n.left|0}`).join(";");
      if (sig !== last) { last = sig; setItems(next); }
      raf = requestAnimationFrame(tick);
    };
    tick();
    const onIn = (e: FocusEvent) => { if (isClearable(e.target)) scrollFieldIntoView(e.target as Field); };
    document.addEventListener("focusin", onIn);
    return () => {
      cancelAnimationFrame(raf);
      probes.forEach((p) => p.remove());
      document.removeEventListener("focusin", onIn);
    };
  }, []);

  const clear = (field: Field) => {
    const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(field, "");
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.focus();
    try { field.setSelectionRange?.(0, 0); } catch { /* type=number */ }
    scrollFieldIntoView(field);
  };

  return (
    <>
      {items.map((it, i) => createPortal(
        <button
          key={i}
          type="button"
          aria-label="Apagar"
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          onTouchStart={(e) => e.stopPropagation()}
          data-input-clear
          onClick={(e) => { e.stopPropagation(); clear(it.field); }}
          style={{ position: "fixed", top: it.top, left: it.left, pointerEvents: "auto", width: SIZE, height: SIZE, zIndex: 2147483000 }}
          className="grid place-items-center rounded-full bg-muted-foreground/25 text-foreground/70 backdrop-blur-sm"
        >
          <X className="h-3 w-3" />
        </button>,
        it.host,
        `clear-${i}`,
      ))}
    </>
  );
}
