// G2 page parts: what the reader sees, against values worked out by hand from content/claims/g2.md and the seed of
// src/sdde/gold_duplicates.py: 3 days x (20 rides at s7 for 350 cents, 8 at s1 for 300, 8 at s4 for 500) = 108 silver rows.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import parts from "@/components/stages/duplicates-in-gold-table";
import { Blast, Checks, Faults, FirstLook, GoldCopies, Hypotheses, PerDay, Proof, RepairChoice, Tables } from "@/components/stages/duplicates-in-gold-table/data";
import { BOXES, FRAMES, sql, trace } from "@/components/stages/duplicates-in-gold-table/scenes";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { placeTiers } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "duplicates-in-gold-table";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

// Through a variable: Vite rewrites a `new URL` written in place into an asset address.
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/questions/${SLUG}.mdx`);
const plain = () => page().replace(/<Cite [^>]*\/>/g, "").replace(/[`*]/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
const statements = (text: string) => text.split(/\s+/).join(" ").replace(/;$/, "");

const cells = (name: RegExp) =>
  [...screen.getByRole("table", { name }).querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim().replace(/,/g, "")));

describe("duplicate rows in the gold table", () => {
  it("is registered as a 20 minute troubleshooting page that cites only listed cards, in the body and in deep dive", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect([entry.kind, entry.evidence]).toEqual(["troubleshooting", "docs"]);
    expect(entry.kind === "troubleshooting" && entry.minutes).toBe(20);
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    for (const id of used) expect(entry.cards, id).toContain(id);
    // Every listed card backs a sentence of the page.
    for (const id of entry.cards) expect(used, id).toContain(id);
    expect(DEEP_DIVE[SLUG].length).toBeGreaterThan(3);
    expect(DEEP_DIVE[SLUG].length).toBeLessThanOrEqual(10);
    for (const [id] of DEEP_DIVE[SLUG]) expect(entry.cards, id).toContain(id);
  });

  it("prints the SQL the sheet prints, and the files the run executed", () => {
    const sheet = read("../../../content/claims/g2.md");
    const blocks = [...sheet.matchAll(/```sql\n([\s\S]*?)```/g)].map((m) => m[1]);
    expect(blocks).toHaveLength(3);
    for (const [name, block] of [["first_look", blocks[0]], ["tie_check", blocks[1]], ["repair", blocks[2]]] as const) {
      expect(statements(read(`../../../sql/duplicates-in-gold-table/${name}.sql`)), name).toBe(statements(block));
      expect(statements(sql[name]), name).toBe(statements(block));
    }
  });

  // 400 x 3 = 1,200 rides; 1,200 x 350 = 420,000 cents.
  it("computes the blast radius from the assumed rides", () => {
    render(<Blast />);
    expect(cells(/400 rides a day/).map((r) => r[1])).toEqual(["1200", "1200", "420000", "4200.00"]);
  });

  it("lists the copies the first look finds: one station and every ride at s7", () => {
    render(
      <>
        <FirstLook />
        <GoldCopies />
        <Tables />
      </>,
    );
    // 3 days x 20 rides at s7 = 60 bad keys, so 57 follow the three shown.
    expect(cells(/Copies per key/)).toEqual([
      ["stations", "s7", "2"],
      ["gold_rides", "r101", "2"],
      ["gold_rides", "r102", "2"],
      ["gold_rides", "r103", "2"],
      ["gold_rides", "57 more rides", "2"],
    ]);
    expect(cells(/gold rows of ride r103/)).toEqual([
      ["r103", "Harbour Quay", "350"],
      ["r103", "Harbour Quay North", "350"],
    ]);
    expect(cells(/three tables/).map((r) => [r[0], r[2]])).toEqual([
      ["silver_rides", "ride_id"],
      ["stations", "station_id"],
      ["gold_rides", "ride_id"],
    ]);
  });

  it("proves the repair per key and per day", () => {
    render(
      <>
        <Proof />
        <PerDay />
      </>,
    );
    // 108 rides stay 108 ids; 60 doubled rides add 60 rows.
    expect(cells(/by key/)).toEqual([
      ["Rides with two rows", "60", "0"],
      ["Gold rows", "168", "108"],
      ["Distinct ride ids", "108", "108"],
      ["Rows unlike silver", "-", "0"],
    ]);
    // 20 x 350 + 8 x 300 + 8 x 500 = 13,400 a day; s7 counted twice adds 7,000.
    expect(cells(/Cents per day/)).toEqual([
      ["10 Nov", "13400", "20400", "13400"],
      ["11 Nov", "13400", "20400", "13400"],
      ["12 Nov", "13400", "20400", "13400"],
    ]);
    // The caption names the whole window: 3 x 20,400 against 3 x 13,400.
    expect(screen.getAllByText(/61,200 against 40,200/).length).toBeGreaterThan(0);
  });

  it("ranks four causes with their checks, and three ways to repair", () => {
    render(
      <>
        <Hypotheses />
        <RepairChoice />
        <Checks />
      </>,
    );
    expect(cells(/Four causes/).map((r) => r[0])).toEqual(["Join fan-out", "Silver already doubled", "Second writer into gold", "Same raw file loaded twice"]);
    expect(cells(/Four causes/)[0][2]).toContain("s7 twice");
    expect(cells(/Three ways/).map((r) => r[0])).toEqual(["Rebuild the bad keys from silver (ours)", "Delete the extra copies in place", "Rebuild the whole table"]);
    // 100,000 x 365 = 36,500,000 rows; the run writes an assumed 5,000 keys.
    expect(cells(/100,000 rides a day/).map((r) => r[1])).toEqual(["36500000 rows grouped", "5000 keys assumed"]);
  });

  it("gives each of the five failures a way to notice and repair it", () => {
    const { container } = render(<Faults />);
    const rows = [...container.querySelectorAll("details")].map((d) => [d.querySelector("summary")!.textContent, ...[...d.querySelectorAll("p")].map((p) => p.textContent!)]);
    expect(rows).toHaveLength(5);
    for (const [what, notice, repair] of rows) {
      expect(what).toBeTruthy();
      expect(notice).toMatch(/^You notice: \S/);
      expect(repair).toMatch(/^Repair: \S/);
    }
    expect(rows[1][2]).toContain("roll back");
    expect(rows[2][2]).toContain("stop");
  });

  it("walks the incident in order: symptom, hold, look, cause, repair, proof", () => {
    expect(trace.steps.map((s) => s.title)).toEqual(["Symptom", "Hold", "Look", "Cause", "Repair", "Proof"]);
    expect(trace.phases.map((p) => p.label)).toEqual(["Hold", "Find", "Repair"]);
    const at = (n: number, box: (typeof BOXES)[number]["id"]) => FRAMES[n].rows[box].map(([, v]) => v);
    // 3 days x 20,400 and 3 days x 13,400.
    expect(at(1, "revenue")).toEqual(["61,200 cents", "-"]);
    expect(at(2, "hold")).toEqual(["suspended", "provisional"]);
    expect(at(3, "copies")).toEqual(["1 row", "2 rows", "2 rows"]);
    expect(at(3, "gold")).toEqual(["60", "168"]);
    expect(at(4, "cause")).toEqual(["found", "ruled out", "ruled out", "ruled out"]);
    // 168 - 120 deleted + 60 inserted = 108.
    expect(at(5, "gold")).toEqual(["0", "108"]);
    expect(at(5, "copies")).toEqual(["1 row", "1 row", "1 row"]);
    expect(at(6, "revenue")).toEqual(["40,200 cents", "40,200 cents"]);
    // After the first resumed run the graph runs again, but the days stay provisional until the tables built from gold are rebuilt.
    expect(at(6, "hold")).toEqual(["resumed", "provisional"]);
    // A box that changes at a step carries the accent border, and only that one.
    expect(FRAMES.map((f) => f.focus)).toEqual([[], ["revenue"], ["hold"], ["copies", "gold"], ["cause"], ["copies", "revenue", "gold"], ["revenue", "hold"]]);
    for (const step of trace.steps) expect(step.caption.length, step.caption).toBeLessThanOrEqual(90);
    expect(trace.steps[4].caption).toBe("Fix the stations row, then rebuild 60 bad keys: delete 120 rows, insert 60.");
  });

  it("steps the stage, marks what changed and labels the rows as simulated", () => {
    const { container } = render(<>{parts().top}</>);
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Interactive" })));
    expect(container.querySelector("[data-simulated]")).toBeTruthy();
    const value = (box: string) => [...container.querySelectorAll(`[data-box=${box}] dd`)].map((dd) => dd.textContent);
    const changed = () => [...container.querySelectorAll("[data-changed]")].map((b) => b.getAttribute("data-box"));
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    expect(value("hold")).toEqual(["running", "published"]);
    expect(changed()).toEqual([]);
    next();
    expect(value("revenue")).toEqual(["61,200 cents", "-"]);
    next();
    expect(value("hold")).toEqual(["suspended", "provisional"]);
    expect(changed()).toEqual(["hold"]);
    for (let i = 0; i < 4; i++) next();
    expect(value("gold")).toEqual(["0", "108"]);
    expect(value("revenue")).toEqual(["40,200 cents", "40,200 cents"]);
    expect(changed()).toEqual(["revenue", "hold"]);
    expect(value("hold")).toEqual(["resumed", "provisional"]);
  });

  it("states each promise with its condition and names the settings", () => {
    const text = plain();
    for (const said of [
      "provisional", "writer", "suspending a task lets its current run finish", "until the stream goes stale", "under 14 days", "up to 14 days by default",
      "optional and not enforced", "a row for every matching row", "one target row for each duplicate", "ERROR_ON_NONDETERMINISTIC_MERGE", "nondeterministic",
      "FORCE", "64 days", "skipped by default", "LOAD_UNCERTAIN_FILES", "sometimes alongside an update, delete or merge", "do not run in parallel", "stale", "temporary helper tables",
      "carry no stream", "before BEGIN", "DDL commits an open transaction", "undo copy", "shares storage", "stops the repair", "would discard a ride", "committed data only",
      "roll back", "not an updated one", "after the first resumed run", "append-only", "count the ride again", "per key and per day", "known stations", "reopens the incident",
      "a higher version", "unique", "after readers can see it", "before the merge", "one role",
    ])expect(text.toLowerCase(), said).toContain(said.toLowerCase());
    // The hold comes before any diagnosis, and who is told and when data is back are said once in the first section.
    expect(text.indexOf("Hold first")).toBeLessThan(text.indexOf("Count copies per key"));
    expect(text).toContain("Finance and the owners of exports and billing are told at the hold");
    expect(text).not.toMatch(/exactly.once guarantees|simulat|captured/i);
    expect(page()).not.toContain("```");
    expect(page()).not.toContain("<CodeCard");
    expect(page()).not.toMatch(/\bquiet|\breal\b|—|Debezium/i);
  });

  it("has the six headings of an incident before Practice", () => {
    const h2 = [...page().matchAll(/<h2 id="[^"]+">([^<]+)<\/h2>/g)].map((m) => m[1]);
    expect(h2).toEqual(["Symptom", "Where it breaks", "First look", "Find the cause", "Repair and prove", "Stop it recurring", "Practice"]);
    const ids = [...page().matchAll(/data-section="(\w+)"/g)].map((m) => m[1]);
    expect(ids).toEqual(["req", "size", "arch", "model", "transform", "quality", "observe", "resilience", "scale", "practice"]);
  });

  it("gives self-contained practice with the sheet's answers and four follow-ups", () => {
    const text = plain();
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    expect(page().match(/<Reveal question="Follow-up:/g)).toHaveLength(4);
    for (const said of ["second writer", "No: one ride would be discarded", "Nothing: there are no bad keys", "ordering cannot choose", "keep version 3"]) expect(text, said).toContain(said);
    expect(text).not.toMatch(/in the run above|as you saw|\.py|\.sql/);
  });

  it("opens on the idea board and offers the production board with the failing part marked", () => {
    window.history.replaceState(null, "", "/?view=static");
    const { container } = render(<>{parts().top}</>);
    expect(container.textContent).toContain("Try it: press Next");
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["One idea", "In production"]);
    const tab = screen.getByRole("tab", { name: "In production" });
    act(() => void fireEvent.click(tab));
    const panel = document.getElementById(tab.getAttribute("aria-controls")!)!;
    expect(within(panel).getByTestId("board-wide").querySelectorAll("path[data-wire]").length).toBe(arch[SLUG].edges.length);
    // The fail tone marks the stations table and nothing else, in both drawings.
    for (const id of ["board-wide", "board-narrow"]) expect([...within(panel).getByTestId(id).querySelectorAll("[data-failing]")].map((n) => n.getAttribute("aria-label"))).toEqual(["Stations table, two rows for s7"]);
    // The tint sits under the wires (a sibling before the svg) so it cannot hide an arrowhead; the tile keeps the ring.
    for (const id of ["board-wide", "board-narrow"]) {
      const board = within(panel).getByTestId(id);
      const fill = board.querySelector("[data-fail-fill]")!;
      expect(fill.nextElementSibling?.localName, id).toBe("svg");
      expect(board.querySelector("[data-failing]")!.className, id).toContain("ring-(--status-fail-text)");
      expect(board.querySelector("[data-failing]")!.className, id).not.toContain("bg-(--status-fail-bg)");
    }
    // No board names the engine the sample runs on.
    expect(JSON.stringify(arch[SLUG])).not.toMatch(/duckdb/i);
  });

  it("draws each writer of the sheet's board", () => {
    const topic = arch[SLUG];
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(topic.nodes.filter((n) => n.failing).map((n) => n.id)).toEqual(["stations"]);
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(into("silver")).toEqual(["load"]);
    expect(into("stations")).toEqual(["load"]);
    expect(into("build")).toEqual(["silver", "stations"]);
    // Two writers into gold, and only those two.
    expect(into("gold")).toEqual(["build", "repair"]);
    // The repair reads stations too; that edge is left off because it cannot be drawn without crossing silver to build.
    expect(into("repair")).toEqual(["silver"]);
    expect(into("revenue")).toEqual(["revtask"]);
    expect(into("check")).toEqual(["gold", "stations"]);
  });

  it.each([false, true])("crosses no wire with another, narrow=%s", (narrow) => {
    const topic = arch[SLUG];
    const lines = placeTiers(topic, narrow).edges.map(({ edge, points }) => ({ name: `${edge.from}>${edge.to}`, runs: points.slice(1).map((end, i) => [points[i], end] as const) }));
    expect(lines.length).toBe(topic.edges.length);
    // An upright run and a level run cross when each passes strictly inside the other's span.
    const between = (v: number, a: number, b: number) => v > Math.min(a, b) + 1 && v < Math.max(a, b) - 1;
    const crossed = lines.flatMap((a) =>
      lines.flatMap((b) =>
        a !== b && a.runs.some(([p, q]) => Math.abs(p[0] - q[0]) < 0.01 && b.runs.some(([r, s]) => Math.abs(r[1] - s[1]) < 0.01 && between(p[0], r[0], s[0]) && between(r[1], p[1], q[1])))
          ? [`${a.name} x ${b.name}`]
          : [],
      ),
    );
    expect(crossed).toEqual([]);
  });
});
