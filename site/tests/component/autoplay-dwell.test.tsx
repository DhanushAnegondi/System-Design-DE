// PA-3: autoplay holds a step for its move plus its reading time, then advances. The deadlines are worked by hand:
// move 2000 ms; reading max(1200, characters x 25).
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { stepMs as cdcMs, trace as cdc } from "@/components/stages/cdc-wal-debezium/scenes";
import { trace } from "@/components/stages/errors-and-replay/scenes";
import { PlayerProvider, usePlayer } from "@/player/provider";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const captions = ["Short.", "x".repeat(100), "Last."];
const three = { ...trace, steps: trace.steps.slice(0, 3).map((step, i) => ({ ...step, caption: captions[i] })) as typeof trace.steps };
const stepMs = Object.fromEntries(three.steps.map((step) => [step.id, 2000]));

function Probe() {
  const { index, play } = usePlayer();
  return <button onClick={play}>step {index + 1}</button>;
}

it("advances a short and then a long caption exactly when due", () => {
  vi.useFakeTimers();
  render(
    <PlayerProvider trace={three} stepMs={stepMs}>
      <Probe />
    </PlayerProvider>,
  );
  const shown = () => screen.getByRole("button").textContent;
  act(() => screen.getByRole("button").click());
  expect(shown()).toBe("step 1");
  for (const [step, due] of [[1, 2000 + 1200], [2, 2000 + 2500]] as const) {
    act(() => void vi.advanceTimersByTime(due - 1));
    expect(shown()).toBe(`step ${step}`);
    act(() => void vi.advanceTimersByTime(1));
    expect(shown()).toBe(`step ${step + 1}`);
  }
});

it("holds a real moving stage for its own move plus its caption, two steps running", () => {
  vi.useFakeTimers();
  render(
    <PlayerProvider trace={cdc} stepMs={cdcMs}>
      <Probe />
    </PlayerProvider>,
  );
  const shown = () => screen.getByRole("button").textContent;
  act(() => screen.getByRole("button").click());
  // Run 1: a 700 ms move and 105 characters x 25 = 2625 ms. App at work: 700 ms and 89 x 25 = 2225 ms.
  for (const [step, due] of [[1, 700 + 2625], [2, 700 + 2225]] as const) {
    act(() => void vi.advanceTimersByTime(due - 1));
    expect(shown()).toBe(`step ${step}`);
    act(() => void vi.advanceTimersByTime(1));
    expect(shown()).toBe(`step ${step + 1}`);
  }
});
