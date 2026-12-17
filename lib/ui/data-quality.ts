/**
 * data_issues grouped by type for the Data quality page, with each rule's plain sentence
 * from the loader's rule book (lib/data/rules.ts), so the page and the loader use one name.
 */
import { RULES } from "@/lib/data/rules";

export interface IssueLike {
  tableName: string;
  issueType: string;
  severity: "info" | "warning" | "error";
  actionTaken: string;
}

export interface IssueGroup {
  type: string;
  severity: "info" | "warning" | "error";
  checks: string;
  count: number;
  tables: string[];
  /** What the loader did, most common first, with counts. */
  actions: { text: string; count: number }[];
}

/** "Kept and marked" style action texts vary per row (they carry ids); group on the first sentence. */
function actionKey(a: string): string {
  return a.split(/(?<=\.)\s/)[0].replace(/\b(SO|PO|PL|GRN|RM|FG)-[\w-]+/g, "…").replace(/\d[\d,.]*/g, "N");
}

export function summariseIssues(rows: IssueLike[]): IssueGroup[] {
  const by = new Map<string, IssueLike[]>();
  for (const r of rows) {
    if (!by.has(r.issueType)) by.set(r.issueType, []);
    by.get(r.issueType)!.push(r);
  }
  const order = { error: 0, warning: 1, info: 2 } as const;
  return [...by]
    .map(([type, rs]) => {
      const acts = new Map<string, { text: string; count: number }>();
      for (const r of rs) {
        const k = actionKey(r.actionTaken);
        const a = acts.get(k);
        if (a) a.count++;
        else acts.set(k, { text: r.actionTaken, count: 1 });
      }
      return {
        type,
        severity: rs[0].severity,
        checks: type in RULES ? RULES[type as keyof typeof RULES].checks : type.replace(/_/g, " "),
        count: rs.length,
        tables: [...new Set(rs.map((r) => r.tableName))].sort(),
        actions: [...acts.values()].sort((a, b) => b.count - a.count).slice(0, 3),
      };
    })
    .sort((a, b) => order[a.severity] - order[b.severity] || b.count - a.count);
}

export const SEVERITY_LABEL = { error: "Fixed or removed", warning: "Kept, with a warning", info: "For information" } as const;

/** Plain name of an issue type: "split_delivery" -> "Split delivery". */
export function issueName(type: string): string {
  const s = type.replace(/_/g, " ").replace(/\bpo\b/g, "PO").replace(/\bso\b/g, "order").replace(/\bqc\b/g, "quality check").replace(/\bbom\b/g, "parts list").replace(/\brm\b/g, "part").replace(/\bfg\b/g, "product");
  return s.charAt(0).toUpperCase() + s.slice(1);
}
