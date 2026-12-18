import { cn } from "@/lib/utils";

/**
 * A v3 panel: a hairline, radius 14, 16 x 22 padding, and a place in the entrance stagger
 * (`i`). Only where grouping helps; a screen's hero sits on the page with no card (D-065).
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
    <Tag {...rest} className={cn("panel rise min-w-0", hero ? "rounded-[14px] px-[22px] py-5" : "rounded-[14px] px-[22px] py-4", className)} style={{ ["--i" as string]: i, ...rest.style }}>
      {children}
    </Tag>
  );
}

/** A card's title and its one line of help. `id` is what the section is labelled by. */
export function CardHead({ id, title, help, children, className }: { id?: string; title: React.ReactNode; help?: React.ReactNode; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-x-6 gap-y-3", className)}>
      <div className="min-w-0">
        <h2 id={id} className="text-[17px] font-bold">
          {title}
        </h2>
        {help && <p className="mt-1 max-w-[70ch] text-sm text-muted-foreground">{help}</p>}
      </div>
      {children}
    </div>
  );
}
