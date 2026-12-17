/**
 * GET /api/po/PO-4827?asOf=2026-12-15&month=2026-12
 * One purchase order as known on the date: dates, lines, receipts, the supplier's real
 * delivery record and when the open lines are expected.
 */
import { connection } from "next/server";
import { poDetail } from "@/lib/engine";
import { getPrepared } from "@/lib/server/engine-cache";
import { badRequest, notFound, queryOf, scoreQuery, serverError } from "@/lib/server/http";

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  await connection();
  const { id } = await ctx.params;
  const q = scoreQuery.safeParse(queryOf(request.url));
  if (!q.success) return badRequest(q.error);
  try {
    const prep = await getPrepared(q.data.asOf, q.data.month);
    const detail = poDetail(prep, id);
    if (!detail) return notFound(`No purchase order ${id} raised before ${q.data.asOf}`);
    return Response.json(detail);
  } catch (err) {
    return serverError(err);
  }
}
