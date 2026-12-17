/**
 * What-if: the same engine with overrides. Only orders the overrides touch are re-run,
 * with the same random numbers, so the delta is the effect of the change alone.
 */
import type { WhatIfOverride, WhatIfResult } from "./types";
import type { Prepared } from "./index";
import { simulate, type Scenario } from "./simulate";
import { expectedByOrder } from "./chase";
import { toDay } from "./dates";

export function toScenario(prep: Prepared, overrides: WhatIfOverride[]): { sc: Scenario; sos: Set<string> } {
  const { s } = prep;
  const unblockFgs = new Set<string>();
  const approvePos = new Set<string>();
  const promisedOverride = new Map<string, number>();
  const forcedLine = new Map<string, { day: number; usable: boolean }>();
  const qcCleared = new Map<string, number>();
  const forcedNoPo = new Map<string, number>();
  const sos = new Set<string>();

  for (const o of overrides) {
    switch (o.kind) {
      case "partArrives": {
        const day = Math.max(toDay(o.date), s.asOfDay);
        const match = (so: string, rm: string) => rm === o.rmCode && (!o.soId || so === o.soId);
        for (const l of s.openPoLines) if (match(l.soId, l.rmCode)) { forcedLine.set(l.poLineId, { day, usable: true }); sos.add(l.soId); }
        for (const r of s.pendingQc) if (match(r.soId, r.rmCode)) { qcCleared.set(r.receiptId, Math.max(day, r.grnDay)); sos.add(r.soId); }
        for (const k of prep.ec.noPo.keys()) {
          const [so, rm] = k.split("|");
          if (match(so, rm)) { forcedNoPo.set(k, day); sos.add(so); }
        }
        break;
      }
      case "poPromisedDate": {
        const po = s.poById.get(o.poId);
        if (po) { promisedOverride.set(o.poId, toDay(o.date)); sos.add(po.soId); }
        break;
      }
      case "poApproved": {
        const po = s.poById.get(o.poId);
        if (po) { approvePos.add(o.poId); sos.add(po.soId); }
        break;
      }
      case "qcCleared": {
        const r = s.pendingQc.find((x) => x.receiptId === o.receiptId);
        if (r) { qcCleared.set(r.receiptId, s.asOfDay); sos.add(r.soId); }
        break;
      }
      case "bomApproved": {
        unblockFgs.add(o.fgCode);
        for (const l of s.lines) if (l.fgCode === o.fgCode) sos.add(l.soId);
        break;
      }
    }
  }
  return {
    sc: { unblockFgs, approvePos, promisedOverride, forcedLine, qcCleared, forcedNoPo, suppressNoPo: new Set() },
    sos,
  };
}

export function whatIf(prep: Prepared, overrides: WhatIfOverride[]): WhatIfResult {
  const { sc, sos } = toScenario(prep, overrides);
  const base = expectedByOrder(prep, prep.base);
  const changed = expectedByOrder(prep, simulate(prep.ctx, sc, sos));

  // Month totals: built-on-time units are the same before and after.
  const scored = prep.s.lines.filter((l) => l.inScoredMonth);
  const planned = scored.reduce((a, l) => a + l.plannedQty, 0);
  const plannedValue = scored.reduce((a, l) => a + (l.unitPrice === null ? 0 : l.plannedQty * l.unitPrice), 0);
  const builtUnits = scored.reduce((a, l) => a + l.builtOnTime, 0);
  const builtValue = scored.reduce((a, l) => a + (l.unitPrice === null ? 0 : l.builtOnTime * l.unitPrice), 0);
  let bu = builtUnits;
  let bv = builtValue;
  for (const v of base.values()) { bu += v.units; bv += v.value; }
  let au = bu;
  let av = bv;
  const byOrder: WhatIfResult["byOrder"] = [];
  for (const so of [...sos].sort()) {
    const before = base.get(so) ?? { units: 0, value: 0 };
    const after = changed.get(so) ?? before;
    au += after.units - before.units;
    av += after.value - before.value;
    byOrder.push({ soId: so, before: before.units, after: after.units, delta: after.units - before.units });
  }
  const pack = (u: number, v: number) => ({
    expectedUnits: u,
    score: planned ? u / planned : 0,
    expectedValue: v,
    valueScore: plannedValue ? v / plannedValue : null,
  });
  return { overrides, before: pack(bu, bv), after: pack(au, av), deltaUnits: au - bu, deltaValue: av - bv, byOrder };
}
