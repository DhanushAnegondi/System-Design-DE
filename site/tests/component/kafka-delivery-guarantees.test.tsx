// C2 page parts: what the reader sees, against values worked out by hand from content/claims/c2.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/kafka-delivery-guarantees";
import { Failures, FollowUps, Sizes, WhereFrom } from "@/components/stages/kafka-delivery-guarantees/data";
import { catchUp, fareIds, locate, redone } from "@/components/stages/kafka-delivery-guarantees/rules";
import { placeTiers } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "kafka-delivery-guarantees";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const mdx = () => readFileSync(join(process.cwd(), `src/content/concepts/${SLUG}.mdx`), "utf-8");
const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));

describe("kafka delivery guarantees", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("computes the sheet's hand checks", () => {
    expect(redone(1000, 5)).toBe(5000);
    expect(redone(10_000, 5)).toBe(50_000);
    expect(fareIds(200)).toBe(17_280_000);
    expect(fareIds(200, 7)).toBe(120_960_000);
  });

  it("locates the practice duplicates per fare", () => {
    expect(locate([["f1", 0, 10], ["f1", 0, 10], ["f2", 0, 11], ["f2", 0, 14], ["f3", 1, 3]])).toEqual({ charges: 3, readTwice: ["f1"], writtenTwice: ["f2"] });
    // The same offset number in another partition is another record.
    expect(locate([["f4", 0, 7], ["f4", 1, 7]])).toEqual({ charges: 1, readTwice: [], writtenTwice: ["f4"] });
    expect(locate([])).toEqual({ charges: 0, readTwice: [], writtenTwice: [] });
  });

  it("steps one fare through a lost reply and a crash to three deliveries and one charge", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="c2" trace={trace}>
        <StepControls playerId="c2" />
        {stage}
      </PlayerProvider>,
    );
    const read = (what: string) => container.querySelector(`[data-${what}]`)!.textContent;
    const rows = () => [...container.querySelectorAll("[data-delivery]")].map((r) => r.textContent);
    const now = () => [read("log"), read("writer"), read("charges"), read("unkeyed")];
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    const empty = ["empty", "waiting", "0 charges", "0 charges"];
    expect(now()).toEqual(empty);
    next();
    expect(now()).toEqual(["offset 40", "waiting", "0 charges", "0 charges"]);
    next();
    expect(now()).toEqual(["offset 40, offset 41", "waiting", "0 charges", "0 charges"]);
    expect(rows()).toEqual(["no delivery yet"]);
    next();
    expect(now()).toEqual(["offset 40, offset 41", "stored offset 40", "1 charge of 350 cents", "1 charge"]);
    next();
    expect(read("writer")).toBe("crashed before committing");
    expect(rows()).toEqual(["f7 at offset 40"]);
    next();
    expect(rows()).toEqual(["f7 at offset 40", "f7 at offset 40 (read twice)"]);
    expect([read("charges"), read("unkeyed")]).toEqual(["1 charge of 350 cents", "2 charges"]);
    next();
    expect(rows()).toEqual(["f7 at offset 40", "f7 at offset 40 (read twice)", "f7 at offset 41 (written twice)"]);
    expect([read("charges"), read("unkeyed")]).toEqual(["1 charge of 350 cents", "3 charges"]);
    expect(body()).toMatch(/simulated/);
  });

  it("shows the diagnosis table, both sizes, five failures and four follow-ups", () => {
    render(<><WhereFrom /><Sizes /></>);
    const rows = document.querySelectorAll("tbody tr");
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThanOrEqual(5);
    for (const words of ["Same offset twice", "consumer side", "Different offsets", "producer side or upstream", "Different partitions", "partition count", "not recreated", "5,000", "50,000", "17,280,000", "120,960,000", "assum"]) {
      expect(body(), words).toContain(words);
    }
    cleanup();
    render(<Failures />);
    expect(asked()).toHaveLength(5);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(4);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
  });

  it("keeps the sheet's narrowed promises and settings", () => {
    const text = mdx();
    for (const words of [
      "`acks`",
      "`enable.idempotence`",
      "`ConfigException`",
      "one producer session",
      "`delivery.timeout.ms`",
      "does not prove",
      "`min.insync.replicas`",
      "at least one in-sync replica stays alive",
      "`unclean.leader.election.enable`",
      "168 hours",
      "`enable.auto.commit`",
      "stores each batch in one database transaction",
      "records it cannot read are handled further down",
      "never past a gap",
      "`auto.offset.reset`",
      "do not come back",
      "`isolation.level`",
      "`ON CONFLICT DO NOTHING`",
      "held for a person",
      "does not show that the first one stored was the right one",
      "30 days",
      "every record of a batch is unreadable",
      "not a ceiling",
      "Kafka transaction",
    ]) expect(text, words).toContain(words);
    expect(text).not.toMatch(/```|scripts\/|\.py\b|as you saw|the run above|\breal\b|\bquiet(ly)?\b/i);
    expect(text.match(/^## /gm)!.length).toBeGreaterThan(0);
    expect(text.match(/^## /gm)!.length).toBeLessThanOrEqual(7);
  });

  it("gives five self-contained practice questions with the sheet's answers", () => {
    const practice = mdx().split('data-section="practice"')[1];
    expect(practice.match(/<Reveal question=/g)).toHaveLength(5);
    for (const words of ["20 minutes", "starts empty", "(f2, 0, 14)", "not recreated", "3 charges", "read twice", "written twice", "Not necessarily any", "400 cents", "held for a person", "outbox comparison"]) {
      expect(practice, words).toContain(words);
    }
  });

  it("draws three steps and a production board of ten parts with each writer", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["Producer", "Broker", "Writer and ledger"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    expect(nodes).toHaveLength(10);
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    expect(nodes.find((n) => n.id === "topic")?.icon).toBe("kafka");
    expect(edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(
      ["service>db", "db>dispatcher", "dispatcher>topic", "topic>writer", "writer>ledger", "ledger>billing", "billing>rider", "db>monitor", "ledger>monitor", "monitor>alert", "writer>alert"].sort(),
    );
    for (const node of nodes) expect(node.job.length, node.name).toBeLessThanOrEqual(170);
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

  it("says which limit binds at ten times the rate", () => {
    // 36,000,000 records of a one hour stop, over 12,000 - 10,000 spare writes a second.
    expect(catchUp(36_000_000, 12_000, 10_000)).toBe(18_000);
    expect(catchUp(50_000, 12_000, 10_000)).toBe(25);
    render(<Sizes />);
    for (const words of ["12,000", "25 seconds", "36,000,000", "5 hours", "ledger write rate binds first", "7 days"]) expect(body(), words).toContain(words);
  });

  it("names both commits, states each practice rule, expands no short form on the board and marks it with no data label", () => {
    render(<Failures />);
    expect(asked().map((f) => f.question)).toContain("The writer crashes after the database commit, before the position commit");
    const practice = mdx().split('data-section="practice"')[1];
    const question = (n: number) => practice.match(new RegExp(`question="(${n}\\. [^"]+)"`))![1];
    expect(question(4)).toContain("held for review");
    expect(question(5)).toContain("outbox for 30 days");
    expect(arch[SLUG].nodes.map((node) => node.name).join()).not.toContain("API");
    cleanup();
    render(<>{parts().boards}</>);
    expect(body()).toContain("Writer and ledger");
    expect(body()).not.toMatch(/simulated/);
  });

  it("links to the pages that own the neighbouring topics", () => {
    for (const slug of ["kafka-partitions-offsets-groups", "transactional-writes", "errors-and-replay", "ordered-delivery"]) {
      expect(mdx(), slug).toContain(`](/concepts/${slug}/)`);
    }
  });
});
