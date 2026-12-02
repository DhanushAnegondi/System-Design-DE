// Change data capture page (slug cdc-wal-debezium). Expected rows are typed by hand from content/claims/cdc.md.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ComponentType } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Estimate } from "@/components/page/estimate";
import { StepControls } from "@/components/proto/controls/step-controls";
import cdc from "@/components/stages/cdc-wal-debezium";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

vi.mock("server-only", () => ({}));
vi.mock("next/font/google", () => ({ IBM_Plex_Mono: () => ({ className: "plex" }) }));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const slug = "cdc-wal-debezium";
const parts = cdc();
const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const mdx = () => read(`src/content/concepts/${slug}.mdx`);

const cells = (container: Element) => [...container.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent));
function view(name: string) {
  const Part = parts.components![name] as ComponentType;
  return render(<Part />);
}
/** Every table of one component, as caption and body rows. */
function tables(name: string) {
  const { container, unmount } = view(name);
  const found = [...container.querySelectorAll("table")].map((t) => ({ caption: t.querySelector("caption")!.textContent!, rows: cells(t) }));
  expect(found.length, name).toBeGreaterThan(0);
  unmount();
  return found;
}
const text = (name: string) => {
  const { container, unmount } = view(name);
  const found = container.textContent!;
  unmount();
  return found;
};

describe("the change data capture page", () => {
  it("is registered as change data capture, from the documentation", () => {
    const entry = pages.find((p) => p.slug === slug)!;
    expect([entry.title, entry.evidence, entry.traces]).toEqual(["Change data capture", "docs", []]);
  });

  it("names no log-reader product anywhere a reader sees", () => {
    const { container } = render(<>{parts.boards}{parts.stage && <PlayerProvider id="x" trace={parts.trace}>{parts.stage}</PlayerProvider>}</>);
    const entry = pages.find((p) => p.slug === slug)!;
    const seen = [
      mdx(), container.innerHTML, JSON.stringify(arch[slug].nodes.map(({ name, role, job, icon }) => [name, role, job, icon])),
      arch[slug].scale!, arch[slug].workflow.map((s) => `${s.icon} ${s.title}`).join(), `${entry.title} ${entry.summary} ${entry.listing.media.alt}`,
      read("src/components/icons/topic-icon.tsx").split("\n").find((l) => l.includes(slug))!,
    ].join(" ")
      // Not read by anyone: the card ids inside <Cite> and the page's own address.
      .replace(/<Cite [^>]*\/>/g, "")
      .replaceAll(slug, "");
    expect(seen.length).toBeGreaterThan(2000);
    expect(seen.match(/debezium|kafka|\bDMS\b/gi)).toBeNull();
  });

  it("explains what a stream is before it shows any SQL", () => {
    const page = mdx();
    const meaning = page.indexOf("A **stream** is a bookmark");
    expect(meaning).toBeGreaterThan(0);
    expect(page.indexOf("Sql />")).toBeGreaterThan(meaning);
  });

  it("shows the four net records of run 2, labelled simulated", () => {
    const [records] = tables("Records");
    expect(records.caption).not.toMatch(/simulated/i);
    expect(text("Records")).toMatch(/^simulated/);
    expect(records.rows).toEqual([
      ["4821", "new", "30", "DELETE", "TRUE"],
      ["4821", "refunded", "30", "INSERT", "TRUE"],
      ["4822", "new", "18", "DELETE", "FALSE"],
      ["4824", "paid", "12", "INSERT", "FALSE"],
    ]);
  });

  it("shows both targets after run 2, per order", () => {
    const [current, history] = tables("Targets");
    expect(current.rows).toEqual([["4821", "refunded", "30", "3"], ["4823", "new", "45", "1"], ["4824", "paid", "12", "2"]]);
    expect(history.rows).toEqual([
      ["4821", "new", "30", "09:00", "09:10"],
      ["4821", "refunded", "30", "09:10", "open"],
      ["4822", "new", "18", "09:00", "09:20 (run time)"],
      ["4823", "new", "45", "09:00", "open"],
      ["4824", "paid", "12", "09:15", "open"],
    ]);
    expect(text("Targets")).toMatch(/^simulated/);
  });

  it("says how a statement that writes nothing still empties the stream, and the edge cases", () => {
    expect(text("Consume")).toContain("wrote 0 rows, and the stream then returned 0 records");
    expect(text("Edges")).toContain("4821 is deleted and added again");
    expect(text("Edges")).toContain("two source rows for order 4821 stop the run");
  });

  it("walks the failed run, the empty rerun and the late change from the control", () => {
    const { container } = view("Cases");
    const pick = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));
    const shown = () => [...container.querySelectorAll("table")].map(cells);
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(container.textContent).toMatch(/simulated/i);

    const [waiting, current, history] = shown(); // opens on the failure
    expect(waiting).toEqual([["4823", "new", "45", "DELETE", "TRUE"], ["4823", "shipped", "45", "INSERT", "TRUE"]]);
    expect(current).toContainEqual(["4823", "shipped", "45", "3"]);
    expect(history).toEqual([["4823", "new", "45", "09:00", "09:32"], ["4823", "shipped", "45", "09:32", "open"]]);
    expect(container.textContent).toContain("both tables and the bookmark stayed");

    pick("Run again");
    expect(container.textContent).toContain("0 records, and no row in either table changed");

    pick("Late change");
    expect(shown()[0]).toEqual([
      ["run 1", "4821 paid v2, 4821 refunded v3", "refunded v3", "new v1"],
      ["run 2", "4821 paid v2, 4822 delete v2", "refunded v3", "deleted v2"],
      ["run 3", "4822 paid v1", "refunded v3", "deleted v2"],
    ]);
    // With a real DELETE instead of the mark, the old change brings the order back.
    expect(container.textContent).toContain("4822 came back as paid v1");
    expect(container.textContent).toContain("two contents");
  });

  it("shows what the watermark extract missed, from the PostgreSQL run", () => {
    const [copy] = tables("Watermark");
    expect(copy.caption).not.toMatch(/simulated|captured/i);
    expect(copy.rows).toEqual([["4821", "refunded v3", "refunded v3"], ["4822", "deleted", "new v1"], ["4823", "new v1", "new v1"]]);
    const [late] = tables("LateCommit");
    expect(late.rows).toEqual([
      ["while 4824 is not committed", "4825"],
      ["next, above the new mark", "nothing"],
      ["again, from 5 seconds earlier", "4824, 4825"],
    ]);
  });

  it("shows every logged change per order, and that reading with get consumes", () => {
    const [log] = tables("LogLines");
    expect(log.caption).not.toMatch(/simulated|captured/i);
    expect(log.rows).toEqual([["4821", "INSERT new, UPDATE paid, UPDATE refunded"], ["4822", "INSERT new, DELETE"], ["4823", "INSERT new"]]);
    expect(text("LogReads")).toContain("two peeks returned the same lines; the first get returned them and the second returned none");
  });

  it("says when to use each of the four setups", () => {
    expect(tables("WhenToUse")[0].rows.map((r) => r[0])).toEqual(["Stream and task", "Watermark extract", "Log-based capture", "Full reload"]);
  });

  it("F2: shows complete SQL: the guard, then every write, inside one procedure transaction", () => {
    const sql = ["SetupSql", "ProcedureSql", "TaskSql"].map(text).join("\n");
    for (const piece of ["CREATE STREAM raw.orders_changes", "SHOW_INITIAL_ROWS = TRUE", "CREATE PROCEDURE apply_orders()", "LANGUAGE SQL", "run_at := SYSDATE()", "SYSTEM$STREAM_HAS_DATA", "RESUME"]) {
      expect(sql).toContain(piece);
    }
    expect(sql).not.toContain("--");
    expect(sql).not.toMatch(/<[a-z_]+>/i);
    const order = ["BEGIN TRANSACTION", "GROUP BY order_id, METADATA$ACTION", "HAVING order_id IS NULL OR COUNT(*) > 1", "RAISE bad_input", "MERGE INTO orders_current", "INSERT INTO history_rejected", "MERGE INTO orders_history", "INSERT INTO orders_history", "COMMIT;"].map((piece) => sql.indexOf(piece));
    expect(order.every((at) => at > 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // The one-record query is written out in each of the three statements that use it.
    expect(sql.match(/QUALIFY ROW_NUMBER\(\) OVER \(PARTITION BY order_id/g)).toHaveLength(3);
    expect(mdx()).toContain("one loader that writes `raw.orders` must keep `order_id` filled and unique");
  });

  it("F1: the mirror task deletes rows and keeps positions in its own table; apply acts on a DELETE", () => {
    const { nodes, edges } = arch[slug];
    const job = (id: string) => nodes.find((n) => n.id === id)!.job;
    expect(edges.map((e) => `${e.from}>${e.to}:${e.label}`)).toContain("mirror>versions:write");
    expect(nodes.find((n) => n.id === "versions")!.name).toBe("raw.order_versions");
    expect(job("mirror")).toMatch(/at or below the position stored.*deletes or upserts.*never saw/);
    expect(job("capture")).toMatch(/a delete too, carries its log position/);
    expect(job("apply")).toMatch(/arrives as a DELETE record/);
    expect(job("apply")).not.toMatch(/marked/);
  });

  it("F7: says the shown runs are manual and a scheduled run with a false gate is skipped", () => {
    const manual = "We invoke the procedure manually at the shown times, with the scheduled task suspended. The three initial rows all have changed_at 09:00.";
    const walk = render(<PlayerProvider id="m" trace={parts.trace}>{parts.stage}</PlayerProvider>);
    expect(walk.container.textContent).toContain(manual);
    walk.unmount();
    // Practice states the same setup in its own words: the stage legend is visible at open, so a copy would repeat (check_site).
    const practice = mdx().slice(mdx().indexOf('data-section="practice"'));
    expect(practice).not.toContain(manual);
    for (const said of ["the scheduled task is suspended", "runs by hand only at the times below", "the three initial rows carry changed_at 09:00"]) expect(practice, said).toContain(said);
    const { container } = view("Cases");
    fireEvent.click(screen.getByRole("radio", { name: "Run again" }));
    expect(container.textContent).toContain("by hand at 09:40");
    expect(container.textContent).toContain("A scheduled run is skipped instead when the gate answers false");
  });

  it("F8: says what the history records, its time rule and what happens outside it", () => {
    expect(mdx()).toContain("records the status and amount changes we observe, plus the inserts and deletions visible when the stream is consumed");
    expect(mdx()).toContain("as it was at the last consumed point");
    expect(mdx()).toContain("share one clock, in UTC");
    expect(text("Edges")).toContain("row stamped 09:15 adds it again. The current table takes the row; history stays closed and the row goes to history_rejected");
  });

  it("F9: measures the watermark overlap against the stored watermark", () => {
    expect(mdx()).toContain("this `SELECT` sees other transactions' changes committed before it begins. On the next read, a now-committed row is found if its `changed_at` is at or after the stored watermark minus the overlap.");
    expect(mdx()).not.toContain("delay is within that overlap");
  });

  it("F10: bounds an old window with CHANGES and END, and uses a stream only to catch up", () => {
    const sql = text("ReplaySql");
    for (const piece of ["CHANGES(INFORMATION => DEFAULT)", "AT(TIMESTAMP => '2026-07-01 09:00:00 +0000'::TIMESTAMP_TZ)", "END(TIMESTAMP => '2026-07-01 09:20:00 +0000'::TIMESTAMP_TZ)", "CREATE STREAM raw.orders_replay"]) expect(sql).toContain(piece);
    expect(sql).not.toMatch(/<[a-z_]+>/i);
    expect(mdx()).toContain("query ID from the last 14 days");
    expect(mdx()).toContain("with change tracking already recorded then");
  });

  it("F13: counts the orders the seven statements touched", () => {
    const { container } = render(<>{parts.boards}</>);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "Net change" })));
    expect(container.innerHTML).toContain("Between the two runs, seven statements touched four of the five example orders.");
  });

  it("F14: labels every simulated result that can be opened on its own", () => {
    for (const name of ["Edges", "RetryAnswer", "LateAnswer"]) expect(text(name), name).toMatch(/^simulated/);
    view("Cases");
    fireEvent.click(screen.getByRole("radio", { name: "Run again" }));
    expect(screen.getByText(/^We call the procedure again/)).toBeTruthy();
  });

  it("computes the sizes from stated assumptions", () => {
    // 12 x 900 = 10,800; 10 x 5 = 50; 1,440 / 5 = 288.
    const { container } = render(<Estimate topic={slug} />);
    for (const value of ["10,800 MiB", "50 minutes", "288 runs", "assumed"]) expect(container.textContent).toContain(value);
  });

  it("gives the practice every input and keeps the unrecorded states in the answer", () => {
    const page = mdx();
    const practice = page.slice(page.indexOf('data-section="practice"'), page.indexOf("<Reveal"));
    for (const value of ["4821", "4822", "4823", "4824", "4825", "09:00", "09:05", "09:10", "09:11", "09:12", "09:15", "09:16", "09:17", "09:20"]) {
      expect(practice, value).toContain(value);
    }
    expect(page.match(/<Reveal /g)).toHaveLength(4);
    expect(text("RetryAnswer")).toContain("4823 ends as shipped, version 3, with 6 history rows in all");
    expect(text("LateAnswer")).toContain("4821 refunded v3 and 4822 deleted v2");
  });

  it("walkthrough: run 1, the app's changes, a look, run 2", () => {
    const { container } = render(
      <PlayerProvider id="c" trace={parts.trace}>
        <StepControls playerId="c" />
        {parts.stage}
      </PlayerProvider>,
    );
    expect(container.textContent).toMatch(/simulated/i);
    const block = (name: string) => [...container.querySelectorAll(`[data-block="${name}"] [data-row]`)].map((g) => g.textContent);
    const mark = () => container.querySelector("[data-bookmark]")!.textContent;
    const next = () => act(() => void fireEvent.click(screen.getByRole("button", { name: "next" })));
    const first = ["4821 new INSERT", "4822 new INSERT", "4823 new INSERT"];

    expect(block("stream")).toEqual(first);
    expect(block("current")).toEqual([]);
    expect(mark()).toBe("bookmark: at stream creation");
    next(); // run 1
    expect(block("stream")).toEqual([]);
    expect(block("current")).toEqual(["4821 new", "4822 new", "4823 new"]);
    expect(mark()).toBe("bookmark: run 1, 09:00");
    next(); // the app works
    expect(block("source")).toEqual(["4821 paid, then refunded", "4822 deleted", "4823 no change", "4824 added, then paid", "4825 added, then deleted"]);
    expect(block("current")).toEqual(["4821 new", "4822 new", "4823 new"]);
    next(); // a SELECT
    expect(block("stream")).toEqual(["4821 new DELETE, update", "4821 refunded INSERT, update", "4822 new DELETE", "4824 paid INSERT"]);
    expect(mark()).toBe("bookmark: run 1, 09:00");
    next(); // run 2
    expect(block("stream")).toEqual([]);
    expect(block("current")).toEqual(["4821 refunded", "4823 new", "4824 paid"]);
    expect(mark()).toBe("bookmark: run 2, 09:20");
    expect(container.querySelector("[data-history]")!.textContent).toBe("orders_history: 5 rows");
  });

  it("boards: the stream, the net change, one transaction, the other ways", () => {
    render(<>{parts.boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!;
    const open = (name: string) => act(() => void fireEvent.click(screen.getByRole("tab", { name })));
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Stream", "Net change", "One transaction", "Other ways", "In production"]);
    expect(panel().textContent).toContain("holds no rows");
    open("Net change");
    expect(panel().textContent).toContain("simulated");
    expect(panel().textContent).not.toMatch(/not run/);
    for (const value of ["refunded", "4825", "DELETE"]) expect(panel().textContent).toContain(value);
    open("One transaction");
    expect(panel().textContent).toContain("Error: nothing written");
    open("Other ways");
    for (const value of ["Watermark extract", "Log-based capture"]) expect(panel().textContent).toContain(value);
    // Two alternatives: no arrow joins them.
    expect(panel().querySelectorAll("path[data-thread]")).toHaveLength(0);
  });

  it("production board: the app parts are there and every load edge has a named writer", () => {
    const { nodes, edges } = arch[slug];
    const names = nodes.map((n) => n.name);
    expect(names).toEqual(expect.arrayContaining(["Web app", "Orders API", "App database", "Order cache", "Log capture service", "Snowpipe", "Mirror task", "Apply task", "Reporting API"]));
    const stores = new Set(["db", "cache", "files", "changes", "raw", "versions", "targets", "rcache"]);
    const data = edges.filter((e) => e.kind === "data");
    expect(data.length).toBeGreaterThan(10);
    for (const e of data) expect(stores.has(e.from) && stores.has(e.to), `${e.from}>${e.to}`).toBe(false);
    const ids = edges.map((e) => `${e.from}>${e.to}`);
    expect(ids).toEqual(expect.arrayContaining(["web>api", "api>db", "api>cache", "db>capture", "capture>files", "files>pipe", "pipe>changes", "changes>mirror", "mirror>raw", "raw>apply", "apply>targets", "targets>report", "report>rcache", "report>dash", "apply>monitor"]));
    expect(nodes.find((n) => n.id === "api")!.job).toMatch(/Lambda/);
    expect(nodes.find((n) => n.id === "api")!.job).toMatch(/after the database commit/);
  });
});
