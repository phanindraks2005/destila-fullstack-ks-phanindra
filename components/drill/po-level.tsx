"use client";

import { CheckCircle2, Clock, Hourglass, Truck } from "lucide-react";
import { StatusBadge, type Tone } from "@/components/app/status";
import { ErrorState } from "@/components/app/states";
import { Skeleton } from "@/components/ui/skeleton";
import { WhatIfInline, type WhatIfChoice } from "@/components/whatif/inline";
import type { PoDetail } from "@/lib/engine";
import { api } from "@/lib/ui/api";
import { addDays, day, units } from "@/lib/ui/format";
import { Initials } from "@/components/actions/bits";
import { PoTimeline } from "./po-timeline";
import { SupplierChart } from "./supplier-chart";
import { useApi } from "./use-api";

const STATUS: Record<PoDetail["status"], { tone: Tone; label: string; icon: typeof Clock }> = {
  "awaiting approval": { tone: "warn", label: "Waiting for approval", icon: Hourglass },
  "with supplier": { tone: "info", label: "With the supplier", icon: Truck },
  "partly received": { tone: "info", label: "Partly received", icon: Truck },
  received: { tone: "good", label: "All received", icon: CheckCircle2 },
};

export function PoLevel({ poId, asOf, month, orderLabel }: { poId: string; asOf: string; month: string; orderLabel: (so: string) => string }) {
  const st = useApi(`${poId}|${asOf}|${month}`, (signal) => api.po(poId, asOf, month, signal));
  if (st.status === "loading") return <LevelSkeleton />;
  if (st.status === "error") return <ErrorState message={st.message} />;
  const po = st.data;
  const s = STATUS[po.status];
  const open = po.lines.filter((l) => l.toCome > 0);
  const firstOpen = open.find((l) => l.expected) ?? open[0];
  const promised = firstOpen?.promised ?? po.lines.map((l) => l.promised).sort()[0];

  const choices: WhatIfChoice[] = [];
  if (open.length)
    choices.push({
      id: "arrives",
      label: "What if it arrives on…",
      needsDate: true,
      build: (date) => open.map((l) => ({ kind: "partArrives" as const, rmCode: l.rmCode, soId: po.soId, date })),
      link: { kind: "arrives", po: poId },
    });
  if (open.length)
    choices.push({ id: "promise", label: "Move the promised date to…", needsDate: true, build: (date) => [{ kind: "poPromisedDate", poId, date }], link: { kind: "promise", po: poId } });
  if (po.status === "awaiting approval")
    choices.unshift({ id: "approve", label: "Approve this PO today", needsDate: false, build: () => [{ kind: "poApproved", poId }], link: { kind: "approve", po: poId } });

  return (
    <div className="space-y-8">
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge tone={s.tone} icon={s.icon}>
            {s.label}
          </StatusBadge>
          <span className="text-base text-muted-foreground">
            {po.lane === "Import" ? "Import" : "Domestic"} supplier, for {orderLabel(po.soId)}
          </span>
        </div>
        <p className="mt-3 text-[1.75rem] font-semibold leading-snug" data-testid="po-summary">
          {po.summary}
        </p>
      </div>

      <PoTimeline
        m={{
          raised: po.raised,
          approved: po.approved,
          promised,
          expected: firstOpen?.expected ?? null,
          received: firstOpen ? null : (po.lines.flatMap((l) => l.receipts).sort((x, y) => y.date.localeCompare(x.date))[0]?.date ?? null),
          asOf,
          overdueDays: firstOpen ? firstOpen.daysOverdue : 0,
        }}
      />
      <p className="flex items-center gap-3 text-base">
        <Initials name={po.buyer.name} />
        <span>
          <span className="text-muted-foreground">Owner: </span>
          <span className="font-semibold">{po.buyer.name}</span>
          <span className="text-muted-foreground">, {po.buyer.role.toLowerCase()}</span>
        </span>
      </p>

      <div className="overflow-x-auto rounded-[8px] border border-border">
        <table className="w-full text-base">
          <thead className="border-b border-border bg-raised text-left text-sm text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Part</th>
              <th className="px-3 py-2 text-right font-medium">Ordered</th>
              <th className="px-3 py-2 text-right font-medium">Received</th>
              <th className="px-3 py-2 text-right font-medium">In quality check</th>
              <th className="px-3 py-2 text-right font-medium">Still to come</th>
              <th className="px-3 py-2 font-medium">Promised</th>
            </tr>
          </thead>
          <tbody className="tabular">
            {po.lines.map((l) => (
              <tr key={l.poLineId} className="border-b border-border/60 last:border-0">
                <td className="px-3 py-2">{l.partName}</td>
                <td className="px-3 py-2 text-right">{units(l.qty)}</td>
                <td className="px-3 py-2 text-right">{units(l.receivedQty)}</td>
                <td className="px-3 py-2 text-right">{units(l.awaitingQc)}</td>
                <td className="px-3 py-2 text-right font-semibold">{units(l.toCome)}</td>
                <td className="px-3 py-2">
                  {day(l.promised)}
                  {l.daysOverdue > 0 && <span className="ml-1 text-bad">({l.daysOverdue} days ago)</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section aria-labelledby="record" className="rounded-xl border border-border bg-raised/60 p-5">
        <h3 id="record" className="text-lg font-semibold">
          {po.vendorName}&rsquo;s real record
        </h3>
        <div className="mt-3">
          <SupplierChart s={po.supplier} vendorName={po.vendorName} />
        </div>
        <p className="mt-2 text-base text-muted-foreground">
          If chased, it can usually be at the gate in about {po.supplier.fastLeadDays} days (its fastest deliveries).
        </p>
      </section>

      {choices.length > 0 && (
        <WhatIfInline asOf={asOf} month={month} choices={choices} defaultDate={addDays(asOf, 3)} orderLabel={orderLabel} />
      )}
    </div>
  );
}

export function LevelSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true">
      <p className="sr-only">Loading</p>
      <Skeleton className="h-8 w-3/4" />
      <Skeleton className="h-5 w-1/2" />
      <Skeleton className="mt-6 h-40 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}
