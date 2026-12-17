import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import type { RawRow } from "./types";

/**
 * Read a CSV file with a header row. Values are kept as raw strings; type conversion
 * and validation happen in parse.ts so that every problem can be logged instead of
 * being thrown away by the CSV library.
 */
export function readCsv(path: string): RawRow[] {
  return parseCsvText(readFileSync(path, "utf8"));
}

export function parseCsvText(text: string): RawRow[] {
  const records = parse(text, {
    columns: true,
    bom: true,
    skip_empty_lines: true,
    info: true, // gives us the real line number of each record
  }) as { record: Record<string, string>; info: { lines: number } }[];
  return records.map(({ record, info }) => ({ line: info.lines, values: record }));
}
