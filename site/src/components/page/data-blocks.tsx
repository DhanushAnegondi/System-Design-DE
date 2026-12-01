// A captured table and the code blocks, as pattern lessons show them.
import { CodeBlock } from "@/components/proto/cards/code-block";
import { TableCard } from "@/components/proto/tables/table-card";

export type Cells = Record<string, string | number>;

/**
 * One table of captured or stated rows; the column names are the first row's keys.
 * `stack={false}` keeps a short table of narrow columns as a table on a phone.
 */
export function Rows({ caption, rows, stack = true }: { caption: string; rows: Cells[]; stack?: boolean }) {
  const columns = Object.keys(rows[0]).map((key) => {
    const number = typeof rows[0][key] === "number";
    return { key, label: key, kind: number ? ("number" as const) : ("text" as const), align: number ? ("right" as const) : ("left" as const) };
  });
  return (
    <figure className="mt-4 flex min-w-0 flex-col gap-2">
      <figcaption aria-hidden="true">{caption}</figcaption>
      {/* TableCard keys a row by its first cell unless it has `key`, and these repeat. */}
      <TableCard caption={caption} columns={columns} rows={rows.map((row, key) => ({ ...row, key }))} sortable={false} density="fixed" stack={stack} wrap />
    </figure>
  );
}

/**
 * Code on a page built from batch 13 (CD-1): the bordered card at 14 px, wrapped, in any language.
 * `caption` is plain words, never a path (TX-2). SQL comments are not shown.
 */
export function CodeCard({ children, lang = "code", caption }: { children: string; lang?: string; caption?: string }) {
  // The `pre code` rule outranks the article's smaller `code`; an empty line keeps its height.
  return (
    <div
      data-code-card
      className="mt-4 min-w-0 [&_pre]:text-[length:14px] [&_pre_code]:text-[length:1em] [&_code>span]:min-h-[1lh] [&_figcaption]:[font-family:inherit] [&_figcaption]:text-[length:14px]"
    >
      <CodeBlock lang={lang} code={children.trimEnd()} caption={caption} wrap />
    </div>
  );
}

/** The block of pages built before batch 13; a new page uses CodeCard. */
export function Code({ children }: { children: string }) {
  return (
    <pre className="mt-4 rounded-md bg-plate p-3 font-mono text-mono-sm whitespace-pre-wrap">
      <code>{children}</code>
    </pre>
  );
}
