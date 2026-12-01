// G3 page parts: what the reader sees, against values worked out by hand from content/claims/g3.md.
// Arithmetic: 50 x 21,600 = 1,080,000 waiting; 200 - 50 = 150 net; 1,080,000 / 150 = 7,200 s. The slice of partition 3 is
// offsets 1204335 to 1204343 with the first stuck offset 1204337 and the end offset 1204344, so 7 records wait.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import parts from "@/components/stages/upstream-schema-change";
import { Alerts, Blast, Faults, FirstLook, Hypotheses, Outcomes, Proof, RepairChoice, Records, Rides } from "@/components/stages/upstream-schema-change/data";
import { BOXES, FRAMES, sql, trace } from "@/components/stages/upstream-schema-change/scenes";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { placeTiers } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "upstream-schema-change";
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

describe("upstream schema change incident", () => {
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
    const sheet = read("../../../content/claims/g3.md");
    const blocks = [...sheet.matchAll(/```sql\n([\s\S]*?)```/g)].map((m) => m[1]);
    expect(blocks).toHaveLength(3);
    for (const [name, block] of [["seen_insert", blocks[0]], ["upsert", blocks[1]], ["repair_fill", blocks[2]]] as const) {
      expect(statements(read(`../../../sql/${SLUG}/${name}.sql`)), name).toBe(statements(block));
      expect(statements(sql[name]), name).toBe(statements(block));
    }
  });

  it("computes the backlog, the catch-up and the deadline from the assumed rates", () => {
    render(<Blast />);
    expect(cells(/50 events a second/).map((r) => r[1])).toEqual(["1080000", "150 a second", "7200 seconds (2 hours)", "24 hours"]);
  });

  it("shows the alert, the group tool and the log, and the two records, labelled as simulated", () => {
    const { container } = render(<FirstLook />);
    expect(container.querySelector("[data-simulated]")).toBeTruthy();
    expect(cells(/Alert, group tool and loader log/)).toEqual([
      ["Alert", "lag of warehouse-loader rising since 08:00"],
      // cells() drops commas.
      ["Group tool", "partition 3: committed 1204337 unchanged end 1204344 and rising"],
      ["Loader log", "missing field fare_cents topic rides partition 3 offset 1204337"],
    ]);
  });

  it("prints the two records one field a line, the one before the stuck offset first", () => {
    const { container } = render(<Records />);
    const code = container.querySelector("code")!;
    // A field a line: a phone cannot cut fare_cents in two.
    expect([...code.querySelectorAll(":scope > span")].map((l) => l.textContent)).toEqual([
      "{", ' "ride_id": "r901",', ' "version": 2,', ' "fare_cents": 350,', ' "status": "completed"', "}",
      "{", ' "ride_id": "r902",', ' "version": 1,', ' "fare": "4.20",', ' "status": "completed"', "}",
    ]);
  });

  it("ends every offset as applied, repeat, parked, conflict or superseded, and proves it per offset and per ride", () => {
    render(
      <>
        <Outcomes />
        <Proof />
        <Rides />
      </>,
    );
    expect(cells(/Outcome of each offset/).map((r) => [r[0], r[1]])).toEqual([
      ["applied", "1204337 to 1204339"],
      ["parked", "1204340"],
      ["repeat", "1204341"],
      ["conflict", "1204342"],
      ["superseded", "1204343"],
    ]);
    // 1204344 - 1204337 = 7 offsets; the seen table holds 7 of them.
    expect(cells(/Checks by offset/)).toEqual([
      ["Seen offsets from 1204337", "7"],
      ["End offset 1204344 minus 1204337", "7"],
      ["Parked records still open", "2"],
    ]);
    // r902 keeps version 2 and 420 cents; r903 keeps its first fare, so 900 is parked.
    expect(cells(/Each ride after the repair/)).toEqual([
      ["r900", "1", "300"],
      ["r901", "2", "350"],
      ["r902", "2", "420"],
      ["r903", "1", "300"],
    ]);
  });

  it("ranks four causes with their checks, three ways out and three alerts", () => {
    render(
      <>
        <Hypotheses />
        <RepairChoice />
        <Alerts />
      </>,
    );
    expect(cells(/Four causes/).map((r) => r[0])).toEqual(["One record the reader cannot read", "Sink slow or down", "Producer burst", "Reader writes empty fares"]);
    expect(cells(/Four causes/)[0][1]).toContain("frozen at one number");
    expect(plain()).toContain("frozen at 1204337");
    expect(cells(/Three ways/).map((r) => r[0])).toEqual(["Stop deploy a reader for both shapes resume", "Park what cannot be read continue", "Producer rolls back"]);
    expect(cells(/Three alerts/).map((r) => r[0])).toEqual(["Lag age against retention", "Parked count and oldest age", "Share of empty fares"]);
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
    // The Reveal repeats its label for assistive tools, so the summary text holds it twice.
    expect(rows[0][0]).toContain("The offset was moved past the bad record by hand");
    // Under the default auto.offset.reset a restarted loader would pass every record retention has not removed yet.
    expect(rows[1][2]).toMatch(/earliest offset by hand, because the default would start at the end and pass the records still kept; reload the removed range/);
    expect(rows[2][2]).toContain("reset each partition to its first missing offset, the last seen offset before the gap plus one");
  });

  it("walks the incident in order: symptom, hold, look, cause, repair, proof", () => {
    expect(trace.steps.map((s) => s.title)).toEqual(["Symptom", "Hold", "Look", "Cause", "Repair", "Proof"]);
    expect(trace.phases.map((p) => p.label)).toEqual(["Hold", "Find", "Repair"]);
    expect(BOXES.map((b) => b.id)).toEqual(["group", "hold", "record", "cause", "strip", "proof"]);
    const at = (n: number, box: (typeof BOXES)[number]["id"]) => FRAMES[n].rows[box].map(([, v]) => v);
    expect(at(1, "group")).toEqual(["1204337", "1204344", "7"]);
    // Runs of neighbouring offsets with one label share a row, so no box has more than 5 rows (MI-1).
    expect(at(1, "strip")).toEqual(["waiting"]);
    expect(at(2, "hold")).toEqual(["stopped at 1204337", "raised", "provisional"]);
    expect(at(3, "record")).toEqual(["missing field fare_cents", 'fare "4.20"', "fare_cents 350"]);
    expect(at(4, "cause")).toEqual(["found", "ruled out", "ruled out", "ruled out"]);
    // The slice: 1204337 applied, 1204338 applied, 1204339 applied, 1204340 unreadable, 1204341 repeat, 1204342 conflict, 1204343 superseded.
    expect(at(5, "strip")).toEqual(["applied", "parked: unreadable", "repeat: nothing written", "parked: conflict", "superseded: not written"]);
    expect(FRAMES[5].rows.strip.map(([offsets]) => offsets)).toEqual(["1204337 to 1204339", "1204340", "1204341", "1204342", "1204343"]);
    for (const frame of FRAMES) for (const box of BOXES) expect(frame.rows[box.id].length, box.id).toBeLessThanOrEqual(5);
    expect(at(5, "group")).toEqual(["1204344", "1204344", "0"]);
    expect(at(5, "hold")).toEqual(["resumed, reads both shapes", "raised", "provisional"]);
    expect(at(6, "proof")).toEqual(["7", "7", "2"]);
    // A box that changes at a step carries the accent border, and only that one.
    expect(FRAMES.map((f) => f.focus)).toEqual([[], ["group", "strip"], ["hold"], ["record"], ["cause"], ["group", "hold", "strip"], ["proof"]]);
    for (const step of trace.steps) expect(step.caption.length, step.caption).toBeLessThanOrEqual(90);
    expect(trace.steps[4].caption).toBe("A reader for both shapes resumes: 3 applied, 1 repeat, 1 superseded, 2 parked.");
  });

  it("steps the stage, marks what changed and labels the rows as simulated", () => {
    const { container } = render(<>{parts().top}</>);
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Interactive" })));
    expect(container.querySelector("[data-simulated]")).toBeTruthy();
    const value = (box: string) => [...container.querySelectorAll(`[data-box=${box}] dd`)].map((dd) => dd.textContent);
    const changed = () => [...container.querySelectorAll("[data-changed]")].map((b) => b.getAttribute("data-box"));
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    // jsdom has no scrollIntoView: a step that changes a box brings the first changed box into view, and step 0 does not.
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    expect(value("hold")).toEqual(["running", "unchanged", "published"]);
    expect(changed()).toEqual([]);
    expect(scroll).not.toHaveBeenCalled();
    next();
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(scroll.mock.instances[0]).toBe(container.querySelector("[data-box=group]"));
    expect(scroll).toHaveBeenCalledWith({ block: "nearest" });
    expect(value("group")).toEqual(["1204337", "1204344", "7"]);
    expect(changed()).toEqual(["group", "strip"]);
    next();
    expect(value("hold")).toEqual(["stopped at 1204337", "raised", "provisional"]);
    expect(changed()).toEqual(["hold"]);
    for (let i = 0; i < 4; i++) next();
    expect(value("proof")).toEqual(["7", "7", "2"]);
    expect(changed()).toEqual(["proof"]);
    expect(scroll.mock.instances.at(-1)).toBe(container.querySelector("[data-box=proof]"));
    // @ts-expect-error jsdom defines none, so the stub is removed again.
    delete Element.prototype.scrollIntoView;
  });

  it("states each promise with its condition and names the settings", () => {
    const text = plain();
    for (const said of [
      "provisional", "nothing is skipped", "retention.ms", "kafka-configs", "168 hours", "cannot bring back", "are told at the hold", "no parked record is unresolved",
      "in the order written", "adding partitions can move a key", "the next record to consume", "while the end of the log keeps growing", "auto commit",
      "reads the records again", "does nothing on conflict", "no row back", "only for a higher version", "superseded", "same version and the same content",
      "same version with other content", "repair mode", "never overwrites an equal version", "decimal arithmetic", "whole number of cents", "confirm", "the raw bytes",
      "end minus start", "no compaction", "10080 minutes", "auto.offset.reset", "latest", "errors.tolerance", "dead-letter topic", "consumers are stopped", "run on DuckDB", "not on PostgreSQL",
      "already been removed", "still in the log", "hand-typed sample of partition 3", "auto.offset.reset default described below applies here too", "reload what retention removed from the producer's database", "a rename is a new field beside the old one", "saved old and new records",
    ])expect(text.toLowerCase(), said).toContain(said.toLowerCase());
    // The hold comes before any diagnosis, and who is told and when data is back are said once in the first section.
    expect(text.indexOf("Hold first")).toBeLessThan(text.indexOf("What the on-call person sees"));
    expect(text).not.toMatch(/exactly.once guarantees|simulat|captured/i);
    expect(page()).not.toContain("```");
    expect(page()).not.toContain("<CodeCard");
    expect(page()).not.toMatch(/\bquiet|\breal\b|—|Debezium|snowflake/i);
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
    for (const said of ["216,000", "2,700 seconds", "no change, marked superseded", "None: the same seen row", "No: events older than 7 days may be gone", "run repair mode"]) expect(text, said).toContain(said);
    expect(text).not.toMatch(/in the run above|as you saw|same assumptions|\.py|\.sql/);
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
    // The fail tone marks the loader and nothing else, in both drawings.
    for (const id of ["board-wide", "board-narrow"]) expect([...within(panel).getByTestId(id).querySelectorAll("[data-failing]")].map((n) => n.getAttribute("aria-label"))).toEqual(["Loader service, stops at one record"]);
    // No board names the engine the sample runs on.
    expect(JSON.stringify(arch[SLUG])).not.toMatch(/duckdb/i);
  });

  it("draws each writer of the sheet's board", () => {
    const topic = arch[SLUG];
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(topic.nodes.filter((n) => n.failing).map((n) => n.id)).toEqual(["loader"]);
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(into("topic")).toEqual(["app"]);
    expect(into("loader")).toEqual(["topic"]);
    // Two writers into the tables, and only those two.
    expect(into("tables")).toEqual(["loader", "replay"]);
    expect(into("monitor")).toEqual(["tables", "topic"]);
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
