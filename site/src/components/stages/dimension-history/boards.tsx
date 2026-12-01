import type { ReactNode } from "react";
import { Board, HeaderBox, MiniTable, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { capture, day } from "./data";

const width = 288;
const [left, middle, right] = [20, 356, 692];

function panel(x: number, label: string, children: ReactNode, nextLabel?: string): BoardProps["panels"][number] {
  return {
    id: label, label, x, y: 64, width, height: 214, nextLabel,
    content: <HeaderBox width={width} height={214} title={[label]}>{children}</HeaderBox>,
  };
}

const Lines = ({ lines, y }: { lines: readonly string[]; y: number }) => lines.map((line, i) => <text key={line} x={12} y={y + i * 20}>{line}</text>);
const zones = (rows: unknown) => (rows as [string, number][]).map(([zone, rides]) => ({ cells: [zone, rides] }));
const counted = (rows: unknown, y = 68) => <MiniTable x={12} y={y} widths={[180, 84]} headers={["zone", "rides"]} rows={zones(rows)} />;
const wires: BoardProps["wires"] = [
  { id: "in", points: [[308, 152], [356, 152]] },
  { id: "out", points: [[644, 152], [692, 152]] },
];

const types = (
  <Board
    title="One move, three answers" height={336}
    description="The same five rides grouped by zone after station S1 moves. Overwriting puts all five in Old Town, adding a version splits them two and three, and keeping the previous value answers by current or by previous zone."
    panels={[
      panel(left, "Type 1: overwrite", <>{counted(capture.zone_types.type1_overwrite)}<Lines y={172} lines={["Harbor is no longer stored."]} /></>),
      panel(middle, "Type 2: add a version", <>{counted(capture.zone_types.type2_at_ride_time)}<Lines y={172} lines={["Counted at ride start."]} /></>),
      panel(right, "Type 3: keep previous", <>
        <Lines y={72} lines={["By current zone"]} />
        {counted(capture.zone_types.type3_current, 80)}
        <Lines y={150} lines={["By previous zone"]} />
        {counted(capture.zone_types.type3_previous, 158)}
      </>),
    ]}
  />
);

const [, second] = capture.practice.rows as unknown as [unknown, [string, string]];

const batch = (
  <Board
    title="One batch, one transaction" height={336}
    description="The extract job writes a change batch. The dimension load reads it and writes the station versions, the load state and one outcome per input, all in one transaction."
    panels={[
      panel(left, "Extract job", <Lines y={86} lines={["Reads the app database.", "Writes a batch:", "batch ID, station,", "source version, time,", "new values."]} />, "Read"),
      panel(middle, "Dimension load", <Lines y={86} lines={["Takes the shared lock.", "Compares source versions.", "Closes with MERGE.", "Inserts the new version.", "Records outcomes, commits."]} />, "Write"),
      panel(right, "dim_station", <>
        <MiniTable x={12} y={68} widths={[64, 64, 136]} headers={["from", "to", "zone"]}
          rows={[{ cells: ["06-01", day(second[0]), "Harbor"] }, { cells: [day(second[0]), "open", "Old Town"], highlight: true }]} />
        <Lines y={172} lines={["Also written: state,", "outcomes, held inputs."]} />
      </>),
    ]}
    wires={wires}
  />
);

const rides = (
  <Board
    title="Rides find their version" height={336}
    description="The ride ingest job writes staged rides. The ride load reads them with the station versions and writes one fact per ride that matches exactly one active version."
    panels={[
      panel(left, "Ride ingest", <Lines y={86} lines={["Reads ride records.", "Writes staged rides:", "ride ID, station ID,", "start time."]} />, "Read"),
      panel(middle, "Ride load", <Lines y={86} lines={["Takes the same lock.", "Reads staged rides", "and dim_station.", "No match: held.", "Two matches: error."]} />, "Write"),
      panel(right, "fct_ride", <Lines y={86} lines={["ride ID", "station key", "start time"]} />),
    ]}
    wires={wires}
  />
);

export const boards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  { id: "types", label: "Three types", caption: "Pick the answer the report needs, then keep history that way.", content: types },
  { id: "batch", label: "One batch", caption: "Other sessions see both the closed row and the new row, or neither.", content: batch },
  { id: "rides", label: "Rides", caption: "The two loads never run at the same time.", content: rides },
];
