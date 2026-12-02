"use client";

// C12 code block, ported from the sketchbook and Iceberg Table Inside Out prototypes
// (docs/component-inventory.md C12). No highlighter: only JSON keys and the emphasised value differ from ink.
import { Fragment, useLayoutEffect, useRef, useState } from "react";
import { stripSqlComments } from "@/lib/sql";

/** `line` is 1-based; `from` and `to` are 0-based character offsets in that line, `to` excluded. */
export type Emphasis = { line: number; from: number; to: number };

const jsonKey = /^(\s*)("(?:[^"\\]|\\.)*")\s*:/;

function segments(line: string, key: [number, number] | null, marks: Emphasis[]) {
  const cuts = [0, line.length, ...(key ?? []), ...marks.flatMap((m) => [m.from, m.to])];
  const at = [...new Set(cuts.map((c) => Math.max(0, Math.min(line.length, c))))].sort((a, b) => a - b);
  return at.slice(1).map((end, i) => {
    const start = at[i];
    const text = line.slice(start, end);
    if (marks.some((m) => start >= m.from && end <= m.to))
      return (
        <span key={start} data-emphasis className="text-accent">
          {text}
        </span>
      );
    if (key && start >= key[0] && end <= key[1])
      return (
        <span key={start} data-key className="text-muted-foreground">
          {text}
        </span>
      );
    return text;
  });
}

/** A break point before each `::` cast; `led` when text comes before this piece on the line. */
// shortcut: a `::` inside an emphasis or key takes no break point; no caller has one.
const breakable = (text: string, led: boolean) =>
  text.split(/(?=::)/).map((piece, j) => (
    <Fragment key={j}>
      {(j > 0 || (led && piece.startsWith("::"))) && <wbr />}
      {piece}
    </Fragment>
  ));

export function CodeBlock({
  lang,
  code,
  emphasis = [],
  caption,
  inCard = false,
  wrap = false,
}: {
  /** `sql` and `json` are read; any other name shows the code as given. */
  lang: "sql" | "json" | (string & {});
  /** Shown as given, less SQL comments. Never re-serialise JSON here: 64-bit ids would lose digits. */
  code: string;
  emphasis?: Emphasis[];
  /** Names the statement. */
  caption?: string;
  inCard?: boolean;
  /** Long lines wrap, with a hanging indent and before a `::` cast, instead of scrolling. */
  wrap?: boolean;
}) {
  const shown = lang === "sql" ? stripSqlComments(code) : code;
  const pre = useRef<HTMLPreElement>(null);
  const [overflows, setOverflows] = useState(false);

  // A scroll container needs keyboard focus only when there is something to scroll to.
  useLayoutEffect(() => {
    const box = pre.current!;
    const measure = () => setOverflows(box.scrollWidth > box.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    // The inner element too: a late web font or new text changes its width, not the box's.
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(box.firstElementChild!);
    return () => observer.disconnect();
  }, [code]);

  return (
    <figure className="flex min-w-0 flex-col gap-2">
      <pre
        ref={pre}
        role="group"
        aria-label={caption ?? lang.toUpperCase()}
        tabIndex={overflows ? 0 : undefined}
        className={`overflow-x-auto border border-mid px-4 py-3 font-mono text-mono-md text-ink focus-visible:outline-1 focus-visible:outline-offset-3 focus-visible:outline-focus ${
          inCard ? "rounded-sm" : "rounded-md"
        } ${wrap ? "whitespace-pre-wrap wrap-break-word" : ""}`}
      >
        {/* Keyed by the text, so a new step's text fades in. shortcut: the old text is not kept to fade out. */}
        <code
          key={shown}
          className={`block ${wrap ? "w-full" : "w-max min-w-full"} transition-opacity duration-(--d-fast) ease-hl starting:opacity-0`}
        >
          {shown.split("\n").map((line, i) => {
            const match = lang === "json" ? jsonKey.exec(line) : null;
            const key: [number, number] | null = match ? [match[1].length, match[1].length + match[2].length] : null;
            const parts = segments(
              line,
              key,
              emphasis.filter((m) => m.line === i + 1),
            );
            if (wrap)
              return (
                <span key={i} className="block pl-12 -indent-12">
                  {parts.map((part, k) => (
                    <Fragment key={k}>{typeof part === "string" ? breakable(part, k > 0) : part}</Fragment>
                  ))}
                </span>
              );
            return (
              <Fragment key={i}>
                {i > 0 && "\n"}
                {parts}
              </Fragment>
            );
          })}
        </code>
      </pre>
      {caption && <figcaption className="px-1 font-mono text-mono-sm text-muted-foreground">{caption}</figcaption>}
    </figure>
  );
}
