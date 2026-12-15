// The lesson's tables and code cards (content/claims/p31.md). Card text is the capture's own copy of the SQL that
// PostgreSQL ran, so nothing is retyped (W16; tests/component/skew-and-late-data-detection).
import { CodeCard, Rows } from "@/components/page/data-blocks";
import capture from "@/generated/patterns/p31.json";

const CAPTIONS: Record<keyof typeof capture.ran, string> = {
  schema: "PostgreSQL 16: the tables every card below uses",
  close_function: "Close one day: publish it, or hold it",
  call_close: "Close Tuesday 24 November",
  accept: "A person accepts a smaller Tuesday: 20 to 60 events",
  drop_function: "Remove a wrong event while the day is still open",
  station_shape: "Tuesday station by station",
  late_events: "Late events by station, from the published id list",
  late_ids: "The late event ids of Monday 23 November",
  arrival_shortcut: "The shortcut by arrival time, which gets it wrong",
  restate_function: "Add a closed day's late events and raise its revision",
  restate: "Restate Monday 23 November",
  days_not_closed: "Expected days that are neither closed nor held",
};

export function Card({ step }: { step: string }) {
  const name = step as keyof typeof CAPTIONS;
  if (!capture.ran[name]) throw new Error(`<Card step="${step}">: no card of that name`);
  return (
    <CodeCard lang="sql" caption={CAPTIONS[name]}>
      {/* The shared stripper keeps text inside $$, so function bodies lose their comments here. No string in these cards holds "--". */}
      {capture.ran[name].sql.replace(/^[ \t]*--.*\n/gm, "").replace(/[ \t]*--.*$/gm, "")}
    </CodeCard>
  );
}

/** The four earlier Tuesdays of the example (src/sdde/skew.py PAST). */
const PAST: [string, number][] = [["27 Oct", 40], ["3 Nov", 38], ["10 Nov", 42], ["17 Nov", 40]];

export function Tuesdays() {
  const row = (day: string, events: number, state: string) => ({ Tuesday: day, Events: events, State: state });
  return (
    <Rows
      stack={false}
      caption="Five Tuesdays"
      rows={[...PAST.map(([day, events]) => row(day, events, "closed")), row("24 Nov", capture.tuesday.hold[0], capture.tuesday.result)]}
    />
  );
}

export function Stations() {
  const stations = capture.stations as [string, number, number, string, boolean, boolean, boolean, boolean][];
  return (
    <Rows
      stack={false}
      caption="Tuesday 24 November by station"
      rows={stations.map(([station, events, times, share, none, , loud, quiet]) => ({
        Dock: station,
        Sent: events,
        Times: times.toFixed(1),
        Share: `${Math.round(Number(share) * 100)}%`,
        Flag: none ? "empty" : loud ? "loud" : quiet ? "quiet" : "",
      }))}
    />
  );
}

export function WhichOne() {
  const row = (when: string, choose: string, price: string) => ({ When: when, Choose: choose, Price: price });
  return (
    <Rows
      stack={false}
      caption="What to choose"
      rows={[
        row("short day", "hold the close", "readers wait; someone answers"),
        row("early numbers", "publish with a flag", "readers must check the flag"),
        row("missed rows", "list published ids", "one stored id per event"),
        row("commit order", "save a position", "the source must promise that order; a clock cannot"),
        row("live stream", "watermark, side output", "late means behind the watermark"),
      ]}
    />
  );
}

const [PER_DAY, SCAN, LOOK_BACK] = [400_000, 2_000_000, 35];
const n = (value: number) => value.toLocaleString("en-US");

export function ScaleCost() {
  const window = PER_DAY * LOOK_BACK;
  return (
    <p>
      Estimated, assuming {n(PER_DAY)} events a day and {n(SCAN)} rows read a second. The published-id list grows by {n(PER_DAY * 365)} rows a year. A late check that looks back {LOOK_BACK} days reads {n(window)} events, about {n(window / SCAN)} seconds for the scan alone, with the index, join and memory costs on top.
    </p>
  );
}
