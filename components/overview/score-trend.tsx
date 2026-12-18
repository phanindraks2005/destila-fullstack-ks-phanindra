"use client";

import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { ApiError, api } from "@/lib/ui/api";
import { dayWithWeekday, day as dayShort, pct, pctRound } from "@/lib/ui/format";
import { sparkPaths, trendSummary, type Trend } from "@/lib/ui/trend";
import { cn } from "@/lib/utils";

const SW = 260;
const SH = 52;

/** "27.1% → 24.6%", the arrow drawn as an icon and read as "to". */
function FromTo({ from, to }: { from: string; to: string }) {
  return (
    <>
      <span className="whitespace-nowrap">{from}</span>
      <ArrowRight aria-hidden className="mx-1 inline size-3.5 -translate-y-px" />
      <span className="sr-only"> to </span>
      <span className="whitespace-nowrap">{to}</span>
    </>
  );
}

/**
 * The score trend (UI v3, D-067): this month's score as known on each day from the 1st, its
 * likely range as a soft band, and the change in words. Loaded after the page (the engine runs
 * once per day; pre-warmed for the default view), with a skeleton meanwhile.
 */
export function ScoreTrend({ month, asOf }: { month: string; asOf: string }) {
  const [state, setState] = useState<{ key: string; trend?: Trend; error?: string } | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const key = `${month}|${asOf}`;

  useEffect(() => {
    const ac = new AbortController();
    api
      .trend(month, asOf, ac.signal)
      .then((trend) => setState({ key, trend }))
      .catch((e: unknown) => {
        if ((e as Error).name === "AbortError") return;
        setState({ key, error: e instanceof ApiError ? e.message : "The trend could not be worked out." });
      });
    return () => ac.abort();
  }, [key, month, asOf]);

  const box = "flex min-h-[74px] items-center gap-4 border-y border-border py-2.5";
  if (!state || state.key !== key)
    return (
      <div className={box} aria-busy="true" data-testid="trend-loading">
        <div className="h-[52px] w-[260px] animate-pulse rounded-[6px] bg-raised motion-reduce:animate-none" />
        <div className="space-y-2">
          <div className="h-3 w-28 animate-pulse rounded bg-raised motion-reduce:animate-none" />
          <div className="h-4 w-44 animate-pulse rounded bg-raised motion-reduce:animate-none" />
          <p className="sr-only">Working out the score for each day of the month…</p>
        </div>
      </div>
    );
  if (state.error) return <p className={cn(box, "text-sm text-muted-foreground")}>{state.error}</p>;

  const pts = state.trend!.points;
  const sum = trendSummary(pts);
  if (!sum)
    return (
      <p className={cn(box, "text-sm text-muted-foreground")} data-testid="trend">
        The month is over, so its score no longer moves day by day.
      </p>
    );
  const p = sparkPaths(pts, SW, SH);
  const down = sum.deltaPts < 0;
  const delta = `${down ? "−" : sum.deltaPts > 0 ? "+" : "±"}${Math.abs(sum.deltaPts).toFixed(1)} pts`;
  const since = dayShort(sum.first.date);
  const h = hover !== null ? pts[hover] : null;
  const label = `Score since ${since}: from ${pct(sum.first.score)} ${down ? "down" : "up"} to ${pct(sum.last.score)}; the likely range ${sum.rangeWord}${sum.rangeWord === "held" ? ` at ${sum.rangeTo}` : ` from ${sum.rangeFrom} to ${sum.rangeTo}`}`;

  return (
    <div className={box} data-testid="trend" data-first={sum.first.score} data-last={sum.last.score} data-points={pts.length}>
      <svg
        width={SW}
        height={SH}
        viewBox={`0 0 ${SW} ${SH}`}
        role="img"
        aria-label={label}
        className="shrink-0 overflow-visible"
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const i = pts.length === 1 ? 0 : Math.round(((e.clientX - r.left) / r.width) * (pts.length - 1));
          setHover(Math.min(pts.length - 1, Math.max(0, i)));
        }}
        onMouseLeave={() => setHover(null)}
      >
        <path d={p.band} fill="var(--seg-expected)" style={{ fillOpacity: "var(--band-opacity)" }} data-testid="trend-band" />
        <path d={p.line} fill="none" stroke="var(--foreground)" strokeWidth={1.8} strokeLinejoin="round" />
        {hover !== null && pts.length > 1 && (
          <line x1={2 + (hover / (pts.length - 1)) * (SW - 4)} x2={2 + (hover / (pts.length - 1)) * (SW - 4)} y1={0} y2={SH} stroke="var(--leader)" strokeWidth={1} />
        )}
        <circle cx={p.lastX} cy={p.lastY} r={3.5} fill="var(--seg-built)" />
      </svg>
      <div aria-hidden>
        <div className="mono-label text-faint">{h ? dayWithWeekday(h.date) : `Score since ${since}`}</div>
        {h ? (
          <>
            <div className="mt-0.5 text-[15px]">{pct(h.score)} on time</div>
            <div className="text-sm text-faint">
              likely {pctRound(h.low).replace("%", "")} to {pctRound(h.high)}
            </div>
          </>
        ) : (
          <>
            <div className="mt-0.5 text-[15px]">
              <FromTo from={pct(sum.first.score)} to={pct(sum.last.score)} />{" "}
              <span className={cn("ml-1", down ? "text-urgent" : sum.deltaPts > 0 ? "text-good" : "text-muted-foreground")}>{delta}</span>
            </div>
            <div className="text-sm text-faint">
              range {sum.rangeWord}: <FromTo from={sum.rangeFrom} to={sum.rangeTo} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
