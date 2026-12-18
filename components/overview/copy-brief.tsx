"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

/** Older browsers and non-secure pages have no clipboard API: copy through a selected textarea. */
function copyByCommand(text: string): boolean {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

/**
 * "Copy today's brief" (UI v3, D-070): three plain lines for the morning call. Says "Brief
 * copied" for 2 s. If the browser will not copy at all, it shows the text, selected, so
 * Ctrl C still works; focus stays on the button either way (D-042).
 */
export function CopyBrief({ text }: { text: string }) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  useEffect(() => {
    if (state === "manual") area.current?.select();
  }, [state]);

  const copy = async () => {
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) ok = copyByCommand(text);
    if (!ok) return setState("manual");
    setState("copied");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2000);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={copy}
        data-testid="copy-brief"
        className="flex h-9 items-center gap-2 rounded-[8px] border border-input px-3.5 text-sm text-foreground transition-colors hover:bg-raised"
      >
        {state === "copied" ? <Check aria-hidden className="size-[15px]" /> : <Copy aria-hidden className="size-[15px]" />}
        {state === "copied" ? "Brief copied" : "Copy today's brief"}
      </button>
      <span className="sr-only" aria-live="polite">
        {state === "copied" ? "Brief copied" : ""}
      </span>
      {state === "manual" && (
        <div className="absolute left-0 top-11 z-20 w-[min(560px,80vw)] rounded-[12px] border border-input bg-strip p-3">
          <label htmlFor="brief-text" className="text-sm text-muted-foreground">
            This browser blocked copying. Press Ctrl C to copy the brief:
          </label>
          <textarea id="brief-text" ref={area} readOnly value={text} rows={4} className="mt-2 w-full resize-none rounded-[8px] border border-input bg-background p-2 text-sm" />
          <button type="button" onClick={() => setState("idle")} className="mt-2 rounded-[7px] border border-input px-2.5 py-1 text-sm">
            Done
          </button>
        </div>
      )}
    </div>
  );
}
