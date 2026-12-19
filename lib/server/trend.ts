/**
 * Server-only: the score trend (UI v3, D-067). The engine runs once per as-of date with the
 * default parameters, exactly as the page does, so the last point is today's score and the
 * first is the score the month had on its 1st.
 *
 * Cost: one score per day (about 2-3 s each, warm data). So:
 *  - each (month, day) point is cached for the life of the process: a point never changes,
 *    and the trend for the 15th reuses the 14 points of the trend for the 14th;
 *  - the as-of day itself comes from the shared prepared-score cache (no second run);
 *  - the other days are scored outside that LRU (they would push out the pages' scores) and
 *    one at a time, yielding to the event loop between days so pages keep answering;
 *  - the default view's trend is pre-warmed at server start (instrumentation.ts).
 */
import "server-only";
import { prepare, scoreOf } from "../engine";
import type { ScoreResult } from "../engine/types";
import { trendDays, type Trend, type TrendPoint } from "../ui/trend";
import { getPrepared, loadEngineData } from "./engine-cache";
import { processStore } from "./store";

// Shared with the pre-warm in instrumentation.ts (a separate bundle): see store.ts.
const points = processStore("trendPoints", () => new Map<string, Promise<TrendPoint>>());
const trends = processStore("trends", () => new Map<string, Promise<Trend>>());

const pointOf = (date: string, r: ScoreResult): TrendPoint => ({ date, score: r.tree.score, low: r.tree.scoreRange.p10, high: r.tree.scoreRange.p90 });
const yieldToServer = () => new Promise<void>((resolve) => setImmediate(resolve));

function getPoint(month: string, date: string, asOf: string): Promise<TrendPoint> {
  const key = `${month}|${date}`;
  let p = points.get(key);
  if (!p) {
    p =
      date === asOf
        ? getPrepared(date, month).then((prep) => pointOf(date, scoreOf(prep)))
        : loadEngineData().then(async (data) => {
            await yieldToServer();
            return pointOf(date, scoreOf(prepare(data, date, month)));
          });
    p.catch(() => points.delete(key));
    points.set(key, p);
  }
  return p;
}

export function getTrend(month: string, asOf: string): Promise<Trend> {
  const key = `${month}|${asOf}`;
  let t = trends.get(key);
  if (!t) {
    t = (async () => {
      const out: TrendPoint[] = [];
      // One day at a time, so a cold trend never holds the CPU for more than one score.
      for (const d of trendDays(month, asOf)) out.push(await getPoint(month, d, asOf));
      return { month, asOf, points: out };
    })();
    t.catch(() => trends.delete(key));
    trends.set(key, t);
  }
  return t;
}
