// F6 page parts: what the reader sees, against values worked by hand from the run (content/claims/f6.md):
// card-2542's seven rows on day 1 and its fraud payment at 00:53:33; 12,533 day-1 payments, 397 of them fraud;
// three training joins scored on day 1 and on what the store served on day 2; the serving log of days 2 and 3.
// The printed SQL and Python are compared with the files the run used.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { placeTiers } from "@/components/preview/layout";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/feature-stores-point-in-time";
import { Card, FeatureCode, Leak, Sizing, Skew, ThreeJoins, TRAINING } from "@/components/stages/feature-stores-point-in-time/data";
import { STEPS } from "@/components/stages/feature-stores-point-in-time/scenes";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import curriculum from "@/generated/curriculum.json";
import { stripSqlComments } from "@/lib/sql";
import { PlayerProvider } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "feature-stores-point-in-time";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/concepts/${SLUG}.mdx`);
const plain = () => page().replace(/`/g, "").replace(/\*\*/g, "");

function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}

describe("Feature stores and point-in-time correctness", () => {
  it("is registered as a concept page in the platform track, linked both ways with enrichment joins", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect(entry.kind).toBe("concept");
    expect(curriculum.topics.find((t) => t.slug === SLUG)?.track).toBe("platform");
    expect(entry.related).toContain("enrichment-joins");
    expect(pages.find((p) => p.slug === "enrichment-joins")!.related).toContain(SLUG);
    expect(page()).toContain("](/concepts/enrichment-joins/)");
    expect(read("../../src/content/concepts/enrichment-joins.mdx")).toContain(`](/concepts/${SLUG}/)`);
    expect(read("../../src/content/questions/payment-fraud-signals.mdx")).toContain(`](/concepts/${SLUG}/)`);
  });

  // W16: what a reader copies is what the run executed. Any drift between the page and the file fails here.
  it("prints every SQL card exactly as the run's file holds it, less comments", () => {
    const [, ...split] = read("../../../sql/patterns/f6/cards.sql").split(/^-- step: (\w+)\n/m);
    const file = new Map<string, string>();
    for (let i = 0; i < split.length; i += 2) file.set(split[i], split[i + 1].trimEnd());
    const printed = [...page().matchAll(/<Card step="(\w+)"/g)].map((m) => m[1]);
    expect(printed).toEqual(["schema", "materialize", "latest_value", "feast_default", "as_of_event", "last_written", "as_of_created", "skew_check", "freshness"]);
    expect([...file.keys()]).toEqual(printed);
    for (const step of printed) {
      const { container, unmount } = render(<Card step={step} />);
      const shown = [...container.querySelectorAll("pre code > span")].map((line) => line.textContent).join("\n");
      expect(shown, step).toBe(stripSqlComments(file.get(step)!));
      unmount();
    }
    expect(page()).not.toContain("```");
  });

  it("prints the Python as the run's module holds it", () => {
    const source = read("../../../src/sdde/feature_store.py");
    const want = source.split("# code: start\n")[1].split("# code: end")[0].trimEnd();
    const { container } = render(<FeatureCode />);
    const shown = [...container.querySelectorAll("pre code > span")].map((line) => line.textContent).join("\n");
    expect(shown).toBe(want);
    for (const name of ["def window_counts", "class OnlineStore", "def write", "def read"]) expect(shown).toContain(name);
  });

  it("cites only cards in its registry entry, and lists at most 10 of them in Deep dive", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(15);
    expect(entry.cards.slice(0, used.length)).toEqual(used);
    const dive = DEEP_DIVE[SLUG];
    expect(dive.length).toBeGreaterThan(0);
    expect(dive.length).toBeLessThanOrEqual(10);
    for (const [card] of dive) expect(entry.cards, card).toContain(card);
    for (const node of arch[SLUG].nodes) for (const card of node.cards) expect(entry.cards, card).toContain(card);
  });

  it("walks the card's rows through three joins, the store's read, the TTL and midnight", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="f6" trace={trace}>
        <StepControls playerId="f6" />
        {stage}
      </PlayerProvider>,
    );
    const answers = () => [...container.querySelectorAll("[data-answer] text")].map((e) => e.textContent);
    const lit = () => [...container.querySelectorAll("[data-row][data-lit]")].map((e) => e.getAttribute("data-row"));
    const written = () => container.querySelectorAll("[data-row][data-written]").length;
    const store = () => container.querySelector("[data-store-value]")!.textContent;
    const payment = () => container.querySelector("[data-payment] text")?.textContent ?? null;
    const WAIT = ["latest value: waiting", "as of event time: waiting", "as of created time: waiting"];
    const ALL = ["latest value: 7 (row of 00:54:49)", "as of event time: 3 (row of 00:53:21)", "as of created time: 2 (row of 00:52:57)"];
    expect(answers()).toEqual(WAIT);
    expect(container.querySelectorAll("[data-row]")).toHaveLength(7);

    // [answers, lit row, rows written by the drawing's time, store line, payment label]
    const want: [string[], string[], number, string, string | null][] = [
      [WAIT, [], 7, "7 (row of 00:54:49)", null],
      [WAIT, [], 7, "7 (row of 00:54:49)", "payment 00:53:33, fraud"],
      [[ALL[0], ...WAIT.slice(1)], ["00:54:49"], 7, "7 (row of 00:54:49)", "payment 00:53:33, fraud"],
      [[ALL[0], ALL[1], WAIT[2]], ["00:53:21"], 7, "7 (row of 00:54:49)", "payment 00:53:33, fraud"],
      [ALL, ["00:52:57"], 7, "7 (row of 00:54:49)", "payment 00:53:33, fraud"],
      // At 00:53:33 only the rows written by then (00:52:36 and 00:53:07) are in the store; the store keeps the newer
      // event time of the two.
      [ALL, ["00:52:57"], 2, "2 (row of 00:52:57)", "payment 00:53:33, fraud"],
      // 00:54:49 + 10 minutes = 01:04:49.
      [WAIT, ["00:54:49"], 7, "0: the row of 00:54:49 is past the TTL", null],
      [WAIT, ["00:54:49"], 7, "7 (row of 00:54:49)", null],
    ];
    expect(want).toHaveLength(STEPS.length);
    want.forEach(([a, l, w, s, p], i) => {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(answers(), `step ${i + 1}`).toEqual(a);
      expect(lit(), `step ${i + 1}`).toEqual(l);
      expect(written(), `step ${i + 1}`).toBe(w);
      expect(store(), `step ${i + 1}`).toBe(s);
      expect(payment(), `step ${i + 1}`).toBe(p);
    });
    expect(trace.steps.map((s) => s.phase)).toEqual(["rows", "rows", "join", "join", "join", "serve", "serve", "copy"]);
  });

  it("captions each step with the run's own values", () => {
    expect(STEPS.map((s) => s.text)).toEqual([
      // 00:53:21 is written at 00:54:06, after 00:53:33's row (00:53:51).
      "card-2542 pays 7 times from 00:52:30 to 00:54:49. Each row reaches the online store 6.2 to 45 seconds later, and the row of 00:53:21 lands after the row of 00:53:33.",
      "The payment at 00:53:33 was fraud. Training needs the count the model saw when it scored it.",
      // 00:54:49 - 00:53:33 = 76 seconds.
      "The store at midnight gives 7, from a row 76 seconds after the payment. The label leaks into the feature.",
      "Event time gives 3, from 00:53:21. That row reached the store at 00:54:06, after the payment was scored.",
      "Of the rows in the store at 00:53:33, the newest by event time is from 00:52:57, written at 00:53:07: 2.",
      "At 00:53:33 the store held 2 for card-2542. The model got the as-of-created answer.",
      "The store keeps 7 until a newer row comes. A read after 01:04:49 is past the 10-minute TTL and gets 0.",
      "Offline: all 12,533 rows of day 1. Online: one per card, 3,645 keys; card-2542's is 7.",
    ]);
  });

  it("tabulates the joins, the leak, the skew and the sizing", () => {
    render(
      <>
        <ThreeJoins />
        <Leak />
        <Skew />
        <Sizing />
      </>,
    );
    expect(rows("card-2542, payment at 00:53:33")).toEqual([
      ["latest value", "7", "00:54:49, 00:55:07"],
      ["as of event time", "3", "00:53:21, 00:54:06"],
      ["as of created time", "2", "00:52:57, 00:53:07"],
    ]);
    expect(rows("Trained on day 1, scored on day 2")).toEqual([
      ["latest value", "0.995, count ≥ 4", "72.2%, 89.4%", "98.8%, 21.6%"],
      ["as of event time", "0.854, count ≥ 2", "68.0%, 59.9%", "66.3%, 57.2%"],
      ["as of created time", "0.839, count ≥ 2", "67.3%, 57.9%", "66.3%, 57.2%"],
    ]);
    // Feast's default join is in the text, from the same run.
    expect([TRAINING.feast.auc, TRAINING.feast.rule.k, TRAINING.feast.served.recall]).toEqual([0.855, 3, 0.369]);
    // 4,730 / 6,153 = 76.9%.
    expect(rows("Logged reads that differ from the join, by version")).toEqual([
      ["1", "18,444", "0, 0.0%"],
      ["2", "6,153", "4,730, 76.9%"],
    ]);
    // 20,000,000 x 180 = 3,600,000,000 rows x 36 B = 129.6 GB; 30,000,000 x 100 B = 3.0 GB; 20,000,000 / 86,400 = 231;
    // 30,000,000 / 5,000 = 6,000 s = 1.7 h; 3,600,000,000 / 5,000 = 720,000 s = 8.3 days.
    expect(rows("One feature at card scale")).toEqual([
      ["Offline, 180 days", "3.6 billion", "129.6 GB"],
      ["Online", "30 million", "3.0 GB"],
      ["Live writes", "", "231 a second"],
      ["Online load, newest", "30 million", "1.7 hours"],
      ["Online load, all", "3.6 billion", "8.3 days"],
    ]);
    for (const table of screen.getAllByRole("table")) expect(table.querySelectorAll("tbody tr").length).toBeLessThanOrEqual(5);
  });

  it("types the run's outcomes and the arithmetic into the text", () => {
    const text = plain();
    for (const said of [
      "4,000 cards over three days", "12,533 payments, and 397 are fraud", "12 seconds or less for half the rows, 180 for the slowest",
      "00:54:49, 76 seconds after the payment", "count to 7", "gets 3, from the payment of 00:53:21", "00:54:06, 33 seconds after",
      "the newest by event time is from 00:52:57, with a count of 2", "averaged a count of 5.34 against 1.39", "the AUC was 0.995",
      "count ≥ 4", "89.4%", "caught 21.6%", "promised 57.9% and caught 57.2%", "AUC of 0.839 equals the served one", "on 37 payments", "AUC of 0.854",
      "AUC 0.855, \"count ≥ 3\", and 36.9% of day 2's fraud caught, not 57.2%",
      "61 landed after the card's next row, card-2542's 00:53:21 among them", "13:00 to 14:00, 544 old rows", "On 14 day-1 payments",
      "card-2141 at 04:08:43", "was from 04:07:19, count 2", "The store held 3, from 04:07:49, written at 04:07:54",
      "card-2685 at 14:01:54", "replayed 13:04:54, past the TTL: 0", "The store held 1, from 13:54:04",
      "held 3,645 keys", "Day 1 wrote 12,533 rows offline", "3,543 of 3,997 cards", "all 18,444 reads", "4,730 of 6,153 reads, 76.9%",
      "36,858 of 37,130 rows made it, 99.3%", "median took 11.9 seconds, the 99th percentile 59.7 and the slowest 179.8",
      "served 0 on 187 of 195 reads", "flagged none of 10 fraud payments", "at most 79 seconds on day 2 without the stop", "as all 10 did",
      "3.6 billion rows", "60 seconds", "refused all 3,997", "97.8% of day 2's rows",
    ]) {
      expect(text, said).toContain(said);
    }
    // 36,858 / 37,130 = 99.27%; 4,730 / 6,153 = 76.87%; 59.705 rounds to 60; 12,008 / 12,274 = 97.83%.
    expect(((36858 / 37130) * 100).toFixed(1)).toBe("99.3");
    expect(((12008 / 12274) * 100).toFixed(1)).toBe("97.8");
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    expect(page().match(/^## /gm)!.length).toBeLessThanOrEqual(7);
    expect(page()).not.toContain("<sup");
  });

  it("works the practice answers", () => {
    const text = plain();
    // Counts of (t - 10 min, t]: 10:00 -> 1, 10:05 -> 2, 10:09 -> 3 (tests/test_patterns_f6.py checks window_counts).
    expect(text).toContain("10:05:00 count 2, stored 10:05:40; 10:09:00 count 3.");
    expect(text).toContain("Latest value: 3, from 10:09, after the label. As of event time: 2, from 10:05:00. As of created time: 1, because the 10:05 row reached the store 20 seconds after the label.");
    // 10:20:00 - 10:09:00 = 11 minutes.
    expect(text).toContain("0, because the 10:09 row is 11 minutes old, past the TTL.");
    expect((90 * 10_000_000) / 2_000).toBe(450_000);
    expect((450_000 / 86_400).toFixed(1)).toBe("5.2");
    expect(Math.round(5_000_000 / 2_000 / 60)).toBe(42);
    expect(text).toContain("900,000,000 ÷ 2,000 = 450,000 seconds, about 5.2 days. Newest only: 5,000,000 ÷ 2,000 = 2,500 seconds, about 42 minutes.");
    expect(text).toContain("600 ÷ 5,000 = 12%");
  });

  it("shows the two ideas and the production board", () => {
    expect(parts().lede).toContain("the feature value the model could have read");
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["The latest value leaks", "One feature, two stores", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const node of arch[SLUG].nodes) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    }
  });

  it("draws each writer of the production board", () => {
    const topic = arch[SLUG];
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(into("online")).toEqual(["backfill", "flink"]);
    expect(into("offline")).toEqual(["flink"]);
    expect(into("log")).toEqual(["api"]);
    expect(into("training")).toEqual(["offline"]);
    expect(into("check")).toEqual(["log", "offline"]);
    // Training never reads the online store: that is the latest-value join.
    expect(topic.edges.filter((e) => e.from === "online").map((e) => e.to)).toEqual(["api"]);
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
