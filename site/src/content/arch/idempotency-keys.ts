import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "idempotency-keys",
  workflow: [
    { icon: "service", title: "Derive a key from the event" },
    { icon: "postgres", title: "Insert it, or do nothing" },
    { icon: "web", title: "The reply is lost: send again" },
    { icon: "postgres", title: "The unique index refuses the repeat" },
  ],
  scale:
    "Assume 200,000 orders a day and keys kept 30 days: 6 million key rows, and about 2.3 inserts a second on average, a size for one Postgres table. The Spark stack suits batches that already land in a lakehouse.",
  nodes: [
    { id: "kafka", icon: "msk", name: "Kafka (Amazon MSK)", role: "order events", job: "Delivers each order event. A consumer that dies before saving its position reads the event again.", at: [2, 0], cards: ["kafka--consumer-commit-order-semantics", "aws--msk-managed-kafka"] },
    { id: "worker", icon: "job", name: "Points consumer", role: "your own service", job: "Sets enable.auto.commit=false. Per partition, commits only past records with a lasting result: points committed, an identical retry checked, or a conflict saved for review.", at: [2, 1], cards: ["kafka--consumer-commit-order-semantics", "kafka--consumer-enable-auto-commit"] },
    { id: "postgres", icon: "postgres", name: "PostgreSQL", role: "points ledger", job: "The key is unique. A repeat inserts nothing, and a twin in flight waits for the first one.", at: [3, 1], cards: ["postgres--on-conflict-do-nothing", "postgres--unique-insert-waits-for-uncommitted"] },
    { id: "airflow", icon: "airflow", name: "Airflow", role: "orchestration", job: "Runs the merge over a stored batch, and again after a failure, never two at once.", at: [1, 1], cards: ["airflow--task-idempotent-rerun"] },
    { id: "spark", icon: "spark", name: "Spark merge", role: "key as match", job: "One writer for overlapping keys. First reduces the batch to one row per key and holds a key whose copies disagree. Inserts the unmatched; a changed match is a conflict. Writes data files, then commits by swapping the table's metadata pointer in its Iceberg catalog.", at: [1, 2], cards: ["iceberg--spark-merge-one-source-row", "iceberg--spark-merge-rewrites-files", "iceberg--commit-swaps-metadata-pointer"] },
    { id: "table", icon: "iceberg", name: "Iceberg table on S3", role: "points history", job: "Starts with one row per key. Iceberg does not enforce uniqueness.", at: [2, 2], cards: ["iceberg--identifier-fields-not-unique"] },
    { id: "web", icon: "web", name: "Shop web app", role: "shoppers", job: "Shoppers place orders and look at their points here.", at: [4, 0], cards: ["aws--lambda-web-api"] },
    { id: "orders", icon: "service", name: "Order service", role: "producer", job: "In our design, sends one event per order to Kafka.", at: [3, 0], cards: ["aws--lambda-web-api"] },
    { id: "pointsapi", icon: "api", name: "Points API", role: "service", job: "In our design, reads a customer's points from the ledger and answers the web app. It writes nothing.", at: [4, 1], cards: ["aws--lambda-web-api"] },
    { id: "batch", icon: "store", name: "Raw batch", role: "supplied input", job: "The order events of one run, already stored. This stack starts here; the board does not draw what stored them.", at: [0, 2], cards: ["airflow--task-idempotent-rerun"] },
  ],
  edges: [
    { from: "kafka", to: "worker", label: "read", kind: "data" },
    { from: "worker", to: "postgres", label: "insert", kind: "data" },
    { from: "batch", to: "spark", label: "read", kind: "data" },
    { from: "spark", to: "table", label: "merge", kind: "data" },
    { from: "airflow", to: "spark", label: "runs", kind: "schedule" },
    { from: "web", to: "orders", label: "order", kind: "data" },
    { from: "orders", to: "kafka", label: "send", kind: "data" },
    { from: "postgres", to: "pointsapi", label: "read", kind: "data" },
    { from: "pointsapi", to: "web", label: "points", kind: "data" },
  ],
};

export default topic;
