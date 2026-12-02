// The numbers the lesson names, read from the simulation (scripts/capture_patterns.py p04).
import { Rows } from "@/components/page/data-blocks";
import { capture, type Tick } from "./scenes";
import { Simulated } from "@/components/proto/readouts/simulated";

const { a, b, practice, estimate, rules } = capture;
const ways = [
  ["No breaker", a.none],
  ["Retry only", a.retry],
  ["Breaker", a.breaker],
] as const;

export const Costs = () => (
  <>
    <Simulated />
    <Rows
      caption="What each way cost, 0 to 290 s"
      rows={ways.map(([way, run]) => ({
        way,
        "calls sent": String(run.sent),
        "calls failed": String(run.failed),
        "calls refused": String(run.refused),
        "waiting": `${run.wait_seconds} s`,
      }))}
    />
    <p>
      The waiting time uses an assumed {rules.failed_call_seconds} s for each failed call, and that time is not added to the clock.
    </p>
  </>
);

export const Recovery = () => (
  <>
    <Simulated />
    <Rows
      caption={`Partner back at ${b.down_to} s`}
      rows={[
        { way: "No breaker", "first good pull": `${b.none.first_ok_after_recovery} s` },
        { way: "Breaker", "first good pull": `${b.breaker.first_ok_after_recovery} s` },
      ]}
    />
  </>
);

export function CursorStory() {
  const stuck = (a.breaker.ticks as Tick[]).filter((x) => x.action !== "ok");
  const resume = (a.breaker.ticks as Tick[]).find((x) => x.t > stuck[stuck.length - 1].t)!;
  return (
    <p>
      In the breaker run the cursor stays at {stuck[0].cursor} s from {stuck[0].t} s to {stuck[stuck.length - 1].t} s. Then the pull at {resume.t} s asks from {resume.read_from} s.
    </p>
  );
}

export const Estimate = () => (
  <p>
    Estimated, assuming {estimate.separate_failing_calls / rules.threshold} workers that call one after another and a limit of {rules.threshold} failures: with a breaker each, up to {estimate.separate_failing_calls} failing calls go out before all are open. With one shared breaker, it opens after {estimate.shared_failing_calls}.
  </p>
);

export function PracticeAnswer({ only }: { only: "open" | "calls" | "first" | "close" }) {
  const ticks = practice.breaker.ticks as Tick[];
  const opened = ticks.find((x) => x.state === "open")!;
  if (only === "open") {
    return <p>Failures at {ticks.filter((x) => x.action === "failed").map((x) => `${x.t} s`).join(", ")}: it opens at {opened.t} s and stays open until {opened.open_until} s.</p>;
  }
  if (only === "calls") {
    const refused = ticks.filter((x) => x.action === "refused");
    return (
      <p>
        {practice.breaker.refused} refused ({refused[0].t} s to {refused[refused.length - 1].t} s), {practice.breaker.sent} of {ticks.length} sent, {practice.breaker.failed} failed.
      </p>
    );
  }
  if (only === "first") {
    return <p>With the breaker: {practice.breaker.first_ok_after_recovery} s. Without it: {practice.none.first_ok_after_recovery} s.</p>;
  }
  const closed = ticks.find((x) => x.t > opened.t && x.state === "closed")!;
  return <p>It closes at {closed.t} s, after the second good trial.</p>;
}
