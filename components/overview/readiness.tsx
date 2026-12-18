"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DrillLink, useDrill } from "@/components/drill/use-drill";
import { SEGMENTS, lowerFirst } from "@/lib/ui/copy";
import { dayWithWeekday, monthEnd, units } from "@/lib/ui/format";
import type { DayRow, SegKey, SegmentSummary } from "@/lib/ui/overview";
import { cn } from "@/lib/utils";

/** Short names on the ring's own labels; the long ones (SEGMENTS) in the centre and the list. */
const SHORT: Record<SegKey, string> = { built: "Built on time", expected: "Expected", atRisk: "At risk", lost: "Lost" };
/** Marks use the segment colours; text uses the status text tokens (AA in both themes). */
const STROKE: Record<SegKey, string> = { built: "var(--seg-built)", expected: "var(--seg-expected)", atRisk: "var(--seg-risk)", lost: "var(--seg-lost)" };
const TEXT: Record<SegKey, string> = { built: "text-good", expected: "text-info", atRisk: "text-warn", lost: "text-bad" };
const FILL: Record<SegKey, string> = { built: "bg-seg-built", expected: "bg-seg-expected", atRisk: "bg-seg-risk", lost: "bg-seg-lost" };
const MORE: Record<SegKey, string> = {
  built: "",
  expected: "",
  atRisk: "Click an order to see the part holding it back.",
  lost: "These can still be built late.",
};

// Ring geometry, in the approved design's 520 x 330 box.
const W = 520;
const H = 330;
const CX = 260;
const CY = 165;
const R = 132;
const C = 2 * Math.PI * R;
const GAP = 3;

export interface ReadinessProps {
  segments: SegmentSummary[];
  /** One plain sentence per segment for the ring's centre. */
  sentences: Record<SegKey, string>;
  score: string;
  likely: string | null;
  planned: number;
  days: DayRow[];
  asOf: string;
  month: string;
  /** The headline, the trend and the calls: right of the ring. */
  aside: React.ReactNode;
  /** The "Do first" panel, right of the calendar. */
  doFirst: React.ReactNode;
}

/**
 * The Overview's hero and its first panel (UI v3, D-066): the readiness ring with direct labels,
 * and the calendar that becomes a segment's order list when a segment is clicked. One client
 * component because the ring and the panel share the selection.
 */
export function Readiness({ segments, sentences, score, likely, planned, days, asOf, month, aside, doFirst }: ReadinessProps) {
  const [hover, setHover] = useState<SegKey | null>(null);
  const [focus, setFocus] = useState<SegKey | null>(null);
  const [pickState, setPick] = useState<{ key: SegKey; by: "keyboard" | "pointer" } | null>(null);
  const selected = pickState?.key ?? null;
  const segRefs = useRef<Partial<Record<SegKey, SVGCircleElement | null>>>({});
  const backRef = useRef<HTMLButtonElement>(null);
  const active = hover ?? focus ?? selected;
  const shown = segments.filter((s) => s.units > 0);

  const pick = (k: SegKey, by: "keyboard" | "pointer") => setPick((cur) => (cur?.key === k && by === "pointer" ? null : { key: k, by }));
  const back = useCallback(() => {
    const k = selected;
    setPick(null);
    // Focus goes back to the segment that opened the list, never to the page (D-042).
    if (k) requestAnimationFrame(() => segRefs.current[k]?.focus());
  }, [selected]);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("[role=dialog]") && back();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, back]);

  // Lengths: share of the circle minus the gaps, so four segments and four gaps close the ring.
  const usable = C - shown.length * GAP;
  const lens = shown.map((s) => (planned ? (s.units / planned) * usable : 0));
  const arcs = shown.map((s, i) => {
    const offset = lens.slice(0, i).reduce((a, l) => a + l + GAP, 0);
    return { s, len: lens[i], offset, mid: (offset + lens[i] / 2) / C };
  });
  const labels = layoutLabels(arcs.map((a) => ({ key: a.s.key, mid: a.mid })));
  const info = active ? segments.find((s) => s.key === active)! : null;

  return (
    <>
      <section aria-labelledby="headline" className="flex flex-col items-center gap-5 lg:min-h-[318px] lg:flex-row" data-testid="hero">
        <div className="relative shrink-0 lg:-mr-[17px] min-[1360px]:-mr-[31px]" style={{ width: W, height: H, transform: "scale(.94)", transformOrigin: "left center" }}>
          <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="group" aria-label={`Readiness ring: ${score} on time${likely ? `, ${likely}` : ""}. Four parts of the plan; choose one to list its orders.`} data-testid="ring">
            <g transform={`rotate(-90 ${CX} ${CY})`} fill="none">
              <circle cx={CX} cy={CY} r={R} stroke="var(--ring-track)" strokeWidth={20} />
              {arcs.map(({ s, len, offset, mid }) => {
                const on = active === s.key;
                return (
                  <circle
                    key={s.key}
                    ref={(el) => {
                      segRefs.current[s.key] = el;
                    }}
                    cx={CX}
                    cy={CY}
                    r={R}
                    stroke={STROKE[s.key]}
                    strokeWidth={on ? 26 : 20}
                    strokeOpacity={!active || on ? 1 : 0.25}
                    strokeDasharray={`${len.toFixed(1)} ${(C - len).toFixed(1)}`}
                    strokeDashoffset={(-offset).toFixed(1)}
                    pointerEvents="stroke"
                    tabIndex={0}
                    role="button"
                    aria-pressed={selected === s.key}
                    aria-label={`${SEGMENTS[s.key].label}: ${units(s.units)} units, ${s.pct}% of the plan. ${sentences[s.key]} Press Enter to list its ${s.orders} ${s.orders === 1 ? "order" : "orders"}.`}
                    data-testid="ring-seg"
                    data-seg={s.key}
                    data-units={s.units}
                    data-mid={mid.toFixed(4)}
                    className="cursor-pointer outline-none transition-[stroke-width,stroke-opacity] duration-150 motion-reduce:transition-none"
                    onMouseEnter={() => setHover(s.key)}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => setFocus(s.key)}
                    onBlur={() => setFocus(null)}
                    onClick={(e) => pick(s.key, e.detail === 0 ? "keyboard" : "pointer")}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        pick(s.key, "keyboard");
                      }
                    }}
                  />
                );
              })}
            </g>
            <g stroke="var(--leader)" strokeWidth={1} fill="none" aria-hidden>
              {labels.map((l) => (
                <path key={l.key} d={`M${l.x0.toFixed(1)} ${l.y0.toFixed(1)} L${l.x1.toFixed(1)} ${l.y.toFixed(1)} H${l.x2.toFixed(1)}`} />
              ))}
            </g>
          </svg>
          {/* Direct labels at the end of each leader line (not a legend). The buttons above carry the same words. */}
          {labels.map((l) => {
            const s = segments.find((x) => x.key === l.key)!;
            return (
              <div
                key={l.key}
                aria-hidden
                className={cn("pointer-events-none absolute whitespace-nowrap transition-opacity duration-150 motion-reduce:transition-none", l.side === "left" && "text-right")}
                style={l.side === "right" ? { left: l.x2 + 4, top: l.y - 18 } : { right: W - l.x2 + 4, top: l.y - 18 }}
              >
                <div className={cn("mono-label", TEXT[l.key])}>{SHORT[l.key]}</div>
                <div className="text-[15px]">
                  {units(s.units)} · {s.pct}%
                </div>
              </div>
            );
          })}
          <div aria-hidden className="pointer-events-none absolute flex flex-col items-center justify-center text-center" style={{ left: 150, top: 55, width: 220, height: 220 }} data-testid="ring-centre">
            {info ? (
              <>
                <div className={cn("mono-label", TEXT[info.key])}>{SEGMENTS[info.key].label}</div>
                <div className="num-hero mt-1 text-[46px] leading-[1.05]">{units(info.units)}</div>
                <div className="text-sm text-muted-foreground">units · {info.pct}% of the plan</div>
                <div className="mt-2 max-w-[200px] text-sm leading-snug">{sentences[info.key]}</div>
              </>
            ) : (
              <>
                <div className="mono-label text-faint">On time</div>
                <div className="num-hero mt-1 text-[68px]" data-testid="headline-score">
                  {score.replace("%", "")}
                  <span className="text-[32px] text-muted-foreground">%</span>
                </div>
                {likely && <div className="mt-1.5 text-sm text-muted-foreground">{likely}</div>}
                <div className="mt-2.5 text-xs text-faint">Point at the ring, click to list</div>
              </>
            )}
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-3.5">{aside}</div>
      </section>

      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="flex min-h-[322px] flex-col rounded-[14px] border border-border px-[22px] py-4">
          {selected ? (
            <OrderList seg={segments.find((s) => s.key === selected)!} onBack={back} backRef={backRef} focusBack={pickState?.by === "keyboard"} />
          ) : (
            <Calendar days={days} asOf={asOf} month={month} />
          )}
        </div>
        <div className="flex flex-col rounded-[14px] border border-border px-[22px] py-4">{doFirst}</div>
      </div>
    </>
  );
}

/**
 * Leader lines: from just outside the ring at the segment's middle, a short diagonal out, then
 * a horizontal run to the label. Labels on one side are pushed apart so they never overlap.
 */
function layoutLabels(items: { key: SegKey; mid: number }[]) {
  const out = items.map(({ key, mid }) => {
    const a = mid * 2 * Math.PI; // clockwise from 12 o'clock
    const sx = Math.sin(a) >= 0 ? 1 : -1;
    const x0 = CX + (R + 12) * Math.sin(a);
    const y0 = CY - (R + 12) * Math.cos(a);
    const up = Math.cos(a) >= 0 ? -1 : 1;
    return { key, side: sx > 0 ? ("right" as const) : ("left" as const), x0, y0, x1: x0 + sx * 18, y: y0 + up * 14, x2: 0 };
  });
  for (const side of ["left", "right"] as const) {
    const col = out.filter((l) => l.side === side).sort((a, b) => a.y - b.y);
    for (let i = 1; i < col.length; i++) if (col[i].y - col[i - 1].y < 44) col[i].y = col[i - 1].y + 44;
    for (const l of col) {
      l.y = Math.min(Math.max(l.y, 26), H - 22);
      // The horizontal run ends clear of the ring, whatever the elbow's height.
      l.x2 = side === "right" ? Math.max(l.x1, CX + 24) + 42 : Math.min(l.x1, CX - 24) - 42;
    }
  }
  return out;
}

function OrderList({ seg, onBack, backRef, focusBack }: { seg: SegmentSummary; onBack: () => void; backRef: React.RefObject<HTMLButtonElement | null>; focusBack: boolean }) {
  useEffect(() => {
    // Opened from the keyboard: take the reader to the list's way back, which is next in reading order.
    if (focusBack) backRef.current?.focus();
  }, [seg.key, focusBack, backRef]);
  const more = seg.orders > seg.top.length ? `Biggest ${seg.top.length} of ${seg.orders} orders.` : `All ${seg.orders} ${seg.orders === 1 ? "order" : "orders"}.`;
  return (
    <section aria-labelledby="seg-list" className="flex flex-1 flex-col" data-testid="segment-orders" data-seg={seg.key}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="seg-list" className="text-[17px] font-bold" aria-live="polite">
          <span className={TEXT[seg.key]}>{SEGMENTS[seg.key].label}</span> · {units(seg.units)} units across {seg.orders} {seg.orders === 1 ? "order" : "orders"}
        </h2>
        <button ref={backRef} type="button" onClick={onBack} className="shrink-0 rounded-[7px] border border-input px-2.5 py-1 text-sm text-muted-foreground hover:text-foreground">
          Back to calendar
        </button>
      </div>
      <div className="mono-label-sm mt-3.5 grid grid-cols-[90px_minmax(0,1fr)_120px_80px] gap-3 border-b border-border pb-1.5 text-faint" aria-hidden>
        <span>Order</span>
        <span>Customer</span>
        <span>Share of order</span>
        <span className="text-right">Units</span>
      </div>
      <ul>
        {seg.top.map((r) => {
          const share = r.planned ? r.units / r.planned : 0;
          return (
            <li key={r.soId}>
              <DrillLink
                to={{ order: r.soId }}
                aria-label={`${r.soId} ${r.customer} ${units(r.units)} units ${SEGMENTS[seg.key].label.toLowerCase()}, ${Math.round(share * 100)}% of the order. Open the order.`}
                className="grid grid-cols-[90px_minmax(0,1fr)_120px_80px] items-center gap-3 border-b border-border py-2 text-sm text-foreground hover:bg-raised"
                data-testid="segment-order"
              >
                <span className="font-mono">{r.soId}</span> <span className="truncate">{r.customer}</span>{" "}
                <span className="h-1 overflow-hidden rounded-[2px] bg-border">
                  <span className={cn("block h-full", FILL[seg.key])} style={{ width: `${Math.max(share * 100, 2)}%` }} />
                </span>{" "}
                <span className="text-right">{units(r.units)}</span>
              </DrillLink>
            </li>
          );
        })}
      </ul>
      <p className="mt-auto pt-2 text-sm text-faint">
        {more} {MORE[seg.key]}
      </p>
    </section>
  );
}


/** The detail line for a day, from the API's numbers. */
export function dayLine(d: DayRow): string {
  const head = `${dayWithWeekday(d.date)} · ${units(d.planned)} planned`;
  if (d.past) return `${head} · ${units(d.built)} built on time · the day has passed`;
  const tail = d.heldBackBy ? `held back most by ${lowerFirst(d.heldBackBy)}` : d.atRisk > 0 ? "no single part holds it back" : "every part should be there in time";
  return `${head} · about ${units(d.onTime)} expected on time · ${tail}`;
}

function Calendar({ days, asOf, month }: { days: DayRow[]; asOf: string; month: string }) {
  const { open } = useDrill();
  const [line, setLine] = useState<string | null>(null);
  const byDate = new Map(days.map((d) => [d.date, d]));
  const first = `${month}-01`;
  const n = Number(monthEnd(month).slice(8));
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday first
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  while (cells.length % 7) cells.push(null);

  return (
    <section aria-labelledby="month-days" className="flex flex-1 flex-col">
      <div className="flex items-baseline justify-between">
        <h2 id="month-days" className="text-[17px] font-bold">
          The month, day by day
        </h2>
        <div className="mono-label-sm flex gap-3.5 text-faint">
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="h-[3px] w-3 bg-seg-lost opacity-70" />
            passed
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="h-[3px] w-3 bg-seg-risk" />
            ahead
          </span>
        </div>
      </div>
      <div aria-hidden className="mono-label-sm mt-2.5 grid grid-cols-7 gap-1.5 text-faint">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div role="group" aria-label={`Calendar of ${days.length} build days, each with the share of its plan on time`} className="mt-1.5 grid grid-cols-7 gap-1.5" data-testid="month-calendar" onMouseLeave={() => setLine(null)}>
        {cells.map((date, i) => {
          if (!date) return <div key={`x${i}`} aria-hidden />;
          const d = byDate.get(date);
          const num = Number(date.slice(8));
          const today = date === asOf;
          if (!d)
            return (
              <div key={date} aria-hidden className={cn("flex h-12 rounded-[8px] px-[9px] py-1.5 text-xs text-faint", today && "ring-[1.5px] ring-inset ring-now")}>
                {num}
              </div>
            );
          const pct = d.planned ? Math.round((d.onTime / d.planned) * 100) : 0;
          const text = dayLine(d);
          return (
            <button
              key={date}
              type="button"
              data-day={date}
              data-past={d.past || undefined}
              aria-label={`${num} ${pct}%. ${text}.${today ? " Today." : ""} Open the day.`}
              onClick={() => open({ day: date })}
              onMouseEnter={() => setLine(text)}
              onFocus={() => setLine(text)}
              onBlur={() => setLine(null)}
              className={cn(
                "flex h-12 min-w-0 flex-col justify-between rounded-[8px] bg-raised px-[7px] py-1.5 text-left xl:px-[9px] transition-colors hover:bg-tile-hover motion-reduce:transition-none",
                d.past && "text-muted-foreground",
                today && "ring-[1.5px] ring-inset ring-now",
              )}
            >
              <span className="flex items-baseline justify-between gap-1">
                <span className={cn("text-xs", today ? "font-bold text-good" : "text-faint")}>{num}</span>{" "}
                <span className="text-sm font-bold">{pct}%</span>
              </span>
              <span aria-hidden className="block h-[3px] overflow-hidden rounded-[2px] bg-border">
                <span className={cn("block h-full", d.past ? "bg-seg-lost opacity-70" : "bg-seg-risk")} style={{ width: `${Math.max(pct, 3)}%` }} />
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-auto min-h-[21px] border-t border-border pt-2.5 text-sm text-muted-foreground" data-testid="day-line">
        {line ?? "Point at a day to see what holds it back."}
      </p>
    </section>
  );
}
