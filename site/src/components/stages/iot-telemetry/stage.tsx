"use client";

// Probe s-17 in one hour: what arrived on the left, what the hourly row says under it. Rows keep their place, so a
// change of state is seen where it happens; nothing moves at rest or under reduced motion.
import { StageBar } from "@/components/page/lesson";
import { PhaseList } from "@/components/proto/readouts/phase-list";
import { Simulated } from "@/components/proto/readouts/simulated";
import { PlayerProvider, usePlayerKeys, useStep } from "@/player/provider";
import { hourRow } from "./rules";
import { ARRIVED, trace } from "./scenes";

const STAGE = "iot-stage";

type State = "waiting" | "counted" | "resend" | "missing" | "late";
const WORDS: Record<State, string> = { waiting: "not yet", counted: "counted", resend: "resend, not counted", missing: "never arrived", late: "an hour late, counted" };

const ROWS = [
  { name: "reading 1", value: "-18.0", at: (s: number): State => (s >= 1 ? "counted" : "waiting") },
  { name: "reading 2", value: "-17.0", at: (s: number): State => (s >= 1 ? "counted" : "waiting") },
  { name: "reading 2 again", value: "-17.0", at: (s: number): State => (s >= 2 ? "resend" : "waiting") },
  { name: "reading 3", value: "", at: (s: number): State => (s >= 3 ? "missing" : "waiting") },
  { name: "reading 4", value: "-16.0", at: (s: number): State => (s >= 4 ? "late" : "waiting") },
];

function Hour() {
  const step = useStep();
  const index = step ? step.index + 1 : 0;
  const row = hourRow(ARRIVED[index]);
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[28rem] flex-col gap-3">
      <Simulated />
      <p className="font-mono text-mono-sm text-muted-foreground">probe s-17, hour 14:00, degrees C</p>
      {/* Lines, not boxes: a bordered pill reads as a button (SI-1). */}
      <ul className="m-0! flex list-none! flex-col divide-y divide-divider border-y border-divider pl-0!">
        {ROWS.map((r) => {
          const state = r.at(index);
          return (
            <li
              key={r.name}
              data-reading=""
              data-state={state}
              className={`grid grid-cols-[minmax(0,1fr)_3.5rem] gap-x-3 px-3 py-1 font-mono text-mono-md motion-safe:transition-colors sm:grid-cols-[9rem_3.5rem_minmax(0,1fr)] ${state === "late" ? "bg-(--accent-tint)" : ""} ${state === "waiting" ? "text-muted-foreground" : ""}`}
            >
              <span>{r.name}</span>
              <span className="text-right">{state === "waiting" || !r.value ? "" : r.value}</span>
              <span className="col-span-2 text-muted-foreground sm:col-span-1">{WORDS[state]}</span>
            </li>
          );
        })}
      </ul>
      <dl data-hour="" className="grid grid-cols-2 gap-3 rounded-md bg-plate px-3 py-2">
        <div>
          <dt className="text-muted-foreground">coverage</dt>
          <dd className="font-mono text-mono-md">{row.coverage}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">average</dt>
          <dd className="font-mono text-mono-md">{row.average === null ? "empty" : row.average.toFixed(1)}</dd>
        </div>
      </dl>
    </div>
  );
}

function Walk() {
  const onKeyDown = usePlayerKeys();
  return (
    <section aria-label="One sensor, one hour walkthrough" onKeyDown={onKeyDown} className="mx-auto mt-3 flex w-full max-w-2xl min-w-0 flex-col gap-3">
      <div id={STAGE} data-walkthrough-stage className="min-w-0">
        <Hour />
      </div>
      <div data-stage-phases className="min-w-0 [&_[role=status]]:hidden">
        <PhaseList />
      </div>
      <StageBar playerId={STAGE} empty="Nothing has arrived for this hour yet." />
    </section>
  );
}

export function HourStage() {
  return (
    <PlayerProvider id="iot" trace={trace}>
      <Walk />
    </PlayerProvider>
  );
}
