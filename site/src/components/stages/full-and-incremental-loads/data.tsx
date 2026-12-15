// The captured results the lesson names (scripts/capture_patterns.py p01), and the practice sums.
import { Code, Rows } from "@/components/page/data-blocks";
import { capture, ids } from "./scenes";

const said = (outcome: string) => outcome.replace("_", " ");
const list = (values: string[]) => values.join(", ") || "nothing";
const { s1, s2, s3, s4, s5, s6, s9, s10 } = capture;

const fare = (rows: (string | number | boolean)[][], ride: string) => rows.find((r) => r[0] === ride)?.[1] as string | undefined;

export const FullRuns = () => (
  <Rows
    caption="The copy after each full load"
    rows={[...new Set([...ids(s1.full.copy), ...ids(s2.full.copy)])].map((ride) => ({
      ride,
      "fare after the first": fare(s1.full.copy, ride) ?? "not yet",
      "fare after the second": fare(s2.full.copy, ride) ?? "gone",
    }))}
  />
);

export const Replace = () => {
  const old = (rows: unknown[]) => (JSON.stringify(rows) === JSON.stringify(s10.before) ? `the ${rows.length} old rows` : `${rows.length} other rows`);
  const verdict = (r: { refused: boolean }) => (r.refused ? "refused" : "replaced");
  return (
    <Rows
      caption="What our run saw"
      rows={[
        { case: "Another session reads while the replace is open", result: old(s10.reader_during) },
        { case: "The loader's session closes before commit", result: `${old(s10.after_crash)} stay` },
        { case: `The extract has ${s10.empty.extracted} rows`, result: verdict(s10.empty) },
        { case: `The extract has ${s10.one_row.extracted} row`, result: verdict(s10.one_row) },
        { case: "An older snapshot, new to the table, reads after TRUNCATE and reload", result: `${s10.old_snapshot_rows} rows` },
      ]}
    />
  );
};

export const Outcomes = () => (
  <Rows
    caption="What the loader does with a ride it read"
    rows={[
      { "the ride has a": "new ride ID", "in our run": "r04, version 1", outcome: s2.run.outcomes.r04 },
      { "the ride has a": "higher version", "in our run": "r02, version 2 over 1", outcome: s2.run.outcomes.r02 },
      { "the ride has a": "same version, same content", "in our run": "r03, version 1", outcome: s2.run.outcomes.r03 },
      { "the ride has a": "lower version", "in our run": "r02, version 1 under 2", outcome: s4.outcomes.r02 },
      { "the ride has a": "same version, other content", "in our run": `r03, fare ${fare(s5.source, "r03")} against ${fare(s5.copy, "r03")}`, outcome: s6.reconcile.outcomes.r03 },
    ]}
  />
);

/** The captured upsert step, with its driver placeholders written as :name. */
export const UpsertSql = () => (
  <Code>{capture.sql["load.sql"].split("-- step: upsert\n")[1].split("-- step:")[0].replace(/%\((\w+)\)s/g, ":$1").trim()}</Code>
);

export const LateRide = () => {
  const has = (run: { read: (string | number)[][] }, ride: string) => ids(run.read).includes(ride);
  return (
    <Rows
      caption="Two rides that became visible late"
      rows={[
        { state: "r05 still being written", "run reads after": s3.while_open.since, result: has(s3.while_open, "r05") ? "r05 found" : "r05 not there" },
        { state: "r05 committed, no overlap", "run reads after": s3.without_overlap.since, result: has(s3.without_overlap, "r05") ? "r05 found" : "r05 missed" },
        { state: "r05 committed, 10 minute overlap", "run reads after": s3.with_overlap.since, result: has(s3.with_overlap, "r05") ? "r05 found" : "r05 missed" },
        { state: "r07 committed, stamped 09:50", "run reads after": s3.after_r07.since, result: has(s3.after_r07, "r07") ? "r07 found" : "r07 missed" },
      ]}
    />
  );
};

export const Paging = () => (
  <>
    <Rows
      caption={`Pages of two rides, read after ${s9.since}`}
      rows={[
        { "next page starts after": "time only", "page 1": list(ids(s9.by_time[0])), "page 2": list(ids(s9.by_time[1])) },
        { "next page starts after": "time and ride ID", "page 1": list(ids(s9.by_key[0])), "page 2": list(ids(s9.by_key[1])) },
      ]}
    />
    <p>
      Paging by time alone did not return r10. We read both pages by time and ride ID in one Repeatable Read transaction. So {list(ids(s9.new_read))}, committed between the two pages, stayed out of them; the next read returned it.
    </p>
  </>
);

export function Differences() {
  const rides = [...new Set([...ids(s5.source), ...ids(s5.copy)])].sort();
  return (
    <>
      <p>Source and copy hold {s5.source.length === s5.copy.length ? `${s5.source.length} rows each` : "different row counts"}, so a count check passes.</p>
      <Rows
        caption="Where source and copy differ"
        rows={rides
          .filter((ride) => fare(s5.source, ride) !== fare(s5.copy, ride))
          .map((ride) => ({ ride, "fare in source": fare(s5.source, ride) ?? "no row", "fare in copy": fare(s5.copy, ride) ?? "no row" }))}
      />
    </>
  );
}

export function Reconcile() {
  const first = Object.entries(s6.reconcile.outcomes);
  // The rides that differed get a line each; the unchanged ones share one.
  const same = first.filter(([, o]) => o === "duplicate").map(([ride]) => ride);
  const changed = ["marked_deleted", "inserted", "conflict"].flatMap((kind) => first.filter(([, o]) => o === kind));
  const replay = s6.replay_s1.outcomes;
  return (
    <>
      <Rows
        caption="The first reconcile"
        rows={[...changed.map(([ride, o]) => ({ ride, outcome: said(o) })), { ride: same.join(", "), outcome: "duplicate" }]}
      />
      <Rows
        caption="Old extracts applied after it"
        rows={[
          { "applied again": "r01, version 1", outcome: replay.r01 },
          { "applied again": "r01, hand-made version 2", outcome: s6.replay_higher.outcomes.r01 },
          { "applied again": "r02, version 1", outcome: replay.r02 },
          { "applied again": "r03, version 1", outcome: replay.r03 },
        ]}
      />
    </>
  );
}

export const Conflicts = () => (
  <>
    <Rows
      caption="The conflicts table after two reconciles and two replays"
      rows={s6.conflicts.map(([ride, version, price, by]) => ({ ride: String(ride), version: String(version), "fare offered": String(price), "found by": String(by) }))}
    />
    <p>It is a log, not a list of open problems: r03 is there twice, because two reconciles found the same unresolved difference.</p>
  </>
);

export const Choose = () => (
  <Rows
    caption="Which load fits"
    rows={[
      { method: "full load", "each run reads": "every ride", "a deleted ride": "leaves the copy at the next load", needs: "time to read it all" },
      { method: "incremental load", "each run reads": "rides after the watermark, less the overlap", "a deleted ride": "stays until a reconcile", needs: "an updated time or version you trust" },
      { method: "change data capture", "each run reads": "changes from a feed", "a deleted ride": "depends on the capture method", needs: "that feed set up and watched" },
    ]}
  />
);

export function Estimate() {
  const { full_load_bytes: whole, incremental_bytes_a_day: day } = capture.estimate;
  return (
    <ul>
      <li>
        Estimated, assuming 10,000,000 rows of 200 bytes, 1% changed a day and spread evenly, hourly runs and a 15-minute overlap: one full load reads {whole / 1e9} GB, and a whole day of incremental runs reads about {day / 1e6} MB of rows.
      </li>
      <li>That counts rows returned. Without a usable index the database may still scan the table to find them.</li>
    </ul>
  );
}

// Practice: the inputs the question states (content/claims/p01.md). The answers below are worked from them.
const WATERMARK = "12:00";
const COPY = [["A", 1, "11:50"], ["B", 1, "11:58"], ["C", 1, "12:00"]] as const;
const SOURCE = [["B", 2, "12:03"], ["C", 1, "12:00"], ["D", 1, "11:57"], ["E", 1, "11:54"], ["F", 1, "12:04"]] as const;
const OVERLAP = 5;
const minutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
const clock = (at: number) => `${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`;
const SINCE = minutes(WATERMARK) - OVERLAP;
const READ = SOURCE.filter(([, , at]) => minutes(at) > SINCE);
const cells = (rows: readonly (readonly [string, number, string])[]) => rows.map(([ride, version, at]) => ({ ride, version: String(version), stamped: at }));

export const PracticeRows = () => (
  <>
    <Rows caption={`Copy before the run, watermark ${WATERMARK}`} rows={cells(COPY)} />
    <Rows caption="Source now, all committed" rows={cells(SOURCE)} />
  </>
);

export function PracticeAnswer({ only }: { only: "outcomes" | "compare" | "overlap" }) {
  const held = new Map<string, number>(COPY.map(([ride, version]) => [ride, version]));
  if (only === "outcomes") {
    return (
      <>
        <Rows
          caption={`Rows stamped after ${clock(SINCE)}`}
          rows={READ.map(([ride, version]) => ({ ride, outcome: !held.has(ride) ? "inserted" : version > held.get(ride)! ? "updated" : "duplicate" }))}
        />
        <p>The new watermark is {clock(Math.max(...READ.map(([, , at]) => minutes(at))))}. E is stamped before the read starts.</p>
      </>
    );
  }
  if (only === "compare") {
    const copy = [...new Set([...held.keys(), ...READ.map(([ride]) => ride as string)])].sort();
    const source = SOURCE.map(([ride]) => ride as string);
    return (
      <p>
        Copy: {copy.join(", ")} ({copy.length}). Source: {source.join(", ")} ({source.length}). The counts agree, yet {list(copy.filter((r) => !source.includes(r)))} should be marked deleted and {list(source.filter((r) => !copy.includes(r)))} is missing.
      </p>
    );
  }
  const late = SOURCE.find(([ride]) => ride === "E")![2];
  const gap = minutes(WATERMARK) - minutes(late);
  return (
    <p>
      No: {late} is before {clock(SINCE)} either way. With <code>&gt;</code> the overlap must be more than {gap} minutes; with <code>&gt;=</code>, at least {gap}. That fixes this run only.
    </p>
  );
}
