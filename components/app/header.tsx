"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import {
  BookOpen,
  CalendarDays,
  ChevronsLeft,
  ChevronsRight,
  DatabaseZap,
  FlaskConical,
  Gauge,
  Inbox,
  ListOrdered,
  LoaderCircle,
  Check,
  Presentation,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AS_OF_MAX, AS_OF_MIN, MONTHS, href, viewOf, type View } from "@/lib/ui/params";
import { dayWithWeekday } from "@/lib/ui/format";
import { useSidebarCollapsed, useTheme } from "./theme";

const NAV: { path: string; label: string; icon: LucideIcon }[] = [
  { path: "/", label: "Overview", icon: Gauge },
  { path: "/actions", label: "Action plan", icon: ListOrdered },
  { path: "/what-if", label: "What-if", icon: FlaskConical },
  { path: "/inbox", label: "Problems inbox", icon: Inbox },
  { path: "/how-it-works", label: "How the score works", icon: BookOpen },
  { path: "/data-quality", label: "Data quality", icon: DatabaseZap },
];

const isActive = (pathname: string, path: string) => (path === "/" ? pathname === "/" : pathname.startsWith(path));

/* Collapsed (by the button, or always below md): icons only, labels stay for screen readers. */
const COLLAPSED = "max-md:w-[72px] [html[data-sidebar=collapsed]_&]:w-[72px]";
const HIDE_COLLAPSED = "max-md:sr-only [html[data-sidebar=collapsed]_&]:sr-only";

/**
 * The left rail: the six screens as icon + label. The current one has a floor-tape bar,
 * bold text and aria-current, so the state is never colour alone.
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
    <aside
      className={cn(
        "z-30 w-[232px] shrink-0 self-stretch border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 motion-reduce:transition-none",
        COLLAPSED,
      )}
    >
      {/* The rail's colour runs the full page height; its contents stay in view while the page scrolls. */}
      <div className="sticky top-0 flex h-screen flex-col">
      <Link href={view ? href("/", view) : "/"} className="flex h-16 items-center gap-3 border-b border-sidebar-border px-5 text-lg font-semibold tracking-tight">
        <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-[8px] bg-now text-on-now">
          <Gauge className="size-5" strokeWidth={2.25} />
        </span>
        <span className={cn("whitespace-nowrap", HIDE_COLLAPSED)}>Plan readiness</span>
      </Link>
      <nav aria-label="Screens" className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-1">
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
                    "group relative flex h-11 items-center gap-3 rounded-[8px] px-3 text-base text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground",
                    active && "bg-sidebar-accent font-semibold text-foreground",
                  )}
                >
                  <span aria-hidden className={cn("absolute inset-y-2 -left-3 w-1 rounded-r-full", active ? "bg-now" : "bg-transparent")} />
                  <Icon aria-hidden className={cn("size-5 shrink-0", active ? "text-now presentation:text-foreground" : "")} />
                  <span className={cn("truncate", HIDE_COLLAPSED)}>{n.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="border-t border-sidebar-border p-3 max-md:hidden">
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          aria-expanded={!collapsed}
          className="flex h-10 w-full items-center gap-3 rounded-[8px] px-3 text-base text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
        >
          {collapsed ? <ChevronsRight aria-hidden className="size-5 shrink-0" /> : <ChevronsLeft aria-hidden className="size-5 shrink-0" />}
          <span className={HIDE_COLLAPSED}>{collapsed ? "Expand menu" : "Collapse menu"}</span>
          {collapsed && <span className="sr-only">Expand menu</span>}
        </button>
      </div>
      </div>
    </aside>
  );
}

/** The top bar: which screen, which month, the date the score is worked out for, and the theme. */
export function AppTopBar() {
  const pathname = usePathname();
  const sp = useSearchParams();
  const router = useRouter();
  const view = viewOf(sp);
  const [pending, start] = useTransition();
  const screen = NAV.find((n) => isActive(pathname, n.path));

  const go = (next: { month?: string; asOf?: string }) => start(() => router.push(href(pathname, { ...view, ...next })));

  return (
    <header className="sticky top-0 z-20 border-b border-border bg-rail/95 backdrop-blur-sm presentation:bg-rail">
      <div className="mx-auto flex min-h-16 max-w-[1440px] flex-wrap items-center gap-x-4 gap-y-2 px-6 py-2.5 lg:px-8">
        <p className="text-lg font-semibold tracking-tight">{screen?.label ?? "Plan readiness"}</p>
        {pathname.startsWith("/inbox") ? (
          // The inbox is the company's own export: it has no month or as-of date to pick.
          <p className="ml-auto text-base text-muted-foreground">Company export, as of {dayWithWeekday(AS_OF_MAX)}</p>
        ) : (
          <div className="ml-auto flex flex-wrap items-center gap-3">
            <div role="group" aria-label="Month" className="flex rounded-[8px] border border-input bg-background p-0.5">
              {MONTHS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={view.month === m.id}
                  onClick={() => go({ month: m.id })}
                  className={cn(
                    "rounded-[6px] px-3 py-1.5 text-base text-muted-foreground transition-colors hover:text-foreground",
                    view.month === m.id && "bg-primary font-semibold text-primary-foreground hover:text-primary-foreground",
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-base">
              <CalendarDays aria-hidden className="size-5 text-muted-foreground" />
              <span className="text-muted-foreground">As of</span>
              <input
                type="date"
                value={view.asOf}
                min={AS_OF_MIN}
                max={AS_OF_MAX}
                onChange={(e) => e.target.value && go({ asOf: e.target.value })}
                className="tabular rounded-[6px] border border-input bg-background px-2 py-1.5 text-base"
                aria-describedby="asof-help"
              />
              <span id="asof-help" className="sr-only">
                The score uses only what was known at the start of this day. Latest data: {dayWithWeekday(AS_OF_MAX)}.
              </span>
            </label>
            {view.asOf !== AS_OF_MAX && (
              <button type="button" onClick={() => go({ asOf: AS_OF_MAX })} className="rounded-[6px] px-2 py-1.5 text-base text-info underline-offset-4 hover:underline">
                Back to today
              </button>
            )}
            <span aria-live="polite" className="flex w-5 items-center">
              {pending && <LoaderCircle className="size-5 animate-spin text-muted-foreground" aria-label="Working out the score" />}
            </span>
          </div>
        )}
        <ThemeToggle />
      </div>
    </header>
  );
}

/** One click between the dark control room and the light Presentation theme (projectors, calls). */
function ThemeToggle() {
  const [theme, setTheme] = useTheme();
  const light = theme === "presentation";
  return (
    <button
      type="button"
      aria-pressed={light}
      onClick={() => setTheme(light ? "dark" : "presentation")}
      className={cn(
        "inline-flex h-10 items-center gap-2 rounded-[8px] border px-3 text-base transition-colors",
        light ? "border-primary bg-primary font-semibold text-primary-foreground" : "border-input bg-background hover:bg-raised",
      )}
    >
      {light ? <Check aria-hidden className="size-5" /> : <Presentation aria-hidden className="size-5" />}
      <span className="max-xl:sr-only">Presentation</span>
      <span className="sr-only">theme (light, for projectors)</span>
    </button>
  );
}

/** Same bar while the URL is not known yet (static shell). */
export function AppTopBarFallback() {
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-rail">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center px-6 text-lg font-semibold lg:px-8">Plan readiness</div>
    </header>
  );
}
