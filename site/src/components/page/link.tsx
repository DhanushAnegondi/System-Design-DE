import type { ReactNode } from "react";
import { Link000, Link001, Link002, Link003, Link004, Link005 } from "@/components/ui/skiper-ui/skiper40";
import { cn } from "@/lib/utils";

// The site's one way to skiper40.
const variants = [Link000, Link001, Link002, Link003, Link004, Link005] as const;

export function SiteLink({
  variant = 0,
  href,
  className,
  children,
}: {
  variant?: 0 | 1 | 2 | 3 | 4 | 5;
  href: string;
  className?: string;
  children: ReactNode;
}) {
  const Variant = variants[variant];
  return (
    <Variant
      href={href}
      className={cn(
        // w-fit: the skiper40 links are flex boxes, so their line would span the whole row.
        "w-fit before:motion-reduce:transition-none focus-visible:outline-1 focus-visible:outline-offset-3 focus-visible:outline-focus",
        className,
      )}
    >
      {children}
    </Variant>
  );
}
