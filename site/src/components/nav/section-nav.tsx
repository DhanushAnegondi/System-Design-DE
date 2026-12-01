"use client";

// The header's section capsule: a few groups of curriculum sections, one highlight that slides to the current one.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { Section } from "@/components/nav/branched-menu";

// Home page order. Every curriculum section id sits in exactly one item (section-nav.test.tsx).
export const NAV = [
  { label: "Learn", href: "/#section-storage", sections: ["storage", "ingestion", "streaming", "quality", "platform"] },
  { label: "Modeling", href: "/#section-modeling", sections: ["modeling"] },
  { label: "Interview", href: "/#section-method", sections: ["method", "questions"] },
  { label: "Patterns", href: "/patterns/", sections: ["patterns"] },
];

const trim = (path: string) => path.replace(/\/$/, "");

// The home section under the header. The last ones can never get there: at the bottom a chosen anchor wins, else the last.
function sectionInView() {
  const all = [...document.querySelectorAll<HTMLElement>('section[id^="section-"]')];
  // On a phone the header is no box of its own; its first child is the part that sticks.
  const header = document.querySelector("header");
  const line = (header?.offsetHeight || (header?.firstElementChild as HTMLElement | null)?.offsetHeight || 0) + 48;
  const top = (el: Element) => el.getBoundingClientRect().top;
  let at = all.findLast((el) => top(el) <= line) ?? all[0];
  if (window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2)
    at = all.find((el) => `#${el.id}` === location.hash && top(el) >= 0) ?? all[all.length - 1];
  return at?.id.slice("section-".length);
}

export function SectionNav({ sections, className = "" }: { sections: Section[]; className?: string }) {
  const path = trim(usePathname() || "/");
  const home = path === "";
  const [seen, setSeen] = useState("storage");

  useEffect(() => {
    if (!home) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const id = sectionInView();
      if (id) setSeen(id);
    };
    const queue = () => {
      frame ||= requestAnimationFrame(read);
    };
    queue();
    window.addEventListener("scroll", queue, { passive: true });
    return () => {
      window.removeEventListener("scroll", queue);
      cancelAnimationFrame(frame);
    };
  }, [home]);

  const hub = path === "/patterns";
  const here = home ? seen : hub ? "patterns" : sections.find((s) => s.topics.some((t) => t.href && trim(t.href) === path))?.id;
  const active = NAV.findIndex((item) => item.sections.includes(here ?? ""));

  return (
    <nav aria-label="Sections" className={className}>
      <div className="glass-capsule relative flex rounded-full p-0.5">
        <span
          aria-hidden
          data-highlight
          className="glass-highlight absolute inset-y-0.5 left-0.5 rounded-full transition-[transform,opacity] duration-(--d-card-in) ease-(--ease-hl) motion-reduce:transition-none"
          style={{ width: `calc((100% - 4px) / ${NAV.length})`, transform: `translateX(${Math.max(active, 0) * 100}%)`, opacity: active < 0 ? 0 : 1 }}
        />
        {NAV.map((item, i) => (
          <Link
            key={item.label}
            href={item.href}
            prefetch={false}
            onNavigate={() => setSeen(item.sections[0])} // not on a modified click, which leaves this tab where it is
            aria-current={i === active ? (hub ? "page" : "location") : undefined}
            className="relative flex min-h-7 min-w-0 flex-1 basis-0 sm:min-h-8 items-center justify-center rounded-full text-[13px] text-ink/85 hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus aria-[current]:font-semibold aria-[current]:text-accent"
          >
            {item.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
