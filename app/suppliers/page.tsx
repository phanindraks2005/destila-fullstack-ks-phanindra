import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ErrorState, PageSkeleton } from "@/components/app/states";
import { SupplierTable } from "@/components/suppliers/supplier-table";
import { loadAny } from "@/lib/server/views";
import { suppliersFor } from "@/lib/server/suppliers";
import { roundDays } from "@/lib/engine/scorecard";
import { day, pctRound, plural } from "@/lib/ui/format";
import { get1, href, viewOf } from "@/lib/ui/params";

export const metadata: Metadata = { title: "Suppliers" };

export default function SuppliersPage({ searchParams }: PageProps<"/suppliers">) {
  return (
    <Suspense fallback={<PageSkeleton label="Working out each supplier's record…" />}>
      <Suppliers searchParams={searchParams} />
    </Suspense>
  );
}

/**
 * Supplier scorecards (UI v3 part 2, D-072; docs/design-v3/Suppliers.dc.html): how late each
 * supplier really delivers against its promised dates, worst first, from what was known on the
 * as-of date. Each row opens that supplier's open POs.
 */
async function Suppliers({ searchParams }: Pick<PageProps<"/suppliers">, "searchParams">) {
  await connection();
  const sp = await searchParams;
  const view = viewOf(sp);
  const res = await loadAny(() => suppliersFor(view));
  if (!res.ok) return <ErrorState message={res.message} heading="h1" title="The supplier records could not be worked out" />;
  const v = res.data;
  const stat = (label: string, value: React.ReactNode, caption: string, testId: string) => (
    <div data-testid={testId}>
      <div className="mono-label text-faint">{label}</div>
      <div className="num-hero mt-1 text-[44px]">{value}</div>
      <div className="mt-1 text-sm text-faint">{caption}</div>
    </div>
  );
  const lane = (l: "Domestic" | "Import") => {
    const m = v.laneMedian[l];
    return m === null ? (
      <span className="text-muted-foreground">none yet</span>
    ) : (
      <>
        {roundDays(m)} <span className="text-[20px] font-normal text-muted-foreground [font-stretch:100%]">{roundDays(m) === 1 ? "day" : "days"}</span>
      </>
    );
  };
  return (
    <div className="flex flex-col gap-[18px]">
      <section aria-labelledby="sup-head" className="grid grid-cols-1 items-end gap-7 border-b border-border pb-[18px] sm:grid-cols-3 min-[1400px]:grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,1fr))]">
        <h1 id="sup-head" className="headline-v3 text-balance text-[34px] leading-[1.08] sm:col-span-3 min-[1400px]:col-span-1 xl:text-[38px]">
          Promised dates are rarely kept. Plan on the real ones.
        </h1>
        {stat(
          "Arrive by promise",
          <span className="text-urgent" data-share={v.onPromise ?? ""}>
            {v.onPromise === null ? "none" : pctRound(v.onPromise)}
          </span>,
          `of ${plural(v.dueLines, "PO line")} due or delivered so far`,
          "stat-on-promise",
        )}
        {stat("Typical delay, domestic", lane("Domestic"), "median, first delivery vs promise", "stat-domestic")}
        {stat("Typical delay, import", lane("Import"), "median, first delivery vs promise", "stat-import")}
      </section>
      <SupplierTable rows={v.rows} view={view} open={get1(sp, "vendor") ?? null} />
      <p className="max-w-[900px] text-sm text-faint" data-testid="suppliers-note">
        From deliveries before {day(v.asOf)}. The delay columns count only PO lines that have arrived, so a slow supplier looks a little better there than it is. The
        score also counts the POs still open, which is why it expects more delay: that is the last column.{" "}
        <Link href={href("/how-it-works", view)} className="text-muted-foreground underline underline-offset-4 hover:text-foreground">
          How the score works
        </Link>
      </p>
    </div>
  );
}
