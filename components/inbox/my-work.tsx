"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Phone } from "lucide-react";
import { byUrgency, callFirst, type InboxRow, type Severity, type SupplierCall } from "@/lib/inbox/model";
import { day, plural, rupees, units } from "@/lib/ui/format";
import { cn } from "@/lib/utils";
import { SeverityBadge } from "./severity";
import { scoreHref, scoreName } from "./tree";

const CALLS_SHOWN = 5;
const POS_SHOWN = 3;
const URGENT_SHOWN = 20;
const SEV_RANK: Record<Severity, number> = {
  Critical: 0,
  Warning: 1,
  Watch: 2,
};

/** "Call first": the owner's suppliers by value held up (each product once per supplier, D-047). */
export function CallFirst({ rows }: { rows: InboxRow[] }) {
  const calls = callFirst(rows);
  const [all, setAll] = useState(false);
  const shown = all ? calls : calls.slice(0, CALLS_SHOWN);
  return (
    <section aria-labelledby="call-first">
      <h2 id="call-first" className="flex items-center gap-2 text-xl font-semibold tracking-tight">
        <Phone aria-hidden className="size-5 text-muted-foreground" />
        Call first
      </h2>
      <p className="mt-1 text-base text-muted-foreground">Suppliers ranked by the value of the products they hold up, each product counted once. Each call lists its POs, most urgent first.</p>
      {calls.length === 0 ? (
        <p className="mt-4 text-lg text-muted-foreground">No supplier to call: none of these problems has a PO with a supplier yet.</p>
      ) : (
        <>
          <ol className="mt-4 space-y-3" data-testid="call-first">
            {shown.map((c, i) => (
              <Call key={c.vendor} c={c} n={i + 1} />
            ))}
          </ol>
          {calls.length > CALLS_SHOWN && <MoreButton open={all} onClick={() => setAll((x) => !x)} more={`Show ${plural(calls.length - CALLS_SHOWN, "more supplier")}`} />}
        </>
      )}
    </section>
  );
}

function MoreButton({ open, onClick, more }: { open: boolean; onClick: () => void; more: string }) {
  return (
    <button type="button" aria-expanded={open} onClick={onClick} className="mt-3 inline-flex items-center gap-1 rounded-sm text-base font-semibold text-info underline-offset-4 hover:underline">
      {open ? "Show fewer" : more}
      {open ? <ChevronUp aria-hidden className="size-4" /> : <ChevronDown aria-hidden className="size-4" />}
    </button>
  );
}

function Call({ c, n }: { c: SupplierCall; n: number }) {
  const [all, setAll] = useState(false);
  // One line per PO: its parts, the orders they are for, the worst severity, the longest wait.
  const pos = c.pos.map((po) => {
    const worst = [...po.parts].sort((a, b) => SEV_RANK[a.severity] - SEV_RANK[b.severity] || a.buildDate.localeCompare(b.buildDate))[0];
    return {
      poId: po.poId,
      parts: [...new Set(po.parts.map((p) => p.rmName))],
      orders: [...new Set(po.parts.map((p) => p.soId))],
      stages: [...new Set(po.parts.map((p) => p.stage))],
      days: Math.max(...po.parts.map((p) => p.daysInStage)),
      firstBuild: po.parts.reduce((m, p) => (p.buildDate < m ? p.buildDate : m), po.parts[0].buildDate),
      severity: worst.severity,
    };
  });
  const shownPos = all ? pos : pos.slice(0, POS_SHOWN);
  return (
    <li className={cn("grid grid-cols-[2.75rem_1fr] gap-x-4 rounded-xl border bg-raised/50 p-4", n === 1 ? "border-now/60" : "border-border")} data-vendor={c.vendor}>
      <span className={cn("tabular flex size-10 items-center justify-center rounded-full text-lg font-semibold", n === 1 ? "bg-now text-on-now" : "bg-muted text-foreground ring-1 ring-hairline-strong")}>{n}</span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <p className="text-xl font-semibold">{c.vendor}</p>
          <p className="text-lg">
            <span className="tabular font-display text-2xl font-semibold" data-testid="call-value">
              {c.unknownProducts === c.products ? "value unknown" : rupees(c.valueAtRisk)}
            </span>{" "}
            <span className="text-base text-muted-foreground">held up</span>
          </p>
        </div>
        <p className="text-base text-muted-foreground">
          {plural(c.products, "product")} on {plural(pos.length, "PO")}
          {c.critical > 0 && `, ${c.critical} critical`}. First build that waits: {day(c.firstBuild)}.
          {c.unknownProducts > 0 && c.unknownProducts < c.products && ` ${plural(c.unknownProducts, "product")} with value unknown.`}
        </p>
        <table className="mt-3 w-full table-fixed overflow-hidden rounded-[8px] bg-card text-base">
          <colgroup>
            <col className="w-24" />
            <col />
            <col className="w-52" />
            <col className="w-24" />
            <col className="w-28" />
          </colgroup>
          <caption className="sr-only">POs to raise on the call with {c.vendor}</caption>
          <thead className="sr-only">
            <tr>
              <th scope="col">PO</th>
              <th scope="col">Parts and orders</th>
              <th scope="col">Stage</th>
              <th scope="col">Longest wait</th>
              <th scope="col">Severity</th>
            </tr>
          </thead>
          <tbody className="tabular">
            {shownPos.map((po) => (
              <tr key={po.poId} className="border-t border-border/60 align-top first:border-0">
                <td className="py-2 pl-3 pr-3 font-semibold">{po.poId}</td>
                <td className="py-2 pr-3">
                  {po.parts.join(", ")}{" "}
                  <span className="text-muted-foreground">
                    for {po.orders.join(", ")}, build {day(po.firstBuild)}
                  </span>
                </td>
                <td className="py-2 pr-3 text-muted-foreground">{po.stages.join(", ")}</td>
                <td className="whitespace-nowrap py-2 pr-3 text-right text-muted-foreground">{plural(po.days, "day")}</td>
                <td className="py-2 pr-3">
                  <SeverityBadge severity={po.severity} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {pos.length > POS_SHOWN && <MoreButton open={all} onClick={() => setAll((x) => !x)} more={`Show all ${plural(pos.length, "PO")}`} />}
      </div>
    </li>
  );
}

/** The owner's problems, most urgent first (D-046): severity, then build date, then days in stage. */
export function UrgentList({ rows }: { rows: InboxRow[] }) {
  const [all, setAll] = useState(false);
  const sorted = [...rows].sort(byUrgency);
  const shown = all ? sorted : sorted.slice(0, URGENT_SHOWN);
  return (
    <section aria-labelledby="urgent">
      <h2 id="urgent" className="text-xl font-semibold tracking-tight">
        Most urgent first
      </h2>
      <p className="mt-1 text-base text-muted-foreground">Critical first, then the earliest build, then the longest wait in its stage.</p>
      {sorted.length === 0 ? (
        <p className="mt-4 text-lg text-muted-foreground">Nothing matches these filters.</p>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-[8px] border border-border xl:overflow-x-clip">
          <table className="w-full text-base" data-testid="urgent-list">
            <caption className="sr-only">Problems, most urgent first</caption>
            <thead className="text-left text-sm text-muted-foreground">
              <tr className="[&>th]:sticky [&>th]:top-0 [&>th]:z-10 [&>th]:border-b [&>th]:border-border [&>th]:bg-raised [&>th]:px-3 [&>th]:py-2.5 [&>th]:font-medium">
                <th scope="col">Severity</th>
                <th scope="col">Part</th>
                <th scope="col">For</th>
                <th scope="col">Build</th>
                <th scope="col">Stage</th>
                <th scope="col" className="text-right">
                  Days
                </th>
                <th scope="col">Supplier, PO</th>
              </tr>
            </thead>
            <tbody className="tabular">
              {shown.map((r) => (
                <tr key={r.id} className="border-b border-border/60 align-top last:border-0" data-id={r.id}>
                  <td className="px-3 py-2.5">
                    <SeverityBadge severity={r.severity} />
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="font-semibold">{r.rmName}</span>
                    <span className="block text-sm text-muted-foreground">
                      {units(r.qtyUsable)} usable of {units(r.qtyNeeded)}. {r.rootCause}
                    </span>
                    {r.link && (
                      <a href={scoreHref(r.link, r.rmCode)} className="text-sm text-info underline-offset-4 hover:underline">
                        See it in the {scoreName(r.link)}
                      </a>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    {r.fgName}
                    <span className="block text-sm text-muted-foreground">
                      {r.soId}, {r.customer}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">{day(r.buildDate)}</td>
                  <td className="px-3 py-2.5">{r.stage}</td>
                  <td className="px-3 py-2.5 text-right">{units(r.daysInStage)}</td>
                  <td className="px-3 py-2.5">
                    {r.vendor ? (
                      <>
                        {r.vendor}
                        <span className="block text-sm text-muted-foreground">{r.poId}</span>
                      </>
                    ) : (
                      <span className="text-muted-foreground">No supplier yet</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {sorted.length > URGENT_SHOWN && <MoreButton open={all} onClick={() => setAll((x) => !x)} more={`Show all ${plural(sorted.length, "problem")}`} />}
    </section>
  );
}
