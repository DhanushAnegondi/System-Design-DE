"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { Segmented } from "@/components/proto/controls/segmented";

// C1 table card, ported from components/prototypes/table-card/TableCard.dc.html. Padding and radius come from the
// token scale (D-20). Without a title only the bordered table is drawn (the C14 preset).
export type Column = {
  key: string;
  label: string;
  align: "left" | "right";
  kind: "id" | "text" | "number" | "status" | "time" | "link"; // a link cell goes to the row's `href`
};

/** A row is named by `key`, else by its first column. Cells are shown as given. */
export type Row = Record<string, string | number>;

type Sort = { key: string; dir: 1 | -1 };
type Density = "cond" | "reg" | "rel" | "fixed";

export type TableCardProps = {
  title?: string;
  kind?: string;
  meta?: string;
  columns: Column[];
  rows: Row[];
  newestKey?: string;
  selectable?: boolean;
  sortable?: boolean;
  /** The starting density; "fixed" is 40px rows with no control. */
  density?: Density;
  /** Defaults to the first time column, newest first, when sortable. */
  defaultSort?: Sort;
  defaultSelected?: string;
  /** Rows in the whole table, when `rows` is a part of it. */
  total?: number;
  sum?: { column: string };
  caption?: string;
  /** On a phone each row becomes a block of labelled values, so wide text columns need no sideways scroll. */
  stack?: boolean;
  /** Cells after the first wrap between words, for columns of sentences. Number cells stay on one line. */
  wrap?: boolean;
};

const rowHeights: Record<Density, string> = {
  fixed: "var(--s-10)",
  cond: "var(--s-10)",
  reg: "var(--s-12)",
  rel: "calc(var(--s-12) + var(--s-2))",
};

const densities = [
  { value: "cond", label: "Condensed rows", icon: "M2 3.5h10M2 7h10M2 10.5h10" },
  { value: "reg", label: "Regular rows", icon: "M2 3h10M2 7h10M2 11h10" },
  { value: "rel", label: "Relaxed rows", icon: "M2 2h10M2 7h10M2 12h10" },
];

// The three statuses the prototype colours, plus the captured ones that read the same way.
// A status is toned by its first word. In "fail: 11 rows" the word is the pill and the rest is text beside it.
const tones: Record<string, string> = { paid: "ok", shipped: "ok", pending: "warn", placed: "warn", pass: "ok", fail: "warn" };
// Pass and fail carry a shape too, so they do not differ by colour alone.
const marks: Record<string, string> = { pass: "M1.5 5.5 4 8l4.5-6", fail: "M2 2l6 6M8 2 2 8" };
const toneClass: Record<string, string> = {
  ok: "bg-(--status-ok-bg) text-status-ok [border-color:var(--status-ok-border,var(--lo))]",
  warn: "bg-(--status-warn-bg) text-status-warn [border-color:var(--status-warn-border,var(--lo))]",
  neutral: "bg-(--status-neutral-bg) text-status-neutral [border-color:var(--status-neutral-border,var(--lo))]",
};

const focus = "focus-visible:outline-1 focus-visible:outline-offset-3 focus-visible:outline-focus";
const cell = "px-4 whitespace-nowrap first:pl-5 last:pr-5";

const compare = (column: Column, a: Row, b: Row) => {
  const [x, y] = [a[column.key], b[column.key]];
  if (column.kind === "number") return Number(x) - Number(y);
  return String(x) < String(y) ? -1 : String(x) > String(y) ? 1 : 0;
};

// As many decimals as the most precise cell, so the float sum prints exactly.
function total2(rows: Row[], key: string) {
  const decimals = Math.max(0, ...rows.map((r) => String(r[key]).split(".")[1]?.length ?? 0));
  const value = rows.reduce((sum, r) => sum + Number(r[key]), 0);
  return value.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

export function TableCard({
  title,
  kind,
  meta,
  columns,
  rows,
  newestKey,
  selectable = false,
  sortable = true,
  density: startDensity = "reg",
  defaultSort,
  defaultSelected,
  total,
  sum,
  caption,
  stack = false,
  wrap = false,
}: TableCardProps) {
  const time = columns.find((c) => c.kind === "time");
  const [sort, setSort] = useState<Sort | null>(
    sortable ? (defaultSort ?? (time ? { key: time.key, dir: -1 } : null)) : null,
  );
  const [density, setDensity] = useState<Density>(startDensity);
  const [selected, setSelected] = useState(defaultSelected ?? null);

  const keyOf = (row: Row) => String(row.key ?? row[columns[0].key]);
  const sortColumn = columns.find((c) => c.key === sort?.key);
  const shown = sort && sortColumn ? [...rows].sort((a, b) => compare(sortColumn, a, b) * sort.dir) : rows;
  const selectedRow = rows.find((r) => keyOf(r) === selected);
  const sumAt = sum ? columns.findIndex((c) => c.key === sum.column) : -1;

  const table = (
    <div className="overflow-x-auto rounded-(--r-lg) border border-lo">
      <table
        role={stack ? "table" : undefined}
        style={{ "--row-h": rowHeights[density] } as CSSProperties}
        className={`w-full border-separate border-spacing-0 font-mono text-mono-md tabular-nums ${stack ? "max-sm:block" : ""}`}
      >
        <caption className="sr-only">{caption ?? title}</caption>
        <thead role={stack ? "rowgroup" : undefined} className={stack ? "max-sm:sr-only" : undefined}>
          <tr role={stack ? "row" : undefined} className="text-muted-foreground">
            {columns.map((column) => {
              const active = sort?.key === column.key ? sort : null;
              const align = column.align === "right" ? "text-right" : "text-left";
              return (
                <th
                  key={column.key}
                  scope="col"
                  role={stack ? "columnheader" : undefined}
                  aria-sort={sortable ? (active ? (active.dir < 0 ? "descending" : "ascending") : "none") : undefined}
                  className={`${cell} ${align} relative h-10 text-mono-sm font-normal tracking-[0.03em] max-sm:h-11`}
                >
                  {sortable ? (
                    // The ::after takes touches over the whole cell; the drawn button stays the size of its text.
                    <button
                      type="button"
                      onClick={() => setSort({ key: column.key, dir: active?.dir === 1 ? -1 : 1 })}
                      className={`inline-flex cursor-pointer items-center gap-2 align-middle transition-colors duration-(--d-fast) ease-hl after:absolute after:inset-0 hover:text-ink ${focus} ${active ? "text-ink" : ""} ${column.align === "right" ? "flex-row-reverse" : ""}`}
                    >
                      {column.label}
                      <svg
                        viewBox="0 0 8 8"
                        aria-hidden="true"
                        className={`size-2 fill-none stroke-current transition duration-(--d-fast) ease-hl [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:var(--stroke-icon)] ${active ? "" : "opacity-0"} ${active?.dir === -1 ? "rotate-180" : ""}`}
                      >
                        <path d="M1 5.5 4 2.5 7 5.5" />
                      </svg>
                    </button>
                  ) : (
                    column.label
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody role={stack ? "rowgroup" : undefined} className={stack ? "max-sm:block" : undefined}>
          {shown.map((row) => {
            const key = keyOf(row);
            const isSelected = selectable && key === selected;
            const isNewest = key === newestKey;
            // Muted text is below 4.5:1 on the selected fill, so a selected row is all ink (02 2.4).
            const fill = isSelected ? "bg-row-selected" : isNewest ? "bg-row-newest" : "group-hover:bg-row-hover";
            return (
              <tr
                key={key}
                data-newest={isNewest || undefined}
                aria-selected={selectable ? isSelected : undefined}
                onClick={selectable ? () => setSelected(isSelected ? null : key) : undefined}
                role={stack ? "row" : undefined}
                className={`group ${selectable ? "cursor-pointer" : ""} ${stack ? "max-sm:block max-sm:border-t max-sm:border-divider max-sm:py-2 max-sm:first:border-t-0" : ""}`}
              >
                {columns.map((column, i) => {
                  const value = String(row[column.key] ?? "");
                  const quiet = !isSelected && (column.kind === "time" || column.key === "sku");
                  const colour = isNewest && !isSelected && i === 0 ? "text-accent" : quiet ? "text-muted-foreground" : "text-ink";
                  let content = <>{value}</>;
                  if (column.kind === "link") {
                    // No prefetch: a static export built on Windows writes nested segment files under other names (404).
                    content = row.href ? (
                      <Link href={String(row.href)} prefetch={false} className={`underline underline-offset-4 ${focus}`}>
                        {value}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">{value}</span>
                    );
                  } else if (column.kind === "status") {
                    const [label, detail] = value.split(/: (.*)/);
                    const word = label.split(" ")[0];
                    const pill = (
                      <span
                        data-pill
                        className={`inline-flex whitespace-nowrap items-center gap-2 rounded-(--r-pill) border px-3 py-0.5 text-mono-sm ${toneClass[tones[word] ?? "neutral"]}`}
                      >
                        {marks[word] ? (
                          <svg viewBox="0 0 10 10" aria-hidden="true" data-mark={word} className="size-2.5 shrink-0 fill-none stroke-current [stroke-width:var(--stroke-icon)]">
                            <path d={marks[word]} />
                          </svg>
                        ) : (
                          <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current" />
                        )}
                        {label}
                      </span>
                    );
                    content = detail ? (
                      <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 py-1 align-middle">
                        {pill}
                        <span className="text-mono-sm text-muted-foreground">{detail}</span>
                      </span>
                    ) : (
                      pill
                    );
                  } else if (selectable && i === 0) {
                    // The row's click handler does the work; the button makes it reachable by keyboard.
                    content = (
                      <button type="button" aria-pressed={isSelected} className={`cursor-pointer ${focus}`}>
                        {value}
                      </button>
                    );
                  }
                  return (
                    <td
                      key={column.key}
                      role={stack ? "cell" : undefined}
                      data-label={stack && i > 0 ? column.label : undefined}
                      className={`${cell} ${fill} ${colour} ${wrap && i > 0 && column.kind !== "number" ? "whitespace-normal! [overflow-wrap:normal]" : ""} ${column.align === "right" ? "text-right" : ""} h-(--row-h) border-t border-divider transition-[height,background-color] duration-(--d-card-in) ease-hl ${stack ? "max-sm:block max-sm:h-auto max-sm:border-t-0 max-sm:text-left max-sm:px-4 max-sm:py-1 max-sm:whitespace-normal max-sm:first:pl-4 max-sm:last:pr-4 max-sm:before:block max-sm:before:text-mono-sm max-sm:before:text-muted-foreground max-sm:before:content-[attr(data-label)]" : ""}`}
                    >
                      {content}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
        {(sum || total !== undefined) && (
          <tfoot className={stack ? "max-sm:block" : undefined}>
            <tr className={stack ? "max-sm:flex max-sm:border-t max-sm:border-lo max-sm:[&>td]:border-t-0 max-sm:[&>td:empty]:hidden" : undefined}>
              {columns.map((column, i) => (
                <td
                  key={column.key}
                  className={`${cell} h-11 border-t border-lo ${column.align === "right" ? "text-right" : ""} ${i === sumAt ? "text-ink" : "text-muted-foreground"}`}
                >
                  {i === sumAt
                    ? total2(rows, column.key)
                    : i === 0
                      ? total === undefined
                        ? `${rows.length} rows`
                        : `${rows.length} of ${total}`
                      : i === sumAt - 1
                        ? "sum"
                        : null}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );

  if (!title) return table;

  const sortLine = sort && sortColumn
    ? `sorted by ${sortColumn.label} · ${sort.dir > 0 ? "ascending" : sortColumn.kind === "time" ? "newest first" : "descending"}`
    : null;
  const selectLine = selectedRow
    ? `selected ${[keyOf(selectedRow), columns[1] && selectedRow[columns[1].key], sum && selectedRow[sum.column]].filter(Boolean).join(" · ")}`
    : "click a row to select it";

  return (
    <section className="flex min-w-0 flex-col gap-5 rounded-(--r-xl) border border-lo bg-plate px-3 pt-8 pb-6 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-4 px-2">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="font-mono text-h2 font-normal text-ink">{title}</h3>
            {kind && (
              <span className="rounded-(--r-pill) border border-lo px-3 py-0.5 font-mono text-mono-sm text-muted-foreground">
                {kind}
              </span>
            )}
          </div>
          {meta && <p className="font-mono text-mono-md text-muted-foreground">{meta}</p>}
        </div>
        {density !== "fixed" && (
          <Segmented
            label="Row density"
            variant="icon"
            options={densities}
            value={density}
            onChange={(value) => setDensity(value as Density)}
          />
        )}
      </header>
      {table}
      {(selectable || sortLine) && (
        <footer className="flex flex-wrap justify-between gap-3 px-2 font-mono text-mono-md text-muted-foreground">
          {selectable && <span>{selectLine}</span>}
          {sortLine && <span>{sortLine}</span>}
        </footer>
      )}
    </section>
  );
}
