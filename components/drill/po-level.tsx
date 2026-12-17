"use client";

import { CheckCircle2, Clock, Hourglass, Truck } from "lucide-react";
import { StatusBadge, type Tone } from "@/components/app/status";
import { ErrorState } from "@/components/app/states";
import { Skeleton } from "@/components/ui/skeleton";
import { WhatIfInline, type WhatIfChoice } from "@/components/whatif/inline";
import type { PoDetail } from "@/lib/engine";
import { api } from "@/lib/ui/api";
import { addDays, day, dayWithWeekday, units } from "@/lib/ui/format";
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

      <dl className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-4">
        <DateItem label="Raised" value={dayWithWeekday(po.raised)} />
        <DateItem label="Approved" value={po.approved ? dayWithWeekday(po.approved) : "Not yet"} warn={!po.approved} />
        <DateItem label="Promised" value={dayWithWeekday(promised)} warn={!!firstOpen && firstOpen.daysOverdue > 0} />
        {firstOpen?.expected ? (
          <DateItem label="Expected" value={`around ${day(firstOpen.expected.likely)}`} note={`likely ${day(firstOpen.expected.early)} to ${day(firstOpen.expected.late)}`} />
        ) : (
          <DateItem
            label="Received"
            value={(() => {
              const r = po.lines.flatMap((l) => l.receipts).sort((a, b) => b.date.localeCompare(a.date))[0];
              return r ? dayWithWeekday(r.date) : "Nothing yet";
            })()}
          />
        )}
        <div className="col-span-2">
          <dt className="text-sm text-muted-foreground">Owner</dt>
          <dd className="text-lg font-semibold">
            {po.buyer.name}
            <span className="font-normal text-muted-foreground">, {po.buyer.role.toLowerCase()}</span>
          </dd>
        </div>
      </dl>

      <div className="overflow-x-auto rounded-[8px] border border-border">
        <table className="w-full text-base">
          <thead className="border-b border-border bg-muted/50 text-left text-sm text-muted-foreground">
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

      <section aria-labelledby="record">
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

function DateItem({ label, value, note, warn }: { label: string; value: string; note?: string; warn?: boolean }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className={warn ? "text-lg font-semibold text-bad" : "text-lg font-semibold"}>{value}</dd>
      {note && <dd className="text-sm text-muted-foreground">{note}</dd>}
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
