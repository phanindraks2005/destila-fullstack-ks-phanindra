import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AlertTriangle, ArrowLeft, Info, ShieldX } from "lucide-react";
import { Card } from "@/components/app/card";
import { ErrorState, PageSkeleton } from "@/components/app/states";
import { StatusBadge } from "@/components/app/status";
import { getDataIssues } from "@/lib/server/engine-cache";
import { loadAny } from "@/lib/server/views";
import { issueName, summariseIssues } from "@/lib/ui/data-quality";
import { units } from "@/lib/ui/format";
import { get1, href, viewOf } from "@/lib/ui/params";

export const metadata: Metadata = { title: "Data quality" };

const SEVERITY = {
  error: {
    label: "Broken row",
    tone: "bad" as const,
    icon: ShieldX,
    help: "Could not be used as it was: removed or corrected.",
  },
  warning: {
    label: "Suspicious",
    tone: "warn" as const,
    icon: AlertTriangle,
    help: "Kept, with a flag, because the data shows it is real.",
  },
  info: {
    label: "Worth knowing",
    tone: "info" as const,
    icon: Info,
    help: "Not an error: a fact about the data the score has to handle.",
  },
};

export default function DataQualityPage({ searchParams }: PageProps<"/data-quality">) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading the data checks…" />}>
      <DataQuality searchParams={searchParams} />
    </Suspense>
  );
}

async function DataQuality({ searchParams }: Pick<PageProps<"/data-quality">, "searchParams">) {
  await connection();
  const sp = await searchParams;
  const view = viewOf(sp);
  const type = get1(sp, "type");
  const res = await loadAny(getDataIssues);
  if (!res.ok) return <ErrorState message={res.message} />;
  const rows = res.data;
  const groups = summariseIssues(rows);

  if (type) {
    const g = groups.find((x) => x.type === type);
    const list = rows.filter((r) => r.issueType === type);
    return (
      <div className="flex flex-col gap-[18px]">
        <Link href={href("/data-quality", view)} className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground underline decoration-input underline-offset-4 hover:text-foreground hover:decoration-foreground">
          <ArrowLeft aria-hidden className="size-4" />
          All data checks
        </Link>
        {!g ? (
          <ErrorState heading="h1" title="No such data check" message={`There is no data check called “${type}”. Go back to the list and pick one.`} />
        ) : (
          <>
            <section className="border-b border-border pb-[18px]">
              <h1 className="headline-v3 text-balance text-[34px] leading-[1.08]">{issueName(g.type)}</h1>
              <p className="mt-2 max-w-[75ch] text-[17px] leading-normal text-muted-foreground">{g.checks}</p>
              <p className="mt-3 text-base">
                <span className="num-hero tabular text-[28px]">{units(g.count)}</span> {g.count === 1 ? "row" : "rows"} in {g.tables.join(", ").replace(/_/g, " ")}.
              </p>
            </section>
            <Card i={1}>
              <table className="w-full text-sm" data-testid="issue-rows">
                <caption className="sr-only">Rows with this problem</caption>
                <thead className="mono-label-sm border-b border-border text-left text-faint">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Row</th>
                    <th className="py-2 pr-4 font-medium">What was found</th>
                    <th className="py-2 font-medium">What we did</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border align-top">
                  {list.slice(0, 500).map((r) => (
                    <tr key={r.id}>
                      <td className="tabular py-2.5 pr-4 font-semibold whitespace-nowrap">{r.rowRef ?? r.tableName}</td>
                      <td className="py-2.5 pr-4">{r.details}</td>
                      <td className="py-2.5 text-muted-foreground">{r.actionTaken}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            {list.length > 500 && <p className="text-sm text-muted-foreground">Showing the first 500 of {units(list.length)}.</p>}
          </>
        )}
      </div>
    );
  }

  const bySev = (s: keyof typeof SEVERITY) => rows.filter((r) => r.severity === s).length;
  return (
    <div className="flex flex-col gap-[18px]">
      <section aria-labelledby="dq-head" className="grid grid-cols-1 items-end gap-x-10 gap-y-4 border-b border-border pb-[18px] lg:grid-cols-[auto_1fr]">
        <p aria-hidden className="num-hero tabular text-[96px]" data-testid="issue-count">
          {units(rows.length)}
        </p>
        <div className="pb-2">
          {/* The number and the sentence are one heading for screen readers; the big number is its visual start. */}
          <h1 id="dq-head" className="headline-v3 text-balance text-[34px] leading-[1.08] xl:text-[38px]">
            <span className="sr-only">{units(rows.length)} </span>data problems found and handled. Nothing was changed silently.
          </h1>
          <p className="mt-3 max-w-[75ch] text-[17px] leading-normal text-muted-foreground">
            Every fix, exclusion or flag made when the files were loaded is listed here with what was done. {bySev("error")} broken rows, {bySev("warning")} suspicious but kept, {bySev("info")} worth knowing.
          </p>
        </div>
      </section>

      <dl className="grid grid-cols-1 gap-x-10 gap-y-5 sm:grid-cols-3">
        {(Object.keys(SEVERITY) as (keyof typeof SEVERITY)[]).map((k) => (
          <div key={k}>
            <dt className="flex items-baseline gap-3">
              <span className="num-hero tabular text-[44px]">{units(bySev(k))}</span>
              <StatusBadge tone={SEVERITY[k].tone} icon={SEVERITY[k].icon}>
                {SEVERITY[k].label}
              </StatusBadge>
            </dt>
            <dd className="mt-1 text-sm text-muted-foreground">{SEVERITY[k].help}</dd>
          </div>
        ))}
      </dl>

      <Card i={1}>
        <table className="w-full text-sm" data-testid="issue-groups">
          <caption className="sr-only">Data problems by kind</caption>
          <thead className="mono-label-sm border-b border-border text-left text-faint">
            <tr>
              <th className="py-2 pr-4 font-medium">Problem</th>
              <th className="py-2 pr-4 text-right font-medium">Rows</th>
              <th className="py-2 pr-4 font-medium">Kind</th>
              <th className="py-2 font-medium">What we did</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border align-top">
            {groups.map((g) => {
              const s = SEVERITY[g.severity];
              return (
                <tr key={g.type}>
                  <td className="py-3 pr-4">
                    <Link href={href("/data-quality", view, { type: g.type })} className="text-base font-semibold underline decoration-input underline-offset-4 hover:decoration-foreground">
                      {issueName(g.type)}
                    </Link>
                    <span className="mt-0.5 block max-w-[46ch] text-sm text-muted-foreground">{g.checks}</span>
                  </td>
                  <td className="tabular py-3 pr-4 text-right text-base font-semibold">{units(g.count)}</td>
                  <td className="py-3 pr-4 whitespace-nowrap">
                    <StatusBadge tone={s.tone} icon={s.icon}>
                      {s.label}
                    </StatusBadge>
                  </td>
                  <td className="py-3 text-muted-foreground">{g.actions[0]?.text}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
