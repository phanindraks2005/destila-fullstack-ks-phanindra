/**
 * GET /api/plan-line/PL-00700?asOf=2026-12-15
 * One plan line: its result, reasons, and every part > PO > supplier behind it.
 * The month is the plan line's own build month unless ?month= is given.
 */
import { connection } from "next/server";
import { planLineDetail } from "@/lib/engine";
import { getPrepared, loadEngineData } from "@/lib/server/engine-cache";
import { badRequest, notFound, queryOf, scoreQuery, serverError } from "@/lib/server/http";

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  await connection();
  const { id } = await ctx.params;
  const raw = queryOf(request.url);
  const q = scoreQuery.safeParse(raw);
  if (!q.success) return badRequest(q.error);
  try {
    let month = raw.month ? q.data.month : undefined;
    if (!month) {
      const line = (await loadEngineData()).productionPlan.find((l) => l.planLineId === id);
      if (!line) return notFound(`No plan line ${id}`);
      month = line.buildDate.slice(0, 7);
    }
    const prep = await getPrepared(q.data.asOf, month, q.data.runs ? { runs: q.data.runs } : {});
    const detail = planLineDetail(prep, id);
    if (!detail) return notFound(`Plan line ${id} is not in the plan scored for ${month} (superseded version or cancelled order)`);
    return Response.json(detail);
  } catch (err) {
    return serverError(err);
  }
}
