// Our breaker rules run as a simulation (scripts/capture_patterns.py p04): the breaker's ticks, grouped into the
// nine moments the walkthrough steps through.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/p04.json";

export { capture };

export type Tick = (typeof capture.a.breaker.ticks)[number];

export type Moment = { title: string; text: string; ticks: string; calls: string; state: string; cursor: string };

const ticks: Tick[] = capture.a.breaker.ticks;

function moment(title: string, text: string, from: number, to = from): Moment {
  const run = ticks.filter((x) => x.t >= from && x.t <= to);
  const last = run[run.length - 1];
  // A call made while the breaker was already open or half-open is a trial.
  const before = ticks[ticks.indexOf(run[0]) - 1]?.state ?? "closed";
  const trial = before !== "closed" ? "trial " : "";
  const ok = last.action === "ok";
  const calls =
    run.length === 1
      ? `${trial}${ok ? "pull succeeds" : "call fails"}`
      : ok ? `${run.length} pulls succeed` : `${run.length} calls refused`;
  return {
    title,
    text,
    ticks: run.length === 1 ? `${from} s` : `${from} to ${to} s`,
    calls,
    state: last.state === "open" ? `open until ${last.open_until} s` : last.state,
    cursor: `read up to ${last.cursor} s`,
  };
}

export const MOMENTS: Moment[] = [
  moment("All is well", "Each pull works, and the cursor moves forward.", 0, 50),
  moment("First failure", "The partner stops answering. The cursor stays put.", 60),
  moment("Second failure", "Two in a row. The breaker is still closed.", 70),
  moment("Third failure: it opens", "Three failures in a row open the breaker.", 80),
  moment("Calls are refused", "Nothing is sent to the partner.", 90, 130),
  moment("A trial fails", "60 s have passed, so one call goes out. It fails: open again.", 140),
  moment("Refused again", "The partner is left alone for another 60 s.", 150, 190),
  moment("A trial succeeds", "The partner is back. The pull asks again from the cursor.", 200),
  moment("Closed again", "The second good trial closes the breaker.", 210),
];

export const scene: Scene = {
  id: "circuit-breaker",
  name: "One outage",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...MOMENTS.map((m, i) => ({ id: `moment-${i + 1}`, title: m.title, text: m.text, zones: [], at: {} })),
  ],
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "One outage" }] };
