import { Eye, OctagonAlert, TriangleAlert } from "lucide-react";
import { StatusBadge, type Tone } from "@/components/app/status";
import type { Severity } from "@/lib/inbox/model";

/** Severity is colour + icon + word, never colour alone (validated trio: red, amber, blue). */
export const SEVERITY: Record<Severity, { tone: Tone; icon: typeof Eye; bar: string; help: string }> = {
  Critical: { tone: "bad", icon: OctagonAlert, bar: "bg-seg-lost", help: "The build is close and the part is not there." },
  Warning: { tone: "warn", icon: TriangleAlert, bar: "hatch-risk", help: "Will become critical if nothing moves." },
  Watch: { tone: "info", icon: Eye, bar: "bg-seg-expected", help: "Time is still on our side." },
};

export function SeverityBadge({ severity, className }: { severity: Severity; className?: string }) {
  const s = SEVERITY[severity];
  return (
    <StatusBadge tone={s.tone} icon={s.icon} className={className}>
      {severity}
    </StatusBadge>
  );
}
