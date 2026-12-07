import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Keep opened content mounted so height can animate in both directions. */
export function SmoothDisclosure({ open, children, className }: {
  open: boolean;
  children: ReactNode;
  className?: string;
}) {
  const [visited, setVisited] = useState(open);
  if (open && !visited) setVisited(true);

  return (
    <div className={cn("smooth-disclosure", className)} data-open={open} aria-hidden={!open} inert={!open}>
      <div className="smooth-disclosure-clip">
        <div className="smooth-disclosure-body">{visited ? children : null}</div>
      </div>
    </div>
  );
}