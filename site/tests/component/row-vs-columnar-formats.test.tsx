// A0 page parts: what the reader sees, against values worked out by hand from content/claims/a0.md
// (three rides of five columns; 20 columns of 10 bytes at 400,000 rides a day).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { placeTiers } from "@/components/preview/layout";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/row-vs-columnar-formats";
import { Receipts, ScaleCost, SideBySide, WhichOne } from "@/components/stages/row-vs-columnar-formats/data";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "row-vs-columnar-formats";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

// The path is a variable: Vite rewrites a literal `new URL(..., import.meta.url)` into an asset address.
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/concepts/${SLUG}.mdx`);
const plain = (text: string) => text.replace(/<Cite [^>]*\/>/g, "").replace(/`/g, "").replace(/\*\*/g, "");
const open = () => plain(page().replace(/<Reveal[\s\S]*?<\/Reveal>/g, ""));
const folded = () => plain((page().match(/<Reveal[\s\S]*?<\/Reveal>/g) ?? []).join("\n"));

function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}

describe("row and columnar formats", () => {
  it("is registered as a concept page and cites only cards it lists", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect(entry.kind).toBe("concept");
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    expect(used.length).toBeGreaterThan(20);
    for (const id of used) expect(entry.cards, id).toContain(id);
  });

  // By hand: a whole ride is 5 values, all fares are 3. Stored by row, a ride is one line and the fares are in 3;
  // stored by column it is the other way round. 4.50 + 12.00 + 7.25 = 23.75.
  it("lights what each question touches in each layout", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="a0" trace={trace}>
        <StepControls playerId="a0" />
        {stage}
      </PlayerProvider>,
    );
    const lines = () => [...container.querySelectorAll("[data-line]")].map((g) => [...g.querySelectorAll("[data-value]")].map((v) => v.textContent).join(" "));
    const lit = () => [...container.querySelectorAll("[data-line]")].map((g) => [...g.querySelectorAll("[data-lit] [data-value]")].map((v) => v.textContent).join(" ")).filter(Boolean);
    const said = () => container.querySelector("[data-touched]")!.textContent;
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    const layout = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));

    expect(container.querySelector("[data-simulated]")!.textContent).toBe("simulated");
    expect(lines()).toEqual(["r1 u7 08:05 north 4.50", "r2 u2 08:11 center 12.00", "r3 u9 08:20 south 7.25"]);
    expect(lit()).toEqual([]);
    next();
    expect(lit()).toEqual(["r2 u2 08:11 center 12.00"]);
    expect(said()).toBe("5 values, in 1 line");
    layout("By column");
    expect(lines()).toEqual(["r1 r2 r3", "u7 u2 u9", "08:05 08:11 08:20", "north center south", "4.50 12.00 7.25"]);
    expect(lit()).toEqual(["r2", "u2", "08:11", "center", "12.00"]);
    expect(said()).toBe("5 values, in 5 lines");
    next();
    expect(lit()).toEqual(["4.50 12.00 7.25"]);
    expect(said()).toBe("3 values, in 1 line: 23.75");
    layout("By row");
    expect(lit()).toEqual(["4.50", "12.00", "7.25"]);
    expect(said()).toBe("3 values, in 3 lines: 23.75");
    expect(trace.steps.map((s) => s.phase)).toEqual(["ride", "sum"]);
  });

  it("tabulates the choice and the four formats, five rows at most", () => {
    render(
      <>
        <WhichOne />
        <SideBySide />
        <Receipts />
      </>,
    );
    expect(rows("Which one to choose").map((r) => r[1])).toEqual(["JSON lines", "Avro with a schema registry", "Parquet", "ORC", "land rows, serve columns"]);
    expect(rows("The four side by side").map((r) => r[0])).toEqual(["Layout", "Schema", "Compression", "Statistics", "Splitting"]);
    for (const table of screen.getAllByRole("table")) expect(table.querySelectorAll("tbody tr").length).toBeLessThanOrEqual(5);
    const code = document.querySelector("[data-code-card]")!.textContent!;
    for (const column of ["rides", "source_file", "receipts", "source_version", "outcome", "row_count", "repair_id", "processed", "excluded"]) expect(code, column).toContain(column);
  });

  it("estimates the bytes from the stated assumptions", () => {
    render(<ScaleCost />);
    // 400,000 x 365 = 146,000,000 rides; x 200 B = 29.2 GB; x 20 B = 2.92 GB; one day 80 MB; / 1,440 = 55,556 B.
    const text = document.body.textContent!;
    for (const said of ["Estimated, assuming", "400,000", "146,000,000", "29.2 GB", "2.92 GB", "80 MB", "56 KB"]) expect(text, said).toContain(said);
  });

  it("keeps the three converter rules in the open and folds the repair and the resend", () => {
    for (const rule of ["Keep every raw file", "One commit writes a file's rows and its receipt", "do not promise that a rerun is safe"]) {
      expect(open(), rule).toContain(rule);
    }
    for (const step of ["Pause and drain every writer", "Look for the repair_id", "excluded receipt for the old file"]) {
      expect(folded(), step).toContain(step);
      expect(open(), step).not.toContain(step);
    }
    // The restarted job would drop the field again if its field list were still the old one.
    expect(folded()).toContain("has the new field in its list");
    // Restarted before the resend commit, the converter would load the new file as one more file.
    expect(folded()).toContain("Restart the writers only after that commit is in");
    expect(folded()).toContain("zero rows are expected and someone approves");
    expect(open()).toContain("our converter");
  });

  it("states the conditions a card puts on a claim", () => {
    const text = plain(page());
    for (const said of ["previous schema version", "PERMISSIVE", "columnNameOfCorruptRecord", "mergeSchema", "avroSchema", "multiLine", "samplingRatio", "nullable", "10,000 rows by default", "128 MB", "64 MB", "512 MB", "may not show"]) {
      expect(text, said).toContain(said);
    }
    expect(text).not.toMatch(/Parquet (has no|lacks|does not (have|support))/i);
    expect(page()).not.toContain("```");
    const questions = page().match(/<Reveal question="\d\./g)!;
    expect(questions).toHaveLength(5);
  });

  it("shows the two ideas and the production board", () => {
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Same rides, two ways", "Land, then serve", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    expect(arch[SLUG].nodes.length).toBeGreaterThan(0);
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
    expect(into("topic")).toEqual(["api"]);
    expect(into("raw")).toEqual(["lander"]);
    expect(into("table")).toEqual(["convert"]);
    expect(into("convert")).toEqual(["raw", "registry"]);
    expect(into("finance")).toEqual(["table"]);
    expect(into("check")).toEqual(["raw", "table"]);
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
