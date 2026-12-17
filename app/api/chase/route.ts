/**
 * GET /api/chase?asOf=2026-12-15&month=2026-12[&limit=10][&mode=plan|single]
 * mode=plan (default): greedy action plan; each gain is measured with the actions above it
 *   done, with the cumulative score after each step (adds up exactly).
 * mode=single: every action's gain on its own (gains overlap).
 */
import { connection } from "next/server";
import { z } from "zod";
import type { ChaseAction, ChasePlan } from "@/lib/engine/types";
import { chaseList } from "@/lib/engine";
import { getChasePlan, getPrepared, hasPlan } from "@/lib/server/engine-cache";
import { noPlan, badRequest, queryOf, scoreQuery, serverError } from "@/lib/server/http";

const chaseQuery = scoreQuery.and(
  z.object({
    limit: z.coerce.number().int().min(1).max(50).default(10),
    mode: z.enum(["plan", "single"]).default("plan"),
  }),
);
// The plan / list re-run the simulation per candidate; keep them with the prepared score.
const memo = new WeakMap<object, Map<string, ChasePlan | ChaseAction[]>>();

export async function GET(request: Request): Promise<Response> {
  await connection();
  const q = chaseQuery.safeParse(queryOf(request.url));
  if (!q.success) return badRequest(q.error);
  try {
    if (!(await hasPlan(q.data.month))) return noPlan(q.data.month);
    const prep = await getPrepared(q.data.asOf, q.data.month, q.data.runs ? { runs: q.data.runs } : {});
    let byKey = memo.get(prep);
    if (!byKey) memo.set(prep, (byKey = new Map()));
    const key = `${q.data.mode}|${q.data.limit}`;
    let out = byKey.get(key);
    if (!out)
      byKey.set(key, (out = q.data.mode === "plan" ? await getChasePlan(q.data.asOf, q.data.month, q.data.limit, q.data.runs ? { runs: q.data.runs } : {}) : chaseList(prep, q.data.limit)));
    return Response.json(q.data.mode === "plan" ? out : { asOf: prep.s.asOf, month: prep.s.month, actions: out });
  } catch (err) {
    return serverError(err);
  }
}
