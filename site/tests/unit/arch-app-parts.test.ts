// W-4: older production boards carry the application parts of their flow, and every new store arrow
// has the program that writes or reads that store at one end.
import { describe, expect, it } from "vitest";
import { arch } from "@/content/arch";

const write = ["web>api", "api>postgres"];
const expected: Record<string, string[]> = {
  "iceberg-one-commit": [...write, "snowflake>report", "report>dash"],
  "iceberg-partition-evolution": ["web>api", "api>kafka", "snowflake>report", "report>dash"],
  "idempotent-hourly-orders-load": write,
  "source-target-reconciliation": write,
  "kafka-partitions-offsets-groups": ["web>app"],
  "errors-and-replay": ["web>api", "api>topic"],
  "idempotency-keys": ["web>orders", "orders>kafka", "postgres>pointsapi", "pointsapi>web"],
  "dimension-history": ["opweb>stationsapi", "stationsapi>app", "dim>reportapi", "fct>reportapi", "reportapi>dashboard"],
  "keys-and-conformed-dimensions": ["published>reportapi", "reportapi>rcache", "reportapi>finweb"],
  "merge-and-stateful-merge": ["stock>stockapi", "stockapi>storeweb"],
  "overwrite-partition-or-table": ["athena>reportapi", "reportapi>dashboard"],
  "modeling-method": ["app>postgres", "warehouse>reportapi", "reportapi>dashboard"],
  "grain-and-fact-types": ["app>postgres", "warehouse>reportapi", "reportapi>dashboard"],
};

describe("application parts on the older production boards", () => {
  it.each(Object.entries(expected))("%s", (slug, edges) => {
    expect(arch[slug].edges.map((e) => `${e.from}>${e.to}`)).toEqual(expect.arrayContaining(edges));
  });

  it("the stock API leaves out rows marked deleted and writes nothing", () => {
    const board = arch["merge-and-stateful-merge"];
    expect(board.nodes.find((n) => n.id === "stockapi")?.job).toMatch(/leaving out rows marked deleted/);
    expect(board.edges.filter((e) => e.from === "stockapi").map((e) => e.to)).toEqual(["storeweb"]);
  });
});
