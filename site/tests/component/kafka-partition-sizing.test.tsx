// C1b page parts: what the reader sees, against values worked out by hand from the assumptions of
// content/claims/c1b.md (10,000 events a second, 1,000 a consumer, 24 partitions, station S1 with 30%).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/kafka-partition-sizing";
import { CatchUp, KeyChoices } from "@/components/stages/kafka-partition-sizing/data";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "kafka-partition-sizing";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

// The path goes through a variable: written in place, Vite rewrites it into an asset address.
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/concepts/${SLUG}.mdx`);
const flat = (text: string) => text.replace(/`|\*\*/g, "").replace(/<Cite [^>]*\/>/g, "").replace(/\s+/g, " ");
const reveals = () => [...page().matchAll(/<Reveal (?:question|label)="([^"]*)">([\s\S]*?)<\/Reveal>/g)].map((m) => ({ head: m[1], body: flat(m[2]) }));
const reveal = (start: string) => {
  const found = reveals().find((r) => r.head.startsWith(start));
  expect(found, start).toBeDefined();
  return found!.body;
};
const outsideReveals = () => flat(page().replace(/<Reveal [\s\S]*?<\/Reveal>/g, ""));

function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}

describe("kafka partition sizing", () => {
  it("is registered as a concept page that lists every card it cites", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect(entry.kind).toBe("concept");
    const cited = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    expect(cited.length).toBeGreaterThan(10);
    for (const id of cited) expect(entry.cards, id).toContain(id);
    for (const node of arch[SLUG].nodes) for (const id of node.cards) expect(entry.cards, id).toContain(id);
  });

  it("walks an hour at peak under each of the three keys", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="c1b" trace={trace}>
        <StepControls playerId="c1b" />
        {stage}
      </PlayerProvider>,
    );
    const text = (name: string) => container.querySelector(`[data-${name}]`)!.textContent;
    const rates = () => [...container.querySelectorAll("[data-rate]")].map((bar) => Number(bar.getAttribute("data-rate")));
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    expect(rates()).toHaveLength(24);
    expect(text("busiest")).toBe("-");
    next();
    // The stage opens on the problem: the key is the station id.
    expect(text("busiest")).toBe("3,292 a second");
    expect(text("unread")).toBe("-");
    expect(container.querySelector("[data-limit]")).toBeNull();
    next();
    expect(container.querySelector("[data-limit]")!.textContent).toContain("1,000");
    next();
    // [key, busiest, unread on the busiest after 3,600 s, order, the first bar, another bar]
    const want: [string, string, string, string, number, number][] = [
      ["Ride id", "417 a second", "0", "kept per ride", 417, 417],
      // 0.3 x 10,000 + 7,000 / 24 = 3,291.7; (3,291.7 - 1,000) x 3,600 = 8,250,000.
      ["Station id", "3,292 a second", "8,250,000", "kept per station, not promised per ride", 3292, 292],
      ["No key", "417 a second", "0", "not promised per ride", 417, 417],
    ];
    for (const [key, busiest, unread, order, first, other] of want) {
      fireEvent.click(screen.getByRole("radio", { name: key }));
      expect(text("busiest"), key).toBe(busiest);
      expect(text("unread"), key).toBe(unread);
      expect(text("order"), key).toBe(order);
      expect(rates()[0], key).toBe(first);
      expect(rates().slice(1), key).toEqual(Array(23).fill(other));
      expect(text("assumed"), key).toMatch(/^Estimated, assuming /);
    }
    expect(trace.steps.map((s) => s.phase)).toEqual(["arrive", "limit", "hour"]);
  });

  it("compares the three keys by order and load", () => {
    render(<KeyChoices />);
    expect(rows("Three ways to key a ride event")).toEqual([
      ["ride id", "each ride", "spread over rides"],
      ["station id", "each station", "busy stations pile up"],
      ["no key", "not promised", "switches now and then"],
    ]);
  });

  it("works out the catch-up after a one-hour outage", () => {
    render(<CatchUp />);
    // 10,000 x 3,600 = 36,000,000; / 2,000 = 18,000 s; / 14,000 = 2,571 s.
    expect(rows("After a one-hour outage")).toEqual([
      ["10", "0", "never"],
      ["12", "2,000", "5 hours"],
      ["24", "14,000", "about 43 minutes"],
    ]);
  });

  it("states the sizing and hot key arithmetic in the text", () => {
    const text = flat(page());
    for (const said of ["at least 10 partitions", "36 million", "5 MB a second", "about 3,292", "about 2,292", "8.25 million", "14,400", "15 such brokers", "5,197,500"])
      expect(text, said).toContain(said);
  });

  it("keeps the condition beside each claim", () => {
    const text = flat(page());
    for (const said of [
      "while the partitioner and the partition count stay the same",
      "one consumer at a time",
      "partitioner.ignore.keys=true",
      "does not enforce",
      "not an exact count of events",
      "Kafka cannot reduce",
      "old records are not moved",
      "silently miss",
      "an example, not a limit that always holds",
      "300000 ms",
      "at the expense of record ordering",
      "check that your cluster supports",
      "only if the number is higher",
      "marks a row sent only after",
      "after that write",
      "not enough for events that are changes",
      "Kafka Streams state",
    ]) expect(text, said).toContain(said);
  });

  it("promises no repair for a skipped event, since a resend can be skipped too", () => {
    const text = flat(page());
    for (const said of ["or its event may still be on the way", "We give no tested repair", "can be skipped too"]) expect(text, said).toContain(said);
    expect(text).not.toContain("into the outbox again");
  });

  it("folds the change into one outline that never calls itself safe", () => {
    const folded = reveals().filter((r) => r.body.includes("Stop every producer") && !r.head.startsWith("3."));
    expect(folded).toHaveLength(1);
    const outline = folded[0].body;
    for (const said of [
      "keep them stopped",
      "unknown",
      "overtake",
      "end offset",
      "processed and committed",
      "empty partition",
      "before any write",
      "one publisher",
      "continue from the recorded step",
      "new topic",
      "earliest",
      "is not a fence",
      "yours to prove",
      "seen event id",
      "across old and new",
    ]) expect(outline, said).toContain(said);
    expect(outsideReveals()).toContain("an outline of our design, with no guarantee");
    expect(page()).not.toMatch(/\bsafe(ly|ty)?\b/i);
  });

  it("gives practice that stands alone, with answers worked by hand", () => {
    // 6,000 x 1,800 = 10,800,000; 18 x 500 - 6,000 = 3,000; / = 3,600 s.
    for (const said of ["10,800,000", "3,000 a second", "one hour", "never catches up"]) expect(reveal("1.")).toContain(said);
    // 0.4 x 6,000 + 3,600 / 12 = 2,700; - 1,500 = 1,200; with 24: 2,400 + 150 = 2,550.
    for (const said of ["2,700", "1,200", "2,550", "still growing"]) expect(reveal("2.")).toContain(said);
    for (const said of ["read before", "skipped", "outline", "committed", "by_duration"]) expect(reveal("3.")).toContain(said);
    for (const said of ["At most 30", "at least 10", "share group", "ordering"]) expect(reveal("4.")).toContain(said);
    const questions = reveals().filter((r) => /^\d\./.test(r.head));
    expect(questions).toHaveLength(4);
    expect(questions[0].head).toContain("spread evenly");
    expect(questions[1].head).toContain("1,500");
  });

  it("answers the interviewer's follow-ups strongly and weakly", () => {
    for (const start of ["How many partitions", "Lag on one partition", "Can we just add partitions", "Why not 1,000"]) {
      const answer = reveal(start);
      expect(answer, start).toContain("Strong:");
      expect(answer, start).toContain("Weak:");
    }
  });

  it("opens on the two idea boards and the production board", () => {
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Same key, same partition", "A hot station", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const node of arch[SLUG].nodes) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    }
  });

  it("draws each writer of the sheet's board table", () => {
    const topic = arch[SLUG];
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(topic.nodes).toHaveLength(10);
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(into("api")).toEqual(["rider"]);
    expect(into("db")).toEqual(["api"]);
    expect(into("publisher")).toEqual(["db"]);
    expect(into("topic")).toEqual(["publisher"]);
    expect(into("consumer")).toEqual(["topic"]);
    expect(into("serving")).toEqual(["consumer"]);
    expect(into("status")).toEqual(["serving"]);
    expect(into("ops")).toEqual(["status"]);
    expect(into("monitor")).toEqual(["topic"]);
  });

  it("uses no filler words", () => {
    expect(flat(page())).not.toMatch(/\b(real|quiet|quietly)\b/i);
  });
});
