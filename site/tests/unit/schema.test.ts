// @vitest-environment node
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it, vi } from "vitest";
import pkg from "../../package.json";

vi.mock("server-only", () => ({}));
import { traceParser } from "@/lib/trace/schema";

const path = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const schema = path("../../../schema/trace.schema.json");
const cardIds = new Set(["iceberg--fixture-quoted", "iceberg--fixture-silent"]);
const fixture = () =>
  JSON.parse(readFileSync(path("../fixtures/capture/traces/concept-commit.json"), "utf8"));

describe("traceParser", () => {
  const parse = traceParser(schema, cardIds);

  it("returns the hand-derived valid fixture unchanged", () => {
    expect(parse(fixture())).toEqual(fixture());
  });

  // The first five are the broken fixtures 03 section 9.1 names.
  it.each<[string, (t: ReturnType<typeof fixture>) => void, string]>([
    ["index gap", (t) => (t.steps[1].index = 2), "$.steps[1].index: 2 is not the array position 1"],
    ["unknown diff key", (t) => (t.steps[1].diff.pointer = []), "$.steps[1].diff: must NOT have additional properties: pointer"],
    ["step without card", (t) => (t.steps[2].cards = []), "$.steps[2].cards: must NOT have fewer than 1 items"],
    ["step without title", (t) => delete t.steps[0].title, "$.steps[0]: must have required property 'title'"],
    ["unknown phase", (t) => (t.steps[2].phase = "expire"), "$.steps[2].phase: 'expire' is not a phases[].id"],
    ["repeated step id", (t) => (t.steps[2].id = "write-data"), "$.steps[2].id: 'write-data' is used by an earlier step"],
    ["unknown card", (t) => t.steps[1].cards.push("iceberg--nope"), "$.steps[1].cards[1]: 'iceberg--nope' is not a card in cards.json"],
    ["bad value under a path key", (t) => (t.final.files["warehouse/db/orders/data/a.parquet"].bytes = -1), "$.final.files['warehouse/db/orders/data/a.parquet'].bytes: must be >= 0"],
  ])("rejects %s and names the JSON path", (_, broken, message) => {
    const trace = fixture();
    broken(trace);
    expect(() => parse(trace)).toThrow(message);
  });

  it("rejects a trace with no steps", () => {
    expect(() => parse({ ...fixture(), steps: [] })).toThrow("$.steps: must NOT have fewer than 1 items");
  });

  it.each([null, []])("rejects non-object input %j at $", (input) => {
    expect(() => parse(input)).toThrow("$: must be object");
  });

  it("takes phase ids from the trace, not from a fixed list", () => {
    const trace = fixture();
    trace.phases[1].id = trace.steps[2].phase = "anything-at-all";
    expect(() => parse(trace)).not.toThrow();
  });

  it("fails when the validator schema file is missing", () => {
    expect(() => traceParser(path("nope.schema.json"), cardIds)).toThrow("nope.schema.json");
  });
});

// What a person (or `next build`) triggers: the npm hook, run from site/ on a clean output path.
describe("npm run pretypecheck", () => {
  it("is prebuild plus next typegen, which next build already does itself", () => {
    expect(pkg.scripts.pretypecheck).toBe(`${pkg.scripts.prebuild} && next typegen`);
  });

  it("writes src/generated/trace.d.ts", { timeout: 60_000 }, () => {
    const types = path("../../src/generated/trace.d.ts");
    rmSync(types, { force: true });
    const run = spawnSync("npm run pretypecheck", { cwd: path("../.."), shell: true, encoding: "utf8" });
    expect(run.status, run.stderr).toBe(0);
    expect(readFileSync(types, "utf8")).toContain("export interface Trace");
  });
});

// The package.json script itself, run where its relative default paths point at a scratch tree.
// Each test starts npm.
describe("npm run gen:types", { timeout: 30_000 }, () => {
  const dirs: string[] = [];
  afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
  const scratch = () => {
    // Spaces and parentheses, like the real project path.
    const dir = mkdtempSync(join(tmpdir(), "sdde gen (t) "));
    dirs.push(dir);
    return dir;
  };
  const genTypes = (cwd: string, args = "") => {
    const env = { ...process.env };
    const key = Object.keys(env).find((k) => k.toUpperCase() === "PATH") ?? "PATH";
    env[key] = path("../../node_modules/.bin") + delimiter + env[key];
    return spawnSync(`${pkg.scripts["gen:types"]} ${args}`, { cwd, env, shell: true, encoding: "utf8" });
  };
  const output = (cwd: string) => join(cwd, "src/generated/trace.d.ts");

  it("reads src/generated/trace.schema.json by default and writes trace.d.ts", () => {
    const cwd = scratch();
    mkdirSync(join(cwd, "src/generated"), { recursive: true });
    cpSync(schema, join(cwd, "src/generated/trace.schema.json"));
    expect(genTypes(cwd).status).toBe(0);
    const types = readFileSync(output(cwd), "utf8");
    for (const name of ["interface Trace", "interface Step", "interface Diff", "interface State"]) {
      expect(types).toContain(`export ${name}`);
    }
  });

  it("takes the input path as its argument and creates the output folder", () => {
    const cwd = scratch();
    cpSync(schema, join(cwd, "in.schema.json"));
    expect(genTypes(cwd, "in.schema.json").status).toBe(0);
    expect(readFileSync(output(cwd), "utf8")).toContain("export interface Trace");
  });

  it("exits 1 and writes nothing for a missing input", () => {
    const cwd = scratch();
    expect(genTypes(cwd).status).toBe(1);
    expect(genTypes(cwd, "nope.json").status).toBe(1);
    expect(existsSync(output(cwd))).toBe(false);
  });
});
