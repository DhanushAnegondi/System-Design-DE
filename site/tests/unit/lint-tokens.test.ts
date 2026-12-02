// @vitest-environment node
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const path = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const read = (rel: string) => readFileSync(path(rel), "utf8");
const lint = (...args: string[]) =>
  spawnSync(process.execPath, [path("../../scripts/lint-tokens.mjs"), ...args], {
    cwd: path("../.."),
    encoding: "utf8",
  });

describe("lint-tokens.mjs, run as a script", () => {
  it("passes on src/ with no arguments", () => {
    const run = lint();
    expect(run.stderr).toBe("");
    expect(run.status).toBe(0);
  });

  it("exits 1 on the planted fixture and names every planted line", () => {
    const run = lint("tests/fixtures/lint-tokens-bad.tsx");
    expect(run.status).toBe(1);
    const lines = [...run.stderr.matchAll(/lint-tokens-bad\.tsx:(\d+) /g)].map((m) => Number(m[1]));
    expect(lines).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it("checks only the files it is given, and fails when one of several is bad", () => {
    expect(lint("src/lib/utils.ts", "src/styles/tokens.css").status).toBe(0);
    expect(lint("src/lib/utils.ts", "tests/fixtures/lint-tokens-bad.tsx").status).toBe(1);
  });

  it("lints an excluded vendored file when it is named", () => {
    expect(lint("src/components/charts/gradients.tsx").status).toBe(1);
  });

  it("exits 2 for a file that does not exist", () => {
    expect(lint("src/nope.tsx").status).toBe(2);
  });
});

// tokens.css against its two sources: 02 section 2 (names) and light-tokens.json (light values).
type Block = { selectors: string[]; decls: Map<string, string> };
const blocks = (): Block[] =>
  [...read("../../src/styles/tokens.css").replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(
    ([, selector, body]) => ({
      selectors: selector.split(",").map((s) => s.trim()),
      decls: new Map([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()])),
    }),
  );
const declared = (selector: string) =>
  new Map(blocks().filter((b) => b.selectors.includes(selector)).flatMap((b) => [...b.decls]));

function specNames(): string[] {
  const doc = read("../../../docs/plan/02-design-system.md");
  const section = doc.slice(doc.indexOf("### 2.2"), doc.indexOf("## 3. Light and dark"));
  const names = section
    .split("\n")
    .filter((line) => line.startsWith("|"))
    // The token column is the first or second cell that opens with a backticked custom property.
    .map((line) => line.split("|").slice(1, 3).map((c) => c.trim()).find((c) => c.startsWith("`--")) ?? "")
    .flatMap((cell) => [...cell.matchAll(/`(--[a-z0-9-]+?)(?:(\d)\.\.(\d))?`/g)])
    .flatMap(([, name, from, to]) =>
      from ? Array.from({ length: +to - +from + 1 }, (_, i) => `${name}${+from + i}`) : [name],
    );
  const spacing = section.slice(section.indexOf("Scale (SLOP"), section.indexOf("(20 and 40"));
  return [...new Set([...names, ...[...spacing.matchAll(/`(--s-\d+) /g)].map((m) => m[1])])];
}

// No CSS value in 02 ("to be measured in Phase 1; do not hand-pick").
const noValue = ["--ease-in", "--ease-out", "--ease-inout"];
// Light value only: --status-fail and --accent-tint have no dark value in 02.
const noDark = ["--accent-tint", "--status-fail"];

describe("tokens.css", () => {
  const light = () => new Map(declared(":root"));
  const dark = () => declared('[data-theme="dark"]');
  // 2.5-2.9 hold no colour: dark inherits the one value.
  const shared = /^--(font|num|t-|s-|r-|border$|stroke|dash|focus-ring|ease|spring|d-|stagger)/;
  // Aliases declared once for both modes resolve per mode, so the dark block does not repeat them.
  const aliases = () => declared("[data-tool]");

  it("holds no design-lab token (R-10)", () => {
    expect(read("../../src/styles/tokens.css")).not.toMatch(/--lab-|data-register="lab"/);
  });

  it("has every DS 2.2-2.9 name with a light value", () => {
    const names = specNames();
    expect(names.length).toBeGreaterThan(80);
    expect(names).toEqual(expect.arrayContaining(["--ground", "--accent-ramp-4", "--t-h1", "--s-16", "--d-rm"]));
    expect(names.filter((n) => !light().has(n))).toEqual(noValue);
  });

  it("has a dark value for every name that 02 gives one", () => {
    const missing = specNames().filter(
      (n) => !shared.test(n) && !aliases().has(n) && (!dark().has(n) || dark().get(n) === "initial"),
    );
    expect(missing.sort()).toEqual(noDark);
  });

  it("matches every light value in light-tokens.json", () => {
    const json = JSON.parse(read("../../../results/sprint-1/run/light-tokens.json")) as {
      tokens: { token: string; tool: string; value: string }[];
    };
    expect(json.tokens.length).toBeGreaterThan(20);
    for (const { token, tool, value } of json.tokens) {
      const block = declared(tool === "all" || tool === "iceberg" ? ":root" : `[data-tool="${tool}"]`);
      expect(`${tool} ${token} ${block.get(token)}`).toBe(`${tool} ${token} ${value}`);
    }
  });
});
