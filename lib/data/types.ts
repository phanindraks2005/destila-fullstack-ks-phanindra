/** Shared types for the CSV -> clean -> database pipeline. */

export type Severity = "info" | "warning" | "error";

/** One data problem. Mirrors the `data_issues` table. */
export interface Issue {
  tableName: string;
  /** Natural key and/or CSV line, e.g. "GRN-00708 (line 709)". null = whole table. */
  rowRef: string | null;
  issueType: string;
  severity: Severity;
  details: string;
  actionTaken: string;
}

/** A CSV row as read from disk: all values are strings, plus its line number. */
export interface RawRow {
  /** 1-based line number in the file (header = line 1, first data row = line 2). */
  line: number;
  values: Record<string, string>;
}

/** The result of every cleaning step: rows that survive + what was found. */
export interface Cleaned<T> {
  rows: T[];
  issues: Issue[];
}
