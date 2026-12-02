import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { pages } from "@/content/registry";
import curriculum from "@/generated/curriculum.json";
import { pagePath, registerByRoute } from "@/lib/register";

// Hand-copied from docs/plan/01-product-and-content-model.md section 3.1.
const SHARED = [
  "kind", "slug", "title", "summary", "tool", "register", "dataset",
  "traces", "cards", "listing", "components", "versions", "status",
];
const QUESTION_ONLY = ["architecture", "prompt_type", "pattern", "format", "minutes"];

const bySlug = Object.fromEntries(pages.map((p) => [p.slug, p]));
const concept = bySlug["iceberg-one-commit"];
const question = bySlug["idempotent-hourly-orders-load"];

describe("page registry", () => {
  it("holds one entry per content/registry file, in curriculum order, with its curriculum kind", () => {
    const files = readdirSync(resolve(__dirname, "../../../content/registry")).map((f) => f.replace(/\.yaml$/, ""));
    const topics = curriculum.topics.filter((t) => files.includes(t.slug));
    expect(topics).toHaveLength(files.length);
    expect(pages.map((p) => [p.kind, p.slug])).toEqual(topics.map((t) => [t.type, t.slug]));
    expect([concept.kind, question.kind]).toEqual(["concept", "question"]);
  });

  it.each([
    ["concept", () => concept, SHARED],
    ["question", () => question, [...SHARED, ...QUESTION_ONLY]],
  ])("the %s entry carries every required field", (_kind, entry, fields) => {
    const record = entry() as unknown as Record<string, unknown>;
    expect(fields.filter((f) => record[f] === undefined || record[f] === "")).toEqual([]);
  });

  it("sets tool, so each page has one accent", () => {
    expect(concept.tool).toBe("iceberg");
    expect(question.tool).toBe("iceberg");
  });

  it("keeps the fixed titles", () => {
    expect(concept.title).toBe("Inside an Apache Iceberg table: what one commit writes");
    expect(question.title).toBe(
      "Design an hourly Postgres-to-Iceberg load that handles reruns and corrected-day backfills.",
    );
  });

  it("names the traces, the dataset and a describable listing image", () => {
    expect(concept.traces).toEqual(["concept-commit", "concept-commit-overwrite"]);
    expect(question.traces).toEqual(["question-loads", "question-naive"]);
    for (const p of pages) {
      expect(p.dataset).toBe("orders");
      expect(p.listing.media.src).toMatch(/^\/stills\/.+\.png$/);
      expect(p.listing.media.alt).not.toBe("");
      expect(p.components.every((c) => /^C\d+$/.test(c))).toBe(true);
    }
  });

  it("gives the question its filter values and architecture, and the concept none", () => {
    expect(question).toMatchObject({
      prompt_type: "Design from scratch",
      pattern: "Batch & backfill",
      format: "Deep dive",
      minutes: 20,
      architecture: { id: "idempotent-hourly-orders-load" },
    });
    expect(concept).not.toHaveProperty("architecture");
  });

  it("only relates pages that exist", () => {
    for (const p of pages) for (const slug of p.related ?? []) expect(bySlug[slug]).toBeDefined();
  });

  it("maps every route to the explainer register", () => {
    expect(pagePath(concept)).toBe("/concepts/iceberg-one-commit/");
    // Every page and the home page, nothing else; two routes hand-written so the pattern is pinned.
    expect(Object.keys(registerByRoute).sort()).toEqual(["/", ...pages.map(pagePath)].sort());
    expect(registerByRoute).toMatchObject({
      "/concepts/iceberg-one-commit/": "explainer",
      "/questions/idempotent-hourly-orders-load/": "explainer",
    });
    expect([...new Set(Object.values(registerByRoute))]).toEqual(["explainer"]);
  });
});
