// A7 page parts: what the reader sees, against values typed by hand from content/claims/a7.md and the capture.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/small-files-and-compaction";
import { Breaks, Choose, Estimate, Printed, Rewrite, Sizes, Stale } from "@/components/stages/small-files-and-compaction/data";
import { place, placeTiers } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { readBoard } from "@/content/arch/small-files-and-compaction";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";
import { auditTopic } from "../../scripts/board-audit";

const SLUG = "small-files-and-compaction";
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

describe("small files and compaction", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  // W16: what a reader copies and compares is what the run executed and printed.
  it("shows the captured code and its output as is", () => {
    const { printed } = JSON.parse(read("../../../data/a7/captured/capture.json"));
    const { container } = render(<Printed />);
    const shown = [...container.querySelectorAll("pre")].map((pre) => [...pre.querySelectorAll("code > span")].map((l) => l.textContent).join("\n"));
    expect(shown).toEqual([printed.code.trimEnd(), printed.output.trimEnd()]);
    expect(page()).not.toContain("```");
  });

  it("steps through live and stored files: compaction raises storage, cleanup of a copy lowers it", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="a7" trace={trace}>
        <StepControls playerId="a7" />
        {stage}
      </PlayerProvider>,
    );
    const count = (state: string) => container.querySelectorAll(`[data-file][data-state="${state}"]`).length;
    const readout = () => [...container.querySelectorAll("[data-count]")].map((n) => n.textContent).join(" | ");
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    const look = () => [count("live"), count("old"), readout()];

    expect(look()).toEqual([30, 0, "30 live files, 27,210 bytes | 30 files on storage, 27,210 bytes | version 29: 300 rows"]);
    next();
    expect(look()).toEqual([3, 30, "3 live files, 3,985 bytes | 33 files on storage, 31,195 bytes | version 29: 300 rows, as first written"]);
    next();
    expect(look()).toEqual([3, 30, "3 live files, 3,985 bytes | 33 files on storage, 31,195 bytes | default dry run: 0 files listed"]);
    next();
    expect(look()).toEqual([3, 0, "3 live files, 3,985 bytes | 3 files on storage, 3,985 bytes | version 29: fails, a file is missing"]);
  });

  it("tabulates the captured sizes and the stale-handle experiments", () => {
    render(<><Sizes /><Stale /></>);
    expect(rows("The same 300 rides, as files")).toEqual([
      ["30 small appends", "30", "27,210"],
      ["Written once", "3", "5,387"],
      ["After compaction", "3", "3,985"],
    ]);
    const stale = rows("Compacting from a handle opened earlier");
    expect(stale.map((r) => [r[1], r[2]])).toEqual([
      ["committed", "310"],
      ["CommitFailedError", "300"],
      ["CommitFailedError", "299"],
    ]);
  });

  // 1440 x 4 = 5,760; x 30 = 172,800; 200 MB / 5,760 = 34.7 kB; 5,760 x 4,194,304 = 24,159,191,040;
  // (24.16 GB + 0.2 GB) / 134,217,728 = 181.5, so 182. Hourly: (1 + ... + 24) x 200 / 24 = 2,500.
  it("estimates files, open cost and bytes rewritten from stated assumptions", () => {
    render(<><Estimate /><Rewrite /></>);
    expect(rows("One write a minute, 4 files a write").map((r) => r[1])).toEqual(["5,760", "172,800", "about 34.7 kB", "about 24.2 GB", "at least about 182"]);
    expect(rows("Bytes written and kept for 200 MB of rides a day").map((r) => r[1])).toEqual(["2,500 MB, 12.5 times", "200 MB", "about 1 GB", "about 1.4 GB"]);
    expect(document.body.textContent).toContain("Estimated, assuming");
    expect(document.body.textContent).toContain("if each file counts as its size plus 4 MB");
  });

  it("offers three choices and four breaks, each noticed and repaired", () => {
    render(<><Choose /><Breaks /></>);
    expect(rows("Three choices, and when each is right")).toHaveLength(3);
    const breaks = rows("What breaks, with the notice and repair we propose");
    expect(breaks).toHaveLength(4);
    for (const row of breaks) for (const cell of row) expect(cell.length).toBeGreaterThan(0);
    // The loser may be the MERGE, and then the file count does fall.
    expect(breaks[0][1]).toBe("The losing job reports a conflict; if compaction failed, the file count does not fall, and if the MERGE failed, its corrections did not commit.");
  });

  // An empty batch or a metadata-only delete writes no data file.
  it("says only nonempty writes add data files", () => {
    expect(prose()).not.toMatch(/(every|each) write (adds|leaves)/i);
    expect(prose()).toContain("Each nonempty write adds data files.");
  });

  it("names the product beside each setting and limit", () => {
    const text = prose();
    for (const said of [
      "Iceberg's rewrite_data_files",
      "512 MiB",
      "384 MiB",
      "partial-progress.enabled",
      "failed_data_files_count",
      "Delta Lake 3.1.0",
      "128 MB",
      "Iceberg recommends a streaming trigger interval of at least 1 minute",
      "Iceberg's default expiry age is five days",
      "Delta Lake's VACUUM",
      "7 days",
      "Spark counts an estimated cost",
      "Athena",
      "With delta-rs 1.7.0",
    ]) expect(text, said).toContain(said);
    for (const link of ["partitioning-and-bucketing", "sorting-and-metadata-pruning", "iceberg-partition-evolution"]) {
      expect(page()).toContain(`/concepts/${link}/`);
    }
  });

  // The stale-handle runs were one call after another; no zero-retention code is shown.
  it("never calls the stale handles concurrent writers, and keeps filler and unsafe code out", () => {
    const all = page() + read(`../../src/components/stages/${SLUG}/data.tsx`) + read(`../../src/components/stages/${SLUG}/scenes.ts`);
    expect(prose()).toContain("one call after another");
    expect(all).not.toMatch(/concurrent writers?|at the same moment/i);
    expect(all).not.toMatch(/retention_hours|enforce_retention|RETAIN 0/i);
    expect(page()).not.toMatch(/\b(real|quiet|quietly|exactly once)\b/i);
    expect(page()).not.toMatch(/in our (run|capture)|not captured|our design, not/i);
    expect(page()).not.toContain("How this was made");
  });

  it("opens on the file board and the production board", () => {
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Compact, then clean", "How readers read", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const node of arch[SLUG].nodes) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    }
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "How readers read" })));
    for (const node of readBoard.nodes) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    }
  });

  it("backs the read caption with cards on the log and the engine, and points the production tab to the file read", () => {
    const node = (id: string) => arch[SLUG].nodes.find((n) => n.id === id)!;
    expect(node("log").cards).toEqual(["delta--snapshot-serial-history", "delta--writer-two-phases"]);
    expect(node("engine").cards).toEqual(["delta--optimize-readers-not-interrupted"]);
    render(<>{parts().boards}</>);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "How readers read" })));
    expect(document.body.textContent).toContain("In our design the query engine reads the log to choose a version, then that version's files.");
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    expect(document.body.textContent).toContain("The engine's read of the data files is on the How readers read tab.");
  });

  // The query engine's read of the files is drawn on its own board: with it the production board crosses two wires at 390 px.
  it.each([arch[SLUG], readBoard].flatMap((topic) => [false, true].map((narrow) => ({ topic, narrow }))))("draws no crossing, strike, shared head or near head, $topic.slug narrow=$narrow", ({ topic, narrow }) => {
    const a = auditTopic(topic, narrow, { place, placeTiers });
    expect([topic.slug, a.threw, a.routes, a.crossings, a.strikes, a.sharedHeads, a.nearHeads]).toEqual([topic.slug, null, topic.edges.length, [], [], [], []]);
  });

  it("draws every arrow once on a board: the engine reads the log on both, the files on the read board only", () => {
    const key = (e: { from: string; to: string }) => `${e.from}>${e.to}`;
    expect(arch[SLUG].edges.map(key)).not.toContain("files>engine");
    expect(arch[SLUG].edges).toHaveLength(13);
    expect(readBoard.edges.map(key).sort()).toEqual(["files>engine", "log>engine"]);
    expect(readBoard.nodes.map((n) => n.id).sort()).toEqual(["engine", "files", "log"]);
  });

  it("draws each writer of the sheet's board table", () => {
    const topic = { ...arch[SLUG], edges: [...arch[SLUG].edges, ...readBoard.edges.filter((e) => e.from === "files")] };
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(into("stream")).toEqual(["api"]);
    expect(into("ingest")).toEqual(["stream"]);
    expect(into("files")).toEqual(["ingest", "maintain"]);
    expect(into("log")).toEqual(["ingest", "maintain"]);
    expect(into("engine")).toEqual(["files", "log"]);
    expect(into("dash")).toEqual(["engine"]);
    expect(into("web")).toEqual(["dash"]);
    expect(into("maintain")).toEqual(["files", "log"]);
    expect(into("health")).toEqual(["maintain"]);
    expect(into("alerts")).toEqual(["health"]);
  });
});
