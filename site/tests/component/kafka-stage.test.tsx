import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { Lesson } from "@/components/page/lesson";
import { stepMs, trace } from "@/components/stages/kafka-partitions-offsets-groups/scenes";
import { KafkaStage } from "@/components/stages/kafka-partitions-offsets-groups/stage";

// A hand-driven requestAnimationFrame: `pending` is the frame loop, empty when the clock is stopped.
let pending = new Map<number, FrameRequestCallback>();
let now = 0;
let id = 0;
// One act per frame, so React renders between frames as a browser does.
const advance = (ms: number) => {
  for (const end = now + ms; now < end && pending.size; ) {
    now = Math.min(end, now + 16);
    const frames = [...pending.values()];
    pending = new Map();
    act(() => frames.forEach((frame) => frame(now)));
  }
};
/** Motion allowed, wide layout, frames driven by hand. */
const moving = () => {
  pending = new Map();
  now = 0;
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => (pending.set(++id, f), id));
  vi.stubGlobal("cancelAnimationFrame", (n: number) => void pending.delete(n));
  Object.assign(SVGElement.prototype, { getTotalLength: () => 100, getPointAtLength: (d: number) => ({ x: d, y: 7 }) });
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

const mount = () => render(<Lesson trace={trace} walk={{ label: "Kafka", empty: "Ready", ms: stepMs }} stage={<KafkaStage />}><h1>Kafka</h1></Lesson>);
const press = (name: RegExp) => userEvent.click(screen.getByRole("button", { name }));
const next = () => press(/^next$/i);
const all = (selector: string) => [...document.querySelectorAll(selector)];
const PARTS = [0, 1, 2];
const attr = (selector: string, name: string) => document.querySelector(selector)?.getAttribute(name) ?? "-";

function drawn() {
  const per = (selector: (p: number) => string, name: string) => PARTS.map((p) => attr(selector(p), name)).join(" ");
  const got = (member: string) => all(`[data-consumer="${member}"] [data-got]`).map((e) => `${e.getAttribute("data-got")} ${e.getAttribute("data-tag")}`).join();
  const state = (kind: string) => all(`[data-record][data-state="${kind}"]`).map((e) => e.getAttribute("data-record")!.slice(-4)).sort().join(" ");
  return {
    owners: per((p) => `[data-owner="${p}"]`, "data-to"),
    next: per((p) => `[data-position][data-partition="${p}"]`, "data-position"),
    committed: per((p) => `[data-marker="committed"][data-partition="${p}"]`, "data-offset"),
    lag: per((p) => `[data-lag][data-partition="${p}"]`, "data-lag"),
    a: got("a"),
    b: got("b"),
    dead: all("[data-consumer][data-dead]").map((e) => e.getAttribute("data-consumer")).join(""),
    records: all("[data-record]").length,
    read: state("read"),
    lost: state("lost"),
  };
}

const none = "- - -";
const empty = { owners: none, next: none, committed: none, lag: none, a: "", b: "", dead: "", records: 0, read: "", lost: "" };
const sent = { ...empty, records: 9 };
// Written from the run's story, not read from the capture: a new owner starts at the committed offset, lag is the
// log end (2, 4, 3) minus the committed offset, and a consumer card names the last record it was given.
const assigned = { ...sent, owners: "a a b", next: "0 0 0" };
const commit = { ...assigned, next: "1 2 1", committed: "1 1 1", lag: "1 3 2", a: "ord_4804 done", b: "ord_4807 done", read: "4804" };
const rebalance = { ...commit, owners: "b b b", next: "1 1 1", dead: "a" };
const replay = { ...rebalance, next: "1 2 1", committed: "1 2 1", lag: "1 2 2", b: "ord_4804 again", read: "" };
const drained = { ...replay, next: "2 4 3", committed: "2 4 3", lag: "0 0 0", b: "ord_4809 done" };
// The separate group: A saves offset 2, dies, B takes over at 2, processes offset 2, saves 3, then drains.
const loss = { ...assigned, next: "1 2 1", committed: "1 2 1", lag: "1 2 2", a: "ord_4804 read", b: "ord_4807 done" };
const takeover = { ...loss, owners: "b b b", a: "ord_4804 lost", dead: "a", lost: "4804" };
const skip = { ...takeover, next: "1 3 1", committed: "1 3 1", lag: "1 1 2", b: "ord_4805 done" };
const expected = [
  empty,
  sent,
  assigned,
  { ...assigned, next: "1 1 1", a: "ord_4803 done", b: "ord_4807 done", read: "4801 4803 4807" },
  commit,
  rebalance,
  replay,
  drained,
  loss,
  takeover,
  skip,
  { ...skip, next: "2 4 3", committed: "2 4 3", lag: "0 0 0", b: "ord_4809 done" },
];

// The records that travel on each step: 9 produced, then every captured read of the first run exactly once.
const travels = [
  [],
  ["4801", "4802", "4803", "4804", "4805", "4806", "4807", "4808", "4809"],
  [],
  ["4801", "4803", "4807"],
  ["4804"],
  [],
  ["4804"],
  ["4802", "4805", "4806", "4808", "4809"],
  ["4804"],
  [],
  ["4805"],
  ["4802", "4806", "4808", "4809"],
].map((step) => step.map((n) => `ord_${n}`));

/** Where a thread ends: the last two numbers of its path. */
const endOf = (p: number) => document.querySelector(`[data-owner="${p}"] path`)!.getAttribute("d")!.match(/[\d.]+/g)!.slice(-2).map(Number);
const items = () => all("[data-flow-item]").map((e) => e.textContent);

it("shows ownership, offsets, lag and deliveries of both captured runs, at rest under reduced motion", async () => {
  mount();
  expect(screen.queryByText(/captured/i)).toBeNull();
  for (let step = 0; step < expected.length; step++) {
    if (step) await next();
    expect(drawn(), `step ${step}`).toEqual(expected[step]);
    // No matchMedia in jsdom counts as reduced motion: end states only.
    expect(items(), `step ${step}`).toEqual([]);
  }
  expect(trace.steps).toHaveLength(expected.length - 1);
});

it("keeps threads on the captured owner: both of A's end on B's box after the rebalance", async () => {
  mount();
  for (let i = 0; i < 2; i++) await next();
  // A's box: two ports 22 apart around y 190. B's: one at 380.
  expect([endOf(0), endOf(1), endOf(2)]).toEqual([[770, 179], [770, 201], [770, 380]]);
  for (let i = 0; i < 3; i++) await next();
  expect([endOf(0), endOf(1), endOf(2)]).toEqual([[770, 358], [770, 380], [770, 402]]);
});

it("names the group on the drawing, so the second run is not read as a recovery of the first", async () => {
  mount();
  const group = () => document.querySelector("[data-group]")!.textContent;
  for (let i = 0; i < 7; i++) await next();
  expect(group()).toBe("group billing");
  await next();
  expect(group()).toBe("group billing-commit-first");
});

it("says a stopped consumer's last record was never committed", async () => {
  mount();
  for (let i = 0; i < 5; i++) await next();
  expect(document.querySelector('[data-consumer="a"]')!.textContent).toContain("processed, not committed");
});

it("gives each step the time its movement takes", () => {
  // 950 a record on a thread, 260 to process or commit, 520 for the marker after a last commit, 1070 for a re-plug.
  expect(stepMs).toEqual({
    append: 8 * 320 + 950,
    read: 3 * 950 + 3 * 260,
    commit: 3 * 260 + 950 + 260,
    rebalance: 1070,
    replay: 950 + 2 * 260 + 520,
    drain: 5 * (950 + 520) + 520,
    loss: 950 + 260 + 520,
    takeover: 1070,
    skip: 950 + 2 * 260 + 520,
    "drain-first": 4 * (950 + 520) + 520,
  });
});

it("sends each record along a thread once per step and ends every step in the captured state", async () => {
  moving();
  mount();
  for (let step = 1; step < expected.length; step++) {
    await next();
    expect(items(), `step ${step}`).toEqual(travels[step]);
    advance(9000);
    expect(drawn(), `step ${step}`).toEqual(expected[step]);
    expect(items(), `step ${step} after`).toEqual([]);
    expect(pending.size, `step ${step} idle`).toBe(0);
  }
}, 30_000);

it("bends A's threads to B over time, not at once", async () => {
  moving();
  mount();
  for (let i = 0; i < 4; i++) {
    await next();
    advance(9000);
  }
  await next();
  advance(300);
  const [, mid] = endOf(0);
  expect(mid).toBeGreaterThan(179);
  expect(mid).toBeLessThan(358);
  advance(2000);
  expect(endOf(0)).toEqual([770, 358]);
});

it("changes a cell only when its record lands, and freezes everything on pause", async () => {
  moving();
  window.history.replaceState(null, "", "/#cp=1"); // at rest on "assign", trace step 1
  mount();
  await press(/^play$/i); // step "read": three reads, one after another
  advance(500);
  expect(drawn().read).toBe("");
  advance(700);
  expect(drawn().read).toBe("4801");
  await press(/^pause$/i);
  expect(pending.size).toBe(0);
  advance(9000);
  expect(drawn().read).toBe("4801");
});
