/**
 * GET /api/search?q=sunrise&asOf=2026-12-15&month=2026-12
 * Ctrl K search (UI v3 part 2, D-073): suppliers, purchase orders, orders, parts and customers
 * as known on the as-of date, grouped, each with one fact and the link it opens.
 */
import { connection } from "next/server";
import { z } from "zod";
import { hasPlan } from "@/lib/server/engine-cache";
import { badRequest, noPlan, queryOf, scoreQuery, serverError } from "@/lib/server/http";
import { getSearchIndex } from "@/lib/server/search";
import { searchGroups, type SearchGroup } from "@/lib/ui/search";

const query = z.object({ q: z.string().max(80).default("") });

export async function GET(request: Request): Promise<Response> {
  await connection(); // reads the database: never prerendered at build time
  const raw = queryOf(request.url);
  const v = scoreQuery.safeParse(raw);
  if (!v.success) return badRequest(v.error);
  const q = query.safeParse(raw);
  if (!q.success) return badRequest(q.error);
  try {
    if (!(await hasPlan(v.data.month))) return noPlan(v.data.month);
    const groups: SearchGroup[] = searchGroups(await getSearchIndex(v.data.asOf, v.data.month), q.data.q);
    return Response.json({ q: q.data.q, groups });
  } catch (err) {
    return serverError(err);
  }
}
