// @vitest-environment node
// code.md finding 6 and interrogate.md findings 2 and 3: the build output and the source links.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { flattenSegments } from "../../scripts/flatten-segments.mjs";

const out = (files: Record<string, string>) => {
  const dir = mkdtempSync(join(tmpdir(), "fix-build-"));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dir, dirname(name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  return dir;
};

describe("6: the weight check covers every exported route", () => {
  it("finds routes by itself", () => {
    const dir = out({ "index.html": "<p></p>", "concepts/new-page/index.html": "<p></p>" });
    const run = spawnSync(process.execPath, ["scripts/js-weight.mjs", dir], { encoding: "utf8" });
    rmSync(dir, { recursive: true, force: true });
    expect(run.stderr).toBe("");
    expect(run.stdout).toContain("concepts/new-page: ");
    expect(run.stdout).toMatch(/^\/: /m);
    expect(run.status).toBe(0);
  });
});

describe("prefetch files are named as the client asks for them", () => {
  it("turns the folders Windows writes into dotted file names, and leaves flat ones alone", () => {
    const dir = out({
      "concepts/x/__next.concepts/x/__PAGE__.txt": "page",
      "concepts/x/__next._tree.txt": "tree",
      "patterns/__next.patterns/__PAGE__.txt": "patterns",
    });
    flattenSegments(dir);
    flattenSegments(dir);
    expect(readFileSync(join(dir, "concepts/x/__next.concepts.x.__PAGE__.txt"), "utf8")).toBe("page");
    expect(readFileSync(join(dir, "patterns/__next.patterns.__PAGE__.txt"), "utf8")).toBe("patterns");
    expect(readFileSync(join(dir, "concepts/x/__next._tree.txt"), "utf8")).toBe("tree");
    expect(existsSync(join(dir, "concepts/x/__next.concepts"))).toBe(false);
    rmSync(dir, { recursive: true, force: true });
  });
});

describe("source links land on a section that exists", () => {
  // The ids on the live pages, read over HTTPS on 2026-11-26.
  it.each([
    ["postgres/logical-decoding-wal", "#LOGICALDECODING-EXPLANATION-LOG-DEC"],
    ["postgres/logical-decoding-wal-level", "#LOGICALDECODING-EXPLANATION-LOG-DEC"],
    ["postgres/replica-identity-wal", "#SQL-ALTERTABLE-REPLICA-IDENTITY"],
    ["kafka/consumer-groups-deliver-once-per-group", "#consumer-groups-and-topic-subscriptions-heading"],
  ])("%s", (card, anchor) => {
    const url = /^url: (\S+)/m.exec(readFileSync(`../content/sources/${card}.md`, "utf8"))![1];
    expect(url.endsWith(anchor)).toBe(true);
  });
});
