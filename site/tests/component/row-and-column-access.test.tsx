// P23 page parts: what the reader sees, against values worked out by hand from the fixed input of
// content/claims/p23.md (r1 to r3 in zone z1, r4 and r5 in z2). The printed SQL is compared with the file the run used.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/row-and-column-access";
import { Card, ReaderCounts, WhichOne, ZoneShare } from "@/components/stages/row-and-column-access/data";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "row-and-column-access";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");

function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}

function stage() {
  const { trace, stage: drawing } = parts();
  const { container } = render(
    <PlayerProvider id="p23" trace={trace}>
      <StepControls playerId="p23" />
      {drawing}
    </PlayerProvider>,
  );
  return {
    in: (zone: "who" | "table" | "result") => [...container.querySelectorAll(`[data-zone="${zone}"]`)].map((n) => n.textContent),
    hidden: () => [...container.querySelectorAll('[data-zone="table"][data-hidden]')].map((n) => n.textContent!.slice(0, 2)),
    next: () => fireEvent.click(screen.getByRole("button", { name: "next" })),
  };
}

describe("row and column access", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  // W16: what a reader copies is what the run executed. Any drift between the page and the file fails here.
  it("prints every card exactly as sql/patterns/p23/cards.sql holds it", () => {
    const [, ...split] = read("../../../sql/patterns/p23/cards.sql").split(/^-- step: (\w+)\n/m);
    const file = new Map<string, string>();
    for (let i = 0; i < split.length; i += 2) file.set(split[i], split[i + 1].trimEnd());
    const printed = [...read(`../../src/content/concepts/${SLUG}.mdx`).matchAll(/<Card step="(\w+)"/g)].map((m) => m[1]);
    expect(file.size).toBeGreaterThan(0);
    expect(printed.sort()).toEqual([...file.keys()].sort());
    for (const step of printed) {
      const { container, unmount } = render(<Card step={step} />);
      const shown = [...container.querySelectorAll("pre code > span")].map((line) => line.textContent).join("\n");
      expect(shown, step).toBe(file.get(step));
      unmount();
    }
  });

  it("prints no SQL that did not come from a card", () => {
    const text = read(`../../src/content/concepts/${SLUG}.mdx`);
    expect(text).not.toContain("```");
    expect(text).not.toContain("<CodeCard");
  });

  it("decides one row, then all: 1, 3, 3, then 5 through the owner's view and 5 for the report job, then 3", () => {
    const s = stage();
    const ids = () => s.in("result").map((t) => t!.slice(0, 2));
    expect(ids()).toEqual([]);
    expect(s.in("table")).toHaveLength(5);
    expect(s.hidden()).toEqual([]);
    const want = [
      ["r1"],
      ["r1", "r2", "r3"],
      ["r1", "r2", "r3"],
      ["r1", "r2", "r3", "r4", "r5"],
      ["r1", "r2", "r3", "r4", "r5"],
      ["r1", "r2", "r3"],
    ];
    const hidden = [[], ["r4", "r5"], ["r4", "r5"], [], [], ["r4", "r5"]];
    want.forEach((expected, i) => {
      s.next();
      expect(ids(), `step ${i + 1}`).toEqual(expected);
      expect(s.hidden(), `step ${i + 1}`).toEqual(hidden[i]);
      expect(s.in("result").join(" "), `step ${i + 1}`).not.toContain("@");
    });
    expect(s.in("who").join(" ")).toContain("security_invoker");
  });

  it("gives the report job no fare, which it holds no grant for", () => {
    const s = stage();
    for (let i = 0; i < 5; i++) s.next();
    expect(s.in("result")[0]).toBe("r1  z1");
  });

  it("shows the rides each reader got", () => {
    render(<ReaderCounts />);
    expect(rows("Rides each reader got").map((r) => r[1])).toEqual(["3", "0", "5", "3", "5"]);
  });

  it("offers five choices, each with what it does not do", () => {
    render(<WhichOne />);
    const table = rows("Which control to use");
    expect(table).toHaveLength(5);
    for (const row of table) expect(row[2].length).toBeGreaterThan(0);
  });

  it("estimates what one zone owns", () => {
    render(<ZoneShare />);
    // 200,000 x 365 = 73,000,000; / 200 = 365,000; 1/200 = 0.5%.
    const text = document.body.textContent!;
    expect(text).toContain("Estimated, assuming");
    for (const n of ["73,000,000", "365,000", "0.5%"]) expect(text).toContain(n);
  });

  it("opens on the two boards and the production board", () => {
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Two checks", "One request", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const node of arch[SLUG].nodes) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    }
  });

  it("draws each writer of the sheet's board table", () => {
    const topic = arch[SLUG];
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(topic.nodes).toHaveLength(11);
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(into("api")).toEqual(["rides", "totals", "webapp"]);
    expect(into("analyst")).toEqual(["rides"]);
    expect(into("staff")).toEqual(["admin"]);
    expect(into("rides")).toEqual(["loader", "staff"]);
    expect(into("loader")).toEqual(["files"]);
    expect(into("report")).toEqual(["rides"]);
    expect(into("totals")).toEqual(["report"]);
    expect(into("check")).toEqual(["rides", "totals"]);
  });
});
