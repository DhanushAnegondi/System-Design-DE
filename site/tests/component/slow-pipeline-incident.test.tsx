// I3 page parts: what the reader sees, against values worked out by hand from content/claims/i3.md.
// Arithmetic: hot subtask 800 + 1,600/8 = 1,000 of 500, so the job reads 2,400 x 500/1,000 = 1,200 and the backlog grows
// 1,200 a second: 1,200 x 1,200 s = 1,440,000 at 17:20. 16 subtasks: 800 + 100 = 900, 2,400 x 500/900 = 1,333. Split key:
// 600 x 2,000 + 1,200 x 2,400 = 4,080,000 events, 4,000 - 2,400 = 1,600 gained, 4,080,000/1,600 = 2,550 s.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import parts from "@/components/stages/slow-pipeline-incident";
import { Blast, Compare, Faults, FirstLook, Hypotheses, Ways, Which } from "@/components/stages/slow-pipeline-incident/data";
import { BOXES, FRAMES, sql, trace } from "@/components/stages/slow-pipeline-incident/scenes";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { placeTiers } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "slow-pipeline-incident";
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

describe("slow pipeline incident", () => {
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
    const sheet = read("../../../content/claims/i3.md");
    const blocks = [...sheet.matchAll(/```sql\n([\s\S]*?)```/g)].map((m) => m[1]);
    expect(blocks).toHaveLength(3);
    for (const [name, block] of [["which_key", blocks[0]], ["compare", blocks[1]], ["switch", blocks[2]]] as const) {
      expect(statements(read(`../../../sql/${SLUG}/${name}.sql`)), name).toBe(statements(block));
      expect(statements(sql[name]), name).toBe(statements(block));
    }
  });

  it("computes the backlog from the assumed rates", () => {
    render(<Blast />);
    expect(cells(/2,400 events a second/)).toEqual([
      ["Hot subtask must take", "1000 a second"],
      ["It can count", "500 a second"],
      ["Job reads", "1200 of 2400 a second"],
      ["Backlog grows by", "1200 a second"],
      ["Backlog at 17:20", "1440000 events"],
    ]);
  });

  it("shows the five readings at 17:20, labelled as simulated", () => {
    const { container } = render(<FirstLook />);
    expect(container.querySelector("[data-simulated]")).toBeTruthy();
    const rows = cells(/Readings at 17:20/);
    // cells() drops commas.
    expect(rows.map((r) => r[0])).toEqual(["Kafka source", "Count step", "Sink a task of its own", "Latest checkpoint", "Failed checkpoints restarts"]);
    expect(rows[1][1]).toBe("subtask 4 busy 1000 ms a second and taking 500 a second; the seven others busy 200 and taking 100");
    expect(rows[3][1]).toContain("start delay is 40 s and the async duration 2 s");
    expect(rows[4][1]).toBe("0 and 0");
  });

  it("names the key from the run: S7 a third from 17:00, every station equal before", () => {
    render(<Which />);
    expect(cells(/Top stations by events, from the run on the sample/)).toEqual([
      ["17:00 to 17:05", "S7", "35 of 105", "33.3"],
      ["17:00 to 17:05", "S1", "10 of 105", "9.5"],
      ["17:00 to 17:05", "S2", "10 of 105", "9.5"],
      ["16:55 to 17:00", "S1 tied with seven more", "10 of 80", "12.5"],
    ]);
  });

  it("returns one row per fault from the compare, and none for a correct table", () => {
    render(<Compare />);
    expect(cells(/What the compare returns on the sample/)).toEqual([
      ["Correct new table", "no row", "-", "-"],
      ["Resent event counted twice (count one too high)", "S3 at 17:02", "2", "3"],
      ["Late event dropped (count one too low)", "S7 at 17:03", "7", "6"],
      ["Minute missing from the new table (got is empty)", "S2 at 17:01", "2", "none"],
      ["Minute only in the new table (expected is empty)", "S9 at 17:02", "none", "1"],
    ]);
  });

  it("ranks four causes with their readings, five ways out and six failures", () => {
    const { container } = render(
      <>
        <Hypotheses />
        <Ways />
        <Faults />
      </>,
    );
    expect(cells(/Four causes/).map((r) => r[0])).toEqual(["Hot key (our case)", "Input above capacity", "Slow sink", "Failing checkpoints from storage"]);
    expect(cells(/Four causes/)[2][2]).toBe("the sink task is idle and store latency normal");
    expect(cells(/Four causes/)[3][2]).toContain("with unaligned checkpoints a long async duration can be queued input too");
    expect(cells(/Five ways out/).map((r) => r[0])).toEqual(["Wait it out", "Add parallelism", "Split the hot key new job beside the old", "Fix the sink", "Unaligned checkpoints"]);
    const rows = [...container.querySelectorAll("details")].map((d) => [d.querySelector("summary")!.textContent, ...[...d.querySelectorAll("p")].map((p) => p.textContent!)]);
    expect(rows).toHaveLength(6);
    for (const [what, notice, repair] of rows) {
      expect(what).toBeTruthy();
      expect(notice).toMatch(/^You notice: \S/);
      expect(repair).toMatch(/^Repair: \S/);
    }
    // The Reveal repeats its label for assistive tools, so the summary text holds it twice.
    expect(rows[0][0]).toContain("Someone cancels the job to unstick it, with retention off");
    expect(rows[4][2]).toContain("keep one table per writer");
  });

  it("walks the incident in order: symptom, hold, look, cause, repair, proof", () => {
    expect(trace.steps.map((s) => s.title)).toEqual(["Symptom", "Hold", "Look", "Cause", "Repair", "Proof"]);
    expect(trace.phases.map((p) => p.label)).toEqual(["Hold", "Find", "Repair"]);
    expect(BOXES.map((b) => b.id)).toEqual(["readings", "cause", "jobs", "map", "proof"]);
    const at = (n: number, box: (typeof BOXES)[number]["id"]) => FRAMES[n].rows[box].map(([, v]) => v);
    expect(at(1, "map")).toEqual(["17:09", "off", "view over live table"]);
    expect(at(1, "jobs")).toEqual(["running, only writer", "1,440,000", "not started", "none", "-"]);
    // The hold marks the map provisional and starts nothing.
    expect(at(2, "map")).toEqual(["17:09", "provisional", "view over live table"]);
    expect(at(2, "jobs")).toEqual(at(1, "jobs"));
    expect(at(3, "readings")).toEqual(["1,000 ms a second", "500 a second", "200 ms a second", "100 a second each", "50 ms a second"]);
    expect(at(4, "cause")).toEqual(["found", "ruled out", "ruled out", "ruled out"]);
    expect(at(5, "jobs")).toEqual(["running, only writer", "1,440,000", "from 16:50, own state", "from 17:00", "after 2,550 s"]);
    expect(at(5, "map")).toEqual(at(4, "map"));
    expect(at(6, "map")).toEqual(["normal delay", "off", "old before 17:00, new from 17:00"]);
    expect(at(6, "proof")).toEqual(["none", "80", "7, not the live 6", "stops after one more compare"]);
    for (const frame of FRAMES) for (const box of BOXES) expect(frame.rows[box.id].length, box.id).toBeLessThanOrEqual(5);
    // A box that changes at a step carries the accent border, and only that one.
    expect(FRAMES.map((f) => f.focus)).toEqual([[], ["jobs", "map"], ["map"], ["readings"], ["cause"], ["jobs"], ["map", "proof"]]);
    for (const step of trace.steps) expect(step.caption.length, step.caption).toBeLessThanOrEqual(90);
    expect(trace.steps[4].caption).toBe("A new job from 16:50 reads 4,080,000 events and is current after 2,550 seconds.");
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
    expect(value("map")).toEqual(["-", "-", "-"]);
    expect(changed()).toEqual([]);
    expect(scroll).not.toHaveBeenCalled();
    next();
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(scroll.mock.instances[0]).toBe(container.querySelector("[data-box=jobs]"));
    expect(scroll).toHaveBeenCalledWith({ block: "nearest" });
    expect(changed()).toEqual(["jobs", "map"]);
    next();
    expect(value("map")).toEqual(["17:09", "provisional", "view over live table"]);
    expect(changed()).toEqual(["map"]);
    for (let i = 0; i < 4; i++) next();
    expect(value("proof")).toEqual(["none", "80", "7, not the live 6", "stops after one more compare"]);
    expect(changed()).toEqual(["map", "proof"]);
    expect(scroll.mock.instances.at(-1)).toBe(container.querySelector("[data-box=map]"));
    // @ts-expect-error jsdom defines none, so the stub is removed again.
    delete Element.prototype.scrollIntoView;
  });

  it("states each promise with its condition and gives the numbers", () => {
    const text = plain();
    for (const said of [
      "provisional", "do not cancel or restart", "retained on cancel", "168 hours", "told at the hold", "again when the map is no longer provisional", "the compare returns no row", "only writer of the live table",
      "allowed lateness defaults to 0", "start delay", "async duration", "10 minutes by default", "tolerable failed checkpoints default to 0",
      "a separate sink task", "chains operators by default", "check the store's own latency", "do not remove the back pressure", "committed offsets rises",
      "first record whose kafka timestamp is at or after 16:50", "declares a primary key", "no jdbc connector is listed for flink 2.3", "keeps the same column names",
      "never point the new job at the old table", "emptying the new table first", "one more compare passes after the switch", "a different set of late events",
      "traced to an event the job dropped as late", "event id that reached the topic twice", "reopens the incident", "never by one total", "mini-batch",
      "hash of the distinct key", "run on duckdb", "bound values", "35 of 105", "10 of 80", "1,333 a second", "at most 1,500", "64 rows a minute", "4,080,000",
      "2,550 seconds, about 18:03", "4,320,000", "on a small sample of the raw copy", "sample of 185 events", "the old table stays", "do not prune the raw copy", "a concert started", "ours is a separate task", "7,200,000", "until 19:00", "until 20:00", "average busy time of the eight subtasks is 300",
    ]) expect(text.toLowerCase(), said).toContain(said.toLowerCase());
    // The hold comes before any diagnosis, and who is told and when data is back are said once in the first section.
    expect(text.indexOf("Hold first")).toBeLessThan(text.indexOf("What the on-call person sees"));
    expect(text).not.toMatch(/simulat|captured|time left/i);
    expect(page()).not.toContain("```");
    expect(page()).not.toContain("<CodeCard");
    expect(page()).not.toMatch(/\bquiet|\breal\b|—|its docs|the docs say/i);
  });

  it("has the six headings of an incident before Practice", () => {
    const h2 = [...page().matchAll(/<h2 id="[^"]+">([^<]+)<\/h2>/g)].map((m) => m[1]);
    expect(h2).toEqual(["Symptom", "Where it breaks", "First look", "Find the cause", "Repair and prove", "Stop it recurring", "Practice"]);
    const ids = [...page().matchAll(/data-section="(\w+)"/g)].map((m) => m[1]);
    expect(ids).toEqual(["req", "size", "arch", "model", "transform", "quality", "observe", "resilience", "scale", "practice"]);
  });

  it("gives self-contained practice with the sheet's answers and five follow-ups", () => {
    const text = plain();
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    expect(page().match(/<Reveal question="Follow-up:/g)).toHaveLength(5);
    for (const said of ["About 1,333 a second", "the backlog grows by 800 a second", "Each expiry counts as a failure", "last writer wins", "If its filter for minutes from 17:00 is also missing", "recompute the ones that differ", "at 19:00", "current at 20:00"]) expect(text, said).toContain(said);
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
    // The fail tone marks the old job and nothing else, in both drawings.
    for (const id of ["board-wide", "board-narrow"]) expect([...within(panel).getByTestId(id).querySelectorAll("[data-failing]")].map((n) => n.getAttribute("aria-label"))).toEqual(["Old Flink job, one subtask at its limit"]);
    // No board names the engine the sample runs on.
    expect(JSON.stringify(arch[SLUG])).not.toMatch(/duckdb/i);
  });

  it("draws each writer of the sheet's board", () => {
    const topic = arch[SLUG];
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(topic.nodes).toHaveLength(10);
    expect(topic.nodes.filter((n) => n.failing).map((n) => n.id)).toEqual(["old"]);
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(into("topic")).toEqual(["app"]);
    // Both jobs and the raw loader read the topic; nothing else does.
    expect([...topic.edges.filter((e) => e.from === "topic").map((e) => e.to)].sort()).toEqual(["fresh", "loader", "old"]);
    // One writer a table: the old job the live table, the new job the new table, the loader the raw copy.
    expect(into("live")).toEqual(["old"]);
    expect(into("second")).toEqual(["fresh"]);
    expect(into("raw")).toEqual(["loader"]);
    // The map reads the view over both tables, and the alerting reads the old job.
    expect(into("map")).toEqual(["live", "second"]);
    expect(into("alerting")).toEqual(["old"]);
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
