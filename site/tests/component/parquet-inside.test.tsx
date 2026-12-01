// A1 page parts: what the reader sees, against values typed by hand from content/claims/a1.md and the capture.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/parquet-inside";
import { Choose, Chunks, Codecs, Entries, GroupSizes, Printed, WhatBreaks } from "@/components/stages/parquet-inside/data";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "parquet-inside";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/concepts/${SLUG}.mdx`);
const prose = () => page().replace(/`/g, "").replace(/\s+/g, " ");

function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}

describe("parquet inside", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  // W16: what a reader copies and compares is what the run executed and printed.
  it("shows the captured code and its output as is", () => {
    const { printed } = JSON.parse(read("../../../data/patterns/a1/captured/capture.json"));
    const { container } = render(<Printed />);
    const shown = [...container.querySelectorAll("pre")].map((pre) => [...pre.querySelectorAll("code > span")].map((l) => l.textContent).join("\n"));
    expect(shown).toEqual([printed.code.trimEnd(), printed.output.trimEnd()]);
    expect(page()).not.toContain("```");
  });

  it("selects the captured row groups for each filter in each file", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="a1" trace={trace}>
        <StepControls playerId="a1" />
        {stage}
      </PlayerProvider>,
    );
    const lit = () => [...container.querySelectorAll("[data-group][data-read]")].map((n) => Number(n.getAttribute("data-group")));
    const ranges = () => [...container.querySelectorAll("[data-range]")].map((n) => n.textContent);
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    const pick = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));
    expect(container.querySelectorAll("[data-group]")).toHaveLength(6);
    expect(lit()).toEqual([]);
    expect(ranges()).toEqual(["day 03-01", "day 03-02", "day 03-03", "day 03-04", "day 03-05", "day 03-06"]);
    const all = [1, 2, 3, 4, 5, 6];
    // One day, one zone, a high fare: the three steps.
    const want = [
      { "Day order": [4], Shuffled: all, "No statistics": all },
      { "Day order": all, Shuffled: all, "No statistics": all },
      { "Day order": [], Shuffled: [], "No statistics": all },
    ];
    want.forEach((files, i) => {
      next();
      for (const [file, groups] of Object.entries(files)) {
        pick(file);
        expect(lit(), `step ${i + 1} ${file}`).toEqual(groups);
        expect(container.querySelector("[data-count]")!.textContent, `step ${i + 1} ${file}`).toContain(`selects ${groups.length} of 6 row groups`);
      }
    });
    pick("Shuffled");
    expect(ranges()).toEqual(Array(6).fill("days 03-01 to 03-06"));
    pick("No statistics");
    expect(ranges()).toEqual(Array(6).fill("No statistics"));
  });

  // The cards hold days, so the zone and fare filters say beside them why the same groups are or are not selected.
  it("says why when the filter is not on the column the cards show", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="a1" trace={trace}>
        <StepControls playerId="a1" />
        {stage}
      </PlayerProvider>,
    );
    const why = () => container.querySelector("[data-why]")?.textContent ?? "";
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    const pick = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));
    next();
    expect(why()).toBe("");
    next();
    expect(why()).toBe("The cards show days, not zones. North rides are in every group, so none can be left out.");
    next();
    expect(why()).toBe("The cards show days, not fares. The highest fare in the file is 2,400, below the filter.");
    pick("No statistics");
    expect(why()).toBe("Without statistics, no group can be ruled out.");
  });

  it("tabulates the captured sizes", () => {
    render(<><Chunks /><Codecs /><GroupSizes /></>);
    expect(rows("What the footer says about row group 4")).toEqual([
      ["ride_id", "4,536", "599", "301 to 400"],
      ["day", "5,135", "81", "03-04 only"],
      ["zone", "5,216", "130", "central to west"],
      ["fare_cents", "5,346", "604", "224 to 2,347"],
      ["note", "5,950", "95", "refund only, 90 nulls"],
    ]);
    expect(rows("The same 600 rides, four codecs").map((r) => r.slice(0, 2))).toEqual([
      ["none", "17,228"],
      ["snappy", "12,699"],
      ["gzip", "11,405"],
      ["zstd", "10,407"],
    ]);
    expect(rows("The same 600 rides, three row group sizes")).toEqual([
      ["10", "60", "64,537", "30,283"],
      ["100", "6", "12,699", "3,621"],
      ["600", "1", "7,697", "1,122"],
    ]);
  });

  // 1,000 / 128 = 7.8, so 8 groups x 50 columns = 400; 1,000 x 50 = 50,000.
  it("estimates column-chunk entries in a 1 GB file", () => {
    render(<Entries />);
    expect(rows("Column-chunk entries in a 1 GB file")).toEqual([
      ["128 MB", "8", "400"],
      ["1 MB", "1,000", "50,000"],
    ]);
    expect(document.body.textContent).toContain("Estimated, assuming");
  });

  it("offers real alternatives and three breaks, each noticed and repaired", () => {
    render(<><Choose /><WhatBreaks /></>);
    expect(rows("Three choices a writer makes")).toHaveLength(3);
    const breaks = rows("What breaks");
    expect(breaks).toHaveLength(3);
    for (const row of breaks) for (const cell of row) expect(cell.length).toBeGreaterThan(0);
    expect(document.body.textContent).toContain("may be unrecoverable");
    expect(document.body.textContent).toContain("new file");
    // A readable file with the right row count can still hold the wrong rides.
    expect(breaks[0][2]).toContain("checksum");
    expect(breaks[0][2]).toContain("rows and keys");
  });

  it("types the chunk bytes and sizes the capture holds, and names the product beside each limit", () => {
    const text = prose();
    expect(text).toContain("3,628 of 12,699 bytes");
    expect(text).toContain("Parquet project recommends 512 MB to 1 GB row groups");
    expect(text).toContain("spark.sql.parquet.compression.codec");
    expect(text).toContain("spark.sql.parquet.filterPushdown");
    expect(text).toContain("ArrowInvalid");
    expect(text).toContain("Parquet magic bytes not found in footer");
    expect(page()).toContain("/concepts/sorting-and-metadata-pruning/");
  });

  it("makes no claim of speed and no filler or provenance", () => {
    expect(page()).not.toMatch(/\b(real|quiet|quietly|exactly once|idempotent)\b/i);
    expect(page()).not.toMatch(/\bfaster\b(?![^.]*"|[^<]*<\/Reveal>)/i);
    expect(page()).not.toMatch(/in our (run|capture)|not captured|our design, not/i);
    expect(page()).not.toContain("How this was made");
  });

  it("opens on two boards and the production board", () => {
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Read from the end", "Group, chunk, page", "In production"]);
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
    expect(into("db")).toEqual(["api"]);
    expect(into("relay")).toEqual(["db"]);
    expect(into("stream")).toEqual(["relay"]);
    expect(into("convert")).toEqual(["stream"]);
    expect(into("files")).toEqual(["compact", "convert"]);
    expect(into("catalog")).toEqual(["compact", "convert"]);
    // A compaction job reads the current files before it rewrites them.
    expect(into("compact")).toEqual(["catalog", "files"]);
    // IC-3: no product logo on a node that names no product.
    expect(topic.nodes.find((node) => node.id === "db")!.icon).toBe("database");
    expect(into("engine")).toEqual(["catalog", "files"]);
    expect(into("finance")).toEqual(["engine"]);
    expect(into("check")).toEqual(["files"]);
  });
});
