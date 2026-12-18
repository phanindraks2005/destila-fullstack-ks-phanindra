/**
 * GET /api/score/trend?month=2026-12&asOf=2026-12-15
 * The month's score as it was known on each day from the 1st to the as-of date, with the
 * likely range (UI v3, D-067). Empty `points` for a month that is over. Cached per day.
 */
import { connection } from "next/server";
import { hasPlan } from "@/lib/server/engine-cache";
import { badRequest, noPlan, queryOf, scoreQuery, serverError } from "@/lib/server/http";
import { getTrend } from "@/lib/server/trend";
import type { Trend } from "@/lib/ui/trend";

export async function GET(request: Request): Promise<Response> {
  await connection(); // reads the database: never prerendered at build time
  const q = scoreQuery.safeParse(queryOf(request.url));
  if (!q.success) return badRequest(q.error);
  try {
    if (!(await hasPlan(q.data.month))) return noPlan(q.data.month);
    const body: Trend = await getTrend(q.data.month, q.data.asOf);
    return Response.json(body);
  } catch (err) {
    return serverError(err);
  }
}
