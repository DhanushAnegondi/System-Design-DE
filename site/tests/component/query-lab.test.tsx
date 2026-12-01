// The ported atlas worksheet on the captured bike-share queries.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bikeShareQueries } from "@/components/query-lab/bike-share";
import { QueryLab } from "@/components/query-lab/query-lab";
import capture from "@/generated/modeling/bike-share.json";

beforeEach(() => vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} })));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const query = (id: string) => capture.queries.find((q) => q.id === id)!;
const press = (name: string | RegExp, role = "button") => fireEvent.click(screen.getByRole(role, { name }));
const bodyRows = () => within(screen.getByRole("table", { name: /output of/i })).getAllByRole("row").slice(1);
const cellsOf = (row: HTMLElement) => within(row).getAllByRole("cell").map((c) => c.textContent);

describe("query worksheet", () => {
  it("groups the questions by their reader in a tree, with the first one open", () => {
    render(<QueryLab model={bikeShareQueries} />);
    const tree = within(screen.getByRole("tree", { name: "Questions" }));
    expect([...document.querySelectorAll("[data-group] .qw-lbl")].map((g) => g.textContent)).toEqual([
      "Operations lead", "Pricing manager", "Capacity planner", "Rebalancing team lead", "Membership manager", "Workshop manager",
    ]);
    expect(tree.getByRole("treeitem", { selected: true }).getAttribute("data-qid")).toBe("q01_station_revenue");
    // each broken variant is a trap, not a question of its own
    expect(document.querySelectorAll('option')).toHaveLength(capture.queries.length / 2);
  });

  it("shows the question, numbered SQL without comments, and the captured rows", () => {
    render(<QueryLab model={bikeShareQueries} />);
    const q = query("q01_station_revenue");
    expect(screen.getByText(q.question)).toBeTruthy();
    const code = document.querySelector(".qw-ed pre")!;
    expect(code.textContent).toContain("SELECT");
    expect(code.textContent).not.toContain("--");
    expect(code.querySelectorAll(".line").length).toBe(code.textContent!.trimEnd().split("\n").length);
    expect(bodyRows()).toHaveLength(q.row_count);
    expect(cellsOf(bodyRows()[1])[0]).toBe(String(q.rows[1][0]));
    expect(screen.getByText(`${q.row_count} rows`)).toBeTruthy();
  });

  it("switches to the trap on every question, shows its rows and why it is wrong", () => {
    render(<QueryLab model={bikeShareQueries} />);
    const broken = query("broken_q01_station_revenue");
    press("Trap");
    expect(screen.getByRole("complementary", { name: "Why trap is wrong" }).textContent).toContain(broken.question);
    // the second station has two versions, so the broken join changes its totals
    expect(broken.rows[1][1]).not.toBe(query("q01_station_revenue").rows[1][1]);
    expect(cellsOf(bodyRows()[1])[1]).toContain(String(broken.rows[1][1]));
    press("Correct");
    expect(screen.queryByRole("complementary")).toBeNull();
    fireEvent.click(document.querySelector('[data-group]:not([aria-expanded="true"])')!);
    fireEvent.click(document.querySelector('[data-qid="q02_revenue_by_plan"]')!);
    expect(screen.getByRole("button", { name: "Trap" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Correct" }).getAttribute("aria-pressed")).toBe("true");
    expect(bodyRows()).toHaveLength(query("q02_revenue_by_plan").row_count);
  });

  it("marks what the trap changed and puts the correct value beside it", () => {
    render(<QueryLab model={bikeShareQueries} />);
    expect(document.querySelectorAll("[data-diff]")).toHaveLength(0);
    press("Trap");
    // read off the capture: ST-02 has 34 rides and 135.88 in the trap, 17 and 67.94 correct; ST-01 agrees
    const st02 = bodyRows()[1];
    expect(st02.getAttribute("data-diff")).toBe("changed");
    expect(cellsOf(st02)).toEqual(["ST-02", "34correct 17", "135.88correct 67.94"]);
    expect(bodyRows()[0].getAttribute("data-diff")).toBeNull();
    expect(screen.getByText("4 of 8 rows differ from the correct result.")).toBeTruthy();
    // q03 loses the older station versions: they are listed as missing
    fireEvent.click(document.querySelector('[data-group]:not([aria-expanded="true"])')!);
    fireEvent.change(screen.getByRole("combobox", { name: "Question" }), { target: { value: "q03_rides_per_dock" } });
    press("Trap");
    const missing = [...document.querySelectorAll<HTMLElement>('tr[data-diff="missing"]')];
    expect(missing).toHaveLength(4);
    expect(missing[0].textContent).toContain("ST-02");
    expect(missing[0].textContent).toContain("missing from the trap");
  });

  it("tags a question with the module it needs, and carries no capture stamp", () => {
    render(<QueryLab model={bikeShareQueries} />);
    expect(screen.queryByTestId("qw-mods")).toBeNull();
    expect(screen.getByTestId("qw-strip").textContent).not.toMatch(/captured|UTC/);
    fireEvent.change(screen.getByRole("combobox", { name: "Question" }), { target: { value: "q10_fee_revenue" } });
    expect(screen.getByTestId("qw-mods").textContent).toBe("Needs Billing");
    expect(screen.getByTestId("qw-mods").querySelector("svg")).not.toBeNull();
  });

  it("replays the capture on Replay", async () => {
    vi.useFakeTimers();
    render(<QueryLab model={bikeShareQueries} />);
    press("Replay result");
    expect(screen.getByRole("progressbar")).toBeTruthy();
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.getByTestId("qw-strip").textContent).toContain("rows");
    expect(screen.getByTestId("qw-strip").textContent).not.toContain("replayed");
  });

  it("lists the tables read in Details, and the objects open the table sheet", () => {
    render(<QueryLab model={bikeShareQueries} />);
    press("Details", "tab");
    const details = screen.getByTestId("qw-details");
    expect(within(details).getByText("fct_ride")).toBeTruthy();
    expect(within(details).getByText("dim_station")).toBeTruthy();
    press("Objects", "tab");
    const objects = [...document.querySelectorAll<HTMLElement>('[data-testid="qw-obj"]')];
    expect(objects).toHaveLength(11);
    expect(objects.filter((o) => o.dataset.read === "true").map((o) => o.dataset.table).sort()).toEqual(["dim_station", "fct_ride"]);
    fireEvent.click(objects.find((o) => o.dataset.table === "dim_station")!);
    expect(within(screen.getByRole("dialog")).getByRole("table", { name: "Columns of dim_station" })).toBeTruthy();
  });

  it("shows the captured notes and measured time, and no engine it did not run on", () => {
    const { container } = render(<QueryLab model={bikeShareQueries} />);
    const q = query("q01_station_revenue") as unknown as { elapsed_ms: number; notes: { approach: string[]; why: string; trap: string } };
    expect(screen.getByTestId("qw-strip").textContent).toMatch(/\d\.\d+ ms/);
    expect(q.elapsed_ms).toBeGreaterThan(0);
    press("Notes", "tab");
    for (const text of [...q.notes.approach, q.notes.why, q.notes.trap]) expect(screen.getByText(text)).toBeTruthy();
    expect(container.textContent).not.toMatch(/DuckDB|Snowflake|not captured/i);
    expect(screen.getByTestId("qw-strip").textContent).toContain(`PostgreSQL ${capture.server_version.split(" ")[0]}`);
  });

  it("never calls a trap row with an extra column an exact match", () => {
    const [first] = bikeShareQueries.queries;
    const view = (columns: string[], rows: (string | number)[][]) => ({ ...first.correct, columns, rows, rowCount: rows.length });
    const model = {
      ...bikeShareQueries,
      queries: [{ ...first, correct: view(["region", "rides"], [["East", 7]]), trap: view(["region", "rides", "bikes"], [["East", 7, 9]]) }] as const,
    };
    render(<QueryLab model={model} />);
    press("Trap");
    expect(screen.getByText("The trap returns different columns from the correct result.")).toBeTruthy();
    expect(screen.queryByText(/0 of 1 rows differ/)).toBeNull();
    expect(cellsOf(bodyRows()[0])).toEqual(["East", "7", "9"]);
  });
});
