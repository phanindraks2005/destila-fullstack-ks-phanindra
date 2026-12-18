"use client";

import Link from "next/link";
import { useState, useRef } from "react";
import { FlaskConical, LoaderCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/app/states";
import type { WhatIfOverride, WhatIfResult } from "@/lib/engine/types";
import { api } from "@/lib/ui/api";
import { href } from "@/lib/ui/params";
import { WhatIfResultView, announceWhatIf } from "./result";

export interface WhatIfChoice {
  id: string;
  /** "What if it arrives on", "Move the promised date to", "Approve this PO". */
  label: string;
  needsDate: boolean;
  build: (date: string) => WhatIfOverride[];
  /** Prefill for the full What-if page. */
  link: Record<string, string>;
}

/** A small what-if inside the drill-down: pick a change, see old score, new score, change. */
export function WhatIfInline({ asOf, month, choices, defaultDate, orderLabel }: { asOf: string; month: string; choices: WhatIfChoice[]; defaultDate: string; orderLabel?: (so: string) => string }) {
  const [choiceId, setChoiceId] = useState(choices[0]?.id);
  const [date, setDate] = useState(defaultDate);
  const [state, setState] = useState<{ status: "idle" } | { status: "loading" } | { status: "error"; message: string } | { status: "ok"; r: WhatIfResult }>({ status: "idle" });
  const runRef = useRef<HTMLButtonElement>(null);
  const choice = choices.find((c) => c.id === choiceId) ?? choices[0];
  if (!choice) return null;

  const run = async () => {
    if (state.status === "loading") return;
    setState({ status: "loading" });
    try {
      setState({
        status: "ok",
        r: await api.whatIf(asOf, month, choice.build(date)),
      });
    } catch (e) {
      setState({ status: "error", message: (e as Error).message });
    }
  };

  return (
    <section aria-label="What if" className="rounded-xl border border-border bg-raised/60 p-5">
      <h3 className="flex items-center gap-2 text-lg font-semibold">
        <FlaskConical aria-hidden className="size-5 text-muted-foreground" />
        What if…
      </h3>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        {choices.length > 1 && (
          <label className="flex flex-col gap-1 text-sm text-muted-foreground">
            Change
            <select
              value={choice.id}
              onChange={(e) => {
                setChoiceId(e.target.value);
                setState({ status: "idle" });
              }}
              className="rounded-[6px] border border-input bg-background px-2 py-2 text-base text-foreground"
            >
              {choices.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        )}
        {choices.length === 1 && <p className="pb-2 text-base">{choice.label}</p>}
        {choice.needsDate && (
          <label className="flex flex-col gap-1 text-sm text-muted-foreground">
            Date
            <input type="date" value={date} min={asOf} onChange={(e) => setDate(e.target.value)} className="tabular rounded-[6px] border border-input bg-background px-2 py-1.5 text-base text-foreground" />
          </label>
        )}
        <Button ref={runRef} onClick={run} disabled={choice.needsDate && !date} aria-disabled={state.status === "loading" || undefined} className="h-10 px-4 text-base">
          {state.status === "loading" ? <LoaderCircle aria-hidden className="size-4 animate-spin" /> : null}
          Work out the new score
        </Button>
        {state.status === "ok" && (
          <Button
            variant="ghost"
            onClick={() => {
              setState({ status: "idle" });
              // Reset disappears once pressed; keep keyboard focus on the form.
              requestAnimationFrame(() => runRef.current?.focus());
            }}
            className="h-10 text-base"
          >
            <RotateCcw aria-hidden className="size-4" />
            Reset
          </Button>
        )}
      </div>
      <p className="sr-only" aria-live="polite">
        {state.status === "loading" ? "Working out the new score." : state.status === "ok" ? announceWhatIf(state.r) : state.status === "error" ? state.message : ""}
      </p>
      <div className="mt-4">
        {state.status === "loading" && <p className="text-base text-muted-foreground">Working out the new score (a second or two)…</p>}
        {state.status === "error" && <ErrorState title="The new score could not be worked out" message={state.message} />}
        {state.status === "ok" && <WhatIfResultView r={state.r} month={month} size="sm" orderLabel={orderLabel} />}
      </div>
      <Link href={href("/what-if", { asOf, month }, { ...choice.link, date: choice.needsDate ? date : undefined })} className="mt-3 inline-block text-base text-info underline-offset-4 hover:underline">
        Open in the What-if screen
      </Link>
    </section>
  );
}
