import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement as h } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Trace } from "@/generated/trace";
import { playerKey } from "@/player/keyboard";
import { dwell, initialCtx, transition } from "@/player/machine";
import { PlayerProvider, useFile, usePlayer, usePlayerKeys, usePointer, useStep, useStepMotion, useTrace } from "@/player/provider";
import type { MotionCtrl, Move, PlayerCtx, PlayerEvent, PlayerStatus } from "@/player/types";

// 3 steps, so index 1 is the middle and 2 the last.
const at = (status: PlayerStatus, index: number, patch: Partial<PlayerCtx> = {}): PlayerCtx =>
  ({ ...initialCtx(3), status, index: index as PlayerCtx["index"], ...patch });
type Plain = "PLAY" | "PAUSE" | "NEXT" | "PREV" | "RESET" | "TICK" | "STEP_DONE";
const E = (type: Plain): PlayerEvent => ({ type });
const SEEK = (to: number): PlayerEvent => ({ type: "SEEK", to });
const RM = { reducedMotion: true };
const PLAYING = { resumeTo: "playing" as const };

// One line per row of 03 section 3.4, plus both sides of its guards.
const rows: [string, PlayerCtx, PlayerEvent, PlayerCtx][] = [
  ["idle PLAY", at("idle", -1), E("PLAY"), at("playing", 0)],
  ["idle NEXT", at("idle", -1), E("NEXT"), at("stepping", 0)],
  ["idle NEXT rm", at("idle", -1, RM), E("NEXT"), at("paused", 0, RM)],
  ["idle SEEK", at("idle", -1), SEEK(2), at("paused", 2)],
  ["idle SEEK past end", at("idle", -1), SEEK(9), at("paused", 2)],
  ["idle SEEK below start", at("idle", -1), SEEK(-5), at("paused", 0)],
  ["playing PAUSE", at("playing", 1), E("PAUSE"), at("paused", 1)],
  ["playing TICK", at("playing", 1), E("TICK"), at("playing", 2)],
  ["playing TICK at end", at("playing", 2), E("TICK"), at("ended", 2)],
  ["playing NEXT", at("playing", 1), E("NEXT"), at("playing", 2)],
  ["playing PREV", at("playing", 1), E("PREV"), at("paused", 0)],
  ["playing SEEK", at("playing", 1), SEEK(0), at("paused", 0)],
  ["paused PLAY", at("paused", 1), E("PLAY"), at("playing", 2)],
  ["paused PLAY at end", at("paused", 2), E("PLAY"), at("playing", 0)],
  ["paused NEXT", at("paused", 1), E("NEXT"), at("stepping", 2)],
  ["paused NEXT rm", at("paused", 1, RM), E("NEXT"), at("paused", 2, RM)],
  ["paused PREV", at("paused", 0), E("PREV"), at("paused", -1)],
  ["paused SEEK", at("paused", 1), SEEK(2), at("paused", 2)],
  ["stepping STEP_DONE", at("stepping", 1), E("STEP_DONE"), at("paused", 1)],
  ["stepping STEP_DONE resumes playing", at("stepping", 1, PLAYING), E("STEP_DONE"), at("playing", 1, PLAYING)],
  ["stepping NEXT", at("stepping", 1), E("NEXT"), at("stepping", 2)],
  ["stepping PREV", at("stepping", 1), E("PREV"), at("paused", 0)],
  ["stepping PLAY", at("stepping", 1), E("PLAY"), at("playing", 1, PLAYING)],
  ["stepping SEEK", at("stepping", 1), SEEK(0), at("paused", 0)],
  ["stepping PLAY at end", at("stepping", 2), E("PLAY"), at("playing", 0)],
  ["ended PLAY", at("ended", 2), E("PLAY"), at("playing", 0)],
  ["ended PREV", at("ended", 2), E("PREV"), at("paused", 1)],
  ["ended SEEK", at("ended", 2), SEEK(0), at("paused", 0)],
];

// Every (state, event) pair the table does not list.
const unlisted: [PlayerStatus, number, (Plain | "SEEK")[]][] = [
  ["idle", -1, ["PAUSE", "PREV", "TICK", "STEP_DONE"]],
  ["playing", 1, ["PLAY", "STEP_DONE"]],
  ["paused", 1, ["PAUSE", "TICK", "STEP_DONE"]],
  ["stepping", 1, ["PAUSE", "TICK"]],
  ["ended", 2, ["PAUSE", "NEXT", "TICK", "STEP_DONE"]],
];
const statuses = unlisted.map(([status, index]) => [status, index] as const);

describe("transition", () => {
  it("starts idle before step 0", () => {
    expect(initialCtx(3)).toEqual({ status: "idle", index: -1, total: 3, speed: 1, reducedMotion: false, resumeTo: "paused" });
  });

  it.each(rows)("%s", (_, from, event, to) => {
    expect(transition(from, event)).toEqual(to);
  });

  it.each(unlisted.flatMap(([status, index, types]) => types.map((type) => [status, type, index] as const)))(
    "%s ignores %s",
    (status, type, index) => {
      const from = at(status, index);
      expect(transition(from, type === "SEEK" ? SEEK(0) : E(type))).toBe(from);
    },
  );

  it.each<[string, PlayerCtx, PlayerEvent]>([
    ["NEXT at the last step, playing", at("playing", 2), E("NEXT")],
    ["NEXT at the last step, paused", at("paused", 2), E("NEXT")],
    ["NEXT at the last step, stepping", at("stepping", 2), E("NEXT")],
    ["PREV before step 0, paused", at("paused", -1), E("PREV")],
    ["SEEK to NaN", at("paused", 1), SEEK(Number.NaN)],
  ])("guard: %s does nothing", (_, from, event) => {
    expect(transition(from, event)).toBe(from);
  });

  it.each(statuses)("RESET from %s lands idle -1 and keeps speed and motion setting", (status, index) => {
    const kept = { speed: 2 as const, reducedMotion: true };
    expect(transition(at(status, index, { ...kept, ...PLAYING }), E("RESET"))).toEqual(at("idle", -1, kept));
  });

  it.each(statuses)("SPEED and RM keep %s and the index", (status, index) => {
    expect(transition(at(status, index), { type: "SPEED", to: 2 })).toEqual(at(status, index, { speed: 2 }));
    const rm = transition(at(status, index), { type: "RM", on: true });
    expect(rm).toEqual(at(status === "stepping" ? "paused" : status, index, RM));
    expect(transition(rm, { type: "RM", on: false }).reducedMotion).toBe(false);
  });

  it("RM on while stepping goes to resumeTo", () => {
    expect(transition(at("stepping", 1, PLAYING), { type: "RM", on: true }).status).toBe("playing");
  });

  it.each(statuses)("NEXT under reduced motion from %s never enters stepping", (status, index) => {
    let ctx = transition(at(status, index), { type: "RM", on: true });
    for (let i = 0; i < 4; i++) {
      ctx = transition(ctx, E("NEXT"));
      expect(ctx.status).not.toBe("stepping");
    }
  });
});

// Steps: 0 writes a file (appear), 1 writes a file (appear), 2 moves a pointer (swap).
const trace: Trace = JSON.parse(readFileSync(join(process.cwd(), "tests/fixtures/capture/traces/concept-commit.json"), "utf8"));

describe("dwell", () => {
  // DS 2.9: appear = enter 700 + paint 350; swap = vanish 550. Rest 1200. Speed divides both.
  it.each<[number, 1 | 2, boolean, number]>([
    [0, 1, false, 2250],
    [0, 2, false, 1125],
    [2, 1, false, 1750],
    [0, 1, true, 1200],
    [2, 2, true, 600],
  ])("step %s at %sx, rm %s: %s ms", (index, speed, rm, ms) => {
    expect(dwell(trace.steps[index], speed, rm)).toBe(ms);
  });

  it("takes a stage's own movement time in place of the move's, and none under reduced motion", () => {
    const step = { ...trace.steps[0], caption: "x".repeat(125) };
    expect(dwell(step, 1, false, 7870)).toBe(7870 + 3125);
    expect(dwell(step, 2, false, 7870)).toBe((7870 + 3125) / 2);
    expect(dwell(step, 1, true, 7870)).toBe(3125);
  });

  // Reading time is 25 ms a character (never under the 1200 rest), after the move. Step 0 appears (1050), step 2 swaps (550).
  it.each<[number, number, 1 | 2, boolean, number]>([
    [0, 125, 1, false, 4175],
    [2, 125, 1, false, 3675],
    [0, 200, 2, false, 3025],
    [0, 125, 1, true, 3125],
  ])("step %s with a %s character caption at %sx, rm %s: %s ms", (index, length, speed, rm, ms) => {
    expect(dwell({ ...trace.steps[index], caption: "x".repeat(length) }, speed, rm)).toBe(ms);
  });
});

describe("playerKey", () => {
  const key = (k: string, more: object = {}) =>
    playerKey({ key: k, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, ...more });

  it.each([
    [" ", "toggle"], ["k", "toggle"], ["K", "toggle"], ["ArrowRight", "next"], ["l", "next"],
    ["ArrowLeft", "prev"], ["j", "prev"], ["Home", "reset"], ["End", "last"], ["1", "speed1"], ["2", "speed2"],
    ["Escape", null], ["x", null], ["constructor", null],
  ])("%s -> %s", (k, command) => {
    expect(key(k)).toBe(command);
  });

  it.each(["shiftKey", "altKey", "ctrlKey", "metaKey"])("leaves %s chords alone", (modifier) => {
    expect(key("ArrowLeft", { [modifier]: true })).toBeNull();
  });
});

describe("PlayerProvider", () => {
  let reduced = false;
  let renders = 0;
  let ran: MotionCtrl[] = [];
  let finish: () => void = () => {};
  const media = new Set<() => void>();

  beforeEach(() => {
    vi.useFakeTimers();
    reduced = false;
    renders = 0;
    ran = [];
    window.history.replaceState(null, "", "/");
    media.clear();
    window.matchMedia = (() => ({
      get matches() {
        return reduced;
      },
      addEventListener: (_: string, listener: () => void) => media.add(listener),
      removeEventListener: (_: string, listener: () => void) => media.delete(listener),
    })) as unknown as typeof window.matchMedia;
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  function Probe() {
    const { status, index, total, speed, play, pause, next, prev, reset, seek, setSpeed } = usePlayer();
    const button = (name: string, onClick: () => void) => h("button", { key: name, onClick }, name);
    return h(
      "div",
      { "data-testid": "region", onKeyDown: usePlayerKeys() },
      h("output", { "data-testid": "ctx" }, `${status} ${index}/${total} ${speed}x`),
      h("output", { "data-testid": "step" }, `${useStep()?.id ?? "none"} ${useTrace().id}`),
      button("play", play), button("pause", pause), button("next", next), button("prev", prev),
      button("reset", reset), button("seek0", () => seek(0)), button("seek2", () => seek(2)), button("fast", () => setSpeed(2)),
      h("input", { "aria-label": "text" }),
    );
  }
  function Slice() {
    renders++;
    const file = useFile("warehouse/db/orders/data/a.parquet");
    return h("output", { "data-testid": "slice" }, `${usePointer("catalog:db.orders") ?? "-"} ${file?.bytes ?? "-"}`);
  }
  function Motion({ move }: { move: Move }) {
    useStepMotion(move, (ctrl) => {
      ran.push(ctrl);
      return new Promise<void>((resolve) => (finish = resolve));
    });
    return null;
  }

  const mount = () =>
    render(h(PlayerProvider, { id: "qp", trace, children: [h(Probe, { key: 1 }), h(Slice, { key: 2 }), h(Motion, { key: 3, move: "appear" })] }));
  const ctx = () => screen.getByTestId("ctx").textContent;
  const click = (name: string) => act(() => void fireEvent.click(screen.getByText(name)));
  const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
  // true when the player took the key (it calls preventDefault)
  const press = (key: string, target = screen.getByTestId("region")) => {
    let untouched = true;
    act(() => void (untouched = fireEvent.keyDown(target, { key })));
    return !untouched;
  };

  it("plays on the dwell of each step to ended, then replays", () => {
    mount();
    expect(ctx()).toBe("idle -1/3 1x");
    expect(screen.getByTestId("step").textContent).toBe("none concept-commit");
    click("play");
    wait(2249);
    expect(ctx()).toBe("playing 0/3 1x");
    wait(1);
    expect(ctx()).toBe("playing 1/3 1x");
    wait(2250);
    expect(ctx()).toBe("playing 2/3 1x");
    expect(screen.getByTestId("step").textContent).toBe("swap-pointer concept-commit");
    wait(1750);
    expect(ctx()).toBe("ended 2/3 1x");
    click("play");
    expect(ctx()).toBe("playing 0/3 1x");
  });

  it("halves the dwell at 2x and stops ticking when paused", () => {
    mount();
    click("fast");
    click("play");
    wait(1125);
    expect(ctx()).toBe("playing 1/3 2x");
    click("pause");
    wait(10000);
    expect(ctx()).toBe("paused 1/3 2x");
  });

  it("ends stepping after the primary duration when no motion resolves first", () => {
    mount();
    click("next");
    wait(1049);
    expect(ctx()).toBe("stepping 0/3 1x");
    wait(1);
    expect(ctx()).toBe("paused 0/3 1x");
    expect(ran[0].signal.aborted).toBe(true);
  });

  it("ends stepping as soon as the registered motion resolves", async () => {
    mount();
    click("next");
    expect(ran).toHaveLength(1);
    expect(ran[0]).toMatchObject({ speed: 1 });
    await act(async () => finish());
    expect(ctx()).toBe("paused 0/3 1x");
    expect(ran[0].signal.aborted).toBe(false);
  });

  it("aborts a running motion on the next step, and its late resolve does not end the new one", async () => {
    mount();
    click("next");
    const stale = finish;
    click("next");
    expect(ran.map((c) => c.signal.aborted)).toEqual([true, false]);
    await act(async () => stale());
    expect(ctx()).toBe("stepping 1/3 1x");
  });

  it("aborts a running motion on pause, and runs only for its own move", () => {
    mount();
    click("play");
    click("pause");
    expect(ran[0].signal.aborted).toBe(true);
    click("seek2");
    click("prev");
    click("next"); // step 2 is a swap, this component registered appear
    expect(ran).toHaveLength(1);
  });

  it("seeks during a step animation: aborts it, pauses, and the late resolve changes nothing", async () => {
    mount();
    click("next");
    const stale = finish;
    click("seek2");
    expect(ran[0].signal.aborted).toBe(true);
    expect(ctx()).toBe("paused 2/3 1x");
    await act(async () => stale());
    wait(10000);
    expect(ctx()).toBe("paused 2/3 1x");
  });

  it("aborts a running motion on a seek to the step already shown", () => {
    mount();
    click("next");
    click("seek0");
    expect(ctx()).toBe("paused 0/3 1x");
    expect(ran[0].signal.aborted).toBe(true);
  });

  it("aborts and settles a running step when reduced motion is switched on", () => {
    mount();
    click("next");
    reduced = true;
    act(() => media.forEach((listener) => listener()));
    expect(ran[0].signal.aborted).toBe(true);
    expect(ctx()).toBe("paused 0/3 1x");
  });

  it("never runs motion or enters stepping under reduced motion", () => {
    reduced = true;
    mount();
    click("next");
    expect(ctx()).toBe("paused 0/3 1x");
    click("play");
    wait(1200);
    expect(ctx()).toBe("playing 2/3 1x");
    expect(ran).toHaveLength(0);
  });

  it("lands paused on a deep link, writes the step to the hash and clears it on reset", () => {
    window.history.replaceState(null, "", "/?a=1#load=naive&qp=1");
    const entries = window.history.length;
    mount();
    expect(ctx()).toBe("paused 1/3 1x");
    click("prev");
    expect(window.location.hash).toBe("#load=naive&qp=0");
    expect(window.location.search).toBe("?a=1");
    click("reset");
    expect(window.location.hash).toBe("#load=naive");
    expect(window.history.length).toBe(entries);
  });

  it("clamps a deep link past the end and rewrites it", () => {
    window.history.replaceState(null, "", "#qp=40");
    mount();
    expect(ctx()).toBe("paused 2/3 1x");
    expect(window.location.hash).toBe("#qp=2");
  });

  it("leaves a plain anchor alone", () => {
    window.history.replaceState(null, "", "#intro");
    mount();
    expect(ctx()).toBe("idle -1/3 1x");
    expect(window.location.hash).toBe("#intro");
  });

  it("re-renders a slice consumer only when its slice changes", () => {
    mount();
    const before = renders;
    click("fast"); // changes ctx only
    expect(renders).toBe(before);
    click("seek2");
    expect(renders).toBe(before + 1);
    expect(screen.getByTestId("slice").textContent).toBe("warehouse/db/orders/metadata/v1.json 100");
  });

  it("drives the player from the keyboard inside the region", () => {
    mount();
    expect(press("End")).toBe(true);
    expect(ctx()).toBe("paused 2/3 1x");
    press("j");
    expect(ctx()).toBe("paused 1/3 1x");
    press("2");
    press("k");
    expect(ctx()).toBe("playing 2/3 2x");
    press(" ");
    expect(ctx()).toBe("paused 2/3 2x");
    press("Home");
    expect(ctx()).toBe("idle -1/3 2x");
    press("l");
    expect(ctx()).toBe("stepping 0/3 2x");
  });

  it("takes 1 and the arrow keys inside the region", () => {
    mount();
    press("2");
    expect(press("1")).toBe(true);
    expect(ctx()).toBe("idle -1/3 1x");
    expect(press("ArrowRight")).toBe(true);
    expect(ctx()).toBe("stepping 0/3 1x");
    expect(press("ArrowLeft")).toBe(true);
    expect(ctx()).toBe("paused -1/3 1x");
  });

  it("leaves typing, a focused button's Space and already handled keys alone", () => {
    mount();
    expect(press("l", screen.getByLabelText("text"))).toBe(false);
    expect(press(" ", screen.getByText("next"))).toBe(false);
    screen.getByText("play").addEventListener("keydown", (event) => event.preventDefault());
    press("ArrowRight", screen.getByText("play"));
    expect(ctx()).toBe("idle -1/3 1x");
  });

  it("fails loudly outside a provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(h(Slice))).toThrow("PlayerProvider");
    vi.restoreAllMocks();
  });
});
