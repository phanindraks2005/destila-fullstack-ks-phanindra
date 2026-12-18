import { AlertCircle, Inbox } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** A plain message when something could not be loaded: what happened and what to do. */
export function ErrorState({ title = "This could not be loaded", message, className, heading }: { title?: string; message: string; className?: string; heading?: "h1" | "h2" }) {
  const Title = heading ?? "p";
  return (
    <div role="alert" className={cn("flex max-w-2xl gap-4 rounded-xl border border-bad/40 bg-bad-soft p-6", className)}>
      <AlertCircle aria-hidden className="mt-0.5 size-6 shrink-0 text-bad" />
      <div>
        <Title className="text-lg font-semibold">{title}</Title>
        <p className="mt-1 text-base">{message}</p>
      </div>
    </div>
  );
}

/** `heading` makes the title a real heading when the empty state is the whole page (e.g. not found). */
export function EmptyState({ title, message, children, heading }: { title: string; message: string; children?: React.ReactNode; heading?: "h1" | "h2" }) {
  const Title = heading ?? "p";
  return (
    <div className="flex max-w-2xl gap-4 rounded-xl border border-dashed border-hairline-strong bg-card p-6">
      <Inbox aria-hidden className="mt-0.5 size-6 shrink-0 text-muted-foreground" />
      <div>
        <Title className="text-lg font-semibold">{title}</Title>
        <p className="mt-1 text-base text-muted-foreground">{message}</p>
        {children}
      </div>
    </div>
  );
}

/** Page skeleton in the shape of the screen it stands for: a headline, a bar, two blocks. */
export function PageSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true" aria-live="polite">
      <p className="sr-only">{label}</p>
      {/* The shape of a screen in v2: a hero card, four tiles, two cards side by side. */}
      <div className="panel flex items-center gap-8 rounded-2xl p-8">
        <Skeleton className="size-48 rounded-full" />
        <div className="flex-1 space-y-3">
          <Skeleton className="h-9 w-3/4" />
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="mt-6 h-4 w-full" />
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-4 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-32 rounded-xl" />
        ))}
      </div>
      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-[7fr_5fr]">
        <Skeleton className="h-[380px] rounded-xl" />
        <Skeleton className="h-[380px] rounded-xl" />
      </div>
      <p className="mt-6 text-base text-muted-foreground">{label}</p>
    </div>
  );
}
