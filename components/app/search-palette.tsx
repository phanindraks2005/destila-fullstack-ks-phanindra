"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Dialog as D } from "@base-ui/react/dialog";
import { ArrowDown, ArrowUp, CornerDownLeft, LoaderCircle, Search } from "lucide-react";
import { ApiError, api } from "@/lib/ui/api";
import { entryHref, type SearchEntry, type SearchGroup } from "@/lib/ui/search";
import type { View } from "@/lib/ui/params";
import { cn } from "@/lib/utils";

const TONE = { good: "text-good", urgent: "text-urgent", muted: "text-faint" } as const;

/**
 * The Ctrl K search palette (UI v3 part 2, D-073; docs/design-v3/Search.dc.html). A modal
 * dialog (focus stays inside it, Esc closes it and focus goes back to the search box) holding
 * the combobox pattern: the text box owns the focus, arrow keys move the active option
 * (aria-activedescendant), Enter opens it. Results come from GET /api/search for the screen's
 * month and as-of date.
 */
export function SearchPalette({ open, onOpenChange, view }: { open: boolean; onOpenChange: (o: boolean) => void; view: View }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const uid = useId();
  const [q, setQ] = useState("");
  const [res, setRes] = useState<{ q: string; groups: SearchGroup[]; error?: string } | null>(null);
  const [active, setActive] = useState(0);

  // Ask the server once typing pauses; a newer query cancels the older one.
  const query = q.trim();
  useEffect(() => {
    if (!open || !query) return;
    const ac = new AbortController();
    const t = setTimeout(() => {
      api
        .search(query, view.month, view.asOf, ac.signal)
        .then((r) => {
          setRes({ q: query, groups: r.groups });
          setActive(0);
        })
        .catch((e: unknown) => {
          if ((e as Error).name === "AbortError") return;
          setRes({ q: query, groups: [], error: e instanceof ApiError ? e.message : "Search did not answer. Try again." });
        });
    }, 120);
    return () => {
      clearTimeout(t);
      ac.abort();
    };
  }, [query, open, view.month, view.asOf]);

  const fresh = res && res.q === query ? res : null;
  const groups = useMemo(() => (query ? (fresh?.groups ?? res?.groups ?? []) : []), [query, fresh, res]);
  const flat = useMemo(() => groups.flatMap((g) => g.items.map((it) => ({ g, it }))), [groups]);
  const at = Math.min(active, Math.max(0, flat.length - 1));
  const optId = (i: number) => `${uid}-opt-${i}`;
  const loading = !!query && !fresh;

  // Keep the active option in view.
  useEffect(() => {
    list.current?.querySelector(`#${CSS.escape(optId(at))}`)?.scrollIntoView({ block: "nearest" });
  });

  const go = (e: SearchEntry) => {
    onOpenChange(false);
    router.push(entryHref(e, view));
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (!flat.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((at + 1) % flat.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((at - 1 + flat.length) % flat.length);
    } else if (e.key === "Home" && e.ctrlKey) {
      e.preventDefault();
      setActive(0);
    } else if (e.key === "End" && e.ctrlKey) {
      e.preventDefault();
      setActive(flat.length - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(flat[at].it);
    }
  };

  let i = -1;
  const count = flat.length;
  return (
    <D.Root
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) {
          setQ("");
          setRes(null);
          setActive(0);
        }
      }}
    >
      <D.Portal>
        <D.Backdrop className="fixed inset-0 z-50 bg-[var(--scrim)]" />
        <D.Popup
          initialFocus={input}
          aria-label="Search"
          data-testid="search-palette"
          className="fixed left-1/2 top-[110px] z-50 w-[680px] max-w-[calc(100vw-2rem)] -translate-x-1/2 overflow-hidden rounded-[14px] border border-input bg-raised text-foreground outline-none"
        >
          <div className="flex items-center gap-3 border-b border-border px-[18px] py-4">
            <Search aria-hidden className="size-[18px] shrink-0 text-muted-foreground" />
            <label htmlFor={`${uid}-q`} className="sr-only">
              Search suppliers, purchase orders, orders, parts and customers
            </label>
            <input
              ref={input}
              id={`${uid}-q`}
              role="combobox"
              aria-expanded={count > 0}
              aria-controls={`${uid}-list`}
              aria-activedescendant={count ? optId(at) : undefined}
              aria-autocomplete="list"
              autoComplete="off"
              spellCheck={false}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={onKey}
              placeholder="Supplier, PO, order, part or customer"
              className="min-w-0 flex-1 bg-transparent text-lg text-foreground outline-none placeholder:text-faint"
              data-testid="search-input"
            />
            {loading && <LoaderCircle aria-hidden className="size-4 shrink-0 animate-spin text-faint motion-reduce:animate-none" />}
            <kbd className="mono-label-sm shrink-0 rounded-[5px] border border-input px-1.5 py-0.5 text-faint">Esc</kbd>
          </div>

          <div ref={list} id={`${uid}-list`} role="listbox" aria-label="Results" className="max-h-[min(460px,calc(100vh-260px))] overflow-y-auto p-2">
            {groups.map((g) => (
              <div key={g.id} role="group" aria-labelledby={`${uid}-h-${g.id}`}>
                <div id={`${uid}-h-${g.id}`} className="mono-label-sm px-2.5 pb-1.5 pt-2.5 text-faint" role="presentation">
                  {g.heading}
                </div>
                {g.items.map((it) => {
                  i++;
                  const n = i;
                  return (
                    <div
                      key={`${it.kind}|${it.key}`}
                      id={optId(n)}
                      role="option"
                      aria-selected={n === at}
                      data-kind={it.kind}
                      onMouseMove={() => n !== at && setActive(n)}
                      onClick={() => go(it)}
                      className={cn("flex cursor-pointer items-center gap-3 rounded-[8px] p-2.5", n === at && "bg-tile-hover")}
                    >
                      <span className={cn("w-[190px] shrink-0 truncate text-sm", it.kind === "po" || it.kind === "order" ? "font-mono" : "font-semibold")}>{it.key}</span>{" "}
                      <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{it.text}</span>{" "}
                      <span className={cn("shrink-0 text-[13px]", TONE[it.tone])}>{it.fact}</span>
                    </div>
                  );
                })}
              </div>
            ))}
            {!query && <p className="px-2.5 py-3 text-sm text-faint">Type a supplier, a PO or order number, a part or a customer. Results use what was known on the date at the top.</p>}
            {query && fresh && !count && !fresh.error && <p className="px-2.5 py-3 text-sm text-muted-foreground">Nothing found for &ldquo;{query}&rdquo;.</p>}
            {fresh?.error && <p className="px-2.5 py-3 text-sm text-urgent">{fresh.error}</p>}
          </div>
          <p className="sr-only" role="status" aria-live="polite">
            {query && fresh ? (count ? `${count} results` : "No results") : ""}
          </p>

          <div className="mono-label-sm flex gap-[18px] border-t border-border px-[18px] py-2.5 text-faint" aria-hidden>
            <span className="inline-flex items-center gap-1">
              <ArrowUp className="size-3" />
              <ArrowDown className="size-3" /> move
            </span>
            <span className="inline-flex items-center gap-1">
              <CornerDownLeft className="size-3" /> Enter open
            </span>
            <span>Esc close</span>
          </div>
        </D.Popup>
      </D.Portal>
    </D.Root>
  );
}
