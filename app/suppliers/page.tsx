import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

export const metadata: Metadata = { title: "Suppliers" };

/**
 * Placeholder for the supplier scorecard (UI v3 part 2, docs/design-v3/Suppliers.dc.html).
 * The route exists now so the sidebar's link works and the shell is complete.
 */
export default function SuppliersPage() {
  return (
    <section aria-labelledby="suppliers" className="max-w-[46rem] pt-10">
      <h1 id="suppliers" className="headline-v3 text-[38px] leading-[1.08]">
        Supplier scorecards are coming next.
      </h1>
      <p className="mt-4 text-[17px] leading-relaxed text-muted-foreground">
        This page will rank every supplier by how late they deliver against their promised dates. Until then, each
        supplier&rsquo;s record is on its purchase orders: open one from the problems inbox or the action plan.
      </p>
      <Link href="/inbox" className="mt-6 inline-flex items-center gap-2 text-[17px] font-semibold text-foreground underline-offset-4 hover:underline">
        Open the problems inbox
        <ArrowRight aria-hidden className="size-4" />
      </Link>
    </section>
  );
}
