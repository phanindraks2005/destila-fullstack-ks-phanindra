import { describe, expect, it } from "vitest";
import { needsAttention, UNAPPROVED_PO_DAYS, type AttentionInput } from "@/lib/ui/attention";

const AS_OF = "2026-12-15";
const step = (actBy: string, actLate = false) => ({ actBy, actLate }) as never;

const base = (over: Partial<AttentionInput> = {}): AttentionInput => ({
  asOf: AS_OF,
  isToday: true,
  plan: { steps: [] },
  unapprovedPos: [],
  criticalProblems: 0,
  cancelled: [],
  ...over,
});

describe("needs attention (D-068)", () => {
  it("shows nothing when nothing needs attention (the strip is hidden)", () => {
    expect(needsAttention(base())).toEqual([]);
  });

  it("counts the first five plan steps due today or late, not later ones", () => {
    const steps = [step(AS_OF), step(AS_OF, true), step(AS_OF, true), step("2026-12-16"), step("2026-12-20"), step(AS_OF, true)];
    const [a] = needsAttention(base({ plan: { steps } }));
    expect(a).toMatchObject({ kind: "actions", level: "urgent", bold: "3 actions", text: "due today or late", detail: "Action plan", to: { path: "/actions" } });
  });

  it("flags POs unapproved for 50+ days, oldest first, linking to the oldest", () => {
    const unapprovedPos = [
      { poId: "PO-4800", soId: "SO-170", ageDays: 71 },
      { poId: "PO-4865", soId: "SO-172", ageDays: UNAPPROVED_PO_DAYS - 2 },
      { poId: "PO-4785", soId: "SO-168", ageDays: 73 },
    ];
    const [p] = needsAttention(base({ unapprovedPos }));
    expect(p).toMatchObject({ kind: "unapproved-po", level: "urgent", bold: "2 POs", text: "not approved", detail: "PO-4785, PO-4800 · 50+ days" });
    expect(p.to).toEqual({ path: "/", params: { po: "PO-4785", order: "SO-168" } });
  });

  it("names the oldest PO when three or more wait", () => {
    const unapprovedPos = [50, 76, 73].map((ageDays, i) => ({ poId: `PO-${i}`, soId: "SO-1", ageDays }));
    expect(needsAttention(base({ unapprovedPos }))[0]).toMatchObject({ bold: "3 POs", detail: "oldest PO-1 · 76 days" });
  });

  it("counts critical inbox problems only when the as-of date is the export's day", () => {
    expect(needsAttention(base({ criticalProblems: 90 }))[0]).toMatchObject({ kind: "critical", level: "watch", bold: "90 critical", text: "problems", to: { path: "/inbox", params: { severity: "Critical" } } });
    expect(needsAttention(base({ criticalProblems: 90, isToday: false }))).toEqual([]);
  });

  it("names a cancelled order still in the plan", () => {
    expect(needsAttention(base({ cancelled: [{ soId: "SO-113", units: 300 }] }))[0]).toMatchObject({
      kind: "cancelled",
      level: "watch",
      bold: "SO-113",
      text: "still in the plan",
      detail: "cancelled · 300 units",
    });
  });

  it("orders urgent before watch and shows at most four", () => {
    const items = needsAttention(
      base({
        plan: { steps: [step(AS_OF)] },
        unapprovedPos: [{ poId: "PO-1", soId: "SO-1", ageDays: 80 }],
        criticalProblems: 3,
        cancelled: [{ soId: "SO-2", units: 10 }],
      }),
    );
    expect(items.map((i) => i.kind)).toEqual(["actions", "unapproved-po", "critical", "cancelled"]);
    expect(items.map((i) => i.level)).toEqual(["urgent", "urgent", "watch", "watch"]);
    expect(needsAttention(base({ plan: { steps: [step(AS_OF)] }, criticalProblems: 1 }), 1)).toHaveLength(1);
  });
});
