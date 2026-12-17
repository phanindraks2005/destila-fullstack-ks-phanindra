import { AlertTriangle, CalendarClock, CalendarDays, Clock } from "lucide-react";
import { StatusBadge, type Tone } from "@/components/app/status";
import { URGENCY_LABEL, urgencyOf, type Urgency } from "@/lib/ui/copy";
import type { ChaseAction } from "@/lib/engine/types";

const URGENCY: Record<Urgency, { tone: Tone; icon: typeof Clock }> = {
  late: { tone: "bad", icon: AlertTriangle },
  today: { tone: "now", icon: Clock },
  week: { tone: "warn", icon: CalendarClock },
  later: { tone: "neutral", icon: CalendarDays },
};

/** "Late" / "Today" / "This week" / "Later", from the act-by date. */
export function UrgencyBadge({ action, asOf }: { action: Pick<ChaseAction, "actBy" | "actLate">; asOf: string }) {
  const u = urgencyOf(action, asOf);
  return (
    <StatusBadge tone={URGENCY[u].tone} icon={URGENCY[u].icon}>
      {URGENCY_LABEL[u]}
    </StatusBadge>
  );
}

/** Two-letter initials for an owner. */
export function Initials({ name }: { name: string }) {
  const ini = name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span aria-hidden className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold text-foreground">
      {ini}
    </span>
  );
}
