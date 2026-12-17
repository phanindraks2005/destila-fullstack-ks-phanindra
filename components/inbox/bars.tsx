"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export interface BarItem {
  key: string;
  label: React.ReactNode;
  /** Words for screen readers (label + numbers). */
  name: string;
  /** Bar length, relative to the largest item. */
  measure: number;
  /** The number printed at the end of the bar. */
  value: React.ReactNode;
  /** A second, quieter number under it. */
  detail?: React.ReactNode;
  selected: boolean;
  /** A bar of a different look (e.g. the severity's own colour). */
  barClass?: string;
  /** Raw numbers for the end-to-end totals test. */
  raw?: { value: number; parts: number };
}

/**
 * A ranked list of horizontal bars, one series, labelled directly (no legend, D-048).
 * Every row is a toggle button that filters the list below: the number is the button.
 * Selected rows turn blue and show a tick (not colour alone).
 */
export function BarList({ items, onToggle, testId }: { items: BarItem[]; onToggle: (key: string) => void; testId?: string }) {
  const max = Math.max(...items.map((i) => i.measure), 1);
  return (
    // One grid for the whole list (rows are subgrids), so every bar track has the same width
    // and the same value means the same length, however long a row's numbers are.
    <ul className="grid grid-cols-[minmax(9rem,13rem)_1fr_auto] gap-y-1" data-testid={testId}>
      {items.map((it) => (
        <li key={it.key} className="col-span-3 grid grid-cols-subgrid">
          <button
            type="button"
            aria-pressed={it.selected}
            aria-label={it.name}
            onClick={() => onToggle(it.key)}
            data-key={it.key}
            data-value={it.raw?.value}
            data-parts={it.raw?.parts}
            className={cn(
              "group col-span-3 grid grid-cols-subgrid items-center gap-x-4 rounded-[6px] px-2 py-1.5 text-left transition-colors hover:bg-muted",
              it.selected && "bg-info-soft hover:bg-info-soft",
            )}
          >
            <span className="flex min-w-0 items-center gap-1.5 text-base leading-tight">
              {it.selected && <Check aria-hidden className="size-4 shrink-0 text-info" />}
              <span className="min-w-0">{it.label}</span>
            </span>
            <span aria-hidden className="h-4 w-full">
              <span
                className={cn("block h-full min-w-[3px] rounded-r-[4px] transition-colors", it.barClass ?? (it.selected ? "bg-info" : "bg-foreground/70 group-hover:bg-foreground"))}
                style={{ width: `${(it.measure / max) * 100}%` }}
              />
            </span>
            <span className="min-w-[5.5rem] text-right">
              <span className="tabular block text-base font-semibold">{it.value}</span>
              {it.detail && <span className="tabular block text-sm text-muted-foreground">{it.detail}</span>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
