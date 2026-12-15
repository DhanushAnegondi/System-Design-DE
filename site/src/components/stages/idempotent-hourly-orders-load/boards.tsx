// The question's static boards. Server only: every value is read from a committed capture or estimate.
import type { ReactNode } from "react";
import type { ArchIconName } from "@/components/icons/brand-icon";
import { Board, CodeBox, HeaderBox, MiniTable, type BoardDeckProps, type BoardProps } from "@/components/boards";
import checks from "@/generated/checks/orders.json";
import scale from "@/generated/estimate/orders-scale.json";
import estimate from "@/generated/estimate/orders.json";
import loads from "@/generated/traces/question-loads.json";
import idem1 from "@/generated/verify/idempotent/load_0001.json";
import idem2 from "@/generated/verify/idempotent/load_0002.json";
import idem3 from "@/generated/verify/idempotent/load_0003_run1.json";
import idemRerun from "@/generated/verify/idempotent/load_0003_run2.json";
import idemFill from "@/generated/verify/idempotent/backfill.json";
import naive1 from "@/generated/verify/naive/load_0001.json";
import naive2 from "@/generated/verify/naive/load_0002.json";
import naive3 from "@/generated/verify/naive/load_0003_run1.json";
import naiveRerun from "@/generated/verify/naive/load_0003_run2.json";
import naiveFill from "@/generated/verify/naive/backfill.json";
import meta1 from "@/generated/views/captured/extract/load_0001.meta.json";
import meta2 from "@/generated/views/captured/extract/load_0002.meta.json";
import meta3 from "@/generated/views/captured/extract/load_0003.meta.json";

const width = 288;
const [left, middle, right] = [20, 356, 692];

function panel(x: number, label: string, children: ReactNode, nextLabel?: string, icon?: ArchIconName): BoardProps["panels"][number] {
  const height = 268;
  return {
    id: label, label, x, y: 64, width, height, nextLabel,
    content: <HeaderBox width={width} height={height} title={[label]} icon={icon}>{children}</HeaderBox>,
  };
}

function Lines({ lines, y = 74 }: { lines: readonly string[]; y?: number }) {
  return lines.map((line, i) => <text key={i} x={12} y={y + i * 18}>{line}</text>);
}

/** Two arrows between the three panels of a board. */
function wires(y: number): BoardProps["wires"] {
  return [
    { id: "a", points: [[308, y], [356, y]] },
    { id: "b", points: [[644, y], [692, y]] },
  ];
}

const number = (n: number) => n.toLocaleString("en-US");
const money = (amount: string) => Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2 });
const clock = (stamp: string) => stamp.slice(11, 19);
const read = (from: { estimates: { id: string; value: number }[] }, id: string) => from.estimates.find((e) => e.id === id)!.value;

const architecture = (
  <Board
    title="Hourly load: two write paths" height={392}
    description="An hourly schedule drives a Postgres export of changed orders to CSV. PyIceberg then merges it into db.orders, or the naive load appends it to db.orders_naive."
    panels={[
      panel(left, "Source and schedule", <>
        <Lines lines={["Airflow cron data-interval timetable", "(proposed) passes each", "completed hour to the extract."]} />
        <CodeBox x={12} y={134} width={264} payload lines={["public.orders (Postgres)", "one row per order_id", "a trigger sets updated_at"]} />
        <Lines y={226} lines={["Money is numeric, times are UTC."]} />
      </>, "Export", "airflow"),
      panel(middle, "Extract to CSV", <>
        <CodeBox x={12} y={68} width={264} lines={["copy (select ... from public.orders", "  where updated_at in [from, to))", "to stdout with (format csv)"]} />
        <CodeBox x={12} y={140} width={264} payload lines={[meta1, meta2, meta3].map((m) => `${m.load_id}: ${m.row_count} rows`)} />
        <Lines y={226} lines={[`load_0003 starts ${meta3.overlap_minutes} min early.`, "The end of a window is exclusive."]} />
      </>, "Load", "postgres"),
      panel(right, "PyIceberg load", <>
        <Lines lines={["Idempotent: db.orders"]} />
        <CodeBox x={12} y={84} width={264} lines={["first load: upsert too", "later: upsert newer rows by key", "backfill: overwrite, mark excluded"]} />
        <Lines y={164} lines={["Naive: db.orders_naive"]} />
        <CodeBox x={12} y={174} width={264} payload lines={["every load: append"]} />
        <Lines y={226} lines={["A commit swaps the metadata", "pointer, so readers see all or none."]} />
      </>, undefined, "python"),
    ]}
    wires={wires(200)}
  />
);

const sizing = (
  <Board
    title="Requirements, grain, sizing" height={392}
    description="The functional and freshness requirements, the grain and key of both tables, and arithmetic from assumed volumes."
    panels={[
      panel(left, "Requirements (assumed)", <Lines lines={[
        "Load new and changed orders hourly.",
        "One row per order_id.",
        "A rerun changes nothing.",
        "Backfill one day with a new rule.",
        "Keep old versions a few days.",
        "Fresh to one load plus its run time.",
        "No order stored twice.",
        "Queries run while a load runs.",
        "Pick up late updates.",
      ]} />),
      panel(middle, "Grain and schema", <>
        <MiniTable x={12} y={64} widths={[80, 184]} headers={["", "Contract"]} rows={[
          { cells: ["source", "public.orders, current"] },
          { cells: ["target", "db.orders, latest"] },
          { cells: ["key", "order_id"], highlight: true },
          { cells: ["partition", "day(placed_at)"] },
          { cells: ["money", "numeric"] },
          { cells: ["times", "timestamptz, UTC"] },
          { cells: ["lineage", "_load_id, _extracted_at"] },
          { cells: ["flag", "counted"] },
        ]} />
      </>),
      panel(right, "Sizing arithmetic", <Lines lines={[
        `${number(read(estimate, "change_rows_per_day") / 3)} orders/day × 3 changes`,
        `= ${number(read(estimate, "change_rows_per_day"))} change rows/day`,
        `mean hour: ${number(read(estimate, "rows_per_hour_mean"))} rows`,
        `peak hour (×3): ${number(read(estimate, "rows_per_hour_peak"))} rows`,
        `${read(estimate, "change_volume_proxy_at_assumed_parquet_row_size") / 1e6} MB/day at 120 B a row`,
        `${read(estimate, "data_files_per_day")} data files a day: compact`,
        `${read(estimate, "snapshots_per_day")} snapshots a day`,
        `${read(estimate, "snapshots_retained")} kept for 7 days: expire`,
      ]} />),
    ]}
  />
);

const late = naiveRerun.results["030_diff_source"].find((r) => r.order_id === "ord_4821" && r.status === "refunded")!;
const merged = loads.steps.find((s) => s.id === "load-0003-run1-commit")!.checks!;
const count = (name: string) => merged.find((c) => c.name === name)!.actual;

const recovery = (
  <Board
    title="Late commits and recovery" height={392}
    description="A change committed after a window was read can be missed, so the next window starts early and the merge makes rereading safe."
    panels={[
      panel(left, "The gap", <>
        <Lines lines={["Example times:"]} />
        <CodeBox x={12} y={86} width={264} lines={["00:59:58  T1 changes an order", "01:00:00  extract reads: unseen", "01:00:03  T1 commits"]} />
        <Lines y={170} lines={["The row still says 00:59:58, so a", "window from 01:00:00 misses it."]} />
      </>, "Overlap"),
      panel(middle, "Overlap", <>
        <CodeBox x={12} y={68} width={264} payload lines={[
          `window ${clock(meta3.window.from)} to ${clock(meta3.window.to)}`,
          `starts ${meta3.overlap_minutes} min before the cutoff`,
          `${late.order_id} ${late.status}`,
          `updated_at ${clock(late.updated_at)}`,
        ]} />
        <Lines y={166} lines={[
          `Merge: ${count("rows_updated")} updated, ${count("rows_inserted")} inserted.`,
          "Keep the newest row per order_id,",
          "drop rows no newer than the table's,",
          "skip the write if none are left.",
        ]} />
      </>, "Recover"),
      panel(right, "Recovery paths", <>
        <Lines lines={[
          "Rerun: same file again,",
          "nothing newer, no snapshot written.",
          "Backfill: overwrite the day;",
          "excluded orders stay, marked.",
        ]} />
        <CodeBox x={12} y={150} width={264} lines={["Crash after commit, before progress", "is saved (proposed):", "replay the kept batch with a merge."]} />
        <Lines y={236} lines={["Run one writer per day of data."]} />
      </>),
    ]}
    wires={wires(200)}
  />
);

type Verify = typeof idem1;
const steps = ["load_0001", "load_0002", "load_0003", "rerun", "backfill"];
const naive = [naive1, naive2, naive3, naiveRerun, naiveFill] as Verify[];
const idempotent = [idem1, idem2, idem3, idemRerun, idemFill] as Verify[];
const total = (v: Verify) => v.results["010_totals"][0];

function compare(x: number, label: string, pick: (v: Verify) => number, notes: readonly string[]) {
  return panel(x, label, <>
    <MiniTable x={12} y={64} widths={[88, 88, 88]} headers={["after", "naive", "idempotent"]}
      rows={steps.map((step, i) => ({ cells: [step, pick(naive[i]), pick(idempotent[i])], highlight: step === "rerun" }))} />
    <Lines y={226} lines={notes} />
  </>);
}

const outcomes = (
  <Board
    title="Naive vs idempotent" height={392}
    description="Counted rows, duplicate keys and the row diff after each load, rerun and backfill for both write paths, with money after rerun and backfill."
    panels={[
      compare(left, "Rows that count", (v) => total(v).row_count, [
        `Rerun money: ${money(total(naive[3]).amount)} naive,`,
        `${money(total(idempotent[3]).amount)} idempotent.`,
        `Backfill: ${money(total(naive[4]).amount)} / ${money(total(idempotent[4]).amount)}`,
      ]),
      compare(middle, "Duplicate keys (020)", (v) => v.results["020_duplicate_keys"].length, [
        "Pass means zero rows returned.",
        "Both loads read a file holding",
        "ord_5012 twice (050, expected).",
      ]),
      compare(right, "Row diff (030)", (v) => v.results["030_diff_source"].length, [
        "The 6 after backfill are expected:",
        "quick cancellations the new rule",
        "no longer counts, kept and marked.",
      ]),
    ]}
  />
);

const signed = (n: number | null) => (n === null ? "-" : n > 0 ? `+${n}` : String(n));

const snapshots = (
  <Board
    title="Snapshot log, false alert" height={392}
    description="The snapshots left after expiry. A rule that alerts on any row drop fires on the delete half of every overwrite: the backfill's here, and each updating upsert's."
    panels={[
      panel(left, "Snapshot log", <>
        <MiniTable x={12} y={64} widths={[104, 80, 80]} headers={["operation", "total", "change"]}
          rows={checks.snapshots.rows.map((r) => ({ cells: [r.operation, r.total, signed(r.change)], highlight: (r.change ?? 0) < 0 }))} />
        <Lines y={226} lines={["Oldest kept snapshot first."]} />
      </>, "Alert"),
      panel(middle, "Row-drop alert", <g data-sql>
        <CodeBox x={12} y={64} width={264} lines={checks.row_drops.sql.trimEnd().split("\n")} />
      </g>, "Read"),
      panel(right, "What it means", <Lines lines={[
        ...checks.row_drops.rows.map((r) => `Fires here: ${r.operation}, ${signed(r.change)} rows,`),
        "the delete half of the backfill.",
        "Each updating upsert drops rows",
        "too. Both are false alarms: judge",
        "the snapshot a commit leaves.",
        "A quiet rerun writes no snapshot,",
        "so this log cannot show a dead job.",
        "Proposed: a run table; alert on the",
        "last success's age and failed hours.",
      ]} />),
    ]}
    wires={wires(180)}
  />
);

const production = (
  <Board
    title="100 times the volume" height={392}
    description="At a hundred times the orders, hourly polling is replaced by change capture, Kafka and a streaming writer into Iceberg."
    panels={[
      panel(left, "Load (assumed inputs)", <Lines lines={[
        `${number(read(scale, "change_rows_per_day"))} change rows/day`,
        `average: ${number(read(scale, "rows_per_second_mean"))} rows/s`,
        `peak: ${number(read(scale, "rows_per_second_peak"))} rows/s`,
        `${read(scale, "change_bytes_per_day") / 1e9} GB/day (proxy at 120 B)`,
      ]} />, "Capture"),
      panel(middle, "Stream, do not poll", <>
        <CodeBox x={12} y={68} width={264} payload lines={["Postgres WAL", "-> log capture service", "-> Kafka, keyed by order_id", "-> Flink upsert", "-> Iceberg v2 table"]} />
        <Lines y={180} lines={["Deletes are in the log; a poll", "on updated_at cannot see them."]} />
      </>, "Operate"),
      panel(right, "Expected duties", <Lines lines={[
        "Upsert key: (order_id, placed_at)",
        "on a table partitioned by day.",
        "Commits follow checkpoints.",
        "Compact small files.",
        "Watch the replication slot's WAL.",
        "Schedule duplicate and diff checks.",
        "Not covered: how deletes reach",
        "the Iceberg table.",
      ]} />),
    ]}
    wires={wires(200)}
  />
);

export const hourlyBoards: BoardDeckProps["boards"] = [
  { id: "architecture", label: "Architecture", caption: "Both loads read the same extract files; only the write differs.", content: architecture },
  { id: "sizing", label: "Sizing", caption: "Agree on the needs and on what one row is, then do the arithmetic from stated assumptions.", content: sizing },
  { id: "recovery", label: "Failure and recovery", caption: "Start each window a little early, and make the load safe to repeat.", content: recovery },
  { id: "outcomes", label: "Naive vs idempotent", caption: "Appending stores every extract again; the merge keeps one row per order.", content: outcomes },
  { id: "snapshots", label: "Observability", caption: "A negative change between snapshots is not always lost data.", content: snapshots },
  { id: "scale", label: "Production scale", caption: "At 100 times the volume, switch from hourly polling to change capture and streaming.", content: production },
];
