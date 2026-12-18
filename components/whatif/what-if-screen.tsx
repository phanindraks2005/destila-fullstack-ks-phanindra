"use client";

import { useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { LoaderCircle, Plus, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/app/states";
import type { WhatIfOverride, WhatIfResult } from "@/lib/engine/types";
import type { WhatIfOptions } from "@/lib/server/views";
import { api } from "@/lib/ui/api";
import { addDays, day, monthName, pct, units } from "@/lib/ui/format";
import { WhatIfResultView, announceWhatIf } from "./result";
import { Card } from "@/components/app/card";

/** A change's text inside a sentence: part names and "The design…" lose their capital; PO ids and suppliers keep theirs. */
function inSentence(c: { id: string; text: string }): string {
  return /^(p|d)-/.test(c.id) ? c.text.charAt(0).toLowerCase() + c.text.slice(1) : c.text;
}

type Kind = "arrives" | "promise" | "approve" | "design" | "qc";

const KINDS: { id: Kind; label: string }[] = [
  { id: "arrives", label: "A part arrives on a date" },
  { id: "promise", label: "A supplier moves its promised date" },
  { id: "approve", label: "A PO is approved today" },
  { id: "design", label: "A product's design is approved today" },
  { id: "qc", label: "A delivery clears quality check today" },
];

interface Change {
  id: string;
  text: string;
  overrides: WhatIfOverride[];
}

/** Prefill from a link (from the drill-down): ?kind=arrives&po=PO-4827&date=2026-12-18 */
function fromLink(sp: URLSearchParams, o: WhatIfOptions): Change[] {
  const kind = sp.get("kind") as Kind | null;
  const date = sp.get("date") ?? addDays(o.asOf, 3);
  const po = o.pos.find((p) => p.poId === sp.get("po"));
  if (kind === "arrives" && po)
    return [
      {
        id: `a-${po.poId}`,
        text: `${po.poId} (${po.vendor}) arrives on ${day(date)}`,
        overrides: po.parts.map((p) => ({
          kind: "partArrives",
          rmCode: p.rmCode,
          soId: po.soId,
          date,
        })),
      },
    ];
  const part = o.parts.find((p) => p.rmCode === sp.get("part"));
  if (kind === "arrives" && part) {
    const so = sp.get("order") ?? undefined;
    return [
      {
        id: `p-${part.rmCode}-${so}`,
        text: `${part.name} arrives on ${day(date)}${so ? ` for ${so}` : ""}`,
        overrides: [{ kind: "partArrives", rmCode: part.rmCode, soId: so, date }],
      },
    ];
  }
  if (kind === "promise" && po)
    return [
      {
        id: `m-${po.poId}`,
        text: `${po.vendor} promises ${po.poId} for ${day(date)}`,
        overrides: [{ kind: "poPromisedDate", poId: po.poId, date }],
      },
    ];
  if (kind === "approve" && po)
    return [
      {
        id: `ap-${po.poId}`,
        text: `${po.poId} is approved today`,
        overrides: [{ kind: "poApproved", poId: po.poId }],
      },
    ];
  const fg = o.designs.find((d) => d.fgCode === sp.get("product"));
  if (kind === "design" && fg)
    return [
      {
        id: `d-${fg.fgCode}`,
        text: `The design of ${fg.name} is approved today`,
        overrides: [{ kind: "bomApproved", fgCode: fg.fgCode }],
      },
    ];
  return [];
}

export function WhatIfScreen({ options: o }: { options: WhatIfOptions }) {
  const sp = useSearchParams();
  const initial = useMemo(() => fromLink(new URLSearchParams(sp.toString()), o), [sp, o]);
  const [changes, setChanges] = useState<Change[]>(initial);
  // Keyboard focus never falls back to the page: after each action it moves to the next sensible control.
  const kindRef = useRef<HTMLSelectElement>(null);
  const runRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const focusNext = (f: () => HTMLElement | null | undefined) => requestAnimationFrame(() => f()?.focus());
  const [kind, setKind] = useState<Kind>((sp.get("kind") as Kind) ?? "arrives");
  const [target, setTarget] = useState("");
  const [order, setOrder] = useState("");
  const [date, setDate] = useState(addDays(o.asOf, 3));
  const [state, setState] = useState<{ status: "idle" } | { status: "loading" } | { status: "error"; message: string } | { status: "ok"; r: WhatIfResult; for: string }>({ status: "idle" });
  const orderName = useMemo(() => new Map(o.orders.map((x) => [x.soId, x.customer])), [o]);
  const orderLabel = (so: string) => (orderName.get(so) ? `${so}, ${orderName.get(so)}` : so);
  const key = changes.map((c) => c.id).join("|");

  const add = () => {
    let c: Change | null = null;
    const po = o.pos.find((p) => p.poId === target);
    if (kind === "arrives") {
      const part = o.parts.find((p) => p.rmCode === target);
      if (part)
        c = {
          id: `p-${part.rmCode}-${order}-${date}`,
          text: `${part.name} arrives on ${day(date)}${order ? ` for ${order}` : " for every order"}`,
          overrides: [
            {
              kind: "partArrives",
              rmCode: part.rmCode,
              soId: order || undefined,
              date,
            },
          ],
        };
    } else if (kind === "promise" && po)
      c = {
        id: `m-${po.poId}-${date}`,
        text: `${po.vendor} promises ${po.poId} for ${day(date)}`,
        overrides: [{ kind: "poPromisedDate", poId: po.poId, date }],
      };
    else if (kind === "approve" && po)
      c = {
        id: `ap-${po.poId}`,
        text: `${po.poId} (${po.vendor}) is approved today`,
        overrides: [{ kind: "poApproved", poId: po.poId }],
      };
    else if (kind === "design") {
      const d = o.designs.find((x) => x.fgCode === target);
      if (d)
        c = {
          id: `d-${d.fgCode}`,
          text: `The design of ${d.name} is approved today`,
          overrides: [{ kind: "bomApproved", fgCode: d.fgCode }],
        };
    } else if (kind === "qc") {
      const r = o.receipts.find((x) => x.receiptId === target);
      if (r)
        c = {
          id: `q-${r.receiptId}`,
          text: `${r.label} clears quality check today`,
          overrides: [{ kind: "qcCleared", receiptId: r.receiptId }],
        };
    }
    if (c && !changes.some((x) => x.id === c!.id)) setChanges([...changes, c]);
    setTarget("");
    focusNext(() => runRef.current);
  };
  const remove = (id: string) => {
    const i = changes.findIndex((x) => x.id === id);
    setChanges(changes.filter((x) => x.id !== id));
    focusNext(() => listRef.current?.querySelectorAll<HTMLButtonElement>("button")[i] ?? listRef.current?.querySelectorAll<HTMLButtonElement>("button")[i - 1] ?? kindRef.current);
  };

  const run = async () => {
    if (state.status === "loading") return;
    setState({ status: "loading" });
    try {
      setState({
        status: "ok",
        r: await api.whatIf(
          o.asOf,
          o.month,
          changes.flatMap((c) => c.overrides),
        ),
        for: key,
      });
    } catch (e) {
      setState({ status: "error", message: (e as Error).message });
    }
  };
  const reset = () => {
    setChanges([]);
    setState({ status: "idle" });
    window.history.replaceState(null, "", `?month=${o.month}&asOf=${o.asOf}`);
    focusNext(() => kindRef.current);
  };
  const result = state.status === "ok" && state.for === key ? state.r : null;
  const stale = state.status === "ok" && state.for !== key;

  const targets: { value: string; label: string }[] =
    kind === "arrives"
      ? o.parts.map((p) => ({ value: p.rmCode, label: p.name }))
      : kind === "promise"
        ? o.pos.map((p) => ({
            value: p.poId,
            label: `${p.poId}, ${p.vendor}: ${p.parts.map((x) => x.name.toLowerCase()).join(", ")} (promised ${day(p.promised)})`,
          }))
        : kind === "approve"
          ? o.pos
              .filter((p) => !p.approved)
              .map((p) => ({
                value: p.poId,
                label: `${p.poId}, ${p.vendor}: ${p.parts.map((x) => x.name.toLowerCase()).join(", ")}`,
              }))
          : kind === "design"
            ? o.designs.map((d) => ({ value: d.fgCode, label: d.name }))
            : o.receipts.map((r) => ({ value: r.receiptId, label: r.label }));
  const partOrders = kind === "arrives" ? (o.parts.find((p) => p.rmCode === target)?.orders ?? []) : [];
  const needsDate = kind === "arrives" || kind === "promise";

  return (
    <div className="grid grid-cols-12 gap-[14px] xl:gap-5">
      <section aria-labelledby="wi-head" className="col-span-12 grid grid-cols-1 items-end gap-x-10 gap-y-4 pb-2 lg:grid-cols-[auto_1fr]">
        <p className="num-hero tabular text-[96px]" data-testid="whatif-score">
          {pct(result ? result.after.score : o.score)}
        </p>
        <div className="max-w-[48rem] pb-2">
          <h1 id="wi-head" className="headline-v3 text-balance text-[34px] leading-[1.08] xl:text-[38px]">
            {result
              ? changes.length === 1
                ? `If ${inSentence(changes[0])}, ${monthName(o.month)} would be at ${pct(result.after.score)}.`
                : `With these ${changes.length} changes, ${monthName(o.month)} would be at ${pct(result.after.score)}.`
              : `What if something changes? ${monthName(o.month)} is at ${pct(o.score)} today.`}
          </h1>
          <p className="mt-3 text-[17px] leading-normal text-muted-foreground">
            {result
              ? `Today it is ${pct(result.before.score)}: about ${units(result.before.expectedUnits)} of ${units(o.plannedUnits)} units on time.`
              : `Pick a change below: a part arriving, a promise moving, an approval. The score is worked out again with only that changed.`}
          </p>
        </div>
      </section>

      <Card as="section" i={1} aria-labelledby="changes" className="col-span-12 xl:col-span-5">
        <h2 id="changes" className="text-[17px] font-bold">
          The change
        </h2>
        <div className="mt-4 space-y-4">
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="mono-label-sm text-faint">What happens</span>
            <select
              ref={kindRef}
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as Kind);
                setTarget("");
                setOrder("");
              }}
              className="h-10 rounded-[8px] border border-input bg-raised px-3 text-sm text-foreground"
            >
              {KINDS.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="mono-label-sm text-faint">{kind === "arrives" ? "Which part" : kind === "design" ? "Which product" : kind === "qc" ? "Which delivery" : "Which PO"}</span>
            <select value={target} onChange={(e) => setTarget(e.target.value)} className="h-10 rounded-[8px] border border-input bg-raised px-3 text-sm text-foreground" data-testid="whatif-target">
              <option value="">Choose…</option>
              {targets.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
            {targets.length === 0 && <span className="text-sm text-muted-foreground">Nothing of this kind is open on this date.</span>}
          </label>
          {kind === "arrives" && partOrders.length > 0 && (
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="mono-label-sm text-faint">For which order</span>
              <select value={order} onChange={(e) => setOrder(e.target.value)} className="h-10 rounded-[8px] border border-input bg-raised px-3 text-sm text-foreground">
                <option value="">Every order that needs it</option>
                {partOrders.map((so) => (
                  <option key={so} value={so}>
                    {orderLabel(so)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {needsDate && (
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="mono-label-sm text-faint">{kind === "arrives" ? "Arrives on" : "New promised date"}</span>
              <input type="date" value={date} min={o.asOf} onChange={(e) => setDate(e.target.value)} className="tabular h-10 w-56 rounded-[8px] border border-input bg-raised px-3 text-sm" />
            </label>
          )}
          <Button variant="outline" onClick={add} disabled={!target || (needsDate && !date)} className="h-10 text-sm">
            <Plus aria-hidden className="size-4" />
            Add this change
          </Button>
        </div>

        <h3 className="mt-6 border-t border-border pt-4 text-base font-bold">Changes to try together</h3>
        {changes.length === 0 ? (
          <p className="mt-1 text-sm text-muted-foreground">None yet. Add one above, or open a part or PO from the overview and use its What-if.</p>
        ) : (
          <ul ref={listRef} className="mt-2" data-testid="whatif-changes">
            {changes.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 border-t border-border py-2.5 text-sm first:border-t-0">
                {c.text}
                <button type="button" onClick={() => remove(c.id)} className="rounded-[8px] p-1.5 text-muted-foreground hover:bg-nav-active hover:text-foreground" aria-label={`Remove: ${c.text}`}>
                  <X aria-hidden className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-5 flex flex-wrap gap-3">
          <Button ref={runRef} onClick={run} disabled={!changes.length} aria-disabled={state.status === "loading" || undefined} className="h-10 px-4 text-sm">
            {state.status === "loading" && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
            Work out the new score
          </Button>
          <Button variant="ghost" onClick={reset} disabled={!changes.length && state.status === "idle"} className="h-10 text-sm">
            <RotateCcw aria-hidden className="size-4" />
            Reset
          </Button>
        </div>
      </Card>

      <Card as="section" i={2} aria-labelledby="result" className="col-span-12 xl:col-span-7">
        <h2 id="result" className="text-[17px] font-bold">
          The result
        </h2>
        <p className="sr-only" aria-live="polite">
          {state.status === "loading" ? "Working out the new score." : result ? announceWhatIf(result) : state.status === "error" ? state.message : ""}
        </p>
        <div className="mt-4">
          {state.status === "loading" && <p className="text-base text-muted-foreground">Working out the new score (a second or two)…</p>}
          {state.status === "error" && <ErrorState title="The new score could not be worked out" message={state.message} />}
          {result && <WhatIfResultView r={result} month={o.month} orderLabel={orderLabel} />}
          {stale && <p className="text-base text-muted-foreground">The changes are different now. Work out the new score again.</p>}
          {state.status === "idle" && <p className="text-base text-muted-foreground">The old score, the new score and the orders that gain will show here.</p>}
        </div>
      </Card>
    </div>
  );
}
