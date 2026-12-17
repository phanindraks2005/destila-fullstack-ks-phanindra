import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AlertTriangle, ArrowLeft, Info, ShieldX } from "lucide-react";
import { ErrorState, PageSkeleton } from "@/components/app/states";
import { StatusBadge } from "@/components/app/status";
import { getDataIssues } from "@/lib/server/engine-cache";
import { loadAny } from "@/lib/server/views";
import { issueName, summariseIssues } from "@/lib/ui/data-quality";
import { units } from "@/lib/ui/format";
import { get1, href, viewOf } from "@/lib/ui/params";

export const metadata: Metadata = { title: "Data quality" };

const SEVERITY = {
  error: { label: "Broken row", tone: "bad" as const, icon: ShieldX, help: "Could not be used as it was: removed or corrected." },
  warning: { label: "Suspicious", tone: "warn" as const, icon: AlertTriangle, help: "Kept, with a flag, because the data shows it is real." },
  info: { label: "Worth knowing", tone: "info" as const, icon: Info, help: "Not an error: a fact about the data the score has to handle." },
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
      <div className="max-w-[1100px]">
        <Link href={href("/data-quality", view)} className="inline-flex items-center gap-1.5 text-base text-info underline-offset-4 hover:underline">
          <ArrowLeft aria-hidden className="size-4" />
          All data checks
        </Link>
        {!g ? (
          <ErrorState className="mt-6" message={`There is no data check called “${type}”. Go back to the list and pick one.`} />
        ) : (
          <>
            <h1 className="mt-4 text-[2.5rem] font-semibold leading-tight tracking-tight">{issueName(g.type)}</h1>
            <p className="mt-2 max-w-[70ch] text-xl text-muted-foreground">{g.checks}</p>
            <p className="mt-4 text-lg">
              <span className="font-semibold">{units(g.count)}</span> {g.count === 1 ? "row" : "rows"} in {g.tables.join(", ").replace(/_/g, " ")}.
            </p>
            <table className="mt-6 w-full text-base" data-testid="issue-rows">
              <thead className="border-b-2 border-border text-left text-muted-foreground">
                <tr>
                  <th className="py-2 pr-4 font-medium">Row</th>
                  <th className="py-2 pr-4 font-medium">What was found</th>
                  <th className="py-2 font-medium">What we did</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border align-top">
                {list.slice(0, 500).map((r) => (
                  <tr key={r.id}>
                    <td className="tabular py-2.5 pr-4 font-semibold">{r.rowRef ?? r.tableName}</td>
                    <td className="py-2.5 pr-4">{r.details}</td>
                    <td className="py-2.5 text-muted-foreground">{r.actionTaken}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {list.length > 500 && <p className="mt-3 text-base text-muted-foreground">Showing the first 500 of {units(list.length)}.</p>}
          </>
        )}
      </div>
    );
  }

  const bySev = (s: keyof typeof SEVERITY) => rows.filter((r) => r.severity === s).length;
  return (
    <div className="max-w-[1100px]">
      <section className="grid grid-cols-1 items-end gap-x-12 gap-y-6 border-b border-border pb-10 lg:grid-cols-[auto_1fr]">
        <p aria-hidden className="font-display text-[9.5rem] font-semibold leading-[0.85] tracking-tight" data-testid="issue-count">
          {units(rows.length)}
        </p>
        <div className="pb-3">
          {/* The number and the sentence are one heading for screen readers; the big number is its visual start. */}
          <h1 className="text-balance text-[2.5rem] font-semibold leading-[1.15] tracking-tight">
            <span className="sr-only">{units(rows.length)} </span>data problems found and handled. Nothing was changed silently.
          </h1>
          <p className="mt-3 text-xl text-muted-foreground">
            Every fix, exclusion or flag made when the files were loaded is listed here with what was done. {bySev("error")} broken rows, {bySev("warning")}{" "}
            suspicious but kept, {bySev("info")} worth knowing.
          </p>
        </div>
      </section>

      <table className="mt-10 w-full text-base" data-testid="issue-groups">
        <thead className="border-b-2 border-border text-left text-muted-foreground">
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
                  <Link href={href("/data-quality", view, { type: g.type })} className="text-lg font-semibold text-info underline-offset-4 hover:underline">
                    {issueName(g.type)}
                  </Link>
                  <span className="mt-0.5 block max-w-[46ch] text-sm text-muted-foreground">{g.checks}</span>
                </td>
                <td className="tabular py-3 pr-4 text-right text-lg font-semibold">{units(g.count)}</td>
                <td className="py-3 pr-4">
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
      <dl className="mt-8 grid grid-cols-1 gap-4 text-base sm:grid-cols-3">
        {(Object.keys(SEVERITY) as (keyof typeof SEVERITY)[]).map((k) => (
          <div key={k}>
            <dt>
              <StatusBadge tone={SEVERITY[k].tone} icon={SEVERITY[k].icon}>
                {SEVERITY[k].label}
              </StatusBadge>
            </dt>
            <dd className="mt-1 text-muted-foreground">{SEVERITY[k].help}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
