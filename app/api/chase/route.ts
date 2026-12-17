/**
 * GET /api/chase?asOf=2026-12-15&month=2026-12[&limit=25]
 * Actions ranked by how many more units they would get built on time this month.
 */
import { connection } from "next/server";
import { z } from "zod";
import type { ChaseAction } from "@/lib/engine/types";
import { chaseList } from "@/lib/engine";
import { getPrepared, hasPlan } from "@/lib/server/engine-cache";
import { noPlan, badRequest, queryOf, scoreQuery, serverError } from "@/lib/server/http";

const chaseQuery = scoreQuery.and(z.object({ limit: z.coerce.number().int().min(1).max(100).default(25) }));
const memo = new WeakMap<object, Map<number, ChaseAction[]>>();

export async function GET(request: Request): Promise<Response> {
  await connection();
  const q = chaseQuery.safeParse(queryOf(request.url));
  if (!q.success) return badRequest(q.error);
  try {
    if (!(await hasPlan(q.data.month))) return noPlan(q.data.month);
    const prep = await getPrepared(q.data.asOf, q.data.month, q.data.runs ? { runs: q.data.runs } : {});
    // The chase list re-runs the simulation per candidate; keep it with the prepared score.
    let byLimit = memo.get(prep);
    if (!byLimit) memo.set(prep, (byLimit = new Map()));
    let actions = byLimit.get(q.data.limit);
    if (!actions) byLimit.set(q.data.limit, (actions = chaseList(prep, q.data.limit)));
    return Response.json({ asOf: prep.s.asOf, month: prep.s.month, actions });
  } catch (err) {
    return serverError(err);
  }
}
