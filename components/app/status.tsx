import { AlertTriangle, CheckCircle2, CircleDashed, Clock, FileQuestion, PackageCheck, PackageX, Truck, XCircle } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type Tone = "good" | "info" | "warn" | "bad" | "neutral" | "now";

/* v3 (D-075): a status is a lucide icon and a word in the status colour, on the page. No pill. */
const TONE: Record<Tone, string> = {
  good: "text-good",
  info: "text-info",
  warn: "text-warn",
  bad: "text-urgent",
  neutral: "text-muted-foreground",
  now: "text-good",
};

/** A status is always icon + word + colour, never colour alone. */
export function StatusBadge({ tone, icon: Icon, children, className }: { tone: Tone; icon?: LucideIcon; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold", TONE[tone], className)}>
      {Icon && <Icon aria-hidden className="size-3.5 shrink-0" />}
      {children}
    </span>
  );
}

export const ICONS = {
  good: CheckCircle2,
  stock: PackageCheck,
  qc: Clock,
  truck: Truck,
  late: AlertTriangle,
  missing: PackageX,
  design: FileQuestion,
  lost: XCircle,
  neutral: CircleDashed,
} as const;
