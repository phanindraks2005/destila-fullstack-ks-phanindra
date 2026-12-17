import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ErrorState, PageSkeleton } from "@/components/app/states";
import { WhatIfScreen } from "@/components/whatif/what-if-screen";
import { load, whatIfOptions } from "@/lib/server/views";
import { viewOf } from "@/lib/ui/params";

export const metadata: Metadata = { title: "What-if" };

export default function WhatIfPage({ searchParams }: PageProps<"/what-if">) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading the open POs and parts…" />}>
      <WhatIf searchParams={searchParams} />
    </Suspense>
  );
}

async function WhatIf({ searchParams }: Pick<PageProps<"/what-if">, "searchParams">) {
  await connection();
  const view = viewOf(await searchParams);
  const res = await load(view, () => whatIfOptions(view));
  if (!res.ok) return <ErrorState message={res.message} />;
  return <WhatIfScreen key={`${view.month}|${view.asOf}`} options={res.data} />;
}
