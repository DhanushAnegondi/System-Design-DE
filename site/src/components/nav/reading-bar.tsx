"use client";

// The header's right end: continue reading, progress, next up (HD-2). Visited pages live in this browser only.
// Storage may be blocked or hold junk; the bar then shows nothing read.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

export type BuiltPage = { href: string; title: string };

const ENTER = "motion-safe:animate-[next-in_var(--d-card-in)_var(--ease-hl)]";
const KEY = "sdde.visited";
const EVENT = "sdde:visited";
const trim = (path: string) => path.replace(/\/$/, "");

const read = () => {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
};

// Oldest first, the latest visit last.
const parse = (raw: string): string[] => {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
};

const subscribe = (change: () => void) => {
  window.addEventListener(EVENT, change);
  window.addEventListener("storage", change);
  return () => {
    window.removeEventListener(EVENT, change);
    window.removeEventListener("storage", change);
  };
};

/** Visited page hrefs, oldest first; empty on the server and with blocked storage. */
export const useVisited = () => parse(useSyncExternalStore(subscribe, read, () => ""));

export function ReadingBar({ pages }: { pages: BuiltPage[] }) {
  const pathname = trim(usePathname() || "/");
  const visited = useVisited();
  const here = pages.findIndex((p) => trim(p.href) === pathname);
  const currentHref = pages[here]?.href;

  useEffect(() => {
    if (!currentHref) return;
    try {
      localStorage.setItem(KEY, JSON.stringify([...parse(read()).filter((h) => h !== currentHref), currentHref]));
      window.dispatchEvent(new Event(EVENT));
    } catch {
      // Blocked storage: nothing to remember.
    }
  }, [currentHref]);

  const count = pages.filter((p) => visited.includes(p.href)).length;
  const last = visited
    .toReversed()
    .map((href) => pages.find((p) => p.href === href))
    .find((p) => p && p.href !== currentHref);
  // The first unread page after this one, wrapping round; when all are read, simply the following page.
  const after = [...pages.slice(here + 1), ...pages.slice(0, Math.max(here, 0))];
  const next = after.find((p) => !visited.includes(p.href) && p.href !== last?.href) ?? after.find((p) => p.href !== last?.href);

  // On a phone each link is a line of its own, labels lose their second word, a long title wraps and the count is last.
  const item = (label: string, more: string, page: BuiltPage, className: string, enters = false) => (
    <Link prefetch={false} href={page.href} className={`group min-h-6 min-w-0 items-center gap-1 rounded-xs leading-tight max-sm:items-baseline sm:min-h-8 sm:flex-col sm:items-stretch sm:justify-center sm:gap-0 ${className}`}>
      <span className="shrink-0 font-mono text-mono-sm text-ink/85 max-sm:w-16">
        {label}{" "}
        <span className="max-sm:hidden">{more} </span>
      </span>
      {/* The key replays the one-shot entrance when the title changes (HD-3). */}
      <span key={page.href} data-next-title={enters || undefined} className={`min-w-0 text-[13px] group-hover:underline sm:truncate ${enters ? ENTER : ""}`}>{page.title.replaceAll("`", "")}</span>
    </Link>
  );

  return (
    <div className="flex min-w-0 items-center justify-between gap-3 max-sm:flex-col max-sm:items-stretch max-sm:gap-0 sm:justify-end sm:gap-6">
      {last && item("Continue", "reading", last, "flex sm:max-w-56 lg:max-xl:hidden")}
      <div className="flex shrink-0 flex-col gap-1 font-mono text-mono-sm text-ink/85 max-sm:order-last">
        <span key={count} data-reading-count className={ENTER}>
          {count} of {pages.length} read
        </span>
        <span aria-hidden data-reading-track className="h-1 w-24 overflow-hidden max-sm:hidden rounded-full bg-row-hover">
          <span className="block h-full bg-accent transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${pages.length ? (count / pages.length) * 100 : 0}%` }} />
        </span>
      </div>
      {next && item("Next", "up", next, "flex sm:max-w-56", true)}
    </div>
  );
}
