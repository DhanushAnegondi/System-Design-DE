// The preview card: the topic's model (live where it is cheap to reuse, else its still) beside a few process
// lines lit in step. No architecture drawing: that stays on the topic's page.
import { act, cleanup, render, screen } from "@testing-library/react";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STEP_MS, TopicPreview } from "@/components/preview/topic-preview";
import { arch } from "@/content/arch";
import { duration } from "@/lib/motion";

const motion = (reduced: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: reduced && query.includes("reduced-motion"), addEventListener() {}, removeEventListener() {} }));
const tick = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const current = () => screen.queryByRole("listitem", { current: "step" })?.textContent?.replace(/^\d+/, "");
const all = (selector: string) => [...screen.getByTestId("preview").querySelectorAll(selector)];
const lines = () => screen.getAllByRole("listitem").map((li) => li.textContent!.replace(/^\d+/, ""));

async function show(slug: string) {
  render(<TopicPreview topic={arch[slug]} title={slug} />);
  // A live model arrives in its own chunk.
  await act(async () => void (await vi.dynamicImportSettled()));
}

/** Plays the whole preview and reads the card at the end of every lit line, when its move has run. */
async function play<T>(read: () => T) {
  const seen: [string | undefined, T][] = [];
  tick(duration.fast);
  for (let i = lines().length; i > 0; i--) {
    tick(STEP_MS - 20);
    seen.push([current(), read()]);
    tick(20);
  }
  return seen;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the topic preview", () => {
  it("shows the still of a topic without a live model, and lights its lines one at a time, in order", async () => {
    motion(false);
    await show("cdc-wal-debezium");
    expect(screen.getByRole("img", { name: /main drawing/ }).getAttribute("src")).toBe("/stills/cdc-wal-debezium.png");
    expect(current(), "nothing is lit before the first line").toBeUndefined();
    const titles = arch["cdc-wal-debezium"].workflow.map((s) => s.title);
    expect((await play(() => null)).map(([line]) => line)).toEqual(titles);
    expect(current(), "it stops on the last line").toBe(titles.at(-1));
    expect(screen.queryByRole("img", { name: /architecture/i })).toBeNull();
  });

  it("plays again on request", async () => {
    motion(false);
    await show("cdc-wal-debezium");
    await play(() => null);
    act(() => screen.getByRole("button", { name: "Play again" }).click());
    expect(current()).toBeUndefined();
    tick(duration.fast);
    expect(current()).toBe(arch["cdc-wal-debezium"].workflow[0].title);
  });

  it("has a still on disk and 3 to 5 lines for every topic", () => {
    for (const topic of Object.values(arch)) {
      expect(existsSync(join(__dirname, "../../public/stills", `${topic.slug}.png`)), topic.slug).toBe(true);
      expect(topic.workflow.length, topic.slug).toBeGreaterThanOrEqual(3);
      expect(topic.workflow.length, topic.slug).toBeLessThanOrEqual(5);
    }
  });

  it("builds the Iceberg commit in step with the lines: data file, manifest, list, metadata, pointer", async () => {
    motion(false);
    await show("iceberg-one-commit");
    expect(all("[data-path]")).toHaveLength(2); // the new table: its metadata file and the catalog
    const seen = await play(() => all("[data-path]").length);
    expect(seen.map(([, files]) => files)).toEqual([3, 4, 5, 6, 6]);
    expect(seen.map(([line]) => line)).toEqual(arch["iceberg-one-commit"].workflow.map((s) => s.title));
  });

  it("replays the Delta log in step, and leaves out the VACUUM line the capture never ran", async () => {
    motion(false);
    await show("delta-log-same-commit");
    const seen = await play(() => [
      all('[data-commit][data-state="current"]')[0]?.getAttribute("data-commit"),
      all('[data-file][data-state="tombstoned"]').length > 0,
      all("[data-commit][data-read]").length,
    ]);
    expect(lines().join()).not.toContain("VACUUM");
    expect(seen.map(([, model]) => model)).toEqual([
      ["1", false, 0], // append
      ["2", true, 0], // merge: add and remove
      ["3", true, 4], // read of the current version replays v0 to v3
      ["3", true, 2], // time travel to v1 replays v0 and v1
    ]);
  });

  it("steps the idempotency ledger with the lines", async () => {
    motion(false);
    await show("idempotency-keys");
    const frames = await play(() => all("svg[aria-label]")[0].getAttribute("aria-label")!.split(".")[0]);
    expect(frames.map(([, frame]) => frame)).toEqual(["One award stored", "A second award lands", "The reply is lost", "The retry is refused"]);
  });

  it("is still under reduced motion: the finished model and every line, nothing lit", async () => {
    motion(true);
    await show("iceberg-one-commit");
    expect(all("[data-path]")).toHaveLength(6);
    expect(lines()).toHaveLength(5);
    tick(STEP_MS * 2);
    expect(current()).toBeUndefined();
    expect(screen.queryByRole("button", { name: "Play again" })).toBeNull();
  });

  it("puts no link or tab stop inside the card but its own button", async () => {
    motion(false);
    await show("delta-log-same-commit");
    const card = screen.getByTestId("preview");
    expect(card.querySelectorAll("a")).toHaveLength(0);
    for (const stop of all("[tabindex]")) expect(stop.closest("[inert]")).not.toBeNull();
  });
});
