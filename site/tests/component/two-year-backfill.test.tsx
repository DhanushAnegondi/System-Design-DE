// G4 page parts: what the reader sees, against values worked out by hand from content/claims/g4.md.
// Docs only: nothing is run, so the numbers are arithmetic from assumed inputs and the stage an illustration of our rules.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import parts from "@/components/stages/two-year-backfill";
import { CatchUp, EarlyFaults, History, LateFaults, Reading, Scale, Tables } from "@/components/stages/two-year-backfill/data";
import { merge } from "@/components/stages/two-year-backfill/rules";
import { placeTiers } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { switched } from "@/content/arch/two-year-backfill";
import { pages } from "@/content/registry";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "two-year-backfill";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

// Through a variable: Vite rewrites a `new URL` written in place into an asset address.
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/questions/${SLUG}.mdx`);
const plain = () => page().replace(/<Cite [^>]*\/>/g, "").replace(/[`*]/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");

function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}

describe("two-year backfill", () => {
  it("is registered as a 25 minute docs question that cites only listed cards", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect([entry.kind, entry.evidence]).toEqual(["question", "docs"]);
    expect(entry.kind === "question" && entry.minutes).toBe(25);
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    expect(used.length).toBeGreaterThan(15);
    for (const id of used) expect(entry.cards, id).toContain(id);
  });

  it("computes the load from the assumed shop", () => {
    render(
      <>
        <History />
        <Reading />
        <CatchUp />
        <Scale />
      </>,
    );
    const values = (caption: RegExp) => {
      const table = screen.getByRole("table", { name: caption });
      return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].slice(1).map((td) => td.textContent!.trim()));
    };
    // 500,000 x 730; 500,000 x 120 B; 365,000,000 x 120 B.
    expect(values(/two years/)).toEqual([["365,000,000"], ["60 MB"], ["43.8 GB"]]);
    // 500,000 / 5,000 = 100 s; x 730 = 73,000 s = 20.28 h; / 4 = 5.07 h.
    expect(values(/replica holds/)).toEqual([["100 seconds"], ["about 20.3 hours"], ["about 5.1 hours"]]);
    // 500,000 x 3 / 24; x 3 at the peak; 24 h of lookback + 6 written during 5.07 h = 30; x 2 minutes; 60 minutes brings 1 more.
    expect(values(/while the copy runs/)).toEqual([["62,500"], ["187,500"], ["about 30"], ["about 60 minutes"], ["about 1"]]);
    // x 10 and x 100: copy size, and 4-reader hours (73,000 x 10 / 4 / 3,600 = 50.7; x 100 = 507).
    expect(values(/10 and 100 times/)).toEqual([
      ["43.8 GB", "about 5.1"],
      ["438 GB", "about 51"],
      ["4.38 TB", "about 507"],
    ]);
    for (const table of screen.getAllByRole("table")) expect(table.querySelectorAll("tbody tr").length).toBeLessThanOrEqual(5);
  });

  it("merges by row version: newer replaces, same changes nothing, older is ignored, a clash is held", () => {
    const stored = { status: "paid", version: 4 };
    expect(merge(null, stored)).toEqual([stored, "inserted"]);
    expect(merge(stored, { status: "placed", version: 3 })).toEqual([stored, "ignored"]);
    expect(merge(stored, { status: "paid", version: 4 })).toEqual([stored, "unchanged"]);
    expect(merge(stored, { status: "refunded", version: 4 })).toEqual([stored, "held"]);
    expect(merge(stored, { status: "shipped", version: 5 })).toEqual([{ status: "shipped", version: 5 }, "replaced"]);
  });

  it("steps order ord_1: the older batch is ignored, the newer one applies once", () => {
    const { container } = render(<>{parts().top}</>);
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Interactive" })));
    const now = () => [...container.querySelectorAll("[data-state] dd")].map((d) => d.textContent);
    // source order; what the job brings; new table; what happens.
    expect(now()).toEqual(["paid, version 2", "nothing yet", "no row yet", "waiting"]);
    const want = [
      ["paid, version 2", "the day: paid, version 2", "paid, version 2, counted", "day copied"],
      ["shipped, version 3", "nothing", "paid, version 2, counted", "not copied yet"],
      ["shipped, version 3", "older batch: placed, version 1", "paid, version 2, counted", "ignored"],
      ["shipped, version 3", "batch: shipped, version 3", "shipped, version 3, counted", "replaced"],
      ["shipped, version 3", "same batch again: shipped, version 3", "shipped, version 3, counted", "unchanged"],
    ];
    want.forEach((values, i) => {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(now(), `step ${i + 1}`).toEqual(values);
    });
    // Step 5 is the last: another press changes nothing.
    fireEvent.click(screen.getByRole("button", { name: "next" }));
    expect(now()).toEqual(want[4]);
  });

  it("shows each table with what one row is and what keys it", () => {
    render(<Tables />);
    expect(rows("The tables").map((x) => [x[0], x[1].split(". Key: ")[1]])).toEqual([
      ["db.orders (old)", "order_id"],
      ["db.orders_v2 (new)", "order_id, kept by our merge rule"],
      ["backfill_day", "placed day"],
      ["v2_bookmark", "a single row"],
    ]);
  });

  it("gives every failure a way to notice and repair it", () => {
    render(
      <>
        <EarlyFaults />
        <LateFaults />
      </>,
    );
    const all = screen.getAllByRole("table").flatMap((t) => [...t.querySelectorAll("tbody tr")]);
    expect(all).toHaveLength(7);
    for (const tr of all) expect([...tr.querySelectorAll("td")].filter((td) => td.textContent!.trim())).toHaveLength(3);
    // The late commit may get through: no row may promise that it fails.
    expect(all[1].textContent).toContain("may pass the conflict check");
    expect(all[1].textContent).not.toContain("commit fails");
    // The source keeps the latest state only: a window read again returns the orders last changed in it, merged by row version.
    expect(all[4].textContent).toContain("extract the window again");
    expect(all[4].textContent).toContain("Merge it by row version");
    expect(all[5].textContent).toContain("new saved read of each day");
  });

  it("states each promise with its condition and never calls the switch atomic", () => {
    const text = plain();
    for (const said of [
      "cancelled within an hour", "write-ahead log", "row_version", "start time", "waits for the first", "counted", "no cancelled_at", "status history",
      "REPEATABLE READ", "above zero", "only after the commit", "pg_current_wal_lsn", "pg_last_wal_replay_lsn", "24 hours",
      "isolation-level", "serializable", "validate-from-snapshot-id", "not a lock", "earlier Spark application has ended",
      "all 730 days", "a person has confirmed", "must not be run", "max_active_runs", "window order", "held", "14 days", "redo the whole merge",
      "Equal totals alone", "higher version", "saved read", "merge the read by row version", "24-hour lookback", "CREATE OR REPLACE", "no report running", "which table it names",
      "unchecked switch back is not promised", "5 days", "4 readers", "index on placed_at", "fast_forward", "dynamic overwrite", "measure",
    ]) expect(text.toLowerCase(), said).toContain(said.toLowerCase());
    // About 20 hours in one read is not a check: one day per transaction, each at its own source position, with its limits.
    for (const said of ["in its own turn", "save that position", "vacuum", "cancel", "read that day again", "not that all days match at one moment"]) expect(text, said).toContain(said);
    expect(text).not.toContain("Read the source once");
    expect(page()).toContain('<Cite id="postgres--pg19-open-transaction-blocks-vacuum postgres--pg16-standby-conflict-cancel" />');
    // A higher source version does not excuse a difference: an earlier update may have been missed.
    expect(text).not.toContain("the difference is a later change");
    expect(page()).not.toMatch(/atomic/i);
    expect(page()).not.toContain("```");
    expect(page()).not.toContain("<CodeCard");
    expect(page()).not.toMatch(/\bquiet|\breal\b|—/i);
  });

  it("gives self-contained practice with the sheet's answers and five follow-ups", () => {
    const text = plain();
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    expect(page().match(/<Reveal question="Follow-up:/g)).toHaveLength(5);
    for (const said of ["73,000,000", "8.76 GB", "3,650 seconds", "4 (ignored)", "day not done", "Neither", "lagging replica"]) expect(text, said).toContain(said);
  });

  it("opens on the production board, with the view moving to the new table after the switch", () => {
    window.history.replaceState(null, "", "/?view=static");
    const { container } = render(<>{parts().top}</>);
    expect(container.textContent).toContain("Try it: press Next three times");
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Three phases", "In production", "After the switch"]);
    expect(screen.getByRole("tab", { selected: true }).textContent).toBe("Three phases");
    // The wires each rendered tab draws, against the router's own paths for that variant.
    const drawn = (name: string) => {
      const tab = screen.getByRole("tab", { name });
      act(() => void fireEvent.click(tab));
      const panel = document.getElementById(tab.getAttribute("aria-controls")!)!;
      for (const node of arch[SLUG].nodes) expect(panel.textContent, node.id).toContain(node.name);
      return [...within(panel).getByTestId("board-wide").querySelectorAll("path[data-wire]")].map((p) => p.getAttribute("d"));
    };
    const routed = (t: typeof switched) => placeTiers(t, false).edges.map((e) => e.d);
    expect(drawn("In production")).toEqual(routed(arch[SLUG]));
    expect(drawn("After the switch")).toEqual(routed(switched));
    expect(routed(switched)).not.toEqual(routed(arch[SLUG]));
    const reads = (t: typeof switched) => t.edges.filter((e) => e.to === "view").map((e) => e.from);
    expect([reads(arch[SLUG]), reads(switched)]).toEqual([["old"], ["new"]]);
  });

  it.each([false, true])("crosses no wire with another, before or after the switch, narrow=%s", (narrow) => {
    for (const topic of [arch[SLUG], switched]) {
      const lines = placeTiers(topic, narrow).edges.map(({ edge, points }) => ({ name: `${edge.from}>${edge.to}`, runs: points.slice(1).map((end, i) => [points[i], end] as const) }));
      expect(lines.length).toBe(9);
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
  it("draws each writer of the sheet's board, before and after the switch", () => {
    for (const topic of [arch[SLUG], switched]) {
      const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
      expect(archFaults(topic)).toEqual([]);
      expect(iconFaults(topic)).toEqual([]);
      expect(topic.nodes).toHaveLength(9);
      expect(into("db")).toEqual([]);
      expect(into("replica")).toEqual(["db"]);
      expect(into("hourly")).toEqual(["db"]);
      expect(into("batches")).toEqual(["hourly"]);
      expect(into("old")).toEqual(["hourly"]);
      expect(into("bulk")).toEqual(["replica"]);
      expect(into("replay")).toEqual(["batches"]);
      expect(into("new")).toEqual(["bulk", "replay"]);
      for (const narrow of [false, true]) expect(placeTiers(topic, narrow).edges).toHaveLength(topic.edges.length);
    }
  });
});
