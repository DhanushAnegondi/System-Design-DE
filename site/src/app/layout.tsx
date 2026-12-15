import type { Metadata } from "next";
import { Bricolage_Grotesque, DM_Mono } from "next/font/google";
import type { CSSProperties } from "react";
import { RouteFade, RouteProgress } from "@/components/page/route-motion";
import { SiteBar } from "@/components/page/site-bar";
import { ThemeScript } from "@/components/page/theme-script";
import { registerByRoute } from "@/lib/register";
import "./globals.css";

// Families and weights: 02 section 2.5. next/font self-hosts the files at build.
const sans = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const mono = DM_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "System design for data engineers",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the theme script may change data-theme before React hydrates.
    <html
      lang="en"
      data-theme="light"
      data-register={registerByRoute["/"]}
      // Inline so the next/font families beat the token names in tokens.css whatever the CSS order.
      style={
        {
          "--font-sans": `${sans.style.fontFamily}, system-ui, sans-serif`,
          "--font-mono": `${mono.style.fontFamily}, ui-monospace, monospace`,
        } as CSSProperties
      }
      className="h-full antialiased"
      suppressHydrationWarning
    >
      <head>
        <ThemeScript />
      </head>
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="sr-only text-mono-md focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:rounded-xs focus:border focus:bg-ground focus:px-3 focus:py-2 focus-visible:outline-1 focus-visible:outline-offset-3 focus-visible:outline-focus"
        >
          Skip to content
        </a>
        <RouteProgress />
        <SiteBar />
        <div id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col lg:ml-64">
          <RouteFade>{children}</RouteFade>
        </div>
      </body>
    </html>
  );
}
