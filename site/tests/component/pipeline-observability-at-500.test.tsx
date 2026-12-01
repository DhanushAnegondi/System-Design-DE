// G14 page parts against values worked out by hand from content/claims/g14.md. The tables and the stage read the DuckDB run
// in data/pipeline-observability-at-500; the sizes are arithmetic from assumed inputs; the printed SQL is compared with the files.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import parts from "@/components/stages/pipeline-observability-at-500";
import * as data from "@/components/stages/pipeline-observability-at-500/data";
import { lateNotices, mayBeLate, pages as pagesADay, periodsADay, runRowsAYear } from "@/components/stages/pipeline-observability-at-500/rules";
import { CAPTIONS, FRAMES, trace } from "@/components/stages/pipeline-observability-at-500/scenes";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { placeTiers } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "pipeline-observability-at-500";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

// Through a variable: Vite rewrites a `new URL` written in place into an asset address.
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/questions/${SLUG}.mdx`);
const plain = () => page().replace(/<Cite [^>]*\/>/g, "").replace(/[`*]/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
const sqlFile = (name: string) => read(`../../../sql/${SLUG}/${name}.sql`);

const cells = (name: RegExp) =>
  [...screen.getByRole("table", { name }).querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));

describe("observability for 500 pipelines", () => {
  it("is registered as a 25 minute docs question that cites only listed cards, in the body and in deep dive", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect([entry.kind, entry.evidence]).toEqual(["question", "docs"]);
    expect(entry.kind === "question" && entry.minutes).toBe(25);
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    // On conflict (2 ids), the cycle guard, the primary key, the partial index and Read Committed with its wait and recheck (3 ids): 8. The tool-report cards are links to the neighbour pages.
    expect(used).toHaveLength(8);
    for (const id of used) expect(entry.cards, id).toContain(id);
    // Every listed card backs a sentence in the body, a board node or the deep dive.
    const onBoard = arch[SLUG].nodes.flatMap((n) => n.cards ?? []);
    for (const id of entry.cards) expect([...used, ...onBoard, ...DEEP_DIVE[SLUG].map(([card]) => card)], id).toContain(id);
    expect(DEEP_DIVE[SLUG].length).toBeGreaterThan(3);
    expect(DEEP_DIVE[SLUG].length).toBeLessThanOrEqual(10);
    for (const [id] of DEEP_DIVE[SLUG]) expect(entry.cards, id).toContain(id);
  });

  // 400 x 24 + 100 = 9,700; x 365 = 3,540,500; x 1.1 = 3,894,550; 9,700 / 200 = 48.5; 48.5 x 60 / 500 = 5.82. Ten times for 5,000.
  it("works out the periods, the run rows and the notices of 500 and 5,000 pipelines", () => {
    expect(periodsADay(400, 100)).toBe(9_700);
    expect(runRowsAYear(9_700, 1.1)).toBe(3_894_550);
    expect(lateNotices(9_700)).toBe(48.5);
    expect(pagesADay(48.5, 60, 500)).toBeCloseTo(5.82, 10);
    render(
      <>
        <data.Size />
        <data.Scale />
      </>,
    );
    expect(cells(/Estimated, assuming 400 hourly/)).toEqual([
      ["Periods due a day", "9,700"],
      ["Periods due a year", "3,540,500"],
      ["Run rows a year", "3,894,550"],
      ["Late periods a day, one cause each", "48.5"],
      ["Of those, paging a day", "about 6"],
    ]);
    expect(cells(/at 500 and at 5,000/)).toEqual([
      ["Periods due a day", "9,700", "97,000"],
      ["Run rows a year", "3,894,550", "38,945,500"],
      ["Late periods a day", "48.5", "485"],
      ["Paging a day", "about 6", "about 58"],
    ]);
  });

  // 720 x 0.99 = 712.8, so 713 on time and 7 late; 30 x 0.99 = 29.7, so 30 on time and none late; 29 / 30 = 96.7%.
  it("sets what a 99% objective allows, hourly and daily", () => {
    expect([mayBeLate(720, 0.99), mayBeLate(30, 0.99), mayBeLate(30, 29 / 30)]).toEqual([7, 0, 1]);
    render(<data.Slo />);
    expect(cells(/30 day window/)).toEqual([
      ["Hourly, 99%", "720", "713", "7"],
      ["Daily, 99%", "30", "30", "0"],
      ["Daily, 29 of 30 (96.7%)", "30", "29", "1"],
    ]);
  });

  // The night, from the run: 13 late periods at 00:30 growing by 13 an hour to 78 at 05:30, always one root.
  it("walks the night in seven steps with the changed boxes in the accent border", () => {
    const { container } = render(<>{parts().top}</>);
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Interactive" })));
    const box = (id: string) => container.querySelector(`[data-box="${id}"]`)!;
    const dd = (id: string) => [...box(id).querySelectorAll("dd")].map((d) => d.textContent);
    const lit = () => ["late", "roots", "sent"].filter((id) => box(id).className.includes("border-accent"));
    const expected = [
      [["-", "-", "-"], ["-", "-", "-"], ["-", "-", "-"], []],
      [["00:30", "13", "13"], ["rides_raw", "1", "1"], ["1 page", "1", "0"], ["late", "roots", "sent"]],
      [["01:30", "26", "13"], ["rides_raw", "1", "1"], ["nothing", "1", "0"], ["late", "sent"]],
      [["03:30", "52", "13"], ["rides_raw", "1", "1"], ["nothing", "1", "0"], ["late"]],
      [["05:30", "78", "13"], ["rides_raw", "1", "1"], ["nothing", "1", "0"], ["late"]],
      [["05:41", "72", "12"], ["none", "-", "0"], ["nothing", "1", "0"], ["late", "roots"]],
      [["06:09", "73", "13"], ["none", "-", "0"], ["nothing", "1", "0"], ["late"]],
      [["06:11", "73", "13"], ["12 dependents", "1 to 3", "12"], ["1 page, 11 tickets", "2", "11"], ["late", "roots", "sent"]],
    ] as const;
    let at = 0;
    for (const [late, roots, sent, marked] of expected) {
      if (at > 0) fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect([dd("late"), dd("roots"), dd("sent")], `step ${at}`).toEqual([late, roots, sent]);
      expect(lit(), `step ${at}`).toEqual(marked);
      at += 1;
    }
    expect(trace.steps).toHaveLength(7);
    expect(FRAMES).toHaveLength(8);
  });

  it("words each caption in one short line, with the peak and the settled step", () => {
    expect(CAPTIONS[0]).toBe("00:30. 13 late periods, one root: rides_raw, page tier 1. The ingest team is paged.");
    expect(CAPTIONS[3]).toBe("05:30. 78 late periods in 13 pipelines are one alert, for rides_raw.");
    expect(CAPTIONS[4]).toBe("rides_raw delivers at 05:40. At 05:41 no root is left and the alert closes.");
    expect(CAPTIONS[6]).toBe("06:11. Dependents still late are roots: 12 alerts, and fares_hourly pages finance.");
    expect(trace.phases.map((p) => p.label)).toEqual(["The night", "Delivery", "Hold ends"]);
    // MI-3: a caption is at most 90 characters, so it fits 3 lines on a phone.
    for (const said of CAPTIONS) expect(said.length, said).toBeLessThanOrEqual(90);
  });

  it("shows the root of the night and the passes after it delivers, with and without the hold", () => {
    render(
      <>
        <data.RootsRow />
        <data.Hold />
      </>,
    );
    expect(cells(/roots query at 05:30/)).toEqual([["rides_raw", "ingest", "1", "23:00", "6"]]);
    expect(cells(/30 minute hold/)).toEqual([
      ["05:41, 1 minute after", "0", "the alert for rides_raw closes as recovered"],
      ["06:09, 29 minutes after", "0", "nothing is sent"],
      ["06:11, 31 minutes after", "12", "12 alerts open, and fares_hourly pages finance"],
      ["05:41 with no hold", "12", "12 alerts open at once, before any dependent could re-run"],
    ]);
  });

  it("lists the tables, the choices and the edge cases of the run", () => {
    render(
      <>
        <data.Tables />
        <data.Choices />
        <data.RoutingChoices />
        <data.Cases />
      </>,
    );
    expect(cells(/tables of the registry/).map((r) => r[0])).toEqual(["pipelines", "dependencies", "expectations", "runs", "alerts"]);
    expect(cells(/Where the alerts come from/).map((r) => r[0])).toHaveLength(4);
    expect(cells(/Who is paged/).map((r) => r[0])).toEqual(["By everything that depends on it (ours)", "Only when a tier 1 pipeline is itself late"]);
    const rows = cells(/edge cases/);
    expect(rows).toHaveLength(5);
    expect(rows[0]).toEqual(["A cycle of A, B, C", "each member is listed once, page tiers are still written, and a cycle of late pipelines has no root"]);
    expect(rows[1][1]).toBe("57 rows, then 0; an hour later 1");
    expect(rows[4][1]).toBe("Not implemented Error: Creating partial indexes is not supported currently");
  });

  it("gives each of the six failures a way to notice and repair it", () => {
    const { container } = render(<data.Faults />);
    const rows = [...container.querySelectorAll("details")].map((d) => [d.querySelector("summary")!.textContent, ...[...d.querySelectorAll("p")].map((p) => p.textContent!)]);
    expect(rows).toHaveLength(6);
    for (const [what, notice, repair] of rows) {
      expect(what).toBeTruthy();
      expect(notice).toMatch(/^You notice: \S/);
      expect(repair).toMatch(/^Repair: \S/);
    }
    expect(rows[0][1]).toContain("36 hours after the stop");
    expect(rows[0][2]).toContain("first day of the gap");
    expect(rows[4][2]).toContain("do not close the incident on the root alone");
    expect(rows[0][2]).toContain("a mark for a period with no row changed nothing");
    // The generator writes every period of the current day, so a reactivated pipeline owes today's earlier periods at once.
    expect(rows[5][2]).toContain("delete its undelivered rows from earlier days");
    expect(rows[5][2]).toContain("the generator writes every period of the current day");
  });

  it("prints each SQL file as written, without its comments", () => {
    const blocks = {
      schema: ["SchemaSql", data.SchemaSql], partial_index_pg: ["PartialIndexSql", data.PartialIndexSql], deliver: ["DeliverSql", data.DeliverSql], generate: ["GenerateSql", data.GenerateSql],
      page_tier: ["PageTierSql", data.PageTierSql], roots: ["RootsSql", data.RootsSql], slo: ["SloSql", data.SloSql], unwatched: ["UnwatchedSql", data.UnwatchedSql],
      cycles: ["CyclesSql", data.CyclesSql], deadlines: ["DeadlineSql", data.DeadlineSql],
    } as const;
    for (const [name, [tag, Block]] of Object.entries(blocks)) {
      render(<Block />);
      const shown = document.querySelector("[data-code-card]")!.textContent!;
      const lines = sqlFile(name).split("\n").filter((l) => l.trim() && !l.startsWith("--"));
      expect(lines.length, name).toBeGreaterThan(0);
      for (const line of lines) expect(shown, `${name}: ${line}`).toContain(line.trim());
      expect(shown, name).not.toContain("--");
      expect(page(), name).toContain(`<${tag} />`);
      cleanup();
    }
  });

  it("states each promise with its condition and names the settings", () => {
    const text = plain();
    for (const said of [
      "write what you expect before it happens", "same-span edges only", "ON CONFLICT DO NOTHING", "never touches a delivered one", "treats missing data as breaching",
      "Page tier 1 pages the root's team", "Page tiers 2 and 3 open a ticket", "Delivered means published", "fails it publishes nothing and marks nothing", "Read Committed",
      "waits for the first transaction to commit or roll back", "a false alarm, never a silent miss", "later than the publish itself", "unique and not null", "No alert history is kept",
      "30 minutes after that input delivers late", "held for 30 minutes", "no later than the tier 1 deadline", "recovered, merged", "retired", "12 hours ahead",
      "Both walks here use UNION", "A crash between publish and mark shows the period late", "A pipeline added or set active during a day owes", "A root is the first late pipeline in a chain","equal due times pass", "On time is not correct", "set 29 of 30", "partial index", "printed as PostgreSQL DDL", "the limit is ownership and noise",
    ]) expect(text, said).toContain(said);
    expect(page()).not.toContain("```");
    expect(page()).not.toMatch(/\bquiet|\breal\b|â€”|time left/i);
    // At most 7 h2 including Practice (HI-4), Practice last.
    const h2 = page().match(/<h2 id="[^"]+">[^<]+<\/h2>/g)!;
    expect(h2).toHaveLength(7);
    expect(h2[6]).toContain("Practice");
  });

  it("gives self-contained practice with the sheet's answers and five follow-ups", () => {
    const text = plain();
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    expect(page().match(/<Reveal question="Follow-up:/g)).toHaveLength(5);
    for (const said of [
      "One alert, for A, with page tier 1, so it pages", "B may have been built on missing input", "29 of 30 is 96.7%", "For 8 more hours lateness still shows",
      "since 36 hours after the stop", "delivered at 05:50, on time", "changed nothing, because the mark was already set", "3 hours past its due time",
    ]) expect(text, said).toContain(said);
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
    expect(topic.nodes).toHaveLength(9);
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    // The jobs write the registry and the expectations, runs the marks; the evaluator reads them from the run database, which also holds the alerts.
    expect(into("db")).toEqual(["jobs", "runs"]);
    expect(into("evaluator")).toEqual(["db"]);
    expect(into("jobs")).toEqual(["registry"]);
    expect(into("runs")).toEqual(["scheduler"]);
    expect(into("chat")).toEqual(["alarm", "evaluator"]);
    expect(into("alarm")).toEqual(["evaluator"]);
    // Finance reads what the runs produce, not the run database.
    expect(into("finance")).toEqual(["runs"]);
    expect(topic.nodes.find((n) => n.id === "db")!.icon).toBe("postgres");
  });

  it.each([false, true])("crosses no wire with another, narrow=%s", (narrow) => {
    const topic = arch[SLUG];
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
  });
});


