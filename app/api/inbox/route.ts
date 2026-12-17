/**
 * GET /api/inbox[?customer&owner&stage&severity&vendor&cause&q]   (facets may repeat)
 * The Value Chain Inbox, filtered: totals (each product and each order counted once, D-045),
 * counts per stage / owner / severity, and the rows. ?mode=work&owner=X adds "call first".
 */
import { connection } from "next/server";
import { z } from "zod";
import { applyFilters, callFirst, facetCounts, naiveSums, totals, type Facet } from "@/lib/inbox/model";
import { readInboxState } from "@/lib/inbox/url";
import { getInbox } from "@/lib/server/inbox";
import { badRequest, serverError } from "@/lib/server/http";

const query = z.object({ q: z.string().max(100).optional(), mode: z.enum(["overview", "work"]).optional() }).loose();

export async function GET(request: Request): Promise<Response> {
  await connection();
  const sp = new URL(request.url).searchParams;
  const q = query.safeParse(Object.fromEntries(sp));
  if (!q.success) return badRequest(q.error);
  try {
    const rows = await getInbox();
    const { mode, filters } = readInboxState(sp);
    const shown = applyFilters(rows, filters);
    const facets = Object.fromEntries((["stage", "owner", "severity", "customer"] as Facet[]).map((f) => [f, facetCounts(rows, filters, f)]));
    return Response.json({
      filters,
      totals: totals(shown),
      all: { totals: totals(rows), naive: naiveSums(rows) },
      facets,
      callFirst: mode === "work" && filters.owner.length === 1 ? callFirst(shown) : undefined,
      rows: shown,
    });
  } catch (err) {
    return serverError(err);
  }
}
