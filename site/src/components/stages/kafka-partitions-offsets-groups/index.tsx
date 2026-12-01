import { BoardDeck } from "@/components/boards";
import { Estimate } from "@/components/page/estimate";
import type { TopicParts } from "@/components/page/topic-page";
import { TableCard, type Column } from "@/components/proto/tables/table-card";
import { productionEntry } from "@/components/preview/production-entry";
import { kafkaBoards } from "./boards";
import { orders, outcomes, PARTS, stepMs, trace } from "./scenes";
import { KafkaStage } from "./stage";

const slug = "kafka-partitions-offsets-groups";
const column = (key: string, label: string, kind: Column["kind"] = "text"): Column => ({ key, label, kind, align: kind === "number" ? "right" : "left" });

// One table per partition: four columns fit a phone, and a key's orders sit together.
const Sent = () => (
  <div className="mt-4 flex flex-col gap-4">
    {PARTS.map((p) => (
      <div key={p}>
        <p className="mb-1 font-mono text-mono-md">{`partition ${p}`}</p>
        <TableCard
          caption={`Orders the broker put in partition ${p}`}
          columns={[column("offset", "offset", "number"), column("order_id", "order", "id"), column("customer_id", "customer", "id"), column("amount", "USD", "number")]}
          rows={orders.filter((o) => o.partition === p)}
          sortable={false}
          density="fixed"
        />
      </div>
    ))}
  </div>
);

// One column per run: seven columns across did not fit the text column. At most 5 rows a table (MI-1):
// what was processed, then where the log ends and how far the group lags.
const COUNTS = [
  ["processed", "processing attempts"],
  ["distinct", "distinct orders"],
  ["twice", "processed twice"],
  ["never", "never processed"],
] as const;
const LOG = [
  ["ends", "log end P0, P1, P2"],
  ["lag", "end lag P0, P1, P2"],
] as const;

const Outcome = () => (
  <div className="mt-4 flex flex-col gap-4">
    {(
      [
        ["Orders processed in each run", COUNTS],
        ["Log end and lag in each run", LOG],
      ] as const
    ).map(([caption, measures]) => (
      <TableCard
        key={caption}
        caption={caption}
        columns={[column("measure", "measure"), ...outcomes.map((o, i) => column(`run${i}`, String(o.run)))]}
        rows={measures.map(([key, measure]) => ({ measure, ...Object.fromEntries(outcomes.map((o, i) => [`run${i}`, o[key]])) }))}
        sortable={false}
        density="fixed"
        wrap
        stack
      />
    ))}
  </div>
);

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/estimate.py", command: "python scripts/estimate.py --topic kafka-partitions-offsets-groups" },
    lede: "Follow nine orders into three partitions, then see a group recover after a consumer is killed.",
    walk: { label: "Kafka group walkthrough", empty: "The producer holds nine orders.", fit: true, room: "sm:min-h-120", ms: stepMs },
    boards: <BoardDeck label="Kafka boards" boards={[...kafkaBoards, productionEntry("kafka-partitions-offsets-groups", "A keyed topic between its producer and two independent consumer groups.")]} />,
    stage: <KafkaStage />,
    components: { Sizing: () => <Estimate topic={slug} />, Sent, Outcome },
  };
}
