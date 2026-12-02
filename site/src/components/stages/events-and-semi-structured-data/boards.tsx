import type { ReactNode } from "react";
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { capture, first, PLACES, totals } from "./scenes";

type Panel = BoardProps["panels"][number];

function panel(x: number, width: number, label: string, lines: readonly string[], nextLabel?: string): Panel {
  return {
    id: label, label, x, y: 64, width, height: 214, nextLabel,
    content: (
      <HeaderBox width={width} height={214} title={[label]}>
        {lines.map((line, i): ReactNode => <text key={line} x={12} y={86 + i * 20}>{line}</text>)}
      </HeaderBox>
    ),
  };
}

const wire = (id: string, from: number, to: number, text: string) => ({ id, points: [[from, 170], [to, 170]] as [[number, number], [number, number]], label: { text, at: [(from + to) / 2, 162] as [number, number] } });

const d1 = JSON.parse(String(capture.deliveries[0][2]));
const [top, bottom] = d1.payload.readings;

const grains = (
  <Board
    title="One message, two grains" height={336}
    description="The first message holds one door figure and two probe temperatures."
    panels={[
      panel(20, 288, "Message e1", [`door_open_s ${d1.payload.door_open_s}`, `top ${top.temp_c}`, `bottom ${bottom.temp_c}`], "read"),
      panel(356, 288, "Parse job", ["one row per event", "one row per reading"], "write"),
      panel(692, 288, "Two tables", [`event: 1 row, door ${d1.payload.door_open_s}`, "reading: 2 rows", `top ${top.temp_c}, bottom ${bottom.temp_c}`]),
    ]}
    wires={[wire("read", 308, 356, "read"), wire("write", 644, 692, "write")]}
  />
);

const { door_total: once, door_total_joined: joined } = capture.first_run;
const join = (
  <Board
    title="The join repeats the door figure" height={336}
    description="Door seconds summed per event differ from the sum over rows joined to readings."
    panels={[
      panel(180, 288, "Sum over events", [`${once} seconds`, "each message once"]),
      panel(532, 288, "Sum over joined rows", [`${joined} seconds`, "once per reading row"]),
    ]}
    wires={[]}
  />
);

const ids = (place: string) => first.filter((o) => o.outcome === place).map((o) => `d${o.id}`).join(" ");
const loaded = totals("first_run");
const loader = (
  <Board
    title="Every delivery gets an outcome" height={336}
    description="The parse job reads each raw delivery and records accepted, duplicate, held or rejected."
    panels={[
      panel(20, 288, "Raw text", [`${first.length} deliveries`, "kept as received"], "read"),
      panel(356, 288, "Parse job", ["checks the version", "checks the type", "checks the keys", "one transaction each"], "write"),
      panel(692, 288, "Outcomes", [...PLACES.map((p) => `${p}: ${ids(p)}`), `${loaded.events} events, ${loaded.readings} readings`]),
    ]}
    wires={[wire("read", 308, 356, "read"), wire("write", 644, 692, "write")]}
  />
);

export const boards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  { id: "grains", label: "Two grains", caption: "A grain is what one row is, and this message holds two.", content: grains },
  { id: "join", label: "Join repeats", caption: "Keep the door figure with the event and the temperatures with the readings.", content: join },
  { id: "loader", label: "Four outcomes", caption: "Nothing is dropped without a word: each delivery can be found again.", content: loader },
];
