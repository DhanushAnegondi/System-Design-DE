// The size table, the read estimate, the failures, the fine print and the follow-ups. Wording is content/claims/b7.md.
import { Reveal } from "@/components/page/reveal";
import { partialRows, readStage, readTasks } from "./rules";

const n = (value: number) => value.toLocaleString("en-US");

export function Sizes() {
  const [small, large] = [40, 400].map((gb) => ({ gb, reads: readTasks(gb) }));
  const each = (gb: number) => {
    const mb = (gb * 1024) / 200;
    const size = mb < 1000 ? `${Math.round(mb)} MB` : `${Math.round(mb / 1024)} GB`;
    return <>about <span className="whitespace-nowrap">{size}</span></>;
  };
  const rows = [
    ["Read tasks", n(small.reads), n(large.reads)],
    ["Shuffle partitions", "200", "200"],
    ["Both stages, in tasks", n(small.reads + 200), n(large.reads + 200)],
    ["Mean shuffle partition, if all rows move", each(small.gb), each(large.gb)],
    ["Partial rows moved, at most (condition below)", n(partialRows(300, small.reads)), n(partialRows(300, large.reads))],
  ];
  return (
    <>
      <table aria-label="Size estimate for two input sizes" className="mt-4 w-full text-left">
        <thead>
          <tr>
            <th className="pr-2 text-left">Estimate</th>
            <th className="whitespace-nowrap pr-2 text-left">{small.gb} GB</th>
            <th className="whitespace-nowrap text-left">{large.gb} GB</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([what, a, b], i) => (
            <tr key={i}>
              <td className="py-1 pr-2 align-top">{what}</td>
              <td className="py-1 pr-2 align-top">{a}</td>
              <td className="py-1 align-top">{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Estimated, assuming large, splittable files packed ideally, default settings, one exchange and 200 shuffle partitions before any merging. 1 GB here is 1,024 MB, so Spark&apos;s 128 MB is 134,217,728 bytes. The partition size is a mean that also assumes shuffled bytes equal file bytes. The partial-row figure holds only if the inspected plan emits at most one partial row per station per read partition: 300 stations times the read tasks.
      </p>
    </>
  );
}

export function ReadTime() {
  const [tasks, slots, seconds] = [readTasks(40), 40, 30];
  const { rounds, minutes } = readStage(tasks, slots, seconds);
  return (
    <p>
      Estimated, assuming {slots} task slots (places where one task runs at a time) and {seconds} seconds a read task: {tasks} / {slots} = {rounds} rounds, about {minutes} minutes for the read stage.
    </p>
  );
}

const BROKEN = [
  [
    "One task is far bigger than the rest",
    "The stage page shows one task far above the middle one in time, shuffle read or spill, and the stage waits for it.",
    "Find the key behind it. Then change what is shuffled, or use a finer key only if the answer stays the same.",
  ],
  [
    "The same input is read twice",
    "A program that counts and then writes the same data shows the read in both jobs on the stage list.",
    "Persist the data if building it again costs more than keeping it. A lost or evicted piece is still computed again.",
  ],
  [
    "An email goes out twice",
    "A customer reports two copies, often after a task, a stage or the whole job ran again.",
    "Write down what to send first, then send with a stable key that the mail service refuses to accept twice. If it cannot, copies stay possible.",
  ],
  [
    "A shuffle spills to disk",
    "The spill columns on the stage page are not zero, and the stage is slower than you expect.",
    "Our order: carry fewer columns into the shuffle, then make big partitions smaller, then give each task more memory.",
  ],
] as const;

export const Failures = () => (
  <>
    {BROKEN.map(([what, notice, repair]) => (
      <Reveal key={what} label={what}>
        <p>You notice: {notice}</p>
        <p>Repair: {repair}</p>
      </Reveal>
    ))}
  </>
);

export const FinePrint = () => (
  <Reveal label="Show the fine print on speculation, counters and finer keys">
    <p>
      <strong>Speculation</strong> is the second copy of a slow task. Turn <code>spark.speculation</code> on and a step with a side effect can run twice although nothing failed.
    </p>
    <p>
      The counters in that warning are Spark&apos;s <strong>accumulators</strong>. Our rule: never use one as the record of money moved or messages sent.
    </p>
    <p>
      Numbering rides per <em>same station, hour</em> is a finer key with smaller groups, but it answers a smaller question. Use it only if that is what the report needs.
    </p>
  </Reveal>
);

const ASKED = [
  ["199 tasks are done and one is still running. What now?", "Compare its shuffle read and records with the middle task, find the key, then change what is shuffled.", "Add executors."],
  ["Why did nothing happen when you called filter?","It waits for an action, a request that needs a result.", "Spark is slow to start."],
  ["Should every dataset be cached?", "Only one that is used again, if it fits and costs more to build again than to keep.", "Caching is faster."],
  ["Is a retried task safe?", "Ask what it does besides returning rows. A call to an outside service can happen again, so record the intent and send with a key the service enforces.", "Spark handles retries."],
] as const;

export const FollowUps = () => (
  <>
    {ASKED.map(([question, strong, weak]) => (
      <Reveal key={question} label={question}>
        <p>Strong: {strong}</p>
        <p>Weak: {weak}</p>
      </Reveal>
    ))}
  </>
);
