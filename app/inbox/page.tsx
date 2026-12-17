import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ErrorState, PageSkeleton } from "@/components/app/states";
import { InboxScreen } from "@/components/inbox/inbox-screen";
import { getInbox } from "@/lib/server/inbox";
import { loadEngineData } from "@/lib/server/engine-cache";
import { loadAny } from "@/lib/server/views";
import { AS_OF_MAX } from "@/lib/ui/params";

export const metadata: Metadata = { title: "Problems inbox" };

export default function InboxPage() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading the problems inbox…" />}>
      <Inbox />
    </Suspense>
  );
}

async function Inbox() {
  await connection();
  const res = await loadAny(async () => {
    const [rows, data] = await Promise.all([getInbox(), loadEngineData()]);
    return { rows, roles: Object.fromEntries(data.people.map((p) => [p.name, p.role])) };
  });
  if (!res.ok) return <ErrorState message={res.message} />;
  // Filters and mode are read on the client from the URL (useSearchParams), so a filter
  // change never asks the server again: all 518 rows are here.
  return <InboxScreen rows={res.data.rows} roles={res.data.roles} exportDate={AS_OF_MAX} />;
}
