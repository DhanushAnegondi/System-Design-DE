// The lesson's tables and code cards (content/claims/p26.md). Card text is the capture's own copy of the three
// functions that ran, each under its import lines, so nothing is retyped (W16; tests/component/sorting-and-metadata-pruning).
import { CodeCard, Rows } from "@/components/page/data-blocks";
import capture from "@/generated/patterns/p26.json";

const CAPTIONS: Record<keyof typeof capture.cards, string> = {
  write_sorted: "Sort first, then write. This adds rides to the table.",
  files_opened: "Ask which files a filter would open, and what range each one has",
  resort: "Re-sort the whole table: one load, one transaction",
};

export function Card({ step }: { step: string }) {
  const name = step as keyof typeof CAPTIONS;
  if (!capture.cards[name]) throw new Error(`<Card step="${step}">: no card of that name`);
  return (
    <CodeCard lang="python" caption={CAPTIONS[name]}>
      {capture.cards[name]}
    </CodeCard>
  );
}

export function FilesOpened() {
  const row = (name: string, layout: keyof typeof capture.layouts) => {
    const { day, r007, both } = capture.layouts[layout].filters;
    return { Order: name, Day: String(day.opened.length), r007: String(r007.opened.length), Both: String(both.opened.length) };
  };
  // Kept a table on a phone: three short numbers a row. The fare filter is said in the text under it.
  return <Rows stack={false} caption="Files opened, out of 6" rows={[row("arrival", "arrival"), row("rider", "rider"), row("day, rider", "day_rider")]} />;
}

export function WhichOrder() {
  // The first column never wraps, so its words stay short.
  const row = (filters: string, order: string, price: string) => ({ "You filter on": filters, Order: order, Price: price });
  return (
    <Rows
      caption="Which order for which filters"
      rows={[
        row("time, or a tiny table", "keep arrival order", "any other filter opens everything"),
        row("one column, many values", "sort by it as you write", "other columns lose out, and new writes overlap old ones"),
        row("a coarse and a fine one", "coarse first, then fine", "the fine column alone opens a file or more per coarse value"),
        row("two or three, equally", "z-order them", "each gets less than a sort of its own, and rewrites cost compute"),
      ]}
    />
  );
}

export function WhichBeyond() {
  const row = (when: string, tool: string, price: string) => ({ "Your case": when, Tool: tool, Price: price });
  return (
    <Rows
      caption="When sorting is not the tool"
      rows={[
        row("filters keep changing", "managed clustering, where offered", "you rely on its background work and its bill"),
        row("one random id, exactly", "a bloom filter, or hash partitions", "extra bytes to keep, and no help for ranges"),
        row("rows by key, nonstop", "an index in a row store", "a second system or copy to keep in step"),
      ]}
    />
  );
}

const [PER_DAY, ROW_KB, FILE_MB, DAYS_KEPT, MONTHS] = [200_000, 1, 100, 730, 24];
const n = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 2 });
const size = (bytes: number) => (bytes >= 1e9 ? `${n(bytes / 1e9)} GB` : `${n(bytes / 1e6)} MB`);

export function ScaleCounts() {
  const day = PER_DAY * ROW_KB * 1000;
  const all = day * DAYS_KEPT;
  const perDay = day / (FILE_MB * 1e6);
  const perMonth = Math.round(all / MONTHS / (FILE_MB * 1e6));
  const row = (how: string, files: number, work: string) => ({ Sorted: how, Files: n(files), "At one time": work });
  return (
    <>
      <p>
        Estimated, assuming {n(PER_DAY)} rides a day, {ROW_KB} kB a ride on disk, files of {FILE_MB} MB, {DAYS_KEPT} days kept, decimal units and one rider fitting in one file&apos;s range. That is {perDay} files a day, {n(perDay * DAYS_KEPT)} files and {size(Math.round(all / 1e9) * 1e9)} in all. Rewriting a month sorted leaves about {perMonth} files a month.
      </p>
      <Rows
        stack={false}
        caption="One rider's files, two years of rides"
        rows={[
          row("never", perDay * DAYS_KEPT, "nothing"),
          row("by day", DAYS_KEPT, `${size(day)}, a day`),
          row("by month", MONTHS, `${size(all / MONTHS)}, a month`),
          row("all of it", 1, `${size(all)}, all`),
        ]}
      />
    </>
  );
}
