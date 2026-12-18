"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronRight, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Dialog as SheetPrimitive } from "@base-ui/react/dialog";
import { PlanBar } from "@/components/app/plan-bar";
import { ICONS, StatusBadge } from "@/components/app/status";
import { ErrorState } from "@/components/app/states";
import { Expandable } from "@/components/app/expandable";
import { WhatIfInline } from "@/components/whatif/inline";
import type { PlanLineDetail } from "@/lib/engine";
import { api } from "@/lib/ui/api";
import { addDays, apportion, day, dayWithWeekday, monthName, plural, units } from "@/lib/ui/format";
import type { DayRow, LineRow, Split } from "@/lib/ui/overview";
import { PART_STATUS, holdingPart, partStatus } from "@/lib/ui/parts";
import { cn } from "@/lib/utils";
import { PoLevel, LevelSkeleton } from "./po-level";
import { useApi } from "./use-api";
import { DrillLink, useDrill, type DrillState } from "./use-drill";

const LINE_STATUS: Record<LineRow["status"], { label: string; tone: "good" | "info" | "warn" | "bad" }> = {
  built: { label: "Built", tone: "good" },
  upcoming: { label: "To build", tone: "info" },
  "past due": { label: "Day passed, not built", tone: "bad" },
  blocked: { label: "Design not approved", tone: "bad" },
};

/**
 * The drill-down: month > day > order > product > parts > PO, in one panel from the right.
 * The level is in the URL, so Back goes up a level and links can be shared.
 */
export function DrillPanel({ lines, days, asOf, month }: { lines: LineRow[]; days: DayRow[]; asOf: string; month: string }) {
  const { state, open, isOpen } = useDrill();
  const reduce = useReducedMotion();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const customers = useMemo(() => new Map(lines.map((l) => [l.soId, l.customer])), [lines]);
  const orderLabel = (so: string) => (customers.get(so) ? `${so}, ${customers.get(so)}` : so);

  // Fill in the levels above the deepest one given (a shared link may carry only ?line=).
  const line = state.line ? lines.find((l) => l.id === state.line) : undefined;
  const dayId = state.day ?? (state.line && line ? line.date : undefined);
  const orderId = state.order ?? line?.soId;
  const level = state.po ? "po" : state.line ? "line" : state.order ? "order" : state.day ? "day" : "none";
  const depth = { none: 0, day: 1, order: 2, line: 3, po: 4 }[level];
  // Going deeper slides in from the right, going up from the left.
  const [last, setLast] = useState({ depth, dir: 1 });
  const dir = last.depth === depth ? last.dir : depth > last.depth ? 1 : -1;
  if (last.depth !== depth) setLast({ depth, dir });

  // Keyboard and screen-reader users land on the new level's title: the row they pressed
  // has just been replaced, so focus would otherwise fall back to the page behind the panel.
  const levelKey = `${level}|${state.day}|${state.order}|${state.line}|${state.po}`;
  // The panel opens from URL state, not from a Base UI trigger, so it moves focus itself;
  // it retries briefly because the portal mounts a frame after the state changes.
  useEffect(() => {
    if (!isOpen) return;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const focusTitle = () => {
      const el = titleRef.current;
      if (el?.isConnected) el.focus({ preventScroll: true });
      if (document.activeElement !== el && tries++ < 20) timer = setTimeout(focusTitle, 25);
    };
    focusTitle();
    return () => clearTimeout(timer);
  }, [levelKey, isOpen]);

  const crumbs: { label: string; to: DrillState | null }[] = [{ label: monthName(month), to: null }];
  if (dayId) crumbs.push({ label: dayWithWeekday(dayId), to: { day: dayId } });
  if (orderId && level !== "day") crumbs.push({ label: orderId, to: { day: dayId, order: orderId } });
  if (line) crumbs.push({ label: line.product, to: { day: dayId, order: orderId, line: line.id } });
  if (state.po) crumbs.push({ label: state.po, to: { ...state } });

  const title =
    level === "po" ? `Purchase order ${state.po}` : level === "line" ? line?.product ?? state.line : level === "order" ? orderLabel(orderId!) : dayId ? dayWithWeekday(dayId) : "";

  return (
    <SheetPrimitive.Root open={isOpen} onOpenChange={(o) => !o && open({})}>
      <SheetPrimitive.Portal>
        <SheetPrimitive.Backdrop className="fixed inset-0 z-40 bg-[var(--scrim)] transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <SheetPrimitive.Popup
          className="float fixed inset-y-0 right-0 z-50 flex w-[min(900px,94vw)] flex-col border-l border-hairline-strong bg-card transition-transform duration-300 ease-out data-ending-style:translate-x-full data-starting-style:translate-x-full"
          data-testid="drill-panel"
          initialFocus={titleRef}
          onKeyDown={wrapTab}
        >
          <div className="flex items-start gap-4 border-b border-border px-8 pb-5 pt-6">
            <div className="min-w-0 flex-1">
              <nav aria-label="Where you are">
                <ol className="flex flex-wrap items-center gap-1.5 text-base text-muted-foreground">
                  {crumbs.map((c, i) => (
                    <li key={i} className="flex items-center gap-1.5">
                      {i > 0 && <ChevronRight aria-hidden className="size-4 text-hairline-strong" />}
                      {i === crumbs.length - 1 ? (
                        <span aria-current="location" className="rounded-full border border-now/60 bg-now-soft px-3 py-1 font-semibold text-foreground presentation:border-now">
                          {c.label}
                        </span>
                      ) : c.to === null ? (
                        <button type="button" onClick={() => open({})} className="rounded-full border border-border bg-raised px-3 py-1 transition-colors hover:border-hairline-strong hover:text-foreground">
                          {c.label}
                        </button>
                      ) : (
                        <DrillLink to={c.to} className="rounded-full border border-border bg-raised px-3 py-1 transition-colors hover:border-hairline-strong hover:text-foreground">
                          {c.label}
                        </DrillLink>
                      )}
                    </li>
                  ))}
                </ol>
              </nav>
              <SheetPrimitive.Title ref={titleRef} tabIndex={-1} className="mt-3 text-2xl font-semibold tracking-tight outline-none">{title}</SheetPrimitive.Title>
            </div>
            <SheetPrimitive.Close className="rounded-[8px] border border-border p-2 text-muted-foreground hover:bg-raised hover:text-foreground" aria-label="Close details">
              <X aria-hidden className="size-6" />
            </SheetPrimitive.Close>
          </div>
          <div className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-8 py-6">
            <AnimatePresence mode="wait" initial={false} custom={dir}>
              <motion.div
                key={levelKey}
                custom={dir}
                initial={reduce ? { opacity: 0 } : { opacity: 0, x: 48 * dir }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, x: -32 * dir }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              >
                {level === "day" && dayId && <DayLevel dayId={dayId} days={days} lines={lines} />}
                {level === "order" && orderId && <OrderLevel orderId={orderId} dayId={dayId} lines={lines} />}
                {level === "line" && state.line && (
                  <LineLevel lineId={state.line} row={line} asOf={asOf} month={month} crumb={{ day: dayId, order: orderId }} orderLabel={orderLabel} pointAt={state.part} />
                )}
                {level === "po" && state.po && <PoLevel poId={state.po} asOf={asOf} month={month} orderLabel={orderLabel} />}
              </motion.div>
            </AnimatePresence>
          </div>
        </SheetPrimitive.Popup>
      </SheetPrimitive.Portal>
    </SheetPrimitive.Root>
  );
}

// ---------------------------------------------------------------------------------
// Day: its orders
// ---------------------------------------------------------------------------------

function DayLevel({ dayId, days, lines }: { dayId: string; days: DayRow[]; lines: LineRow[] }) {
  const d = days.find((x) => x.date === dayId);
  const dayLines = lines.filter((l) => l.date === dayId);
  if (!d) return <ErrorState message={`Nothing is planned on ${dayWithWeekday(dayId)} in this month's plan.`} />;
  const orders = [...new Set(dayLines.map((l) => l.soId))].map((so) => {
    const ls = dayLines.filter((l) => l.soId === so);
    const worst = [...ls].sort((a, b) => b.planned - b.onTime - (a.planned - a.onTime))[0];
    return { so, customer: ls[0].customer, products: ls.length, planned: sum(ls, (l) => l.planned), onTime: sum(ls, (l) => l.onTime), why: worst.holdingBack, past: d.past };
  });
  const shown = apportion(
    orders.map((o) => o.onTime),
    d.onTime,
  );
  return (
    <div className="space-y-6">
      <p className="text-[1.75rem] leading-snug">
        <span className="tabular font-semibold">{units(d.planned)}</span> units planned on {plural(d.orders, "order")}.{" "}
        {d.past ? (
          <>
            <span className="tabular font-semibold">{units(d.built)}</span> were built on time.
          </>
        ) : (
          <>
            About <span className="tabular font-semibold">{units(d.onTime)}</span> are expected on time.
          </>
        )}
      </p>
      <PlanBar split={d} size="sm" />
      <RowsTable
        head={["Order", "Products", "Planned", d.past ? "Built on time" : "Expected on time", "Holding it back"]}
        rows={orders.map((o, i) => ({
          key: o.so,
          to: { day: dayId, order: o.so },
          cells: [
            <span key="o">
              <span className="font-semibold">{o.so}</span>
              <span className="block text-sm text-muted-foreground">{o.customer}</span>
            </span>,
            o.products,
            units(o.planned),
            <span key="e" className="font-semibold">
              {units(shown[i])}
            </span>,
            <Expandable key="w" lines={2} className="text-sm text-muted-foreground">
              {o.why ?? (shown[i] >= o.planned ? "Nothing" : "")}
            </Expandable>,
          ],
        }))}
        foot={["Day", "", units(d.planned), units(d.onTime), ""]}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------------
// Order: its products (plan lines), on one day or the whole month
// ---------------------------------------------------------------------------------

function OrderLevel({ orderId, dayId, lines }: { orderId: string; dayId?: string; lines: LineRow[] }) {
  const ls = lines.filter((l) => l.soId === orderId && (!dayId || l.date === dayId));
  if (!ls.length) return <ErrorState message={`${orderId} has nothing planned ${dayId ? `on ${dayWithWeekday(dayId)}` : "this month"}.`} />;
  const split: Split = { planned: sum(ls, (l) => l.planned), built: sum(ls, (l) => l.built), expected: sum(ls, (l) => l.expected), atRisk: sum(ls, (l) => l.atRisk), lost: sum(ls, (l) => l.lost) };
  const totalOnTime = Math.round(sum(ls, (l) => l.onTime));
  const shown = apportion(ls.map((l) => l.onTime), totalOnTime);
  return (
    <div className="space-y-6">
      <p className="text-[1.75rem] leading-snug">
        {dayId ? `On ${dayWithWeekday(dayId)}: ` : "This month: "}
        <span className="tabular font-semibold">{units(split.planned)}</span> units of {plural(ls.length, "product line")}; about{" "}
        <span className="tabular font-semibold">{units(totalOnTime)}</span> expected on time.
      </p>
      <PlanBar split={split} size="sm" />
      <RowsTable
        head={["Product", "Build day", "Planned", "Expected on time", "Status"]}
        rows={ls.map((l, i) => ({
          key: l.id,
          to: { day: dayId, order: orderId, line: l.id },
          cells: [
            <span key="p" className="font-semibold">
              {l.product}
            </span>,
            day(l.date),
            units(l.planned),
            <span key="e">
              <span className="font-semibold">{units(shown[i])}</span>
              {l.rangeHigh - l.rangeLow >= 1 && (
                <span className="block text-sm text-muted-foreground">
                  likely {units(l.rangeLow)} to {units(l.rangeHigh)}
                </span>
              )}
            </span>,
            <StatusBadge key="s" tone={LINE_STATUS[l.status].tone}>
              {LINE_STATUS[l.status].label}
            </StatusBadge>,
          ],
        }))}
        foot={["Total", "", units(split.planned), units(totalOnTime), ""]}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------------
// Plan line: its parts, the one holding it back, and what-if
// ---------------------------------------------------------------------------------

function LineLevel({ lineId, row, asOf, month, crumb, orderLabel, pointAt }: { lineId: string; row?: LineRow; asOf: string; month: string; crumb: DrillState; orderLabel: (so: string) => string; pointAt?: string }) {
  const st = useApi(`${lineId}|${asOf}|${month}`, (signal) => api.planLine(lineId, asOf, month, signal));
  const pointRef = useRef<HTMLTableRowElement>(null);
  const ready = st.status === "ok";
  useEffect(() => {
    if (ready && pointAt) pointRef.current?.scrollIntoView({ block: "center" });
  }, [ready, pointAt]);
  if (st.status === "loading") return <LevelSkeleton />;
  if (st.status === "error") return <ErrorState message={st.message} />;
  const { line, parts } = st.data;
  const blocked = line.status === "blocked";
  const holding = blocked ? null : holdingPart(parts);
  const holdingRow = parts.find((p) => p.rmCode === holding);
  const past = line.buildDate < asOf;
  const onTime = row ? row.onTime : line.expectedUnits;

  return (
    <div className="space-y-7">
      <div>
        <p className="text-base text-muted-foreground">
          {orderLabel(line.soId)}. Planned for {dayWithWeekday(line.buildDate)}.
        </p>
        <p className="mt-2 text-[1.75rem] leading-snug">
          {past ? (
            <>
              <span className="font-semibold">{units(line.builtOnTime)}</span> of {units(line.plannedQty)} were built on time.
            </>
          ) : (
            <>
              About <span className="font-semibold">{units(onTime)}</span> of {units(line.plannedQty)} expected on time
              {line.unitsRange.p90 - line.unitsRange.p10 >= 1 && (
                <span className="text-muted-foreground">
                  {" "}
                  (likely {units(line.unitsRange.p10)} to {units(line.unitsRange.p90)})
                </span>
              )}
              {holdingRow ? `, held back by ${holdingRow.name.charAt(0).toLowerCase()}${holdingRow.name.slice(1)}` : ""}.
            </>
          )}
        </p>
      </div>

      {blocked && (
        <Callout title="Design not approved" icon={ICONS.design}>
          {line.reasons[0]?.text ?? "The parts list for this product is still waiting for approval by product development."}
        </Callout>
      )}
      {past && !blocked && line.builtOnTime < line.plannedQty && (
        <Callout title="Its day has passed" icon={ICONS.lost}>
          {line.reasons[0]?.text}
        </Callout>
      )}
      {holdingRow && !past && (
        <Callout title={`The part holding it back: ${holdingRow.name}`} icon={ICONS.late}>
          {holdingRow.explanation.replace(/^[^:]+:\s*/, "")}{" "}
          <span className="text-muted-foreground">It was the part that stopped this line in {Math.round(holdingRow.limitingShare * 100)}% of the possible futures.</span>
        </Callout>
      )}

      <PartsStrip parts={parts} blocked={blocked} holding={holding} />

      <div className="overflow-x-auto rounded-[8px] border border-border">
        <table className="w-full text-base">
          <caption className="sr-only">Parts for this product line</caption>
          <thead className="border-b border-border bg-raised text-left text-sm text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Part</th>
              <th className="px-3 py-2 text-right font-medium">Needed</th>
              <th className="px-3 py-2 text-right font-medium">In stock</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">Purchase orders</th>
            </tr>
          </thead>
          <tbody className="tabular">
            {parts
              .map((p) => ({ p, s: partStatus(p, blocked) }))
              .sort((a, b) => Number(b.p.rmCode === holding) - Number(a.p.rmCode === holding) || b.p.limitingShare - a.p.limitingShare)
              .map(({ p, s }) => {
                const isHolding = p.rmCode === holding;
                const pointed = p.rmCode === pointAt;
                const meta = PART_STATUS[s];
                return (
                  <tr
                    key={p.rmCode}
                    ref={pointed ? pointRef : undefined}
                    className={cn("border-b border-border/60 align-top last:border-0", isHolding && "bg-bad-soft/60", pointed && "outline-3 -outline-offset-3 outline-now")}
                    data-holding={isHolding || undefined}
                    data-pointed={pointed || undefined}
                  >
                    <td className="px-3 py-2.5">
                      <span className={cn(isHolding && "font-semibold")}>{p.name}</span>
                      {isHolding && <span className="block text-sm font-semibold text-bad">Holding it back</span>}
                      {pointed && <span className="block text-sm font-semibold">The part from the problems inbox</span>}
                    </td>
                    <td className="px-3 py-2.5 text-right">{units(p.neededQty)}</td>
                    <td className="px-3 py-2.5 text-right">{units(p.reservedStock + Math.min(p.freeStock, 1e9))}</td>
                    <td className="px-3 py-2.5">
                      <StatusBadge tone={meta.tone} icon={STATUS_ICON[s]}>
                        {meta.label}
                      </StatusBadge>
                    </td>
                    <td className="px-3 py-2.5">
                      {p.purchaseOrders.length > 0 && (
                        <ul className="space-y-1">
                          {p.purchaseOrders.map((o) => (
                            <li key={o.poLineId}>
                              <DrillLink to={{ ...crumb, line: lineId, po: o.poId }} className="font-semibold text-info underline-offset-4 hover:underline">
                                {o.poId}
                              </DrillLink>{" "}
                              <span className="text-sm text-muted-foreground">
                                {o.vendorName}, {o.daysOverdue > 0 ? `${o.daysOverdue} days late` : `due ${day(o.promisedDate)}`}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                      {p.notOrderedQty > 0 ? (
                        <NotOrdered part={p} hasPo={p.purchaseOrders.length > 0} />
                      ) : (
                        p.purchaseOrders.length === 0 && <span className="text-sm text-muted-foreground">None needed</span>
                      )}
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>

      {!past && !blocked && parts.some((p) => partStatus(p, false) !== "in_stock") && (
        <WhatIfInline
          asOf={asOf}
          month={month}
          defaultDate={addDays(asOf, 3)}
          orderLabel={orderLabel}
          choices={[...parts]
            .filter((p) => partStatus(p, false) !== "in_stock" && p.neededQty > 0)
            .sort((a, b) => b.limitingShare - a.limitingShare)
            .map((p) => ({
              id: p.rmCode,
              label: `What if ${p.name.toLowerCase()} arrives on…`,
              needsDate: true,
              build: (date: string) => [{ kind: "partArrives" as const, rmCode: p.rmCode, soId: line.soId, date }],
              link: { kind: "arrives", part: p.rmCode, order: line.soId },
            }))}
        />
      )}
      {blocked && (
        <WhatIfInline
          asOf={asOf}
          month={month}
          defaultDate={asOf}
          orderLabel={orderLabel}
          choices={[{ id: "bom", label: "What if the design is approved today?", needsDate: false, build: () => [{ kind: "bomApproved", fgCode: line.fgCode }], link: { kind: "design", product: line.fgCode } }]}
        />
      )}
    </div>
  );
}

/**
 * A part nobody has ordered: say what the score assumes (a PO raised today, D-013) and when
 * the part would then be ready, so "Not ordered" never reads as "never arrives".
 */
function NotOrdered({ part: p, hasPo }: { part: PlanLineDetail["parts"][number]; hasPo: boolean }) {
  const t = p.ifOrderedToday;
  const qty = hasPo ? `${units(p.notOrderedQty)} more not ordered.` : p.notOrderedQty < p.neededQty ? `${units(p.notOrderedQty)} not ordered.` : "Not ordered.";
  return (
    <p className={cn("text-sm", hasPo && "mt-1")} data-testid="not-ordered">
      <span className="font-semibold">{qty}</span>{" "}
      <span className="text-muted-foreground">
        {!t
          ? "The score assumes nothing more arrives."
          : t.readyBy
            ? `The score assumes it is ordered today${t.vendorName ? ` from ${t.vendorName}` : ""}: it arrives and clears quality check about ${day(t.readyBy)}.`
            : "The score assumes it is ordered today, with a typical lead time: no supplier has supplied this part before."}
      </span>
    </p>
  );
}

const STATUS_ICON = {
  built: ICONS.good,
  in_stock: ICONS.stock,
  waiting_qc: ICONS.qc,
  po_on_time: ICONS.truck,
  po_unapproved: ICONS.neutral,
  po_late: ICONS.late,
  not_ordered: ICONS.missing,
  design: ICONS.design,
} as const;

/**
 * The parts at a glance (UI v2): one tile per part in its status colour, icon and word; the
 * part holding the line back first, wider and ringed. The table under it has every number.
 */
function PartsStrip({ parts, blocked, holding }: { parts: PlanLineDetail["parts"]; blocked: boolean; holding: string | null }) {
  const TILE = {
    good: "border-good/40 bg-good-soft text-good",
    info: "border-info/40 bg-info-soft text-info",
    warn: "border-warn/40 bg-warn-soft text-warn",
    bad: "border-bad/40 bg-bad-soft text-bad",
    neutral: "border-border bg-raised text-muted-foreground",
  } as const;
  const sorted = [...parts].sort((a, b) => Number(b.rmCode === holding) - Number(a.rmCode === holding) || b.limitingShare - a.limitingShare);
  const counts = new Map<string, number>();
  for (const p of parts) counts.set(PART_STATUS[partStatus(p, blocked)].label, (counts.get(PART_STATUS[partStatus(p, blocked)].label) ?? 0) + 1);
  return (
    <section aria-label="Parts at a glance">
      <p className="text-sm text-muted-foreground">
        {plural(parts.length, "part")}: {[...counts].map(([l, n]) => `${n} ${l.charAt(0).toLowerCase()}${l.slice(1)}`).join(", ")}.
      </p>
      <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4" data-testid="parts-strip">
        {sorted.map((p) => {
          const st = partStatus(p, blocked);
          const meta = PART_STATUS[st];
          const Icon = STATUS_ICON[st];
          const isHolding = p.rmCode === holding;
          return (
            <li
              key={p.rmCode}
              className={cn("flex min-w-0 flex-col gap-1 rounded-[8px] border px-3 py-2", TILE[meta.tone], isHolding && "col-span-2 border-2 border-bad ring-2 ring-bad/30 ring-offset-2 ring-offset-card")}
              data-holding={isHolding || undefined}
            >
              <span className="flex items-center gap-1.5 text-sm font-semibold">
                <Icon aria-hidden className="size-4 shrink-0" />
                {isHolding ? `Holding it back: ${meta.label.charAt(0).toLowerCase()}${meta.label.slice(1)}` : meta.label}
              </span>
              <span className={cn("break-words text-foreground", isHolding ? "text-lg font-semibold" : "text-sm")}>
                {p.name}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------------------------

function Callout({ title, icon: Icon, children }: { title: string; icon: typeof ICONS.late; children: React.ReactNode }) {
  return (
    <div className="flex gap-4 rounded-[10px] border border-bad/25 bg-bad-soft px-5 py-4">
      <Icon aria-hidden className="mt-0.5 size-6 shrink-0 text-bad" />
      <div>
        <p className="text-lg font-semibold">{title}</p>
        <p className="mt-1 text-base">{children}</p>
      </div>
    </div>
  );
}

function RowsTable({ head, rows, foot }: { head: string[]; rows: { key: string; to: DrillState; cells: React.ReactNode[] }[]; foot: React.ReactNode[] }) {
  const { open } = useDrill();
  const numeric = (i: number) => i === 2 || i === 3;
  return (
    <div className="overflow-x-auto rounded-[8px] border border-border">
      <table className="w-full text-base">
        <thead className="border-b border-border bg-raised text-left text-sm text-muted-foreground">
          <tr>
            {head.map((h, i) => (
              <th key={i} className={cn("px-3 py-2 font-medium", numeric(i) && "text-right")}>
                {h}
              </th>
            ))}
            <th className="w-8" />
          </tr>
        </thead>
        <tbody className="tabular">
          {rows.map((r) => (
            // The first cell is a real button (keyboard, screen readers); the whole row is
            // clickable for the mouse. A button's click bubbles to the row, so it needs no handler.
            <tr
              key={r.key}
              onClick={() => open(r.to)}
              className="cursor-pointer border-b border-border/60 align-top transition-colors last:border-0 hover:bg-raised focus-within:bg-raised"
            >
              {r.cells.map((c, i) => (
                <td key={i} className={cn("px-3 py-2.5", numeric(i) && "text-right")}>
                  {i === 0 ? (
                    <button type="button" className="rounded-sm text-left underline-offset-4 hover:underline">
                      {c}
                    </button>
                  ) : (
                    c
                  )}
                </td>
              ))}
              <td className="px-2 py-3 text-muted-foreground">
                <ChevronRight aria-hidden className="size-4" />
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="tabular border-t-2 border-border font-semibold">
          <tr>
            {foot.map((c, i) => (
              <td key={i} className={cn("px-3 py-2", numeric(i) && "text-right")}>
                {c}
              </td>
            ))}
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function sum<T>(xs: T[], f: (x: T) => number): number {
  return xs.reduce((a, x) => a + f(x), 0);
}

export type { PlanLineDetail };

const TABBABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Keep Tab inside the panel. The dialog's own trap can miss controls that appear after it
 * opens (a "Show more" shows only once its text is measured as cut off), and Tab from the
 * last of them then left the panel (D-042: focus never falls back to the page).
 */
function wrapTab(e: React.KeyboardEvent<HTMLElement>) {
  if (e.key !== "Tab") return;
  const els = [...e.currentTarget.querySelectorAll<HTMLElement>(TABBABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);
  if (els.length === 0) return;
  const first = els[0];
  const last = els[els.length - 1];
  const active = document.activeElement;
  if (e.shiftKey && (active === first || active === e.currentTarget.querySelector("h2"))) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && active === last) {
    e.preventDefault();
    first.focus();
  }
}
