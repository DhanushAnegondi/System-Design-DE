// One card's feature rows on day 1 and the fraud payment the walkthrough labels. Every time and value comes from
// the seeded run (capture "example"): when each row's payment happened (event time), when the row reached the
// online store (created time), and what the latest-value join and the two as-of joins put beside the payment.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/f6.json";

export { capture };

export const ex = capture.example;
export const TTL = capture.ttl_minutes;
export const n = (value: number) => value.toLocaleString("en-US");
/** 0.722 -> "72.2%". */
export const pct = (share: number) => `${(share * 100).toFixed(1)}%`;

/** Seconds from midnight for "hh:mm:ss". */
export const secs = (hms: string) => hms.split(":").reduce((sum, part) => sum * 60 + Number(part), 0);
/** "hh:mm:ss" for seconds from midnight. */
export const hms = (s: number) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((v) => String(v).padStart(2, "0")).join(":");

const rows = ex.rows;
export const ROWS = rows;
/** Index of the row each join picks. */
export const PICK = {
  latest: rows.length - 1,
  event: rows.findIndex((r) => r.event === ex.as_of_event.event),
  created: rows.findIndex((r) => r.event === ex.as_of_created.event),
} as const;
export type Join = keyof typeof PICK;
export const JOINS: Join[] = ["latest", "event", "created"];
export const JOIN_LABEL: Record<Join, string> = { latest: "latest value", event: "as of event time", created: "as of created time" };
export const VALUE: Record<Join, number> = { latest: ex.latest.value, event: ex.as_of_event.value, created: ex.as_of_created.value };

/** The moment the newest row passes its TTL. */
export const EXPIRES = hms(secs(rows[rows.length - 1].event) + TTL * 60);
const ahead = secs(ex.latest.event) - secs(ex.ts);
const [first, last] = [rows[0], rows[rows.length - 1]];
const lags = rows.map((r) => r.lag_s);
const midnight = capture.online_keys_at_midnight;

export type Moment = {
  /** The time the drawing stands at: rows written after it are not in the store yet. */
  at: string;
  /** Whether the payment's line and label are drawn. */
  payment: boolean;
  /** The row that is lit, and the joins whose answers are shown. */
  lit: number | null;
  filled: Join[];
  /** The online store's answer for this card at `at`. */
  store: { value: number; event: string | null; note: string; expired?: boolean };
};

/** What the store holds at `at`: of the rows written by then, the newest by event time (rows can land out of order). */
export function held(at: string) {
  const seen = rows.filter((r) => secs(r.created) <= secs(at));
  return seen.length ? seen.reduce((a, b) => (secs(b.event) > secs(a.event) ? b : a)) : null;
}

/** The first row that landed after a newer row of the card, and that newer row. */
const lateIndex = rows.findIndex((r, i) => rows.some((s, j) => j > i && secs(s.created) < secs(r.created)));
export const LATE = lateIndex < 0 ? null : { row: rows[lateIndex], before: rows.find((s, j) => j > lateIndex && secs(s.created) < secs(rows[lateIndex].created))! };

const storeAt = (at: string, note: string) => {
  const row = held(at);
  return { value: row?.value ?? 0, event: row?.event ?? null, note };
};

export const START: Moment = { at: last.created, payment: false, lit: null, filled: [], store: storeAt(last.created, "newest row") };

export const STEPS = [
  {
    phase: "rows",
    title: "Every payment writes a row",
    text: `${ex.card_id} pays ${rows.length} times from ${first.event} to ${last.event}. Each row reaches the online store ${Math.min(...lags)} to ${Math.max(...lags)} seconds later${LATE ? `, and the row of ${LATE.row.event} lands after the row of ${LATE.before.event}` : ""}.`,
    moment: { at: last.created, payment: false, lit: null, filled: [], store: storeAt(last.created, "newest row") } as Moment,
  },
  {
    phase: "rows",
    title: "A training row: the payment and its label",
    text: `The payment at ${ex.ts} was fraud. Training needs the count the model saw when it scored it.`,
    moment: { at: last.created, payment: true, lit: null, filled: [], store: storeAt(last.created, "newest row") } as Moment,
  },
  {
    phase: "join",
    title: "Latest value: a row from the future",
    text: `The store at midnight gives ${ex.latest.value}, from a row ${ahead} seconds after the payment. The label leaks into the feature.`,
    moment: { at: last.created, payment: true, lit: PICK.latest, filled: ["latest"], store: storeAt(last.created, "newest row") } as Moment,
  },
  {
    phase: "join",
    title: "As of event time",
    text: `Event time gives ${ex.as_of_event.value}, from ${ex.as_of_event.event}. That row reached the store at ${rows[PICK.event].created}, after the payment was scored.`,
    moment: { at: last.created, payment: true, lit: PICK.event, filled: ["latest", "event"], store: storeAt(last.created, "newest row") } as Moment,
  },
  {
    phase: "join",
    title: "As of created time",
    text: `Of the rows in the store at ${ex.ts}, the newest by event time is from ${ex.as_of_created.event}, written at ${ex.as_of_created.created}: ${ex.as_of_created.value}.`,
    moment: { at: last.created, payment: true, lit: PICK.created, filled: ["latest", "event", "created"], store: storeAt(last.created, "newest row") } as Moment,
  },
  {
    phase: "serve",
    title: "What the scoring service read",
    text: `At ${ex.ts} the store held ${held(ex.ts)?.value} for ${ex.card_id}. The model got the as-of-created answer.`,
    moment: { at: ex.ts, payment: true, lit: PICK.created, filled: ["latest", "event", "created"], store: storeAt(ex.ts, `read at ${ex.ts}`) } as Moment,
  },
  {
    phase: "serve",
    title: `After ${TTL} minutes the row expires`,
    text: `The store keeps ${last.value} until a newer row comes. A read after ${EXPIRES} is past the ${TTL}-minute TTL and gets 0.`,
    moment: { at: last.created, payment: false, lit: rows.length - 1, filled: [], store: { value: 0, event: last.event, note: `read after ${EXPIRES}`, expired: true } } as Moment,
  },
  {
    phase: "copy",
    title: "Midnight: one row per card",
    text: `Offline: all ${n(capture.feature_rows_day1)} rows of day 1. Online: one per card, ${n(midnight)} keys; ${ex.card_id}'s is ${last.value}.`,
    moment: { at: last.created, payment: false, lit: rows.length - 1, filled: [], store: storeAt(last.created, "at midnight") } as Moment,
  },
];

export const scene: Scene = {
  id: "feature-stores-point-in-time",
  name: "One card's feature rows and three joins",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...STEPS.map((s, i) => ({ id: `${s.phase}-${i + 1}`, title: s.title, text: s.text, zones: [], at: {} })),
  ],
};

const base = sceneTrace(scene);
export const trace = {
  ...base,
  phases: [
    { id: "rows", label: "Rows" },
    { id: "join", label: "Join" },
    { id: "serve", label: "Serve" },
    { id: "copy", label: "Copy" },
  ],
  steps: base.steps.map((step, i) => ({ ...step, phase: STEPS[i].phase })) as typeof base.steps,
};
