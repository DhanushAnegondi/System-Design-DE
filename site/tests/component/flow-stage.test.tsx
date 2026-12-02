// The default stage of a topic with no object of its own (results/sprint-2/review/template-gate.md, change 2).
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Lesson } from "@/components/page/lesson";
import { loadStage } from "@/components/proto/stage/load";
import parts from "@/components/stages/source-target-reconciliation";
import { failing, walkId, type Moment } from "@/components/stages/source-target-reconciliation/steps";
import results from "../../../data/source-target-reconciliation/derived/reconciliation.json";

vi.mock("server-only", () => ({}));

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const moments = results.moments as unknown as Moment[];

const mount = () => {
  const { trace, walk, stage } = parts();
  return render(
    <Lesson trace={trace} walk={walk!} stage={stage}>
      <h1>Title</h1>
    </Lesson>,
  );
};
// Drawn twice, wide and tall; CSS shows one. Both carry the same tiers.
const tiers = (id: string) => [...new Set([...document.querySelectorAll<HTMLElement>(`[data-id="${id}"]`)].map((el) => el.dataset.tier))];
const lit = () =>
  ["source", "target", "check", "source-to-check", "target-to-check"].filter((id) => tiers(id).join() === "accent");
const table = () => screen.getByRole("table", { name: "Source against target" });
const rowOf = (name: string) =>
  within(within(table()).getByRole("row", { name: new RegExp(`^${name}`) }))
    .getAllByRole("cell")
    .map((cell) => cell.textContent);
const next = () => userEvent.click(screen.getByRole("button", { name: "next" }));

describe("flow stage on the reconciliation page", () => {
  it("draws source, target and check with nothing lit and every check skipped before the first step", () => {
    mount();
    for (const id of ["source", "target", "check"]) expect(tiers(id)).toEqual(["active"]);
    expect(lit()).toEqual([]);
    for (const name of ["row count", "distinct orders", "sum of amount", "key diff", "row diff"]) {
      expect(rowOf(name)).toEqual([name, "", "", "skipped"]);
    }
  });

  // By hand from the captures: the source snapshot is new at steps 1 to 3 (after load 1, 2, 3); steps 4 to 6
  // reuse the third snapshot, so only the target side is new.
  it("lights the side that changed, following the step", async () => {
    mount();
    await next();
    expect(lit()).toEqual(["source", "target", "check", "source-to-check", "target-to-check"]);
    await next();
    await next();
    await next();
    expect(lit()).toEqual(["target", "check", "target-to-check"]);
  });

  // By hand: the backfill lacks 6 of the source's 160 orders, so 6 rows are only in the source and 0 only in the target.
  it("has a row for the row diff, counted per side", async () => {
    mount();
    for (let i = 0; i < 6; i++) await next();
    expect(rowOf("row diff")).toEqual(["row diff", "6", "0", "fail"]);
    expect(rowOf("key diff")).toEqual(["key diff", "6", "0", "fail"]);
  });

  it("marks fail on every row a caption names as failing", async () => {
    mount();
    for (const id of parts().trace.steps.map((s) => s.id)) {
      await next();
      const moment = moments.find((m) => walkId(m) === id)!;
      for (const name of failing(moment)) expect(rowOf(name).at(-1)).toBe("fail");
    }
  });
});

describe("loadStage", () => {
  const slug = "source-target-reconciliation";

  it("throws when a step of the trace has no entry", () => {
    const { trace } = parts();
    const extra = { ...trace, steps: [...trace.steps, { ...trace.steps[0], id: "load-9999" }] } as typeof trace;
    expect(() => loadStage(slug, extra)).toThrow(/load-9999/);
  });
});
