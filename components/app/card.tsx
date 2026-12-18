import { cn } from "@/lib/utils";

/**
 * A panel on the control-room wall: one surface step up from the canvas, a hairline, and
 * a place in the entrance stagger (`i`). Radius by hierarchy: the hero is 16, cards 12.
 */
export function Card({
  children,
  className,
  i = 0,
  hero = false,
  as: Tag = "div",
  ...rest
}: { children: React.ReactNode; className?: string; i?: number; hero?: boolean; as?: "div" | "section" | "article" | "li" } & React.HTMLAttributes<HTMLElement>) {
  return (
    <Tag {...rest} className={cn("panel rise min-w-0", hero ? "rounded-2xl p-6 lg:p-8" : "rounded-xl p-6", className)} style={{ ["--i" as string]: i, ...rest.style }}>
      {children}
    </Tag>
  );
}

/** A card's title and its one line of help. `id` is what the section is labelled by. */
export function CardHead({ id, title, help, children, className }: { id?: string; title: React.ReactNode; help?: React.ReactNode; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-x-6 gap-y-3", className)}>
      <div className="min-w-0">
        <h2 id={id} className="text-xl font-semibold tracking-tight">
          {title}
        </h2>
        {help && <p className="mt-1 max-w-[60ch] text-base text-muted-foreground">{help}</p>}
      </div>
      {children}
    </div>
  );
}
