// One assertion per wrong claim of results/m1-m3/page-review.md: the sentence and the board that must hold it.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { arch } from "@/content/arch";
import curriculum from "@/generated/curriculum.json";
import { pages } from "@/content/registry";

const read = (path: string) => readFileSync(join(process.cwd(), "src/content", path), "utf8").replaceAll("\r\n", "\n");
const concept = (slug: string) => read(`concepts/${slug}.mdx`);
const edges = (slug: string) => arch[slug].edges.map((e) => `${e.from}>${e.to}:${e.label}`);
const job = (slug: string, id: string) => arch[slug].nodes.find((n) => n.id === id)!.job;

describe("production boards name every writer", () => {
  it.each(["source-models-and-normalization", "grain-and-fact-types", "modeling-method"])("%s: files reach tables through named jobs", (slug) => {
    expect(edges(slug)).toEqual(expect.arrayContaining(["raw>copy:files", "copy>landed:append", "landed>dbt:read", "dbt>warehouse:apply", "airflow>copy:run", "airflow>dbt:run"]));
    expect(edges(slug).filter((e) => e.startsWith("raw>"))).toEqual(["raw>copy:files"]);
    expect(arch[slug].nodes.find((n) => n.id === "copy")!.name).toBe("COPY INTO");
    expect(job(slug, "dbt")).toContain("each insert, update and delete");
  });

  it("M2: the nightly snapshot samples rebuilt station state at the cutoff", () => {
    expect(job("grain-and-fact-types", "dbt")).toMatch(/state as of the midnight cutoff/);
  });

  it("M3: both jobs, the stored map and the month-end build with its inputs", () => {
    const slug = "keys-and-conformed-dimensions";
    expect(edges(slug).sort()).toEqual(
      [
        "airflow>identity:run", "airflow>facts:run", "sources>identity:rows", "identity>keys:keys", "keys>facts:read", "sources>facts:events",
        "facts>ledger:facts", "ledger>mrr:changes", "keys>mrr:read", "opening>mrr:opening", "mrr>published:MRR",
        "published>reportapi:read", "reportapi>rcache:fill", "reportapi>finweb:reply",
      ].sort(),
    );
    expect(job(slug, "facts")).not.toMatch(/month-end/i);
  });
});

describe("lesson wording", () => {
  it("M3: an inferred row only for an unmapped key with no mapped partner; a mapped account with no version is refused", () => {
    const text = concept("keys-and-conformed-dimensions");
    expect(text).toContain("not mapped yet and has no mapped approved partner");
    expect(text).toContain("already mapped to an account that has no version covering the event time is refused");
  });

  it("M1: the second join is for the zone name, not the zone ID", () => {
    const text = concept("source-models-and-normalization");
    expect(text).toContain("Fetching the zone name as well would also join `zones`");
    expect(text).not.toContain("group by zone without joining");
  });

  it("M2: factless is not a fourth way rows arrive", () => {
    const summary = pages.find((p) => p.slug === "grain-and-fact-types")!.summary;
    const promise = (curriculum as unknown as { topics: { slug: string; promise: string }[] }).topics.find((t) => t.slug === "grain-and-fact-types")!.promise;
    for (const listed of [summary, promise]) expect(listed.toLowerCase()).toContain("choose when rows arrive, then decide whether they need a measure");
  });

  it("M3: only a missing or candidate domain queues a record, in the lesson and its answer", () => {
    expect(concept("keys-and-conformed-dimensions").match(/its domain is missing/g)).toHaveLength(2);
    expect(concept("keys-and-conformed-dimensions")).not.toContain("Records with no approved match wait here");
  });

  it("M3: app source keys are called app accounts", () => {
    const text = concept("keys-and-conformed-dimensions");
    expect(text).toContain("app account 1002");
    expect(text).toContain("App account 1005");
  });

  it("M3: the map is read first, and the insert shown is the new-mapping path", () => {
    const text = concept("keys-and-conformed-dimensions");
    const [first, heading, sql] = ["reads the key map first", "### Insert a new mapping", "<MapInsertSql />"].map((s) => text.indexOf(s));
    expect(first).toBeGreaterThan(0);
    expect(heading).toBeGreaterThan(first);
    expect(sql).toBeGreaterThan(heading);
  });

  it("partitioning: no unsourced opening line, and the key rule states its conditions", () => {
    const text = concept("iceberg-partition-evolution");
    expect(text).not.toContain("each decide where a row or event goes");
    expect(text.match(/default producer, no partition named and an unchanged partition count/g)).toHaveLength(2);
  });

  it("hourly load: the snapshot log is scoped to these writes", () => {
    const text = read("questions/idempotent-hourly-orders-load.mdx");
    expect(text).toContain("This log lists the snapshots created by these writes.");
    expect(text).not.toContain("Each change to the table leaves a snapshot");
  });
});
