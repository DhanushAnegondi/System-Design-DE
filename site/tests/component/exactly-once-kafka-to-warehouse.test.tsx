// G6 page parts: what the reader sees, against values worked out by hand from content/claims/g6.md.
// Docs only: nothing is run, so the numbers are arithmetic from assumed inputs and the stage an illustration of our rules.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import parts from "@/components/stages/exactly-once-kafka-to-warehouse";
import { Boundaries, Choice, Faults, Load, Tables } from "@/components/stages/exactly-once-kafka-to-warehouse/data";
import { SIZES, state, STEPS } from "@/components/stages/exactly-once-kafka-to-warehouse/rules";
import { trace } from "@/components/stages/exactly-once-kafka-to-warehouse/scenes";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { placeTiers } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { small } from "@/content/arch/exactly-once-kafka-to-warehouse";
import { pages } from "@/content/registry";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "exactly-once-kafka-to-warehouse";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

// Through a variable: Vite rewrites a `new URL` written in place into an asset address.
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/questions/${SLUG}.mdx`);
const plain = () => page().replace(/<Cite [^>]*\/>/g, "").replace(/[`*]/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");

const cells = (name: RegExp) =>
  [...screen.getByRole("table", { name }).querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));

describe("kafka to warehouse", () => {
  it("is registered as a 35 minute docs question that cites only listed cards, in the body and in deep dive", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect([entry.kind, entry.evidence]).toEqual(["question", "docs"]);
    expect(entry.kind === "question" && entry.minutes).toBe(35);
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    expect(used.length).toBeGreaterThan(20);
    for (const id of used) expect(entry.cards, id).toContain(id);
    expect(DEEP_DIVE[SLUG].length).toBeGreaterThan(3);
    expect(DEEP_DIVE[SLUG].length).toBeLessThanOrEqual(10);
    for (const [id] of DEEP_DIVE[SLUG]) expect(entry.cards, id).toContain(id);
  });

  it("computes the retention volume, the backlog and the catch-up", () => {
    // 500 a second x 604,800 s = 302.4 million records; x 1,000 bytes = 302.4 GB. 500 x 21,600 s = 10.8 million;
    // 10.8 million / (2,000 - 500) = 7,200 s.
    expect(SIZES).toEqual({ records: 302_400_000, bytes: 302_400_000_000, backlog: 10_800_000, catchUpSeconds: 7_200 });
    render(<Load />);
    expect(cells(/500 events a second of 1,000 bytes/).map((r) => r[1])).toEqual(["302.4", "302.4", "10.8", "2 hours"]);
    // The labels and the caption are built from the same constants, so each is pinned here.
    expect(cells(/6 hours down, 2,000 a second capacity/).map((r) => r[0])).toEqual([
      "Records in 168 hours, millions",
      "Their size in GB, uncompressed",
      "Backlog after the outage, millions",
      "Time to catch up",
    ]);
    // At 100 times: 50,000 x 604,800 s = 30,240,000,000 records, the 30.24 billion the scale text states.
    expect(SIZES.records * 100).toBe(30_240_000_000);
    expect(plain()).toContain("30.24 billion");
    expect(plain()).toContain("about 30.24 TB");
  });

  it("says the scene's restart step the same way under both token modes", () => {
    // Line 1 of scenes.ts: each caption holds with the token kept or lost, so it must not say the token was read.
    const caption = trace.steps[3].caption;
    expect(caption).toBe("The connector restarts and looks for the channel's token to choose where to resume.");
    expect(caption.length).toBeLessThanOrEqual(90);
  });

  // Partition 0. Offsets: 70 ev1 created v1 (20 euros), 71 ev2 paid v2, 72 ev1 resent, 73 ev3 refunded v3.
  // Steps: load 70, merge, load 71, crash and restart, load 72, merge, load 73, merge, replay from 70.
  it("walks order O-42 with the token kept: one copy each until the replay, and the order only moves forward", () => {
    const at = (n: number) => state("kept", n);
    expect(STEPS).toHaveLength(9);
    expect(Array.from({ length: 10 }, (_, n) => at(n).token)).toEqual([null, 70, 70, 71, 71, 72, 72, 73, 73, 73]);
    expect(Array.from({ length: 10 }, (_, n) => at(n).order)).toEqual([null, null, 1, 1, 1, 1, 2, 2, 3, 3]);
    expect(at(8).copies).toEqual([1, 1, 1, 1]);
    expect(at(9).copies).toEqual([2, 2, 2, 2]);
    expect(at(4).resume).toBe(72);
    // No order row yet is unknown, not zero. Paid is the only status that counts: 0, then 20 at version 2, then 0 again after the refund.
    expect(Array.from({ length: 10 }, (_, n) => at(n).revenue)).toEqual([null, null, 0, 0, 0, 0, 20, 20, 0, 0]);
  });

  it("walks the same order with the token lost: the re-read adds copies and the order is the same", () => {
    const at = (n: number) => state("lost", n);
    expect(at(3).copies).toEqual([1, 1, 0, 0]);
    expect(at(4).copies).toEqual([2, 2, 0, 0]);
    expect(at(4).resume).toBe(70);
    expect(at(9).copies).toEqual([3, 3, 2, 2]);
    expect(Array.from({ length: 10 }, (_, n) => at(n).order)).toEqual(Array.from({ length: 10 }, (_, n) => state("kept", n).order));
  });

  it("steps the stage, and the token switch changes what raw holds but not the order", () => {
    const { container } = render(<>{parts().top}</>);
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Interactive" })));
    const rows = () => [...container.querySelectorAll("[data-raw] li")].map((li) => li.lastElementChild!.textContent);
    const order = () => container.querySelector("[data-order]")!.textContent;
    expect(rows()).toEqual(["not yet", "not yet", "not yet", "not yet"]);
    expect(screen.getByRole("radio", { name: "Token kept", checked: true })).toBeTruthy();
    expect(container.textContent).toContain("Revenue readsno order yet");
    expect(container.textContent).toContain("Channel tokennone yet");
    expect(container.textContent).toContain("Restart reads fromno restart yet");
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole("button", { name: "next" }));
    expect(rows()).toEqual(["1 copy", "1 copy", "not yet", "not yet"]);
    // Kept: the token is 71, so the connector resumes at 72 and says so without a hedge.
    expect(container.textContent).toContain("Channel token71Restart reads from72");
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Token lost" })));
    expect(rows()).toEqual(["2 copies", "2 copies", "not yet", "not yet"]);
    // Lost: a restart from 70 is our assumption, so the screen hedges it.
    expect(container.textContent).toContain("Restart reads from70, if it starts over");
    expect(order()).toBe("version 1, created");
    for (let i = 0; i < 5; i++) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      // Step 7 is the second merge: the order is paid at version 2, so revenue is 20 euros.
      if (i === 2) expect(container.textContent).toContain("Revenue reads20 euros");
    }
    expect(order()).toBe("version 3, refunded");
    expect(container.textContent).toContain("Revenue reads0 euros");
  });

  it("states each boundary's promise, its break and its cover, and the three loading choices", () => {
    render(
      <>
        <Boundaries />
        <Choice />
      </>,
    );
    expect(cells(/boundary/i).map((r) => r[0])).toEqual(["Service to database", "Relay to Kafka", "Kafka to raw table", "Raw to orders", "Orders to report"]);
    expect(cells(/three ways/i).map((r) => r[0])).toEqual(["Snowflake connector", "Files, then Snowpipe or COPY", "Your own consumer"]);
  });

  it("keeps each table keyed and each failure with a sign and a repair", () => {
    render(
      <>
        <Tables />
        <Faults />
      </>,
    );
    expect(cells(/tables/).map((x) => x[0])).toEqual(["raw_orders", "orders", "applied_events, conflicts", "manifests", "day_status"]);
    const faults = [...document.querySelectorAll("[data-reveal] details")].map((d) => d.textContent!);
    expect(faults).toHaveLength(5);
    for (const fault of faults) expect(fault).toMatch(/You notice: .+Repair: .+/);
  });

  it("states each promise with its condition and names the settings", () => {
    const text = plain();
    for (const said of [
      "enable.idempotence", "acks=all", "min.insync.replicas", "isolation.level", "read_committed", "snowflake.validation", "errors.tolerance", "ERROR_LOGGING",
      "30 days", "168 hours", "14 days", "64 days", "outbox", "offset token", "channel", "within one session", "not proof", "not enforced", "conflict",
      "explicit transaction", "one instance", "recorded", "boundary", "provisional", "final", "Missing is unknown, not zero", "reopen", "old and new",
      "never read raw", "can still read final", "cancelled", "Elastic", "latest", "swap", "set aside",
      "could also skip rows", "errors are found asynchronously", "assumed both at peak and sustained", "50,000 a second",
    ]) expect(text.toLowerCase(), said).toContain(said.toLowerCase());
    expect(text).not.toMatch(/guaranteed exactly once|end-to-end exactly once is guaranteed/i);
    expect(text).not.toMatch(/Debezium/i);
    expect(page()).not.toContain("```");
    expect(page()).not.toContain("<CodeCard");
    expect(page()).not.toMatch(/\bquiet|\breal\b|—/i);
  });

  it("opens every h2 with one sentence", () => {
    const opens = page().split(/<h2 [^>]*>[^<]*<\/h2>/).slice(1).map((after) => after.trim().split("\n\n")[0]);
    expect(opens).toHaveLength(7);
    for (const open of opens) expect(open.replace(/`[^`]*`/g, "x").match(/[.?!](\s|$)/g), open).toHaveLength(1);
  });

  it("gives self-contained practice with the sheet's answers and five follow-ups", () => {
    const text = plain();
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(6);
    expect(page().match(/<Reveal question="Follow-up:/g)).toHaveLength(5);
    // 200 x 10,800 = 2,160,000; / (1,000 - 200) = 2,700 s.
    for (const said of ["at 541", "version 3", "does not", "error counts", "2,160,000", "45 minutes", "Only 03:00"]) expect(text, said).toContain(said);
  });

  it("opens on the idea board and offers the production and small setups", () => {
    window.history.replaceState(null, "", "/?view=static");
    const { container } = render(<>{parts().top}</>);
    expect(container.textContent).toContain("Try it: step to the end");
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Three promises", "Small setup", "In production"]);
    const drawn = (name: string) => {
      const tab = screen.getByRole("tab", { name });
      act(() => void fireEvent.click(tab));
      const panel = document.getElementById(tab.getAttribute("aria-controls")!)!;
      return within(panel).getByTestId("board-wide").querySelectorAll("path[data-wire]").length;
    };
    expect([drawn("In production"), drawn("Small setup")]).toEqual([arch[SLUG].edges.length, small.edges.length]);
    expect(small.nodes.map((n) => n.icon)).not.toContain("kafka");
  });

  it("draws each writer of the sheet's board", () => {
    for (const topic of [arch[SLUG], small]) {
      expect(archFaults(topic)).toEqual([]);
      expect(iconFaults(topic)).toEqual([]);
      const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
      expect(into("db")).toEqual(["service"]);
      expect(into("tables")).toEqual(["merge"]);
      expect(into("merge")).toEqual(["raw"]);
      expect(into("dash")).toEqual(["tables"]);
    }
    expect(arch[SLUG].nodes).toHaveLength(10);
    const into = (id: string) => arch[SLUG].edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(into("relay")).toEqual(["db"]);
    expect(into("topic")).toEqual(["relay"]);
    expect(into("sink")).toEqual(["topic"]);
    expect(into("raw")).toEqual(["sink"]);
    // Lag from the log, channel errors from the raw side, day status from the order tables.
    expect(into("monitor")).toEqual(["raw", "tables", "topic"]);
  });

  it("backs each node with a card of the page, and the monitor names the task alert the page promises", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    for (const topic of [arch[SLUG], small]) {
      for (const node of topic.nodes) for (const id of node.cards) expect(entry.cards, `${topic.slug} ${node.id}`).toContain(id);
      // The page alerts on a failed or suspended task, so the board's monitor must say it reads one.
      expect(topic.nodes.find((n) => n.id === "monitor")!.job).toContain("the merge task's state");
    }
    // No Kafka and no channel on the small board: its raw and monitor nodes rest on the bulk loading cards.
    const on = (id: string) => small.nodes.find((n) => n.id === id)!.cards;
    expect([on("raw"), on("copy"), on("monitor")]).toEqual([["snowflake--bulk-copy-from-files"], ["snowflake--bulk-copy-from-files"], ["snowflake--bulk-abort-default"]]);
  });

  it.each([false, true])("crosses no wire with another, narrow=%s", (narrow) => {
    for (const topic of [arch[SLUG], small]) {
      const lines = placeTiers(topic, narrow).edges.map(({ edge, points }) => ({ name: `${edge.from}>${edge.to}`, runs: points.slice(1).map((end, i) => [points[i], end] as const) }));
      expect(lines.length).toBe(topic.edges.length);
      // An upright run and a level run cross when each passes strictly inside the other's span.
      const between = (v: number, a: number, b: number) => v > Math.min(a, b) + 1 && v < Math.max(a, b) - 1;
      const crossed = lines.flatMap((a) =>
        lines.flatMap((b) =>
          a !== b && a.runs.some(([p, q]) => Math.abs(p[0] - q[0]) < 0.01 && b.runs.some(([r, s]) => Math.abs(r[1] - s[1]) < 0.01 && between(p[0], r[0], s[0]) && between(r[1], p[1], q[1])))
            ? [`${a.name} x ${b.name}`]
            : [],
        ),
      );
      expect(crossed, topic.slug).toEqual([]);
    }
  });
});
