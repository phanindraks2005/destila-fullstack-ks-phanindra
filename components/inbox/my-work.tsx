"use client";

import { useState } from "react";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { byUrgency, callFirst, SEVERITIES, totals, type InboxRow } from "@/lib/inbox/model";
import { STAGE_SHORT, crore } from "@/lib/inbox/summary";
import { plural, units } from "@/lib/ui/format";
import { cn } from "@/lib/utils";
import { SEVERITY } from "./severity";
import { scoreHref, scoreName } from "./tree";

const CALLS_SHOWN = 5;
const URGENT_SHOWN = 10;

function MoreButton({ open, onClick, more }: { open: boolean; onClick: () => void; more: string }) {
  return (
    <button type="button" aria-expanded={open} onClick={onClick} className="mt-2 inline-flex items-center gap-1 rounded-sm text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
      {open ? "Show fewer" : more}
      {open ? <ChevronUp aria-hidden className="size-3.5" /> : <ChevronDown aria-hidden className="size-3.5" />}
    </button>
  );
}

/**
 * "Call first" (D-047; docs/design-v3/InboxBuyer.dc.html): the owner's suppliers by value of the
 * products waiting on them (each product once per supplier). The first is outlined in lime: the
 * call to make. Each card narrows the urgent list to that supplier.
 */
export function CallFirst({ rows, onPick, picked = [] }: { rows: InboxRow[]; onPick?: (vendor: string) => void; picked?: string[] }) {
  const calls = callFirst(rows);
  const [all, setAll] = useState(false);
  const shown = all ? calls : calls.slice(0, CALLS_SHOWN);
  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="call-first" className="text-[17px] font-bold">
          Call first
        </h2>
        <span className="text-xs text-faint">by value of products waiting</span>
      </div>
      {calls.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No supplier to call: none of these problems has a PO with a supplier yet.</p>
      ) : (
        <>
          {/* One card per row beside the list (from 1,400 px). Two per row only between sm and 1,400 px, where
              the list sits below. A closed range: Tailwind emits min-[1400px] before sm, so sm would win (D-082). */}
          <ol className="mt-2.5 grid grid-cols-1 gap-2 sm:max-[1399px]:grid-cols-2" data-testid="call-first">
            {shown.map((c, i) => {
              const sel = picked.includes(c.vendor);
              const value = c.unknownProducts === c.products ? "value unknown" : crore(c.valueAtRisk);
              return (
                <li key={c.vendor} data-vendor={c.vendor}>
                  <button
                    type="button"
                    aria-pressed={sel}
                    onClick={() => onPick?.(c.vendor)}
                    className={cn(
                      "grid w-full grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-2.5 rounded-[10px] border px-3 py-[11px] text-left transition-colors hover:border-hairline-strong",
                      i === 0 ? "border-now bg-nav-active hover:border-now" : "border-border",
                      sel && "ring-1 ring-foreground",
                    )}
                  >
                    <span className="mono-label text-faint">
                      {String(i + 1).padStart(2, "0")}
                      <span className="sr-only"> </span>
                    </span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 text-[15px] font-semibold">
                        <span className="truncate">{c.vendor}</span>
                        <span className="sr-only">: </span>
                        {sel && <Check aria-hidden className="size-3.5 shrink-0" />}
                      </span>
                      <span className="mt-0.5 block text-xs text-faint">
                        {plural(c.pos.length, "PO")}
                        <span aria-hidden> · </span>
                        <span className="sr-only">, </span>
                        {plural(c.products, "product")}
                        <span aria-hidden> · </span>
                        <span className="sr-only">, </span>
                        <span className={c.critical > 2 ? "text-urgent" : undefined}>{c.critical} critical</span>
                        <span className="sr-only">, </span>
                      </span>
                    </span>
                    <span className="text-right text-base font-bold">
                      <span data-testid="call-value">{value}</span>
                      <span className="sr-only">. Show only this supplier&rsquo;s problems.</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          {calls.length > CALLS_SHOWN && <MoreButton open={all} onClick={() => setAll((x) => !x)} more={`Show ${plural(calls.length - CALLS_SHOWN, "more supplier")}`} />}
        </>
      )}
    </>
  );
}

const cell = "truncate";

/**
 * The owner's problems, most urgent first (D-046): severity, then build date, then days stuck.
 * One line per field, never wrapping into tall rows; long names end in an ellipsis and keep the
 * whole text in a tooltip and for screen readers.
 */
export function UrgentList({ rows, children }: { rows: InboxRow[]; children?: React.ReactNode }) {
  const [all, setAll] = useState(false);
  const sorted = [...rows].sort(byUrgency);
  const shown = all ? sorted : sorted.slice(0, URGENT_SHOWN);
  const t = totals(rows);
  const bySev = Object.fromEntries(SEVERITIES.map((k) => [k, rows.filter((r) => r.severity === k).length]));
  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="urgent" className="text-[17px] font-bold">
          Your list, most urgent first
        </h2>
        <span className="text-xs text-faint">Severity, then build date, then days stuck</span>
      </div>
      {children && <div className="mt-3">{children}</div>}
      {sorted.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">Nothing matches these filters.</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] table-fixed text-sm" data-testid="urgent-list">
            <caption className="sr-only">Problems, most urgent first</caption>
            <colgroup>
              <col className="w-[92px]" />
              <col className="w-[132px]" />
              <col />
              <col className="w-[128px]" />
              <col className="w-[150px]" />
            </colgroup>
            <thead className="mono-label-sm text-faint">
              <tr className="border-b border-border text-left [&>th]:pb-1.5 [&>th]:pr-3 [&>th]:font-normal">
                <th scope="col">Severity</th>
                <th scope="col">Order</th>
                <th scope="col">Part missing</th>
                <th scope="col">Stuck at</th>
                <th scope="col" className="text-right">
                  Supplier · PO
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const S = SEVERITY[r.severity];
                return (
                  <tr key={r.id} className="border-b border-border align-top [&>td]:py-2 [&>td]:pr-3" data-id={r.id}>
                    <td>
                      <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-semibold", S.text)}>
                        <S.icon aria-hidden className="size-3.5" />
                        {r.severity}
                      </span>
                    </td>
                    <td className="min-w-0">
                      <span className="block font-mono text-[13px]">{r.soId}</span>
                      <span className={cn(cell, "block text-xs text-faint")} title={r.customer}>
                        {r.customer}
                      </span>
                    </td>
                    <td className="min-w-0">
                      {r.link ? (
                        <a href={scoreHref(r.link, r.rmCode)} className={cn(cell, "block underline-offset-4 hover:underline")} title={`${r.rmName}: see it in the ${scoreName(r.link)}`}>
                          {r.rmName}
                          <span className="sr-only">, see it in the {scoreName(r.link)}</span>
                        </a>
                      ) : (
                        <span className={cn(cell, "block")} title={r.rmName}>
                          {r.rmName}
                        </span>
                      )}
                      <span className={cn(cell, "block text-xs text-faint")} title={`for ${r.fgName}: ${units(r.qtyUsable)} usable of ${units(r.qtyNeeded)}. ${r.rootCause}`}>
                        for {r.fgName}
                      </span>
                    </td>
                    <td>
                      <span className={cn(cell, "block text-[13px]")}>{STAGE_SHORT[r.stage]}</span>
                      <span className="block text-sm text-urgent">{plural(r.daysInStage, "day")}</span>
                    </td>
                    <td className="text-right">
                      {r.vendor ? (
                        <>
                          <span className={cn(cell, "block text-[13px]")} title={r.vendor}>
                            {r.vendor}
                          </span>
                          <span className="block font-mono text-xs text-faint">{r.poId}</span>
                        </>
                      ) : (
                        <span className="text-[13px] text-faint">No supplier yet</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="text-sm text-faint" data-testid="urgent-summary">
          {units(shown.length)} of {units(t.parts)} shown · {SEVERITIES.map((k) => `${bySev[k]} ${k.toLowerCase()}`).join(", ")}
        </p>
        {sorted.length > URGENT_SHOWN && <MoreButton open={all} onClick={() => setAll((x) => !x)} more={`Show all ${plural(sorted.length, "problem")}`} />}
      </div>
    </>
  );
}
