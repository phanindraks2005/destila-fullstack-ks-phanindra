"use client";

import { useMemo } from "react";
import { ArrowRight, Check, ChevronDown, Info } from "lucide-react";
import { applyFilters, callFirst, facetCounts, naiveSums, SEVERITIES, totals, type Facet, type InboxRow, type Severity, type Stage } from "@/lib/inbox/model";
import { scoreTopAction, WHY_THEY_DIFFER, type PlanStepLite } from "@/lib/inbox/score-action";
import { PHASES, crore, leadOf, ownerStats, stageStats, type StageStat } from "@/lib/inbox/summary";
import { day, plural, rupees, units } from "@/lib/ui/format";
import { AS_OF_MAX, href } from "@/lib/ui/params";
import { cn } from "@/lib/utils";
import { Initials } from "@/components/actions/bits";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { FilterBar } from "./filter-bar";
import { CallFirst, UrgentList } from "./my-work";
import { SEVERITY } from "./severity";
import { InboxTree } from "./tree";
import { useInboxState } from "./use-inbox-state";

const ALL_FACETS: Facet[] = ["customer", "owner", "stage", "severity", "vendor", "cause"];
const panel = "rounded-[14px] border border-border px-5 py-4";

/**
 * The Problems inbox (UI v3 part 2, D-074; docs/design-v3/InboxCEO.dc.html and InboxBuyer.dc.html):
 * the company's Value Chain Inbox export, in two modes.
 *  - Overview (the CEO): an answer-first headline, the severities, the seven stages in three
 *    phases, the customers waiting and who has to act. A stage, a severity or a customer
 *    filters the list below; a person opens their own list.
 *  - My work (a buyer): one person's problems, who to call first, our plan's top action for them
 *    and the urgent list.
 * Every money total counts each product once and each order once (D-045).
 */
export function InboxScreen({ rows, roles, exportDate, planSteps = null }: { rows: InboxRow[]; roles: Record<string, string>; exportDate: string; planSteps?: PlanStepLite[] | null }) {
  const s = useInboxState();
  const { mode, filters } = s;
  const owner = mode === "work" ? filters.owner[0] : undefined;
  const shown = useMemo(() => applyFilters(rows, filters), [rows, filters]);

  return (
    <div className="flex flex-col gap-[18px]">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <ExportNote exportDate={exportDate} />
        <div role="group" aria-label="Inbox view" className="flex gap-0.5 rounded-[8px] border border-input p-[3px] text-sm">
          {(
            [
              ["overview", "Overview"],
              ["work", "My work"],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => s.setMode(m)}
              className={cn("rounded-[6px] px-3.5 py-1.5 text-faint transition-colors hover:text-foreground", mode === m && "bg-primary font-bold text-primary-foreground hover:text-primary-foreground")}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {mode === "overview" ? <Overview rows={rows} shown={shown} s={s} roles={roles} /> : <MyWork rows={rows} shown={shown} owner={owner} s={s} roles={roles} planSteps={planSteps} />}
    </div>
  );
}

type State = ReturnType<typeof useInboxState>;

// ---------------------------------------------------------------------------------
// Overview (the CEO)
// ---------------------------------------------------------------------------------

function Overview({ rows, shown, s, roles }: { rows: InboxRow[]; shown: InboxRow[]; s: State; roles: Record<string, string> }) {
  const f = s.filters;
  const t = totals(shown);
  const naive = naiveSums(shown);
  const filtered = shown.length !== rows.length;
  const lead = leadOf(shown);
  const sev = facetCounts(rows, f, "severity");
  const stages = stageStats(applyFilters(rows, f, "stage"));
  const customers = facetCounts(rows, f, "customer");
  const owners = ownerStats(applyFilters(rows, f, "owner"), [...new Set(rows.map((r) => r.owner))]);

  return (
    <>
      <section aria-labelledby="inbox-head" className="grid grid-cols-1 items-end gap-x-10 gap-y-5 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div>
          <h1
            id="inbox-head"
            className="headline-v3 text-balance text-[38px] leading-[1.05] xl:text-[44px]"
            data-testid="inbox-big"
            data-value={t.valueAtRisk}
            data-parts={t.parts}
            data-order-value={t.orderValue}
          >
            {filtered ? "With these filters: " : ""}
            {rupees(t.valueAtRisk)} of products {t.products === 1 ? "is" : "are"} waiting on {plural(t.parts, "part problem")}.
          </h1>
          <p className="mt-3 text-[17px] leading-normal text-muted-foreground" data-testid="inbox-sub">
            {lead ? (
              <>
                {lead.opening} <b className="font-semibold text-foreground">{lead.where}</b> {lead.rest}: {lead.detail}{" "}
                {lead.critical > 0 ? `${plural(lead.critical, "problem")} ${lead.critical === 1 ? "is" : "are"} critical.` : "None is critical."}
              </>
            ) : (
              "No problems match these filters."
            )}
          </p>
          <p className="mt-2 text-sm text-faint" data-testid="inbox-facts">
            {plural(t.products, "product")} on {plural(t.orders, "order")} for {plural(t.customers, "customer")}; those orders are worth {rupees(t.orderValue)} in all.
            {t.unknownProducts > 0 && <> {unknownText(shown)}</>}
          </p>
        </div>
        <SeverityTiles counts={sev} onToggle={(k) => s.toggle("severity", k)} />
      </section>

      <section aria-labelledby="by-stage" className={panel}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="by-stage" className="text-[17px] font-bold">
            Where they are stuck
          </h2>
          <span className="text-sm text-faint">Problems · value waiting · typical days stuck. Click a stage to list it.</span>
        </div>
        <StageMap stats={stages} selected={f.stage} onToggle={(k) => s.toggle("stage", k)} />
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <section aria-labelledby="by-customer" className={panel}>
          <h2 id="by-customer" className="text-[17px] font-bold">
            Which customers are waiting
          </h2>
          <CustomerList items={customers} onToggle={(k) => s.toggle("customer", k)} />
          {t.parts > 0 && (
            <p className="mt-3 text-sm text-faint" data-testid="count-once-note">
              Value is counted once per product and once per order. Adding up the export&rsquo;s rows would say {rupees(naive.valueAtRisk)} at risk and {rupees(naive.orderValue)} of orders.
            </p>
          )}
        </section>
        <section aria-labelledby="by-owner" className={panel}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 id="by-owner" className="text-[17px] font-bold">
              Who has to act
            </h2>
            <span className="text-sm text-faint">Click a name for their list</span>
          </div>
          <p className="mt-1 text-sm text-faint">A product waiting on two people counts for both, so these add up to more than the total.</p>
          <OwnerGrid owners={owners} roles={roles} onOpen={(o) => s.setOwner(o)} />
        </section>
      </div>

      <section aria-labelledby="list" className={cn(panel, "py-5")}>
        <h2 id="list" className="mb-4 text-[17px] font-bold">
          The problems, by customer
        </h2>
        <FilterBar rows={rows} filters={f} facets={ALL_FACETS} onSetFacet={s.setFacet} onToggle={s.toggle} onQuery={s.setQuery} onClearAll={s.clearAll} shown={shown.length} />
        <div className="mt-4">
          <InboxTree rows={shown} />
        </div>
      </section>
    </>
  );
}

function unknownText(rows: InboxRow[]): string {
  const unknown = [...new Map(rows.filter((r) => r.valueAtRisk === null).map((r) => [`${r.soId}|${r.fgCode}`, r])).values()];
  return unknown.length === 1
    ? `${unknown[0].fgName} on ${unknown[0].soId} has no value in the export (it is not on the order): value unknown, not counted as ₹0.`
    : `${plural(unknown.length, "product")} have no value in the export: value unknown, not counted as ₹0.`;
}

/** Critical / Warning / Watch: three toggles in one hairline strip (each filters the list). */
function SeverityTiles({ counts, onToggle }: { counts: ReturnType<typeof facetCounts>; onToggle: (k: string) => void }) {
  const by = new Map(counts.map((c) => [c.key, c]));
  return (
    <ul className="grid grid-cols-3 gap-px overflow-hidden rounded-[12px] border border-border bg-border" data-testid="bars-severity">
      {SEVERITIES.map((k) => {
        const c = by.get(k);
        const Icon = SEVERITY[k].icon;
        const n = c?.parts ?? 0;
        return (
          <li key={k} className="flex">
            <button
              type="button"
              aria-pressed={!!c?.selected}
              onClick={() => onToggle(k)}
              data-key={k}
              data-value={c?.valueAtRisk ?? 0}
              data-parts={n}
              className={cn("flex w-full flex-col bg-background px-3.5 py-3 text-left transition-colors hover:bg-strip", c?.selected && "bg-nav-active hover:bg-nav-active")}
            >
              <span className={cn("mono-label-sm flex items-center gap-1.5", SEVERITY[k].text)}>
                <Icon aria-hidden className="size-3.5" />
                {k}
                {c?.selected && <Check aria-hidden className="ml-auto size-3.5 text-foreground" />}
              </span>
              <span className="sr-only">: </span>
              <span className="num-hero mt-1 text-[30px] [font-stretch:80%]">{units(n)}</span>
              <span className="sr-only">. {SEVERITY[k].help} Filter the list.</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** The seven stages in three phases; the biggest is outlined in the late colour. Each lists its problems. */
function StageMap({ stats, selected, onToggle }: { stats: StageStat[]; selected: string[]; onToggle: (k: Stage) => void }) {
  const max = Math.max(...stats.map((x) => x.parts), 1);
  const biggest = [...stats].sort((a, b) => b.parts - a.parts)[0]?.stage;
  const by = new Map(stats.map((x) => [x.stage, x]));
  return (
    <div className="mt-3 grid grid-cols-1 gap-3.5 lg:grid-cols-[3fr_2fr_2fr]" data-testid="bars-stage">
      {PHASES.map((p) => (
        <div key={p.id} role="group" aria-labelledby={`phase-${p.id}`}>
          <div id={`phase-${p.id}`} className="mono-label-sm border-b border-border pb-1.5 text-faint">
            {p.n} · {p.title}
          </div>
          <ul className={cn("mt-2 grid gap-2", p.stages.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
            {p.stages.map((stage) => {
              const x = by.get(stage)!;
              const hot = stage === biggest && x.parts > 0;
              const sel = selected.includes(stage);
              const value = x.unknownProducts === x.products && x.products > 0 ? "value unknown" : crore(x.valueAtRisk);
              return (
                <li key={stage} className="flex">
                  <button
                    type="button"
                    aria-pressed={sel}
                    onClick={() => onToggle(stage)}
                    data-key={stage}
                    data-value={x.valueAtRisk}
                    data-parts={x.parts}
                    data-biggest={hot || undefined}
                    className={cn(
                      "flex w-full flex-col rounded-[10px] border bg-strip px-3 py-2.5 text-left transition-colors hover:border-hairline-strong",
                      hot ? "border-urgent bg-nav-active" : "border-border",
                      sel && "border-foreground",
                    )}
                  >
                    <span className="flex min-h-9 items-start gap-1 text-sm leading-tight text-muted-foreground">
                      <span className="flex-1">{x.label}</span>
                      {sel && <Check aria-hidden className="size-3.5 shrink-0 text-foreground" />}
                    </span>
                    <span className="sr-only">: </span>
                    <span className={cn("num-hero text-[32px] leading-[1.1] [font-stretch:80%]", !x.parts && "text-faint")}>{units(x.parts)}</span>
                    <span className="sr-only"> {x.parts === 1 ? "problem" : "problems"}, </span>
                    <span className="text-sm">{value}</span>
                    <span className="sr-only">, </span>
                    <span className="text-sm text-faint">{plural(x.typicalDays, "day")} stuck</span>
                    <span className="sr-only">{hot ? ", the biggest stage" : ""}. List them.</span>
                    <span aria-hidden className="mt-2 block h-[3px] w-full rounded-[2px] bg-border">
                      <span className={cn("block h-full rounded-[2px]", hot ? "bg-urgent" : "bg-seg-risk")} style={{ width: `${(x.parts / max) * 100}%` }} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Customers by value waiting (each product once): bar, value, problems. Each filters the list. */
function CustomerList({ items, onToggle }: { items: ReturnType<typeof facetCounts>; onToggle: (k: string) => void }) {
  const max = Math.max(...items.map((i) => i.valueAtRisk), 1);
  return (
    <ul className="mt-2.5" data-testid="bars-customer">
      {items.map((c) => {
        const value = c.unknownProducts === c.products && c.products > 0 ? "value unknown" : crore(c.valueAtRisk);
        return (
          <li key={c.key} className="border-b border-border last:border-0">
            <button
              type="button"
              aria-pressed={c.selected}
              onClick={() => onToggle(c.key)}
              data-key={c.key}
              data-value={c.valueAtRisk}
              data-parts={c.parts}
              className={cn("grid w-full grid-cols-[minmax(0,190px)_minmax(0,1fr)_84px_88px] items-center gap-3 rounded-[6px] py-2 text-left text-sm transition-colors hover:bg-strip", c.selected && "bg-nav-active")}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                {c.selected && <Check aria-hidden className="size-3.5 shrink-0" />}
                <span className="truncate">{c.key}</span>
                <span className="sr-only">: </span>
              </span>
              <span aria-hidden className="h-2 overflow-hidden rounded-[4px] bg-border">
                <span className="block h-full rounded-[4px] bg-seg-risk" style={{ width: `${(c.valueAtRisk / max) * 100}%` }} />
              </span>
              <span className="text-right font-semibold">
                {value}
                <span className="sr-only">, </span>
              </span>
              <span className="text-right text-[13px] text-faint">
                {plural(c.parts, "problem")}
                <span className="sr-only">{c.unknownProducts && c.unknownProducts < c.products ? `, ${c.unknownProducts} value unknown` : ""}. Filter the list.</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Who has to act: one card per person; a card opens that person's My work. */
function OwnerGrid({ owners, roles, onOpen }: { owners: ReturnType<typeof ownerStats>; roles: Record<string, string>; onOpen: (o: string) => void }) {
  return (
    <ul className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3" data-testid="bars-owner">
      {owners.map((o) => {
        const value = o.unknownProducts === o.products && o.products > 0 ? "value unknown" : crore(o.valueAtRisk);
        return (
          <li key={o.owner} className="flex">
            <button
              type="button"
              onClick={() => onOpen(o.owner)}
              data-key={o.owner}
              data-value={o.valueAtRisk}
              data-parts={o.parts}
              className="flex w-full flex-col rounded-[10px] border border-border bg-strip p-3 text-left transition-colors hover:border-hairline-strong"
            >
              <span className="flex items-center gap-2.5">
                <Initials name={o.owner} size="sm" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{o.owner}</span>
                  {roles[o.owner] && (
                    <span className="block text-xs text-faint">
                      <span className="sr-only">, </span>
                      {roles[o.owner]}
                    </span>
                  )}
                </span>
              </span>
              <span className="sr-only">: </span>
              <span className="mt-2.5 flex items-baseline justify-between gap-2 text-[13px]">
                <span>
                  <b className="text-xl">{units(o.parts)}</b> {o.parts === 1 ? "problem" : "problems"}
                  <span className="sr-only">, </span>
                </span>
                <span className={o.critical > 0 ? "font-semibold text-urgent" : "text-faint"}>
                  {o.critical} critical
                  <span className="sr-only">, </span>
                </span>
              </span>
              <span className="mt-0.5 text-[13px] text-faint">
                {value} of products waiting
                <span className="sr-only">. Open their list.</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function ExportNote({ exportDate }: { exportDate: string }) {
  return (
    <details className="group max-w-[46rem] text-sm" data-testid="export-note">
      <summary className="flex cursor-pointer list-none items-start gap-2 rounded-sm text-faint [&::-webkit-details-marker]:hidden">
        <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>
          The company&rsquo;s own export, as of {day(exportDate)}. It follows its own rules, so it can differ from our score.{" "}
          <span className="text-muted-foreground underline underline-offset-4 group-hover:text-foreground">How it differs</span>
        </span>
      </summary>
      <ul className="mt-2 list-disc space-y-1 pl-10 text-muted-foreground">
        <li>It lists every part short for a build, with the company&rsquo;s own severity. Our score works out how likely each build is to happen on time, and which part really holds it back.</li>
        <li>Its value at risk is the whole product&rsquo;s value. Our score counts only the units not expected on time.</li>
        <li>It covers builds from 15 Dec to 30 Jan: the rest of December&rsquo;s final plan and January&rsquo;s draft. Our December score also counts the days already gone.</li>
        <li>Stages and days in stage are the export&rsquo;s. Our score reads the dated events itself (approvals, receipts, quality checks), so a part can be in a different stage there.</li>
      </ul>
    </details>
  );
}

// ---------------------------------------------------------------------------------
// My work (a buyer)
// ---------------------------------------------------------------------------------

function MyWork({ rows, shown, owner, s, roles, planSteps }: { rows: InboxRow[]; shown: InboxRow[]; owner?: string; s: State; roles: Record<string, string>; planSteps: PlanStepLite[] | null }) {
  const owners = ownerStats(applyFilters(rows, { ...s.filters, owner: [] }), [...new Set(rows.map((r) => r.owner))]);
  const t = totals(shown);
  const calls = owner ? callFirst(shown) : [];
  if (!owner)
    return (
      <section aria-labelledby="whose">
        <h1 id="whose" className="headline-v3 text-[36px] leading-[1.08]">
          Whose work?
        </h1>
        <p className="mt-2 text-[17px] text-muted-foreground">Pick a person to see their problems, most urgent first, and which supplier to call first.</p>
        <OwnerChoices owners={owners} roles={roles} current={undefined} onPick={(o) => s.setOwner(o)} className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3" />
      </section>
    );
  const role = roles[owner];
  return (
    <>
      <section aria-labelledby="mine-head" className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0">
          <OwnerSwitch owner={owner} role={role} owners={owners} roles={roles} onPick={(o) => s.setOwner(o)} />
          <h1 id="mine-head" className="headline-v3 mt-3.5 text-balance text-[32px] leading-[1.08] xl:text-[36px]" data-testid="inbox-big" data-value={t.valueAtRisk} data-parts={t.parts} data-order-value={t.orderValue}>
            {t.parts ? (
              <>
                {plural(t.parts, "problem")} {t.parts === 1 ? "waits" : "wait"} on you. {t.critical === 0 ? "None is critical." : `${t.critical} ${t.critical === 1 ? "is" : "are"} critical.`}
                {calls[0] && (
                  <>
                    {" "}
                    <br />
                    <span className="text-good">Call {calls[0].vendor} first.</span>
                  </>
                )}
              </>
            ) : (
              `No open problems wait on ${owner}${shown.length !== rows.length ? " with these filters" : ""}.`
            )}
          </h1>
          {t.parts > 0 && (
            <p className="mt-2 text-sm text-faint" data-testid="inbox-sub">
              They hold up {rupees(t.valueAtRisk)} of products: {plural(t.products, "product")} on {plural(t.orders, "order")}.{t.unknownProducts > 0 && <> {unknownText(shown)}</>}
            </p>
          )}
        </div>
        {planSteps && <ScoreAction steps={planSteps} owner={owner} callFirstVendor={calls[0]?.vendor ?? null} />}
      </section>

      <div className="grid grid-cols-1 gap-5 min-[1400px]:grid-cols-[360px_minmax(0,1fr)] 2xl:grid-cols-[400px_minmax(0,1fr)]">
        <section aria-labelledby="call-first" className={cn(panel, "self-start px-[18px]")}>
          <CallFirst rows={shown} onPick={(v) => s.toggle("vendor", v)} picked={s.filters.vendor} />
        </section>
        <section aria-labelledby="urgent" className={cn(panel, "min-w-0")}>
          <UrgentList rows={shown}>
            <FilterBar
              rows={rows.filter((r) => r.owner === owner)}
              filters={{ ...s.filters, owner: [] }}
              facets={["customer", "stage", "severity", "vendor", "cause"]}
              onSetFacet={s.setFacet}
              onToggle={s.toggle}
              onQuery={s.setQuery}
              onClearAll={s.clearAll}
              shown={shown.length}
              compact
            />
          </UrgentList>
        </section>
      </div>
    </>
  );
}

/** The people to choose from: initials, name, role and how many problems wait on them. */
function OwnerChoices({
  owners,
  roles,
  current,
  onPick,
  className,
}: {
  owners: ReturnType<typeof ownerStats>;
  roles: Record<string, string>;
  current: string | undefined;
  onPick: (o: string) => void;
  className?: string;
}) {
  return (
    <ul className={className} data-testid="owner-picker">
      {owners.map((o) => (
        <li key={o.owner} className="flex">
          <button
            type="button"
            aria-pressed={current === o.owner}
            onClick={() => onPick(o.owner)}
            className={cn("flex w-full items-center gap-2.5 rounded-[8px] border border-border px-3 py-2 text-left text-sm transition-colors hover:border-hairline-strong hover:bg-strip", current === o.owner && "bg-nav-active")}
          >
            <Initials name={o.owner} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{o.owner}</span>{" "}
              <span className="block text-xs text-faint">
                {roles[o.owner] ? `${roles[o.owner]}, ` : ""}
                {plural(o.parts, "problem")}
              </span>
            </span>
            {current === o.owner && <Check aria-hidden className="size-4 shrink-0" />}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** "RM Rohan Mehta, buyer" with a menu of the other people (the design's owner picker). */
function OwnerSwitch({ owner, role, owners, roles, onPick }: { owner: string; role?: string; owners: ReturnType<typeof ownerStats>; roles: Record<string, string>; onPick: (o: string) => void }) {
  return (
    <Popover>
      <PopoverTrigger
        className="flex items-center gap-2 rounded-[8px] border border-input py-1.5 pl-1.5 pr-2.5 text-sm transition-colors hover:border-hairline-strong"
        data-testid="owner-switch"
      >
        <Initials name={owner} size="sm" />
        <span>
          {owner}
          {role ? `, ${role.toLowerCase()}` : ""}
        </span>
        <span className="sr-only">. Change person</span>
        <ChevronDown aria-hidden className="size-3.5" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 rounded-[12px] border border-input bg-strip p-2 ring-0">
        <p className="mono-label-sm px-1 pb-1.5 text-faint">Whose work?</p>
        <OwnerChoices owners={owners} roles={roles} current={owner} onPick={onPick} className="flex flex-col gap-1" />
      </PopoverContent>
    </Popover>
  );
}

/**
 * Our own plan's answer next to Call first (D-052). Call first ranks suppliers by value
 * waiting; our plan ranks actions by units they really get built on time. Both are shown,
 * and the reader is told in one line why they can name different suppliers.
 */
function ScoreAction({ steps, owner, callFirstVendor }: { steps: PlanStepLite[]; owner: string; callFirstVendor: string | null }) {
  const top = scoreTopAction(steps, owner, callFirstVendor);
  const planHref = (n?: number) => `${href("/actions", { month: "2026-12", asOf: AS_OF_MAX })}${n ? `#step-${n}` : ""}`;
  const link = "mt-1.5 inline-flex items-center gap-1 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground";
  return (
    <div className="w-full max-w-[420px] rounded-[12px] border border-border bg-strip px-3.5 py-3" data-testid="score-action">
      <p className="mono-label-sm text-faint">December score&rsquo;s top action for {top ? "you" : owner}</p>
      {top ? (
        <>
          <p className="mt-1.5 text-[15px] leading-snug">
            <span className="sr-only">Our December score&rsquo;s top action for {owner}: </span>
            <b className="font-semibold">{top.step.text}</b>{" "}
            <span className="whitespace-nowrap font-mono text-sm text-good" data-testid="score-action-gain" data-units={top.step.gainUnits}>
              +{units(top.step.gainUnits)} units on time
            </span>
          </p>
          <p className="mt-1.5 text-[13px] leading-snug text-faint" data-testid="score-action-why">
            {top.sameSupplier ? "That is the supplier Call first puts at the top, too." : WHY_THEY_DIFFER}
          </p>
          <a href={planHref(top.step.n)} className={link}>
            See it in the action plan
            <ArrowRight aria-hidden className="size-3.5" />
          </a>
        </>
      ) : (
        <>
          <p className="mt-1.5 text-[15px] leading-snug">
            None of the {steps.length} steps in our December plan is for {owner}. Those steps add the most units on time this month.
          </p>
          <a href={planHref()} className={link}>
            See the action plan
            <ArrowRight aria-hidden className="size-3.5" />
          </a>
        </>
      )}
    </div>
  );
}

export type { Severity };
