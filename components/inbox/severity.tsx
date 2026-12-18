import { Eye, OctagonAlert, TriangleAlert } from "lucide-react";
import { StatusBadge, type Tone } from "@/components/app/status";
import type { Severity } from "@/lib/inbox/model";

/** Severity is icon + word + colour, never colour alone: late colour, at-risk amber, quiet text (v3). */
export const SEVERITY: Record<Severity, { tone: Tone; icon: typeof Eye; bar: string; text: string; help: string }> = {
  Critical: { tone: "bad", icon: OctagonAlert, bar: "bg-urgent", text: "text-urgent", help: "The build is close and the part is not there." },
  Warning: { tone: "warn", icon: TriangleAlert, bar: "bg-seg-risk", text: "text-warn", help: "Will become critical if nothing moves." },
  Watch: { tone: "neutral", icon: Eye, bar: "bg-faint", text: "text-faint", help: "Time is still on our side." },
};

export function SeverityBadge({ severity, className }: { severity: Severity; className?: string }) {
  const s = SEVERITY[severity];
  return (
    <StatusBadge tone={s.tone} icon={s.icon} className={className}>
      {severity}
    </StatusBadge>
  );
}
