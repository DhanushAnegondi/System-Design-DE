// G11 page parts against values worked out by hand from content/claims/g11.md. Nothing is run: every time, rate and size is
// arithmetic from assumed inputs, the stage is a simulation of the sheet's budget, and the tables are its tables.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import parts from "@/components/stages/payment-fraud-signals";
import * as data from "@/components/stages/payment-fraud-signals/data";
import {
  checkpointSeconds, exposure, freshness, DEFAULT_HOPS, OUR_HOPS, limitsTotal, outlastsAt, rebuild, restart, retryWorst, reserve, scoreOf, stateBytes, windowUpdates,
} from "@/components/stages/payment-fraud-signals/rules";
import { BOXES, CAPTIONS, FRAMES, trace } from "@/components/stages/payment-fraud-signals/scenes";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { placeTiers } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "payment-fraud-signals";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/questions/${SLUG}.mdx`);
const plain = () => page().replace(/<Cite [^>]*\/>/g, "").replace(/[`*]/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
const cells = (name: RegExp) =>
  [...screen.getByRole("table", { name }).querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));

describe("payment fraud signals", () => {
  it("is registered as a 25 minute docs question that cites only listed cards, in the body and in deep dive", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect([entry.kind, entry.evidence]).toEqual(["question", "docs"]);
    expect(entry.kind === "question" && entry.minutes).toBe(25);
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    for (const id of used) expect(entry.cards, id).toContain(id);
    const onBoard = arch[SLUG].nodes.flatMap((n) => n.cards ?? []);
    for (const id of entry.cards) expect([...used, ...onBoard, ...DEEP_DIVE[SLUG].map(([card]) => card)], id).toContain(id);
    expect(DEEP_DIVE[SLUG].length).toBeGreaterThan(3);
    expect(DEEP_DIVE[SLUG].length).toBeLessThanOrEqual(10);
    for (const [id] of DEEP_DIVE[SLUG]) expect(entry.cards, id).toContain(id);
  });

  // 10 + 15 + 100 + 20 + 60 + 10 = 215; 500 - 215 = 285; 10 + 15 + 100 + 5 + 60 + 10 = 200; 4 x 100 + (50 + 100 + 200) = 750.
  // 50 + 5 + 20 + 20 + 10 + 50 + 20 = 175; 50 + 5 + 20 + 200 + 10 + 5,000 + 20 = 5,305.
  it("works out the budget, the retries and the freshness gap", () => {
    expect(limitsTotal(20)).toBe(215);
    expect(reserve(500, limitsTotal(20))).toBe(285);
    expect(limitsTotal(5)).toBe(200);
    expect(retryWorst(100, [50, 100, 200])).toBe(750);
    expect(freshness(OUR_HOPS)).toBe(175);
    expect(freshness(DEFAULT_HOPS)).toBe(5_305);
    // Practice 1: a 400 ms budget leaves 400 - 215 = 185.
    expect(reserve(400, 215)).toBe(185);
  });

  // 10 + 12 + 24 = 46 windows; 500 x 46 = 23,000; 500 x 3 = 1,500. Cards 3,000,000 x 100 = 300,000,000; 8,640,000 x 25 / 24 = 9,000,000;
  // 27,000,000 x 16 = 432,000,000; 9,000,000 x 24 = 216,000,000; shops 50,000 x (100 + 60 x 12) = 41,000,000; total 989,000,000.
  it("works out the windows and the state", () => {
    expect(windowUpdates(500, [10, 12, 24])).toBe(23_000);
    expect(500 * 3).toBe(1_500);
    expect(stateBytes({ cards: 3_000_000, cardKey: 100, perDay: 8_640_000, hours: 25, sets: 3, bucket: 16, idBytes: 24, shops: 50_000, shopKey: 100, shopBuckets: 60, shopBucket: 12 })).toEqual({
      cards: 300_000_000, buckets: 432_000_000, ids: 216_000_000, shops: 41_000_000, total: 989_000_000,
    });
    // 989 / 100 = 9.89 s; 30 x 100 = 3,000 MB, 3,000 / 989 = 3.0 times; 9,890 / 100 = 98.9 s.
    expect(checkpointSeconds(989, 100)).toBeCloseTo(9.89, 5);
    expect(outlastsAt(30, 100, 989)).toBeCloseTo(3.03, 2);
    expect(checkpointSeconds(9_890, 100)).toBeCloseTo(98.9, 5);
    // Practice 2: 1,000,000 x (200 + 192) + 10,000 x 580 = 397,800,000; 397.8 / 50 = 8.0 s; 3,000 / 397.8 = 7.5 times.
    expect(1_000_000 * (200 + 12 * 16) + 10_000 * (100 + 40 * 12)).toBe(397_800_000);
    expect(checkpointSeconds(397.8, 50)).toBeCloseTo(7.956, 3);
    expect(outlastsAt(60, 50, 397.8)).toBeCloseTo(7.54, 2);
  });

  // 10 + 30 + 9.9 = 49.9; 30 + 9.9 = 39.9; 89.8 behind; every probe within 15 s needs the job within 15 - 5.175 = 9.825 s;
  // (89.8 - 9.825) x 500 = 39,988 at 4,500 = 8.9 s; the API reads 1 s later: fresh at 59.8; probe passes 15 s at 9.8; degraded 50.
  // 500 x 50 = 25,000; 0.6 x 25,000 = 15,000; x 20.00 = 300,000.00; 10,000 held.
  it("works out the restart, the exposure and the rebuild", () => {
    const r = restart({ notice: 10, start: 30, load: 9.9, interval: 30, checkpoint: 9.9, fresh: 15, rate: 500, catchUp: 5_000, probeEvery: 5, path: 0.175, read: 1, share: 0.6, cap: 20 });
    expect([r.done, r.replayBack, r.behind, r.within, r.events, r.catchSeconds]).toEqual([49.9, 39.9, 89.8, expect.closeTo(9.825, 3), 39_988, expect.closeTo(8.89, 2)]);
    expect([Math.round(r.freshAt * 10) / 10, Math.round(r.staleAt * 10) / 10, Math.round(r.degraded * 10) / 10]).toEqual([59.8, 9.8, 50]);
    expect([r.payments, r.approved, r.held, r.money]).toEqual([25_000, 15_000, 10_000, 300_000]);
    // A 1 minute outage at the peak: 30,000 payments, 18,000 approved, at most 360,000.00, 12,000 held.
    expect(exposure(500, 60, 0.6, 20)).toEqual({ payments: 30_000, approved: 18_000, held: 12_000, money: 360_000 });
    // Practice 4: 800 a second for 3 minutes at 70 percent under 15.00.
    expect(exposure(800, 180, 0.7, 15)).toEqual({ payments: 144_000, approved: 100_800, held: 43_200, money: 1_512_000 });
    // Practice 3: restart 5 + 20 + 2 = 27; behind 22 + 27 = 49; within 10 - 5.2 = 4.8; (49 - 4.8) x 1,000 = 44,200 at 5,000 = 8.84 s; fresh 35.8; probe at 4.8; degraded 31.
    const p = restart({ notice: 5, start: 20, load: 2, interval: 20, checkpoint: 2, fresh: 10, rate: 1_000, catchUp: 6_000, probeEvery: 5, path: 0.2, read: 0, share: 1, cap: 0 });
    expect([p.done, p.behind, p.events, p.catchSeconds]).toEqual([27, 49, 44_200, 8.84]);
    expect([Math.round(p.freshAt * 10) / 10, Math.round(p.staleAt * 10) / 10, Math.round(p.degraded)]).toEqual([35.8, 4.8, 31]);
    // 9,000,000 / 4,500 = 2,000 s; 500 x 2,000 = 1,000,000; at the average 9,000,000 / 4,900 = 1,837 s and 183,700.
    expect(rebuild(9_000_000, 5_000, 500)).toEqual({ seconds: 2_000, payments: 1_000_000 });
    expect(Math.round(rebuild(9_000_000, 5_000, 100).seconds)).toBe(1_837);
    expect(Math.round(rebuild(9_000_000, 5_000, 100).seconds) * 100).toBe(183_700);
  });

  // p7001: 4 + 1 = 5 payments (40); 22 / (30 + 1) = 71 percent (30); 49.00 (0): 70, review.
  it("scores p7001 as 70 and sends it to review", () => {
    expect(scoreOf({ cardCount: 4 + 1, declined: 22, payments: 30, amount: 49 })).toEqual({ points: 70, share: 71, decision: "review" });
    expect(scoreOf({ cardCount: 1, declined: 0, payments: 3, amount: 600 }).decision).toBe("approve");
    expect(scoreOf({ cardCount: 6, declined: 20, payments: 30, amount: 600 }).decision).toBe("decline");
  });

  it("gives the budget, freshness and size tables the values of the sheet", () => {
    render(
      <>
        <data.Size />
        <data.Budget />
        <data.Freshness />
      </>,
    );
    expect(cells(/Estimated, assuming 3,000,000 cards/)).toEqual([
      ["Card keys", "3,000,000 at 100 B", "300,000,000 B"],
      ["Card buckets", "27,000,000 at 16 B", "432,000,000 B"],
      ["Payment ids of 25 hours", "9,000,000 at 24 B", "216,000,000 B"],
      ["Shop keys with 60 buckets", "50,000 at 820 B", "41,000,000 B"],
      ["Total", "", "989,000,000 B"],
    ]);
    expect(cells(/the six steps/).map((r) => [r[0], r[1], r[2]])).toEqual([
      ["Receive, then look up the shop's key", "25 ms", "25 ms"],
      ["Read the card item and the shop item", "100 ms", "100 ms"],
      ["Apply the rules", "20 ms", "5 ms"],
      ["Save payment, decision and outbox row", "60 ms", "60 ms"],
      ["Send the reply", "10 ms", "10 ms"],
    ]);
    expect(cells(/from commit to a readable feature/).map((r) => [r[1], r[2]])).toEqual([["55 ms", "55 ms"], ["20 ms", "20 ms"], ["20 ms", "200 ms"], ["10 ms", "10 ms"], ["70 ms", "5,020 ms"]]);
  });

  it("gives the choices, tables, restart and scale at most five rows and four columns of short cells", () => {
    render(
      <>
        <data.Choices />
        <data.Fallbacks />
        <data.Stores />
        <data.Tables />
        <data.Rules />
        <data.Restart />
        <data.Scale />
      </>,
    );
    const all = [/Where the score is worked out/, /What to do when features are missing/, /Which store serves the read/, /What each table holds/, /rules of our score/, /worst restart at the peak/, /10 and 100 times/].map(cells);
    for (const table of all) {
      expect(table.length).toBeLessThanOrEqual(5);
      for (const row of table) {
        expect(row.length).toBeLessThanOrEqual(4);
        for (const cell of row) expect(cell.length, cell).toBeLessThanOrEqual(110);
      }
    }
    expect(all[0].map((r) => r[0])).toEqual(["Score in the API from stored features", "Score inside the stream job", "Count in the API with no job"]);
    expect(all[1].map((r) => r[0])).toEqual(["Approve up to 20.00, review the rest", "Approve everything", "Decline everything"]);
    expect(all[6]).toEqual([
      ["Cards", "3,000,000", "30,000,000", "300,000,000"],
      ["State", "989 MB", "9.89 GB", "98.9 GB"],
      ["Full checkpoint, interval 30 s", "9.89 s", "98.9 s", "989 s"],
      ["Write units a second at the peak", "1,000", "10,000", "100,000"],
      ["State reload after a restart", "9.9 s", "98.9 s", "989 s, 16.5 minutes"],
    ]);
  });

  it("gives each of the nine failures a way to notice and repair it", () => {
    const { container } = render(<data.Faults />);
    const rows = [...container.querySelectorAll("details")].map((d) => [d.querySelector("summary")!.textContent, ...[...d.querySelectorAll("p")].map((p) => p.textContent!)]);
    expect(rows).toHaveLength(9);
    for (const [what, notice, repair] of rows) {
      expect(what).toBeTruthy();
      expect(notice).toMatch(/^You notice: \S/);
      expect(repair).toMatch(/^Repair: \S/);
    }
    expect(rows[0][2]).toContain("second look");
    expect(rows[2][1]).toContain("5.3 to 11.3 s");
  });

  // One payment through seven steps; the changed boxes carry the accent border, the clock follows the limits, and the variant changes the read.
  it("walks seven steps with the changed boxes in the accent border, in either variant", () => {
    const { container } = render(<>{parts().top}</>);
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Interactive" })));
    const value = (id: string) => container.querySelector(`[data-value="${id}"]`)!.textContent;
    const lit = () => BOXES.map((b) => b.id).filter((id) => container.querySelector(`[data-box="${id}"]`)!.className.includes("border-accent"));
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    expect(BOXES.map((b) => b.id).map(value)).toEqual(["-", "-", "-", "-", "-"]);
    expect(lit()).toEqual([]);
    next();
    expect([value("payment"), value("clock"), lit()]).toEqual(["p7001: 49.00 on card c9a at shop m204 arrives and is checked", "10 ms of 500 used, by the limits", ["payment", "clock"]]);
    next();
    next();
    expect([value("features"), value("clock"), lit()]).toEqual(["card c9a: 4 payments in 10 min; shop m204: 22 of 30 declined in 1 h; probes fresh", "125 ms of 500 used: both reads inside the 100 ms deadline", ["features", "clock"]]);
    next();
    expect(value("decision")).toBe("score 70 = 40 + 30 + 0: card 4 + 1 = 5 in 10 min, shop 22 / 31 = 71 percent declined: review");
    next();
    next();
    expect([value("payment"), value("clock")]).toEqual(["reply sent: review", "215 ms of 500 used; 285 ms of reserve"]);
    next();
    expect(value("features")).toBe("the stream adds p7001 to c9a and m204 about 175 ms later; the decision stays final");
    // The slow variant changes the read and everything after it, not the first two steps.
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Store slow" })));
    expect([value("features"), value("record")]).toEqual(["no answer within 100 ms: one attempt, no retry, so the read counts as failed, not as no history", "above 1 percent of a minute's decisions the alert pages; an approval would wait for its second look"]);
    for (let i = 0; i < 7; i++) fireEvent.click(screen.getByRole("button", { name: "back" }));
    next();
    next();
    next();
    expect([value("features"), value("clock")]).toEqual(["no answer within 100 ms: one attempt, no retry, so the read counts as failed, not as no history", "125 ms of 500 used: the 100 ms deadline ran out"]);
    next();
    expect(value("decision")).toBe("fallback rule, 5 ms: 49.00 is over the 20.00 cap, so review; basis fallback_timeout");
    next();
    expect(value("record")).toBe("saved together: payment, decision review, basis fallback_timeout, no features, outbox row");
    next();
    expect([value("payment"), value("clock")]).toEqual(["reply sent: review; the shop sees an ordinary answer", "200 ms of 500 used; 300 ms of reserve"]);
    expect(trace.steps).toHaveLength(7);
    expect(FRAMES.answers).toHaveLength(8);
    expect(FRAMES.slow).toHaveLength(8);
    const box = container.querySelector('[data-box="payment"]')!;
    for (const cls of ["min-h-[5.5rem]", "sm:min-h-[4.5rem]", "scroll-mb-44", "sm:scroll-mb-34!", "lg:scroll-mt-0"]) expect(box.className).toContain(cls);
  });

  it("words each caption in one short line, with a named peak and the settled step", () => {
    expect(CAPTIONS[2]).toBe("The card item and the shop item are read together, with a deadline of 100 ms.");
    expect(trace.phases.map((p) => p.label)).toEqual(["Request", "Score", "Answer"]);
    for (const said of CAPTIONS) expect(said.length, said).toBeLessThanOrEqual(90);
    for (const frames of Object.values(FRAMES)) for (const { frame } of frames) for (const said of Object.values(frame)) expect(said.length, said).toBeLessThanOrEqual(100);
  });

  it("states each promise with its condition and names the settings, and shows no code", () => {
    const text = plain();
    for (const said of [
      "the decision reads a stored answer and never waits for the stream", "never a silent approve", "10 + 15 + 100 + 20 + 60 + 10 = 215", "500 - 215 = 285",
      "4 x 100 + (50 + 100 + 200) = 750", "50 + 5 + 20 + 20 + 10 + 50 + 20 = 175", "989,000,000", "30 s x 100 MB a second = 3,000 MB", "about 50 s", "300,000.00", "360,000.00", "21,600,000.00",
      "40 + 30 + 0 = 70", "A read that times out or fails is a fallback, never a missing item", "execution.buffer-timeout.interval", "setMaxTimeInBufferMS",
      "setOverwriteByPartitionKeys", "setFailOnError", "setMaxInFlightRequests", "WriteKeyRangeThroughputThrottleEvents",
      "A late payment changes the features later decisions read and never a decision already made",
      "not from now", "reloading the state alone takes about 16.5 minutes of every restart", "so the decision is review (50 to 79)",
    ]) expect(text, said).toContain(said);
    expect(text).not.toContain("stored features as they are");
    expect(page()).not.toContain("```");
    expect(text).not.toMatch(/\bquiet|\breal\b|—|time left|remaining|countdown|Druid|Pinot|ClickHouse/i);
    const h2 = page().match(/<h2 id="[^"]+">[^<]+<\/h2>/g)!;
    expect(h2).toHaveLength(7);
    expect(h2[6]).toContain("Practice");
    expect(page()).not.toMatch(/<CodeCard|<[A-Za-z]*Sql /);
  });

  it("links the built neighbours and never names Debezium outside a link address", () => {
    for (const link of ["/concepts/flink-state-checkpoints/", "/concepts/event-time-watermarks/", "/concepts/windows-and-stream-joins/", "/concepts/idempotency-keys/", "/concepts/realtime-analytics-serving/", "/concepts/back-of-envelope-sizing/"]) {
      expect(page(), link).toContain(`(${link})`);
    }
    expect(page().replaceAll("cdc-wal-debezium", "")).not.toMatch(/debezium/i);
  });

  it("gives self-contained practice with the sheet's answers and five follow-ups", () => {
    const text = plain();
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    expect(page().match(/<Reveal question="Follow-up:/g)).toHaveLength(5);
    for (const said of ["185 ms of reserve", "4 x 100 + 350 = 750", "397.8 MB", "7.5 times", "44,200 events", "about 31 s", "1,512,000.00", "43,200", "10:01:05", "the 10:00 bucket"]) expect(text, said).toContain(said);
    for (const answer of page().match(/Strong: [^\n]+/g)!) expect(answer).toMatch(/Strong: .+Weak: .+/);
  });

  it("opens on the idea board and offers the production board", () => {
    window.history.replaceState(null, "", "/?view=static");
    const { container } = render(<>{parts().top}</>);
    expect(container.textContent).toContain("Try it: press Next");
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["One idea", "In production"]);
    const tab = screen.getByRole("tab", { name: "In production" });
    act(() => void fireEvent.click(tab));
    const panel = document.getElementById(tab.getAttribute("aria-controls")!)!;
    expect(within(panel).getByTestId("board-wide").querySelectorAll("path[data-wire]").length).toBe(arch[SLUG].edges.length);
  });

  it("draws each writer of the sheet's board", () => {
    const topic = arch[SLUG];
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(topic.nodes).toHaveLength(11);
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    // The API alone writes payments and the outbox; the relay alone writes the topic; the job alone writes the feature store and the checkpoint files.
    expect(into("pg")).toEqual(["api"]);
    expect(into("cases")).toEqual(["review"]);
    expect(into("kafka")).toEqual(["relay"]);
    expect(into("dynamo")).toEqual(["flink"]);
    expect(into("s3")).toEqual(["flink"]);
    expect(into("flink")).toEqual(["kafka"]);
    expect(into("shop")).toEqual([]);
    expect(topic.nodes.find((n) => n.id === "dynamo")!.icon).toBe("dynamodb");
    expect(topic.nodes.find((n) => n.id === "flink")!.icon).toBe("flink");
    expect(topic.nodes.find((n) => n.id === "kafka")!.icon).toBe("kafka");
    for (const node of topic.nodes) expect(node.cards.length, node.id).toBeGreaterThan(0);
  });

  it.each([false, true])("crosses no wire with another, narrow=%s", (narrow) => {
    const topic = arch[SLUG];
    const lines = placeTiers(topic, narrow).edges.map(({ edge, points }) => ({ name: `${edge.from}>${edge.to}`, runs: points.slice(1).map((end, i) => [points[i], end] as const) }));
    expect(lines.length).toBe(topic.edges.length);
    const between = (v: number, a: number, b: number) => v > Math.min(a, b) + 1 && v < Math.max(a, b) - 1;
    const crossed = lines.flatMap((a) =>
      lines.flatMap((b) =>
        a !== b && a.runs.some(([p, q]) => Math.abs(p[0] - q[0]) < 0.01 && b.runs.some(([r, s]) => Math.abs(r[1] - s[1]) < 0.01 && between(p[0], r[0], s[0]) && between(r[1], p[1], q[1])))
          ? [`${a.name} x ${b.name}`]
          : [],
      ),
    );
    expect(crossed, topic.slug).toEqual([]);
  });

  // Two edges that end on one point draw one arrowhead, so a reader cannot tell "pays" from "reads".
  it.each([false, true])("gives every edge its own arrowhead, narrow=%s", (narrow) => {
    const ends = placeTiers(arch[SLUG], narrow).edges.map(({ edge, points }) => `${points.at(-1)!.join(",")} ${edge.from}>${edge.to}`);
    const at = ends.map((e) => e.split(" ")[0]);
    expect(ends.filter((_, i) => at.indexOf(at[i]) !== i)).toEqual([]);
  });
});
