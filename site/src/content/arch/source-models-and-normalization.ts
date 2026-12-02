import { changePipeline } from "./change-pipeline";
import type { TopicArch } from "./types";

const pipeline = changePipeline({
  source: "Holds the six tables. Changes can be decoded from its write-ahead log (WAL).",
  builds: "Then joins stations to zones into dim_station.",
  tables: { role: "analytics tables", job: "Holds the current copies and dim_station, which analysts query." },
});

const topic: TopicArch = {
  slug: "source-models-and-normalization",
  workflow: [
    { icon: "database", title: "Look at one wide sheet" },
    { icon: "database", title: "Break it: rename, add, delete" },
    { icon: "postgres", title: "Split into tables with keys" },
    { icon: "job", title: "Copy a flat table for analysts" },
  ],
  scale:
    "One choice for a mid-size team. A small team can skip the copy to a warehouse and build dim_station inside the same Postgres with a scheduled job.",
  nodes: [
    { id: "app", icon: "web", name: "Bike app", role: "writes", job: "Records each rental in its own split tables.", at: [0, 0], cards: ["azure--oltp-records-interactions"] },
    ...pipeline.nodes,
  ],
  edges: [{ from: "app", to: "postgres", label: "writes", kind: "data" }, ...pipeline.edges],
};

export default topic;
