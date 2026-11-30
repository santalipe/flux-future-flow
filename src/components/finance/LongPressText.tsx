import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const LONG_PRESS_MS = 480;
const MOVE_TOLERANCE_PX = 6;

/** Texto em uma linha que pode ser lido por inteiro com um toque prolongado. */
export function LongPressText({ text, className }: { text: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const timer = useRef<number | null>(null);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const suppressClick = useRef(false);
  const clickBlockCleanup = useRef<(() => void) | null>(null);

  const cancel = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    origin.current = null;
  };

  const clearClickBlock = () => {
    clickBlockCleanup.current?.();
    clickBlockCleanup.current = null;
  };

  // Ao abrir a janela, o clique de encerramento pode mudar de alvo e fechar o
  // popup ou acionar a linha. Bloqueia só esse clique, sem afetar a janela.
  const blockRowClick = () => {
    clearClickBlock();
    const onClick = (event: MouseEvent) => {
      const insidePopup = event.composedPath().some(
        (node) => node instanceof Element && node.hasAttribute("data-long-press-dialog"),
      );
      clearClickBlock();
      if (insidePopup) return;
      event.preventDefault();
      event.stopPropagation();
    };
    const timeout = window.setTimeout(clearClickBlock, 1200);
    const cleanup = () => {
      window.clearTimeout(timeout);
      window.removeEventListener("click", onClick, true);
    };
    clickBlockCleanup.current = cleanup;
    window.addEventListener("click", onClick, true);
  };

  useEffect(() => () => {
    cancel();
    clearClickBlock();
  }, []);

  return (
    <>
      <span
        className={cn("inline-block max-w-full truncate align-bottom select-none [-webkit-touch-callout:none]", className)}
        title={text}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          cancel();
          clearClickBlock();
          suppressClick.current = false;
          origin.current = { x: event.clientX, y: event.clientY };
          timer.current = window.setTimeout(() => {
            timer.current = null;
            origin.current = null;
            suppressClick.current = true;
            blockRowClick();
            if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) navigator.vibrate?.(8);
            setOpen(true);
          }, LONG_PRESS_MS);
        }}
        onPointerMove={(event) => {
          const start = origin.current;
          if (!start) return;
          if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > MOVE_TOLERANCE_PX) cancel();
        }}
        onPointerUp={cancel}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
        onContextMenu={(event) => event.preventDefault()}
        onClickCapture={(event) => {
          if (!suppressClick.current) return;
          event.preventDefault();
          event.stopPropagation();
          suppressClick.current = false;
        }}
      >
        {text}
      </span>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          data-long-press-dialog
          className="z-[100] w-[calc(100%-2rem)] max-w-md rounded-3xl p-5"
          onClick={(event) => event.stopPropagation()}
          onPointerDown={(event) => event.stopPropagation()}
          onPointerUp={(event) => event.stopPropagation()}
        >
          <DialogHeader className="pr-7 text-left">
            <DialogTitle className="sr-only">Texto completo</DialogTitle>
            <DialogDescription className="whitespace-pre-wrap break-words text-base leading-relaxed text-foreground [overflow-wrap:anywhere]">
              {text}
            </DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    </>
  );
}
