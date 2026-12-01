import type { ReactNode } from "react";
import { Board, BoardArrow, CodeBox, HeaderBox, MiniTable, type BoardDeckProps, type BoardProps } from "@/components/boards";
import estimate from "@/generated/estimate/iceberg-partition-evolution.json";
import orders from "./orders.json";
import type { Buckets } from "./scenes";
import { SIMULATED } from "@/components/proto/readouts/simulated";

const width = 288;
const [left, right] = [174, 538];

function panel(x: number, y: number, label: string, height: number, children: ReactNode, nextLabel?: string): BoardProps["panels"][number] {
  return {
    id: label, label, x, y, width, height, nextLabel,
    content: <HeaderBox width={width} height={height} title={[label]}>{children}</HeaderBox>,
  };
}

function Lines({ lines, y = 80 }: { lines: readonly string[]; y?: number }) {
  return lines.map((line, index) => <text key={line} x={14} y={y + index * 20}>{line}</text>);
}

const destinations = {
  spark: ["Partitioning expressions", "A compute partition for a task"],
  kafka: ["Record key", "An ordered log partition"],
  iceberg: ["Source column", "A transformed partition value"],
  delta: ["Partition or clustering columns", "Column groups or clustered files"],
} as const;

type System = { id: string; label: string; tables: string[] };

function Engines({ systems }: { systems: System[] }) {
  return (
    <Board title="Four meanings of partition" height={466}
      description="What each system uses to route data and the unit it produces."
      panels={systems.map(({ id, label, tables }, index) => {
        const [input, destination] = destinations[id as keyof typeof destinations];
        return panel(index % 2 ? right : left, index < 2 ? 64 : 256, label, 176,
          <MiniTable x={14} y={66} widths={[56, 204]} headers={["Step", "Meaning"]}
            rows={[
              { cells: ["Input", input] },
              { cells: ["Rule", tables.join(" ")] },
              { cells: ["Unit", destination] },
            ]} />);
      })} />
  );
}

function BucketComparison({ buckets }: { buckets: Buckets }) {
  const hotKey = "shipped";
  const comparisons = [4, 8].map((count) => {
    const status = buckets.views.find((view) => view.buckets === count && view.column === "status")!;
    const customer = buckets.views.find((view) => view.buckets === count && view.column === "customer_id")!;
    const empty = status.partitions.filter(({ rows }) => rows === 0).length;
    const hot = status.partitions.find(({ keys }) => keys.some(({ key }) => key === hotKey))!;
    const noteY = 108 + count * 24;
    return panel(count === 4 ? 356 : 692, 64, `bucket[${count}]`, noteY + 22, <>
      <MiniTable x={14} y={64} widths={[56, 93, 111]} headers={["Bucket", "status rows", "customer_id rows"]}
        rows={status.partitions.map(({ partition, rows }) => ({
          cells: [partition, rows, customer.partitions[partition].rows],
          highlight: partition === hot.partition,
        }))} />
      <Lines y={noteY} lines={[`status leaves ${empty} empty`]} />
    </>);
  });
  const hot = buckets.views.find(({ id }) => id === "status-4")!.partitions
    .find(({ keys }) => keys.some(({ key }) => key === hotKey))!;
  return (
    <Board title="Bucket skew and key choice" height={418}
      description="Iceberg bucket counts from the same orders with two partition transforms and two source columns."
      panels={[
        panel(20, 64, "Iceberg bucket transform", 224, <>
          <CodeBox x={14} y={66} width={260} lines={["h = Murmur3_x86_32(value, seed=0)", "bucket = (h & 0x7fffffff) % N"]} />
          <Lines y={136} lines={[
            `${hot.rows} of ${buckets.rows} rows in one status bucket.`,
            `${hot.keys.find(({ key }) => key === hotKey)!.rows} rows have status ${hotKey}.`,
            "The same value hashes together.",
            "customer_id fills every bucket.",
          ]} />
        </>),
        ...comparisons,
      ]} />
  );
}

const [earlier, later] = orders;
const routing = (
  <Board title="Kafka expansion and Spark shuffle" height={446}
    description="A possible Kafka key remap after a partition is added and a Spark shuffle that groups rows by key."
    footnote={SIMULATED}
    panels={[
      panel(left, 64, "Kafka before expansion", 154, <Lines lines={[
        `Producer key ${earlier.customer_id}`,
        `Earlier event ${earlier.order_id}`,
        "Hash routes to log A.",
        "Order holds within that log.",
      ]} />, "Expand"),
      panel(right, 64, "Kafka after expansion", 154, <Lines lines={[
        `Same key ${later.customer_id}`,
        `Later event ${later.order_id}`,
        "Hash may route to log B.",
        "The earlier record stays in log A.",
      ]} />),
      panel(left, 246, "Spark input partitions", 154, <Lines lines={[
        `Input A  ${earlier.order_id}`,
        `Input B  ${later.order_id}`,
        `Both rows carry ${earlier.customer_id}.`,
      ]} />, "Shuffle"),
      panel(right, 246, "Spark after repartition", 154, <Lines lines={[
        `Output key ${earlier.customer_id}`,
        `${earlier.order_id} and ${later.order_id} together`,
        "Shuffle can copy rows across workers.",
      ]} />),
    ]}
    wires={[
      { id: "expansion", points: [[left + width, 142], [right, 142]] },
      { id: "shuffle", points: [[left + width, 324], [right, 324]] },
    ]} />
);

const day = estimate.estimates.find(({ id }) => id === "day_partition")!;
const month = estimate.estimates.find(({ id }) => id === "month_partition")!;
const layouts = (
  <Board title="Iceberg evolution and Delta clustering" height={552}
    description="One Iceberg query can plan files under two partition specs. Delta OPTIMIZE clusters incrementally. The sizing example uses assumed inputs."
    panels={[
      panel(left, 64, "Iceberg split planning", 192, <>
        <text x={144} y={80} textAnchor="middle">One query plans both specs</text>
        <BoardArrow points={[[144, 92], [74, 130]]} axis="y" />
        <BoardArrow points={[[144, 92], [214, 130]]} axis="y" />
        <CodeBox x={14} y={132} width={120} lines={["Earlier spec", "Old files stay"]} />
        <CodeBox x={154} y={132} width={120} lines={["Current spec", "New writes"]} />
      </>),
      panel(right, 64, "Delta liquid clustering", 192, <Lines lines={[
        "Choose clustering columns.",
        "OPTIMIZE clusters incrementally.",
        "Change the clustering columns.",
        "Later writes use the new layout.",
        "Existing data stays in place.",
      ]} />),
      panel(left, 280, "Choose for the workload", 226, <MiniTable x={14} y={66} widths={[130, 130]}
        headers={["Workload", "Candidate"]} rowHeight={40} rows={[
          { cells: [["Iceberg time filters"], ["Time transform"]] },
          { cells: [["Delta stable filters"], ["Partition column", "with enough data"]] },
          { cells: [["Delta skew or", "changing filters"], ["Liquid clustering"]] },
        ]} />),
      panel(right, 280, "Delta sizing example", 226, <>
        <Lines lines={[
          `Assume ${day.inputs.table_bytes! / 1e9} GB spread evenly.`,
          "Guidance: at least 1 GB per partition.",
        ]} />
        <MiniTable x={14} y={120} widths={[150, 110]} headers={["Split", "Per partition"]} rowHeight={32} rows={[
          { cells: [`Day · ${day.inputs.days} values`, `${(day.value / 1e6).toFixed(0)} MB`] },
          { cells: [`Month · ${month.inputs.months} values`, `${(month.value / 1e9).toFixed(2)} GB`] },
        ]} />
      </>),
    ]} />
);

export function partitionBoards(systems: System[], buckets: Buckets): BoardDeckProps["boards"] {
  return [
    { id: "engines", label: "Four engines", caption: "Spark partitions compute work, Kafka partitions an ordered log, and the table formats organize stored data.", content: <Engines systems={systems} /> },
    { id: "buckets", label: "Bucket skew", caption: "Adding buckets leaves the hot status value together. Customer IDs reach every bucket in this capture.", content: <BucketComparison buckets={buckets} /> },
    { id: "routing", label: "Kafka and Spark", caption: "A Kafka key remap can split ordering across logs. Spark repartitioning regroups rows and can move them over the network.", content: routing },
    { id: "layouts", label: "Table layouts", caption: "Iceberg plans old and new specs together. Delta liquid clustering updates the layout incrementally with OPTIMIZE.", content: layouts },
  ];
}
