// @vitest-environment node
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadViews } from "@/components/page/concept-data";
import { pages } from "@/content/registry";
import type { Trace } from "@/player/types";

vi.mock("server-only", () => ({}));

const SQL = "SELECT 1;\n";
const FILES: Record<string, string> = {
  "views/captured/a/metadata.json": '{"current-snapshot-id": "5414115120369836327"}',
  "views/captured/a/scan.json": '{"row_count": 5}',
  "views/sql/source/010.sql": SQL,
  "views/rows/warehouse/db/data/f.parquet.json": '{"total": 155}',
};

// One reference of each kind of draft-contract section 2.
const trace = {
  initial: { files: {} },
  steps: [
    {
      diff: {
        files: [
          { path: "warehouse/db/data/f.parquet", kind: "data", op: "write" },
          { path: "warehouse/db/metadata/m.json", kind: "metadata", op: "write", view: "captured/a/metadata.json" },
        ],
      },
    },
    { view: "data/orders/captured/a/scan.json", sql: { path: "data/orders/sql/source/010.sql" }, diff: { files: [] } },
  ],
} as unknown as Trace;

let dir: string;
function folder(files = FILES) {
  dir = mkdtempSync(join(tmpdir(), "sdde views "));
  const manifest: Record<string, string> = {};
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), body);
    manifest[name] = createHash("sha256").update(body).digest("hex");
  }
  writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest));
  return dir;
}
afterEach(() => dir && rmSync(dir, { recursive: true, force: true }));

describe("loadViews", () => {
  it("keys every referenced file as the block asks for it", () => {
    expect(loadViews(trace, folder())).toEqual({
      "captured/a/metadata.json": { "current-snapshot-id": "5414115120369836327" },
      "captured/a/scan.json": { row_count: 5 },
      "sql/source/010.sql": SQL,
      "rows/warehouse/db/data/f.parquet.json": { total: 155 },
    });
  });

  it.each(["views/captured/a/metadata.json", "views/sql/source/010.sql"])("refuses a stale copy of %s", (name) => {
    folder();
    writeFileSync(join(dir, name), "{}");
    expect(() => loadViews(trace, dir)).toThrow(`${name}: sha256 differs`);
  });

  it("refuses a referenced file the manifest does not list", () => {
    const rest = Object.fromEntries(Object.entries(FILES).filter(([name]) => !name.includes("scan")));
    expect(() => loadViews(trace, folder(rest))).toThrow("views/captured/a/scan.json: not listed");
  });
});

describe("the concept page's citations", () => {
  const entry = pages.find((p) => p.slug === "iceberg-one-commit")!;
  const mdx = readFileSync(join(process.cwd(), "src/content/concepts/iceberg-one-commit.mdx"), "utf8");
  const cited = [...new Set([...mdx.matchAll(/<Cite id="([^"]+)"/g)].map((m) => m[1]))];

  it("are numbered by the registry in first-appearance order", () => {
    expect(cited.length).toBeGreaterThan(0);
    expect(entry.cards).toEqual(cited);
  });

  it("each have a source card", () => {
    const missing = cited.filter((id) => !existsSync(join(process.cwd(), "..", "content/sources", `${id.replace("--", "/")}.md`)));
    expect(missing).toEqual([]);
  });

  it("records the versions the page describes", () => {
    expect(entry.versions).toEqual({ iceberg: "1.12.0", pyiceberg: "0.12.0" });
  });
});
