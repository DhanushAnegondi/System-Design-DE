// The page's tables: the Kafka acks choice, the sizes computed in rules.ts and the five failures.
import { Rows } from "@/components/page/data-blocks";
import { SIZES } from "./rules";

const count = (n: number) => n.toLocaleString("en-US");

export const Acks = () => (
  <Rows
    caption="Two Kafka producer settings"
    rows={[
      { setting: "acks 1", "done when": "the leader alone has it", "if the leader fails": "lost if followers had not copied it", "use for": "data you can lose; it answers sooner" },
      { setting: "acks all (ours)", "done when": "all in-sync replicas have it", "if the leader fails": "kept while at least one in-sync replica stays alive", "use for": "our screen taps" },
    ]}
  />
);

export const Taps = () => (
  <Rows
    caption={`Size estimate for screen taps, assuming 20,000 taps of 1 KB a second at the peak`}
    rows={[
      { quantity: "In, each second", estimated: `${SIZES.tapsInMB} MB` },
      { quantity: "Written with 3 copies", estimated: `${SIZES.tapsWrittenMB} MB` },
      { quantity: "A day, if the peak held all day, before copies and compression", estimated: `up to about ${SIZES.tapsDayTB.toFixed(1)} TB` },
      { quantity: "Partitions needed at 2,000 taps a second per consumer", estimated: `${SIZES.consumers}, and we use ${SIZES.partitions}` },
      { quantity: "Partitions needed at 10 times the peak", estimated: count(SIZES.consumersAtTen) },
    ]}
  />
);

export const Basket = () => (
  <Rows
    caption="Size estimate for basket writes, assuming 2,000 writes of 2 KB a second"
    rows={[
      { quantity: "DynamoDB write units a second (2 for each write)", estimated: count(SIZES.basketUnits) },
      { quantity: "Partitions' worth of write capacity", estimated: `at least ${SIZES.basketPartitions}` },
      { quantity: "Most writes a second to one 2 KB basket", estimated: count(SIZES.itemWrites) },
    ]}
  />
);

const FAILURES = [
  ["Hot key", "one key or partition is far busier; DynamoDB in provisioned mode shows WriteThrottleEvents", "choose a better key, or split the busy one"],
  ["Stale read", "a customer reports a missing order; replay_lag in pg_stat_replication grows (for an asynchronous standby it approximates the delay)", "read from the primary; find why the standby is behind"],
  ["Standby down", "commits hang on a synchronous PostgreSQL setup", "bring it back, or remove its name from synchronous_standby_names and reload the configuration; until a standby is back, new commits are on one server only. A person decides"],
  ["Old primary back", "two PostgreSQL servers accept writes", "fence it before it takes traffic, rebuild it as a standby, and reconcile by hand the writes it took alone"],
  ["Missing copies", "Kafka's under replicated partitions metric is above 0; producers get NotEnoughReplicas", "restore the broker and watch the metric return to 0; do not lower the minimum to make errors stop"],
] as const;

export const Breaks = () => <Rows caption="What breaks" rows={FAILURES.map(([failure, notice, repair]) => ({ failure, "you notice": notice, "you repair": repair }))} />;
