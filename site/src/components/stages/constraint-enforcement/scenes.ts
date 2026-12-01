// Ten rows, sent two ways. The rows are the batch the run loaded (src/sdde/constraints.py B1, checked by
// tests/component/constraint-enforcement); what happened to each comes from the PostgreSQL capture.
import capture from "@/generated/patterns/p28.json";
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";

const row = (ride: string, rider: string | null, day: string, fare: string, what: string) => ({ ride, rider, day, fare, what });
export const BATCH = [
  row("x100", "r001", "2026-03-02", "8.50", "fare 8.50"),
  row("x101", "r002", "2026-03-02", "-3", "fare -3"),
  row("x102", "r999", "2026-03-02", "7", "rider r999"),
  row("x103", null, "2026-03-02", "7", "no rider"),
  row("x104", "r003", "2026-02-30", "7", "30 February"),
  row("x105", "r004", "2026-03-02", "abc", "fare abc"),
  row("x106", "r005", "2026-03-02", "NaN", "fare NaN"),
  row("x100", "r001", "2026-03-02", "8.50", "row 1 again"),
  row("x001", "r001", "2026-03-01", "99", "fare 99, was 12"),
  row("x107", "r006", "2026-03-02", "3.999", "fare 3.999"),
];

const { plain_insert, load } = capture;
const rejected = new Map(load.first.rejects.map(([n, code]) => [Number(n), String(code)]));
const fare = (ride: string) => load.first.rides.find(([id]) => id === ride)![1];
const [inserted, repeats, refused] = load.first.counts;

/** What the quarantine load did with row `n` (1 to 10). */
const kept = (n: number) => {
  const code = rejected.get(n);
  if (code) return `rejected ${code}`;
  if (n === 8) return "repeat";
  return n === 10 ? `stored as ${fare("x107")}` : "stored";
};
const all = (say: (n: number) => string) => BATCH.map((_, i) => say(i + 1));

export const START = { outcomes: all(() => "waiting"), rides: plain_insert.after_whole_batch.length, rejects: 0, tally: "10 rows staged, none sent" };
const nothing = { rides: plain_insert.after_whole_batch.length, rejects: 0 };

export const MOMENTS = [
  {
    mode: "fail",
    title: "Send all ten in one insert",
    text: "One statement takes the whole batch, and the error it reports is row 5: 30 February is not a date.",
    outcomes: all((n) => (n === 5 ? `${plain_insert.whole_batch}: stops` : "waiting")),
    ...nothing,
    tally: "one statement, one error",
  },
  {
    mode: "fail",
    title: "Nothing lands",
    text: "One bad row refuses all ten, the good ones too, so the table still holds only ride x001.",
    outcomes: all(() => "not stored"),
    ...nothing,
    tally: "0 of 10 rows stored",
  },
  {
    mode: "keep",
    title: "Try each row on its own",
    text: "Now every row gets its own try: two new rides are stored, and the second x100 counts as done.",
    outcomes: all((n) => (rejected.has(n) ? "waiting" : kept(n))),
    rides: load.first.rides.length,
    rejects: 0,
    tally: `${inserted} stored, ${repeats} repeat so far`,
  },
  {
    mode: "keep",
    title: "Set the bad rows aside",
    text: "Seven rows go to a rejects table with a code and message, so a person can see why.",
    outcomes: all(kept),
    rides: load.first.rides.length,
    rejects: load.first.rejects.length,
    tally: `${refused} rows set aside`,
  },
  {
    mode: "keep",
    title: "Every row is explained",
    text: "All ten are accounted for, and the fare 3.999 in row 10 became 4.00 without any complaint.",
    outcomes: all(kept),
    rides: load.first.rides.length,
    rejects: load.first.rejects.length,
    tally: `${inserted} stored + ${repeats} repeat + ${refused} rejected = 10`,
  },
] as const;

export const scene: Scene = {
  id: "constraint-enforcement",
  name: "What lands from ten rows",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...MOMENTS.map((m, i) => ({ id: `moment-${i + 1}`, title: m.title, text: m.text, zones: [], at: {} })),
  ],
};

const base = sceneTrace(scene);
export const trace = {
  ...base,
  phases: [
    { id: "fail", label: "Fail the batch" },
    { id: "keep", label: "Quarantine" },
  ],
  steps: base.steps.map((step, i) => ({ ...step, phase: MOMENTS[i].mode })) as typeof base.steps,
};
