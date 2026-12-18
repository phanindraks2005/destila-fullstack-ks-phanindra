"use client";

import { useMemo } from "react";
import { ArrowRight, Info, LayoutList, Target, UserRound } from "lucide-react";
import { applyFilters, callFirst, facetCounts, naiveSums, SEVERITIES, totals, type Facet, type InboxRow, type Severity } from "@/lib/inbox/model";
import { scoreTopAction, WHY_THEY_DIFFER, type PlanStepLite } from "@/lib/inbox/score-action";
import { day, plural, rupees, units } from "@/lib/ui/format";
import { AS_OF_MAX, href } from "@/lib/ui/params";
import { cn } from "@/lib/utils";
import { BarList, OwnerCards, Pipeline } from "./bars";
import { Card, CardHead } from "@/components/app/card";
import { FilterBar } from "./filter-bar";
import { CallFirst, UrgentList } from "./my-work";
import { Initials } from "@/components/actions/bits";
import { SEVERITY, SeverityBadge } from "./severity";
import { InboxTree, valueText } from "./tree";
import { useInboxState } from "./use-inbox-state";

const ALL_FACETS: Facet[] = ["customer", "owner", "stage", "severity", "vendor", "cause"];

/**
 * The Problems inbox: the company's Value Chain Inbox export, in two modes.
 *  - Overview (the CEO): where the value at risk is, by customer, owner, stage, severity.
 *    Every number filters the list below.
 *  - My work (a buyer): one owner's problems, most urgent first, and which supplier to call first.
 * Every total counts each product once and each order once (D-045).
 */
export function InboxScreen({ rows, roles, exportDate, planSteps = null }: { rows: InboxRow[]; roles: Record<string, string>; exportDate: string; planSteps?: PlanStepLite[] | null }) {
  const s = useInboxState();
  const { mode, filters } = s;
  const owner = mode === "work" ? filters.owner[0] : undefined;
  const shown = useMemo(() => applyFilters(rows, filters), [rows, filters]);
  const t = totals(shown);
  const naive = naiveSums(shown);
  const filtered = shown.length !== rows.length;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div role="group" aria-label="View" className="flex rounded-[8px] border border-border bg-card p-1">
          {(
            [
              ["overview", "Overview", LayoutList],
              ["work", "My work", UserRound],
            ] as const
          ).map(([m, label, Icon]) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => s.setMode(m)}
              className={cn(
                "inline-flex items-center gap-2 rounded-[6px] px-4 py-2 text-base text-muted-foreground transition-colors hover:text-foreground",
                mode === m && "bg-primary font-semibold text-primary-foreground hover:text-primary-foreground",
              )}
            >
              <Icon aria-hidden className="size-5" />
              {label}
            </button>
          ))}
        </div>
        <ExportNote exportDate={exportDate} />
      </div>

      {mode === "overview" ? (
        <>
          <Headline
            raw={{
              value: t.valueAtRisk,
              parts: t.parts,
              orderValue: t.orderValue,
            }}
            big={rupees(t.valueAtRisk, true)}
            sentence={
              filtered
                ? `With these filters: products worth ${rupees(t.valueAtRisk)} are waiting on ${plural(t.parts, "part problem")}.`
                : `Products worth ${rupees(t.valueAtRisk)} are waiting on ${plural(t.parts, "part problem")}.`
            }
          >
            {plural(t.products, "product")} on {plural(t.orders, "order")} for {plural(t.customers, "customer")}; those orders are worth {rupees(t.orderValue)} in all.{" "}
            {t.critical > 0 && (
              <>
                {plural(t.critical, "problem")} {t.critical === 1 ? "is" : "are"} critical.{" "}
              </>
            )}
            {t.unknownProducts > 0 && <UnknownNote rows={shown} />}
          </Headline>
          <CountOnceNote naive={naive} t={t} />
          <OverviewBands rows={rows} s={s} roles={roles} />
          <Card as="section" i={6} aria-labelledby="list" className="mt-5">
            <h2 id="list" className="mb-4 text-xl font-semibold tracking-tight">
              The problems, by customer
            </h2>
            <FilterBar rows={rows} filters={filters} facets={ALL_FACETS} onSetFacet={s.setFacet} onToggle={s.toggle} onQuery={s.setQuery} onClearAll={s.clearAll} shown={shown.length} />
            <div className="mt-4">
              <InboxTree rows={shown} />
            </div>
          </Card>
        </>
      ) : (
        <MyWork rows={rows} shown={shown} owner={owner} s={s} roles={roles} planSteps={planSteps} />
      )}
    </div>
  );
}

function Headline({ big, sentence, children, raw }: { big: string; sentence: string; children: React.ReactNode; raw?: { value: number; parts: number; orderValue: number } }) {
  return (
    <Card as="section" hero i={0} aria-labelledby="inbox-head" className="mt-5 grid grid-cols-1 items-end gap-x-12 gap-y-4 lg:grid-cols-[auto_1fr]">
      <p className="glow-score tabular font-display text-[6.5rem] font-semibold leading-[0.85] tracking-tight" data-testid="inbox-big" data-value={raw?.value} data-parts={raw?.parts} data-order-value={raw?.orderValue}>
        {big}
      </p>
      <div className="max-w-[46rem] pb-2">
        <h1 id="inbox-head" className="text-balance text-[2.25rem] font-semibold leading-[1.15] tracking-tight">
          {sentence}
        </h1>
        <p className="mt-3 text-xl leading-relaxed text-muted-foreground" data-testid="inbox-sub">
          {children}
        </p>
      </div>
    </Card>
  );
}

/** The data trap, shown where the totals are (D-045). */
function CountOnceNote({ naive, t }: { naive: { valueAtRisk: number; orderValue: number }; t: ReturnType<typeof totals> }) {
  if (!t.parts) return null;
  return (
    <p className="mt-4 flex gap-2 rounded-[8px] border border-border bg-raised/60 px-4 py-3 text-base text-muted-foreground" data-testid="count-once-note">
      <Info aria-hidden className="mt-0.5 size-5 shrink-0 text-info" />
      <span>
        Counted once per product and once per order. The export repeats each product&rsquo;s value on every one of its part rows, and each order&rsquo;s value on every row of the order: adding up the rows would say{" "}
        {rupees(naive.valueAtRisk)} at risk and {rupees(naive.orderValue)} of orders.
      </span>
    </p>
  );
}

function UnknownNote({ rows }: { rows: InboxRow[] }) {
  const unknown = [...new Map(rows.filter((r) => r.valueAtRisk === null).map((r) => [`${r.soId}|${r.fgCode}`, r])).values()];
  return (
    <>
      {unknown.length === 1
        ? `${unknown[0].fgName} on ${unknown[0].soId} has no value in the export (it is not on the order): value unknown, not counted as ₹0.`
        : `${plural(unknown.length, "product")} have no value in the export: value unknown, not counted as ₹0.`}
    </>
  );
}

function ExportNote({ exportDate }: { exportDate: string }) {
  return (
    <details className="group max-w-[44rem] text-base" data-testid="export-note">
      <summary className="flex cursor-pointer list-none items-start gap-2 rounded-sm text-muted-foreground [&::-webkit-details-marker]:hidden">
        <Info aria-hidden className="mt-0.5 size-5 shrink-0" />
        <span>
          This is the company&rsquo;s own export, as of {day(exportDate)}. It follows its own rules, so it can differ from our score.{" "}
          <span className="font-semibold text-info underline-offset-4 group-hover:underline">How it differs</span>
        </span>
      </summary>
      <ul className="mt-2 list-disc space-y-1 pl-12 text-muted-foreground">
        <li>It lists every part short for a build, with the company&rsquo;s own severity. Our score works out how likely each build is to happen on time, and which part really holds it back.</li>
        <li>Its value at risk is the whole product&rsquo;s value. Our score counts only the units not expected on time.</li>
        <li>It covers builds from 15 Dec to 30 Jan: the rest of December&rsquo;s final plan and January&rsquo;s draft. Our December score also counts the days already gone.</li>
        <li>Stages and days in stage are the export&rsquo;s. Our score reads the dated events itself (approvals, receipts, quality checks), so a part can be in a different stage there.</li>
      </ul>
    </details>
  );
}

// ---------------------------------------------------------------------------------
// Overview: four clickable views of the same problems
// ---------------------------------------------------------------------------------

type State = ReturnType<typeof useInboxState>;

function OverviewBands({ rows, s, roles }: { rows: InboxRow[]; s: State; roles: Record<string, string> }) {
  const f = s.filters;
  const customers = facetCounts(rows, f, "customer");
  const owners = facetCounts(rows, f, "owner");
  const stages = facetCounts(rows, f, "stage");
  const sev = facetCounts(rows, f, "severity");
  return (
    <div className="mt-5 grid grid-cols-12 gap-4 xl:gap-5">
      <Band i={1} className="col-span-12" id="by-stage" title="Where it is stuck" help="Problems per stage, in the order a part moves through them. They add up to the total.">
        <Pipeline
          testId="bars-stage"
          onToggle={(k) => s.toggle("stage", k)}
          items={stages.map((c) => ({
            key: c.key,
            label: c.key,
            tail: "Filter the list.",
            measure: c.parts,
            value: units(c.parts),
            detail: `${c.parts === 1 ? "problem" : "problems"}, ${plural(c.products, "product")}`,
            selected: c.selected,
            raw: { value: c.valueAtRisk, parts: c.parts },
          }))}
        />
      </Band>
      <Band i={2} className="col-span-12 xl:col-span-7" id="by-customer" title="Who is waiting" help="Value at risk per customer. A product has one customer, so these add up to the total.">
        <BarList
          testId="bars-customer"
          onToggle={(k) => s.toggle("customer", k)}
          items={customers.map((c) => ({
            key: c.key,
            label: c.key,
            tail: "That is the value at risk for this customer. Filter the list.",
            measure: c.valueAtRisk,
            value: barValue(c),
            detail: withUnknown(plural(c.parts, "problem"), c),
            selected: c.selected,
            raw: { value: c.valueAtRisk, parts: c.parts },
          }))}
        />
      </Band>
      <Band i={3} className="col-span-12 xl:col-span-5" id="by-severity" title="How urgent" help="The company's own severity. Every part of a product has the same severity, so values add up to the total.">
        <SeverityStrip counts={sev} />
        <BarList
          testId="bars-severity"
          compact
          onToggle={(k) => s.toggle("severity", k)}
          items={sev.map((c) => ({
            key: c.key,
            label: <SeverityBadge severity={c.key as Severity} />,
            tail: `${SEVERITY[c.key as Severity].help} Filter the list.`,
            measure: c.parts,
            value: plural(c.parts, "problem"),
            detail: withUnknown(barValue(c), c),
            selected: c.selected,
            barClass: SEVERITY[c.key as Severity].bar,
            raw: { value: c.valueAtRisk, parts: c.parts },
          }))}
        />
      </Band>
      <Band
        i={4}
        className="col-span-12"
        id="by-owner"
        title="Who holds it up"
        help="Value of the products each person's problems hold up. A product waiting on two people counts for both, so these add up to more than the total."
      >
        <OwnerCards
          testId="bars-owner"
          onToggle={(k) => s.toggle("owner", k)}
          items={owners.map((o) => ({
            key: o.key,
            label: o.key,
            sub: roles[o.key],
            tail: "That is the value of the products this person's problems hold up. Filter the list.",
            measure: o.valueAtRisk,
            value: barValue(o),
            detail: withUnknown(plural(o.parts, "problem"), o),
            selected: o.selected,
            raw: { value: o.valueAtRisk, parts: o.parts },
          }))}
        />
      </Band>
    </div>
  );
}

/** Bar values: rupees only; "value unknown" products are named on the line below (withUnknown). */
const barValue = (c: { valueAtRisk: number; unknownProducts: number; products: number }) => (c.unknownProducts === c.products && c.products > 0 ? "value unknown" : rupees(c.valueAtRisk));
const withUnknown = (text: string, c: { unknownProducts: number; products: number }) => (c.unknownProducts && c.unknownProducts < c.products ? `${text}, ${c.unknownProducts} value unknown` : text);

function Band({ id, title, help, children, className, i }: { id: string; title: string; help: string; children: React.ReactNode; className?: string; i: number }) {
  return (
    <Card as="section" i={i} aria-labelledby={id} className={className}>
      <CardHead id={id} title={title} help={help} className="mb-4" />
      {children}
    </Card>
  );
}

/** The severity split as one 100% bar (problems), with the share printed inside. */
function SeverityStrip({ counts }: { counts: ReturnType<typeof facetCounts> }) {
  const total = counts.reduce((a, c) => a + c.parts, 0) || 1;
  const by = Object.fromEntries(counts.map((c) => [c.key, c.parts]));
  return (
    <div role="img" aria-label={`Severity split of ${units(total)} problems: ${SEVERITIES.map((k) => `${k.toLowerCase()} ${units(by[k] ?? 0)}`).join(", ")}.`} className="mb-3 flex h-7 w-full gap-[2px]">
      {SEVERITIES.filter((k) => (by[k] ?? 0) > 0).map((k) => (
        <div key={k} className={cn("flex h-full items-center overflow-hidden rounded-[4px] px-2 text-sm font-semibold", SEVERITY[k].bar)} style={{ width: `${((by[k] ?? 0) / total) * 100}%` }}>
          {(by[k] ?? 0) / total >= 0.08 && <span className="tabular rounded-[3px] bg-card px-1 text-foreground">{Math.round(((by[k] ?? 0) / total) * 100)}%</span>}
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------------
// My work: one person's problems and who to call
// ---------------------------------------------------------------------------------

function MyWork({ rows, shown, owner, s, roles, planSteps }: { rows: InboxRow[]; shown: InboxRow[]; owner?: string; s: State; roles: Record<string, string>; planSteps: PlanStepLite[] | null }) {
  const owners = facetCounts(rows, { ...s.filters, owner: [] }, "owner");
  const t = totals(shown);
  const calls = owner ? callFirst(shown) : [];
  return (
    <>
      <Card as="section" i={0} aria-labelledby="whose" className="mt-5">
        <h2 id="whose" className="text-lg font-semibold">
          Whose work?
        </h2>
        <div role="group" aria-labelledby="whose" className="mt-2 flex flex-wrap gap-2" data-testid="owner-picker">
          {owners.map((o) => (
            <button
              key={o.key}
              type="button"
              aria-pressed={owner === o.key}
              onClick={() => s.setOwner(owner === o.key ? null : o.key)}
              className={cn(
                "flex items-center gap-3 rounded-[8px] border px-3 py-2 text-left text-base transition-colors",
                owner === o.key ? "border-primary bg-primary text-primary-foreground" : "border-border bg-raised/60 hover:border-hairline-strong hover:bg-raised",
              )}
            >
              <Initials name={o.key} />
              <span>
                <span className="font-semibold">{o.key}</span>
                <span className={cn("block text-sm", owner === o.key ? "text-primary-foreground/80" : "text-muted-foreground")}>
                  {roles[o.key] ? `${roles[o.key]}, ` : ""}
                  {plural(o.parts, "problem")}
                </span>
              </span>
            </button>
          ))}
        </div>
      </Card>

      {!owner ? (
        <p className="mt-5 max-w-2xl rounded-xl border border-dashed border-hairline-strong p-6 text-lg text-muted-foreground">
          Pick a person above to see their problems, most urgent first, and which supplier to call first.
        </p>
      ) : (
        <>
          <Headline
            raw={{
              value: t.valueAtRisk,
              parts: t.parts,
              orderValue: t.orderValue,
            }}
            big={t.parts ? valueText(t).replace(" crore", " cr") : "₹0"}
            sentence={
              t.parts
                ? `${owner}: ${plural(t.parts, "problem")} holding up products worth ${rupees(t.valueAtRisk)}.${calls[0] ? ` Call ${calls[0].vendor} first.` : ""}`
                : `${owner} has no open problems${shown.length !== rows.length ? " with these filters" : ""}.`
            }
          >
            {t.parts > 0 && (
              <>
                {plural(t.products, "product")} on {plural(t.orders, "order")}. {t.critical > 0 ? `${plural(t.critical, "problem")} ${t.critical === 1 ? "is" : "are"} critical.` : "None is critical."}{" "}
                {t.unknownProducts > 0 && <UnknownNote rows={shown} />}
              </>
            )}
          </Headline>
          {planSteps && <ScoreAction steps={planSteps} owner={owner} callFirstVendor={calls[0]?.vendor ?? null} />}
          <div className="mt-5 space-y-5">
            <Card i={2}>
              <CallFirst rows={shown} />
            </Card>
            <Card as="section" i={3} aria-labelledby="mine-filters">
              <h2 id="mine-filters" className="sr-only">
                Filters
              </h2>
              <FilterBar
                rows={rows.filter((r) => r.owner === owner)}
                filters={{ ...s.filters, owner: [] }}
                facets={["customer", "stage", "severity", "vendor", "cause"]}
                onSetFacet={s.setFacet}
                onToggle={s.toggle}
                onQuery={s.setQuery}
                onClearAll={s.clearAll}
                shown={shown.length}
              />
              <div className="mt-6">
                <UrgentList rows={shown} />
              </div>
            </Card>
          </div>
        </>
      )}
    </>
  );
}

/**
 * Our own plan's answer next to Call first (D-052). Call first ranks suppliers by value
 * waiting; our plan ranks actions by units they really get built on time. Both are shown,
 * and the reader is told why they can name different suppliers.
 */
function ScoreAction({ steps, owner, callFirstVendor }: { steps: PlanStepLite[]; owner: string; callFirstVendor: string | null }) {
  const top = scoreTopAction(steps, owner, callFirstVendor);
  const planHref = (n?: number) => `${href("/actions", { month: "2026-12", asOf: AS_OF_MAX })}${n ? `#step-${n}` : ""}`;
  return (
    <div className="panel mt-5 flex gap-3 rounded-xl p-5 text-base" data-testid="score-action">
      <Target aria-hidden className="mt-0.5 size-5 shrink-0 text-info" />
      <div>
        {top ? (
          <p>
            <span className="font-semibold">Our December score&rsquo;s top action for {owner}:</span> {top.step.text}. {top.step.n > 1 ? `As step ${top.step.n} of the plan, it adds ` : "It adds "}
            <span className="tabular font-semibold" data-testid="score-action-gain" data-units={top.step.gainUnits}>
              +{units(top.step.gainUnits)} units on time
            </span>
            .{" "}
            <a href={planHref(top.step.n)} className="inline-flex items-center gap-1 font-semibold text-info underline-offset-4 hover:underline">
              See it in the action plan
              <ArrowRight aria-hidden className="size-4" />
            </a>
          </p>
        ) : (
          <p>
            <span className="font-semibold">
              None of the {steps.length} steps in our December action plan is for {owner}.
            </span>{" "}
            Those steps are the actions that add the most units on time this month.{" "}
            <a href={planHref()} className="inline-flex items-center gap-1 font-semibold text-info underline-offset-4 hover:underline">
              See the action plan
              <ArrowRight aria-hidden className="size-4" />
            </a>
          </p>
        )}
        {top && (
          <p className="mt-1 text-muted-foreground" data-testid="score-action-why">
            {top.sameSupplier ? "That is the supplier Call first puts at the top, too." : WHY_THEY_DIFFER}
          </p>
        )}
      </div>
    </div>
  );
}
