"use client";

import Link from "next/link";
import { ArrowRight, Ban, LoaderCircle, ShieldCheck } from "lucide-react";
import { Expandable } from "@/components/app/expandable";
import { DrillLink } from "@/components/drill/use-drill";
import { day, plural, signedUnits, units } from "@/lib/ui/format";
import type { WhyRow } from "@/lib/ui/overview";
import { href, type View } from "@/lib/ui/params";
import type { CauseAnswer } from "@/lib/ui/why-answer";
import { cn } from "@/lib/utils";

/**
 * "Why it's low" (UI v3, D-071): the three biggest reasons units are not expected on time,
 * drawn like Do first. One hairline panel, rows split by hairlines, a mono rank, the title and
 * its units, and a thin solid bar (lost colour for days already gone, at-risk colour for the
 * rest) sized against the biggest cause. Each cause opens the drill-down where it costs most,
 * and each ends with one line saying what to do: its plan step, the PO the score already
 * assumes, or why no action can help (D-044).
 */
export function WhyLow({ why, shortfall, answers, view }: { why: WhyRow[]; shortfall: number; answers?: Record<string, CauseAnswer>; view: View }) {
  const top = why.slice(0, 3);
  const max = Math.max(...top.map((w) => w.units), 1);
  return (
    <section aria-labelledby="why">
      <h2 id="why" className="text-[17px] font-bold">
        Why it&rsquo;s low
      </h2>
      <p className="mt-0.5 text-sm text-muted-foreground">{units(shortfall)} planned units are not expected on time. The biggest causes, and what to do about each.</p>
      <ol className="mt-3" data-testid="why-low">
        {top.map((w, i) => {
          const clickable = w.target.line || w.target.day;
          const head = (
            <>
              <span className="flex items-baseline justify-between gap-4">
                <span className="text-base font-semibold leading-snug">{w.title}</span>{" "}
                <span className="shrink-0 text-base">
                  <span className="font-semibold">{units(w.units)}</span> <span className="text-faint">units</span>
                </span>
              </span>
              <span aria-hidden className="mt-2 block h-1 w-full rounded-[2px] bg-border" data-testid="why-bar">
                <span
                  className={cn("block h-full rounded-[2px]", w.kind === "lost" ? "bg-seg-lost" : "bg-seg-risk")}
                  style={{ width: `${Math.max((w.units / max) * 100, 2)}%` }}
                />
              </span>
            </>
          );
          return (
            <li key={w.key} data-cause={w.key} data-units={Math.round(w.units)} className="grid grid-cols-[26px_minmax(0,1fr)] gap-2.5 border-t border-border py-3.5">
              <span className="mono-label pt-0.5 text-faint" aria-hidden>
                {String(i + 1).padStart(2, "0")}
              </span>
              <div className="min-w-0">
                {clickable ? (
                  <DrillLink
                    to={w.target}
                    className="-mx-1.5 block rounded-[6px] px-1.5 py-0.5 underline-offset-4 hover:bg-tile-hover focus-visible:bg-tile-hover"
                    aria-label={`${w.title}: ${units(w.units)} units. Open details.`}
                  >
                    {head}
                  </DrillLink>
                ) : (
                  <div className="py-0.5">{head}</div>
                )}
                <Expandable lines={3} className="mt-2 text-sm text-muted-foreground">
                  {w.detail.startsWith(`${w.title}: `) ? w.detail.slice(w.title.length + 2).replace(/^./, (c) => c.toUpperCase()) : w.detail}
                </Expandable>
                {w.kind !== "slips" && w.orders > 1 && <p className="mono-label-sm mt-1.5 text-faint">Across {plural(w.orders, "order")}</p>}
                <Answer answer={answers?.[w.key]} view={view} />
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const linkCls = "inline-flex items-center gap-1 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground";

/** The answer as one line: never a boxed callout (v3). */
function Answer({ answer, view }: { answer?: CauseAnswer; view: View }) {
  if (!answer)
    return (
      <p className="mt-2.5 flex items-center gap-2 text-sm text-faint">
        <LoaderCircle aria-hidden className="size-3.5 shrink-0 animate-spin motion-reduce:animate-none" />
        Finding the best action for this…
      </p>
    );
  if (answer.kind === "step")
    return (
      <div className="mt-2.5" data-answer="step">
        <p className="text-sm leading-relaxed">
          <ArrowRight aria-hidden className="mr-1.5 inline size-3.5 -translate-y-px text-good" />
          <span className="font-semibold">Best action · step {answer.step}:</span> {answer.text}, {answer.owner}{" "}
          <span className="whitespace-nowrap font-mono text-good">{signedUnits(answer.gainUnits)} units</span>
          <span className="sr-only"> on time</span>
        </p>
        {answer.note && <p className="mt-1 text-sm text-faint">{answer.note}</p>}
        <Link href={`${href("/actions", view)}#step-${answer.step}`} className={cn(linkCls, "mt-1")}>
          See step {answer.step}
          <span className="sr-only"> in the action plan</span>
          <ArrowRight aria-hidden className="size-3.5" />
        </Link>
      </div>
    );
  if (answer.kind === "assumed")
    return (
      <div className="mt-2.5" data-answer="assumed">
        <p className="text-sm leading-relaxed text-muted-foreground">
          <ShieldCheck aria-hidden className="mr-1.5 inline size-3.5 -translate-y-px text-faint" />
          <span className="font-semibold text-foreground">Already assumed in the score:</span> {answer.text}, {answer.owner}. If nobody does it, about{" "}
          <span className="font-semibold text-foreground">{units(answer.lossIfNot)}</span> more units are lost.
          {answer.late && ` Even ordered today it is ready only about ${day(answer.readyBy)}, after some builds need it: that is why it still costs units.`}
        </p>
        <Link href={`${href("/actions", view)}#assumed-section`} className={cn(linkCls, "mt-1")}>
          See what the score assumes
          <ArrowRight aria-hidden className="size-3.5" />
        </Link>
      </div>
    );
  return (
    <p className="mt-2.5 text-sm leading-relaxed text-faint" data-answer="none">
      <Ban aria-hidden className="mr-1.5 inline size-3.5 -translate-y-px" />
      {answer.text}
    </p>
  );
}
