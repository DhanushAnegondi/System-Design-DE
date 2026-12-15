import { cleanup, render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { loadViews } from "@/components/page/concept-data";
import parts from "@/components/stages/iceberg-one-commit";
import { buildIcebergBoards } from "@/components/stages/iceberg-one-commit/boards";
import { loadTraces } from "@/lib/trace/load";

vi.mock("next/font/google", () => ({ IBM_Plex_Mono: () => ({ className: "plex" }) }));
vi.mock("server-only", () => ({}));

afterEach(cleanup);

const trace = loadTraces().find((t) => t.id === "concept-commit-overwrite")!;
const boards = buildIcebergBoards(trace, loadViews(trace));

function words(id: string) {
  const board = boards.find((b) => b.id === id);
  if (!board) throw new Error(`missing board ${id}`);
  const { container } = render(<>{board.content}</>);
  const text = [...container.querySelectorAll(".sd-board-wide text")].map((t) => t.textContent).join(" | ");
  cleanup();
  return text;
}

const has = (text: string, values: readonly string[]) => values.forEach((value) => expect(text).toContain(value));
const flat = (text: string) => text.replace(/\s+/g, " ").trim();

it("wires five static boards onto iceberg-one-commit in reading order", () => {
  expect(parts().boards).toBeTruthy();
  expect(boards.map((b) => b.id)).toEqual(["rows", "architecture", "scan", "overwrite", "ecosystem"]);
});

// A panel's words run in drawing order, tables column by column, so each string below pins a value to its label.
it("maps real logical rows to immutable Parquet files for load_0002", () => {
  has(words("rows"), [
    "db.orders | snapshot 6543295971949383311 (158 rows)",
    "order_id | ord_4956 | ord_4970 | ord_5019 | ord_4910 | ord_4905 | ord_4878",
    "amount | 54.34 | 84.27 | 35.66 | 112.80 | 80.82 | 116.40",
    "Parquet file | 5330ffa7..parquet | f0a1711e..parquet | 3adbadcd..parquet | Rows | 151 | 4 | 3",
    "60666c27..parquet | 155 rows from load_0001",
  ]);
});

it("draws the three-layer internal architecture and atomic pointer swap", () => {
  const text = words("architecture");
  has(text, [
    "Catalog Layer",
    "Metadata Layer",
    "Data Layer",
    "Iceberg Catalog",
    "catalog.db",
    "00001-e525ef14..metadata.json | previous (load_0001)",
    "00002-6a59e0a8..metadata.json | current (load_0002)",
    "snap-7238262010..avro | Manifest List (snap 1, 155 rows)",
    "snap-6543295971..avro | Manifest List (current, 158 rows, 3 manifests)",
    "60666c27..-m0.avro | Manifest (155 rows) | 5330ffa7..-m0.avro | Manifest (151 rows) | f0a1711e..-m0.avro | Manifest (4 rows) | 3adbadcd..-m0.avro | Manifest (3 rows)",
    "60666c27..parquet | 2026-11-23 | 155 rows (snap 1)",
    "5330ffa7..parquet | 2026-11-23 | 151 rows (live)",
    "f0a1711e..parquet | 2026-11-23 | 4 rows (live)",
    "3adbadcd..parquet | 2026-11-24 | 3 rows (live)",
  ]);
  expect(text).toMatch(/atomic/i);
});

it("shows two-stage scan pruning and snapshot time travel from captured scans", () => {
  has(words("scan"), [
    "8956651577357779245 | filter: placed_at on 2026-11-24",
    "Manifest | 1eccd048..-m0.avro | 3adbadcd..-m0.avro | 06dee1ae..-m0.avro | 53298701..-m0.avro | Day | 2026-11-24 | 2026-11-24 | 2026-11-23 | 2026-11-23 | Files (r) | 1 (2) | 1 (3) | 1 (5) | 2 (150) | Plan | KEEP | KEEP | skip | skip",
    "5 data files -> 2 planned | 5 matching rows returned",
    "723826201028350323",
    "60666c27..parquet | Rows returned: 155",
  ]);
});

it("shows backfill DELETED/ADDED manifest entries and expiry leaving 11 unreferenced files", () => {
  const text = words("overwrite");
  has(text, [
    "Status | DELETED | DELETED | DELETED | ADDED | REUSED | REUSED | Parquet file | 0-06dee1ae..parquet | 0-53298701..parquet | 1-53298701..parquet | 955ce5c6..parquet | 1eccd048..parquet | 3adbadcd..parquet",
    "Rows | 5 | 3 | 147 | 155 | 2 | 3 | Snapshot op",
    "Live total: 160 rows.",
    "Expiry check | Snapshots expired | Unreferenced data files | Unreferenced manifests | Unreferenced manifest lists | Total unreferenced files | Files deleted from disk | Result | 4 (5 kept) | 3 (155, 151, 4) | 4 | 4 | 11 | 0",
    "PyIceberg 0.12.0",
  ]);
  expect(text).not.toMatch(/from docs|not run/i);
});

it("shows writers, catalog, readers, three-way count check SQL, and sizing math", () => {
  const text = words("ecosystem");
  has(text, [
    "PyIceberg 0.12.0",
    "catalog.db",
    "AWS Glue",
    "Spark Iceberg reader",
    "160",
    "1,440",
    "4,320",
    "10,080",
  ]);
  expect(text).not.toMatch(/not run|captured/i);

  const sqlFile = flat(readFileSync(resolve(__dirname, "../../../sql/observe/001_counts_agree.sql"), "utf-8"));
  const { container } = render(<>{boards.find((b) => b.id === "ecosystem")!.content}</>);
  const sqlLines = [...container.querySelectorAll(".sd-board-wide [data-sql] text")].map((t) => flat(t.textContent!));
  cleanup();
  expect(sqlLines.length).toBeGreaterThan(5);
  for (const line of sqlLines) expect(sqlFile).toContain(line);
});

it("contains no machine or warehouse filesystem paths in any board", () => {
  for (const board of boards) {
    const text = words(board.id);
    expect(text, board.id).not.toMatch(/[A-Za-z]:\\|\/Users\/|\/home\/|warehouse\/idempotent\//);
  }
});
