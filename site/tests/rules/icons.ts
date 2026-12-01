// Role consistency and icon rules for production boards (playbook/ux-laws.md IC-1 to IC-3).
import type { ArchNode, TopicArch } from "@/content/arch/types";

export const PRODUCT_ICONS = [
  "postgres",
  "kafka",
  "iceberg",
  "delta",
  "spark",
  "flink",
  "trino",
  "airflow",
  "s3",
  "glue",
  "snowflake",
  "dbt",
  "dms",
  "oracle",
  "redis",
  "athena",
  "lambda",
  "msk",
  "kms",
  "python",
  "dynamodb",
  "iot-core",
  "documentdb",
  "ebs",
  "hudi",
  "lake-formation",
] as const;

export const ROLE_ICONS = [
  "api",
  "web",
  "database",
  "cache",
  "function",
  "job",
  "service",
  "queue",
  "store",
  "alert",
  "device",
  "person",
  "secret",
] as const;

const PRODUCT_SET = new Set<string>(PRODUCT_ICONS);
const ROLE_SET = new Set<string>(ROLE_ICONS);

/** Expected icon when a node's name and role unambiguously identify a role or named product. */
export function expectedIcon(node: Pick<ArchNode, "name" | "role">): string | null {
  const { name, role } = node;
  if (/^Amazon Athena$/i.test(name)) return "athena";
  if (/\bMSK\b/.test(name)) return "msk";
  if (/\bDynamoDB\b/.test(name)) return "dynamodb";
  if (/^AWS IoT Core$/.test(name)) return "iot-core";
  if (/^AWS KMS$/.test(name)) return "kms";
  if (/\bRedis\b/i.test(role)) return "redis";
  if (/\bAirflow\b/i.test(role)) return "airflow";
  if (/\bAPIs?$/i.test(name)) return "api";
  if (/\bLambda\b/i.test(role)) return "lambda";
  if (/\b(web apps?|dashboards?|bike app)\b/i.test(name) || /^Rider and repair apps$/i.test(name)) return "web";
  // The job that refreshes a cache is a job; only the store that holds entries is the cache.
  if (/\bcache\b/i.test(name)) return /\bjob$/i.test(name) ? "job" : "cache";
  if (/^(Alerting|Alarm service|Alert job)$/i.test(name)) return "alert";
  if (/^(Store manager|On-call engineer)$/i.test(name)) return "person";
  if (/^(Fridge sensors|Fridge probes|Shop gateway|Docks, rider app)$/i.test(name)) return "device";
  if (/^Queue$/i.test(name)) return "queue";
  if (/^Secret store$/i.test(name)) return "secret";
  return null;
}

/**
 * Checks a TopicArch for IC-1 / IC-2 / IC-3 icon faults:
 * - No node, workflow step, or group falls back to "generic" or an unknown icon.
 * - Every node whose role/product is identifiable uses the single canonical icon for that role/product.
 */
export function iconFaults(topic: Pick<TopicArch, "slug" | "nodes" | "workflow" | "group">): string[] {
  const faults: string[] = [];
  for (const node of topic.nodes) {
    const icon = node.icon as string;
    if (icon === "generic" || (!PRODUCT_SET.has(icon) && !ROLE_SET.has(icon))) {
      faults.push(`${topic.slug} node "${node.id}" (${node.name}): falls back to "${icon}"`);
      continue;
    }
    const want = expectedIcon(node);
    if (want && icon !== want) {
      faults.push(`${topic.slug} node "${node.id}" (${node.name}, ${node.role}): expected "${want}", got "${icon}"`);
    }
  }
  for (const step of topic.workflow) {
    const icon = step.icon as string;
    if (icon === "generic" || (!PRODUCT_SET.has(icon) && !ROLE_SET.has(icon))) {
      faults.push(`${topic.slug} workflow "${step.title}": falls back to "${icon}"`);
    }
  }
  if (topic.group) {
    const icon = topic.group.icon as string;
    if (icon === "generic" || (!PRODUCT_SET.has(icon) && !ROLE_SET.has(icon))) {
      faults.push(`${topic.slug} group "${topic.group.label}": falls back to "${icon}"`);
    }
  }
  return faults;
}
