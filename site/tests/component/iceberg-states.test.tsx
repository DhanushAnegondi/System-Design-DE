// Expected values are read by hand from the captured run (data/orders/captured/iceberg/idempotent):
// files.json says which data files each snapshot lists, step.json says what each load changed,
// scan.json says which files a read planned.
import { describe, expect, it } from "vitest";
import { blockModel, panelModel } from "@/components/proto/iceberg/iceberg-block/model";
import { scan } from "@/player/reduce";
import type { Trace } from "@/player/types";
import fixture from "../fixtures/lab/c9.json";

const trace = fixture.trace as unknown as Trace;
const views = fixture.views as Record<string, unknown>;
const states = scan(trace);

const root = "warehouse/idempotent/db/orders";
const catalog = "warehouse/idempotent/catalog.db";
const meta = (name: string) => `${root}/metadata/${name}`;
const m0 = meta("00000-498fa678-b60e-4454-82a1-b486154c908d.metadata.json");
const m1 = meta("00001-27653bf5-4a43-4273-9d55-e9e5ebe8a8d6.metadata.json");
const m2 = meta("00002-53e237b0-5889-4229-8bc5-cccfceb7a13d.metadata.json");
const day = (d: string, name: string) => `${root}/data/placed_at_day=2026-11-${d}/${name}.parquet`;
const first = day("23", "00000-0-edd0a0d3-de31-48be-ba42-253ea014b274");
const merged = [
  day("23", "00000-0-01bd3c47-3e29-4380-a1d4-60c97cdb74fa"),
  day("23", "00000-0-fa595788-aac8-44ad-b72e-fb8c2ef46417"),
  day("24", "00000-0-283d6f3d-3dc5-4bea-b1e9-73048bd7237a"),
];

const index = (id: string) => trace.steps.findIndex((s) => s.id === id);
const model = (id: string, over: Record<string, unknown> = views) => blockModel(trace, index(id), states[index(id)].state, over);
const byState = (id: string, state: string, kind?: string) =>
  model(id)
    .items.filter((i) => i.state === state && (!kind || i.kind === kind))
    .map((i) => i.path)
    .sort();

describe("block states", () => {
  it("is empty before the first step", () => {
    const empty = blockModel(trace, -1, trace.initial, views);
    expect(empty.items).toEqual([]);
    expect(empty.pointer).toBeNull();
  });

  it("after load-0001-metadata nothing is dead and the pointer has not moved", () => {
    expect(byState("load-0001-metadata", "dead")).toEqual([]);
    expect(model("load-0001-metadata").pointer).toBe(m0);
    expect(byState("load-0001-metadata", "current")).toEqual([catalog, m0].sort());
    // Written but not committed: the new metadata file is this step's write, the data file is not dead.
    expect(byState("load-0001-metadata", "write")).toEqual([m1]);
    expect(model("load-0001-metadata").items.find((i) => i.path === first)?.state).toBe("normal");
  });

  it("after load-0002 the overwritten file is dead and 3 data files are current", () => {
    expect(byState("load-0002", "dead")).toEqual([first]);
    expect(byState("load-0002", "current", "data")).toEqual([...merged].sort());
    expect(model("load-0002").pointer).toBe(m2);
    expect(model("load-0002").items.find((i) => i.path === m2)?.state).toBe("current");
    // The current snapshot's manifest list is current, the one it replaced is not.
    expect(byState("load-0002", "current", "manifest-list")).toEqual([
      meta("snap-5414115120369836327-0-283d6f3d-3dc5-4bea-b1e9-73048bd7237a.avro"),
    ]);
  });

  it("a read lights exactly the planned files and the way to them", () => {
    expect(byState("read", "read", "data")).toEqual([
      day("24", "00000-0-283d6f3d-3dc5-4bea-b1e9-73048bd7237a"),
      day("24", "00000-0-2d629867-239c-4c9a-af60-fd19ea68da1c"),
    ]);
    expect(byState("read", "read", "catalog")).toEqual([catalog]);
    expect(byState("read", "read", "manifest-list")).toHaveLength(1);
    const pruned = model("read").items.filter((i) => i.pruned);
    expect(pruned.length).toBeGreaterThan(0);
    expect(pruned.every((i) => i.state !== "read")).toBe(true);
    expect(model("read").readLevels.map((level) => level.length).slice(0, 3)).toEqual([1, 1, 1]);
  });

  it("time travel reads the first file again although the table no longer lists it", () => {
    expect(byState("time-travel", "read", "data")).toEqual([first]);
  });

  it("expire marks what it unreferenced as dead", () => {
    const dead = byState("expire", "dead", "data");
    expect(dead).toContain(first);
    expect(dead).toContain(merged[0]);
    expect(byState("expire", "dead", "manifest-list")).toHaveLength(4);
  });

  it("places files in a 4 by 3 grid per layer, in the order the trace first writes them", () => {
    const items = model("load-0002").items;
    const pos = (path: string) => {
      const item = items.find((i) => i.path === path)!;
      return [item.layer, item.x, item.y];
    };
    expect(pos(first)).toEqual([0, -75, -90]);
    expect(pos(merged[0])).toEqual([0, -25, -90]);
    expect(pos(m0)).toEqual([3, -75, -90]);
    expect(pos(catalog)).toEqual([4, 0, 0]);
    // A fifth file starts the second row.
    const later = model("load-0003-run1-write").items.filter((i) => i.kind === "data");
    expect(later.map((i) => [i.x, i.y])).toContainEqual([-75, -52]);
  });

  it("without views it still knows the pointer, the live files and what is dead", () => {
    const bare = model("load-0002", {});
    expect(bare.items.find((i) => i.path === first)?.state).toBe("dead");
    expect(bare.items.filter((i) => i.state === "current" && i.kind === "data")).toHaveLength(3);
  });
});

describe("panel facts", () => {
  const panel = (id: string) => panelModel(trace, index(id), states[index(id)].state, views);

  it("shows the committed metadata version, snapshot, live files and records", () => {
    // load_0002: 155 rows before, step.json rows_inserted 3.
    expect(panel("load-0002").chips).toEqual([
      ["metadata", "v2"],
      ["snapshot", "5414…6327"],
      ["live files", "3"],
      ["records", "158"],
    ]);
    expect(panel("load-0002").op).toBe("write");
    expect(panel("read").op).toBe("read");
    expect(panel("expire").op).toBe("maint");
  });

  it("lists the snapshots of the current metadata and marks the current one", () => {
    const rows = panel("load-0002").snapshots;
    expect(rows.map((r) => [r.id, r.operation, r.state])).toEqual([
      ["1673…7993", "append", ""],
      ["7950…3034", "overwrite", ""],
      ["8042…3047", "append", ""],
      ["5414…6327", "append", "cur"],
    ]);
    expect(rows[3].records).toBe("158");
  });

  it("strikes the snapshots expire removed", () => {
    const rows = panel("expire").snapshots;
    expect(rows.find((r) => r.id === "1673…7993")?.state).toBe("expired");
    expect(rows.filter((r) => r.state === "cur")).toHaveLength(1);
  });

  it("logs the last five steps, newest first", () => {
    const log = panel("load-0002").log.map((entry) => entry.text);
    expect(log).toEqual(trace.steps.slice(2, 7).map((s) => s.title).reverse());
    expect(panel("create").log).toHaveLength(1);
  });
});
