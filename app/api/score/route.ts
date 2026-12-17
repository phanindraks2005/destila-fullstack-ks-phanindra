/**
 * GET /api/score?asOf=2026-12-15&month=2026-12[&runs=500]
 * The month's Plan Readiness Score as a tree (month > day > order > product), plus
 * views by order / product / customer and every plan line with its reasons.
 */
import { connection } from "next/server";
import type { ScoreResult } from "@/lib/engine/types";
import { scoreOf } from "@/lib/engine";
import { getPrepared, hasPlan } from "@/lib/server/engine-cache";
import { noPlan, badRequest, queryOf, scoreQuery, serverError } from "@/lib/server/http";

export async function GET(request: Request): Promise<Response> {
  await connection(); // reads the database: never prerendered at build time
  const q = scoreQuery.safeParse(queryOf(request.url));
  if (!q.success) return badRequest(q.error);
  try {
    if (!(await hasPlan(q.data.month))) return noPlan(q.data.month);
    const prep = await getPrepared(q.data.asOf, q.data.month, q.data.runs ? { runs: q.data.runs } : {});
    const body: ScoreResult = scoreOf(prep);
    return Response.json(body);
  } catch (err) {
    return serverError(err);
  }
}
