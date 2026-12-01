import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ResultTables } from "@/components/page/result-tables";

vi.mock("server-only", () => ({}));
afterEach(cleanup);

// Hand-copied from data/orders/captured/iceberg/<variant>/step_*_{load_0003_run2,backfill}/verify.json.
const cells = (name: RegExp) =>
  within(screen.getByRole("table", { name }))
    .getAllByRole("row")
    .slice(1)
    .map((row) =>
      within(row)
          .getAllByRole("cell")
          // A status cell reads "pill | detail".
          .map((c) => {
            const pill = c.querySelector("[data-pill]");
            return pill ? [pill.textContent, pill.nextElementSibling?.textContent].filter(Boolean).join(" | ") : c.textContent;
          }),
      );

describe("ResultTables", () => {
  it("shows pass or fail per check, one table per run, naive against idempotent", () => {
    render(<ResultTables />);
    // check, naive, idempotent
    expect(cells(/checks after the rerun/i)).toEqual([
      ["020_duplicate_keys", "fail | 11 rows", "pass"],
      ["030_diff_source", "fail | 20 rows", "pass"],
      // ord_5012, copies 2: read from the captured verify/<load>/load_0003_run2.json.
      // One extract feeds both loads: the second column points back instead of repeating the sentence.
      ["050_extract_duplicates", "fail | 1 row, ord_5012 with 2 copies", "fail | same as naive"],
    ]);
    expect(cells(/checks after the backfill/i)).toEqual([
      ["020_duplicate_keys", "fail | 152 rows", "pass"],
      ["030_diff_source", "fail | 169 rows", "fail | 6 rows, all expected exclusions"],
      ["050_extract_duplicates", "N/A | no hourly extract", "N/A | same as naive"],
    ]);
  });

  it("marks pass and fail with their own shape, not only a colour", () => {
    render(<ResultTables />);
    const marks = within(screen.getByRole("table", { name: /checks after the rerun/i }))
      .getAllByRole("row")
      .slice(1)
      .map((row) => within(row).getAllByRole("cell").slice(1).map((c) => c.querySelector("[data-mark]")?.getAttribute("data-mark")));
    expect(marks).toEqual([["fail", "pass"], ["fail", "pass"], ["fail", "fail"]]);
    const path = (m: string) => document.querySelector(`[data-mark="${m}"] path`)!.getAttribute("d");
    expect(path("pass")).not.toBe(path("fail"));
  });

  it("shows the captured row counts and sums", () => {
    render(<ResultTables />);
    expect(within(screen.getByRole("table", { name: /totals/i })).getByText("Sum of order amounts")).toBeTruthy();
    // after, load, rows, orders, amount
    expect(cells(/totals/i)).toEqual([
      ["rerun", "naive", "180", "160", "31087.78"],
      ["rerun", "idempotent", "160", "160", "28230.95"],
      ["backfill", "naive", "329", "160", "57663.57"],
      ["backfill", "idempotent", "154", "154", "27330.18"],
    ]);
  });

  it("fails when a result file is not in the manifest", () => {
    const dir = mkdtempSync(join(tmpdir(), "results-"));
    writeFileSync(join(dir, "manifest.json"), "{}");
    expect(() => render(<ResultTables dir={dir} />)).toThrow(/load_0003_run2\.json: not listed/);
  });
});
