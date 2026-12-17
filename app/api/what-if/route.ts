/**
 * POST /api/what-if
 * { "asOf": "2026-12-15", "month": "2026-12",
 *   "overrides": [ { "kind": "partArrives", "rmCode": "RM-GLS-90", "date": "2026-12-18" } ] }
 * Returns the score before and after, and the change per order.
 */
import { connection } from "next/server";
import type { WhatIfResult } from "@/lib/engine/types";
import { whatIf } from "@/lib/engine";
import { getPrepared, hasPlan } from "@/lib/server/engine-cache";
import { noPlan, badRequest, serverError, whatIfBody } from "@/lib/server/http";

export async function POST(request: Request): Promise<Response> {
  await connection();
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return Response.json({ error: "Body must be JSON" }, { status: 400 });
  }
  const body = whatIfBody.safeParse(json);
  if (!body.success) return badRequest(body.error);
  try {
    const month = body.data.month ?? body.data.asOf.slice(0, 7);
    if (!(await hasPlan(month))) return noPlan(month);
    const prep = await getPrepared(body.data.asOf, month);
    const result: WhatIfResult = whatIf(prep, body.data.overrides);
    return Response.json(result);
  } catch (err) {
    return serverError(err);
  }
}
