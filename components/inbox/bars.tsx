"use client";

import { Check, ChevronRight } from "lucide-react";
import { Initials } from "@/components/actions/bits";
import { cn } from "@/lib/utils";

export interface BarItem {
  key: string;
  label: React.ReactNode;
  /** The label as words, when `label` is not plain text (a badge). Defaults to `key`. */
  labelText?: string;
  /**
   * Words for screen readers after the visible text. The button is named by what it shows,
   * in the order it shows it (so a voice user can say what they see, WCAG 2.5.3), then this tail.
   */
  tail: string;
  /** Bar length, relative to the largest item. */
  measure: number;
  /** The number printed at the end of the bar. */
  value: string;
  /** A second, quieter number under it. */
  detail?: string;
  selected: boolean;
  /** A bar of a different look (e.g. the severity's own colour). */
  barClass?: string;
  /** Raw numbers for the end-to-end totals test. */
  raw?: { value: number; parts: number };
  /** A quieter line under the label (an owner's role), used by the owner cards. */
  sub?: string;
}

/**
 * A ranked list of horizontal bars, one series, labelled directly (no legend, D-048).
 * Every row is a toggle button that filters the list below: the number is the button.
 * Selected rows turn blue and show a tick (not colour alone).
 */
/** "Label, role: value, detail. Tail": the visible words in order, then the extra ones. */
const nameOf = (it: BarItem) => `${it.labelText ?? it.key}${it.sub ? `, ${it.sub}` : ""}: ${it.value}${it.detail ? `, ${it.detail}` : ""}. ${it.tail}`;

export function BarList({ items, onToggle, testId, compact = false }: { items: BarItem[]; onToggle: (key: string) => void; testId?: string; compact?: boolean }) {
  const max = Math.max(...items.map((i) => i.measure), 1);
  return (
    // One grid for the whole list (rows are subgrids), so every bar track has the same width
    // and the same value means the same length, however long a row's numbers are.
    <ul className={cn("grid gap-y-1", compact ? "grid-cols-[7rem_minmax(4rem,1fr)_auto]" : "grid-cols-[minmax(9rem,13rem)_minmax(6rem,1fr)_auto]")} data-testid={testId}>
      {items.map((it) => (
        <li key={it.key} className="col-span-3 grid grid-cols-subgrid">
          <button
            type="button"
            aria-pressed={it.selected}
            aria-label={nameOf(it)}
            onClick={() => onToggle(it.key)}
            data-key={it.key}
            data-value={it.raw?.value}
            data-parts={it.raw?.parts}
            className={cn(
              "group col-span-3 grid grid-cols-subgrid items-center gap-x-4 rounded-[6px] px-2 py-1.5 text-left transition-colors hover:bg-raised",
              it.selected && "bg-info-soft ring-1 ring-info/50 hover:bg-info-soft",
            )}
          >
            <span className="flex min-w-0 items-center gap-1.5 text-base leading-tight">
              {it.selected && <Check aria-hidden className="size-4 shrink-0 text-info" />}
              <span className="min-w-0">{it.label}</span>
            </span>{" "}
            <span aria-hidden className="h-4 w-full">
              <span
                className={cn("block h-full min-w-[3px] rounded-r-[4px] transition-colors", it.barClass ?? (it.selected ? "bg-seg-expected" : "bg-muted-foreground group-hover:bg-foreground"))}
                style={{ width: `${(it.measure / max) * 100}%` }}
              />
            </span>
            <span className="min-w-[5.5rem] text-right">
              <span className="tabular block text-base font-semibold">{it.value}</span>{" "}
              {it.detail && <span className="tabular block text-sm text-muted-foreground">{it.detail}</span>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * The seven stages as a pipeline, in the order a part moves through them (UI v2, D-059).
 * Each stage is a toggle button with its count; the thin bar under the count is its share
 * of the largest stage, so the eye finds the jam without reading every number.
 */
export function Pipeline({ items, onToggle, testId }: { items: BarItem[]; onToggle: (key: string) => void; testId?: string }) {
  const max = Math.max(...items.map((i) => i.measure), 1);
  return (
    <ol className="flex items-stretch gap-1 overflow-x-auto pb-1" data-testid={testId}>
      {items.map((it, i) => (
        <li key={it.key} className="flex min-w-[8.5rem] flex-1 items-stretch gap-1">
          <button
            type="button"
            aria-pressed={it.selected}
            aria-label={`${it.labelText ?? it.key}: ${it.value}${it.detail ? ` ${it.detail}` : ""}. ${it.tail}`}
            onClick={() => onToggle(it.key)}
            data-key={it.key}
            data-value={it.raw?.value}
            data-parts={it.raw?.parts}
            className={cn(
              "group flex w-full flex-col rounded-[8px] border border-border bg-raised/60 p-3 text-left transition-colors hover:border-hairline-strong hover:bg-raised",
              it.selected && "border-info bg-info-soft hover:bg-info-soft",
              it.measure === 0 && "border-dashed bg-transparent",
            )}
          >
            <span className="flex items-start gap-1.5 text-sm text-muted-foreground">
              <span className="min-h-[2.5rem] leading-tight">{it.label}</span>
              {it.selected && <Check aria-hidden className="ml-auto size-4 shrink-0 text-info" />}
            </span>{" "}
            <span className={cn("tabular mt-2 font-display text-[2rem] font-semibold leading-none", it.measure === 0 && "text-muted-foreground")}>{it.value}</span>{" "}
            {it.detail && <span className="tabular mt-1 text-sm text-muted-foreground">{it.detail}</span>}
            <span aria-hidden className="mt-3 block h-1.5 w-full rounded-full bg-muted">
              <span className={cn("block h-full rounded-full", it.selected ? "bg-seg-expected" : "bg-seg-risk")} style={{ width: `${(it.measure / max) * 100}%` }} />
            </span>
          </button>
          {i < items.length - 1 && <ChevronRight aria-hidden className="size-4 shrink-0 self-center text-muted-foreground" />}
        </li>
      ))}
    </ol>
  );
}

/** One card per person (UI v2): initials, role, the value they hold up, a bar against the largest. */
export function OwnerCards({ items, onToggle, testId }: { items: BarItem[]; onToggle: (key: string) => void; testId?: string }) {
  const max = Math.max(...items.map((i) => i.measure), 1);
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3" data-testid={testId}>
      {items.map((it) => (
        <li key={it.key} className="flex">
          <button
            type="button"
            aria-pressed={it.selected}
            aria-label={nameOf(it)}
            onClick={() => onToggle(it.key)}
            data-key={it.key}
            data-value={it.raw?.value}
            data-parts={it.raw?.parts}
            className={cn(
              "group flex w-full flex-col rounded-[8px] border border-border bg-raised/60 p-4 text-left transition-colors hover:border-hairline-strong hover:bg-raised",
              it.selected && "border-info bg-info-soft hover:bg-info-soft",
            )}
          >
            <span className="flex items-center gap-3">
              <Initials name={it.key} />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block font-semibold">{it.label}</span> {it.sub && <span className="block text-sm text-muted-foreground">{it.sub}</span>}
              </span>
              {it.selected && <Check aria-hidden className="size-4 shrink-0 text-info" />}
            </span>{" "}
            <span className="mt-3 flex items-baseline justify-between gap-3">
              <span className="tabular font-display text-2xl font-semibold leading-none">{it.value}</span>{" "}
              {it.detail && <span className="tabular text-sm text-muted-foreground">{it.detail}</span>}
            </span>
            <span aria-hidden className="mt-2 block h-1.5 w-full rounded-full bg-muted">
              <span className={cn("block h-full rounded-full", it.selected ? "bg-seg-expected" : "bg-muted-foreground")} style={{ width: `${(it.measure / max) * 100}%` }} />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
