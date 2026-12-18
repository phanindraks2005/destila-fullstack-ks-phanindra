import type { Metadata, Viewport } from "next";
import { Archivo, JetBrains_Mono } from "next/font/google";
import { Suspense } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSidebar, AppSidebarFallback, AppTopBar, AppTopBarFallback } from "@/components/app/header";
import { THEME_COLOR, THEME_SCRIPT } from "@/lib/ui/theme-script";
import "./globals.css";

// UI v3 (D-064): Archivo, variable on weight and width, for text and headlines; the big numbers use
// weight 800 narrowed to 78-84% on the width axis. JetBrains Mono for labels, dates and IDs.
const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"], display: "swap" });
const mono = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"], weight: ["400", "500"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "Plan readiness", template: "%s · Plan readiness" },
  description: "How much of this month's production plan will be built on time, and what to chase first.",
};

// Dark is the default; the theme script and the toggle switch it to the presentation canvas.
export const viewport: Viewport = { themeColor: THEME_COLOR.dark };

/**
 * The app frame (UI v3): a 216 px left rail with the screens, a top bar on the page with the
 * date, the plan, search, the month, the as-of date and the theme, then the screen. Dark is the
 * default; the theme script applies a saved light ("presentation") choice before the first paint.
 */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${archivo.variable} ${mono.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-[8px] focus:border focus:border-input focus:bg-background focus:px-3 focus:py-2">
          Skip to content
        </a>
        <TooltipProvider>
          <div className="flex min-h-screen">
            <Suspense fallback={<AppSidebarFallback />}>
              <AppSidebar />
            </Suspense>
            <div className="flex min-w-0 flex-1 flex-col gap-3.5 px-6 pb-16 pt-[22px] xl:px-10">
              <Suspense fallback={<AppTopBarFallback />}>
                <AppTopBar />
              </Suspense>
              <main id="main" className="w-full min-w-0 flex-1">
                {children}
              </main>
            </div>
          </div>
        </TooltipProvider>
      </body>
    </html>
  );
}
