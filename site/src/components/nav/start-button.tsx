"use client";

// Home's primary action: start the beginner path at its first topic, or continue from the last one read
// (same store as the header).
import Link from "next/link";
import { useVisited, type BuiltPage } from "@/components/nav/reading-bar";
import { buttonVariants } from "@/components/ui/button";

export function StartButton({ pages, className }: { pages: BuiltPage[]; className?: string }) {
  const visited = useVisited();
  const last = visited.toReversed().map((href) => pages.find((p) => p.href === href)).find(Boolean);
  const target = last ?? pages[0];
  if (!target) return null;
  return (
    <Link prefetch={false} href={target.href} className={buttonVariants({ size: "lg", className })}>
      {last ? `Continue with ${target.title}` : "Start from zero"}
    </Link>
  );
}
