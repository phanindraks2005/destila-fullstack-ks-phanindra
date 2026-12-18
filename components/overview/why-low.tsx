"use client";

import Link from "next/link";
import { ArrowRight, Ban, ChevronRight, Clock, FileQuestion, LoaderCircle, Package, ShieldCheck, XCircle } from "lucide-react";
import { Expandable } from "@/components/app/expandable";
import { DrillLink } from "@/components/drill/use-drill";
import { day, plural, signedUnits, units } from "@/lib/ui/format";
import type { WhyRow } from "@/lib/ui/overview";
import { href, type View } from "@/lib/ui/params";
import type { CauseAnswer } from "@/lib/ui/why-answer";
import { CardHead } from "@/components/app/card";
import { cn } from "@/lib/utils";

/** Impact bars in the colour of what the units are: days gone are lost (red), the rest at risk (amber). */
const BAR = { part: "hatch-risk", design: "hatch-risk", slips: "hatch-risk", lost: "hatch-lost" } as const;

const ICON = { part: Package, design: FileQuestion, lost: XCircle, slips: Clock } as const;

/**
 * The three biggest reasons units are not expected on time, in units, ranked.
 * Each opens the drill-down where it costs most, and each says what to do about it:
 * its step in the action plan, the PO the score already assumes, or why nothing can help.
 */
export function WhyLow({ why, shortfall, answers, view }: { why: WhyRow[]; shortfall: number; answers?: Record<string, CauseAnswer>; view: View }) {
  const top = why.slice(0, 3);
  const max = Math.max(...top.map((w) => w.units), 1);
  return (
    <section aria-labelledby="why">
      <CardHead id="why" title={<>Why it&rsquo;s low</>} help={`${units(shortfall)} planned units are not expected on time. The biggest causes, and what to do about each:`} />
      <ol className="mt-5 space-y-6" data-testid="why-low">
        {top.map((w) => {
          const Icon = ICON[w.kind];
          const clickable = w.target.line || w.target.day;
          const head = (
            <>
              <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-[8px]", w.kind === "lost" ? "bg-bad-soft text-bad" : "bg-warn-soft text-warn")}>
                <Icon className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-4">
                  <p className="text-lg font-semibold leading-snug">{w.title}</p>{" "}
                  <p className="shrink-0 text-lg">
                    <span className="tabular font-semibold">{units(w.units)}</span> <span className="text-muted-foreground">units</span>
                  </p>
                </div>
                <div aria-hidden className="mt-2 h-2.5 w-full rounded-full bg-muted">
                  <div className={cn("h-full rounded-full", BAR[w.kind])} style={{ width: `${Math.max((w.units / max) * 100, 2)}%` }} />
                </div>
              </div>
              {clickable && <ChevronRight aria-hidden className="mt-1 size-5 shrink-0 text-muted-foreground" />}
            </>
          );
          return (
            <li key={w.key} data-cause={w.key}>
              {clickable ? (
                <DrillLink
                  to={w.target}
                  className="-mx-3 flex gap-3 rounded-[8px] px-3 pt-2 pb-1 transition-colors hover:bg-raised focus-visible:bg-raised"
                  aria-label={`${w.title}: ${units(w.units)} units. Open details.`}
                >
                  {head}
                </DrillLink>
              ) : (
                <div className="-mx-3 flex gap-3 px-3 pt-2 pb-1">{head}</div>
              )}
              <div className="pl-12">
                <Expandable lines={3} className="mt-1 text-base text-muted-foreground">
                  {w.detail.startsWith(`${w.title}: `) ? w.detail.slice(w.title.length + 2).replace(/^./, (c) => c.toUpperCase()) : w.detail}
                </Expandable>
                {w.kind !== "slips" && w.orders > 1 && <p className="mt-1 text-sm text-muted-foreground">Across {plural(w.orders, "order")}.</p>}
                <Answer answer={answers?.[w.key]} view={view} />
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Answer({ answer, view }: { answer?: CauseAnswer; view: View }) {
  const box = "mt-3 flex gap-3 rounded-[8px] border px-4 py-3 text-base";
  if (!answer)
    return (
      <p className={`${box} border-border bg-raised text-muted-foreground`}>
        <LoaderCircle aria-hidden className="mt-0.5 size-5 shrink-0 animate-spin motion-reduce:animate-none" />
        Finding the best action for this…
      </p>
    );
  if (answer.kind === "step")
    return (
      <div className={`${box} border-info/30 bg-info-soft`} data-answer="step">
        <ArrowRight aria-hidden className="mt-0.5 size-5 shrink-0 text-info" />
        <div>
          <p>
            <span className="font-semibold">Best action: step {answer.step} of the plan.</span> {answer.text}, {answer.owner}.{" "}
            <span className="tabular font-semibold">{signedUnits(answer.gainUnits)}</span> units on time.
          </p>
          {answer.note && <p className="mt-1 text-muted-foreground">{answer.note}</p>}
          <Link
            href={`${href("/actions", view)}#step-${answer.step}`}
            className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-info underline-offset-4 hover:underline"
          >
            See step {answer.step} in the action plan
            <ChevronRight aria-hidden className="size-4" />
          </Link>
        </div>
      </div>
    );
  if (answer.kind === "assumed")
    return (
      <div className={`${box} border-border bg-raised`} data-answer="assumed">
        <ShieldCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
        <div>
          <p>
            <span className="font-semibold">Already assumed in the score:</span> {answer.text}, {answer.owner}. If nobody does it, about{" "}
            <span className="tabular font-semibold">{units(answer.lossIfNot)}</span> more units are lost.
            {answer.late && ` Even ordered today it is ready only about ${day(answer.readyBy)}, after some builds need it: that is why it still costs units.`}
          </p>
          <Link href={`${href("/actions", view)}#assumed-section`} className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-info underline-offset-4 hover:underline">
            See what the score assumes
            <ChevronRight aria-hidden className="size-4" />
          </Link>
        </div>
      </div>
    );
  return (
    <p className={`${box} border-border bg-raised`} data-answer="none">
      <Ban aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
      <span>
        <span className="font-semibold">No action in the plan. </span>
        {answer.text}
      </span>
    </p>
  );
}
