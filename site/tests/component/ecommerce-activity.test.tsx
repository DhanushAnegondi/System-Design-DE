// G18 page parts: what the reader sees, against values worked out by hand from content/claims/g18.md.
// Docs only: nothing is run, so the numbers are arithmetic from assumed inputs and the messages an illustration.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import parts from "@/components/stages/ecommerce-activity";
import { EventTables, Kept, ReportTables, Rates, TenTimes } from "@/components/stages/ecommerce-activity/data";
import { SIZES } from "@/components/stages/ecommerce-activity/rules";
import { MOMENTS } from "@/components/stages/ecommerce-activity/scenes";
import { placeTiers } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "ecommerce-activity";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

// Through a variable: Vite rewrites a `new URL` written in place into an asset address.
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/questions/${SLUG}.mdx`);
const plain = () => page().replace(/<Cite [^>]*\/>/g, "").replace(/[`*]/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");

function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}

describe("ecommerce activity", () => {
  it("is registered as a 25 minute docs question that cites only listed cards", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect([entry.kind, entry.evidence]).toEqual(["question", "docs"]);
    expect(entry.kind === "question" && entry.minutes).toBe(25);
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    expect(used.length).toBeGreaterThan(20);
    for (const id of used) expect(entry.cards, id).toContain(id);
  });

  it("steps visit v-81: a resend adds no kept row but a second live add, and the paid order shows after the export", () => {
    const { container } = render(<>{parts().top}</>);
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Interactive" })));
    const totals = () => [...container.querySelectorAll("[data-totals] dd")].map((d) => d.textContent);
    // kept rows; visits at view, add, checkout, confirmation; live adds; orders; capture rate.
    expect(totals()).toEqual(["0", "0, 0, 0, 0", "0", "not loaded", "not shown"]);
    const want = [
      ["1", "1, 0, 0, 0", "0", "not loaded", "not shown"],
      ["2", "1, 0, 0, 0", "0", "not loaded", "not shown"],
      ["3", "1, 1, 0, 0", "1", "not loaded", "not shown"],
      ["3", "1, 1, 0, 0", "2", "not loaded", "not shown"],
      ["4", "1, 1, 1, 0", "2", "not loaded", "not shown"],
      ["4", "1, 1, 1, 0", "2", "not loaded", "not shown"],
      ["4", "1, 1, 1, 0", "2", "1", "0 of 1"],
    ];
    want.forEach((values, i) => {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(totals(), `step ${i + 1}`).toEqual(values);
    });
    expect([...container.querySelectorAll("[data-message]")].map((e) => e.getAttribute("data-state"))).toEqual(["kept", "kept", "kept", "resend", "kept", "order"]);
    // Step 7 is the last: another press changes nothing.
    fireEvent.click(screen.getByRole("button", { name: "next" }));
    expect(totals()).toEqual(want[6]);
  });

  it("computes the sizes from the assumed shop", () => {
    expect(SIZES.merge).toBe(138_900);
    expect(SIZES.matchIds).toBe(280_000_000);
    expect([SIZES.slots, SIZES.slotsTen]).toEqual([3, 24]);
    expect([SIZES.orderRows, SIZES.orderBytes, SIZES.liveItems]).toEqual([1_750_000, 1_750_000_000, 5_760]);
    render(
      <>
        <Rates />
        <Kept />
        <TenTimes />
      </>,
    );
    // 1,000,000 x 40; / 86,400 = 463; x 10; x 1 KB.
    expect(rows("Estimated, assuming 1,000,000 visits a day, 40 events a visit, 1 KB an event").map((x) => x[1])).toEqual(["40,000,000", "about 463", "about 4,630", "40 GB"]);
    // 40 GB x 90 = 3.6 TB; 40 x 7 x 3 = 840 GB.
    expect(rows("Estimated storage, before compression and headroom").map((x) => x[1])).toEqual(["3.6 TB", "840 GB"]);
    // 3 days x 40 million; 4,630 / 2,000 rounds up to 3, 46,300 / 2,000 to 24.
    expect(rows("Estimated, today and with 10 times the traffic").map((x) => x.slice(1))).toEqual([
      ["120 million", "1.2 billion"],
      ["4,630", "46,300"],
      ["3", "24"],
    ]);
    for (const table of screen.getAllByRole("table")) expect(table.querySelectorAll("tbody tr").length).toBeLessThanOrEqual(5);
  });

  it("shows each table with what keys it", () => {
    render(
      <>
        <EventTables />
        <ReportTables />
      </>,
    );
    const keys = (caption: string) => rows(caption).map((x) => [x[0], x[1].split(". Key: ")[1]]);
    expect(keys("Event tables")).toEqual([
      ["event_raw", "none, append only"],
      ["event", "event_id"],
      ["blocked_visit", "session_id"],
      ["funnel_day", "day, step"],
    ]);
    expect(keys("Order and report tables")).toEqual([
      ["order_copy", "order_id"],
      ["loaded_day", "day"],
      ["capture_day", "day"],
      ["live counts (DynamoDB)", "step, minute"],
    ]);
  });

  it("states each setting, rule and repair with its condition", () => {
    const text = plain();
    for (const said of [
      // Decisions, with the reversal condition.
      "money comes from the order database; behaviour comes from events", "minimum target lag is 60 seconds", "not a guarantee", "popular shoe", "received time",
      // Collecting.
      "after 3 days", "acks", "min.insync.replicas", "at least two", "7 days", "14 days", "try again",
      // Raw rows and daily numbers.
      "exactly-once", "append-only", "every 5 minutes", "minus 7 days", "does not enforce", "one transaction", "85 days", "Nothing enforces", "90 days", "no data", "14 days",
      // Orders.
      "REPEATABLE READ", "35 full days", "above zero", "max_active_runs", "received that day or the next",
      // Live.
      "allowed lateness is 0", "side output", "idle", "30 seconds", "replaces", "counted twice", "partial", "no live data", "3 minutes", "5 minutes", "10 minutes", "only some phones",
      // Repairs and scale.
      "original received time", "stale", "30 days before", "oldest first", "blocked list", "1.2 billion", "139,000", "1.39 million", "280 million", "30 partitions", "1,750,000", "5,760",
    ]) expect(text.toLowerCase(), said).toContain(said.toLowerCase());
    expect(page()).not.toContain("```");
    expect(page()).not.toContain("<CodeCard");
    expect(page()).not.toMatch(/\bquiet|\breal\b|—/i);
  });

  it("gives self-contained practice with the sheet's answers and five follow-ups", () => {
    const text = plain();
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    expect(page().match(/<Reveal question="Follow-up:/g)).toHaveLength(5);
    // 600,000 x 25; / 86,400 = 173.6; x 800 B; x 7. Then the five messages, and the capture rate.
    for (const said of ["15,000,000", "about 174", "12 GB", "105,000,000", "4 kept rows", "view 2 visits, add 1", "3 view events", "0.61", "Neither", "counted again"]) expect(text, said).toContain(said);
  });

  it("opens on the two paths and the production board", () => {
    window.history.replaceState(null, "", "/?view=static");
    const { container } = render(<>{parts().top}</>);
    expect(container.textContent).toContain("Try it: press Next four times");
    const fork = container.querySelector('.sd-board-stacked svg[aria-label="Shopper events"]')!;
    expect(fork.querySelectorAll("[data-thread]")).toHaveLength(2);
    expect(fork.textContent).toContain("Order database");
    const tabs = screen.getAllByRole("tab").map((t) => t.textContent);
    expect(tabs).toEqual(["Two paths", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const node of arch[SLUG].nodes) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    }
  });

  it("limits each promise to the case it holds in (batch 19 review)", () => {
    const text = plain();
    for (const said of [
      "Copies read by the same run give one row",
      "no earlier than 83 days ago",
      "never a day 85 days old or older",
      "lost or refused events, late confirmations, a slow load or a different order mix",
      "may mean events are lost or refused",
      "zero count over all 35 days",
      "zero included",
    ]) expect(text, said).toContain(said);
    for (const gone of ["a later one is counted again", "means we are losing", "means events are being lost"]) expect(text, gone).not.toContain(gone);
    // The capture rate is computed by the hourly rebuild, not by the export.
    expect(MOMENTS.at(-1)!.title).toContain("rebuild");
  });

  it("draws the wide production board with no arrow crossing another", () => {
    const segments = placeTiers(arch[SLUG], false).edges.flatMap(({ edge, points }) =>
      points.slice(1).map((b, i) => ({ id: `${edge.from}>${edge.to}`, a: points[i], b })),
    );
    const between = (v: number, p: number, q: number) => v > Math.min(p, q) && v < Math.max(p, q);
    const crossings = segments
      .filter((h) => h.a[1] === h.b[1])
      .flatMap((h) =>
        segments
          .filter((v) => v.a[0] === v.b[0] && v.id !== h.id && between(v.a[0], h.a[0], h.b[0]) && between(h.a[1], v.a[1], v.b[1]))
          .map((v) => `${v.id} crosses ${h.id}`),
      );
    expect(crossings).toEqual([]);
  });

  it("draws each writer of the sheet's board table", () => {
    const topic = arch[SLUG];
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(topic.nodes).toHaveLength(11);
    expect(topic.edges).toHaveLength(12);
    expect(into("collector")).toEqual(["apps"]);
    expect(into("kafka")).toEqual(["collector"]);
    expect(into("connector")).toEqual(["kafka"]);
    expect(into("tables")).toEqual(["connector", "export", "tasks"]);
    expect(into("tasks")).toEqual(["tables"]);
    expect(into("export")).toEqual(["orders"]);
    expect(into("flink")).toEqual(["kafka"]);
    expect(into("live")).toEqual(["flink"]);
    expect(into("dash")).toEqual(["live", "tables"]);
    expect(["orders", "export", "live"].map((id) => topic.nodes.find((n) => n.id === id)!.icon)).toEqual(["postgres", "airflow", "dynamodb"]);
  });
});
