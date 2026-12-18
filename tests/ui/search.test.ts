/** Ctrl K search ranking and grouping (UI v3 part 2, D-073): pure. */
import { describe, expect, it } from "vitest";
import { entryHref, matchScore, searchGroups, type SearchEntry } from "@/lib/ui/search";

const e = (p: Partial<SearchEntry> & Pick<SearchEntry, "kind" | "key">): SearchEntry => ({
  text: "",
  fact: "",
  tone: "muted",
  path: "/",
  params: {},
  terms: p.key.toLowerCase(),
  weight: 0,
  ...p,
});

const ENTRIES: SearchEntry[] = [
  e({ kind: "supplier", key: "Sunrise Glass Works", terms: "sunrise glass works domestic supplier", vendorId: "V01", path: "/suppliers", params: { vendor: "V01" } }),
  e({ kind: "supplier", key: "Eastline Glass Co.", terms: "eastline glass co. import supplier", vendorId: "V02" }),
  e({ kind: "po", key: "PO-4827", terms: "po-4827 sunrise glass works toughened glass", vendorIds: ["V01"], weight: 682, params: { po: "PO-4827", order: "SO-168" } }),
  e({ kind: "po", key: "PO-4832", terms: "po-4832 sunrise glass works", vendorIds: ["V01"], weight: 66 }),
  e({ kind: "po", key: "PO-4800", terms: "po-4800 sunrise glass works", vendorIds: ["V01"], weight: 1 }),
  e({ kind: "po", key: "PO-4801", terms: "po-4801 sunrise glass works", vendorIds: ["V01"], weight: 0 }),
  e({ kind: "po", key: "PO-5173", terms: "po-5173 eastline glass co.", vendorIds: ["V02"], weight: 52 }),
  e({ kind: "order", key: "SO-168", terms: "so-168 kitchenworks", vendorIds: ["V01"], weight: 2081 }),
  e({ kind: "order", key: "SO-170", terms: "so-170 metro", vendorIds: ["V01"], weight: 999 }),
  e({ kind: "part", key: "Toughened glass 75cm silver", terms: "toughened glass 75cm silver rm-gls-75s" }),
];

describe("matchScore", () => {
  it("ranks a key prefix over a word prefix over a contained word", () => {
    expect(matchScore(ENTRIES[0], "sunr")).toBe(3);
    expect(matchScore(ENTRIES[0], "glass")).toBe(2);
    expect(matchScore(ENTRIES[0], "lass")).toBe(1);
    expect(matchScore(ENTRIES[0], "copper")).toBe(0);
  });
  it("finds IDs without their dash", () => {
    expect(matchScore(ENTRIES[2], "4827")).toBeGreaterThan(0);
    expect(matchScore(ENTRIES[7], "so168")).toBe(1);
  });
});

describe("searchGroups", () => {
  it("one supplier: the supplier, its three biggest POs, the orders waiting on it", () => {
    const g = searchGroups(ENTRIES, "sunrise");
    expect(g.map((x) => x.heading)).toEqual(["Supplier", "Purchase orders", "Orders waiting on Sunrise"]);
    expect(g[1].items.map((i) => i.key)).toEqual(["PO-4827", "PO-4832", "PO-4800"]);
    expect(g[2].items.map((i) => i.key)).toEqual(["SO-168", "SO-170"]);
  });
  it("several suppliers: grouped by kind, the best-matching kind first", () => {
    const g = searchGroups(ENTRIES, "glass");
    expect(g[0].heading).toBe("Suppliers");
    expect(g.map((x) => x.id)).toContain("part");
    expect(searchGroups(ENTRIES, "PO-48")[0].id).toBe("po");
  });
  it("an empty query has no groups", () => {
    expect(searchGroups(ENTRIES, "  ")).toEqual([]);
  });
});

describe("entryHref", () => {
  it("keeps the screen's month and date and adds the entry's own params", () => {
    expect(entryHref(ENTRIES[2], { month: "2026-12", asOf: "2026-12-15" })).toBe("/?month=2026-12&asOf=2026-12-15&po=PO-4827&order=SO-168");
    expect(entryHref(ENTRIES[0], { month: "2026-12", asOf: "2026-12-15" })).toBe("/suppliers?month=2026-12&asOf=2026-12-15&vendor=V01");
  });
});
