// @vitest-environment node
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import remarkCollectCites from "../../mdx/remark-collect-cites.mjs";
import pkg from "../../package.json";

vi.mock("server-only", () => ({}));
import { loadCards } from "@/lib/sources/load";
import { loadTraces } from "@/lib/trace/load";

const path = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const fixtures = path("../fixtures/capture");
const schema = path("../../../schema/trace.schema.json");
const TRACE = "traces/concept-commit.json";

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

// A private copy of the fixture capture; spaces and parentheses like the real project path.
function copy(at = "") {
  const root = mkdtempSync(join(tmpdir(), "sdde load (t) "));
  dirs.push(root);
  const dir = join(root, at);
  cpSync(fixtures, dir, { recursive: true });
  return { root, dir };
}
const read = (dir: string, name: string) => JSON.parse(readFileSync(join(dir, name), "utf8"));
// Rewrite a data file; `listed` also updates its manifest entry, as a real capture would.
function write(dir: string, name: string, text: string, listed = true) {
  writeFileSync(join(dir, name), text);
  if (!listed) return;
  const manifest = read(dir, "manifest.json");
  manifest[name] = createHash("sha256").update(text).digest("hex");
  writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest));
}

describe("loadTraces", () => {
  it("loads the fixture capture", () => {
    const traces = loadTraces(fixtures, schema);
    expect(traces.map((t) => [t.id, t.steps.length])).toEqual([["concept-commit", 3]]);
  });

  it("returns a second valid trace of the same folder too", () => {
    const { dir } = copy();
    write(dir, "traces/second.json", JSON.stringify({ ...read(dir, TRACE), id: "second" }));
    expect(loadTraces(dir, schema).map((t) => t.id)).toEqual(["concept-commit", "second"]);
  });

  it("fails for a trace naming a card that cards.json does not have", () => {
    const { dir } = copy();
    const trace = read(dir, TRACE);
    trace.steps[1].cards.push("iceberg--nope");
    write(dir, TRACE, JSON.stringify(trace));
    expect(() => loadTraces(dir, schema)).toThrow("'iceberg--nope' is not a card in cards.json");
  });

  it.each([TRACE, "cards.json"])("fails when %s differs from its manifest sha256", (name) => {
    const { dir } = copy();
    write(dir, name, readFileSync(join(dir, name), "utf8") + " ", false);
    expect(() => loadTraces(dir, schema)).toThrow(`${name}: sha256 differs from manifest.json`);
  });

  it("fails for a trace the manifest does not list", () => {
    const { dir } = copy();
    cpSync(join(dir, TRACE), join(dir, "traces/stray.json"));
    expect(() => loadTraces(dir, schema)).toThrow("traces/stray.json: not listed in manifest.json");
  });

  it("fails for a listed trace that is not on disk", () => {
    const { dir } = copy();
    rmSync(join(dir, TRACE));
    expect(() => loadTraces(dir, schema)).toThrow("concept-commit.json");
  });

  it("fails when there is no trace at all", () => {
    const { dir } = copy();
    rmSync(join(dir, TRACE));
    const manifest = read(dir, "manifest.json");
    delete manifest[TRACE];
    writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest));
    expect(() => loadTraces(dir, schema)).toThrow("no traces");
  });

  it("names the file for text that is not JSON", () => {
    const { dir } = copy();
    write(dir, TRACE, "{");
    expect(() => loadTraces(dir, schema)).toThrow(`${TRACE}: not JSON`);
  });

  it("names the file and the JSON path of a malformed trace", () => {
    const { dir } = copy();
    const trace = read(dir, TRACE);
    trace.steps[1].phase = "nope";
    write(dir, TRACE, JSON.stringify(trace));
    expect(() => loadTraces(dir, schema)).toThrow(`${TRACE}: $.steps[1].phase`);
  });

  type Broken = (t: ReturnType<typeof read>) => void;
  const A = "warehouse/db/orders/data/a.parquet";
  const gone = (op: string) => ({ op, path: "warehouse/nope", kind: "data", bytes: 1 });
  it.each<[string, Broken, string]>([
    ["unreferences a missing file", (t) => t.steps[1].diff.files.push(gone("unreference")), "$.steps[1].diff.files[1]: "],
    ["deletes a missing file", (t) => t.steps[2].diff.files.push(gone("delete")), "$.steps[2].diff.files[0]: "],
    ["moves a pointer from the wrong value", (t) => (t.steps[2].diff.pointers[0].from = "x"), "$.steps[2].diff.pointers[0].from: "],
    ["has a final with another size", (t) => (t.final.files[A].bytes = 7), `$.final.files['${A}'].bytes: `],
    ["has a final missing a file", (t) => delete t.final.files[A], `$.final.files['${A}']: `],
    ["has a final with an extra pointer", (t) => (t.final.pointers.extra = null), "$.final.pointers.extra: "],
    ["has a final with an extra table", (t) => (t.final.rows.t = [{ id: 1 }]), "$.final.rows.t: "],
  ])("fails for a trace that %s", (_, broken, at) => {
    const { dir } = copy();
    const trace = read(dir, TRACE);
    broken(trace);
    write(dir, TRACE, JSON.stringify(trace));
    expect(() => loadTraces(dir, schema)).toThrow(`${TRACE}: ${at}`);
  });
});

describe("loadTraces row and file fold", () => {
  const row = (order_id: number, status: string) => ({ status, order_id });
  const A = "warehouse/db/orders/data/a.parquet";
  // The fixture trace with rows inserted out of order, a table emptied again and a file deleted.
  function folded() {
    const { dir } = copy();
    const trace = read(dir, TRACE);
    trace.steps[0].diff.rows = [row(2, "paid"), row(1, "sent"), row(1, "paid")].map((after) => ({
      table: "db.orders", op: "insert", key: String(after.order_id), after,
    }));
    trace.steps[1].diff.rows = [
      { table: "gone", op: "insert", key: "1", after: row(1, "paid") },
      { table: "gone", op: "delete", key: "1", before: row(1, "paid") },
    ];
    const deleted = { ...trace.final.files[A], op: "delete" };
    trace.steps[2].diff.files = [deleted];
    trace.final.files[A] = deleted;
    // As src/sdde/trace/build.py stores it: by order_id, then sorted-key JSON.
    trace.final.rows = { "db.orders": [row(1, "paid"), row(1, "sent"), row(2, "paid")] };
    return { dir, trace };
  }

  it("accepts a sorted final, a kept delete entry and an omitted empty table", () => {
    const { dir, trace } = folded();
    write(dir, TRACE, JSON.stringify(trace));
    expect(loadTraces(dir, schema)).toHaveLength(1);
  });

  it("fails when one row of final is corrupted", () => {
    const { dir, trace } = folded();
    trace.final.rows["db.orders"][2].status = "void";
    write(dir, TRACE, JSON.stringify(trace));
    expect(() => loadTraces(dir, schema)).toThrow(`${TRACE}: $.final.rows['db.orders'][2].status: `);
  });
});

describe("loadCards", () => {
  it("loads quoted cards and 'docs do not say' cards", () => {
    expect(loadCards(fixtures).map((c) => [c.id, c.quote])).toEqual([
      ["iceberg--fixture-quoted", "Fixture quote."],
      ["iceberg--fixture-silent", null],
    ]);
  });

  it("fails when cards.json differs from its manifest sha256", () => {
    const { dir } = copy();
    write(dir, "cards.json", readFileSync(join(dir, "cards.json"), "utf8") + " ", false);
    expect(() => loadCards(dir)).toThrow("cards.json: sha256 differs from manifest.json");
  });

  it("fails when cards.json is not an array", () => {
    const { dir } = copy();
    write(dir, "cards.json", "{}");
    expect(() => loadCards(dir)).toThrow("cards.json: $: must be array");
  });

  type Cards = Record<string, unknown>[];
  it.each<[string, (c: Cards) => void, string]>([
    ["an http url", (c) => (c[0].url = "http://iceberg.apache.org/"), "$[0].url"],
    ["an http checked url on a null-quote card", (c) => (c[1].checked = "http://iceberg.apache.org/"), "$[1].checked"],
    ["an http url on a null-quote card", (c) => (c[1].url = "http://iceberg.apache.org/"), "$[1].url"],
    ["an empty quote", (c) => (c[0].quote = ""), "$[0].quote"],
    ["a null quote without checked", (c) => delete c[1].checked, "$[1]: must have required property 'checked'"],
    ["a missing claim", (c) => delete c[0].claim, "$[0]: must have required property 'claim'"],
    ["a misspelt field", (c) => (c[0].qoute = "x"), "$[0]: must NOT have additional properties: qoute"],
    ["an id of another tool", (c) => (c[0].tool = "postgres"), "$[0].id: 'iceberg--fixture-quoted' does not start with 'postgres--'"],
    ["a repeated id", (c) => (c[1].id = c[0].id), "$[1].id: 'iceberg--fixture-quoted' is used by an earlier card"],
  ])("rejects %s", (_, broken, message) => {
    const { dir } = copy();
    const cards = read(dir, "cards.json");
    broken(cards);
    write(dir, "cards.json", JSON.stringify(cards));
    expect(() => loadCards(dir)).toThrow(`cards.json: ${message}`);
  });
});

// Each test starts Node or npm.
describe("npm run check:data", { timeout: 30_000 }, () => {
  const script = path("../../scripts/check-data.ts");
  const check = (cwd: string, ...args: string[]) =>
    spawnSync(process.execPath, ["--conditions=react-server", "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", script, ...args], { cwd, encoding: "utf8" });

  it("is wired to the script these tests run", () => {
    expect((pkg.scripts as Record<string, string>)["check:data"]).toBe(
      "node --conditions=react-server --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/check-data.ts",
    );
  });

  // Through npm itself, from site/. The arguments are relative, so the shell needs no quoting.
  const npmCheck = (dir: string) =>
    spawnSync(`npm run check:data -- ${dir} ../schema/trace.schema.json`, { cwd: path("../.."), shell: true, encoding: "utf8" });

  it("exits 0 as an npm script on a good folder", () => {
    const run = npmCheck("tests/fixtures/capture");
    expect(run.status, run.stderr).toBe(0);
    expect(run.stdout).toContain("1 traces, 2 cards");
  });

  it("exits 1 as an npm script on a bad folder", () => {
    const run = npmCheck("tests/fixtures/nope");
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("check:data failed");
  });

  it("reads src/generated with its own schema copy by default", () => {
    const { root, dir } = copy("src/generated");
    cpSync(schema, join(dir, "trace.schema.json"));
    const run = check(root);
    expect(run.stderr).toBe("");
    expect(run.stdout).toContain("1 traces, 2 cards");
    expect(run.status).toBe(0);
  });

  it("takes the data folder and the schema path as arguments", () => {
    expect(check(path("../.."), "tests/fixtures/capture", "../schema/trace.schema.json").status).toBe(0);
  });

  it("exits 1 when there is no generated data", () => {
    const run = check(copy().root);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("manifest.json");
  });

  it("exits 1 when the default schema copy is missing", () => {
    const run = check(copy("src/generated").root);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("trace.schema.json");
  });

  it("exits 1 and names the file for a stale copy", () => {
    const { dir } = copy();
    write(dir, TRACE, "{}", false);
    const run = check(path("../.."), dir, schema);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain(`${TRACE}: sha256 differs`);
  });
});

describe("remark-collect-cites", () => {
  const cite = (id: unknown, type = "mdxJsxTextElement") => ({
    type,
    name: "Cite",
    attributes: [{ type: "mdxJsxAttribute", name: "id", value: id }],
    children: [],
  });
  const run = (...children: object[]) => {
    const file = { data: {} as { cites?: string[] } };
    remarkCollectCites()({ type: "root", children }, file);
    return file.data.cites;
  };

  it("records Cite ids in document order, nested ones too", () => {
    const paragraph = { type: "paragraph", children: [cite("a--b")] };
    expect(run(paragraph, cite("c--d", "mdxJsxFlowElement"), { type: "text" })).toEqual(["a--b", "c--d"]);
  });

  it.each([undefined, "", "   ", "\t\n", { type: "mdxJsxAttributeValueExpression", value: "id" }])(
    "fails the build for a Cite id that is not a literal (%o)",
    (id) => {
      expect(() => run(cite(id))).toThrow("<Cite> needs a literal id");
    },
  );
});
