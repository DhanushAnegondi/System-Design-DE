// M4's captured statements and rows (scripts/capture_scd.py). Server side only: the capture is large.
import { TableCard } from "@/components/proto/tables/table-card";
import capture from "@/generated/modeling/scd.json";
import { stripSqlComments } from "@/lib/sql";
import { RegroupPicker, type Choice } from "./regroup";

export { capture };

type Cell = string | number | boolean | null;
const cells = (rows: unknown) => rows as Cell[][];
const counts = (rows: unknown) => rows as [zone: string, rides: number][];
/** "2026-07-10" as the page writes dates: 07-10. */
export const day = (date: Cell) => String(date).replace(/^2026-/, "");

/** A captured result as a table. `columns` are the headings a reader sees, in the order of each row. */
function Rows({ caption, columns, rows }: { caption: string; columns: string[]; rows: Cell[][] }) {
  return (
    <figure className="mt-4 flex min-w-0 flex-col gap-2">
      <figcaption aria-hidden="true">{caption}</figcaption>
      <TableCard
        caption={caption}
        columns={columns.map((key) => ({ key, label: key, kind: "text" as const, align: "left" as const }))}
        rows={rows.map((row) => Object.fromEntries(columns.map((key, i) => [key, String(row[i])])))}
        sortable={false}
        density="fixed"
        stack
        wrap
      />
    </figure>
  );
}

function Code({ children }: { children: string }) {
  return (
    <pre className="mt-4 rounded-md bg-plate p-3 font-mono text-mono-sm whitespace-pre-wrap">
      <code>{stripSqlComments(children).trim()}</code>
    </pre>
  );
}

const loadSql = capture.sql["003_load.sql"].replaceAll("\r\n", "\n");
const step = (name: string) => loadSql.split(`-- step: ${name}\n`)[1].split("-- step:")[0];

export const LockSql = () => <Code>{step("lock")}</Code>;
export const LoadSql = () => <Code>{`${step("close").trim()}\n\n${step("insert")}`}</Code>;
export const MatchSql = () => <Code>{step("match_rides")}</Code>;

export function Regroup() {
  const types = capture.zone_types;
  const by = (zone: string, rows: unknown) => counts(rows).map(([name, rides]) => [zone, name, rides] as Choice["rows"][number]);
  return (
    <RegroupPicker
      choices={[
        { value: "type1", label: "Overwrite (type 1)", rows: by("zone", types.type1_overwrite), says: "The old zone is gone, so every ride counts under the new one." },
        { value: "type2", label: "Add a version (type 2)", rows: by("zone at ride start", types.type2_at_ride_time), says: "Each ride counts under the zone the station had when the ride started." },
        { value: "type3", label: "Keep previous (type 3)", rows: [...by("current zone", types.type3_current), ...by("previous zone", types.type3_previous)], says: "Either column groups all five rides, but neither says which ride happened before the move." },
      ]}
    />
  );
}

export const Choices = () => (
  <Rows
    caption="Our choice for each station column"
    columns={["column", "choice", "why"]}
    rows={[
      ["opening date", "fixed", "A station opens once, so a different date goes to a person to check."],
      ["name", "type 1: overwrite", "A corrected name should show on old rides too."],
      ["capacity", "type 2: add a version", "How full a station was depends on its size at the time."],
      ["zone", "type 2: add a version", "A report can ask where the station was when the ride started."],
      ["depot", "type 3: keep the previous", "Staff ask which depot serves it now and which one did before."],
    ]}
  />
);

export function Depot() {
  const pair = (rows: unknown) => cells(rows)[0].slice(1);
  return (
    <Rows
      caption="Type 3 after two depot changes, from Depot A to B to C"
      columns={["change", "current depot", "previous depot"]}
      rows={[["A, then B", ...pair(capture.depot.a_to_b)], ["then C", ...pair(capture.depot.b_to_c)]]}
    />
  );
}

/** One captured row of each of our two layouts. */
export function Layouts() {
  const [, , zone] = cells(capture.layouts.current)[0].slice(1);
  const [, from, to, , oldZone] = cells(capture.layouts.history)[0];
  const [, start, then, now] = cells(capture.layouts.versioned_with_current)[0];
  return (
    <>
      <Rows
        caption="Layout A: current values in one table, history beside it"
        columns={["table", "station S1 row"]}
        rows={[["current", `zone ${zone}`], ["history", `${day(from)} to ${day(to)}, zone ${oldZone}`]]}
      />
      <Rows
        caption="Layout B: every version also carries the current value"
        columns={["valid_from", "zone", "current zone"]}
        rows={[[day(start), then, now]]}
      />
    </>
  );
}

export function Boundary() {
  const [[from]] = cells(capture.practice.boundary_ride_versions);
  return <p>{`In the run, a ride starting at 07-10 00:00:00 matched one version only: the one valid from ${day(from)}.`}</p>;
}

export function Reruns() {
  const { practice, conflict, lost_reply: lost, batch_rules: rules } = capture;
  return (
    <Rows
      caption="The same input, or an older one, arrives again"
      columns={["what arrives", "outcome"]}
      rows={[
        ["an older version of the station", practice.outcomes.resend_v2],
        ["the applied version again", practice.outcomes.resend_v4],
        ["same version, other content", conflict.outcome],
        ["lost reply, same batch sent again", lost.retry.status === "stored" && lost.unchanged ? "stored outcome returned, nothing written" : lost.retry.status],
        ["same batch ID, other content", rules.same_id_other_content.replace("_", " ")],
      ]}
    />
  );
}

export function Refusals() {
  const { late, delete: gone, fixed } = capture;
  const [, , reason] = cells(fixed.held)[0];
  return (
    <>
      <Rows
        caption="Changes the load holds back or treats with care"
        columns={["case", "what the run showed"]}
        rows={[
          ["dated at the current version's start", late.effective_time.outcome],
          ["a ride already loaded at or after it", late.loaded_ride.versioning_change],
          ["delete, then an older change", `${gone.outcomes[0]}, then ${gone.outcomes[1]}`],
          ["ride after the delete", `${cells(gone.ride_after_delete)[0][1]}, held`],
          ["opening date differs", `${fixed.outcome}, date kept and ${reason === "fixed_attribute" ? "held" : reason}`],
        ]}
      />
      <p>{`A name correction dated at the loaded ride's start, after the current version's start, was ${late.loaded_ride.name_change}, because it moves no version boundary.`}</p>
    </>
  );
}

export function Crash() {
  const c = capture.crash;
  return (
    <p>{`Stopped after the MERGE and before the INSERT, another session saw ${c.seen_after_crash.length} version, source version ${c.seen_source_version}, ${c.batch_recorded === 0 ? "no batch recorded" : "a recorded batch"}. Sent again, the batch was ${c.rerun} and left ${c.rows_after_rerun.length} versions.`}</p>
  );
}

export function Guards() {
  const c = capture.constraints;
  const refused = (r: { sqlstate: string; constraint: string }) => `refused, SQLSTATE ${r.sqlstate}, by ${r.constraint}`;
  const [station, ends, starts] = cells(c.planted_gap)[0];
  return (
    <Rows
      caption="What the table refuses, and what only a query finds"
      columns={["tried", "result"]}
      rows={[
        ["a second current row", refused(c.second_current)],
        ["an overlapping version", refused(c.overlap)],
        ["gap query on the loaded rows", `${c.gaps.length} gaps in ${c.rows_checked} rows`],
        ["a gap planted, then rolled back", `1 gap: ${station} ends ${day(ends)}, next starts ${day(starts)}`],
      ]}
    />
  );
}

export function Matches() {
  const { unmatched, malformed: bad } = capture.ride_match;
  return (
    <>
      <Rows
        caption="Two rides against a broken copy with overlapping versions"
        columns={["ride", "station keys matched"]}
        rows={cells(bad.keys_per_ride)}
      />
      <p>{`A plain inner join returned ${bad.inner_join_rows} rows for ${bad.staged_rides} rides, so a total looks right while one ride is missing and one is doubled. The load raised ${bad.load.replace("_", " ")} and wrote ${bad.facts_written} facts. A ride for an unknown station was held as ${cells(unmatched)[0][1]}.`}</p>
    </>
  );
}

export function Lock() {
  const { dimension_first: a, ride_first: b } = capture.lock;
  return (
    <Rows
      caption="One load holds the shared lock while the other starts and waits"
      columns={["holds the lock", "waits", "dimension outcome", "zone on the ride"]}
      rows={[["dimension load", "ride load", a.dimension, a.ride_zone], ["ride load", "dimension load", b.dimension, b.ride_zone]]}
    />
  );
}

export const Answer = () => (
  <Rows
    caption="Station S1 after the four changes and two resends"
    columns={["valid_from", "valid_to", "name", "capacity", "zone"]}
    rows={cells(capture.practice.rows).map(([from, to, name, capacity, zone]) => [day(from), day(to), name, capacity, zone])}
  />
);

export function Totals() {
  const p = capture.practice;
  const list = (rows: unknown) => counts(rows).map(([zone, rides]) => `${zone} ${rides}`).join(", ");
  return (
    <p>{`Resent version 2 is ${p.outcomes.resend_v2} and resent version 4 is ${p.outcomes.resend_v4}. At ride time: ${list(p.by_zone_at_ride)}. By current zone: ${list(p.by_current_zone)}.`}</p>
  );
}
