// C6 page parts: what the reader sees, against values worked out by hand from content/claims/c6.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/windows-and-stream-joins";
import { Failures, FollowUps, JoinTable, Sizes, WindowShapes } from "@/components/stages/windows-and-stream-joins/data";
import { counts, cumulative, held, matches, sharedStarts, type Ride } from "@/components/stages/windows-and-stream-joins/rules";
import { place, placeTiers } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { nightlyCheck } from "@/content/arch/windows-and-stream-joins";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";
import { auditTopic } from "../../scripts/board-audit";

const SLUG = "windows-and-stream-joins";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const mdx = () => readFileSync(join(process.cwd(), `src/content/concepts/${SLUG}.mdx`), "utf-8");
/** Minutes after midnight. */
const at = (h: number, m: number) => h * 60 + m;
const ENDS = [at(8, 4), at(8, 9), at(8, 12), at(8, 15)];

describe("windows and stream joins", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("counts the four ride ends in each window shape", () => {
    expect(counts(ENDS, 10, 10)).toEqual([[at(8, 0), 2], [at(8, 10), 2]]);
    expect(counts(ENDS, 10, 5)).toEqual([[at(7, 55), 1], [at(8, 0), 2], [at(8, 5), 2], [at(8, 10), 2], [at(8, 15), 1]]);
    expect(cumulative(ENDS, at(8, 0), 5, 20)).toEqual([[at(8, 5), 1], [at(8, 10), 2], [at(8, 15), 3], [at(8, 20), 4]]);
  });

  it("finds the windows each practice pair shares, not only how many", () => {
    expect(sharedStarts(at(10, 8), at(10, 9), 10, 10)).toEqual([at(10, 0)]);
    expect(sharedStarts(at(10, 19), at(10, 22), 10, 10)).toEqual([]);
    expect(sharedStarts(at(10, 21), at(10, 33), 10, 10)).toEqual([]);
    expect(sharedStarts(at(10, 8), at(10, 9), 10, 5)).toEqual([at(10, 0), at(10, 5)]);
    expect(sharedStarts(at(10, 19), at(10, 22), 10, 5)).toEqual([at(10, 15)]);
    expect(sharedStarts(at(10, 21), at(10, 33), 10, 5)).toEqual([]);
  });

  it("keeps both ends of the interval rule", () => {
    const paid = (minute: number) => matches("interval", { id: "x", ended: at(8, 9), paid: at(8, minute) } as unknown as Ride);
    expect([paid(8), paid(9), paid(19), paid(20)]).toEqual([false, true, true, false]);
  });

  it("computes the rows held", () => {
    expect(held(100, 720)).toBe(72_000);
    expect(held(100, 120)).toBe(12_000);
    expect(held(100, 4320)).toBe(432_000);
    expect(held(100, 86_400)).toBe(8_640_000);
    expect(held(50, 660)).toBe(33_000);
  });

  it("walks the same four rides through three joins", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="c6" trace={trace}>
        <StepControls playerId="c6" />
        {stage}
      </PlayerProvider>,
    );
    const now = () => [...container.querySelectorAll("[data-ride]")].map((r) => r.getAttribute("data-ride")).join(" ");
    const matched = () => container.querySelector("[data-matched]")!.textContent;
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    const seen = [[matched(), now()]];
    for (let i = 0; i < 4; i++) {
      next();
      seen.push([matched(), now()]);
    }
    expect(seen).toEqual([
      ["no join chosen yet", "r1:waiting r2:waiting r3:waiting r4:waiting"],
      ["Matched: 1 of 4", "r1:match r2:no r3:no r4:no"],
      ["Matched: 2 of 4", "r1:match r2:match r3:no r4:no"],
      ["Matched: 3 of 4", "r1:match r2:match r3:match r4:no"],
      ["Matched: 3 of 4", "r1:match r2:match r3:match r4:no"],
    ]);
  });

  it("tables the four rides under the three joins", () => {
    render(<JoinTable />);
    const table = screen.getByRole("table", { name: "Four rides under three joins" });
    expect([...table.querySelectorAll("tbody tr")].map((tr) => [...tr.children].map((c) => c.textContent))).toEqual([
      ["r108:04, paid 08:07", "match", "match", "match"],
      ["r208:09, paid 08:11", "missed", "match", "match"],
      ["r308:12, paid 08:25", "missed", "no", "match"],
      ["r408:15, no payment", "no", "no", "no"],
      ["Matched", "1", "2", "3"],
    ]);
  });

  it("draws the window shapes with their counts", () => {
    render(<WindowShapes />);
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe(
      "Tumbling: 08:00 holds 2, 08:10 holds 2. Sliding: 07:55 holds 1, 08:00 holds 2, 08:05 holds 2, 08:10 holds 2, 08:15 holds 1.",
    );
  });

  it("states its assumptions beside the estimate", () => {
    render(<Sizes />);
    for (const value of ["Estimated, assuming", "72,000 rows", "14.4 MB", "12,000 rows", "2.4 MB", "432,000 rows", "86.4 MB", "8,640,000 rows", "about 1.7 GB"]) expect(body()).toContain(value);
  });

  it("names five failures and five follow-ups with a weak answer each", () => {
    const { container } = render(<Failures />);
    expect(container.querySelectorAll("[data-reveal]")).toHaveLength(5);
    expect(body().match(/You notice:/g)).toHaveLength(5);
    expect(body().match(/Repair:/g)).toHaveLength(5);
    cleanup();
    render(<FollowUps />);
    expect(body().match(/Strong:/g)).toHaveLength(5);
    expect(body().match(/Weak:/g)).toHaveLength(5);
  });

  it("prints the practice answers worked by hand", () => {
    const text = mdx();
    expect(text).toContain("60 windows");
    for (const answer of ["x only.", "x and y match.", "3 rows in all", "50 x (600 + 60) = 33,000", "Do not count on it."]) expect(text).toContain(answer);
    expect(text).toContain("](/concepts/flink-state-checkpoints/)");
  });

  it("draws the two streams and the application parts", () => {
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Two streams", "The nightly check", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const part of ["Ride and payment APIs", "Event topics", "Join job", "Raw event writer", "Raw tables", "Result tables", "Nightly job", "Billing API", "Finance web app", "Alerting"]) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${part},`) }).length, part).toBeGreaterThan(0);
    }
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "The nightly check" })));
    for (const part of ["Ride and payment APIs", "Raw tables", "Nightly job", "Result tables"]) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${part},`) }).length, part).toBeGreaterThan(0);
    }
  });

  // The services' list reaches the nightly job on its own board: with it the production board crosses two wires at one width or the other.
  it.each([arch[SLUG], nightlyCheck].flatMap((topic) => [false, true].map((narrow) => ({ topic, narrow }))))("draws no crossing, strike, shared head or near head, $topic.slug narrow=$narrow", ({ topic, narrow }) => {
    const a = auditTopic(topic, narrow, { place, placeTiers });
    expect([topic.slug, a.threw, a.routes, a.crossings, a.strikes, a.sharedHeads, a.nearHeads]).toEqual([topic.slug, null, topic.edges.length, [], [], [], []]);
  });

  it("draws every production arrow once on a board: the sent list on the nightly check, the rest on the production board", () => {
    const key = (e: { from: string; to: string }) => `${e.from}>${e.to}`;
    expect(arch[SLUG].edges.map(key)).not.toContain("apps>nightly");
    expect(nightlyCheck.edges.map(key).sort()).toEqual(["apps>nightly", "nightly>results", "raw>nightly"]);
    expect(nightlyCheck.edges.find((e) => key(e) === "apps>nightly")?.label).toBe("list");
    expect(arch[SLUG].edges).toHaveLength(11);
  });

  it("backs each node sentence with the card that states it, and points the production tab to the nightly list", () => {
    const node = (id: string) => arch[SLUG].nodes.find((n) => n.id === id)!;
    expect(node("nightly").cards).toEqual(["postgres--pg16-repeatable-read-one-snapshot"]);
    expect(node("nightly").job).toContain("one Repeatable Read transaction");
    expect(node("results").job).toContain("only after a grant");
    render(<>{parts().boards}</>);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    expect(document.body.textContent).toContain("The services' lists reach the nightly job on the nightly check tab.");
  });

  it("puts the real writer on every production arrow into a store", () => {
    // Both boards draw nightly>results and raw>nightly: count each arrow once.
    const edges = [...arch[SLUG].edges, ...nightlyCheck.edges].filter((e, i, all) => all.findIndex((o) => o.from === e.from && o.to === e.to) === i);
    const stores = ["topics", "raw", "results"];
    expect(edges.filter((e) => stores.includes(e.from) && stores.includes(e.to))).toEqual([]);
    const into = (id: string) => edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(into("topics")).toEqual(["apps"]);
    expect(into("results")).toEqual(["join", "nightly"]);
    expect(into("raw")).toEqual(["rawwriter"]);
    // The nightly job needs the raw tables and the services' list of what they sent.
    expect(into("nightly")).toEqual(["apps", "raw"]);
  });
});
