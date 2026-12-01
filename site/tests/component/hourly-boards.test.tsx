// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it, vi } from "vitest";
import { pages } from "@/content/registry";
import parts from "@/components/stages/idempotent-hourly-orders-load";
import { hourlyBoards } from "@/components/stages/idempotent-hourly-orders-load/boards";

vi.mock("next/font/google", () => ({ IBM_Plex_Mono: () => ({ className: "plex" }) }));
vi.mock("server-only", () => ({}));

/** The wide drawing of one board, as words. */
function words(id: string) {
  const board = hourlyBoards.find((b) => b.id === id)!;
  const { container } = render(<>{board.content}</>);
  const text = [...container.querySelectorAll(".sd-board-wide text")].map((t) => t.textContent).join(" | ");
  cleanup();
  return text;
}
const has = (text: string, values: string[]) => values.forEach((value) => expect(text).toContain(value));
const flat = (text: string) => text.replace(/\s+/g, " ").trim();

it("has six boards in reading order", () => {
  expect(hourlyBoards.map((b) => b.id)).toEqual(["architecture", "sizing", "recovery", "outcomes", "snapshots", "scale"]);
});

// Every value below is hand-copied from data/orders/ (extract meta, verify captures, estimates).
it("draws the pipeline with both load branches and marks the scheduler as proposed", () => {
  const text = words("architecture");
  has(text, ["public.orders", "load_0001: 155 rows", "load_0002: 7 rows", "load_0003: 9 rows", "db.orders", "db.orders_naive", "upsert", "append", "overwrite"]);
  expect(text).toMatch(/Airflow.*\(proposed\)/i);
  expect(text).not.toMatch(/captured|not run/i);
});

it("states requirements, grain and the assumed arithmetic", () => {
  const text = words("sizing");
  has(text, ["order_id", "day(placed_at)", "500,000", "1,500,000", "187,500", "48", "168"]);
  expect(text).toMatch(/assumed/i);
});

it("shows the late change the overlap picked up, and what is only proposed", () => {
  const text = words("recovery");
  has(text, ["00:50:00", "02:00:00", "10 min", "ord_4821", "00:53:00", "refunded", "5 updated", "2 inserted"]);
  expect(text).toMatch(/Example times.*00:59:58/i);
  expect(text).toMatch(/crash.*proposed/i);
  expect(text).not.toMatch(/not tested|not timed|captured/i);
});

it("compares the two loads on the captured numbers", () => {
  const text = words("outcomes");
  has(text, ["31,087.78", "28,230.95", "57,663.57", "27,330.18", "ord_5012"]);
  // A table is drawn column by column: the steps, then naive top to bottom, then idempotent.
  has(text, [
    "naive | 155 | 162 | 171 | 180 | 329 | idempotent | 155 | 158 | 160 | 160 | 154", // rows
    "naive | 0 | 4 | 10 | 11 | 152 | idempotent | 0 | 0 | 0 | 0 | 0", // duplicate keys (020)
    "naive | 0 | 4 | 11 | 20 | 169 | idempotent | 0 | 0 | 0 | 0 | 6", // row diff (030)
  ]);
});

it("shows the snapshot log and the one false row-drop alert, with the committed SQL", () => {
  const text = words("snapshots");
  has(text, ["overwrite", "153", "158", "+5", "160", "+2", "delete", "-155", "154", "+149"]);
  const sql = flat(readFileSync(resolve(__dirname, "../../../sql/observe/020_row_drop_alert.sql"), "utf-8"));
  const { container } = render(<>{hourlyBoards.find((b) => b.id === "snapshots")!.content}</>);
  const lines = [...container.querySelectorAll(".sd-board-wide [data-sql] text")].map((t) => flat(t.textContent!));
  cleanup();
  expect(lines.length).toBeGreaterThan(1);
  for (const line of lines) expect(sql).toContain(line);
});

it("states production scale with no disclaimer", () => {
  const text = words("scale");
  has(text, ["150,000,000", "1,736.11", "5,208.33", "18 GB", "log capture service", "Kafka", "Flink"]);
  expect(text).not.toMatch(/not run/i);
});

it("puts the boards first and keeps the interactive walkthrough in the page", () => {
  const entry = pages.find((p) => p.slug === "idempotent-hourly-orders-load")!;
  const { container, getByRole } = render(<>{parts(entry).top}</>);
  expect((getByRole("radio", { name: "Static" }) as HTMLElement).getAttribute("aria-checked")).toBe("true");
  expect(getByRole("tab", { name: "Architecture" })).toBeTruthy();
  const walk = container.querySelector('[data-section="arch"]')!;
  expect(walk.closest("[hidden]")).toBeTruthy();
  cleanup();
});
