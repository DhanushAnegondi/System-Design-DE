// P29 page parts: what the reader sees, against values worked out by hand from the fixed input of
// content/claims/p29.md (7 days of 40 rides at a median fare of 12.00, then five day-8 batches).
// The printed SQL is compared with the file the run used.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { placeTiers } from "@/components/preview/layout";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/data-profiling-observers";
import { AlertAnswers, Card, Day8, HardRules, ScaleCost, SoftRules, WhichOne } from "@/components/stages/data-profiling-observers/data";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { stripSqlComments } from "@/lib/sql";
import { PlayerProvider } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "data-profiling-observers";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/concepts/${SLUG}.mdx`);
const plain = () => page().replace(/`/g, "").replace(/\*\*/g, "");

function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}

describe("profiling observers", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  // W16: what a reader copies is what the run executed. Any drift between the page and the file fails here.
  it("prints every card exactly as sql/patterns/p29/cards.sql holds it, less SQL comments", () => {
    const [, ...split] = read("../../../sql/patterns/p29/cards.sql").split(/^-- step: (\w+)\n/m);
    const file = new Map<string, string>();
    for (let i = 0; i < split.length; i += 2) file.set(split[i], split[i + 1].trimEnd());
    const printed = [...page().matchAll(/<Card step="(\w+)"/g)].map((m) => m[1]);
    expect(file.size).toBe(10);
    expect([...printed].sort()).toEqual([...file.keys()].sort());
    // The tables come before the functions that write them, and the functions before their call.
    expect(printed.slice(0, 4)).toEqual(["schema", "stage_function", "publish_function", "call_publish"]);
    for (const step of printed) {
      const { container, unmount } = render(<Card step={step} />);
      const shown = [...container.querySelectorAll("pre code > span")].map((line) => line.textContent).join("\n");
      expect(shown, step).toBe(stripSqlComments(file.get(step)!));
      unmount();
    }
    expect(page()).not.toContain("```");
    expect(page()).not.toContain("<CodeCard");
  });

  it("cites PostgreSQL pages of version 16 only", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    const cited = entry.cards.filter((id) => id.startsWith("postgres--"));
    expect(cited.length).toBeGreaterThan(8);
    for (const id of cited) {
      const url = read(`../../../content/sources/postgres/${id.slice("postgres--".length)}.md`).match(/^url: "?([^"\n]+)/m)![1];
      expect(url, id).toContain("/docs/16/");
    }
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(0);
    for (const id of used) expect(entry.cards, id).toContain(id);
  });

  it("walks the five day-8 batches to their verdicts", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="p29" trace={trace}>
        <StepControls playerId="p29" />
        {stage}
      </PlayerProvider>,
    );
    const at = (name: string) => container.querySelector(`[data-${name}]`)!.textContent;
    const checks = () => [...container.querySelectorAll("[data-check]")].map((row) => [...row.querySelectorAll("text")].slice(1).map((t) => t.textContent));
    expect(at("seen")).toBe("readers see 280 rides");
    expect(checks().map((c) => c[1])).toEqual(["28 to 60", "at most 5%", "6.00 to 24.00", "none"]);
    const want: [string, string, string[][]][] = [
      ["held: fare", "280", [["40", "28 to 60", "ok"], ["0", "at most 2", "ok"], ["1200.00", "6.00 to 24.00", "fails"], ["0", "none", "ok"]]],
      ["held: zones", "280", [["40", "28 to 60", "ok"], ["10", "at most 2", "fails"], ["12.00", "6.00 to 24.00", "ok"], ["0", "none", "ok"]]],
      ["held: rows", "280", [["20", "28 to 60", "fails"], ["0", "at most 1", "ok"], ["12.00", "6.00 to 24.00", "ok"], ["0", "none", "ok"]]],
      ["held: no_rows, rows", "280", [["0", "28 to 60", "fails"], ["0", "skipped", ""], ["none", "skipped", ""], ["0", "none", "ok"]]],
      ["published", "320", [["40", "28 to 60", "ok"], ["0", "at most 2", "ok"], ["12.00", "6.00 to 24.00", "ok"], ["0", "none", "ok"]]],
    ];
    want.forEach(([verdict, seen, table], i) => {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(at("verdict"), `step ${i + 1}`).toBe(verdict);
      expect(at("seen"), `step ${i + 1}`).toBe(`readers see ${seen} rides`);
      expect(checks(), `step ${i + 1}`).toEqual(table);
    });
    expect(trace.steps.map((s) => s.phase)).toEqual(["cents", "zones", "short", "empty", "good"]);
  });

  it("tabulates day 8, the rules and the choice", () => {
    render(
      <>
        <Day8 />
        <HardRules />
        <SoftRules />
        <WhichOne />
      </>,
    );
    expect(rows("Day 8, delivered five times")).toEqual([
      ["d8-cents", "fare 1200.00", "held: fare"],
      ["d8-zones", "10 without zone", "held: zones"],
      ["d8-short", "20 rows", "held: rows"],
      ["d8-empty", "0 rows", "held: no_rows, rows"],
      ["d8-good", "nothing", "published"],
    ]);
    expect(rows("Rules nobody can override").map((r) => r[0])).toEqual(["ids", "other_day", "fare_missing"]);
    expect(rows("Rules a person can override").map((r) => r[0])).toEqual(["no_rows", "zones", "rows", "fare"]);
    expect(rows("Which one fits")).toHaveLength(5);
    for (const table of screen.getAllByRole("table")) expect(table.querySelectorAll("tbody tr").length).toBeLessThanOrEqual(5);
  });

  it("shows what each watching query answered", () => {
    render(<AlertAnswers />);
    expect(rows("What the three queries found")).toEqual([
      ["Waiting too long", "2 March, held-day, held"],
      ["Expected, not published", "2 March held; 3 March no delivery"],
      ["Rows changed since publish", "d1: 40 published, 39 now"],
    ]);
  });

  it("estimates the profile and the year of history", () => {
    render(<ScaleCost />);
    // 400,000 / 2,000,000 = 0.2 s; x 365 = 146,000,000 rows = 73 s; ten times the rides: 2 s and 730 s.
    const text = document.body.textContent!;
    for (const said of ["Estimated, assuming", "400,000", "0.2 seconds", "146,000,000", "73 seconds", "2 seconds", "730 seconds"]) expect(text, said).toContain(said);
  });

  it("types the run's outcomes into the text", () => {
    const text = plain();
    for (const said of ["stale", "duplicate", "480.00", "0.03125", "320 rides", "23505", "28 and 60", "27 and 61", "5.99", "24.01", "now()", "READ COMMITTED"]) {
      expect(text, said).toContain(said);
    }
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
  });

  // Walked against the printed functions and tables: each of these is a repair that fails without the stated part.
  it("words the repairs so they work", () => {
    const text = plain();
    // With a baseline, a day that truly had no rides fails two rules, so one override is not enough.
    expect(text).toContain("override both no_rows and rows");
    // An override alone publishes nothing, and does not outlive a newer version.
    expect(text).toContain("call publish again");
    expect(text).toContain("even if the new one is held too");
    // A duplicate answer says published before, not visible now.
    expect(text).toContain("may have been replaced since");
    // A ride moved to another day by hand survives a republish of its own day.
    expect(text).toContain("publish a new version of the day it was moved to first");
    // No repair deletes by hand: an accepted empty batch deletes the stray row's day through the gate.
    expect(text).toContain("the source sends an empty batch for it");
    expect(text).not.toMatch(/remove the stray row/);
    // Days in parallel do not see each other's uncommitted baseline.
    expect(text).toContain("backfill in date order");
    // The printed alert queries hold a fixed check time.
    expect(text).toContain("replace it with now()");
    // The fifth day passes by itself after four overrides.
    expect(text).toContain("four of the last seven");
    // A failed call leaves the batch staged; it is not held.
    expect(text).toContain("stays staged");
  });

  it("shows the two ideas and the production board", () => {
    // The first screen says why to profile before it says who does it.
    expect(parts().lede).toContain("100 times too high");
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Row or file", "Two places to look", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const node of arch[SLUG].nodes) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    }
  });

  it("draws each writer of the sheet's board table", () => {
    const topic = arch[SLUG];
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(into("appdb")).toEqual(["api"]);
    expect(into("export")).toEqual(["appdb"]);
    // The export job stages, the publish job publishes, a person approves, the observer stores its results.
    expect(into("db")).toEqual(["export", "observer", "ops", "publish"]);
    expect(into("observer")).toEqual(["db"]);
    expect(into("check")).toEqual(["db"]);
    expect(into("report")).toEqual(["db"]);
  });

  it.each([false, true])("crosses no arrow with another, narrow=%s", (narrow) => {
    const runs = placeTiers(arch[SLUG], narrow).edges.flatMap(({ edge, points }) => points.slice(1).map((b, i) => ({ name: `${edge.from}>${edge.to}`, a: points[i], b })));
    expect(runs.length).toBeGreaterThan(0);
    const between = (v: number, p: number, q: number) => v > Math.min(p, q) && v < Math.max(p, q);
    const crossed = runs.flatMap((h) =>
      runs
        .filter((v) => v.name !== h.name && h.a[1] === h.b[1] && v.a[0] === v.b[0] && between(v.a[0], h.a[0], h.b[0]) && between(h.a[1], v.a[1], v.b[1]))
        .map((v) => `${h.name} x ${v.name}`),
    );
    expect(crossed).toEqual([]);
  });
});
