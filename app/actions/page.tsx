import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ActionPlan } from "@/components/actions/action-plan";
import { ErrorState, PageSkeleton } from "@/components/app/states";
import { getChasePlan } from "@/lib/server/engine-cache";
import { load } from "@/lib/server/views";
import { viewOf } from "@/lib/ui/params";

export const metadata: Metadata = { title: "Action plan" };

export default function ActionsPage({ searchParams }: PageProps<"/actions">) {
  return (
    <Suspense fallback={<PageSkeleton label="Working out the action plan: each step is tried against the plan, a few seconds…" />}>
      <Actions searchParams={searchParams} />
    </Suspense>
  );
}

async function Actions({ searchParams }: Pick<PageProps<"/actions">, "searchParams">) {
  await connection();
  const view = viewOf(await searchParams);
  const res = await load(view, () => getChasePlan(view.asOf, view.month));
  if (!res.ok) return <ErrorState message={res.message} />;
  return <ActionPlan plan={res.data} />;
}
