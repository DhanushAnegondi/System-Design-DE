// P31 page parts: what the reader sees, against values worked out by hand from the fixed input of
// content/claims/p31.md (Tuesdays of 40, 38, 42, 40; Monday 30 then 4 late; Tuesday 12, 3, 3, 2, 0).
// The printed SQL is compared with sql/patterns/p31/cards.sql.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/skew-and-late-data-detection";
import { Card, ScaleCost, Stations, Tuesdays, WhichOne } from "@/components/stages/skew-and-late-data-detection/data";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "skew-and-late-data-detection";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/concepts/${SLUG}.mdx`);
const plain = () => page().replace(/`/g, "").replace(/<Cite [^>]*\/>/g, "").replace(/\s+/g, " ");
const reveal = (start: string) => {
  const found = page().match(new RegExp(`<Reveal question="${start}[^"]*">[\\s\\S]*?</Reveal>`));
  expect(found, start).not.toBeNull();
  return found![0].replace(/`/g, "").replace(/\s+/g, " ");
};

/** The file's steps, each without its comments. Every `--` in the file starts a comment. */
function fileSteps() {
  const [, ...split] = read("../../../sql/patterns/p31/cards.sql").split(/^-- step: (\w+)\n/m);
  const steps = new Map<string, string>();
  for (let i = 0; i < split.length; i += 2) {
    const lines = split[i + 1].trimEnd().split("\n").filter((l) => !/^\s*--/.test(l));
    steps.set(split[i], lines.map((l) => l.replace(/\s*--.*$/, "")).join("\n"));
  }
  return steps;
}

function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}

describe("skew and late data detection", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  // W16: what a reader copies is what ran, less its comments. Any other difference from the file fails.
  it("prints every card as sql/patterns/p31/cards.sql holds it", () => {
    const file = fileSteps();
    expect(file.size).toBe(12);
    const printed = [...page().matchAll(/<Card step="(\w+)"/g)].map((m) => m[1]);
    expect([...printed].sort()).toEqual([...file.keys()].sort());
    // A reader copying from the top has the tables and each function before its call.
    const at = (step: string) => printed.indexOf(step);
    expect(at("schema")).toBeLessThan(at("close_function"));
    expect(at("close_function")).toBeLessThan(at("call_close"));
    expect(at("restate_function")).toBeLessThan(at("restate"));
    for (const step of printed) {
      const { container, unmount } = render(<Card step={step} />);
      const shown = [...container.querySelectorAll("pre code > span")].map((line) => line.textContent).join("\n");
      expect(shown, step).toBe(file.get(step));
      unmount();
    }
    expect(page()).not.toContain("```");
    expect(page()).not.toContain("<CodeCard");
  });

  it("walks the close, the load that commits after it, three more events and the restate", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="p31" trace={trace}>
        <StepControls playerId="p31" />
        {stage}
      </PlayerProvider>,
    );
    const text = (name: string) => container.querySelector(`[data-${name}]`)!.textContent;
    const events = () => [...container.querySelectorAll("[data-event]")].map((e) => e.querySelector("[data-state]")!.textContent);
    expect(events()).toHaveLength(4);
    // [published day, late by the id list, late by arrival time, the loader's row, then the three later rows]
    const want: [string, string, string, string, string][] = [
      ["not closed", "-", "-", "not committed", "not sent"],
      ["30 events, revision 1", "0", "0", "not committed", "not sent"],
      ["30 events, revision 1", "1", "0", "late", "not sent"],
      ["30 events, revision 1", "4", "3", "late", "late"],
      ["34 events, revision 2", "0", "3", "published", "published"],
    ];
    expect(trace.steps).toHaveLength(want.length);
    want.forEach(([day, byId, byArrival, loader, later], i) => {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(text("published"), `step ${i + 1}`).toBe(day);
      expect(text("by-id"), `step ${i + 1}`).toBe(byId);
      expect(text("by-arrival"), `step ${i + 1}`).toBe(byArrival);
      expect(events(), `step ${i + 1}`).toEqual([loader, later, later, later]);
    });
    expect(trace.steps.map((s) => s.phase)).toEqual(["close", "close", "after", "after", "repair"]);
  });

  // Step 5 keeps the shortcut at 3 because restate_day writes neither stamp the shortcut compares.
  it("keeps both stamps out of what a restate writes", () => {
    const restate = fileSteps().get("restate_function")!;
    expect(restate).toContain("UPDATE days SET event_count = event_count + added, revision = revision + 1");
    expect(restate).not.toMatch(/closed_at|arrived_at/);
    expect(fileSteps().get("arrival_shortcut")).not.toContain("day_events");
  });

  it("holds Tuesday against four earlier Tuesdays", () => {
    render(<Tuesdays />);
    expect(rows("Five Tuesdays")).toEqual([
      ["27 Oct", "40", "closed"],
      ["3 Nov", "38", "closed"],
      ["10 Nov", "42", "closed"],
      ["17 Nov", "40", "closed"],
      ["24 Nov", "20", "held"],
    ]);
    // 38, 40, 40, 42: middle 40; 0.7 and 1.5 times it are 28 and 60; 20 / 40 is 0.50.
    expect(plain()).toContain("the middle value is 40");
    expect(plain()).toContain("below 28 or above 60");
    expect(plain()).toContain("20 is 0.50 times 40");
  });

  it("flags the loud station and the silent one (empty outranks quiet)", () => {
    render(<Stations />);
    expect(rows("Tuesday 24 November by station")).toEqual([
      ["S1", "12", "4.0", "60%", "loud"],
      ["S2", "3", "1.0", "15%", ""],
      ["S3", "3", "1.0", "15%", ""],
      ["S4", "2", "0.7", "10%", ""],
      ["S5", "0", "0.0", "0%", "empty"],
    ]);
  });

  it("offers five choices, each with its price", () => {
    render(<WhichOne />);
    const table = rows("What to choose");
    expect(table).toHaveLength(5);
    for (const row of table) expect(row[2].length).toBeGreaterThan(0);
  });

  it("estimates the id list and the 35-day check", () => {
    render(<ScaleCost />);
    // 400,000 x 365 = 146,000,000; 400,000 x 35 = 14,000,000; / 2,000,000 = 7.
    const said = document.body.textContent!;
    expect(said).toContain("Estimated, assuming");
    expect(said).toContain("146,000,000");
    expect(said).toContain("14,000,000");
    expect(said).toContain("about 7 seconds");
  });

  it("says each repair with the condition that keeps it safe", () => {
    const text = plain();
    for (const said of [
      "An empty day always holds",
      "fewer than 3 of those days are closed",
      "The close judges only the total",
      "Commit first",
      "already closed",
      "never covers an empty day",
      "Pause the loaders for that source and let them finish",
      "only if the bad id cannot arrive again after the loaders restart",
      "refuses a closed day",
      "restate does not judge the day again",
      "counts it twice",
      "an event that nobody restates stays on the list",
      "same ids",
      "fixed check time",
    ]) expect(text).toContain(said);
  });

  // A hold also commits, and leaves the day open: "already closed" follows only a publication.
  it("ties the retry and the second closer to what committed", () => {
    const text = plain();
    expect(text).toContain("If the commit published the day but the reply was lost");
    expect(text).toContain("A committed hold leaves the day open");
    expect(text).toContain("If the first published the day, the second answers already closed");
    expect(text).toContain("it judges again with the events and any acceptance it can see then");
  });

  it("lists one day's late ids and applies one choice to later arrivals too", () => {
    expect(page()).toContain('<Card step="late_ids" />');
    const text = plain();
    expect(text).toContain("can add more ids than you listed");
    expect(text).toContain("we choose once for the whole day");
    expect(text).toContain("unless you carried one of that day's events");
  });

  it("answers the hot key with a signal, a split and what forbids it", () => {
    const answer = reveal("One key holds 60%");
    for (const said of ["how long each task takes", "keep it", "merge the partial results", "in order", "running balance"]) {
      expect(answer).toContain(said);
    }
  });

  it("forks the close two ways in the stacked board", () => {
    render(<>{parts().boards}</>);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "Inside the close" })));
    const stacked = screen.getByRole("tabpanel").querySelector(".sd-board-stacked")!;
    expect(stacked.querySelector(".sd-board-mobileWire")).toBeNull();
    const ds = [...stacked.querySelectorAll("path[data-thread]")].map((p) => p.getAttribute("d")!);
    expect(ds).toHaveLength(2);
    expect(new Set(ds.map((d) => d.split("C")[0])).size, "one start").toBe(1);
    expect(new Set(ds.map((d) => d.trim().split(/[ ,]+/).at(-2))).size, "two ends").toBe(2);
    for (const said of ["Passes: publish", "Fails: hold"]) expect(stacked.textContent).toContain(said);
  });

  it("gives practice that stands alone, with answers worked by hand", () => {
    expect(reveal("1\\.")).toContain("nobody has accepted a size for today");
    expect(reveal("3\\.")).toContain("then published the day");
    // 40, 500, 510, 520: middle 505, limit 353.5. The average 392.5 would give 274.75 and pass 300.
    expect(reveal("1\\.")).toContain("All four are closed");
    expect(reveal("1\\.")).toContain("above 1.5 times");
    for (const n of ["505", "353.5", "392.5", "274.75"]) expect(reveal("1\\.")).toContain(n);
    // 0, 0, 5, 5, 90: middle 5, A is 18 times. 0, 0, 0, 10, 90: middle 0.
    expect(reveal("2\\.")).toContain("18 times");
    expect(reveal("2\\.")).toContain("all five");
    expect(reveal("3\\.")).toContain("00:30:00");
    expect(reveal("3\\.")).toMatch(/> No\b/);
    expect(reveal("4\\.")).toContain("34 events, revision 2");
    expect(reveal("5\\.")).toContain("300 MB");
  });

  it("scopes the stream engines to their own settings, and uses no filler", () => {
    const text = plain();
    expect(text).toContain("table.exec.source.idle-timeout");
    expect(text).toContain("Flink SQL");
    expect(text).toContain("numLateRecordsDropped");
    expect(text).toContain("256 MB");
    expect(page()).not.toMatch(/\b(real|quiet|quietly)\b/i);
  });

  it("opens on the two boards and the production board", () => {
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Two kinds of uneven", "Inside the close", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const node of arch[SLUG].nodes) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    }
  });

  it("draws each writer of the sheet's board table", () => {
    const topic = arch[SLUG];
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(topic.nodes.length).toBeLessThanOrEqual(10);
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(into("api")).toEqual(["docks"]);
    expect(into("events")).toEqual(["api"]);
    expect(into("close")).toEqual(["calendar", "events"]);
    expect(into("days")).toEqual(["close", "operator", "restate"]);
    expect(into("restate")).toEqual(["events"]);
    expect(into("check")).toEqual(["days", "events"]);
    expect(into("report")).toEqual(["days"]);
  });
});
