import type { ChangeEvent, FocusEvent } from "react";
import { onlyDigits } from "@/lib/finance/calc";
import { scrollFieldIntoView } from "@/lib/use-keyboard-inset";
import { cn } from "@/lib/utils";

/** Campo numérico compacto: sem botão de apagar sobre o valor e limpo ao receber foco. */
export function CompactNumberInput({
  value,
  onChange,
  min = 1,
  max = 99,
  className,
  "aria-label": ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  min?: number;
  max?: number;
  className?: string;
  "aria-label": string;
}) {
  const normalize = () => {
    const parsed = Number(value);
    const next = Number.isFinite(parsed) && value !== ""
      ? Math.max(min, Math.min(max, Math.trunc(parsed)))
      : min;
    onChange(String(next));
  };

  const handleFocus = (event: FocusEvent<HTMLInputElement>) => {
    onChange("");
    scrollFieldIntoView(event.currentTarget);
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onChange(onlyDigits(event.target.value).slice(0, 3));
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      autoComplete="off"
      data-input-clear="false"
      aria-label={ariaLabel}
      value={value}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={normalize}
      className={cn(
        "w-12 rounded-lg border bg-background py-1 text-center text-sm tabular-nums outline-none focus:ring-2 focus:ring-ring",
        className,
      )}
    />
  );
}
