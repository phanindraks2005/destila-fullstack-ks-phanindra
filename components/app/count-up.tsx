"use client";

import { animate, useReducedMotion } from "framer-motion";
import { useLayoutEffect, useRef } from "react";
import { signedUnits, units } from "@/lib/ui/format";

const FORMATS = {
  units: (n: number) => units(n),
  pct: (v: number) => `${(v * 100).toFixed(1)}%`,
  signed: (n: number) => signedUnits(n),
} as const;
export type CountFormat = keyof typeof FORMATS;

/**
 * A number that counts up to its value once, and glides when the value changes
 * (month switch). Screen readers and tests get the final value straight away.
 */
export function CountUp({ value, as = "units", className, duration = 0.9 }: { value: number; as?: CountFormat; className?: string; duration?: number }) {
  const format = FORMATS[as];
  const ref = useRef<HTMLSpanElement>(null);
  const from = useRef(0);
  const reduce = useReducedMotion();

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce) {
      el.textContent = format(value);
      from.current = value;
      return;
    }
    const controls = animate(from.current, value, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => (el.textContent = format(v)),
    });
    from.current = value;
    return () => controls.stop();
  }, [value, format, reduce, duration]);

  return (
    <span className={className} data-value={value}>
      <span aria-hidden ref={ref}>
        {format(value)}
      </span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}
