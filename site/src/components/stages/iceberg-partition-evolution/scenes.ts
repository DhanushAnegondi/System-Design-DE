// What each animation shows: rows, the places they can be, and where each row is in each frame.
// The Iceberg scene is computed (scripts/bucket_orders.py). The other three are illustrations of what the cited
// docs say; which partition or file a row gets there is chosen for the drawing, and each says so on screen.
import type { Trace } from "@/player/types";

export type Item = { id: string; label?: string };
/**
 * One container. A `source` sits above and the rows leave it; every other zone is a labelled bin they land in.
 * `short` is the name under a narrow container (else `label`), `sub` a second line under it, `result` the sentence
 * shown after the rows arrive.
 */
export type Zone = { id: string; label: string; short?: string; sub?: string; source?: boolean; hot?: boolean; result?: string };
export type Frame = {
  id: string;
  title: string;
  /** One or two plain sentences: what the movement shows. */
  text: string;
  zones: Zone[];
  /** Item id to zone id. An item left out is not on screen yet. */
  at: Record<string, string>;
  mark?: string[];
  /** One line under the containers: what the short names count. */
  group?: string;
};
/** `table` holds each item's real values, for a source drawn as a table whose items are too many to name. */
export type Scene = {
  id: string;
  name: string;
  /** Its records are made up for the drawing, not from a run. */
  simulated?: boolean;
  note: string;
  items: Item[];
  table?: { columns: string[]; rows: string[][] };
  frames: Frame[];
};

export type Buckets = {
  engine: string;
  rows: number;
  script: string;
  command: string;
  orders: string[][]; // [customer_id, status]
  views: {
    id: string;
    column: string;
    buckets: number;
    partitions: { partition: number; rows: number; keys: { key: string; rows: number }[] }[];
  }[];
};

export function iceberg(data: Buckets): Scene {
  const items = data.orders.map((_, i) => ({ id: `o${i}` }));
  const view = (id: string) => {
    const found = data.views.find((v) => v.id === id);
    if (!found) throw new Error(`no bucket view ${id}`);
    return found;
  };
  // The busiest customer: the rows to follow while the key is customer_id.
  const counts = new Map<string, number>();
  for (const [customer] of data.orders) counts.set(customer, (counts.get(customer) ?? 0) + 1);
  const [busiest, busiestRows] = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  const status = new Map<string, number>();
  for (const [, s] of data.orders) status.set(s, (status.get(s) ?? 0) + 1);
  const [common, commonRows] = [...status].sort((a, b) => b[1] - a[1])[0];
  const mark = (column: number, key: string) => data.orders.flatMap((o, i) => (o[column] === key ? [`o${i}`] : []));
  const byCustomer = mark(0, busiest);
  const byStatus = mark(1, common);

  const table: Zone = { id: "table", label: "orders table", source: true };
  const bin = (i: number): Zone => ({ id: `p${i}`, label: `bucket ${i}`, short: `${i}` });
  const empty = (n: number) => Array.from({ length: n }, (_, i) => bin(i));
  // Rows of a view: where every order goes, and each lane's count, keys and whether it is hot.
  const placed = (id: string) => {
    const v = view(id);
    const column = v.column === "customer_id" ? 0 : 1;
    const of = new Map(v.partitions.flatMap((p) => p.keys.map((k) => [k.key, p.partition] as const)));
    const keys = v.partitions.reduce((n, p) => n + p.keys.length, 0);
    return {
      group: `bucket number, from a hash of ${v.column}`,
      zones: [
        table,
        ...v.partitions.map((p) => {
          // Key names only where they are few enough to read; hot is more than twice an even share.
          const names = keys <= 8 && p.keys.length ? ` (${p.keys.map((k) => k.key).join(", ")})` : "";
          const hot = p.rows > (2 * data.rows) / v.buckets;
          const result = p.rows && (names || hot) ? `: ${p.rows} orders${names}${hot ? ", hot" : ""}` : undefined;
          return { ...bin(p.partition), hot, result };
        }),
      ],
      at: Object.fromEntries(data.orders.map((o, i) => [`o${i}`, `p${of.get(o[column])}`])),
    };
  };
  const largest = (id: string) => Math.max(...view(id).partitions.map((p) => p.rows));
  const unused = view("status-8").partitions.filter((p) => !p.rows).length;

  return {
    id: "iceberg",
    name: "Iceberg bucket transform",
    note: "Generated orders. Each moving mark stands for up to 10 of them; the counts are exact. This is Iceberg's bucket transform, not Kafka's or Spark's hash. Hot means more than twice an even share.",
    items,
    table: { columns: ["customer_id", "status"], rows: data.orders },
    frames: [
      {
        id: "table",
        title: "One table, no partitions",
        text: `All ${data.rows} orders sit together. The highlighted rows belong to one customer, ${busiest}.`,
        group: "bucket number, empty so far",
        zones: [table, ...empty(4)],
        at: Object.fromEntries(items.map((i) => [i.id, "table"])),
        mark: byCustomer,
      },
      {
        id: "customer-4",
        title: "Rows leave for 4 buckets",
        text: `Iceberg hashes each row's customer_id, clears the hash's sign bit so it is not negative, then takes the remainder after dividing by 4: that number is the row's bucket. All ${busiestRows} rows of ${busiest} land in the same one.`,
        ...placed("customer-4"),
        mark: byCustomer,
      },
      {
        id: "status-4",
        title: "A skewed key piles up",
        text: `The same rows, keyed by status. ${commonRows} orders are ${common}, so one bucket receives ${largest("status-4")} of ${data.rows}.`,
        ...placed("status-4"),
        mark: byStatus,
      },
      {
        id: "status-8",
        title: "More partitions do not split a key",
        text: `With 8 buckets one still holds ${largest("status-8")} rows and ${unused} receive nothing. Change the key, not the count.`,
        ...placed("status-8"),
        mark: byStatus,
      },
      {
        id: "customer-8",
        title: "A key with many values spreads",
        text: `customer_id into 8 buckets: each of the 4 earlier buckets splits across two. The largest still holds ${largest("customer-8")}, so check the spread.`,
        ...placed("customer-8"),
        mark: byCustomer,
      },
    ],
  };
}

// Items named by key and send order: a1 is the first event of key A.
const events = (...labels: string[]): Item[] => labels.map((label) => ({ id: label.toLowerCase(), label }));
const put = (zone: string, ...labels: string[]) => Object.fromEntries(labels.map((l) => [l.toLowerCase(), zone]));

const producer: Zone = { id: "producer", label: "producer, in send order", source: true };
const partition = (i: number): Zone => ({ id: `p${i}`, label: `partition ${i}`, short: `${i}` });
const three = [producer, partition(0), partition(1), partition(2)];
const sent = { ...put("p0", "A1", "A2", "A3"), ...put("p1", "B1", "B2"), ...put("p2", "C1") };

export const kafka: Scene = {
  id: "kafka",
  simulated: true,
  name: "Kafka key to partition",
  note: "Letters are keys, numbers are send order. Which partition a key gets is chosen for the drawing.",
  items: events("A1", "B1", "A2", "C1", "B2", "A3", "A4"),
  frames: [
    {
      id: "send",
      title: "Events wait at the producer",
      text: "Each event carries a key. The default producer hashes the key to choose a partition.",
      group: "topic partition",
      zones: three,
      at: put("producer", "A1", "B1", "A2", "C1", "B2", "A3"),
    },
    {
      id: "first",
      title: "The same key goes to the same partition",
      text: "A1 and A2 land in one partition, in the order they were written. B1 has another key and is drawn elsewhere.",
      group: "topic partition",
      zones: three,
      at: { ...put("p0", "A1", "A2"), ...put("p1", "B1"), ...put("producer", "C1", "B2", "A3") },
      mark: ["a1", "a2"],
    },
    {
      id: "rest",
      title: "Order holds inside a partition",
      text: "A consumer of partition 0 reads A1, A2, A3 in that order. Nothing orders them against B or C in other partitions.",
      group: "topic partition",
      zones: three,
      at: sent,
      mark: ["a1", "a2", "a3"],
    },
    {
      id: "grow",
      title: "Adding a partition can move a key",
      text: "A4 may be routed to the new partition. Key A is then in two logs, and the earlier events are not moved.",
      group: "topic partition",
      zones: [...three, { ...partition(3), label: "partition 3, added later", short: "partition 3", sub: "added" }],
      at: { ...sent, ...put("p3", "A4") },
      mark: ["a1", "a2", "a3", "a4"],
    },
  ],
};

const inputs: Zone[] = [1, 2, 3].map((i) => ({ id: `in${i}`, label: `input partition ${i}`, short: `input ${i}`, source: true }));
const outputs: Zone[] = [0, 1, 2].map((i) => ({ id: `out${i}`, label: `after the shuffle, partition ${i}`, short: `${i}` }));
const mixed = { ...put("in1", "A1", "B1", "C1"), ...put("in2", "B2", "A2", "A3"), ...put("in3", "C2", "A4", "B3") };

export const spark: Scene = {
  id: "spark",
  simulated: true,
  name: "Spark shuffle",
  note: "Letters are keys. Which output partition a key gets is chosen for the drawing.",
  items: events("A1", "B1", "C1", "B2", "A2", "A3", "C2", "A4", "B3"),
  frames: [
    {
      id: "before",
      title: "Each input partition holds a mix",
      text: "Rows with one key are spread over several partitions, and each partition is one task's work.",
      group: "partition after the shuffle",
      zones: [...inputs, ...outputs],
      at: mixed,
      mark: ["a1", "a2", "a3", "a4"],
    },
    {
      id: "shuffle",
      title: "The shuffle brings a key together",
      text: "Rows are redistributed by key, usually across executors and machines, which makes it costly. The busiest key now makes the largest task.",
      group: "partition after the shuffle",
      zones: [...inputs, ...outputs],
      at: { ...put("out0", "A1", "A2", "A3", "A4"), ...put("out1", "B1", "B2", "B3"), ...put("out2", "C1", "C2") },
      mark: ["a1", "a2", "a3", "a4"],
    },
  ],
};

// Eight rows, named by customer and day: "a Mon" is a row of customer a written for Monday.
const written: Item[] = ["a Mon", "b Mon", "c Mon", "d Mon", "a Tue", "e Tue", "b Tue", "f Tue", "a Wed", "c Wed"].map(
  (label, i) => ({ id: `r${i}`, label }),
);
const rows = (zones: string[]) => Object.fromEntries(zones.map((zone, i) => [`r${i}`, zone]));
const file = (i: number, sub?: string): Zone => ({ id: `f${i}`, label: `file ${i}${sub ? `, ${sub}` : ""}`, short: `file ${i}`, sub });
const ofA = ["r0", "r4"];
const optimised = rows(["f3", "f3", "f4", "f4", "f3", "f4", "f3", "f4"]);

export const delta: Scene = {
  id: "delta",
  simulated: true,
  name: "Delta partitioning and liquid clustering",
  note: "Letters are customers. Which file a row ends in is chosen for the drawing.",
  items: written,
  frames: [
    {
      id: "day",
      title: "Partitioned by day",
      text: "Traditional partitioning groups rows by the value of the partition column: here, one partition per day.",
      zones: [{ id: "mon", label: "day=Mon" }, { id: "tue", label: "day=Tue" }],
      group: "one partition per day",
      at: rows(["mon", "mon", "mon", "mon", "tue", "tue", "tue", "tue"]),
      mark: ofA,
    },
    {
      id: "customer",
      title: "Partitioned by customer",
      text: "A column with many values gives many small partitions. The docs advise against partitioning on a very high cardinality column.",
      zones: ["a", "b", "c", "d", "e", "f"].map((c) => ({ id: c, label: `customer=${c}`, short: c })),
      group: "one partition per customer",
      at: rows(["a", "b", "c", "d", "a", "e", "b", "f"]),
      mark: ofA,
    },
    {
      id: "written",
      title: "Liquid clustering: no partition per value",
      text: "Cluster by customer instead of partitioning. Here the rows are written and not yet clustered.",
      zones: [file(1), file(2)],
      at: rows(["f1", "f1", "f1", "f1", "f2", "f2", "f2", "f2"]),
      mark: ofA,
    },
    {
      id: "optimize",
      title: "OPTIMIZE clusters the data",
      text: "OPTIMIZE rewrites what it needs to so that rows are clustered by customer. It works incrementally.",
      zones: [file(3), file(4)],
      at: optimised,
      mark: ofA,
    },
    {
      id: "change",
      title: "Change the clustering column",
      text: "Cluster by day from now on: later writes and OPTIMIZE use it. Plain OPTIMIZE leaves existing clustered files; OPTIMIZE FULL reclusters them.",
      zones: [file(3, "unchanged"), file(4, "unchanged"), file(5, "new, by day")],
      at: { ...optimised, r8: "f5", r9: "f5" },
      mark: ["r8", "r9"],
    },
  ],
};

/** The player's trace for a scene: one step per frame after the first. */
export function sceneTrace(scene: Scene): Trace {
  const state = { files: {}, pointers: {}, rows: {} };
  return {
    schema: "sdde.trace/1", id: scene.id, case: "orders", title: scene.name,
    engine: [], captured: { at: "", script: "", command: "", inputs: [], sha256: {} },
    phases: [{ id: "layout", label: "Placement" }], initial: state, final: state,
    steps: scene.frames.slice(1).map((f, index) => ({
      id: f.id, index, title: f.title, caption: f.text, phase: "layout", diff: { files: [], pointers: [], rows: [] },
    })),
  } as unknown as Trace;
}
