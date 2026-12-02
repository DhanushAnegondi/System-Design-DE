// A hand-written three-version log: create, append of 155 rows (file a), merge that adds 158 rows (file b) and
// removes file a, then a read of version 2 and a time travel to version 1.
// jsdom has no matchMedia, which the block reads as reduced motion: every change lands at once.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { DeltaBlock } from "@/components/proto/delta/delta-block";
import { deltaModel } from "@/components/proto/delta/delta-block/model";
import { PlayerProvider, usePlayer } from "@/player/provider";
import { applyDiff } from "@/player/reduce";
import type { Trace } from "@/player/types";

const A = "delta-warehouse/part-00000-aaaa1111-x-c000.snappy.parquet";
const B = "delta-warehouse/part-00000-bbbb2222-x-c000.snappy.parquet";
const log = (v: number) => `delta-warehouse/_delta_log/0000000000000000000${v}.json`;
const view = (v: number) => `captured/delta/commits/0000000000000000000${v}.json`;
const commit = (v: number) => ({ op: "write", path: log(v), kind: "metadata", bytes: 100, view: view(v) });
const data = (op: string, path: string, records: number) => ({ op, path, kind: "data", bytes: 900, records });
const step = (index: number, id: string, phase: string, files: object[], to?: number, read?: string) => ({
  id,
  index,
  phase,
  title: id,
  caption: id,
  cards: ["delta--delta-log-json-entries"],
  ...(read ? { view: read } : {}),
  live: [],
  diff: { files, rows: [], pointers: to === undefined ? [] : [{ name: "version:db.orders", from: to ? String(to - 1) : null, to: String(to) }] },
});

const trace = {
  id: "t",
  title: "t",
  phases: ["create", "append", "merge", "read"].map((id) => ({ id, label: id })),
  initial: { files: {}, pointers: {}, rows: {} },
  steps: [
    step(0, "create", "create", [commit(0)], 0),
    step(1, "append", "append", [commit(1), data("write", A, 155)], 1),
    step(2, "merge", "merge", [commit(2), data("write", B, 158), data("unreference", A, 155)], 2),
    step(3, "read", "read", [], undefined, "captured/delta/read.json"),
    step(4, "travel", "read", [], undefined, "captured/delta/travel.json"),
  ],
} as unknown as Trace;

const name = (path: string) => path.replace("delta-warehouse/", "");
const views: Record<string, unknown> = {
  [view(0)]: [{ commitInfo: { operation: "CREATE TABLE", operationParameters: { mode: "ErrorIfExists" } } }, { protocol: {} }, { metaData: {} }],
  [view(1)]: [{ commitInfo: { operation: "WRITE", operationParameters: { mode: "Append" } } }, { add: { path: name(A), size: 900, dataChange: true } }],
  [view(2)]: [
    { commitInfo: { operation: "MERGE", operationMetrics: { num_target_rows_updated: 4, num_target_rows_inserted: 3 } } },
    { add: { path: name(B), size: 900, dataChange: true } },
    { remove: { path: name(A), size: 900, dataChange: true } },
  ],
  "captured/delta/read.json": { version: 2, rows: [] },
  "captured/delta/travel.json": { version: 1, rows: [] },
  [`rows/${B}.json`]: { columns: ["order_id", "amount"], rows: [{ order_id: "ord_4821", amount: "12.00" }], total: 158 },
};

const stateAt = (index: number) => trace.steps.slice(0, index + 1).reduce((s, x) => applyDiff(s, x.diff), trace.initial);
const at = (index: number) => deltaModel(trace, index, stateAt(index), views);

describe("deltaModel", () => {
  it("has no version and nothing on disk before the first step", () => {
    const model = at(-1);
    expect(model.version).toBeNull();
    expect(model.files.map((f) => f.state)).toEqual(["future", "future"]);
    expect(model.summary).toBe("no table yet");
  });

  it("tombstones the removed file and counts only the live one", () => {
    const model = at(2);
    expect(model.files.map((f) => [f.label, f.state, f.addedAt, f.removedAt])).toEqual([
      ["p0-aaaa", "tombstoned", 1, 2],
      ["p0-bbbb", "fresh", 2, null],
    ]);
    expect(model.commits.map((c) => [c.pill, c.state])).toEqual([
      ["v0 · CREATE", "done"],
      ["v1 · WRITE", "done"],
      ["v2 · MERGE", "current"],
    ]);
    expect(model.commits[2].mode).toBe("4 updated, 3 inserted");
    expect(model.summary).toBe("Current table: v2 · 158 rows");
  });

  it("reads a version by replaying the log up to it", () => {
    const now = at(3);
    expect(now.commits.map((c) => c.read)).toEqual([true, true, true]);
    expect(now.files.map((f) => f.read)).toEqual([false, true]);
    const then = at(4);
    expect(then.commits.map((c) => c.read)).toEqual([true, true, false]);
    // The file version 2 removed is what version 1 reads.
    expect(then.files.map((f) => [f.state, f.read])).toEqual([
      ["tombstoned", true],
      ["live", false],
    ]);
    expect(then.version).toBe(2);
    expect(then.shown?.version).toBe(1);
    expect(then.summary).toBe("Current table: v2 · 158 rows");
    expect(then.readSummary).toBe("Reading v1 · 155 rows");
  });
});

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

let player: ReturnType<typeof usePlayer>;
function Probe() {
  const current = usePlayer();
  useEffect(() => {
    player = current;
  });
  return null;
}
function mount(index?: number) {
  render(
    <PlayerProvider id="t" trace={trace}>
      <Probe />
      <DeltaBlock views={views} />
    </PlayerProvider>,
  );
  if (index !== undefined) act(() => player.seek(index));
}
const stage = () => screen.getByRole("group", { name: /^Delta table/ });
const item = (label: RegExp) => screen.getByRole("button", { name: label });

describe("DeltaBlock", () => {
  it("lists the actions of the version on screen, with no row count on a remove", () => {
    mount(2);
    const table = screen.getByRole("table", { name: "Actions in this commit" });
    const rows = within(table).getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell").map((c) => c.textContent));
    expect(rows).toEqual([
      ["commitInfo", "operation: MERGE", "", ""],
      ["add", "p0-bbbb", "158", "true"],
      ["remove", "p0-aaaa", "-", "true"],
    ]);
  });

  it("switches between 3D, eye level and 2D", async () => {
    mount(2);
    expect(stage().dataset.view).toBe("3d");
    await userEvent.click(screen.getByRole("radio", { name: "2D" }));
    expect(stage().dataset.view).toBe("2d");
    expect(item(/^data file p0-aaaa, removed from the current snapshot/)).toBeTruthy();
    await userEvent.click(screen.getByRole("radio", { name: "eye level" }));
    expect(stage().dataset.view).toBe("eye");
    expect(stage().dataset.camera).toBe("32 0");
  });

  it("seeks to a version from its button", async () => {
    mount(2);
    await userEvent.click(screen.getByRole("radio", { name: "v1" }));
    expect(player.index).toBe(1);
    expect(screen.getByText("Current table: v1 · 155 rows")).toBeTruthy();
  });

  it("names the current and the read version while time travelling", () => {
    mount(4);
    expect(screen.getByRole("radiogroup", { name: "Jump to commit" })).toBeTruthy();
    expect(screen.getByText("Current table: v2 · 158 rows")).toBeTruthy();
    expect(screen.getByText("Reading v1 · 155 rows")).toBeTruthy();
    expect(item(/^data file p0-aaaa, Removed from current v2 · active in v1/)).toBeTruthy();
    fireEvent.focus(item(/^data file p0-aaaa/));
    expect(screen.getByRole("dialog").textContent).toContain("Removed from current v2 · active in v1");
  });

  it("shows a file's rows and a commit's actions on focus, and closes on Escape", () => {
    mount(2);
    fireEvent.focus(item(/^data file p0-bbbb/));
    expect(screen.getByRole("dialog").textContent).toContain("ord_4821");
    fireEvent.focus(item(/^commit v2/));
    expect(screen.getByRole("dialog").textContent).toContain("00000000000000000002.json");
    expect(screen.getByRole("dialog").textContent).toContain("remove");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByRole("dialog").dataset.state).toBe("closed");
  });
});
