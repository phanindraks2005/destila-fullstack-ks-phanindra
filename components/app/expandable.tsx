"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

const CLAMP = { 1: "line-clamp-1", 2: "line-clamp-2", 3: "line-clamp-3" } as const;

/**
 * Text clamped to a few lines with a "Show more" button when (and only when) it is cut off.
 * Nothing is ever cut with no way to read the rest (Phase 5 review). The full text stays in
 * the DOM, so screen readers and search read all of it either way.
 */
export function Expandable({ children, lines = 2, className }: { children: React.ReactNode; lines?: 1 | 2 | 3; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => {
      if (!open) setCut(el.scrollHeight > el.clientHeight + 1);
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open, children]);

  return (
    <div className={className}>
      <p ref={ref} className={cn(!open && CLAMP[lines])}>
        {children}
      </p>
      {(cut || open) && (
        <button
          type="button"
          aria-expanded={open}
          onClick={(e) => {
            e.stopPropagation();
            setOpen((o) => !o);
          }}
          className="mt-1 inline-flex items-center gap-1 rounded-sm text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          {open ? "Show less" : "Show more"}
          {open ? <ChevronUp aria-hidden className="size-4" /> : <ChevronDown aria-hidden className="size-4" />}
        </button>
      )}
    </div>
  );
}
