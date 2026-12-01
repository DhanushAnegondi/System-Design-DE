// Q1 page parts: what the reader sees, against values worked out by hand from content/claims/q1.md.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { placeTiers } from "@/components/preview/layout";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/back-of-envelope-sizing";
import { CatchUp, Freshness, Keeping, Lake, Memory, PracticeAnswer, Slices, TenTimes, Traffic } from "@/components/stages/back-of-envelope-sizing/data";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "back-of-envelope-sizing";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

// The path is a variable: Vite rewrites a literal `new URL(..., import.meta.url)` into an asset address.
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/concepts/${SLUG}.mdx`);
const plain = (text: string) => text.replace(/<Cite [^>]*\/>/g, "").replace(/`/g, "").replace(/\*\*/g, "");

function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}

const shown = () => document.body.textContent!;

describe("back-of-envelope sizing", () => {
  it("is registered as a concept page and cites only cards it lists", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect(entry.kind).toBe("concept");
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    expect(used.length).toBeGreaterThan(15);
    for (const id of used) expect(entry.cards, id).toContain(id);
  });

  // 2,000,000 x 100 = 200,000,000; / 86,400 = 2,314.8; x 5 = 11,574.1; x 500 B = 5.79 MB;
  // 100 GB x 7 = 700 GB; x 3 = 2.1 TB; / 0.6 = 3.5 TB.
  it("multiplies one line a step, and again at ten times", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="q1" trace={trace}>
        <StepControls playerId="q1" />
        {stage}
      </PlayerProvider>,
    );
    const results = () => [...container.querySelectorAll("[data-result]")].map((r) => r.textContent);
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));

    expect(trace.steps).toHaveLength(5);
    expect(results()).toEqual(["?", "?", "?", "?", "?"]);
    next();
    expect(results()).toEqual(["200,000,000 events", "?", "?", "?", "?"]);
    for (let i = 0; i < 4; i++) next();
    expect(results()).toEqual([
      "200,000,000 events",
      "about 2,315 a second",
      "about 11,574 a second",
      "about 5.8 MB a second at peak; 100 GB a day",
      "700 GB kept; 2.1 TB with copies; 3.5 TB of disk",
    ]);
    fireEvent.click(screen.getByRole("radio", { name: "10 times" }));
    expect(results()).toEqual([
      "2,000,000,000 events",
      "about 23,148 a second",
      "about 115,741 a second",
      "about 58 MB a second at peak; 1 TB a day",
      "7 TB kept; 21 TB with copies; 35 TB of disk",
    ]);
    expect(container.textContent).toContain("20,000,000 riders x 100 events");
    expect(container.textContent).toContain("Estimated");
  });

  it("states the assumptions", () => {
    render(
      <>
        <Traffic />
        <Keeping />
      </>,
    );
    expect(rows("Traffic we assume").map((r) => r[1])).toEqual(["2,000,000 a day", "100 events a day", "500 bytes", "5 times the average"]);
    expect(rows("Storage and processing we assume").map((r) => r[1])).toEqual(["7 days", "3", "60% full", "5 to 1", "1,000 events a second"]);
  });

  // Writes: 11,574 / 1,000 = 11.6, so 12; 5.8 / 1 = 6. Reads: 5.8 / 2 = 2.9, so 3; 11,574 / 2,000 = 5.8, so 6.
  // Two readers: 23,148 / 2,000 = 11.6, so 12. 11,574 / 700 = 16.5, so 17; 11,574 / 12,000 = 96%.
  it("counts each Kinesis limit and names the product", () => {
    render(<Slices />);
    const table = "Shards needed, one limit at a time: provisioned Amazon Kinesis Data Streams";
    expect(rows(table).map((r) => r.at(-1))).toEqual(["12", "6", "3", "6"]);
    for (const said of ["12,000", "96%", "17", "70%", "keys spread evenly", "23,148", "almost no room to catch up"]) expect(shown(), said).toContain(said);
  });

  // 11,574 x 3,600 = 41.7 million; spare 426 gives 27 h; spare 12,426 gives 56 min.
  it("catches up on Apache Kafka, apart from the Kinesis count", () => {
    render(<CatchUp />);
    expect(rows("Clearing the backlog: Apache Kafka consumer group")).toEqual([
      ["12", "about 426 events a second", "about 27 hours"],
      ["24", "about 12,426 events a second", "about 56 minutes"],
    ]);
    expect(shown()).toContain("41.7 million");
    const text = plain(page());
    for (const said of ["at least 24 partitions", "does not mean 24 Kafka consumers can work on the 12-shard Kinesis stream"]) expect(text, said).toContain(said);
  });

  // 5.79 x 30 = 174; 2 x 5.79 = 11.6; 100 / 5 = 20 GB; x 365 = 7.3 TB; 20e9 / 536,870,912 = 37.3, so 38;
  // 20 GB / 1,440 = 13.9 MB; 20e9 / 134,217,728 = 149.
  it("sizes memory, network, the lake and its files", () => {
    render(
      <>
        <Memory />
        <Lake />
        <Freshness />
      </>,
    );
    for (const said of ["174 MB", "11.6 MB", "20 GB a day", "7.3 TB a year"]) expect(shown(), said).toContain(said);
    expect(rows("Fresh data or fewer files").map((r) => [r[1], r[2]])).toEqual([
      ["at least 1,440", "at most 13.9 MB"],
      ["about 38", "near 512 MiB"],
    ]);
    const text = plain(page());
    for (const said of ["536,870,912 bytes (512 MiB)", "134,217,728 bytes (128 MiB)", "about 150", "not a task count", "physical plan"]) expect(text, said).toContain(said);
  });

  it("shows ten times, five rows at most in every table", () => {
    render(<TenTimes />);
    expect(rows("Today and at 10 times").map((r) => [r[1], r[2]])).toEqual([
      ["about 11,574", "about 115,741"],
      ["about 5.8 MB", "about 58 MB"],
      ["12, or 17 at 70%", "116, or 166 at 70%"],
      ["3.5 TB", "35 TB"],
      ["7.3 TB", "73 TB"],
    ]);
  });

  it("keeps the repairs and the conditions in the text", () => {
    const text = plain(page());
    for (const said of [
      "we count the 2,000 records as shared too",
      "provisioned Amazon Kinesis Data Streams shard",
      "five GetRecords calls a second",
      "send rejected records again",
      "event id",
      "WriteProvisionedThroughputExceeded",
      "not on by default",
      "move partitions onto them",
      "every consumer has read past",
      "counts each event id once",
      "set once when the event is made and kept on every resend",
      "stores a bike's first event",
      "Do not count on only one loader ever running",
      "20 events a second",
    ]) {
      expect(text, said).toContain(said);
    }
    // Neither the page nor the board may promise an undefined "newer" or a single loader that nothing enforces.
    expect(text + JSON.stringify(arch[SLUG])).not.toMatch(/newer than the one stored|loader runs at a time/);
    // 2,315 / 1,000 = 2.3, so 3 shards if sized on the average.
    expect(text).toContain("3 shards");
    expect(page()).not.toContain("```");
    expect(page()).not.toMatch(/\]\(/);
    expect(page().match(/<Reveal question="\d\./g)!).toHaveLength(5);
  });

  it("makes every practice question stand alone", () => {
    const practice = page().split('data-section="practice"')[1];
    expect(practice).not.toMatch(/\babove\b|walkthrough|simulat|the page's|as you saw/i);
    for (const said of ["86,400,000", "2,000 bytes", "3 times the average", "3 days", "60%", "5.8 MB", "500 bytes", "12 shards", "2,000 records", "5,000 events", "4,000", "20 minutes", "28.8 GB", "4 writers"]) {
      expect(practice, said).toContain(said);
    }
  });

  // 1: 1,000 and 3,000 a second; 3 by records, 6 by bytes. 2: 172.8 x 3 x 3 / 0.6 = 2,592 GB.
  // 3: 5.8 MB / 500 B = 11,600; x 3 = 34,800 > 12 x 2,000; / 2,000 = 17.4. 4: 4,800,000 / 1,000 = 80 min.
  // 5: 288 x 4 = 1,152; 28.8 GB / 1,152 = 25 MB.
  it.each([
    [1, ["1,000", "3,000", "3 shards", "6 shards", "bytes"]],
    [2, ["172.8 GB", "518.4 GB", "1,555.2 GB", "2,592 GB", "2.6 TB"]],
    [3, ["No", "11,600", "17.4 MB", "24 MB", "34,800", "24,000", "18 shards"]],
    [4, ["4,800,000", "1,000", "80 minutes"]],
    [5, ["288", "1,152", "25 MB"]],
  ] as const)("works practice answer %i", (only, said) => {
    render(<PracticeAnswer only={only} />);
    for (const value of said) expect(shown(), value).toContain(value);
  });

  it("shows the two ideas and the production board", () => {
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["The chain", "Largest count wins", "In production"]);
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
    expect(into("api")).toEqual(["app"]);
    expect(into("topic")).toEqual(["api"]);
    expect(into("live")).toEqual(["topic"]);
    expect(into("serving")).toEqual(["live"]);
    expect(into("riderapi")).toEqual(["serving"]);
    expect(into("screen")).toEqual(["riderapi"]);
    expect(into("loader")).toEqual(["topic"]);
    expect(into("lake")).toEqual(["loader"]);
    expect(into("report")).toEqual(["lake"]);
    expect(into("alert")).toEqual(["topic"]);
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
