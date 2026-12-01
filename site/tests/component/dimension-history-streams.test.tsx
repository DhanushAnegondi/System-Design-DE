// M4 addition: the same load from a Snowflake stream. Rows typed by hand from content/claims/m4-streams.md.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ComponentType } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import history from "@/components/stages/dimension-history";
import { arch } from "@/content/arch";
import { streams } from "@/content/arch/dimension-history";

vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const parts = history();
const show = (name: string) => {
  const Part = parts.components![name] as ComponentType;
  return render(<Part />);
};

function rows(caption: RegExp) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}

const log = [
  ["06-01", "07-10", "Pier One", "20", "Harbor"],
  ["07-10", "07-20", "Pier One", "20", "Old Town"],
  ["07-20", "open", "Pier One", "24", "Old Town"],
];

describe("M4 from a stream and a task", () => {
  it("compares a task run after each change with one run after two, labelled simulated", () => {
    show("StreamRuns");
    const caption = /Station S1 versions/;
    expect(rows(caption)).toEqual(log);
    expect(screen.getByRole("status").textContent).toContain("Harbor 2, Old Town 3");
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Once, after two changes" })));
    expect(rows(caption)).toEqual([
      ["06-01", "07-15", "Pier One", "20", "Harbor"],
      ["07-15", "07-20", "Pier One", "20", "Old Town"],
      ["07-20", "open", "Pier One", "24", "Old Town"],
    ]);
    expect(screen.getByRole("status").textContent).toContain("Harbor 4, Old Town 1");
    expect(document.querySelectorAll("[data-simulated]").length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toMatch(/not run/i);
  });

  it("shows what is held, ignored or closed, and what a failed run leaves", () => {
    show("StreamRefusals");
    expect(rows(/doubtful record/)).toEqual([
      ["an older source version", "ignored"],
      ["same version, other content", "held: conflict"],
      ["a zone change dated before the current version starts", "held: late_change"],
      ["the app marks the station inactive", "current version closed, inactive one added"],
      ["the row is deleted outright", "held: hard_delete"],
    ]);
    cleanup();
    const { container } = show("StreamFailure");
    expect(container.textContent).toContain("left 1 version");
    expect(rows(/After the retry/)).toEqual([
      ["06-01", "07-20", "Pier One", "20", "Harbor"],
      ["07-20", "open", "Pier One", "24", "Old Town"],
    ]);
  });

  it("answers the practice question from both streams", () => {
    show("StreamAnswer");
    expect(rows(/From the mirror table/).map((r) => r[1])).toEqual(["07-15", "07-20", "open"]);
    expect(rows(/From the change log/)).toEqual(log);
    expect(document.body.textContent).toContain("Harbor 4, Old Town 1");
    expect(document.body.textContent).toContain("Harbor 2, Old Town 3");
  });

  it("adds a streams board with application parts and a job on every load, before In production", () => {
    render(<>{parts.boards}</>);
    const tabs = screen.getAllByRole("tab").map((t) => t.textContent);
    expect(tabs.slice(-2)).toEqual(["Streams and tasks", "In production"]);
    const tab = screen.getByRole("tab", { name: "Streams and tasks" });
    act(() => void fireEvent.click(tab));
    const panel = document.getElementById(tab.getAttribute("aria-controls")!)!;
    expect(panel.textContent).not.toContain("Not captured");
    expect(panel.textContent).not.toContain("Debezium");
    const wide = within(panel).getByTestId("board-wide");
    for (const part of ["Operator web app", "Stations API", "App database", "Station cache", "Snowpipe", "Dimension task", "Alert job", "Reporting API", "Reporting cache", "Dashboard web app"]) {
      expect(within(wide).getByRole("button", { name: new RegExp(`^${part}`) })).toBeTruthy();
    }
  });

  it("keeps one section under production, with both statements, within seven second-level headings", () => {
    const text = readFileSync(join(process.cwd(), "src/content/concepts/dimension-history.mdx"), "utf8");
    expect(text.match(/^## /gm)!.length).toBeLessThanOrEqual(5);
    expect(text.indexOf("### The same load from a Snowflake stream")).toBeGreaterThan(text.indexOf("## For people who run it"));
    const { container } = show("StreamSql");
    expect(container.textContent).toContain("MERGE INTO dim_station");
    expect(container.textContent).toContain("INSERT INTO dim_station");
    expect(container.textContent).not.toMatch(/illustration|not run/i);
  });
});

const lesson = () => readFileSync(join(process.cwd(), "src/content/concepts/dimension-history.mdx"), "utf8");
const edgeList = (topic: typeof streams) => topic.edges.map((e) => `${e.from}>${e.to}`);

describe("M4 batch 5 review fixes", () => {
  it("F3: the mirror procedure normalises, holds, then writes from one accepted batch", () => {
    const sql = show("StreamSql").container.textContent!;
    expect(sql).toContain("standard-stream mirror version");
    expect(sql).not.toMatch(/<[a-z_]+>|s\.row_hash/i);
    expect(sql).toContain("HASH(effective_at, name, capacity, zone, is_active)");
    const order = ["GROUP BY station_id, METADATA$ACTION", "ORDER BY IFF(METADATA$ACTION = 'INSERT', 0, 1)", "INSERT INTO held_input", "DELETE FROM station_batch USING station_state", "MERGE INTO dim_station", "INSERT INTO dim_station", "UPDATE dim_station SET name", "MERGE INTO station_state", "COMMIT;"].map((piece) => sql.indexOf(piece));
    expect(order.every((at) => at > 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("F4: draws the pending table with its writer and the gap alert, and says how versions arrived", () => {
    expect(streams.nodes.find((n) => n.id === "pending")!.name).toBe("station_pending");
    expect(edgeList(streams)).toEqual(expect.arrayContaining(["dimtask>pending", "pending>alert"]));
    expect(lesson()).toContain("applies only the next version in line");
    expect(lesson()).toContain("versions 2 and 3 delivered together");
    expect(lesson()).toContain("reads the event's own operation to find a delete");
  });

  it("F5: the production board captures changes with a log capture service, not Debezium", () => {
    const board = arch["dimension-history"];
    const node = board.nodes.find((n) => n.id === "capture")!;
    expect([node.icon, node.name, node.role, node.job]).toEqual(["service", "Log capture service", "PostgreSQL change capture", "Reads PostgreSQL's change log and publishes station change records to Kafka on MSK."]);
    expect(edgeList(board)).toEqual(expect.arrayContaining(["app>capture", "capture>msk"]));
    expect(JSON.stringify(board)).not.toMatch(/debezium/i);
  });

  it("F6: does not carry the ride-load safety over to Snowflake", () => {
    expect(lesson()).toContain("This Snowflake example loads the station dimension only. The example rides are looked up after the changes. The shared lock and the guard for rides already loaded are shown in the PostgreSQL example.");
    expect(lesson()).not.toContain("The checks are the ones above");
    expect(streams.scale).not.toContain("In production board");
    expect(streams.nodes.find((n) => n.id === "facts")!.role).toBe("populated separately");
    expect(edgeList(streams)).toContain("facts>reportapi");
  });
});
