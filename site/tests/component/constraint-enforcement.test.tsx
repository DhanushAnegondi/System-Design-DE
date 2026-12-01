// P28 page parts: what the reader sees, against values worked out by hand from the fixed input of
// content/claims/p28.md (x001 stored at 12.00, then the ten rows of batch b1).
// The printed SQL is compared with the file the run used, and the stage's rows with the rows that run loaded.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { placeTiers } from "@/components/preview/layout";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/constraint-enforcement";
import { Card, LoadRuns, LockModes, RuleKinds, ScaleCost, SlipsPast, WhichOne } from "@/components/stages/constraint-enforcement/data";
import { BATCH } from "@/components/stages/constraint-enforcement/scenes";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "constraint-enforcement";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/concepts/${SLUG}.mdx`);
const plain = () => page().replace(/`/g, "");

function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}

describe("constraints at write", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  // W16: what a reader copies is what the run executed. Any drift between the page and the file fails here.
  it("prints every card exactly as sql/patterns/p28/cards.sql holds it", () => {
    const [, ...split] = read("../../../sql/patterns/p28/cards.sql").split(/^-- step: (\w+)\n/m);
    const file = new Map<string, string>();
    for (let i = 0; i < split.length; i += 2) file.set(split[i], split[i + 1].trimEnd());
    const printed = [...page().matchAll(/<Card step="(\w+)"/g)].map((m) => m[1]);
    expect(file.size).toBe(10);
    expect([...printed].sort()).toEqual([...file.keys()].sort());
    // The tables come before the function that writes them, and the function before its calls.
    expect(printed.slice(0, 3)).toEqual(["schema", "load_function", "call_load"]);
    for (const step of printed) {
      const { container, unmount } = render(<Card step={step} />);
      const shown = [...container.querySelectorAll("pre code > span")].map((line) => line.textContent).join("\n");
      expect(shown, step).toBe(file.get(step));
      unmount();
    }
    expect(page()).not.toContain("```");
    expect(page()).not.toContain("<CodeCard");
  });

  it("cites PostgreSQL pages of version 16 only", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    const cited = entry.cards.filter((id) => id.startsWith("postgres--"));
    expect(cited.length).toBeGreaterThan(15);
    for (const id of cited) {
      const url = read(`../../../content/sources/postgres/${id.slice("postgres--".length)}.md`).match(/^url: "?([^"\n]+)/m)![1];
      expect(url, id).toContain("/docs/16/");
    }
  });

  it("stages the same ten rows the run loaded", () => {
    const source = read("../../../src/sdde/constraints.py").match(/^B1 = \[\n([\s\S]*?)^\]/m)![1];
    const ran = [...source.matchAll(/\(("[^"]*"|None), ("[^"]*"|None), ("[^"]*"|None), ("[^"]*"|None)\)/g)].map((m) => m.slice(1).map((v) => (v === "None" ? null : v.slice(1, -1))));
    expect(ran).toHaveLength(10);
    expect(BATCH.map((r) => [r.ride, r.rider, r.day, r.fare])).toEqual(ran);
  });

  it("walks the refused insert, then the quarantine, to 2 + 1 + 7", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="p28" trace={trace}>
        <StepControls playerId="p28" />
        {stage}
      </PlayerProvider>,
    );
    const at = (name: string) => container.querySelector(`[data-${name}]`)!.textContent;
    const outcomes = () => [...container.querySelectorAll("[data-outcome]")].map((n) => n.textContent);
    expect([at("rides"), at("rejects")]).toEqual(["rides table: 1", "rejects table: 0"]);
    expect(outcomes()).toEqual(Array(10).fill("waiting"));
    const want = [
      ["rides table: 1", "rejects table: 0"],
      ["rides table: 1", "rejects table: 0"],
      ["rides table: 3", "rejects table: 0"],
      ["rides table: 3", "rejects table: 7"],
      ["rides table: 3", "rejects table: 7"],
    ];
    const seen: string[][] = [];
    want.forEach((expected, i) => {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect([at("rides"), at("rejects")], `step ${i + 1}`).toEqual(expected);
      seen.push(outcomes() as string[]);
    });
    expect(seen[0][4]).toBe("22008: stops");
    expect(seen[1]).toEqual(Array(10).fill("not stored"));
    expect(seen[4]).toEqual(["stored", "rejected 23514", "rejected 23503", "rejected 23502", "rejected 22008", "rejected 22P02", "rejected 23514", "repeat", "rejected conflict", "stored as 4.00"]);
    expect(at("tally")).toBe("2 stored + 1 repeat + 7 rejected = 10");
  });

  it("tabulates the three loads of the same batch", () => {
    render(<LoadRuns />);
    expect(rows("The same batch, loaded three times")).toEqual([
      ["first", "2, 1, 7"],
      ["replay", "0, 3, 7"],
      ["rider added", "1, 3, 6"],
    ]);
  });

  it("lists what gets past a rule that looks strict, and the lock each change takes", () => {
    render(
      <>
        <RuleKinds />
        <SlipsPast />
        <WhichOne />
        <LockModes />
      </>,
    );
    expect(rows("Five kinds of rule")).toHaveLength(5);
    expect(rows("What gets past, and how to close the gap").map((r) => r[1])).toEqual(["stored", "both stored", "stored", "stored", "stored as 4.00"]);
    expect(rows("Which one fits")).toHaveLength(5);
    expect(rows("The lock each change takes on rides").map((r) => r[1])).toEqual([
      "ACCESS EXCLUSIVE",
      "ACCESS EXCLUSIVE",
      "SHARE UPDATE EXCLUSIVE",
      "SHARE ROW EXCLUSIVE",
      "ACCESS EXCLUSIVE",
    ]);
  });

  it("estimates the cost of the row blocks and of the validation scan", () => {
    render(<ScaleCost />);
    // 200,000 rows a day x 730 days = 146,000,000; / 2,000,000 a second = 73 s; ten times the table is 730 s.
    const text = document.body.textContent!;
    expect(text).toContain("Estimated, assuming");
    expect(text).toContain("146,000,000");
    expect(text).toContain("73 seconds");
    expect(text).toContain("730 seconds");
    expect(text).toContain("200,000 error-catching blocks");
  });

  it("types the run's outcomes into the text", () => {
    const text = plain();
    for (const said of ["22008", "40P01", "0A000", "23503", "120.00", "7 of 10", "4.00", "delta-rs 1.7.0", "PyIceberg 0.12.0", "NULLS NOT DISTINCT"]) {
      expect(text, said).toContain(said);
    }
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
  });

  it("shows the two ideas and the production board", () => {
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Two outcomes", "Who checks", "In production"]);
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
    expect(into("receive")).toEqual(["files"]);
    expect(into("api")).toEqual(["rider"]);
    expect(into("db")).toEqual(["api", "load", "ops", "receive"]);
    expect(into("report")).toEqual(["db"]);
    expect(into("check")).toEqual(["db"]);
  });

  // Batch 15 review: the load job reads the staged batch, and only it holds the counts of one load.
  it("draws the load job's input and gives the check job nothing the database does not hold", () => {
    const topic = arch[SLUG];
    const job = (id: string) => topic.nodes.find((n) => n.id === id)!.job;
    expect(topic.edges.filter((e) => e.to === "load").map((e) => e.from)).toEqual(["db"]);
    expect(job("check")).not.toContain("counts");
    expect(job("load")).toContain("staged rows equal");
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

  it("words the repairs so they work on the printed tables and loader", () => {
    const text = plain();
    // A reject is closed only once the replacement is in, by a column the replay's upsert does not touch.
    expect(text).toContain("Close the old reject only after that batch has landed");
    expect(text).toContain("closed_at");
    // A mapping that ran before the immutable staged copy needs a new batch id.
    expect(text).not.toContain("fix the mapping and replay");
    expect(text).toContain("under a new batch id");
    expect(text).toContain("fix the old rows, then validate");
    expect(text).toContain("Remove the existing duplicates by a stated rule");
    expect(text).not.toMatch(/(the|that) exclusive lock/);
  });
});
