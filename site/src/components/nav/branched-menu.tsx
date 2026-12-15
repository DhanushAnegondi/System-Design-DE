"use client";

// The curriculum as a branched menu. Ported from React Bits "BranchedMenu" (TS + Tailwind),
// https://reactbits.dev/micro/branched-menu, licence MIT + Commons Clause. Changes: sections and topics
// come from the curriculum, rows are links, group captions take a row with no branch, own icons,
// titles wrap (one needs three lines), the branches follow the measured row centres and a section's rows
// are drawn when it is first unfolded.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { TopicGlyph, type IconRef } from "@/components/icons/topic-glyph";

export type Section = { id: string; title: string; topics: { slug: string; title: string; group?: string; href?: string; icon?: IconRef }[] };

const ROW = 32;
const PAD = 4;
const TRUNK = 10;
const INDENT = 30;
const RADIUS = 9;
const MARK = 16;
const END = INDENT - 6;
// Before layout, in a closed drawer and in jsdom there is nothing to measure: one-line rows are assumed.
const guess = (k: number) => PAD + k * ROW + ROW / 2;
const branch = (y: number) => `M ${TRUNK} ${y - RADIUS} A ${RADIUS} ${RADIUS} 0 0 0 ${TRUNK + RADIUS} ${y} H ${END}`;
const reach = (y: number) => `M ${TRUNK} 0 V ${y - RADIUS} A ${RADIUS} ${RADIUS} 0 0 0 ${TRUNK + RADIUS} ${y} H ${END}`;
const length = (y: number) => y - RADIUS + (Math.PI * RADIUS) / 2 + (END - TRUNK - RADIUS);
const LINE = "fill-none stroke-[1.5] [stroke-linecap:round]";
const trim = (path: string) => path.replace(/\/$/, "");

type Row = { caption: string } | Section["topics"][number];

const rowsOf = (topics: Section["topics"]) => {
  let group: string | undefined;
  return topics.flatMap((topic): Row[] => {
    const caption = topic.group && topic.group !== group ? [{ caption: topic.group }] : [];
    group = topic.group;
    return [...caption, topic];
  });
};

export function BranchedMenu({ sections, close }: { sections: Section[]; close?: () => void }) {
  const pathname = trim(usePathname() || "/");
  const isCurrent = (href?: string) => href !== undefined && trim(href) === pathname;
  // A section may have its own index page at /<id>/ (the patterns map).
  const current = sections.findIndex((s) => pathname === `/${s.id}` || s.topics.some((t) => isCurrent(t.href)));
  const home = Math.max(current, 0);
  const [open, setOpen] = useState(() => new Set([home]));
  // A navigation into a folded section unfolds it (state adjusted during render, not in an effect).
  const [seen, setSeen] = useState(home);
  if (seen !== home) {
    setSeen(home);
    setOpen(new Set(open).add(home));
  }
  // Every section unfolded so far. A folded one that never was has no rows: a hundred of them were most of
  // each page's HTML. Once drawn they stay, so folding still animates.
  const [drawn, setDrawn] = useState(open);
  if ([...open].some((i) => !drawn.has(i))) setDrawn(new Set([...drawn, ...open]));
  const id = useId();
  const navRef = useRef<HTMLElement>(null);
  const marker = useRef<HTMLSpanElement>(null);
  const heads = useRef<(HTMLButtonElement | null)[]>([]);
  const marked = current >= 0 && open.has(current) ? current : -1;

  // Row centres per section: a title may take two lines, so the branches follow the real rows.
  const [centres, setCentres] = useState<number[][]>([]);
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const lists = [...nav.querySelectorAll("ul")];
    const measure = () => {
      const next = lists.map((ul) => [...ul.children].map((li) => (li as HTMLElement).offsetTop + (li as HTMLElement).offsetHeight / 2));
      setCentres((prev) => (String(prev) === String(next) ? prev : next));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    lists.forEach((ul) => observer.observe(ul));
    return () => observer.disconnect();
  }, [sections, drawn]);

  // The bar beside the current section's name; it glides there and follows layout changes.
  useLayoutEffect(() => {
    const place = () => {
      const m = marker.current;
      const head = heads.current[marked];
      if (!m) return;
      if (head) m.style.top = `${head.offsetTop + (head.offsetHeight - MARK) / 2}px`;
      m.toggleAttribute("data-on", Boolean(head));
    };
    place();
    if (typeof ResizeObserver === "undefined" || !navRef.current) return;
    const observer = new ResizeObserver(place);
    observer.observe(navRef.current);
    return () => observer.disconnect();
  }, [marked]);

  const toggle = (i: number) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(i)) next.add(i);
      return next;
    });

  return (
    <nav ref={navRef} aria-label="Curriculum" className="relative flex flex-col px-3 py-2 text-[14px] leading-tight">
      <span ref={marker} aria-hidden className="absolute left-1 top-0 h-4 w-0.5 rounded-full bg-accent opacity-0 transition-[top,opacity] duration-200 data-[on]:opacity-100 motion-reduce:transition-none" />
      {sections.map((section, i) => {
        const isOpen = open.has(i);
        const rows = drawn.has(i) ? rowsOf(section.topics) : [];
        // A hidden list measures 0 everywhere.
        const rowY = (k: number) => centres[i]?.[k] || guess(k);
        const height = PAD * 2 + rows.length * ROW;
        const last = rows.findLastIndex((row) => !("caption" in row));
        const bodyId = `${id}-${section.id}`;
        return (
          <div key={section.id} className="flex flex-col">
            <button
              ref={(el) => {
                heads.current[i] = el;
              }}
              type="button"
              aria-expanded={isOpen}
              aria-controls={bodyId}
              onClick={() => toggle(i)}
              className="cursor-pointer rounded-xs py-2 pl-1 text-left font-medium text-muted-foreground transition-colors duration-(--d-fast) ease-hl hover:bg-row-hover hover:text-ink aria-expanded:text-ink"
            >
              {section.title}
            </button>
            <div id={bodyId} inert={!isOpen} className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
              <div className="min-h-0 overflow-hidden">
                <div className="relative" style={{ paddingBlock: PAD }}>
                  <svg aria-hidden className="pointer-events-none absolute left-0 top-0 overflow-visible" width={INDENT} height={height}>
                    {last >= 0 && <path className={`${LINE} stroke-lo`} d={`M ${TRUNK} 0 V ${rowY(last) - RADIUS}`} />}
                    {rows.map((row, k) => ("caption" in row ? null : <path key={row.slug} className={`${LINE} stroke-lo`} d={branch(rowY(k))} data-branch />))}
                    {rows.map((row, k) =>
                      "caption" in row || !row.href ? null : (
                        <path
                          key={row.slug}
                          className={`${LINE} stroke-accent transition-[stroke-dashoffset] duration-500 ease-out motion-reduce:transition-none`}
                          d={reach(rowY(k))}
                          style={{ strokeDasharray: length(rowY(k)), strokeDashoffset: isCurrent(row.href) ? 0 : length(rowY(k)) }}
                        />
                      ),
                    )}
                  </svg>
                  <ul>
                    {rows.map((row) => {
                      const style: CSSProperties = { minHeight: ROW, paddingLeft: INDENT };
                      if ("caption" in row)
                        return (
                          <li key={row.caption} style={style} className="flex items-end pb-1 font-mono text-mono-sm text-muted-foreground">
                            {row.caption}
                          </li>
                        );
                      const body = (
                        <>
                          <TopicGlyph icon={row.icon ?? row.slug} />
                          <span data-title className="min-w-0 break-words">
                            {row.title}
                          </span>
                        </>
                      );
                      return (
                        <li key={row.slug} title={row.title} data-row>
                          {row.href ? (
                            <Link
                              prefetch={false}
                              href={row.href}
                              onClick={close}
                              style={style}
                              data-brand={isCurrent(row.href) ? "on" : undefined}
                              aria-current={isCurrent(row.href) ? "page" : undefined}
                              className="group flex items-center gap-2 rounded-xs py-1 pr-1 text-ink transition-colors duration-(--d-fast) ease-hl hover:bg-row-hover hover:text-accent aria-[current=page]:font-semibold"
                            >
                              {body}
                            </Link>
                          ) : (
                            // Planned: listed, quiet, not a link.
                            <span style={style} className="group flex items-center gap-2 py-1 pr-1 text-muted-foreground">
                              {body}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </nav>
  );
}
