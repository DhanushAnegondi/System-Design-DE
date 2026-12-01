// The lesson's tables, the converter's two tables and the byte estimate (content/claims/a0.md).
import { CodeCard, Rows } from "@/components/page/data-blocks";

export function WhichOne() {
  const row = (pattern: string, choose: string, price: string) => ({ "Your pattern": pattern, Choose: choose, "The price": price });
  return (
    <Rows
      caption="Which one to choose"
      rows={[
        row("read as is, low volume", "JSON lines", "larger; a schema change can slip by"),
        row("whole records, evolving", "Avro with a schema registry", "not readable by eye; poor for column scans"),
        row("few columns, many rows", "Parquet", "not for one-record writes; small files need merging"),
        row("same, Hive-based setup", "ORC", "check each engine's support"),
        row("both of the above", "land rows, serve columns", "a converter to run and watch"),
      ]}
    />
  );
}

export function SideBySide() {
  const row = (what: string, json: string, avro: string, parquet: string, orc: string) => ({ Trait: what, "JSON lines": json, Avro: avro, Parquet: parquet, ORC: orc });
  return (
    <Rows
      caption="The four side by side"
      rows={[
        row("Layout", "one text object per line", "blocks of whole records", "row groups, column chunks, pages", "stripes, columns inside"),
        row("Schema", "none declared; Spark infers or you declare", "in the file; a reader schema is matched to it", "kept through Spark; read as nullable; merge off", "self-describing; Spark merge off"),
        row("Compression", "the whole file", "per block", "inside pages", "by type, then a general codec"),
        row("Statistics", "none built in", "no per-column values in block data", "per column chunk if present; optional page index", "file, stripe and index group"),
        row("Splitting", "uncompressed often; compressed generally not", "at sync markers", "by row group", "by stripe"),
      ]}
    />
  );
}

const SCHEMA = `rides(ride_id, rider_id, started_at,
    zone, fare, ..., source_file)

receipts(source_file, source_version,
    outcome, row_count, repair_id)
outcome: processed or excluded`;

export function Receipts() {
  return (
    <CodeCard lang="text" caption="The converter's two tables; repair_id is filled by a repair">
      {SCHEMA}
    </CodeCard>
  );
}

const [PER_DAY, COLUMNS, WIDTH, DAYS, MINUTES] = [400_000, 20, 10, 365, 1440];
const n = (value: number) => value.toLocaleString("en-US");

export function ScaleCost() {
  const rides = PER_DAY * DAYS;
  const row = COLUMNS * WIDTH;
  const gb = (bytes: number) => `${bytes / 1e9} GB`;
  const day = PER_DAY * row;
  return (
    <>
      <p>
        Estimated, assuming {n(PER_DAY)} rides a day and {COLUMNS} columns that average {WIDTH} bytes each before compression. A year is {n(rides)} rides, holding {gb(rides * row)} of values. The two columns finance needs hold {gb(rides * 2 * WIDTH)}, one tenth, before compression and file overhead.
      </p>
      <p>
        One day is {day / 1e6} MB of values before compression. Written as one file a minute, evenly, each file would hold about {Math.round(day / MINUTES / 1000)} KB.
      </p>
    </>
  );
}
