import { CheckCircle2, CircleDashed, FileText, Hourglass, PackageCheck, Truck } from "lucide-react";
import { day, daysBetween } from "@/lib/ui/format";
import { cn } from "@/lib/utils";

export interface PoMilestones {
  raised: string;
  approved: string | null;
  promised: string;
  /** Still to come: when the score expects it (likely date and its window). */
  expected?: { early: string; likely: string; late: string } | null;
  /** Everything received: the last receipt. */
  received?: string | null;
  asOf: string;
  overdueDays: number;
}

/**
 * A PO's life on one line (UI v2): raised -> approved -> promised -> expected (with the
 * window it will likely land in) or received, and today as a thin lime rule. The same
 * dates are in the list under it, so the picture is never the only way to read them.
 */
export function PoTimeline({ m }: { m: PoMilestones }) {
  const dates = [m.raised, m.approved, m.promised, m.expected?.late, m.expected?.early, m.received, m.asOf].filter(Boolean) as string[];
  const start = dates.reduce((a, b) => (b < a ? b : a));
  const end = dates.reduce((a, b) => (b > a ? b : a));
  const span = Math.max(1, daysBetween(start, end));
  const at = (d: string) => `${(daysBetween(start, d) / span) * 100}%`;
  const pts: { key: string; label: string; date: string | null; icon: typeof Truck; tone: "done" | "late" | "todo" | "expect" }[] = [
    { key: "raised", label: "Raised", date: m.raised, icon: FileText, tone: "done" },
    { key: "approved", label: "Approved", date: m.approved, icon: m.approved ? CheckCircle2 : Hourglass, tone: m.approved ? "done" : "late" },
    { key: "promised", label: "Promised", date: m.promised, icon: Truck, tone: m.overdueDays > 0 ? "late" : "done" },
    m.received
      ? { key: "received", label: "Received", date: m.received, icon: PackageCheck, tone: "done" as const }
      : m.expected
        ? { key: "expected", label: "Expected", date: m.expected.likely, icon: CircleDashed, tone: "expect" as const }
        : { key: "received", label: "Received", date: null, icon: PackageCheck, tone: "todo" as const },
  ];
  const DOT = { done: "border-good text-good", late: "border-urgent text-urgent", todo: "border-input text-faint", expect: "border-info text-info" };

  return (
    <div className="rounded-[14px] border border-border px-5 pt-5 pb-4" data-testid="po-timeline">
      <div aria-hidden className="relative mx-4 mt-8 mb-2 h-1 rounded-[2px] bg-border">
        {/* raised -> promised: the time the supplier was given */}
        <div className="absolute inset-y-0 rounded-[2px] bg-input" style={{ left: 0, width: at(m.promised) }} />
        {/* promised -> today: overdue */}
        {m.overdueDays > 0 && <div className="absolute inset-y-0 rounded-[2px] bg-seg-lost" data-testid="po-overdue" style={{ left: at(m.promised), width: `calc(${at(m.asOf)} - ${at(m.promised)})` }} />}
        {/* the expected window */}
        {m.expected && !m.received && (
          <div className="absolute -inset-y-1.5 rounded-[4px] bg-seg-expected" style={{ left: at(m.expected.early), width: `calc(${at(m.expected.late)} - ${at(m.expected.early)})`, opacity: "var(--band-opacity)" }} />
        )}
        {pts
          .filter((p) => p.date)
          .map((p) => (
            <span key={p.key} className={cn("absolute top-1/2 grid size-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[1.5px] bg-background", DOT[p.tone])} style={{ left: at(p.date!) }}>
              <p.icon className="size-3.5" strokeWidth={2.25} />
            </span>
          ))}
        <span className="absolute -top-7 bottom-[-0.75rem] w-[2px] -translate-x-1/2 bg-now" style={{ left: at(m.asOf) }} />
        <span className="mono-label-sm absolute -top-9 -translate-x-1/2 whitespace-nowrap text-now-ink" style={{ left: at(m.asOf) }}>
          Today, {day(m.asOf)}
        </span>
      </div>
      <ol className="mt-6 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
        {pts.map((p, i) => (
          <li key={p.key} className="min-w-0">
            <p className="mono-label-sm flex items-center gap-1.5 text-faint">
              <span className="tabular">{String(i + 1).padStart(2, "0")}</span>
              {p.label}
            </p>
            <p className={cn("mt-1 text-base font-semibold", p.tone === "late" && "text-urgent")}>
              {p.date ? (p.key === "expected" ? `around ${day(p.date)}` : day(p.date)) : "Not yet"}
            </p>
            {p.key === "promised" && m.overdueDays > 0 && <p className="text-sm text-urgent">{m.overdueDays} days ago</p>}
            {p.key === "expected" && m.expected && (
              <p className="text-sm text-muted-foreground">
                likely {day(m.expected.early)} to {day(m.expected.late)}
              </p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
