// B7 page parts: what the reader sees, against values worked out by hand from content/claims/b7.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/spark-batch-shuffle";
import { Failures, FinePrint, FollowUps, ReadTime, Sizes } from "@/components/stages/spark-batch-shuffle/data";
import { hotStation, partialRows, readStage, readTasks } from "@/components/stages/spark-batch-shuffle/rules";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "spark-batch-shuffle";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const mdx = (slug = SLUG) => readFileSync(join(process.cwd(), `src/content/concepts/${slug}.mdx`), "utf-8");
const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));

describe("spark batch and shuffle", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("computes the sheet's hand checks", () => {
    expect(readTasks(40)).toBe(320);
    expect(readTasks(400)).toBe(3200);
    expect(readTasks(8)).toBe(64);
    expect(partialRows(300, 320)).toBe(96_000);
    expect(partialRows(300, 3200)).toBe(960_000);
    expect(partialRows(500, 100)).toBe(50_000);
    expect(hotStation(40, 0.3, 200)).toEqual({ hotGb: 12, otherMb: 143.36 });
    expect(readStage(320, 40, 30)).toEqual({ rounds: 8, minutes: 4 });
  });

  it("steps one job, and shows one huge final task only when each ride is numbered", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="b7" trace={trace}>
        <StepControls playerId="b7" />
        {stage}
      </PlayerProvider>,
    );
    const read = (what: string) => container.querySelector(`[data-${what}]`)!.textContent;
    const now = () => [read("job"), read("read"), read("shuffle"), read("hot"), read("other"), read("result")];
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    const pick = (name: string) => act(() => void fireEvent.click(screen.getByRole("radio", { name })));
    const idle = ["not started", "waiting", "nothing moved", "waiting", "waiting", "nothing written"];
    expect(now()).toEqual(idle);
    next();
    expect(now()).toEqual(idle);
    next();
    expect(now()).toEqual(["started by the write", ...idle.slice(1)]);
    next();
    expect(read("read")).toBe("about 320 tasks");
    expect(read("shuffle")).toBe("nothing moved");
    next();
    expect(read("shuffle")).toBe("at most 96,000 partial rows, if each read task sends one per station");
    next();
    const labels = () => [...container.querySelectorAll("dt")].map((d) => d.textContent);
    const bars = () => [...container.querySelectorAll<HTMLElement>("[data-bar]")].map((b) => b.style.width);
    expect(labels()).toEqual(["Busiest station", "Each other station"]);
    expect([read("hot"), read("other")]).toEqual(["at most 320 partial rows", "at most 320 partial rows each"]);
    // Row counts per station are not task sizes, so no bar compares them.
    expect(bars()).toEqual(["0%", "0%"]);
    pick("Number each ride");
    expect(read("shuffle")).toBe("every kept ride goes to its station's task");
    expect(labels()).toEqual(["Busy station's task", "Rest, per task"]);
    expect([read("hot"), read("other")]).toEqual(["12 GB or more", "about 140 MB on average"]);
    // 143.36 MB against 12 x 1024 MB is 1.17%.
    expect(bars()[0]).toBe("100%");
    expect(parseFloat(bars()[1])).toBeCloseTo(1.17, 2);
    expect(read("result")).toBe("nothing written");
    next();
    expect(read("result")).toBe("199 tasks done, 1 still running: the write waits");
    pick("Total per station");
    expect(read("result")).toBe("300 station totals written");
    expect(body()).toMatch(/simulated/);
    expect(body()).toContain("Estimated");
  });

  it("shows two sizes in five rows at most and the read time from its assumptions", () => {
    render(<><Sizes /><ReadTime /></>);
    expect(document.querySelectorAll("tbody tr").length).toBeGreaterThan(0);
    expect(document.querySelectorAll("tbody tr").length).toBeLessThanOrEqual(5);
    const row = (name: RegExp) => [...document.querySelectorAll("tbody tr")].find((r) => name.test(r.textContent!))!;
    const cells = (name: RegExp) => [...row(name).querySelectorAll("td")].slice(1).map((c) => c.textContent);
    expect(cells(/Read tasks/)).toEqual(["320", "3,200"]);
    expect(cells(/Both stages/)).toEqual(["520", "3,400"]);
    expect(cells(/Mean shuffle partition/)).toEqual(["about 205 MB", "about 2 GB"]);
    expect(cells(/Partial rows/)).toEqual(["96,000", "960,000"]);
    for (const words of ["Estimated, assuming", "320 / 40 = 8 rounds", "about 4 minutes", "at most one partial row per station per read partition"]) {
      expect(body(), words).toContain(words);
    }
  });

  it("gives four failures with notice and repair, four follow-ups and the three fine points", () => {
    render(<Failures />);
    expect(asked().map((f) => f.question)).toEqual(["One task is far bigger than the rest", "The same input is read twice", "An email goes out twice", "A shuffle spills to disk"]);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(4);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
    cleanup();
    render(<FinePrint />);
    for (const words of ["spark.speculation", "accumulators", "same station, hour", "only if"]) expect(body(), words).toContain(words);
  });

  it("states the settings with their conditions, prints no code and stays within seven headings", () => {
    const text = mdx();
    for (const words of [
      "`spark.sql.files.maxPartitionBytes`",
      "128 MB",
      "`spark.sql.shuffle.partitions`",
      "`spark.task.maxFailures`",
      "`spark.stage.maxConsecutiveAttempts`",
      "`spark.speculation`",
      "large, splittable files",
      "at most one partial row per station per read partition",
      "sort-merge joins",
      "Iceberg",
      "`INSERT OVERWRITE`",
      "no input rows",
      "confirmed stopped",
      "look at the table first",
      "A lost piece",
      "memory by default",
      "can also happen twice",
      "RDD guide",
      "Jobs tab",
      "inside a transformation",
      "`PARTITION` clause",
      "every partition is replaced",
      "never changed",
      "scheduled, manual and retry",
      "can overwrite the newer",
      "none of them completed",
      "30% of the shuffled bytes",
      "also numbered each station",
    ]) expect(text, words).toContain(words);
    expect(text).not.toMatch(/```|scripts\/|\.py\b|as you saw|the run above|\breal\b|\bquiet(ly)?\b/i);
    expect(text.match(/^## /gm)!.length).toBeGreaterThan(0);
    expect(text.match(/^## /gm)!.length).toBeLessThanOrEqual(7);
  });

  it("gives six self-contained practice questions, each with its worked answer", () => {
    const practice = mdx().split('data-section="practice"')[1];
    expect(practice.match(/<Reveal question=/g)).toHaveLength(6);
    for (const words of ["20 minutes", "8 x 1024 / 128 = 64", "exactly one exchange", "may run twice", "four failures in a row", "500 x 100 = 50,000", "Emails can go out twice", "alone do not use up"]) {
      expect(practice, words).toContain(words);
    }
  });

  it("draws one job in two stages and a production board of ten parts with each writer", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["Stage 1", "about 320 tasks", "Stage 2", "about 200 tasks", "shuffle", "before adaptive execution", "one exchange"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    expect(nodes).toHaveLength(10);
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    expect(nodes.find((n) => n.name === "Spark job")?.icon).toBe("spark");
    expect(edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(
      ["api>db", "db>extract", "extract>raw", "raw>spark", "scheduler>extract", "raw>scheduler", "repapi>ops", "scheduler>spark", "spark>alert", "spark>report", "report>repapi"].sort(),
    );
    for (const node of nodes) expect(node.job.length, node.name).toBeLessThanOrEqual(170);
  });

  it("is linked from the joins page, and links back", () => {
    expect(mdx("spark-joins-and-aqe")).toContain("](/concepts/spark-batch-shuffle/)");
    expect(mdx()).toContain("](/concepts/spark-joins-and-aqe/)");
  });
});
