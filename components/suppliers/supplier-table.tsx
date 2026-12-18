"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { SupplierPo, SupplierRow } from "@/lib/server/suppliers";
import { roundDays } from "@/lib/engine/scorecard";
import { day, pctRound, plural, units } from "@/lib/ui/format";
import { href, type View } from "@/lib/ui/params";
import { cn } from "@/lib/utils";

const POS_SHOWN = 8;

/** "12 days", "1 day", "early 2 days", "—" for none. */
function days(n: number | null) {
  if (n === null) return "none yet";
  const d = roundDays(n);
  return d < 0 ? `${-d} early` : `${d} ${d === 1 ? "day" : "days"}`;
}

/**
 * The supplier table (docs/design-v3/Suppliers.dc.html): worst first, one row per supplier,
 * the typical delay as a thin bar plus its days, and the delay the score expects. A row opens
 * the supplier's open POs below it; which one is open lives in the URL (?vendor=), changed with
 * history.pushState, so Back closes it and a link (from search) opens it.
 */
export function SupplierTable({ rows, view, open: initial }: { rows: SupplierRow[]; view: View; open: string | null }) {
  const [open, setOpen] = useState(initial);
  const openRow = useRef<HTMLTableRowElement>(null);
  const max = Math.max(20, ...rows.map((r) => (r.medianDelay === null ? 0 : roundDays(r.medianDelay))));

  useEffect(() => {
    const onPop = () => setOpen(new URLSearchParams(window.location.search).get("vendor"));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  // Opened from a link (search): bring the row into view once.
  useEffect(() => {
    if (initial) openRow.current?.scrollIntoView({ block: "center" });
  }, [initial]);

  const toggle = (id: string) => {
    const next = open === id ? null : id;
    setOpen(next);
    window.history.pushState(null, "", href("/suppliers", view, { vendor: next ?? undefined }));
  };

  return (
    <section aria-labelledby="sup-table">
      <h2 id="sup-table" className="sr-only">
        Suppliers, worst first
      </h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[960px] table-fixed text-[15px]" data-testid="supplier-table">
          <caption className="sr-only">Every supplier&rsquo;s delivery record, worst first: most PO lines overdue at the top. Open a supplier to see its open POs.</caption>
          <colgroup>
            <col className="w-[22%]" />
            <col className="w-[80px]" />
            <col className="w-[84px]" />
            <col />
            <col className="w-[92px]" />
            <col className="w-[76px]" />
            <col className="w-[80px]" />
            <col className="w-[104px]" />
            <col className="w-[104px]" />
          </colgroup>
          <thead className="mono-label-sm text-faint">
            <tr className="border-b border-border text-left [&>th]:pb-2 [&>th]:pr-3.5 [&>th]:font-normal">
              <th scope="col">Supplier, worst first</th>
              <th scope="col">Lane</th>
              <th scope="col" className="text-right">
                Deliveries
              </th>
              <th scope="col">Typical delay</th>
              <th scope="col" className="text-right">
                On promise
              </th>
              <th scope="col" className="text-right">
                Open lines
              </th>
              <th scope="col" className="text-right">
                Overdue
              </th>
              <th scope="col" className="text-right">
                Oldest overdue
              </th>
              <th scope="col" className="text-right">
                Score expects
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const isOpen = open === r.vendorId;
              const med = r.medianDelay === null ? null : roundDays(r.medianDelay);
              return (
                <Fragment key={r.vendorId}>
                  <tr
                    ref={isOpen ? openRow : undefined}
                    data-vendor={r.vendorId}
                    data-overdue={r.overdueLines}
                    onClick={() => toggle(r.vendorId)}
                    className={cn("cursor-pointer border-b border-border transition-colors hover:bg-strip [&>td]:py-[11px] [&>td]:pr-3.5", isOpen && "bg-strip")}
                  >
                    <th scope="row" className="pr-3.5 text-left font-semibold">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={`pos-${r.vendorId}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggle(r.vendorId);
                        }}
                        className="-ml-1 flex max-w-full items-center gap-1.5 rounded-[6px] px-1 text-left"
                      >
                        {isOpen ? <ChevronDown aria-hidden className="size-4 shrink-0 text-faint" /> : <ChevronRight aria-hidden className="size-4 shrink-0 text-faint" />}
                        <span className="truncate">{r.name}</span>
                      </button>
                    </th>
                    <td className={cn("text-sm", r.lane === "Import" ? "text-info" : "text-muted-foreground")}>{r.lane}</td>
                    <td className="text-right text-muted-foreground">{units(r.deliveries)}</td>
                    <td>
                      <span className="flex items-center gap-2.5">
                        <span aria-hidden className="h-1.5 min-w-0 max-w-[240px] flex-1 overflow-hidden rounded-[3px] bg-border">
                          {med !== null && med > 0 && <span className={cn("block h-full rounded-[3px]", med >= 12 ? "bg-urgent" : "bg-seg-risk")} style={{ width: `${(med / max) * 100}%` }} />}
                        </span>
                        <span className="w-[62px] shrink-0 whitespace-nowrap" data-col="median">
                          {days(r.medianDelay)}
                        </span>
                      </span>
                    </td>
                    <td className="text-right text-muted-foreground" data-col="on-promise">
                      {r.onPromise === null ? "none" : pctRound(r.onPromise)}
                    </td>
                    <td className="text-right text-muted-foreground">{r.openLines}</td>
                    <td className={cn("text-right", r.overdueLines ? "font-semibold text-urgent" : "text-faint")} data-col="overdue">
                      {r.overdueLines}
                    </td>
                    <td className="whitespace-nowrap text-right">{r.oldestOverdueDays ? plural(r.oldestOverdueDays, "day") : <span className="text-faint">none</span>}</td>
                    <td className="whitespace-nowrap text-right text-muted-foreground" data-col="expects">
                      {r.expectedDelay > 0 ? `${plural(r.expectedDelay, "day")} late` : "on time"}
                    </td>
                  </tr>
                  {isOpen && (
                    <tr id={`pos-${r.vendorId}`} className="border-b border-border bg-strip">
                      <td colSpan={9} className="px-6 pb-4 pt-1">
                        <OpenPos r={r} view={view} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function status(p: SupplierPo): { text: string; urgent: boolean } {
  if (!p.approved) return { text: `not approved, ${plural(p.ageDays, "day")}`, urgent: true };
  if (p.overdueDays > 0) return { text: `${plural(p.overdueDays, "day")} overdue${p.partlyReceived ? ", part received" : ""}`, urgent: true };
  if (p.partlyReceived) return { text: "part received", urgent: false };
  return { text: `due ${day(p.promised)}`, urgent: false };
}

function OpenPos({ r, view }: { r: SupplierRow; view: View }) {
  const [all, setAll] = useState(false);
  if (!r.pos.length) return <p className="py-2 text-sm text-faint">No open POs with {r.name} on this date.</p>;
  const shown = all ? r.pos : r.pos.slice(0, POS_SHOWN);
  return (
    <div data-testid="supplier-pos">
      <p className="mono-label-sm py-2 text-faint">
        {plural(r.pos.length, "open PO")} with {r.name}, not approved and most overdue first
      </p>
      <ul>
        {shown.map((p) => {
          const st = status(p);
          return (
            <li key={p.poId} className="border-t border-border first:border-0">
              <Link
                href={href("/", view, { po: p.poId, order: p.soId })}
                className="grid grid-cols-[96px_minmax(0,1fr)_84px_200px] items-center gap-3.5 rounded-[6px] py-2 text-sm hover:bg-tile-hover"
              >
                <span className="font-mono">{p.poId}</span>
                <span className="truncate text-muted-foreground" title={p.parts.join(", ")}>
                  {p.parts.join(", ")}
                </span>
                <span className="font-mono text-faint">{p.soId}</span>
                <span className={cn("text-right", st.urgent ? "text-urgent" : "text-muted-foreground")}>{st.text}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      {r.pos.length > POS_SHOWN && (
        <button type="button" aria-expanded={all} onClick={() => setAll((x) => !x)} className="mt-1 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
          {all ? "Show fewer" : `Show all ${r.pos.length} open POs`}
        </button>
      )}
    </div>
  );
}
