"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import {
  BookOpen,
  CalendarDays,
  Database,
  Factory,
  FlaskConical,
  Gauge,
  Inbox,
  ListChecks,
  LoaderCircle,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { AS_OF_MAX, AS_OF_MIN, MONTHS, href, viewOf, type View } from "@/lib/ui/params";
import { dayWithWeekday, monthName } from "@/lib/ui/format";
import { SearchPalette } from "./search-palette";
import { useSidebarCollapsed, useTheme } from "./theme";

/** The screens, in the order of the morning review (UI v3, D-066). */
const NAV: { path: string; label: string; icon: LucideIcon }[] = [
  { path: "/", label: "Today", icon: Gauge },
  { path: "/actions", label: "Action plan", icon: ListChecks },
  { path: "/what-if", label: "What-if", icon: FlaskConical },
  { path: "/inbox", label: "Problems inbox", icon: Inbox },
  { path: "/suppliers", label: "Suppliers", icon: Factory },
  { path: "/how-it-works", label: "How it works", icon: BookOpen },
  { path: "/data-quality", label: "Data quality", icon: Database },
];

const isActive = (pathname: string, path: string) => (path === "/" ? pathname === "/" : pathname.startsWith(path));

/* Collapsed (by the button, or always below md): icons only, labels stay for screen readers. */
const COLLAPSED = "max-md:w-16 [html[data-sidebar=collapsed]_&]:w-16";
const HIDE_COLLAPSED = "max-md:sr-only [html[data-sidebar=collapsed]_&]:sr-only";

/** The wordmark's ring: a small two-tone ring, the readiness ring in miniature. */
function RingMark() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden className="shrink-0">
      <circle cx="11" cy="11" r="8" fill="none" stroke="var(--logo-track)" strokeWidth="3.5" />
      <path d="M11 3 A8 8 0 0 1 18.6 13.5" fill="none" stroke="var(--seg-built)" strokeWidth="3.5" />
    </svg>
  );
}

/**
 * The left rail (216 px): the ring wordmark and the screens as lucide icon + word. The current
 * screen has a raised surface, weight 600 and aria-current, so the state is never colour alone.
 */
export function AppSidebar() {
  const pathname = usePathname();
  const sp = useSearchParams();
  return <SidebarFrame pathname={pathname} view={viewOf(sp)} />;
}

/** Same rail while the URL is not known yet (static shell). */
export function AppSidebarFallback() {
  return <SidebarFrame pathname="" view={null} />;
}

function SidebarFrame({ pathname, view }: { pathname: string; view: View | null }) {
  const [collapsed, setCollapsed] = useSidebarCollapsed();
  return (
    <aside className={cn("z-30 w-[216px] shrink-0 self-stretch border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 motion-reduce:transition-none", COLLAPSED)}>
      {/* The rail runs the full page height; its contents stay in view while the page scrolls. */}
      <div className="sticky top-0 flex h-screen flex-col px-3.5 pb-4 pt-[26px]">
        <Link href={view ? href("/", view) : "/"} className="flex items-center gap-[9px] rounded-[8px] px-2.5 pb-[26px]" aria-label="destila, today's plan">
          <RingMark />
          <span className={cn("text-[19px] font-extrabold tracking-[-0.01em] [font-stretch:88%]", HIDE_COLLAPSED)}>destila</span>
        </Link>
        <nav aria-label="Screens" className="flex-1 overflow-y-auto">
          <ul className="flex flex-col gap-0.5">
            {NAV.map((n) => {
              const active = isActive(pathname, n.path);
              const Icon = n.icon;
              return (
                <li key={n.path}>
                  <Link
                    href={view ? href(n.path, view) : n.path}
                    aria-current={active ? "page" : undefined}
                    title={n.label}
                    className={cn(
                      "flex items-center gap-[11px] rounded-[8px] px-3 py-2.5 text-[15px] text-muted-foreground transition-colors hover:text-foreground",
                      active && "bg-nav-active font-semibold text-foreground",
                    )}
                  >
                    <Icon aria-hidden className="size-[17px] shrink-0" strokeWidth={2} />
                    <span className={cn("truncate", HIDE_COLLAPSED)}>{n.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Expand menu" : "Collapse menu"}
          className="flex items-center gap-[11px] rounded-[8px] px-3 py-2.5 text-[15px] text-faint transition-colors hover:text-foreground max-md:hidden"
        >
          {collapsed ? <PanelLeftOpen aria-hidden className="size-[17px] shrink-0" /> : <PanelLeftClose aria-hidden className="size-[17px] shrink-0" />}
          <span className={HIDE_COLLAPSED}>{collapsed ? "Expand menu" : "Collapse menu"}</span>
        </button>
      </div>
    </aside>
  );
}

/** What the top bar names after the date: the month's plan, or the screen when it has no month. */
function contextOf(pathname: string, view: View): string {
  if (pathname.startsWith("/inbox")) return "Problems inbox, company export";
  if (pathname.startsWith("/suppliers")) return "Suppliers";
  const m = MONTHS.find((x) => x.id === view.month);
  return `${monthName(view.month)} plan, ${m?.plan ?? "final"}`;
}

/**
 * The top bar: the as-of date and the month's plan in mono, then search, the month switch,
 * the as-of date and the theme. It sits on the page (no band), like the approved design.
 */
export function AppTopBar() {
  const pathname = usePathname();
  const sp = useSearchParams();
  const router = useRouter();
  const view = viewOf(sp);
  const [pending, start] = useTransition();
  // The inbox is today's export (no month, no as-of date); Suppliers has a date but no month.
  const inbox = pathname.startsWith("/inbox");
  const noMonth = inbox || pathname.startsWith("/suppliers");
  const go = (next: { month?: string; asOf?: string }) => start(() => router.push(href(pathname, { ...view, ...next })));
  const date = inbox ? AS_OF_MAX : view.asOf;

  return (
    <header className="flex min-h-[38px] flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="mono-label flex items-center gap-1 whitespace-nowrap text-muted-foreground" data-testid="topbar-context">
        {inbox ? (
          <span>
            {dayWithWeekday(date)} {date.slice(0, 4)}
          </span>
        ) : (
          <AsOfPicker view={view} onPick={(asOf) => go({ asOf })} />
        )}
        <span aria-hidden className="text-slash">
          /
        </span>
        <span className="sr-only">,</span> <span className="text-foreground">{contextOf(pathname, view)}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <SearchBox view={view} />
        {noMonth && view.asOf !== AS_OF_MAX && !inbox && (
          <button type="button" onClick={() => go({ asOf: AS_OF_MAX })} className="h-[38px] rounded-[8px] px-2 text-sm text-foreground underline underline-offset-4">
            Back to today
          </button>
        )}
        {!noMonth && (
          <>
            <div role="group" aria-label="Month" className="flex gap-0.5 rounded-[8px] border border-input p-[3px] text-sm">
              {MONTHS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={view.month === m.id}
                  onClick={() => go({ month: m.id })}
                  className={cn(
                    "rounded-[6px] px-3 py-1.5 text-faint transition-colors hover:text-foreground",
                    view.month === m.id && "bg-primary font-bold text-primary-foreground hover:text-primary-foreground",
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {view.asOf !== AS_OF_MAX && (
              <button type="button" onClick={() => go({ asOf: AS_OF_MAX })} className="h-[38px] rounded-[8px] px-2 text-sm text-foreground underline underline-offset-4">
                Back to today
              </button>
            )}
          </>
        )}
        <span aria-live="polite" className="flex w-4 items-center">
          {pending && <LoaderCircle className="size-4 animate-spin text-faint" aria-label="Working out the score" />}
        </span>
        <ThemeToggle />
      </div>
    </header>
  );
}

/**
 * The as-of date is the date in the top bar itself (the approved design has one row): it opens a
 * small popover with the date field and "Back to today". The score uses only what was known then.
 */
function AsOfPicker({ view, onPick }: { view: View; onPick: (asOf: string) => void }) {
  const text = `${dayWithWeekday(view.asOf)} ${view.asOf.slice(0, 4)}`;
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`${text}. Change the as-of date`}
        data-testid="as-of"
        className="-ml-1.5 flex h-[30px] items-center gap-1.5 rounded-[6px] px-1.5 uppercase hover:bg-raised hover:text-foreground"
      >
        {text}
        <CalendarDays aria-hidden className="size-3.5" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto rounded-[12px] border border-input bg-strip p-3 ring-0">
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="mono-label-sm text-faint">As of</span>
          <input
            type="date"
            value={view.asOf}
            min={AS_OF_MIN}
            max={AS_OF_MAX}
            onChange={(e) => e.target.value && onPick(e.target.value)}
            className="h-9 rounded-[8px] border border-input bg-background px-2 text-sm text-foreground"
            aria-describedby="asof-help"
          />
        </label>
        <p id="asof-help" className="max-w-60 text-sm text-faint">
          The score uses only what was known at the start of this day. Latest data: {dayWithWeekday(AS_OF_MAX)}.
        </p>
      </PopoverContent>
    </Popover>
  );
}

/**
 * The search box: opens the Ctrl K palette (UI v3 part 2, D-073), by click or with Ctrl K /
 * Cmd K anywhere. Its name is its visible text; the shortcut is announced too.
 */
function SearchBox({ view }: { view: View }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K"
        data-testid="search-open"
        className="flex h-[38px] w-[220px] items-center gap-2.5 rounded-[8px] border border-input px-3 text-left text-sm text-faint transition-colors hover:border-hairline-strong hover:text-foreground min-[1360px]:w-[310px]"
      >
        <Search aria-hidden className="size-4 shrink-0" />
        {/* Narrow top bars say "Search"; the full hint needs the wider box (never cut off). */}
        <span className="min-[1360px]:hidden">Search</span>
        <span className="hidden min-[1360px]:inline">Search POs, orders, suppliers</span>{" "}
        <kbd className="mono-label-sm ml-auto shrink-0 whitespace-nowrap rounded-[5px] border border-input px-1.5 py-0.5 font-normal">Ctrl K</kbd>
      </button>
      <SearchPalette open={open} onOpenChange={setOpen} view={view} />
    </>
  );
}

/** Icon-only theme switch: a sun in dark (go light), a moon in light (go dark). Named and with a tooltip. */
function ThemeToggle() {
  const [theme, setTheme] = useTheme();
  const light = theme === "presentation";
  const label = light ? "Switch to dark theme" : "Switch to light theme";
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            onClick={() => setTheme(light ? "dark" : "presentation")}
            aria-label={label}
            data-testid="theme-toggle"
            data-theme-now={theme}
            className="grid size-[38px] place-items-center rounded-[8px] border border-input text-muted-foreground transition-colors hover:text-foreground"
          />
        }
      >
        {light ? <Moon aria-hidden className="size-[17px]" /> : <Sun aria-hidden className="size-[17px]" />}
      </TooltipTrigger>
      <TooltipContent>{light ? "Dark theme" : "Light theme, for projectors and calls"}</TooltipContent>
    </Tooltip>
  );
}

/** Same bar while the URL is not known yet (static shell). */
export function AppTopBarFallback() {
  return <header className="min-h-[38px]" aria-hidden />;
}
