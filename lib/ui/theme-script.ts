/** Storage keys for the theme and the sidebar, and the script that applies them before first paint. */
export const THEME_KEY = "pr-theme";
export const SIDEBAR_KEY = "pr-sidebar";

/** Runs in <head> before React: no flash of the wrong theme. Storage may be blocked, hence try/catch. */
/** The browser bar colour per theme: the page canvas. */
export const THEME_COLOR = { dark: "#0d131a", presentation: "#f7f8f6" } as const;

export const THEME_SCRIPT = `try{var d=document.documentElement,t=localStorage.getItem("${THEME_KEY}"),s=localStorage.getItem("${SIDEBAR_KEY}");if(t==="presentation"){d.dataset.theme="presentation";var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content","${THEME_COLOR.presentation}")}if(s==="collapsed")d.dataset.sidebar="collapsed"}catch(e){}`;
