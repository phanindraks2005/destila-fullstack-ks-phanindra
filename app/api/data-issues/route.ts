/**
 * GET /api/data-issues[?type=split_delivery]
 * Counts of data problems by type (with what the loader did), or the rows of one type.
 */
import { connection } from "next/server";
import { z } from "zod";
import { getDataIssues } from "@/lib/server/engine-cache";
import { summariseIssues } from "@/lib/ui/data-quality";
import { badRequest, queryOf, serverError } from "@/lib/server/http";

const query = z.object({ type: z.string().regex(/^[a-z_]+$/).optional() });

export async function GET(request: Request): Promise<Response> {
  await connection();
  const q = query.safeParse(queryOf(request.url));
  if (!q.success) return badRequest(q.error);
  try {
    const rows = await getDataIssues();
    if (q.data.type) return Response.json({ type: q.data.type, rows: rows.filter((r) => r.issueType === q.data.type) });
    return Response.json({ total: rows.length, groups: summariseIssues(rows) });
  } catch (err) {
    return serverError(err);
  }
}
