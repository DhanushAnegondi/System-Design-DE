"use client";

// DS 6.1 "Route": a client navigation cross-fades the main column while the site bar stays put (React's
// <ViewTransition>, which Next 16 drives on every navigation; globals.css styles it). A 2 px bar at the top shows only
// when a navigation waits longer than 150 ms. After the first client navigation <html data-nav> is set: the cross-fade
// is then a page's one move, so the first-paint entrances (globals.css, course-map.css) stand down.
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef, ViewTransition } from "react";

const WAIT = 150;
// A navigation that never lands (offline, an error page) must not leave the bar up.
const CAP = 10_000;

const held = new WeakSet<Event>();
/** A click handler that keeps a link from navigating (a first tap that only previews) marks the click: no bar. */
export const holdNavigation = (event: Event) => {
  held.add(event);
};

/** The main column, keyed by route so each navigation is an exit and an enter. */
export function RouteFade({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <ViewTransition key={pathname} enter="route-in" exit="route-out" default="none">
      {children}
    </ViewTransition>
  );
}

function clientNav() {
  document.documentElement.dataset.nav = "client";
}

export function RouteProgress() {
  const pathname = usePathname();
  const bar = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);

  const stop = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || held.has(event)) return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement) || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const url = new URL(link.href, location.href);
      if (url.origin !== location.origin || url.pathname === location.pathname) return;
      clientNav();
      stop();
      const el = bar.current;
      if (!el) return;
      timers.current = [
        window.setTimeout(() => {
          el.dataset.state = "idle";
          void el.offsetWidth; // restart from empty
          el.dataset.state = "loading";
        }, WAIT),
        window.setTimeout(() => (el.dataset.state = "done"), CAP),
      ];
    };
    window.addEventListener("click", onClick);
    window.addEventListener("popstate", clientNav);
    return () => {
      window.removeEventListener("click", onClick);
      window.removeEventListener("popstate", clientNav);
      stop();
    };
  }, []);

  // The new route has rendered: the bar, if it showed, completes and fades.
  useEffect(() => {
    stop();
    const el = bar.current;
    if (el?.dataset.state === "loading") el.dataset.state = "done";
  }, [pathname]);

  return <div ref={bar} aria-hidden data-state="idle" className="route-progress" />;
}
