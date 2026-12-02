import { changePipeline } from "./change-pipeline";
import type { TopicArch } from "./types";

const pipeline = changePipeline({
  source: "The application's tables. Changes are decoded from its write-ahead log (WAL).",
  builds: "Then builds the model's facts and dimensions and snapshots changing dimensions.",
  tables: { role: "model tables", job: "Holds the current copies and the facts and dimensions that readers query." },
  report: "Shows the named readers the answers to their questions.",
});

const topic: TopicArch = {
  slug: "modeling-method",
  workflow: [
    { icon: "person", title: "Name the readers and their questions" },
    { icon: "database", title: "One fact per business event, with its grain" },
    { icon: "database", title: "Keys join facts to shared dimensions" },
    { icon: "database", title: "Choose how each attribute keeps history" },
    { icon: "postgres", title: "Run the questions and break a join on purpose" },
  ],
  scale:
    "One choice for a mid-size team. A small team can build the same model inside the Postgres it already runs, with a scheduled job and no copy step.",
  nodes: [
    { id: "app", icon: "web", name: "Bike app", role: "events", job: "Records rides, station changes, plan changes and bike repairs.", at: [2, 0], cards: ["azure--oltp-records-interactions"] },
    ...pipeline.nodes,
  ],
  edges: [{ from: "app", to: "postgres", label: "writes", kind: "data" }, ...pipeline.edges],
};

export default topic;
