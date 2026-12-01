// H1 page parts: what the reader sees, against values worked out by hand from content/claims/h1.md.
// Docs only: nothing is run, so the numbers are arithmetic from assumed inputs and the frames are the documented rules.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import parts from "@/components/stages/distributed-systems";
import { Acks, Basket, Breaks, Taps } from "@/components/stages/distributed-systems/data";
import { SIZES } from "@/components/stages/distributed-systems/rules";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider, usePlayer } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "distributed-systems";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

// Through a variable: Vite rewrites a `new URL` written in place into an asset address.
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/concepts/${SLUG}.mdx`);
const plain = () => page().replace(/<Cite [^>]*\/>/g, "").replace(/[`*]/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");

function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}

describe("distributed systems", () => {
  it("is registered as a docs concept that cites only listed cards", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect([entry.kind, entry.evidence]).toEqual(["concept", "docs"]);
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    expect(used.length).toBeGreaterThan(30);
    for (const id of used) expect(entry.cards, id).toContain(id);
  });

  it("computes the sheet's numbers from the assumed traffic", () => {
    expect(SIZES).toEqual({
      tapsInMB: 20, // 20,000 x 1 KB
      tapsWrittenMB: 60, // x 3 copies
      tapsDayTB: 1.728, // 20 MB x 86,400
      consumers: 10, // 20,000 / 2,000
      partitions: 30, // 3 x the peak
      consumersAtTen: 100, // 200,000 / 2,000
      basketUnits: 4000, // 2,000 x 2
      basketPartitions: 4, // 4,000 / 1,000
      itemWrites: 500, // 1,000 / 2
      perShard: 300, // 3,000 / 10
      syncCommits: 500, // 1,000 ms / 2 ms
    });
    render(
      <>
        <Taps />
        <Basket />
      </>,
    );
    expect(rows("Size estimate for screen taps, assuming 20,000 taps of 1 KB a second at the peak").map((x) => x[1])).toEqual(["20 MB", "60 MB", "up to about 1.7 TB", "10, and we use 30", "100"]);
    expect(rows("Size estimate for basket writes, assuming 2,000 writes of 2 KB a second").map((x) => x[1])).toEqual(["4,000", "at least 4", "500"]);
  });

  it("steps one partition through both acks settings, and says what each side did", () => {
    const made = parts();
    const { container } = render(
      <PlayerProvider id="t" trace={made.trace}>
        {made.stage}
      </PlayerProvider>,
    );
    const sides = () => [...container.querySelectorAll("[data-side]")].map((s) => ({
      replicas: [...s.querySelectorAll("[data-replica]")].map((r) => r.getAttribute("data-replica")),
      said: s.querySelector("[data-said]")!.textContent,
    }));
    expect(sides().map((s) => s.replicas)).toEqual([
      ["A leader none", "B follower none", "C follower none"],
      ["A leader none", "B follower none", "C follower none"],
    ]);
    // The frames of the sheet's table, checked per side.
    expect(made.trace.steps).toHaveLength(3);
    expect(made.trace.steps.every((s) => (s.caption.match(/\./g) ?? []).length === 1)).toBe(true);
  });

  it("shows the lost record on one side only, then the refused write on the other", () => {
    const made = parts();
    const { container } = render(
      <>
        <PlayerProvider id="t2" trace={made.trace}>
          {made.stage}
          <Next />
        </PlayerProvider>
      </>,
    );
    const sides = () => [...container.querySelectorAll("[data-side]")].map((s) => [
      ...[...s.querySelectorAll("[data-replica]")].map((r) => r.getAttribute("data-replica")),
      s.querySelector("[data-said]")!.textContent,
    ]);
    const want = [
      [
        ["A leader 1", "B follower 1", "C follower 1", "Record 1: told done, and kept."],
        ["A leader 1", "B follower 1", "C follower 1", "Record 1: told done, and kept."],
      ],
      [
        ["A down", "B leader 1", "C follower 1", "Record 2: told done, then lost."],
        ["A down", "B leader 1 2", "C follower 1 2", "Record 2: no done yet, so the producer sent it again. Stored on B and C."],
      ],
      [
        ["A down", "B leader 1 3", "C down", "Record 3: accepted by B. Consumers cannot read it yet."],
        ["A down", "B leader 1 2", "C down", "Record 3: refused, not enough replicas."],
      ],
    ];
    want.forEach((both, i) => {
      fireEvent.click(screen.getByRole("button", { name: "go" }));
      expect(sides(), `step ${i + 1}`).toEqual(both);
    });
  });

  it("says what to try above the view switch and draws the split and copy board first", () => {
    const made = parts();
    render(<>{made.lede}</>);
    expect(document.body.textContent).toContain("Try it: choose Interactive and press Next");
    cleanup();
    render(<>{made.boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Split and copy", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const node of arch[SLUG].nodes) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${node.name.replace(/[()]/g, "\\$&")},`) }).length, node.name).toBeGreaterThan(0);
    }
  });

  it("draws each writer of the sheet's board table", () => {
    const topic = arch[SLUG];
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(topic.nodes).toHaveLength(10);
    expect(topic.edges).toHaveLength(9);
    expect(into("api")).toEqual(["app"]);
    expect(into("orders")).toEqual(["api"]);
    expect(into("replication")).toEqual(["orders"]);
    expect(into("standby")).toEqual(["replication"]);
    expect(into("reports")).toEqual(["standby"]);
    expect(into("basket")).toEqual(["api"]);
    expect(into("collect")).toEqual(["app"]);
    expect(into("taps")).toEqual(["collect"]);
    expect(into("consumer")).toEqual(["taps"]);
    // The app's two risers run beside the APIs group: a word there lands on its border.
    expect(topic.edges.filter((e) => e.from === "app" && e.label)).toEqual([]);
  });

  it("promises acks all to the taps the app has, and no synchronous commit beyond its failure cases", () => {
    const text = plain();
    for (const said of ["An accepted screen tap should survive", "For our taps we choose 3 copies", "does not protect against losing every copy", "fence it first", "may lack a confirmed commit"]) expect(text, said).toContain(said);
    expect(text).not.toMatch(/order event|orders-related|losing a confirmed commit is not/);
    render(<Acks />);
    expect(rows("Two Kafka producer settings")[1][3]).toBe("our screen taps");
  });

  it("says what each Kafka acks setting keeps", () => {
    render(<Acks />);
    expect(rows("Two Kafka producer settings").map((x) => x[2])).toEqual(["lost if followers had not copied it", "kept while at least one in-sync replica stays alive"]);
  });

  it("lists five failures, each with how you notice and repair it", () => {
    render(<Breaks />);
    const found = rows("What breaks");
    expect(found.map((x) => x[0])).toEqual(["Hot key", "Stale read", "Standby down", "Old primary back", "Missing copies"]);
    for (const row of found) expect(row.every((cell) => cell.length > 3), row[0]).toBe(true);
    expect(found[2][2]).toContain("A person decides");
    expect(found[4][2]).toContain("do not lower the minimum");
  });

  it("states each setting, rule and limit with its condition", () => {
    const text = plain();
    for (const said of [
      // Where a record lives.
      "within a partition", "hash function", "hot partition", "key taps by customer", "restaurant", "3,000 read units", "partition count", "1,000 write units", "10 keys", "not idempotent", "does not move the old data",
      // Safe writes and reads.
      "in-sync replicas", "min.insync.replicas", "Whatever acks is set to", "at least two brokers", "does not protect against losing all of them",
      "asynchronous by default", "Stay asynchronous", "Go synchronous", "synchronous_standby_names", "synchronous_commit", "500 commits a second", "ANY 1 (standby1, standby2)", "furthest along", "remote_apply", "do not assume the standby you read",
      "eventually consistent by default", "ConsistentRead", "twice the read capacity", "global secondary index",
      // Who may write.
      "unclean.leader.election.enable", "with 3, one can fail", "does not itself detect", "fencing", "last 20 change ids", "single Region", "last writer wins", "kept, not deleted",
      // Timeouts.
      "may or may not", "strong read", "no item exists", "we do not check for that", "fewer than 20 other changes", "1 minute", "not a message your application sends again",
    ]) expect(text, said).toContain(said);
    // Which product, never "databases".
    expect(text).not.toMatch(/\bdatabases (do|are|will|can|always|never)\b/i);
    expect(text).not.toMatch(/only in-sync replicas can ever/i);
    expect(page()).not.toContain("```");
    expect(page()).not.toContain("<CodeCard");
    expect(page()).not.toMatch(/\bquiet|\breal\b|—/i);
    expect(plain().split("\n").find((l) => /^A customer/.test(l))).toBeDefined();
  });

  it("gives self-contained practice with the sheet's answers and five follow-ups", () => {
    const text = plain();
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    expect(page().match(/<Reveal question="Follow-up:/g)).toHaveLength(5);
    for (const said of ["20 minutes", "2 are in sync", "1 is in sync", "At least 3 keys", "5 keys", "500 each", "version 4", "x9", "has not been replayed", "unless it is fenced"]) expect(text, said).toContain(said);
  });
});

// Next, as the stage bar's button would: the stage alone has no controls.
function Next() {
  const { next } = usePlayer();
  return <button onClick={next}>go</button>;
}
