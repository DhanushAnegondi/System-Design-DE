"use client";

// Home's one primary action: start at the first topic, then continue from the last one read (same store as the header).
import Link from "next/link";
import { useVisited, type BuiltPage } from "@/components/nav/reading-bar";
import { buttonVariants } from "@/components/ui/button";

export function StartButton({ pages }: { pages: BuiltPage[] }) {
  const visited = useVisited();
  const last = visited.toReversed().map((href) => pages.find((p) => p.href === href)).find(Boolean);
  const target = last ?? pages[0];
  if (!target) return null;
  return (
    <Link prefetch={false} href={target.href} className={buttonVariants({ size: "lg", className: "mt-4" })}>
      {last ? "Continue with" : "Start with"} {target.title}
    </Link>
  );
}
