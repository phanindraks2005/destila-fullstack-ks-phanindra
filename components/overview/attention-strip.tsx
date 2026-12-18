import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { AttentionItem } from "@/lib/ui/attention";
import { href, type View } from "@/lib/ui/params";
import { cn } from "@/lib/utils";

function linkOf(item: AttentionItem, view: View): string {
  const extra: Record<string, string> = {};
  const repeat: [string, string][] = [];
  for (const [k, v] of Object.entries(item.to.params ?? {})) {
    if (Array.isArray(v)) v.forEach((x) => repeat.push([k, x]));
    else extra[k] = v;
  }
  const url = href(item.to.path, view, extra);
  return repeat.length ? `${url}&${new URLSearchParams(repeat).toString()}` : url;
}

/**
 * "Needs attention" (UI v3, D-068): up to four links under the top bar, two levels. Urgent is
 * a filled dot in the late colour, watch a hollow ring in the at-risk colour: shape and the
 * hidden word carry the level too, never colour alone. Nothing is cut off: lines wrap.
 */
export function AttentionStrip({ items, view }: { items: AttentionItem[]; view: View }) {
  if (!items.length) return null;
  return (
    <section aria-labelledby="attention" className="mb-3.5 flex min-h-14 items-stretch rounded-[12px] border border-border bg-strip" data-testid="attention">
      <p id="attention" className="mono-label flex w-[104px] shrink-0 items-center border-r border-border px-[18px] text-urgent">
        Needs attention
      </p>
      <ul className="flex min-w-0 flex-1 flex-wrap">
        {items.map((it, i) => (
          <li key={it.kind} className={cn("flex min-w-[200px] flex-1", i < items.length - 1 && "border-r border-border")}>
            <Link
              href={linkOf(it, view)}
              data-testid="attention-item"
              data-kind={it.kind}
              data-level={it.level}
              className="group flex w-full items-center gap-2.5 px-4 py-2 text-foreground hover:bg-raised"
            >
              <span
                aria-hidden
                className={cn("size-2 shrink-0 rounded-full", it.level === "urgent" ? "bg-urgent" : "border-[1.5px] border-seg-risk")}
              />
              <span className="sr-only">{it.level === "urgent" ? "Urgent: " : "Watch: "}</span>
              <span className="min-w-0 leading-tight">
                <span className="block text-sm">
                  <b className="font-bold">{it.bold}</b> {it.text}
                </span>{" "}
                <span className="mono-label-sm mt-0.5 block text-faint">{it.detail}</span>
              </span>
              <ArrowRight aria-hidden className="ml-auto size-3.5 shrink-0 text-faint group-hover:text-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
