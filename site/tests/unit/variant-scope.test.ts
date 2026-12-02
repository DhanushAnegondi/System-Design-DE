import { act, cleanup, renderHook } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { useVariantScope, VariantScope } from "@/components/page/variant-scope";
import architecture from "@/generated/architecture/idempotent-hourly-orders-load.json";
import naive from "@/generated/traces/question-naive.json";
import loads from "@/generated/traces/question-loads.json";
import type { Trace } from "@/player/types";

const traces = [naive, loads] as unknown as Trace[];

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const mount = (given = traces) =>
  renderHook(() => useVariantScope(), {
    wrapper: ({ children }: { children: ReactNode }) =>
      createElement(VariantScope, { variants: architecture.variants, traces: given } as Parameters<typeof VariantScope>[0], children),
  });

// Hand-derived from the traces' phase column: question-loads has initial 0-7, rerun 8-10, backfill 11-13;
// question-naive has initial 0-6, rerun 7-8, backfill 9.
describe("VariantScope", () => {
  it("starts on the first load and run variants, before the first step", () => {
    const { result } = mount();
    expect([result.current.load, result.current.run, result.current.player.index]).toEqual(["naive", "initial", -1]);
    expect(result.current.loads.map((v) => v.id)).toEqual(["naive", "idempotent"]);
    expect(result.current.runs.map((v) => v.id)).toEqual(["initial", "rerun", "backfill"]);
  });

  it("plays the load variant's trace, from step 0 after a switch", () => {
    const { result } = mount();
    expect(result.current.trace.id).toBe("question-naive");
    act(() => result.current.setLoad("idempotent"));
    expect([result.current.trace.id, result.current.player.index]).toEqual(["question-loads", 0]);
    act(() => result.current.player.seek(5));
    act(() => result.current.setLoad("naive"));
    expect([result.current.trace.id, result.current.player.index, result.current.run]).toEqual(["question-naive", 0, "initial"]);
    expect(window.location.hash).toBe("#qp=0");
  });

  // From the phase column above: the first step of the same run in the other load.
  it.each([
    ["naive", 8, "idempotent", 8, "rerun"],
    ["naive", 9, "idempotent", 11, "backfill"],
    ["idempotent", 10, "naive", 7, "rerun"],
    ["idempotent", 13, "naive", 9, "backfill"],
  ])("keeps the run on a switch: %s step %i to %s step %i", (from, at, to, index, run) => {
    const { result } = mount();
    act(() => result.current.setLoad(from));
    act(() => result.current.player.seek(at));
    act(() => result.current.setLoad(to));
    expect([result.current.load, result.current.player.index, result.current.run]).toEqual([to, index, run]);
    expect(window.location.hash.slice(1).split("&")).toContain(`qp=${index}`);
  });

  it("restores the load and the step from the URL", () => {
    window.history.replaceState(null, "", "/#load=idempotent&qp=11");
    const { result } = mount();
    expect([result.current.load, result.current.player.index]).toEqual(["idempotent", 11]);
    expect(window.location.hash.slice(1).split("&").sort()).toEqual(["load=idempotent", "qp=11"]);
  });

  it("keeps the load in the URL while stepping, after a reset and after a source anchor", () => {
    const { result } = mount();
    act(() => result.current.setLoad("idempotent"));
    act(() => result.current.player.reset());
    expect(window.location.hash).toBe("#load=idempotent");
    window.history.replaceState(null, "", "/#src-postgres");
    act(() => result.current.player.seek(4));
    expect(window.location.hash.slice(1).split("&").sort()).toEqual(["load=idempotent", "qp=4"]);
  });

  it("keeps the step when the selected load is chosen again", () => {
    const { result } = mount();
    act(() => result.current.player.seek(3));
    act(() => result.current.setLoad("naive"));
    expect(result.current.player.index).toBe(3);
  });

  it.each([
    ["naive", "rerun", 7],
    ["naive", "backfill", 9],
    ["idempotent", "rerun", 8],
    ["idempotent", "backfill", 11],
  ])("load=%s run=%s seeks to step %i", (load, run, index) => {
    const { result } = mount();
    act(() => result.current.setLoad(load));
    act(() => result.current.setRun(run));
    expect([result.current.player.index, result.current.run]).toEqual([index, run]);
  });

  it("reads run from the step the player is on", () => {
    const { result } = mount();
    act(() => result.current.player.seek(6));
    expect(result.current.run).toBe("initial");
    act(() => result.current.player.next());
    expect(result.current.run).toBe("rerun");
  });

  it("gives the player's state at the current step", () => {
    const { result } = mount();
    expect(result.current.state).toEqual(naive.initial);
    act(() => result.current.setRun("backfill"));
    expect(result.current.state.rows["db.orders_naive"]).toHaveLength(naive.final.rows["db.orders_naive"].length);
  });

  it("refuses a load variant whose trace was not given", () => {
    expect(() => mount([loads as unknown as Trace])).toThrow("no trace question-naive");
  });

  it("refuses an unknown run variant", () => {
    const { result } = mount();
    expect(() => result.current.setRun("nope")).toThrow("no run variant nope");
  });
});
