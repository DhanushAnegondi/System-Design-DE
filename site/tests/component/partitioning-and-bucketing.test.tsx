// P25 page parts: what the reader sees, against values worked out by hand from the fixed input of
// content/claims/p25.md (300 rides, 3 days of 100, r007 has 2 a day). The printed SQL is compared with the file the run used.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/partitioning-and-bucketing";
import { splitBoards } from "@/components/stages/partitioning-and-bucketing/boards";
import { Card, PartsRead, ScaleCounts, WhichKey, WhichSplit } from "@/components/stages/partitioning-and-bucketing/data";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import capture from "@/generated/patterns/p25.json";
import { PlayerProvider } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "partitioning-and-bucketing";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/concepts/${SLUG}.mdx`);

function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}

describe("partitioning and bucketing", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  // W16: what a reader copies is what the run executed. Any drift between the page and the file fails here.
  it("prints every card exactly as sql/patterns/p25/cards.sql holds it", () => {
    const [, ...split] = read("../../../sql/patterns/p25/cards.sql").split(/^-- step: (\w+)\n/m);
    const file = new Map<string, string>();
    for (let i = 0; i < split.length; i += 2) file.set(split[i], split[i + 1].trimEnd());
    const printed = [...page().matchAll(/<Card step="(\w+)"/g)].map((m) => m[1]);
    expect(file.size).toBe(17);
    expect(printed.sort()).toEqual([...file.keys()].sort());
    for (const step of printed) {
      const { container, unmount } = render(<Card step={step} />);
      const shown = [...container.querySelectorAll("pre code > span")].map((line) => line.textContent).join("\n");
      expect(shown, step).toBe(file.get(step));
      unmount();
    }
  });

  it("prints no SQL that did not come from a card", () => {
    expect(page()).not.toContain("```");
    expect(page()).not.toContain("<CodeCard");
  });

  it("says the route half keeps its rows when a day of rides is dropped, and what to do", () => {
    const text = page().replace(/`/g, "");
    expect(text).toContain("ride_route is not partitioned, so dropping a day of rides leaves its route rows");
    expect(text).toContain("delete that day's rows from ride_route by ride_day");
    expect(text).toContain("partition ride_route by the same days");
  });

  // Numbers typed into the prose and captions, each rebuilt from the capture it came from.
  it("types no number into the text that the capture does not hold", () => {
    const { split, skew, replace, iceberg, layouts, fixture } = capture;
    const files = iceberg.metrics_on.after_first_append;
    const buckets = Object.values(skew.before);
    const text = page().replace(/`/g, "");
    expect(fixture.rides).toBe(300);
    for (const said of [
      `touched ${split.inline.wide_buffers} buffers on one table and ${split.inline.core_buffers} on`,
      `it was ${split.out_of_line.wide_buffers} against ${split.out_of_line.core_buffers}; reading route then touched ${split.out_of_line.wide_reading_route_buffers.toLocaleString("en-US")}`,
      `table of ${files.all.files.length} files`,
      `planned ${files.rider.files.length} files for r007 (all bucket ${files.rider.files[0].bucket}), ${files.day.files.length} for one day and ${files.day_and_rider.files.length} for both`,
      `remainder ${layouts.hash.bucket_of_r007[0]} in PostgreSQL`,
      `opens 1 of 12 parts and gets ${layouts.both.day_and_rider.rows} rides`,
      `left all ${replace.present_days_empty_batch} old rides`,
      `spread ${buckets.slice(0, 3).join(", ")} and ${buckets[3]} over 4 buckets, then ${skew.after.ride_h_2 - skew.before.ride_h_2} rides`,
    ]) expect(text).toContain(said);
    render(<><Card step="rows_per_bucket" /><Card step="split_read" /></>);
    expect(document.body.textContent).toContain(buckets.join(", "));
    expect(document.body.textContent).toContain(`shared hit=${split.out_of_line.core_buffers}`);
  });

  it("opens 1, 3, 1, 4, 4, 3, then 1 part for 100, 6, 6, 100, 100, 6 and 2 rides", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="p25" trace={trace}>
        <StepControls playerId="p25" />
        {stage}
      </PlayerProvider>,
    );
    const all = () => [...container.querySelectorAll("[data-part]")];
    const open = () => [...container.querySelectorAll("[data-part][data-read]")].map((n) => n.getAttribute("data-part"));
    expect(all()).toHaveLength(3);
    expect(open()).toEqual([]);
    const want: [number, string[], string][] = [
      [3, ["03-01"], "100"],
      [3, ["03-01", "03-02", "03-03"], "6"],
      [4, ["b3"], "6"],
      [4, ["b0", "b1", "b2", "b3"], "100"],
      [12, ["03-01 b0", "03-01 b1", "03-01 b2", "03-01 b3"], "100"],
      [12, ["03-01 b3", "03-02 b3", "03-03 b3"], "6"],
      [12, ["03-01 b3"], "2"],
    ];
    want.forEach(([total, expected, rides], i) => {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(all(), `step ${i + 1}`).toHaveLength(total);
      expect(open(), `step ${i + 1}`).toEqual(expected);
      expect(container.querySelector("[data-count]")!.textContent, `step ${i + 1}`).toBe(`opens ${expected.length} of ${total}, ${rides} rides`);
    });
  });

  it("tabulates the parts each read opens", () => {
    render(<PartsRead />);
    expect(rows("Parts each read opens").map((r) => r.slice(1))).toEqual([
      ["1 of 3", "3 of 3"],
      ["4 of 4", "1 of 4"],
      ["4 of 12", "3 of 12"],
    ]);
  });

  it("offers five splits and three ways to keep an id unique, each with its price", () => {
    render(<><WhichSplit /><WhichKey /></>);
    for (const [caption, count] of [["Which split for which read", 5], ["Keeping ride_id unique", 3]] as const) {
      const table = rows(caption);
      expect(table).toHaveLength(count);
      for (const row of table) expect(row[2].length).toBeGreaterThan(0);
    }
  });

  it("estimates the part count and size", () => {
    render(<ScaleCounts />);
    // 200,000 x 1 kB = 200 MB a day; x 730 = 146 GB; / 24 = 6.08 GB; / 17,520 = 8.33 MB; / (730 x 16) = 12.5 MB.
    expect(rows("Parts and sizes").map((r) => r.slice(1))).toEqual([
      ["24", "6.08 GB"],
      ["730", "200 MB"],
      ["17,520", "8.33 MB"],
      ["11,680", "12.5 MB"],
    ]);
    const text = document.body.textContent!;
    expect(text).toContain("Estimated, assuming");
    expect(text).toContain("146 GB");
  });

  it("branches the day filter into both outcomes, with nothing drawn out of the discarded days", () => {
    const { container } = render(<>{splitBoards[1].content}</>);
    const starts = [...container.querySelectorAll(".sd-board-wide [data-thread]")].map((path) => path.getAttribute("d")!.split("C")[0].trim());
    expect(starts).toHaveLength(2);
    expect(new Set(starts).size).toBe(1);
    const discarded = container.querySelector('svg[aria-label="Other days"]')!.parentElement!;
    expect(discarded.querySelector(".sd-board-mobileWire")).toBeNull();
    expect(container.querySelector('svg[aria-label="Filter"]')!.parentElement!.querySelector('[aria-label="Read"]')).not.toBeNull();
  });

  it("opens on the two boards and the production board", () => {
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Three splits", "One day's read", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    expect(arch[SLUG].nodes.length).toBeGreaterThan(0);
    for (const node of arch[SLUG].nodes) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    }
  });

  it("draws each writer of the sheet's board table", () => {
    const topic = arch[SLUG];
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(topic.nodes).toHaveLength(10);
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(into("api")).toEqual(["db", "rider"]);
    expect(into("db")).toEqual(["api", "partitions"]);
    expect(into("export")).toEqual(["db"]);
    expect(into("lake")).toEqual(["compact", "export"]);
    expect(into("engine")).toEqual(["lake"]);
    expect(into("dash")).toEqual(["engine"]);
    expect(into("check")).toEqual(["db", "lake"]);
  });
});
