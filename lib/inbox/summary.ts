/**
 * The inbox's answer-first words and groupings (UI v3 part 2, D-074). Pure: rows in, numbers and
 * sentences out, every money total counted once through totals() (D-045).
 *  - The seven stages grouped into three phases: before the order, with the supplier, at our gate.
 *  - Per stage: problems, the value of the products waiting (each product once within the stage)
 *    and the typical (median) days stuck.
 *  - The lead sentence: where most problems are stuck, computed from the data.
 */
import { STAGES, totals, type InboxRow, type Stage } from "./model";

/** Plain names for the export's stage values (the URL keeps the export's own words). */
export const STAGE_LABEL: Record<Stage, string> = {
  "BOM not approved": "Design (BOM) not approved",
  "PO not raised": "PO not raised",
  "PO awaiting approval": "PO waiting for approval",
  "PO raised (with supplier)": "PO with supplier",
  "Partly received": "Partly received",
  "In quality check": "In quality check",
  "Received, short": "Received short or rejected",
};

/** Short names for one-line cells ("Stuck at"). */
export const STAGE_SHORT: Record<Stage, string> = {
  "BOM not approved": "Design not approved",
  "PO not raised": "PO not raised",
  "PO awaiting approval": "Awaiting approval",
  "PO raised (with supplier)": "With supplier",
  "Partly received": "Partly received",
  "In quality check": "In quality check",
  "Received, short": "Received short",
};

export const PHASES: { id: "before" | "supplier" | "gate"; n: number; title: string; stages: Stage[] }[] = [
  { id: "before", n: 1, title: "Before the order", stages: ["BOM not approved", "PO not raised", "PO awaiting approval"] },
  { id: "supplier", n: 2, title: "With the supplier", stages: ["PO raised (with supplier)", "Partly received"] },
  { id: "gate", n: 3, title: "At our gate", stages: ["In quality check", "Received, short"] },
];

export interface StageStat {
  stage: Stage;
  label: string;
  parts: number;
  /** Value of the products waiting at this stage, each product once. */
  valueAtRisk: number;
  unknownProducts: number;
  products: number;
  /** Median days in the stage (0 if empty). */
  typicalDays: number;
}

export function median(xs: readonly number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

export function stageStats(rows: readonly InboxRow[]): StageStat[] {
  return STAGES.map((stage) => {
    const rs = rows.filter((r) => r.stage === stage);
    const t = totals(rs);
    return { stage, label: STAGE_LABEL[stage], parts: t.parts, valueAtRisk: t.valueAtRisk, unknownProducts: t.unknownProducts, products: t.products, typicalDays: median(rs.map((r) => r.daysInStage)) };
  });
}

/** What the biggest stage means, in words: "181 parts arrived short or were rejected". */
const STAGE_WORDS: Record<Stage, (n: number) => string> = {
  "BOM not approved": (n) => `${n} ${n === 1 ? "part waits" : "parts wait"} for a design approval`,
  "PO not raised": (n) => `${n} ${n === 1 ? "part has" : "parts have"} no PO yet`,
  "PO awaiting approval": (n) => `${n} ${n === 1 ? "part is" : "parts are"} on POs waiting for approval`,
  "PO raised (with supplier)": (n) => `${n} ${n === 1 ? "part is" : "parts are"} on POs the supplier has not delivered`,
  "Partly received": (n) => `${n} ${n === 1 ? "part has" : "parts have"} arrived only in part`,
  "In quality check": (n) => `${n} ${n === 1 ? "part is" : "parts are"} waiting for the quality check`,
  "Received, short": (n) => `${n} ${n === 1 ? "part" : "parts"} arrived short or ${n === 1 ? "was" : "were"} rejected`,
};

/** Where the problems are relative to the supplier: before it, with it, after it. */
const WHERE: Record<(typeof PHASES)[number]["id"], { word: string; rest: string }> = {
  before: { word: "before", rest: "the order reaches a supplier" },
  supplier: { word: "with", rest: "the supplier" },
  gate: { word: "after", rest: "the supplier" },
};

export interface Lead {
  /** "Most are stuck" (over half) or "The biggest share is stuck". */
  opening: string;
  /** The emphasised word: before / with / after. */
  where: string;
  rest: string;
  /** ": 181 parts arrived short or were rejected." */
  detail: string;
  critical: number;
  phase: (typeof PHASES)[number]["id"];
  biggest: Stage;
}

/**
 * The lead sentence under the headline. The phase with the most problems says where they are
 * stuck; its biggest stage says what that means. "Most" only when it is over half.
 */
export function leadOf(rows: readonly InboxRow[]): Lead | null {
  if (!rows.length) return null;
  const stats = stageStats(rows);
  const by = new Map(stats.map((s) => [s.stage, s]));
  const phase = [...PHASES].sort((a, b) => sum(b, by) - sum(a, by))[0];
  const biggest = [...phase.stages].sort((a, b) => by.get(b)!.parts - by.get(a)!.parts)[0];
  const share = sum(phase, by) / rows.length;
  const w = WHERE[phase.id];
  return {
    opening: share > 0.5 ? "Most are stuck" : "The biggest share is stuck",
    where: w.word,
    rest: w.rest,
    detail: `${STAGE_WORDS[biggest](by.get(biggest)!.parts)}.`,
    critical: totals(rows).critical,
    phase: phase.id,
    biggest,
  };
}

function sum(p: (typeof PHASES)[number], by: Map<Stage, StageStat>): number {
  return p.stages.reduce((a, s) => a + (by.get(s)?.parts ?? 0), 0);
}

export interface OwnerStat {
  owner: string;
  parts: number;
  critical: number;
  valueAtRisk: number;
  unknownProducts: number;
  products: number;
}

/** Each owner's problems, critical ones and the value of the products they hold up (once each). */
export function ownerStats(rows: readonly InboxRow[], owners: readonly string[]): OwnerStat[] {
  return owners
    .map((owner) => {
      const t = totals(rows.filter((r) => r.owner === owner));
      return { owner, parts: t.parts, critical: t.critical, valueAtRisk: t.valueAtRisk, unknownProducts: t.unknownProducts, products: t.products };
    })
    .sort((a, b) => b.parts - a.parts || b.valueAtRisk - a.valueAtRisk || a.owner.localeCompare(b.owner));
}

/** "₹22.20 cr": crore with two decimals, the inbox's one money format for its smaller figures. */
export function crore(n: number): string {
  return `₹${(n / 1e7).toFixed(2)} cr`;
}
