// E4 page parts: what the reader sees, against values worked out by hand from content/claims/e4.md.
// Docs only: nothing is run, so the numbers are arithmetic from assumed inputs and the drawing is an illustration.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PhaseList } from "@/components/proto/readouts/phase-list";
import parts from "@/components/stages/warehouse-storage-pruning";
import { Breaks, Choices, Reads } from "@/components/stages/warehouse-storage-pruning/data";
import { SIZES } from "@/components/stages/warehouse-storage-pruning/rules";
import { MOMENTS } from "@/components/stages/warehouse-storage-pruning/scenes";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { placeTiers } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider, usePlayer, useStep } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "warehouse-storage-pruning";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

// Through a variable: Vite rewrites a `new URL` written in place into an asset address.
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/concepts/${SLUG}.mdx`);
const plain = () => page().replace(/<Cite [^>]*\/>/g, "").replace(/[`*]/g, "");

function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}

// The player's own controls, reduced to what the test needs: step on, and the caption the stage bar would show.
function Drive() {
  const step = useStep();
  const { next } = usePlayer();
  return (
    <>
      <button type="button" onClick={next}>on</button>
      <p data-caption="">{step?.caption}</p>
    </>
  );
}

describe("warehouse layout and pruning", () => {
  it("is registered as a docs concept that cites only listed cards, with the sheet's eight deep dive links", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect([entry.kind, entry.evidence]).toEqual(["concept", "docs"]);
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    expect(used.length).toBeGreaterThan(40);
    for (const id of used) expect(entry.cards, id).toContain(id);
    expect(DEEP_DIVE[SLUG]).toHaveLength(8);
    for (const [card] of DEEP_DIVE[SLUG]) expect(entry.cards, card).toContain(card);
  });

  it("computes the sheet's numbers from the assumed inputs", () => {
    expect(SIZES).toEqual({
      total: 10_000, // 2,000,000 MB / 200 MB
      days: 730,
      oneDay: 14, // 10,000 / 730 = 13.7
      thirtyDays: 411, // 300,000 / 730 = 410.96
      riderMB: 4, // 2,000,000 MB / 500,000
      ridersPerBlock: 50, // 200 / 4
      dailyGB: 2.74, // 2,000 / 730
      twiceTotal: 20_000, // 1,460 days of the same size
    });
    const { container } = render(<Reads />);
    expect(rows("Estimated, assuming equal days, 4 MB per rider and an ideal layout: micro-partitions scanned of 10,000")).toEqual([
      ["Load order", "about 14", "up to 10,000"],
      ["By rider", "up to 10,000", "1 or 2"],
      // 720 mixed-day micro-partitions in one even packing: 730 can become about 1,450.
      ["Date, then rider", "about 14, plus boundaries", "about 730 if no micro-partition mixes two days; mixed ones can add nearly as many"],
    ]);
    expect(container.querySelector("[data-simulated]")).not.toBeNull();
  });

  it("words each walkthrough step as an example of its own filter, true whatever filter the reader picks", () => {
    for (const { filter, title, caption } of MOMENTS) {
      if (filter === "none") continue;
      expect(title).toMatch(filter === "day" ? /^Example, one day:/ : /^Example, one rider:/);
      expect(caption).toMatch(filter === "day" ? /^For the day filter/ : /^For rider 120,000/);
    }
  });

  it("walks 6 drawn micro-partitions: day reads 2, rider 6, then rider 3 under date and rider", () => {
    const made = parts();
    const { container } = render(
      <PlayerProvider id="t" trace={made.trace}>
        {made.stage}
        <PhaseList />
        <Drive />
      </PlayerProvider>,
    );
    const blocks = () => [...container.querySelectorAll("[data-block]")];
    const scanned = () => blocks().flatMap((b, i) => (b.getAttribute("data-read") === "scanned" ? [i + 1] : []));
    const pruned = () => blocks().filter((b) => b.getAttribute("data-read") === "pruned").length;
    const chosen = () => screen.getByRole("radio", { checked: true }).textContent;
    const count = () => container.querySelector("[data-count]")!.textContent;
    expect(made.trace.phases.map((p) => p.label)).toEqual(["Loaded by day", "Date, then rider"]);
    for (const step of made.trace.steps) expect(step.caption.length, step.id).toBeLessThanOrEqual(110);
    expect(blocks()).toHaveLength(6);
    expect(container.querySelector("[data-simulated]")).not.toBeNull();
    expect([chosen(), scanned(), pruned()]).toEqual(["No filter", [], 0]);

    const seen: unknown[] = [];
    for (let i = 0; i < made.trace.steps.length; i++) {
      fireEvent.click(screen.getByRole("button", { name: "on" }));
      seen.push([chosen(), scanned(), pruned()]);
    }
    expect(seen).toEqual([
      ["No filter", [], 0],
      ["One day", [3, 4], 4],
      ["One rider", [1, 2, 3, 4, 5, 6], 0],
      ["No filter", [], 0],
      ["One day", [3, 4], 4],
      ["One rider", [1, 3, 5], 3],
    ]);
    expect(count()).toBe("3 of 6 scanned");
    // The ranges on the boxes explain the result.
    expect(blocks()[0].textContent).toContain("riders 1 to 250,000");
    expect(blocks()[1].textContent).toContain("riders 250,001 to 500,000");
  });

  it("lets the reader change the filter on a layout, and drops that choice at the next step", () => {
    const made = parts();
    const { container } = render(
      <PlayerProvider id="t" trace={made.trace}>
        {made.stage}
        <Drive />
      </PlayerProvider>,
    );
    const count = () => container.querySelector("[data-count]")!.textContent;
    fireEvent.click(screen.getByRole("radio", { name: "One rider" }));
    expect(count()).toBe("6 of 6 scanned"); // before the first step: loaded by day
    fireEvent.click(screen.getByRole("button", { name: "on" }));
    expect(count()).toBe("6 micro-partitions");
    fireEvent.click(screen.getByRole("radio", { name: "One day" }));
    expect(count()).toBe("2 of 6 scanned");
  });

  it("draws overlap first, then production with every part of the sheet's board", () => {
    const made = parts();
    const { container } = render(<>{made.boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Overlap", "In production"]);
    for (const said of ["riders 1 to 50", "riders 40 to 90", "rider 45", "keeps both"]) expect(container.textContent, said).toContain(said);
    expect(container.innerHTML).not.toMatch(/must read|both have to be read|both are read/);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const node of arch[SLUG].nodes) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    }
  });

  it("draws each writer of the sheet's board table, with no two wires crossing", () => {
    const topic = arch[SLUG];
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(topic.nodes).toHaveLength(12);
    expect(Object.fromEntries(topic.nodes.map((n) => [n.id, into(n.id)]))).toEqual({
      // The service reads rides before it rewrites it, and the cache returns totals to the Dashboard API.
      app: [], api: ["app"], db: ["api"], load: ["db"], recluster: ["rides"], rides: ["load", "recluster"],
      dash: ["cache", "rides"], cache: ["dash"], support: ["rides"], views: [], check: ["views"], alerts: ["check"],
    });
    expect(topic.nodes.find((n) => n.id === "views")!.job).toContain("usage telemetry");
    // A level run crossing an upright one, strictly inside both: arch-tiers does not look for this.
    for (const narrow of [false, true]) {
      const segments = placeTiers(topic, narrow).edges.flatMap(({ edge, points }) =>
        points.slice(1).map((b, i) => ({ name: `${edge.from}>${edge.to}`, a: points[i], b })),
      );
      const level = segments.filter((s) => Math.abs(s.a[1] - s.b[1]) < 0.5);
      const upright = segments.filter((s) => Math.abs(s.a[0] - s.b[0]) < 0.5);
      expect(level.length * upright.length).toBeGreaterThan(0);
      const between = (v: number, p: number, q: number) => v > Math.min(p, q) + 1 && v < Math.max(p, q) - 1;
      const crossed = level.flatMap((h) =>
        upright.filter((v) => v.name !== h.name && between(v.a[0], h.a[0], h.b[0]) && between(h.a[1], v.a[1], v.b[1])).map((v) => `${h.name} x ${v.name}`),
      );
      expect(crossed, `narrow=${narrow}`).toEqual([]);
    }
  });

  it("shows the four choices and the four breaks, each with how to notice and repair", () => {
    render(
      <>
        <Choices />
        <Breaks />
      </>,
    );
    const choices = rows("Four choices, when each one fits and what it costs");
    expect(choices.map((x) => x[0])).toEqual(["Load order only", "Clustering key", "Search optimization", "Materialized view"]);
    expect(choices[2][1]).toContain("Enterprise Edition");
    expect(choices[2][2]).toContain("a quarter");
    expect(choices[3][1]).toContain("Enterprise Edition");
    expect(choices[3][2]).toContain("no tool to estimate");
    const breaks = rows("What breaks, how you notice and how you repair it");
    expect(breaks.map((x) => x[0])).toEqual(["Copy not clustered", "Long id prefix", "Subquery filter", "Key values updated"]);
    expect(breaks[0][1]).toContain("AUTO_CLUSTERING_ON");
    expect(breaks[1][1]).toContain("Clustering Classic");
    expect(breaks[1][2]).toContain("SUBSTRING(rider_id, 7, 6)");
    expect(breaks[2][1]).toContain("does not prune on a subquery");
    expect(breaks[2][2]).toContain("fetch the value first");
    // Fetching first is safe only for one value that holds still; batching is not promised to lower the bill.
    for (const said of ["cannot change while you read", "NULL", "otherwise keep the query"]) expect(breaks[2][2]).toContain(said);
    expect(breaks[3][2]).toContain("measure");
    expect(breaks[3][2]).toContain("drop the key");
  });

  it("states each point with its product and condition, in the sheet's words", () => {
    const text = plain();
    for (const said of [
      "two people", "micro-partition", "50 to 500 MB", "column by column", "order in which", "smallest", "pruning", "scanned of total", "10%",
      "riders 1 to 50", "40 to 90", "rider 45", "clustering key", "does not promise a fully sorted table", "not necessary for most tables",
      "multiple terabytes", "queried often", "changed rarely", "3 or 4", "cardinality", "not necessarily reorganise", "does not block DML", "Time Travel", "Fail-safe",
      "Optima Clustering", "Clustering Classic", "1 September 2026", "5 bytes", "1 KB", "overlap factor", "near 0", "2.74", "one-time",
      "AUTOMATIC_CLUSTERING_HISTORY", "3 hours", "resource monitor", "catch-up cost", "drop the key", "resumes clustering",
      "Partitions scanned", "Partitions total", "clustering depth", "query performance", "saved result", "partitions_scanned", "partitions_total",
      "45 minutes", "20,000", "empty or very small day", "our judgement", "Enterprise Edition",
    ]) expect(text, said).toContain(said);
    // Overlap is a possibility test, and the daily estimate covers new appends only.
    for (const said of ["keeps both as candidates", "new daily appends", "× the billing rate × the overlap factor", "can add nearly as many", "does not prove the table is healthy"])
      expect(text, said).toContain(said);
    expect(text).not.toContain("must read both");
    // The sheet's wording rules: never "index", and no provenance line.
    expect(page()).not.toMatch(/\bindex(es|ed)?\b|\bquiet|\breal\b|—|not a run|not captured|we did not run/i);
    expect(page()).not.toContain("```");
  });

  it("gives self-contained practice with the sheet's answers and five follow-ups", () => {
    const text = plain();
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    expect(page().match(/<Reveal question="Follow-up:/g)).toHaveLength(5);
    const practice = text.slice(text.indexOf('data-section="practice"'));
    for (const said of [
      "20 minutes", "2 TB uncompressed", "10,000 micro-partitions", "730 equal-sized days", "500,000 riders", "exactly 4 MB",
      "about 14", "about 410", "9,800", "1 or 2", "reused", "200 a day", "Enterprise Edition", "Strong:", "Weak:",
    ]) expect(practice, said).toContain(said);
    expect(practice).not.toMatch(/the simulation|in the drawing|above you saw/i);
  });
});
