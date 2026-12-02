// The three ways as three small boards: where the rides are, what crosses, what each station gets.
import type { ReactNode } from "react";
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { SIMULATED } from "@/components/proto/readouts/simulated";
import { capture, STATIONS, total, WORKERS } from "./scenes";

const width = 288;
const [left, middle, right] = [20, 356, 692];

function panel(x: number, label: string, lines: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  const content: ReactNode = (
    <HeaderBox width={width} height={168} title={[label]}>
      {lines.map((line, i) => <text key={line} x={12} y={80 + i * 22}>{line}</text>)}
    </HeaderBox>
  );
  return { id: label, label, x, y: 64, width, height: 168, nextLabel, content };
}

const thread = [
  { id: "first", points: [[308, 148], [356, 148]] },
  { id: "second", points: [[644, 148], [692, 148]] },
] as const;

const board = (title: string, description: string, panels: BoardProps["panels"]) => (
  <Board title={title} height={280} footnote={SIMULATED} description={description} panels={panels} wires={thread} />
);

const held = WORKERS.map((w) => `${w.name}: ${w.rides.map((r) => r.station).join(" ")}`);
const counts = STATIONS.map((s) => `${s}: ${total(s)} rides`);
const placed = STATIONS.map((s, i) => `worker ${i + 1}: only ${s}`);

export const aggregationBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "raw", label: "Send rows", caption: "Every ride travels to the task of its station, which counts it.",
    content: board("Send every ride", `${capture.raw.rows_crossing} ride rows cross to three station tasks, which count them.`, [
      panel(left, "Three workers", held, "Every row"),
      panel(middle, "The shuffle", [`${capture.raw.rows_crossing} ride rows`, "cross the network"], "Count"),
      panel(right, "Station tasks", counts),
    ]),
  },
  {
    id: "local", label: "Sub-total first", caption: "Each worker counts its own rides, and only those sub-totals travel.",
    content: board("Sub-totals first", `Each worker counts its own rides, so ${capture.local.rows_crossing} sub-totals cross instead of ${capture.raw.rows_crossing} rides.`, [
      panel(left, "Three workers", held, "Count here"),
      panel(middle, "The shuffle", [`${capture.local.rows_crossing} sub-totals`, "cross the network"], "Add"),
      panel(right, "Station tasks", counts),
    ]),
  },
  {
    id: "placed", label: "Already by station", caption: "Each worker already holds a whole station, so nothing has to cross.",
    content: board("Already by station", `Each worker holds one whole station, so ${capture.by_station.rows_crossing} rows cross to count them.`, [
      panel(left, "Three workers", placed, "Stay put"),
      panel(middle, "The shuffle", [`${capture.by_station.rows_crossing} rows`, "nothing to move"], "Count"),
      panel(right, "Each worker", counts),
    ]),
  },
];
