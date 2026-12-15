// The page's tables: the four choices, what each layout reads and the four breaks (content/claims/e4.md).
import { Rows } from "@/components/page/data-blocks";
import { Simulated } from "@/components/proto/readouts/simulated";
import { count, SIZES } from "./rules";

const choice = (name: string, when: string, cost: string) => ({ choice: name, "pick it when": when, "what it costs": cost });

export const Choices = () => (
  <Rows
    caption="Four choices, when each one fits and what it costs"
    rows={[
      choice("Load order only", "the order you load in matches your common filter, or the table is small", "no extra maintenance"),
      choice("Clustering key", "a large table, load order misses the common query, queried often and changed rarely", "compute to cluster and keep clustered; storage can rise"),
      choice("Search optimization", "selective lookups of single values; needs Snowflake Enterprise Edition or higher", "faster only once built; storage typically about a quarter of the table; upkeep grows with change"),
      choice("Materialized view", "a second shape of one table, with its own key; needs Snowflake Enterprise Edition", "credits for upkeep and clustering; Snowflake gives no tool to estimate the upkeep"),
    ]}
  />
);

const read = (layout: string, day: string, rider: string) => ({ layout, "one day": day, "one rider": rider });
const { total, oneDay, days } = SIZES;

export const Reads = () => (
  <>
    <Simulated />
    <Rows
      caption={`Estimated, assuming equal days, 4 MB per rider and an ideal layout: micro-partitions scanned of ${count(total)}`}
      rows={[
        read("Load order", `about ${oneDay}`, `up to ${count(total)}`),
        read("By rider", `up to ${count(total)}`, "1 or 2"),
        read("Date, then rider", `about ${oneDay}, plus boundaries`, `about ${days} if no micro-partition mixes two days; mixed ones can add nearly as many`),
      ]}
    />
  </>
);

type Break = readonly [what: string, notice: string, repair: string];

const BREAKS: readonly Break[] = [
  [
    "Copy not clustered",
    "a new clone shares its source's micro-partitions, so scanned of total climbs as writes change it; check a rebuilt copy from the start; check the AUTO_CLUSTERING_ON column",
    "a clone starts suspended, so resume reclustering (under Optima that adds a catch-up cost); after CREATE TABLE ... AS SELECT, define the key again",
  ],
  [
    "Long id prefix",
    "under Clustering Classic, ids like RIDER-000123 look alike: depth stays high and scanned stays near total",
    "key on the part that differs, for example SUBSTRING(rider_id, 7, 6), and accept the reclustering cost",
  ],
  [
    "Subquery filter",
    "one query scans far more than the same filter with the value written in: Snowflake does not prune on a subquery, even one that returns a constant",
    "only if it is one value that cannot change while you read: fetch the value first, filter by it, and treat NULL, no row or several rows as the query did; otherwise keep the query and measure its scan",
  ],
  [
    "Key values updated",
    "credits climb in the clustering history, which can lag 3 hours",
    "rewrite fewer key values; batching alone may not lower the bill, so measure it; drop the key if it keeps costing more than it gains",
  ],
];

export const Breaks = () => (
  <Rows caption="What breaks, how you notice and how you repair it" rows={BREAKS.map(([what, notice, repair]) => ({ "what breaks": what, "you notice": notice, "you repair": repair }))} />
);
