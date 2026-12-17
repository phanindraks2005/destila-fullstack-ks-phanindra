/**
 * Server-only: the Value Chain Inbox rows, read once per server process and linked to the
 * plan lines of our own score (same order, product and build date).
 */
import "server-only";
import { asc } from "drizzle-orm";
import { valueChainInbox } from "../db/schema";
import { toInboxRows, type InboxRow } from "../inbox/model";
import { getDb, loadEngineData } from "./engine-cache";

let inbox: Promise<InboxRow[]> | null = null;

export function getInbox(): Promise<InboxRow[]> {
  inbox ??= (async () => {
    const [db, data] = await Promise.all([getDb(), loadEngineData()]);
    const raw = await db.select().from(valueChainInbox).orderBy(asc(valueChainInbox.sourceLine));
    return toInboxRows(raw, new Map(data.products.map((p) => [p.productCode, p.name])), data.productionPlan);
  })();
  inbox.catch(() => (inbox = null));
  return inbox;
}
