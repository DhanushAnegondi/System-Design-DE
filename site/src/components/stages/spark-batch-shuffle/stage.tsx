"use client";

// One job top to bottom: read stage, shuffle, final stage. Every slot is fixed, so only the values change while
// stepping or switching the question.
import { useState } from "react";
import { Segmented } from "@/components/proto/controls/segmented";
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { hotStation, partialRows, readTasks } from "./rules";
import { MOMENTS, READY } from "./scenes";

type Question = "total" | "number";

const READS = readTasks(40);
const hot = hotStation(40, 0.3, 200);
const box = (live: boolean) => `rounded-md border p-2 motion-safe:transition-colors motion-safe:duration-500 ${live ? "border-accent bg-(--accent-tint)" : "border-edge bg-plate"}`;

// The total view counts rows per station and the numbering view bytes per task. Only bytes per task get bars (percent
// of the hot task's bytes).
const FINAL: Record<Question, { labels: [string, string]; hot: string; other: string; bars: [number, number]; shuffle: string; written: string }> = {
  total: {
    shuffle: `at most ${partialRows(300, READS).toLocaleString("en-US")} partial rows, if each read task sends one per station`,
    labels: ["Busiest station", "Each other station"],
    hot: `at most ${READS} partial rows`,
    other: `at most ${READS} partial rows each`,
    bars: [0, 0],
    written: "300 station totals written",
  },
  number: {
    shuffle: "every kept ride goes to its station's task",
    labels: ["Busy station's task", "Rest, per task"],
    hot: `${hot.hotGb} GB or more`,
    other: `about ${Math.round(hot.otherMb / 10) * 10} MB on average`,
    bars: [100, (hot.otherMb / (hot.hotGb * 1024)) * 100],
    written: "199 tasks done, 1 still running: the write waits",
  },
};

export function SparkStage() {
  const [question, setQuestion] = useState<Question>("total");
  const step = useStep();
  const index = step ? step.index : -1;
  const m = MOMENTS[index] ?? READY;
  const q = FINAL[question];
  const bar = (width: number) => (
    <span aria-hidden="true" className="block h-2 rounded-sm bg-edge">
      <span data-bar="" className={`block h-2 rounded-sm motion-safe:transition-[width] motion-safe:duration-500 ${m.final ? "bg-accent" : ""}`} style={{ width: `${m.final ? width : 0}%` }} />
    </span>
  );
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-lg flex-col gap-2 font-mono text-mono-sm">
      <div className="flex flex-col items-center gap-2">
        <Simulated />
        <Segmented
          label="Which question the job answers"
          variant="pills"
          value={question}
          onChange={(v) => setQuestion(v as Question)}
          options={[{ value: "total", label: "Total per station" }, { value: "number", label: "Number each ride" }]}
        />
      </div>
      <div className={box(index === 1)}>
        <p className="m-0! font-semibold">Job</p>
        <p className="m-0!" data-job="">{m.job ? "started by the write" : "not started"}</p>
      </div>
      <div className={box(index === 2)}>
        <p className="m-0! font-semibold">Stage 1: read and filter</p>
        <p className="m-0!" data-read="">{m.read ? `about ${READS} tasks` : "waiting"}</p>
      </div>
      <div className={box(index === 3)}>
        <p className="m-0! font-semibold">Shuffle by station</p>
        <p className="m-0! min-h-[3lh] sm:min-h-[2lh]" data-shuffle="">{m.shuffle ? q.shuffle : "nothing moved"}</p>
      </div>
      <div className={box(index === 4)}>
        <p className="m-0! font-semibold">Stage 2: about 200 tasks</p>
        <dl className="m-0! mt-1! grid grid-cols-[7rem_1fr] items-center gap-x-2 gap-y-1 [&_dd]:m-0!">
          <dt>{q.labels[0]}</dt>
          <dd data-hot="">{m.final ? q.hot : "waiting"}</dd>
          <dd className="col-span-2">{bar(q.bars[0])}</dd>
          <dt>{q.labels[1]}</dt>
          <dd data-other="">{m.final ? q.other : "waiting"}</dd>
          <dd className="col-span-2">{bar(q.bars[1])}</dd>
        </dl>
      </div>
      <div className={box(index === 5)}>
        <p className="m-0! font-semibold">The day&apos;s report</p>
        <p className="m-0! min-h-[2lh] sm:min-h-[1lh]" data-result="">{m.written ? q.written : "nothing written"}</p>
      </div>
      <p className="m-0! text-muted-foreground">Estimated for 40 GB, 300 stations, one exchange, no adaptive changes. The busiest station holds 30% of the bytes, the rest even, shuffled size equal to file size.</p>
    </div>
  );
}
