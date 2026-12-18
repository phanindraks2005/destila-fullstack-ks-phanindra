import { describe, expect, it } from "vitest";
import { briefText, type BriefInput } from "@/lib/ui/brief";

const chase = (vendorName: string, poId: string, ownerName: string, gainUnits: number, cumulativeScore: number) =>
  ({ kind: "chase_supplier", title: "", vendorName, poId, partName: "Glass", target: poId, ownerName, gainUnits, cumulativeScore }) as BriefInput["steps"][number];

const input: BriefInput = {
  asOf: "2026-12-15",
  month: "2026-12",
  planStatus: "final",
  score: 0.24649,
  scoreLow: 0.2309,
  scoreHigh: 0.2659,
  onTimeUnits: 6150,
  plannedUnits: 24950,
  steps: [
    chase("Sunrise Glass Works", "PO-4827", "Rohan Mehta", 682.1, 0.2738),
    chase("Shenzhen Brightway PCB", "PO-4919", "Rohan Mehta", 389.3, 0.2894),
    chase("Patel Precision Parts", "PO-4804", "Arjun Bhatia", 244.1, 0.2992),
    chase("Hanbit Controls", "PO-4931", "Arjun Bhatia", 92.2, 0.3029),
    chase("Shakti Sheet Metal", "PO-4855", "Kavya Nair", 142.7, 0.3086),
    chase("Sunrise Glass Works", "PO-4832", "Rohan Mehta", 66.3, 0.3113),
  ],
};

describe("copy today's brief (D-070)", () => {
  it("is three plain lines: score, the top three with owner and gain, where five steps take it", () => {
    expect(briefText(input)).toBe(
      [
        "December plan as of Tue 15 Dec 2026: 24.6% on time, likely 23 to 27% (6,150 of 24,950 units).",
        "Do first: 1. Chase Sunrise Glass Works to ship PO-4827 (Rohan Mehta, +682 units); 2. Chase Shenzhen Brightway PCB to ship PO-4919 (Rohan Mehta, +389 units); 3. Chase Patel Precision Parts to ship PO-4804 (Arjun Bhatia, +244 units).",
        "The top 5 lift it to 30.9%.",
      ].join("\n"),
    );
  });

  it("has no markdown, emoji or tabs, so it pastes cleanly anywhere", () => {
    expect(briefText(input)).not.toMatch(/[*_#`\t]|\p{Extended_Pictographic}/u);
    expect(briefText(input).split("\n")).toHaveLength(3);
  });

  it("says so when there is nothing to do, and names a draft plan", () => {
    const t = briefText({ ...input, planStatus: "draft", month: "2027-01", steps: [] }).split("\n");
    expect(t[0]).toMatch(/^January draft plan as of /);
    expect(t[1]).toBe("Do first: nothing left this month would add a unit on time.");
    expect(t[2]).toBe("It stays at 24.6%.");
  });
});

describe("lowerFirst", () => {
  it("lowers a name for the middle of a sentence but keeps acronyms", async () => {
    const { lowerFirst } = await import("@/lib/ui/copy");
    expect(lowerFirst("Toughened glass 60cm black")).toBe("toughened glass 60cm black");
    expect(lowerFirst("BLDC motor 1350 m3/h")).toBe("BLDC motor 1350 m3/h");
    expect(lowerFirst("PO-4827")).toBe("PO-4827");
    expect(lowerFirst("")).toBe("");
  });
});
