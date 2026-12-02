// Every data edge of a production board has a job or service at one end, and every node is joined
// (playbook/errors-and-patterns.md, automation 1).
import { describe, expect, it } from "vitest";
import { arch } from "@/content/arch";
import { archFaults, kindOf } from "../rules/arch";

const node = (id: string, name: string, role: string) => ({ id, name, role, icon: "database" as const, job: "", at: [0, 0] as const, cards: [] });
const seeded = {
  slug: "seeded",
  workflow: [],
  nodes: [
    node("db", "App database", "source"),
    node("wh", "Warehouse", "copy"),
    node("copy", "Copy job", "scheduled"),
    node("lost", "Alerting", "tells a person"),
    node("odd", "Frobnicator", "unknown"),
  ],
  edges: [
    { from: "db", to: "wh", label: "copy", kind: "data" as const },
    { from: "db", to: "copy", kind: "data" as const },
    { from: "copy", to: "wh", kind: "data" as const },
    { from: "copy", to: "odd", kind: "data" as const },
  ],
};

describe("production board edge rules", () => {
  it("names a store-to-store edge, a node with no edge and a node of unknown kind", () => {
    expect(archFaults(seeded)).toEqual([
      'node "odd" (Frobnicator): neither a store nor a service, add its word to tests/rules/arch.ts',
      'node "lost" (Alerting): no edge',
      "edge db>wh: data goes store to store, with no job or service",
    ]);
  });

  it.each([
    ["App database", "source", "store"],
    ["Snowflake", "model tables", "store"],
    ["Snowflake", "query engine", "service"],
    ["Iceberg table on S3", "target", "store"],
    ["Landing job", "job", "service"],
    ["Raw landing", "files per day", "store"],
    ["Spark", "table upkeep", "service"],
  ])("%s (%s) is a %s", (name, role, kind) => expect(kindOf({ name, role })).toBe(kind));

  it.each(Object.values(arch))("$slug", (topic) => {
    expect(topic.edges.length).toBeGreaterThan(0);
    expect(archFaults(topic)).toEqual([]);
  });
});
