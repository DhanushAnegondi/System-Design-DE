// The static boards of the Kafka page (docs/plan/13 section 1). Every value comes from the committed capture;
// the connected-systems board names what usually sits around a topic and says what can connect to it.
import { Board, CodeBox, HeaderBox, JsonPayloadBox, MiniTable, type BoardDeckProps, type BoardProps } from "@/components/boards";
import type { ArchIconName } from "@/components/icons/brand-icon";
import capture from "@/generated/kafka/kafka-partitions-offsets-groups.json";
import { orders, outcomes, PARTS, pending } from "./scenes";

const run = capture.runs.process_then_commit;
const broker = run.broker.before_kill;
const { name: topic, partitions, partitioner } = capture.topic;
const example = orders.find(({ order_id }) => order_id === pending)!;
const { partition, offset, ...payload } = example;
const members = ["a", "b"] as const;
const upper = (member: string) => member.toUpperCase();
const counts = PARTS.map((p) => orders.filter((o) => o.partition === p).length);
const sameKey = orders.filter((o) => o.customer_id === orders[0].customer_id);

/** Centred lines of a panel. */
const Lines = ({ x, y, lines, bold }: { x: number; y: number; lines: readonly string[]; bold?: boolean }) =>
  lines.map((line, i) => (
    <text key={i} x={x} y={y + i * 18} textAnchor="middle" fontWeight={bold ? 600 : undefined}>
      {line}
    </text>
  ));

const memberY = { a: 190, b: 380 };
const partitionY = (p: number) => 164 + p * 118;
const producerCode = ["producer.produce(", `  "${topic}",`, "  key=order[", '    "customer_id"],', "  value=json.dumps(", "    order))"];

const architecture: BoardProps["panels"] = [
  {
    id: "producer", label: "Producer: Orders service", nextLabel: "Produce", x: 16, y: 64, width: 200, height: 450,
    content: (
      <HeaderBox width={200} height={450} title={["PRODUCER:", "Orders service"]} icon="service">
        <CodeBox x={10} y={66} width={180} lines={producerCode} />
        <JsonPayloadBox x={10} y={198} width={180} value={payload} />
        <Lines x={100} y={354} lines={[`key ${example.customer_id}`, `lands in partition ${partition}`]} />
      </HeaderBox>
    ),
  },
  {
    id: "topic", label: "Topic: orders", nextLabel: "Consume", x: 288, y: 64, width: 312, height: 450,
    content: (
      <HeaderBox width={312} height={450} title={[`TOPIC: ${topic}`, `${partitions} partitions`]} icon="kafka" muted>
        {broker.map(({ partition: p, committed, log_end, lag }) => {
          const y = partitionY(p) - 64;
          return (
            <g key={p}>
              <text x={12} y={y - 31} fontWeight={600}>partition {p}</text>
              {orders.filter((o) => o.partition === p).map((o) => (
                <MiniTable
                  key={o.order_id} x={12 + o.offset * 74} y={y - 23}
                  widths={[70]} headers={[`offset ${o.offset}`]} headerHeight={15} rowHeight={31}
                  rows={[{ cells: [[o.order_id, o.amount]], highlight: o.order_id === example.order_id }]}
                />
              ))}
              <text x={12} y={y + 39} fontSize={10}>{`committed ${committed}, log end ${log_end}, lag ${lag}`}</text>
            </g>
          );
        })}
      </HeaderBox>
    ),
  },
  {
    id: "group", label: "Consumer group: billing", x: 760, y: 64, width: 224, height: 450,
    content: (
      <HeaderBox width={224} height={450} title={["CONSUMER GROUP:", run.group]} icon="service">
        {members.map((member) => (
          <g key={member} transform={`translate(10 ${memberY[member] - 116})`} textAnchor="middle">
            <rect width={204} height={104} rx={6} fill="var(--s-code)" stroke="var(--s-ink)" strokeWidth={1.25} />
            <text x={102} y={22} fontWeight={600}>CONSUMER {upper(member)}</text>
            <text x={102} y={42}>owns partition {run.assignments.before[member].join(" and ")}</text>
            <text x={102} y={68} fontSize={10}>message = consumer.poll(0.1)</text>
            <text x={102} y={86} fontSize={10}>consumer.commit(offsets=[tp])</text>
          </g>
        ))}
        <Lines x={112} y={402} lines={[`auto commit is ${capture.group.enable_auto_commit ? "on" : "off"}:`, "process, then commit"]} />
      </HeaderBox>
    ),
  },
];

const architectureWires: NonNullable<BoardProps["wires"]> = [
  { id: "produce", points: [[216, partitionY(partition)], [288, partitionY(partition)]], label: { text: "Produce", at: [252, partitionY(partition) + 17] } },
  ...members.flatMap((member) => run.assignments.before[member].map((p, i, assignment) => {
    const end = memberY[member] + (i - (assignment.length - 1) / 2) * 24;
    return { id: `partition-${p}`, points: [[600, partitionY(p)], [770, end]] as const };
  })),
];

const partitionPanels: BoardProps["panels"] = [
  {
    id: "orders", label: "Orders by partition and offset", x: 150, y: 64, width: 332, height: 320,
    content: (
      <HeaderBox width={332} height={320} title={[`TOPIC: ${topic}`, "Records"]}>
        <MiniTable x={10} y={64} widths={[66, 52, 70, 70, 54]} headers={["Partition", "Offset", "Order", "Customer", "USD"]}
          rows={orders.map((o) => ({ cells: [o.partition, o.offset, o.order_id, o.customer_id, o.amount], highlight: o.order_id === pending }))}
        />
      </HeaderBox>
    ),
  },
  {
    id: "key", label: "How the key picks a partition", x: 540, y: 64, width: 320, height: 320,
    content: (
      <HeaderBox width={320} height={320} title={["KEY:", "customer_id"]}>
        <CodeBox x={10} y={66} width={300} lines={["partitioner:", `  ${partitioner}`, "hash(key) picks 1 of " + partitions]} />
        <Lines x={160} y={160} bold lines={["Same key, same partition"]} />
        <Lines x={160} y={182} lines={sameKey.map((o) => `${o.order_id}: ${o.customer_id} to partition ${o.partition}`)} />
        <Lines x={160} y={244} bold lines={["Offsets count per partition"]} />
        <Lines x={160} y={266} lines={[`partitions hold ${counts.join(", ")} orders`, "each starts again at offset 0"]} />
      </HeaderBox>
    ),
  },
];

/** Who owns each partition, and what the broker holds for the group at that moment. */
function Ownership({ title, rows }: { title: string; rows: typeof broker }) {
  return (
    <HeaderBox width={320} height={186} title={["CONSUMER GROUP:", title]}>
      <MiniTable x={10} y={64} widths={[100, 80, 120]} headers={["Partition", "Owner", "Committed"]} rows={rows.map((r) => ({
        cells: [r.partition, upper(r.member), r.committed ?? "none"], highlight: r.partition === partition,
      }))} />
      {/* The same rows, readable by a test. */}
      {rows.map((r) => <g key={r.partition} data-row={`${r.partition} ${upper(r.member)} ${r.committed}`} />)}
    </HeaderBox>
  );
}

const rebalancePanels: BoardProps["panels"] = [
  {
    id: "before", label: "Before consumer A stops", nextLabel: "A stops", x: 70, y: 64, width: 320, height: 186,
    content: <Ownership title="before A stops" rows={run.broker.before_kill} />,
  },
  {
    id: "after", label: "After the rebalance", x: 610, y: 64, width: 320, height: 186,
    content: <Ownership title="after rebalance" rows={run.broker.rebalance} />,
  },
  {
    id: "why", label: "What moves and what stays", x: 330, y: 282, width: 340, height: 130,
    content: (
      <g>
        <rect width={340} height={130} rx={9} fill="var(--s-grey)" stroke="var(--s-ink)" strokeWidth={1.25} />
        <Lines x={170} y={24} lines={[
          "A sends no more heartbeats.",
          `Session timeout: ${capture.group.session_timeout_ms} ms (configured).`,
          "Ownership moves. Offsets stay.",
          `B reads partition ${partition} from offset ${run.broker.rebalance[partition].committed}:`,
          `${pending} is read again.`,
        ]} />
      </g>
    ),
  },
];

const [late, early] = outcomes;
const attempts = (o: (typeof outcomes)[number]) => [`${o.processed} attempts, ${o.distinct} orders`, `end lag ${o.lag}`];

function Sequence({ title, steps, result, totals }: { title: [string, string]; steps: string[]; result: string; totals: string[] }) {
  return (
    <HeaderBox width={340} height={300} title={title}>
      {steps.map((step, i) => (
        <g key={i} transform={`translate(10 ${66 + i * 32})`}>
          <rect width={320} height={24} rx={6} fill="var(--s-code)" stroke="var(--s-ink)" strokeWidth={1.25} />
          <text x={10} y={16}>{`${i + 1}. ${step}`}</text>
        </g>
      ))}
      <rect x={10} y={198} width={320} height={28} rx={6} fill="var(--s-hi)" stroke="var(--s-ink)" strokeWidth={1.25} />
      <Lines x={170} y={216} bold lines={[result]} />
      <Lines x={170} y={254} lines={totals} />
    </HeaderBox>
  );
}

const commitPanels: BoardProps["panels"] = [
  {
    id: "late", label: "Process, then commit", x: 100, y: 64, width: 340, height: 300,
    content: <Sequence
      title={["PROCESS, THEN COMMIT", `group ${capture.runs.process_then_commit.group}`]}
      steps={[`A processes ${pending}`, "A stops before the commit", `B starts at committed offset ${offset}`, `B processes ${pending}`]}
      result={`${late.twice} processed twice`}
      totals={attempts(late)}
    />,
  },
  {
    id: "early", label: "Commit, then process", x: 560, y: 64, width: 340, height: 300,
    content: <Sequence
      title={["COMMIT, THEN PROCESS", `group ${capture.runs.commit_then_process.group}`]}
      steps={[`A commits offset ${offset + 1}`, `A stops before the work`, `B starts at committed offset ${offset + 1}`, `B processes ${orders.find((o) => o.partition === partition && o.offset === offset + 1)!.order_id}`]}
      result={`${early.never} never processed`}
      totals={attempts(early)}
    />,
  },
];

function System({ title, icon, height = 150, ran, lines }: { title: string; icon: ArchIconName; height?: number; ran?: boolean; lines: string[] }) {
  return (
    <HeaderBox width={240} height={height} title={[title]} icon={icon} muted={!ran}>
      <Lines x={120} y={76} lines={lines} />
    </HeaderBox>
  );
}

const connectedPanels: BoardProps["panels"] = [
  {
    id: "source", label: "Source database", nextLabel: "Changes", x: 16, y: 64, width: 240, height: 150,
    content: <System title="SOURCE DATABASE" icon="postgres" lines={["Postgres", "log capture service", "sends committed row", "changes into topics"]} />,
  },
  {
    id: "topic", label: "Topic and consumer group, in this run", nextLabel: "Records", x: 380, y: 64, width: 240, height: 150,
    content: <System title={`TOPIC: ${topic}`} icon="kafka" ran lines={[`${partitions} partitions`, `${orders.length} orders`, `group ${run.group}`, "2 consumers"]} />,
  },
  {
    id: "sink", label: "Sink", x: 744, y: 64, width: 240, height: 150,
    content: <System title="SINK" icon="kafka" lines={["Kafka Connect", "sink connector", "writes records to a", "database or warehouse"]} />,
  },
  {
    id: "aws", label: "AWS", x: 380, y: 246, width: 240, height: 132,
    content: <System title="ON AWS" icon="msk" height={132} lines={["Amazon MSK: managed", "service for Apache Kafka", "applications"]} />,
  },
];

export const kafkaBoards: BoardDeckProps["boards"] = [
  {
    id: "architecture", label: "Architecture",
    caption: `Follow ${example.order_id} into partition ${partition} at offset ${offset}, where consumer A owns the partition.`,
    content: <Board
      title={`Kafka consumer group: ${run.group}`}
      description={`Orders service sends ${orders.length} orders to ${partitions} partitions. Consumer A owns partitions ${run.assignments.before.a.join(" and ")}. Consumer B owns partition ${run.assignments.before.b.join(" and ")}.`}
      panels={architecture} wires={architectureWires} footnote="before consumer A stopped"
    />,
  },
  {
    id: "partitions", label: "Partitions",
    caption: "Order holds inside a partition. An offset means nothing without its partition.",
    content: <Board
      title="Where each order went"
      description={`All ${orders.length} orders with partition, offset, customer and amount. ${pending} is highlighted.`}
      height={410} panels={partitionPanels} footnote="after the producer finished"
    />,
  },
  {
    id: "rebalance", label: "Rebalance",
    caption: "A new owner starts at the committed offset, not at the last record the old owner processed.",
    content: <Board
      title="Consumer A stops, B takes over"
      description={`Before: A owns partitions 0 and 1, B owns 2. After: B owns all three. Committed offsets are unchanged, so ${pending} is read again.`}
      height={450} panels={rebalancePanels}
      wires={[{ id: "stop", points: [[390, 157], [610, 157]], label: { text: "Rebalance", at: [500, 177] } }]}
      footnote="before the stop and after the rebalance"
    />,
  },
  {
    id: "commit-order", label: "Commit order",
    caption: "Commit after the work and a crash repeats it. Commit before the work and a crash skips it. Lag is zero either way.",
    content: <Board
      title="Commit order: repeat or skip"
      description={`Processing then committing processed ${late.twice} twice. Committing then processing never processed ${early.never}. Both runs end with no lag.`}
      height={400} panels={commitPanels}
    />,
  },
  {
    id: "connected", label: "Connected systems",
    caption: "The grey boxes show what can connect to the topic and its consumers.",
    content: <Board
      title="What connects to the topic"
      description="A source database feeds the topic through a log capture service and a Kafka Connect sink writes it out. On AWS, Amazon MSK runs Apache Kafka. Only the topic and consumer group were run."
      height={410} panels={connectedPanels}
      wires={[
        { id: "in", points: [[256, 139], [380, 139]], label: { text: "Row changes", at: [318, 159] } },
        { id: "out", points: [[620, 139], [744, 139]], label: { text: "Records", at: [682, 159] } },
      ]}
    />,
  },
];
