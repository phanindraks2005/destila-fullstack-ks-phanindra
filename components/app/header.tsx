"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { CalendarDays, LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { AS_OF_MAX, AS_OF_MIN, MONTHS, href, viewOf } from "@/lib/ui/params";
import { dayWithWeekday } from "@/lib/ui/format";

const NAV = [
  { path: "/", label: "Overview" },
  { path: "/actions", label: "Action plan" },
  { path: "/what-if", label: "What-if" },
  { path: "/inbox", label: "Problems inbox" },
  { path: "/how-it-works", label: "How the score works" },
  { path: "/data-quality", label: "Data quality" },
] as const;

/** Top bar: where you are, which month, and the date the score is worked out for. */
export function AppHeader() {
  const pathname = usePathname();
  const sp = useSearchParams();
  const router = useRouter();
  const view = viewOf(sp);
  const [pending, start] = useTransition();

  const go = (next: { month?: string; asOf?: string }) =>
    start(() => router.push(href(pathname, { ...view, ...next })));

  return (
    <header className="border-b border-border bg-card">
      <div className="mx-auto flex max-w-[1360px] flex-wrap items-center gap-x-8 gap-y-3 px-6 py-3 lg:px-10">
        <Link href={href("/", view)} className="flex items-center gap-2.5 text-lg font-semibold tracking-tight">
          <span aria-hidden className="inline-block h-5 w-1.5 rounded-sm bg-now" />
          Plan readiness
        </Link>
        <nav aria-label="Screens" className="flex flex-wrap items-center gap-1">
          {NAV.map((n) => {
            const active = n.path === "/" ? pathname === "/" : pathname.startsWith(n.path);
            return (
              <Link
                key={n.path}
                href={href(n.path, view)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-md px-3 py-2 text-base text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                  active && "bg-muted font-semibold text-foreground",
                )}
              >
                {n.label}
              </Link>
            );
          })}
        </nav>
        {pathname.startsWith("/inbox") ? (
          // The inbox is the company's own export: it has no month or as-of date to pick.
          <p className="ml-auto text-base text-muted-foreground">Company export, as of {dayWithWeekday(AS_OF_MAX)}</p>
        ) : (
        <div className="ml-auto flex flex-wrap items-center gap-4">
          <div role="group" aria-label="Month" className="flex rounded-md border border-input bg-background p-0.5">
            {MONTHS.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={view.month === m.id}
                onClick={() => go({ month: m.id })}
                className={cn(
                  "rounded-[5px] px-3 py-1.5 text-base text-muted-foreground transition-colors hover:text-foreground",
                  view.month === m.id && "bg-primary font-semibold text-primary-foreground hover:text-primary-foreground",
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-base">
            <CalendarDays aria-hidden className="size-5 text-muted-foreground" />
            <span className="text-muted-foreground">As of</span>
            <input
              type="date"
              value={view.asOf}
              min={AS_OF_MIN}
              max={AS_OF_MAX}
              onChange={(e) => e.target.value && go({ asOf: e.target.value })}
              className="tabular rounded-md border border-input bg-background px-2 py-1.5 text-base"
              aria-describedby="asof-help"
            />
            <span id="asof-help" className="sr-only">
              The score uses only what was known at the start of this day. Latest data: {dayWithWeekday(AS_OF_MAX)}.
            </span>
          </label>
          {view.asOf !== AS_OF_MAX && (
            <button type="button" onClick={() => go({ asOf: AS_OF_MAX })} className="rounded-md px-2 py-1.5 text-base text-info underline-offset-4 hover:underline">
              Back to today
            </button>
          )}
          <span aria-live="polite" className="flex w-5 items-center">
            {pending && <LoaderCircle className="size-5 animate-spin text-muted-foreground" aria-label="Working out the score" />}
          </span>
        </div>
        )}
      </div>
    </header>
  );
}

/** Same bar while the URL is not known yet (static shell). */
export function AppHeaderFallback() {
  return (
    <header className="border-b border-border bg-card">
      <div className="mx-auto flex h-[62px] max-w-[1360px] items-center gap-2.5 px-6 text-lg font-semibold lg:px-10">
        <span aria-hidden className="inline-block h-5 w-1.5 rounded-sm bg-now" />
        Plan readiness
      </div>
    </header>
  );
}
