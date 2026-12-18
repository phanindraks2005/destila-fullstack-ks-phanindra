import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import { Suspense } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSidebar, AppSidebarFallback, AppTopBar, AppTopBarFallback } from "@/components/app/header";
import { THEME_COLOR, THEME_SCRIPT } from "@/lib/ui/theme-script";
import "./globals.css";

// Barlow: drawn from road signs, read from a distance (a projector). Condensed for the numbers read across a room.
const barlow = Barlow({ variable: "--font-barlow", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const barlowCondensed = Barlow_Condensed({ variable: "--font-barlow-condensed", subsets: ["latin"], weight: ["600", "700"] });

export const metadata: Metadata = {
  title: { default: "Plan readiness", template: "%s · Plan readiness" },
  description: "How much of this month's production plan will be built on time, and what to chase first.",
};

// Dark is the default; the theme script and the toggle switch it to the presentation canvas.
export const viewport: Viewport = { themeColor: THEME_COLOR.dark };

/**
 * The app frame (UI v2): a left rail with the screens, a sticky top bar with the month, the
 * as-of date and the theme, and the screen's cards. Dark is the default; the theme script
 * applies a saved "Presentation" choice before the first paint.
 */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${barlow.variable} ${barlowCondensed.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2">
          Skip to content
        </a>
        <TooltipProvider>
          <div className="flex min-h-screen">
            <Suspense fallback={<AppSidebarFallback />}>
              <AppSidebar />
            </Suspense>
            <div className="flex min-w-0 flex-1 flex-col">
              <Suspense fallback={<AppTopBarFallback />}>
                <AppTopBar />
              </Suspense>
              <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 px-6 pb-16 pt-6 lg:px-8">
                {children}
              </main>
            </div>
          </div>
        </TooltipProvider>
      </body>
    </html>
  );
}
