/**
 * Turn raw CSV strings into typed values, one column spec per table.
 *
 * A required value that is missing or unparseable never crashes the load and is never
 * guessed: the row is excluded and an `invalid_value` issue records the raw row.
 * Optional columns become `null` when empty; whether an empty optional value is a
 * problem (e.g. missing gate_date) is decided by the domain rules in clean.ts.
 */
import type { Cleaned, RawRow } from "./types";
import { issue, rowRef } from "./rules";

export type ColKind =
  | "text"
  | "int"
  | "decimal"
  | "date"
  | "timestamp"
  | { enum: readonly string[] };

export interface ColSpec {
  /** Header name in the CSV. */
  csv: string;
  /** Property name on the parsed row (matches the Drizzle schema key). */
  key: string;
  kind: ColKind;
  optional?: boolean;
}

/** Every parsed row remembers where it came from. */
export type WithLine<T> = T & { sourceLine: number };

const INT_RE = /^-?\d+$/;
const DECIMAL_RE = /^-?\d+(\.\d+)?$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIMESTAMP_RE = /^(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2})(?::(\d{2}))?$/;

/** True if YYYY-MM-DD is a real calendar date (rejects 2026-02-30). */
export function isValidDate(s: string): boolean {
  const m = DATE_RE.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/** Parse one value. Returns `{ ok: false }` with a reason if it does not fit. */
export function parseValue(
  raw: string,
  kind: ColKind,
): { ok: true; value: string | number } | { ok: false; reason: string } {
  const v = raw.trim();
  if (typeof kind === "object") {
    return kind.enum.includes(v)
      ? { ok: true, value: v }
      : { ok: false, reason: `"${v}" is not one of ${kind.enum.join(" / ")}` };
  }
  switch (kind) {
    case "text":
      return { ok: true, value: v };
    case "int":
      return INT_RE.test(v) ? { ok: true, value: Number(v) } : { ok: false, reason: `"${v}" is not a whole number` };
    case "decimal":
      return DECIMAL_RE.test(v) ? { ok: true, value: Number(v) } : { ok: false, reason: `"${v}" is not a number` };
    case "date":
      return isValidDate(v) ? { ok: true, value: v } : { ok: false, reason: `"${v}" is not a valid YYYY-MM-DD date` };
    case "timestamp": {
      const m = TIMESTAMP_RE.exec(v);
      const ok = m !== null && isValidDate(m[1]) && Number(m[2]) < 24 && Number(m[3]) < 60;
      return ok ? { ok: true, value: v } : { ok: false, reason: `"${v}" is not a valid "YYYY-MM-DD HH:MM" time` };
    }
  }
}

/**
 * Parse every row of a table. `keyCol` (optional) is used for readable row references.
 * Throws only if a whole column is missing from the header: that is a wrong file,
 * not a data issue.
 */
export function parseTable<T>(
  table: string,
  raw: RawRow[],
  spec: ColSpec[],
  keyCol?: string,
): Cleaned<WithLine<T>> {
  const header = raw[0] ? Object.keys(raw[0].values) : [];
  const missing = spec.filter((c) => raw.length > 0 && !header.includes(c.csv)).map((c) => c.csv);
  if (missing.length) throw new Error(`${table}: missing column(s) ${missing.join(", ")}`);

  const rows: WithLine<T>[] = [];
  const issues = [];
  for (const r of raw) {
    const out: Record<string, unknown> = { sourceLine: r.line };
    const problems: string[] = [];
    for (const col of spec) {
      const value = r.values[col.csv] ?? "";
      if (value.trim() === "") {
        if (col.optional) out[col.key] = null;
        else problems.push(`${col.csv} is empty`);
        continue;
      }
      const parsed = parseValue(value, col.kind);
      if (parsed.ok) out[col.key] = parsed.value;
      else problems.push(`${col.csv}: ${parsed.reason}`);
    }
    if (problems.length) {
      issues.push(
        issue("invalid_value", table, rowRef(keyCol ? r.values[keyCol] : undefined, r.line),
          `${problems.join("; ")}. Raw row: ${JSON.stringify(r.values)}`,
          "Row excluded (a required value is missing or unreadable; we do not guess it)"),
      );
      continue;
    }
    rows.push(out as WithLine<T>);
  }
  return { rows, issues };
}
