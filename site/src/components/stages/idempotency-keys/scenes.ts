// The captured run as six steps. Every key, point value and returned count is read from the capture.
import { sceneTrace, type Frame, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/p09.json";

const [one, two, again] = capture.keyed.deliveries;
const race = capture.race_commit;

export type Send = { by: "job" | "sender B"; key: string; points: number; outcome: "inserted" | "refused" | "no reply" | "waiting" };
export type KeyRow = { key: string; points: number; open?: boolean };
export type KeyFrame = Frame & { send?: Send; rows: KeyRow[] };

const row = ({ sent }: typeof one): KeyRow => ({ key: sent.key, points: sent.points });
const send = (sent: typeof one.sent, outcome: Send["outcome"], by: Send["by"] = "job"): Send => ({ by, key: sent.key, points: sent.points, outcome });

const zones = [
  { id: "sender", label: "sender", source: true },
  { id: "ledger", label: "points ledger" },
];
const frame = (id: string, title: string, text: string, rows: KeyRow[], sent?: Send): KeyFrame => ({ id, title, text, zones, at: {}, group: "", rows, send: sent });

const both = [row(one), row(two)];
const landed: KeyRow[] = capture.keyed.rows.map((r) => ({ key: r.idempotency_key, points: r.points }));
const held: KeyRow = { key: race.sent.key, points: race.sent.points };

const frames: KeyFrame[] = [
  frame("ready", "One award stored", `The ledger holds the award for ${one.sent.order_id}. Its primary key is the idempotency key.`, [row(one)]),
  frame("write", "A second award lands", `The job sends ${two.sent.points} points for ${two.sent.order_id}. The insert returns ${two.returned.length} row.`, both, send(two.sent, "inserted")),
  frame("lost", "The reply is lost", "The row is committed, but say the job never hears so. From where it stands, the award may or may not exist.", both, send(two.sent, "no reply")),
  frame("retry", "The retry is refused", `The job sends the same key again. The insert returns ${again.returned.length} rows. The job reads the stored row, finds it identical and reports success.`, both, send(again.sent, "refused")),
  frame("wait", "A twin arrives early", `A third order has landed. For the next one, sender A has inserted its key and not committed. Sender B sends the same key and has to wait.`, [...landed, { ...held, open: true }], send(race.sent, "waiting", "sender B")),
  frame("settle", "The first one commits", `Sender A commits. Sender B stops waiting and its insert returns ${race.second_returned.length} rows.`, [...landed, held], send(race.sent, "refused", "sender B")),
];

export const scene: Scene & { frames: KeyFrame[] } = {
  id: "idempotency-keys",
  name: "Idempotency keys",
  note: "",
  items: [],
  frames,
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "Deliveries" }] };
