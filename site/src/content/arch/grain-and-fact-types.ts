import { changePipeline } from "./change-pipeline";
import type { TopicArch } from "./types";

const pipeline = changePipeline({
  source: "Holds the current state. Changes can be decoded from its write-ahead log (WAL).",
  builds: "Then builds the ride, repair and turn-away rows. Nightly, it rebuilds each station's state as of the midnight cutoff from the landed changes and stores one row per station.",
  tables: { role: "fact tables", job: "Holds the current copies and the fact tables that readers query." },
  report: "Shows bikes at each station at midnight, ride counts and repair times.",
});

const topic: TopicArch = {
  slug: "grain-and-fact-types",
  workflow: [
    { icon: "database", title: "Say what one row stands for" },
    { icon: "web", title: "A ride: one row, once" },
    { icon: "job", title: "Midnight: one row per station" },
    { icon: "postgres", title: "A repair: one row, updated" },
    { icon: "database", title: "A turn-away: keys and no number" },
  ],
  scale:
    "One choice for a mid-size team. A small team can keep the three kinds of fact inside the Postgres it already runs, with a nightly job for the snapshot.",
  nodes: [
    { id: "app", icon: "web", name: "Bike app", role: "events", job: "Records rides, repairs and turned-away attempts as they happen.", at: [2, 0], cards: ["azure--fact-table-measurements"] },
    ...pipeline.nodes,
  ],
  edges: [{ from: "app", to: "postgres", label: "writes", kind: "data" }, ...pipeline.edges],
};

export default topic;
