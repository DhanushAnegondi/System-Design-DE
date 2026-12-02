// The captured values the lesson names (scripts/capture_events.py), and the practice's stated inputs.
import { Code, Rows } from "@/components/page/data-blocks";
import { capture, eventOf, first } from "./scenes";

const d1 = JSON.parse(String(capture.deliveries[0][2]));
const readingsOf = (event: string) => capture.first_run.reading.filter((r) => r[4] === event).length;

export function TwoGrains() {
  const events = capture.first_run.event.map((e) => ({ event: String(e[0]), door: Number(e[3]) }));
  return (
    <>
      <Rows
        caption="Door seconds before and after the join"
        rows={events.map((e) => ({
          event: e.event,
          "door seconds": String(e.door),
          "reading rows": String(readingsOf(e.event)),
          "seconds after the join": String(e.door * readingsOf(e.event)),
        }))}
      />
      <p>
        Counted once per event the total is {capture.first_run.door_total} seconds. Summed over the joined rows it is {capture.first_run.door_total_joined}.
      </p>
    </>
  );
}

export function Message() {
  const { payload, ...envelope } = d1;
  return (
    <>
      <p className="font-medium">Envelope: about the message</p>
      <Code>{JSON.stringify(envelope, null, 1)}</Code>
      <p className="font-medium">Payload: the facts inside</p>
      <Code>{JSON.stringify({ payload }, null, 1)}</Code>
    </>
  );
}

export function JsonTypes() {
  const [json, jsonb] = capture.queries.json_vs_jsonb.rows[0];
  return <Rows caption="The same text in two types" rows={[{ type: "json", "what came back": json }, { type: "jsonb", "what came back": jsonb }]} />;
}

const sql = (value: unknown) => (value === null ? "SQL NULL" : String(value));

export function NullMissing() {
  return (
    <Rows
      caption="A null and a missing key"
      rows={(capture.queries.null_vs_missing.rows as (string | boolean | null)[][]).map(([label, arrow, text, type, has]) => {
        const [delivery, rest] = String(label).split(": ");
        const [id, probe] = delivery.split(" ");
        return {
          case: `${rest} (${id}, ${probe})`,
          "->": arrow === "null" ? "JSON null" : sql(arrow),
          "->>": sql(text),
          jsonb_typeof: sql(type),
          "key there (?)": has ? "yes" : "no",
        };
      })}
    />
  );
}

export const CastError = () => <Code>{`ERROR: ${capture.cast_error.error}`}</Code>;

const outcomeRows = (kept: boolean) => first.filter((o) => (o.reason !== null) === kept);

export function Outcomes() {
  return (
    <>
      <Rows caption="Written, or already there" rows={outcomeRows(false).map((o) => ({ delivery: `d${o.id}`, event: eventOf(o.id), outcome: o.outcome }))} />
      <Rows caption="Kept back with a reason" rows={outcomeRows(true).map((o) => ({ delivery: `d${o.id}`, event: eventOf(o.id), outcome: o.outcome, reason: o.reason! }))} />
    </>
  );
}

export function Crash() {
  const { inside, after } = capture.crash;
  return (
    <p>
      We applied d1 and closed the session before the commit. Inside the transaction there were {inside.event} event, {inside.reading} readings and {inside.outcome} outcome. Afterwards there were {after.event} events, {after.reading} readings and {after.outcome} outcomes.
    </p>
  );
}

export function Reparse() {
  const { event, reading, door_total, outcome } = capture.after_v2;
  const same = JSON.stringify(capture.again) === JSON.stringify(capture.after_v2);
  const rejected = outcome.filter((o) => o[2] === "rejected").map((o) => `d${o[0]}`);
  return (
    <p>
      After adding the rule for version 2 and parsing only the rejected deliveries, there are {event.length} events, {reading.length} reading rows and {door_total} door seconds. {same ? "A second run changed nothing." : "A second run changed the tables."} Still rejected: {rejected.join(", ")}.
    </p>
  );
}

export const Latest = () => (
  <Rows
    caption="Latest reading per fridge and probe"
    rows={(capture.queries.latest.rows as string[][]).map(([fridge, probe, time, temperature]) => ({ fridge, probe, "read at": time, "temperature (C)": temperature }))}
  />
);

export function FridgeTwo() {
  const row = (when: string, [average, rows, values]: (string | number)[]) => ({ when, rows: String(rows), values: String(values), average: String(average) });
  return <Rows caption="Fridge F2 average temperature" rows={[row("before version 2", capture.f2_before.rows[0]), row("after version 2", capture.f2_after.rows[0])]} />;
}

export const Generated = () => (
  <Code>{capture.sql["001_schema.sql"].split("\n").find((line) => line.includes("GENERATED ALWAYS"))!.trim().replace(/,$/, "")}</Code>
);

// Practice: the deliveries the question states (content/claims/m8.md). The answers are worked from them.
const PRACTICE = [
  ["1", "e1", "1", "20", "top 09:59 4.0; bottom 09:59 6.0; middle 09:59 5.0"],
  ["2", "e2", "1", "10", "top 10:04 5.0; bottom 10:04 null"],
  ["3", "e1", "1", "20", "as delivery 1"],
  ["4", "e4", "2", "0", "top 10:09, temperature_c 9.0"],
];

export const PracticeRows = () => (
  <Rows
    caption="Deliveries, in order"
    rows={PRACTICE.map(([delivery, event, version, door, readings]) => ({ delivery, event, version, "door s": door, readings }))}
  />
);
