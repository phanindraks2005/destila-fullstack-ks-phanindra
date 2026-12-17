/**
 * GET /api/backtest
 * The three back-tests (October training; November and 1-14 December test): predicted vs
 * what was really built on time, with reliability buckets. Same numbers as docs/03_BACKTEST.md.
 */
import { connection } from "next/server";
import { getBacktests } from "@/lib/server/engine-cache";
import { serverError } from "@/lib/server/http";

export async function GET(): Promise<Response> {
  await connection();
  try {
    return Response.json({ cases: await getBacktests() });
  } catch (err) {
    return serverError(err);
  }
}
