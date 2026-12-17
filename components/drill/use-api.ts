"use client";

import { useEffect, useState } from "react";

export type ApiState<T> = { status: "loading" } | { status: "error"; message: string } | { status: "ok"; data: T };

/** Load once per key; cancels the old request when the key changes. */
export function useApi<T>(key: string | null, load: (signal: AbortSignal) => Promise<T>): ApiState<T> {
  const [state, setState] = useState<{ key: string | null; s: ApiState<T> }>({ key: null, s: { status: "loading" } });
  useEffect(() => {
    if (!key) return;
    const ctl = new AbortController();
    load(ctl.signal).then(
      (data) => setState({ key, s: { status: "ok", data } }),
      (err: Error) => {
        if (err.name !== "AbortError") setState({ key, s: { status: "error", message: err.message } });
      },
    );
    return () => ctl.abort();
    // `load` is recreated each render; the key says when to reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state.key === key ? state.s : { status: "loading" };
}
