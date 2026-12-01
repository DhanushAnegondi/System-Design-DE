// The lesson's tables and code cards (content/claims/a1.md). Sizes, offsets, ranges and the printed code and output
// are read from the capture, so nothing is retyped (W16; tests/component/parquet-inside).
import { CodeCard, Rows } from "@/components/page/data-blocks";
import capture from "@/generated/patterns/a1.json";

const n = (value: number) => value.toLocaleString("en-US");

export function Printed() {
  return (
    <>
      <CodeCard lang="python" caption="Write the file, then ask its footer about each row group">
        {capture.printed.code}
      </CodeCard>
      <CodeCard lang="text" caption="What it prints: group number, lowest day, highest day, fare_cents bytes">
        {capture.printed.output}
      </CodeCard>
    </>
  );
}

export function Chunks() {
  // Lowest and highest cover the values that are not null, so the null count stands beside them.
  const range = (name: string, min: string | number, max: string | number) => {
    const short = (v: string | number) => (name === "day" ? String(v).slice(5) : typeof v === "number" ? n(v) : v);
    return min === max ? `${short(min)} only` : `${short(min)} to ${short(max)}`;
  };
  return (
    <Rows
      stack={false}
      caption="What the footer says about row group 4"
      rows={capture.chunks.groups[3].columns.map((c) => ({
        Column: c.name,
        "Starts at": n(c.dictionary_page_offset),
        Bytes: n(c.compressed_bytes),
        Range: range(c.name, c.min, c.max) + (c.null_count ? `, ${n(c.null_count)} nulls` : ""),
      }))}
    />
  );
}

export function Codecs() {
  const note = { none: "no compression step", snappy: "Spark's default", gzip: "smaller than snappy here", zstd: "smallest here" };
  return (
    <Rows
      stack={false}
      caption="The same 600 rides, four codecs"
      rows={(Object.keys(note) as (keyof typeof note)[]).map((codec) => ({ Codec: codec, "File bytes": n(capture.codecs[codec].file_bytes), Note: note[codec] }))}
    />
  );
}

export function GroupSizes() {
  return (
    <Rows
      stack={false}
      caption="The same 600 rides, three row group sizes"
      rows={(["10", "100", "600"] as const).map((size) => ({
        Rows: size,
        Groups: n(capture.groups[size].row_groups),
        File: n(capture.groups[size].file_bytes),
        Footer: n(capture.groups[size].footer_bytes),
      }))}
    />
  );
}

export function Choose() {
  const row = (choice: string, first: string, second: string) => ({ Choice: choice, "One way": first, "The other": second });
  return (
    <Rows
      caption="Three choices a writer makes"
      rows={[
        row("codec", "snappy, Spark's default: keep it until a test on your data says otherwise", "zstd was smaller in our file; take it if size matters and its CPU time tests well. none skips the step"),
        row("row order", "sorted on the column people filter by, when one filter matters most", "arrival order, when it already follows that column or nobody filters on it"),
        row("row group size", "large, for long scans and a small footer", "smaller, when narrower ranges let ordered data be skipped and the extra footer is worth it"),
      ]}
    />
  );
}

export function WhatBreaks() {
  const row = (broke: string, notice: string, repair: string) => ({ Break: broke, "How you notice": notice, "How you repair": repair });
  return (
    <Rows
      caption="What breaks"
      rows={[
        row("Cut-off file", "A half-copied or half-written file: readers fail to open it, on footer or magic bytes.", "Write it to a new file from a known-good source. For a copy, match its checksum; for a rebuild, compare rows and keys with the source. Open it before readers are pointed at it. With no source, the rows may be unrecoverable."),
        row("No skipping", "Arrival order, or statistics off. The answer is right, but bytes read and time grow. The filter column's ranges overlap across groups, or are absent.", "Rewrite to a new file, sorted on that column with statistics on. Compare rows and keys, then switch readers. Pause or account for writers meanwhile."),
        row("Tiny groups", "Frequent flushes leave very small row groups. The footer is a large share of the file: many groups, few rows each.", "Write fewer, larger batches, and compact the small files."),
      ]}
    />
  );
}

const [FILE_MB, COLUMNS] = [1000, 50];

export function Entries() {
  const row = (size: number) => {
    const groups = Math.ceil(FILE_MB / size);
    return { "Row group size": `${size} MB`, Groups: n(groups), "Chunk entries": n(groups * COLUMNS) };
  };
  return (
    <>
      <p>
        Estimated, assuming a 1 GB file (decimal units), {COLUMNS} columns, row groups of the size shown and one chunk for each column in each group.
      </p>
      <Rows stack={false} caption="Column-chunk entries in a 1 GB file" rows={[row(128), row(1)]} />
    </>
  );
}
