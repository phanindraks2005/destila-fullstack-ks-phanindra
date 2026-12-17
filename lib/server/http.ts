/**
 * Request parsing and error replies shared by the API routes.
 */
import { z } from "zod";
import { isIsoDate, isIsoMonth } from "../engine/dates";
import { DATA_TODAY } from "../data/constants";

export const isoDate = z.string().refine(isIsoDate, "expected YYYY-MM-DD");
export const isoMonth = z.string().refine(isIsoMonth, "expected YYYY-MM");

/** ?asOf=YYYY-MM-DD&month=YYYY-MM&runs=N. Defaults: the data's "today" and its month. */
export const scoreQuery = z
  .object({
    asOf: isoDate.default(DATA_TODAY),
    month: isoMonth.optional(),
    runs: z.coerce.number().int().min(50).max(2000).optional(),
  })
  .transform((q) => ({ ...q, month: q.month ?? q.asOf.slice(0, 7) }));

export const overrideSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("partArrives"), rmCode: z.string().min(1), soId: z.string().optional(), date: isoDate }),
  z.object({ kind: z.literal("poPromisedDate"), poId: z.string().min(1), date: isoDate }),
  z.object({ kind: z.literal("poApproved"), poId: z.string().min(1) }),
  z.object({ kind: z.literal("qcCleared"), receiptId: z.string().min(1) }),
  z.object({ kind: z.literal("bomApproved"), fgCode: z.string().min(1) }),
]);

export const whatIfBody = z.object({
  asOf: isoDate.default(DATA_TODAY),
  month: isoMonth.optional(),
  overrides: z.array(overrideSchema).min(1).max(50),
});

export function queryOf(url: string): Record<string, string> {
  return Object.fromEntries(new URL(url).searchParams);
}

export function badRequest(error: z.ZodError) {
  return Response.json({ error: "Invalid request", issues: z.flattenError(error) }, { status: 400 });
}

/** The data has no plan for this month (in any version). */
export function noPlan(month: string) {
  return notFound(`No production plan for ${month}`);
}

export function notFound(message: string) {
  return Response.json({ error: message }, { status: 404 });
}

/** Database unreachable or similar: say so plainly instead of a stack trace. */
export function serverError(err: unknown) {
  console.error(err);
  const message = err instanceof Error ? err.message : String(err);
  const dbDown = /ECONNREFUSED|connect|database|relation .* does not exist/i.test(message);
  return Response.json(
    { error: dbDown ? "Database not reachable or not seeded. Run: docker compose up -d && npm run db:setup" : "Internal error" },
    { status: dbDown ? 503 : 500 },
  );
}
