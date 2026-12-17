import { AlertCircle, Inbox } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** A plain message when something could not be loaded: what happened and what to do. */
export function ErrorState({ title = "This could not be loaded", message, className, heading }: { title?: string; message: string; className?: string; heading?: "h1" | "h2" }) {
  const Title = heading ?? "p";
  return (
    <div role="alert" className={cn("flex max-w-2xl gap-4 rounded-[10px] border border-bad/30 bg-bad-soft p-6", className)}>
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
    <div className="flex max-w-2xl gap-4 rounded-[10px] border border-dashed border-border p-6">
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
      <div className="flex items-end gap-8">
        <Skeleton className="h-36 w-72" />
        <div className="flex-1 space-y-3 pb-2">
          <Skeleton className="h-9 w-3/4" />
          <Skeleton className="h-6 w-1/2" />
        </div>
      </div>
      <Skeleton className="mt-8 h-7 w-full" />
      <div className="mt-12 grid grid-cols-1 gap-10 lg:grid-cols-[5fr_7fr]">
        <div className="space-y-4">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
        <Skeleton className="h-[380px] w-full" />
      </div>
      <p className="mt-6 text-base text-muted-foreground">{label}</p>
    </div>
  );
}
