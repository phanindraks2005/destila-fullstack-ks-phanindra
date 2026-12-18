/**
 * Typed client for the API routes, used by client components (drill-down, what-if).
 * Errors come back as a plain sentence for the screen, never a stack trace.
 */
import type { PlanLineDetail, PoDetail } from "@/lib/engine";
import type { WhatIfOverride, WhatIfResult } from "@/lib/engine/types";
import { ERRORS } from "./copy";
import type { SearchGroup } from "./search";
import type { Trend } from "./trend";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function call<T>(url: string, init?: RequestInit, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new ApiError("The server did not answer. Check that it is running, then try again.", 0);
  }
  if (res.ok) return (await res.json()) as T;
  let message: string = ERRORS.generic;
  try {
    const body = (await res.json()) as { error?: string };
    if (res.status === 503) message = ERRORS.dbDown;
    else if (res.status === 404 && body.error) message = body.error.replace(/^No /, "Could not find ") + ".";
    else if (res.status === 400) message = "That request was not valid. Check the dates and try again.";
  } catch {
    /* keep the generic message */
  }
  throw new ApiError(message, res.status);
}

const qs = (p: Record<string, string | undefined>) =>
  new URLSearchParams(Object.entries(p).filter((e): e is [string, string] => e[1] !== undefined)).toString();

export const api = {
  planLine: (id: string, asOf: string, month: string, signal?: AbortSignal) =>
    call<PlanLineDetail>(`/api/plan-line/${encodeURIComponent(id)}?${qs({ asOf, month })}`, undefined, signal),
  po: (id: string, asOf: string, month: string, signal?: AbortSignal) =>
    call<PoDetail>(`/api/po/${encodeURIComponent(id)}?${qs({ asOf, month })}`, undefined, signal),
  search: (q: string, month: string, asOf: string, signal?: AbortSignal) =>
    call<{ q: string; groups: SearchGroup[] }>(`/api/search?${qs({ q, month, asOf })}`, undefined, signal),
  trend: (month: string, asOf: string, signal?: AbortSignal) => call<Trend>(`/api/score/trend?${qs({ month, asOf })}`, undefined, signal),
  whatIf: (asOf: string, month: string, overrides: WhatIfOverride[], signal?: AbortSignal) =>
    call<WhatIfResult>(
      "/api/what-if",
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ asOf, month, overrides }) },
      signal,
    ),
};
