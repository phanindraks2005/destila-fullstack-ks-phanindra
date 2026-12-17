import type { Metadata } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import { Suspense } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppHeader, AppHeaderFallback } from "@/components/app/header";
import "./globals.css";

// Barlow: drawn from road signs, read from a distance (a projector). Condensed only for headline numbers.
const barlow = Barlow({ variable: "--font-barlow", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const barlowCondensed = Barlow_Condensed({ variable: "--font-barlow-condensed", subsets: ["latin"], weight: ["600", "700"] });

export const metadata: Metadata = {
  title: { default: "Plan readiness", template: "%s · Plan readiness" },
  description: "How much of this month's production plan will be built on time, and what to chase first.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${barlow.variable} ${barlowCondensed.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2">
          Skip to content
        </a>
        <TooltipProvider>
          <Suspense fallback={<AppHeaderFallback />}>
            <AppHeader />
          </Suspense>
          <main id="main" className="mx-auto w-full max-w-[1360px] flex-1 px-6 pb-20 pt-8 lg:px-10">
            {children}
          </main>
        </TooltipProvider>
      </body>
    </html>
  );
}
