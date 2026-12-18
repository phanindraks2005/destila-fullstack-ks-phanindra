"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowUpRight, ChevronRight, ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import { buildTree, type InboxRow, type PlanLink, type Totals } from "@/lib/inbox/model";
import { day, plural, rupees, units } from "@/lib/ui/format";
import { AS_OF_MAX, href } from "@/lib/ui/params";
import { cn } from "@/lib/utils";
import { SeverityBadge } from "./severity";

/** Where an inbox product (or one of its parts) sits in our own score's drill-down. */
export function scoreHref(link: PlanLink, part?: string): string {
  return href("/", { month: link.month, asOf: AS_OF_MAX }, { line: link.planLineId, part });
}
export const scoreName = (link: PlanLink) => (link.planStatus === "final" ? "December score" : "January draft");

/** "₹12.3 lakh", or "value unknown" for a product the export has no value for. */
export function valueText(t: Pick<Totals, "valueAtRisk" | "unknownProducts" | "products">): string {
  if (t.unknownProducts === t.products) return "value unknown";
  return t.unknownProducts ? `${rupees(t.valueAtRisk)} + ${t.unknownProducts} unknown` : rupees(t.valueAtRisk);
}

/**
 * The list: Customer > Order > Product > Part, with expand / collapse.
 * Group rows carry their counts and value, each product and order counted once (D-045).
 * Keyboard: each group's name is a button (Enter / Space toggles); Right opens, Left closes,
 * Up / Down move between rows' buttons.
 */
export function InboxTree({ rows }: { rows: InboxRow[] }) {
  const tree = useMemo(() => buildTree(rows), [rows]);
  const allKeys = useMemo(() => tree.flatMap((c) => [`c:${c.key}`, ...c.orders.flatMap((o) => [`o:${o.key}`, ...o.products.map((p) => `p:${p.key}`)])]), [tree]);
  const small = rows.length <= 40;
  const fewCustomers = tree.length <= 2;
  // Opening state: customers closed (the bars above already rank them); a view of one or two
  // customers opens to its orders; a small, filtered list opens fully.
  const [open, setOpen] = useState<Set<string> | null>(null);
  const [lastRows, setLastRows] = useState(rows);
  if (rows !== lastRows) {
    setLastRows(rows);
    setOpen(null);
  }
  const isOpen = (k: string) => (open ? open.has(k) : small || (fewCustomers && k.startsWith("c:")));
  const set = (k: string, v: boolean) => {
    const next = new Set(open ?? allKeys.filter(isOpen));
    if (v) next.add(k);
    else next.delete(k);
    setOpen(next);
  };
  const body = useRef<HTMLTableSectionElement>(null);

  const onKey = (e: React.KeyboardEvent<HTMLButtonElement>, k: string) => {
    if (e.key === "ArrowRight" && !isOpen(k)) {
      e.preventDefault();
      set(k, true);
    } else if (e.key === "ArrowLeft" && isOpen(k)) {
      e.preventDefault();
      set(k, false);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const all = [...(body.current?.querySelectorAll<HTMLElement>("[data-nav]") ?? [])];
      const i = all.indexOf(e.currentTarget);
      all[e.key === "ArrowDown" ? Math.min(all.length - 1, i + 1) : Math.max(0, i - 1)]?.focus();
    }
  };

  if (!rows.length) return <p className="py-4 text-sm text-muted-foreground">No problems match these filters. Remove a filter or clear the search.</p>;

  const LEVEL = ["Customer", "Order", "Product"];
  const toggle = (k: string, label: string, level: number, extra?: React.ReactNode) => (
    <button
      type="button"
      data-nav
      aria-expanded={isOpen(k)}
      onClick={() => set(k, !isOpen(k))}
      onKeyDown={(e) => onKey(e, k)}
      className="flex items-start gap-1.5 rounded-sm text-left"
      style={{ paddingLeft: `${level * 1.5}rem` }}
    >
      <ChevronRight aria-hidden className={cn("mt-1 size-4 shrink-0 transition-transform motion-reduce:transition-none", isOpen(k) && "rotate-90")} />
      <span>
        <span className="sr-only">{LEVEL[level]}: </span>
        {label}
        {extra}
      </span>
    </button>
  );

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <button type="button" onClick={() => setOpen(new Set(allKeys))} className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-input px-2.5 text-sm text-muted-foreground transition-colors hover:border-hairline-strong hover:text-foreground">
          <ChevronsUpDown aria-hidden className="size-3.5" />
          Expand all
        </button>
        <button type="button" onClick={() => setOpen(new Set())} className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-input px-2.5 text-sm text-muted-foreground transition-colors hover:border-hairline-strong hover:text-foreground">
          <ChevronsDownUp aria-hidden className="size-3.5" />
          Collapse all
        </button>
        <p className="ml-2 text-sm text-faint">Value at risk counts each product once, however many of its parts are missing.</p>
      </div>
      {/* Wide screens: overflow-x-clip (not auto) so the header stays sticky against the page.
          Narrow screens (200% zoom): the table scrolls sideways instead of being cut off. */}
      <div className="overflow-x-auto xl:overflow-x-clip">
        <table className="w-full text-sm" data-testid="inbox-tree">
          <caption className="sr-only">Open problems by customer, order, product and part</caption>
          <thead className="mono-label-sm text-left text-faint">
            <tr className="[&>th]:sticky [&>th]:top-0 [&>th]:z-10 [&>th]:border-b [&>th]:border-border [&>th]:bg-background [&>th]:px-3 [&>th]:py-2 [&>th]:font-normal">
              <th scope="col">Customer, order, product, part</th>
              <th scope="col" className="text-right">
                Problems
              </th>
              <th scope="col" className="text-right">
                Value at risk
              </th>
              <th scope="col">Severity</th>
              <th scope="col">Stage</th>
              <th scope="col">Owner</th>
              <th scope="col" className="text-right">
                Days in stage
              </th>
              <th scope="col">Supplier, PO</th>
            </tr>
          </thead>
          <tbody ref={body} className="tabular">
            {tree.map((c) => (
              <Group key={c.key}>
                <tr className="border-b border-border bg-strip align-top" data-level="customer" data-key={c.key} data-value={c.totals.valueAtRisk} data-parts={c.totals.parts}>
                  <td className="px-3 py-2.5 font-semibold">{toggle(`c:${c.key}`, c.customer, 0, <Sub>{`${plural(c.totals.orders, "order")}, ${plural(c.totals.products, "product")}`}</Sub>)}</td>
                  <Num data-col="parts">{units(c.totals.parts)}</Num>
                  <Num data-col="value" className="font-semibold">
                    {valueText(c.totals)}
                  </Num>
                  <td colSpan={5} />
                </tr>
                {isOpen(`c:${c.key}`) &&
                  c.orders.map((o) => (
                    <Group key={o.key}>
                      <tr className="border-b border-border align-top" data-level="order" data-key={o.key} data-value={o.totals.valueAtRisk} data-parts={o.totals.parts} data-order-value={o.orderValue}>
                        <td className="px-3 py-2.5 font-semibold">{toggle(`o:${o.key}`, o.soId, 1, <Sub>{`Due ${day(o.dueDate)}. Order worth ${rupees(o.orderValue)}`}</Sub>)}</td>
                        <Num data-col="parts">{units(o.totals.parts)}</Num>
                        <Num data-col="value">{valueText(o.totals)}</Num>
                        <td colSpan={5} />
                      </tr>
                      {isOpen(`o:${o.key}`) &&
                        o.products.map((p) => (
                          <Group key={p.key}>
                            <tr className="border-b border-border align-top" data-level="product" data-key={p.key} data-value={p.valueAtRisk ?? undefined} data-parts={p.parts.length}>
                              <td className="px-3 py-2.5">
                                {toggle(`p:${p.key}`, p.fgName, 2, <Sub>{`${units(p.plannedQty)} to build on ${day(p.buildDate)}`}</Sub>)}
                                {p.link && (
                                  <a href={scoreHref(p.link)} className="ml-[4.4rem] mt-1 inline-flex items-center gap-1 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground" data-nav>
                                    See it in the {scoreName(p.link)}
                                    <ArrowUpRight aria-hidden className="size-3.5" />
                                  </a>
                                )}
                              </td>
                              <Num data-col="parts">{units(p.parts.length)}</Num>
                              <Num data-col="value">{p.valueAtRisk === null ? <span className="text-faint">value unknown</span> : rupees(p.valueAtRisk)}</Num>
                              <td className="px-3 py-2.5">
                                <SeverityBadge severity={p.severity} />
                              </td>
                              <td colSpan={4} />
                            </tr>
                            {isOpen(`p:${p.key}`) &&
                              p.parts.map((r) => (
                                <tr key={r.id} className="border-b border-border align-top" data-level="part" data-id={r.id}>
                                  <td className="px-3 py-2" style={{ paddingLeft: "5.6rem" }}>
                                    <span>{r.rmName}</span>
                                    <Sub>{`${units(r.qtyUsable)} usable of ${units(r.qtyNeeded)} needed. ${r.rootCause}`}</Sub>
                                    {r.link && (
                                      <a href={scoreHref(r.link, r.rmCode)} className="mt-0.5 inline-flex items-center gap-1 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground" data-nav>
                                        This part in our score
                                        <ArrowUpRight aria-hidden className="size-3.5" />
                                      </a>
                                    )}
                                  </td>
                                  <td />
                                  <Num className="text-muted-foreground">
                                    <span aria-hidden>·</span>
                                    <span className="sr-only">counted on the product</span>
                                  </Num>
                                  <td className="px-3 py-2">
                                    <SeverityBadge severity={r.severity} />
                                  </td>
                                  <td className="px-3 py-2">{r.stage}</td>
                                  <td className="px-3 py-2">{r.owner}</td>
                                  <Num>{units(r.daysInStage)}</Num>
                                  <td className="px-3 py-2">
                                    {r.vendor ? (
                                      <>
                                        {r.vendor}
                                        <Sub>{r.poId ?? "No PO"}</Sub>
                                      </>
                                    ) : (
                                      <span className="text-faint">No supplier yet</span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                          </Group>
                        ))}
                    </Group>
                  ))}
              </Group>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Group({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

function Sub({ children }: { children: React.ReactNode }) {
  return <span className="block text-xs font-normal text-faint">{children}</span>;
}

function Num({ children, className, ...rest }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td {...rest} className={cn("whitespace-nowrap px-3 py-2.5 text-right", className)}>
      {children}
    </td>
  );
}
