"use client";

import { useSyncExternalStore } from "react";
import { SIDEBAR_KEY, THEME_COLOR, THEME_KEY } from "@/lib/ui/theme-script";

/**
 * Theme and sidebar state live on <html> (data-theme, data-sidebar) so the first paint is
 * already right: a tiny script in the layout's <head> sets them from storage before React
 * runs (THEME_SCRIPT). Storage can be blocked (private mode, policies), so every access is
 * in try/catch and the app still works, it just forgets.
 */
export type Theme = "dark" | "presentation";

function subscribe(cb: () => void) {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-sidebar"] });
  return () => mo.disconnect();
}

function save(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the choice holds for this page only.
  }
}

export function useTheme(): [Theme, (t: Theme) => void] {
  const theme = useSyncExternalStore(
    subscribe,
    () => (document.documentElement.dataset.theme === "presentation" ? "presentation" : "dark"),
    () => "dark" as Theme,
  );
  const set = (t: Theme) => {
    if (t === "presentation") document.documentElement.dataset.theme = "presentation";
    else delete document.documentElement.dataset.theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[t]);
    save(THEME_KEY, t === "presentation" ? "presentation" : null);
  };
  return [theme, set];
}

export function useSidebarCollapsed(): [boolean, (c: boolean) => void] {
  const collapsed = useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.sidebar === "collapsed",
    () => false,
  );
  const set = (c: boolean) => {
    if (c) document.documentElement.dataset.sidebar = "collapsed";
    else delete document.documentElement.dataset.sidebar;
    save(SIDEBAR_KEY, c ? "collapsed" : null);
  };
  return [collapsed, set];
}
