import { AlertTriangle, CheckCircle2, CircleDashed, Clock, FileQuestion, PackageCheck, PackageX, Truck, XCircle } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type Tone = "good" | "info" | "warn" | "bad" | "neutral" | "now";

const TONE: Record<Tone, string> = {
  good: "bg-good-soft text-good",
  info: "bg-info-soft text-info",
  warn: "bg-warn-soft text-warn",
  bad: "bg-bad-soft text-bad",
  neutral: "bg-muted text-muted-foreground",
  now: "bg-now text-foreground",
};

/** A status is always icon + word + colour, never colour alone. */
export function StatusBadge({ tone, icon: Icon, children, className }: { tone: Tone; icon?: LucideIcon; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-[4px] px-2 py-0.5 text-sm font-semibold", TONE[tone], className)}>
      {Icon && <Icon aria-hidden className="size-4 shrink-0" />}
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
