// The six deliveries, then all six again, as seven steps (scripts/capture_patterns.py p13, s3).
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/p13.json";

export { capture };

const { log, first, again } = capture.s3;

export type Payment = { id: string; amount: number; producer: string; offset: number };
export const PAYMENTS: Payment[] = first.payment.map((row) => ({
  id: String(row[0]),
  amount: Number(row[2]),
  producer: row[3] === null ? "empty" : String(row[3]),
  offset: Number(row[5]),
}));

/** One delivery as the reader sees it: its offset, its context (headers) and its payload (value). */
export const RECORDS = log.map(({ offset, headers, value }) => {
  const header = (key: string) => headers.find(([k]) => k === key)?.[1];
  const payload = JSON.parse(value) as { ride_id: string; amount_cents: number };
  return { offset, id: header("event_id")!, producer: header("producer"), ride: payload.ride_id, amount: payload.amount_cents };
});

export type Moment = { title: string; text: string; record?: number; rows: number; read: number; note: string; hit?: string };

const kept = (rows: number) => PAYMENTS.slice(0, rows).reduce((sum, p) => sum + p.amount, 0);
export const totalLine = (rows: number, read: number) => `${kept(rows).toLocaleString("en-US")} cents, ${read} record${read === 1 ? "" : "s"} read`;

const [r0, r1, r2, , r4] = RECORDS;
const outcome = (offset: number) => String(first.steps[offset][1]);

export const MOMENTS: Moment[] = [
  { title: "A first payment", text: `The first message, record 0, is ${r0.id}: ride ${r0.ride}, ${r0.amount} cents, from ${r0.producer}. Our loader keeps it in a table.`, record: 0, rows: 1, read: 1, note: outcome(0) },
  { title: "A second payment", text: `Record 1 is ${r1.id}, an event ID not seen before, so it is kept too.`, record: 1, rows: 2, read: 2, note: outcome(1) },
  { title: "A newer release", text: `Record 2 comes from ${r2.producer}, and its row remembers that.`, record: 2, rows: 3, read: 3, note: outcome(2) },
  { title: "The same event again", text: "Record 3 is e2 once more, same ride and amount. Nothing is added.", record: 3, rows: 3, read: 4, note: `${outcome(3)}: nothing added`, hit: "e2" },
  { title: "Same ID, other money", text: `Record 4 says ${r4.id} costs ${r4.amount}. We keep what we had and set this one aside for a person.`, record: 4, rows: 3, read: 5, note: `${outcome(4)}: ${r4.id} now says ${r4.amount}`, hit: "e1" },
  { title: "A header is missing", text: `Record 5 has no producer header. The money is kept, with producer empty, so we can count it.`, record: 5, rows: 4, read: 6, note: `${outcome(5)}, producer empty` },
  { title: "All six arrive again", text: "Every topic, partition and offset is already known. The tables stay as they were, row for row.", rows: 4, read: again.outcome.length, note: `${again.steps[0][1]}: no row changes` },
];

export const scene: Scene = {
  id: "envelopes-and-metadata-columns",
  name: "Six deliveries",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...MOMENTS.map((m, i) => ({ id: `moment-${i + 1}`, title: m.title, text: m.text, zones: [], at: {} })),
  ],
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "Six deliveries" }] };
