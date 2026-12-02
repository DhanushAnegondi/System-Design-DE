// What a production board node is, read from its name: a store holds data, a service moves or serves it.
// A node that matches neither list fails, so a new board cannot slip past the edge rule unclassified.
import type { ArchNode, TopicArch } from "@/content/arch/types";

// A Snowflake dynamic table refreshes itself, so the arrow into it needs no other writer.
const SELF_WRITING = /dynamic table/i;
// One product name, two jobs: the role says which.
const BY_ROLE = /query engine/i;
const SERVICE = /^(AWS KMS|AWS IoT Core|Airflow|Flink|Spark|Spark SQL|AWS DMS|Amazon Athena|COPY INTO|dbt|Snowpipe|Dashboards|Transform warehouse|Monitors and budget)$|\b(APIs?|app|apps|job|jobs|service|consumer|collector|writer|relay|publisher|task|load|merge|apply|undo|build|ingest|sink|function|gateway|sensors|probes|engineer|analysts|alerting|check|layer|replication|scientist|tool)$/i;
const STORE = /^(Snowflake|PostgreSQL|PostgreSQL on Amazon EBS|Amazon S3|Raw landing|Raw batch|Staging|Warehouse|App accounts|App and billing|MRR months|MRR fact|Raw deliveries|Staged rides|Day input|Map and versions|Stock and runs|Account and plan|dim_station|fct_invoice|fct_ride|ride_key and fct_ride|raw\.orders|raw\.order_versions|readings_raw|fridge_daily|restated_days)$|^(Kafka|Amazon MSK)\b|\b(database|tables?|topics?|queue|cache|files|store|staging|results|repository|state|catalog|registry|storage|replica|views?|on S3)$/i;

export function kindOf({ name, role }: Pick<ArchNode, "name" | "role">): "store" | "service" | null {
  if (BY_ROLE.test(role)) return "service";
  if (SERVICE.test(name)) return "service";
  return STORE.test(name) ? "store" : null;
}

export function archFaults({ nodes, edges }: Pick<TopicArch, "nodes" | "edges">): string[] {
  const selfWriting = new Set(nodes.filter((n) => SELF_WRITING.test(n.role)).map((n) => n.id));
  const kinds = new Map(nodes.map((n) => [n.id, kindOf(n)]));
  return [
    ...nodes.filter((n) => !kinds.get(n.id)).map((n) => `node "${n.id}" (${n.name}): neither a store nor a service, add its word to tests/rules/arch.ts`),
    ...nodes.filter((n) => !edges.some((e) => e.from === n.id || e.to === n.id)).map((n) => `node "${n.id}" (${n.name}): no edge`),
    ...edges
      .filter((e) => e.kind === "data" && kinds.get(e.from) === "store" && kinds.get(e.to) === "store" && !selfWriting.has(e.to))
      .map((e) => `edge ${e.from}>${e.to}: data goes store to store, with no job or service`),
  ];
}
