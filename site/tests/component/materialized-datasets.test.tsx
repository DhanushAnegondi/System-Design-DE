// P27 page parts: what the reader sees, against values worked out by hand from the fixed input of
// content/claims/p27.md (300 rides, 3 days of 100 rides and 1450 revenue; new rides of 10 on 03-03).
// The printed SQL is compared with the file the run used.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { placeTiers } from "@/components/preview/layout";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/materialized-datasets";
import { Card, MarkedDays, RowsRead, WhichOne } from "@/components/stages/materialized-datasets/data";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "materialized-datasets";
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

describe("materialized datasets", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  // W16: what a reader copies is what the run executed. Any drift between the page and the file fails here.
  it("prints every card exactly as sql/patterns/p27/cards.sql holds it", () => {
    const [, ...split] = read("../../../sql/patterns/p27/cards.sql").split(/^-- step: (\w+)\n/m);
    const file = new Map<string, string>();
    for (let i = 0; i < split.length; i += 2) file.set(split[i], split[i + 1].trimEnd());
    const printed = [...page().matchAll(/<Card step="(\w+)"/g)].map((m) => m[1]);
    expect(file.size).toBe(9);
    expect([...printed].sort()).toEqual([...file.keys()].sort());
    // The unique-mark shortcut replaces the trigger function, so it is printed after the marks card.
    expect(printed.indexOf("shortcut_unique_marks")).toBeGreaterThan(printed.indexOf("marks"));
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
    const cited = pages.find((p) => p.slug === SLUG)!.cards.filter((id) => id.startsWith("postgres--"));
    expect(cited.length).toBeGreaterThan(5);
    for (const id of cited) {
      const url = read(`../../../content/sources/postgres/${id.slice("postgres--".length)}.md`).match(/^url: "?([^"\n]+)/m)![1];
      expect(url, id).toContain("/docs/16/");
    }
  });

  it("walks the lost change and then the repair: summary against rides, step by step", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="p27" trace={trace}>
        <StepControls playerId="p27" />
        {stage}
      </PlayerProvider>,
    );
    const at = (name: string) => container.querySelector(`[data-${name}]`)!.textContent;
    expect([at("base"), at("summary"), at("marks")]).toEqual(["100 rides, 1450", "100 rides, 1450", "none"]);
    const want = [
      ["101 rides, 1460", "100 rides, 1450", "1 waiting", "behind, and marked"],
      ["101 rides, 1460", "100 rides, 1450", "1 waiting", "behind, and marked"],
      ["101 rides, 1460", "101 rides, 1460", "none", "matches"],
      ["102 rides, 1470", "101 rides, 1460", "none", "wrong, and no mark left"],
      ["101 rides, 1460", "100 rides, 1450", "1 waiting", "behind, and marked"],
      ["101 rides, 1460", "101 rides, 1460", "none", "matches"],
      ["102 rides, 1470", "101 rides, 1460", "1 waiting", "behind, and marked"],
      ["102 rides, 1470", "102 rides, 1470", "none", "matches"],
    ];
    want.forEach((expected, i) => {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect([at("base"), at("summary"), at("marks"), at("verdict")], `step ${i + 1}`).toEqual(expected);
    });
  });

  it("types the run's numbers into the text, and no other outcome", () => {
    const text = plain();
    for (const said of [
      "the view says 101 rides and 1460",
      "still says 100 rides and 1450",
      "300 rides",
      "100 rides and 1450",
      "summary says 101 rides and 1460 while the table holds 102 and 1470",
      "summary says 100 rides and 1450 while the table holds 101 and 1460",
    ]) expect(text, said).toContain(said);
  });

  // Run results of the sheet: the lock is for the rebuild and for a job that must wait before it reads.
  it("does not claim that two incremental jobs fail", () => {
    const text = plain();
    expect(text).not.toMatch(/two (incremental |summary )?jobs[^.]*\b(fail|error|23505)/i);
    expect(text).toContain("A second run waits");
    expect(text).toContain("rebuild takes the same lock");
  });

  it("keeps deltas for Snowflake and group recompute for our marks", () => {
    const text = plain();
    const snowflake = text.slice(text.indexOf("### Redo only what changed"), text.indexOf("### Change marks in PostgreSQL"));
    expect(snowflake).toContain("stream");
    expect(snowflake).not.toMatch(/recompute the (changed )?(day|group) (from|inside)/i);
  });

  // The task must be stopped before the new stream exists, or it adds the first snapshot onto the old totals.
  it("repairs a stale stream in a safe order, and turns a trigger on before the rebuild", () => {
    const text = plain();
    const order = ["Suspend the task", "Recreate the stream with SHOW_INITIAL_ROWS = TRUE", "In one transaction, replace the summary", "Resume the task"];
    const reveal = text.slice(text.indexOf("habits that keep a stream healthy"), text.indexOf("### Change marks in PostgreSQL"));
    const breaks = text.slice(text.indexOf("**A stream went stale.**"));
    for (const [where, part] of [["habits", reveal], ["what breaks", breaks.slice(0, breaks.indexOf("\n"))]]) {
      const at = order.map((step) => part.toLowerCase().indexOf(step.toLowerCase()));
      expect(at.every((i, n) => i >= 0 && (n === 0 || i > at[n - 1])), `${where}: ${at}`).toBe(true);
    }
    expect(text).toContain("turn the trigger back on, then rebuild");
    expect(text).toContain("two for an updated one");
  });

  // AD-1: a level run and an upright run of two wires may meet at an end, never pass through each other.
  it("draws the production board with no two wires crossing, wide and phone", () => {
    for (const narrow of [false, true]) {
      const { edges } = placeTiers(arch[SLUG], narrow);
      const runs = edges.flatMap(({ edge, points }) => points.slice(1).map((b, i) => ({ id: `${edge.from}>${edge.to}`, a: points[i], b })));
      const between = (v: number, p: number, q: number) => v > Math.min(p, q) + 1 && v < Math.max(p, q) - 1;
      const crossed = runs.flatMap((h) =>
        runs
          .filter((v) => v.id !== h.id && h.a[1] === h.b[1] && v.a[0] === v.b[0])
          .filter((v) => between(v.a[0], h.a[0], h.b[0]) && between(h.a[1], v.a[1], v.b[1]))
          .map((v) => `${h.id} x ${v.id}`),
      );
      expect(crossed, narrow ? "phone" : "wide").toEqual([]);
    }
  });

  it("tabulates what each edit marks and leaves, from the run", () => {
    render(<MarkedDays />);
    expect(rows("What each change marks, and the summary after the job")).toEqual([
      ["add a ride of 10 on 03-03", "03-03", "03-03: 101 rides, 1460"],
      ["fare 5 to 25, on 03-01", "03-01, twice", "03-01: 100 rides, 1470"],
      ["a ride of 5 moves, 03-02 to 03-01", "03-02 and 03-01", "03-01: 101, 1455; 03-02: 99, 1445"],
      ["delete all of 03-03", "03-03, 100 marks", "no row for 03-03"],
    ]);
  });

  it("offers five choices with their price", () => {
    render(<WhichOne />);
    const table = rows("Which one fits");
    expect(table).toHaveLength(5);
    for (const row of table) expect(row[2].length).toBeGreaterThan(0);
  });

  it("estimates the rows read a run and a day", () => {
    render(<RowsRead />);
    // 200,000 x 730 = 146,000,000; x 288 = 42,048,000,000; today on average 100,000 x 288 = 28,800,000.
    expect(rows("Rows read to keep the summary true").map((r) => r.slice(1))).toEqual([
      ["146,000,000", "about 42 billion"],
      ["100,000 on average", "about 28.8 million"],
      ["the new changes", "about 200,000"],
    ]);
    const text = document.body.textContent!;
    expect(text).toContain("Estimated, assuming");
    expect(text).toContain("73 seconds");
    expect(text).toContain("730 seconds");
  });

  it("shows the two ideas and the production board", () => {
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Three ways", "Mark and redo", "In production"]);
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
    expect(into("api")).toEqual(["rider"]);
    expect(into("db")).toEqual(["api", "job", "rebuild"]);
    expect(into("report")).toEqual(["db"]);
    expect(into("ops")).toEqual(["report"]);
    expect(into("check")).toEqual(["db"]);
  });
});
